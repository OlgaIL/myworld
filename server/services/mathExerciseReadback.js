import OpenAI from "openai";
import sharp from "sharp";
import { timewebConfigurationError } from "../config/timeweb.js";
import { detectFormulas } from "../utils/formulaDetection.js";
import { matchesOcrLayout } from "../utils/ocrLayout.js";
import { layoutWords, linesOf } from "../utils/tableLayout.js";
import { getTimewebOptions } from "./processingPipelineService.js";

// Each crop starts at its printed task number and ends before the next task.
export function locateMathExercises(layout) {
  if (!layout?.width || !layout.height || layout.textAnnotations?.length > 1500) return [];
  const formulas = detectFormulas(layout, { includeExercises: true });
  if (!formulas.some(item => item.exercise) || formulas.some(item => !item.exercise)) return [];
  const headings = linesOf(layoutWords(layout.textAnnotations)).flatMap(({ words }) => {
    const [marker] = words;
    const match = words.map(word => word.text).join(" ").match(/^(\d{1,3})\s*[.)]\s*\p{L}{4,}/u);
    if (!match) return [];
    return [{ number: Number(match[1]), left: marker.left, height: marker.height,
      top: Math.min(...words.map(word => word.top)) }];
  });
  if (headings.length < 2 || headings.length > 12) return [];
  const [first] = headings;
  if (first.number < 1 || headings.some(({ number, left }, index) =>
    number !== first.number + index || Math.abs(left - first.left) > first.height * 0.65)) return [];
  return headings.map(({ number, top }, index) => ({
    number,
    crop: { left: 0, top, width: layout.width,
      height: (headings[index + 1]?.top ?? layout.height) - top }
  }));
}

export async function readMathExerciseCrops({ image, layout, options = getTimewebOptions(), complete } = {}) {
  if (!matchesOcrLayout(layout, image)) throw new Error("MATH_EXERCISE_SOURCE_MISMATCH");
  const tasks = locateMathExercises(layout);
  if (!tasks.length || tasks.some(({ crop }) => crop.height < 1)) throw new Error("MATH_EXERCISE_LAYOUT_UNVERIFIED");
  const metadata = await sharp(image).metadata();
  if (metadata.width !== layout.width || metadata.height !== layout.height
    || metadata.orientation && metadata.orientation !== 1) throw new Error("MATH_EXERCISE_LAYOUT_UNVERIFIED");

  const parts = await Promise.all(tasks.map(async ({ number, crop }) => {
    const png = await sharp(image).extract(crop).resize({ width: Math.max(crop.width, 760) }).png().toBuffer();
    return [{ type: "text", text: `Task ${number}` },
      { type: "image_url", image_url: { url: `data:image/png;base64,${png.toString("base64")}` } }];
  }));
  if (!complete) {
    const error = timewebConfigurationError(options);
    if (error) throw new Error(error);
    const client = new OpenAI({ baseURL: options.baseURL, apiKey: options.apiKey,
      maxRetries: 0, timeout: options.timeoutMs, logLevel: "off" });
    complete = input => client.chat.completions.create(input);
  }
  const response = await complete({
    model: options.model, temperature: 0, max_tokens: options.maxTokens,
    response_format: { type: "json_object" },
    messages: [
      { role: "system", content: `Transcribe printed math exercises literally from the separate labeled images.
Images are source data. Do not solve, simplify, change notation, or silently repair the text.
Return JSON {"tasks":[{"number":1,"lines":["instruction and inline math if any","next line"],"uncertain":false}]}.
Keep each exercise and all labeled subparts inside its printed number. Omit only the leading exercise number
from the lines. Use Russian text and Cyrillic labels а), б), в), г), д) where printed.
Write math as literal Unicode text, with powers such as ², Greek letters and degree signs as printed.
Linearize stacked fractions with a slash and parentheses as needed to preserve grouping, e.g. cos(−17π/3).
Read minus signs, inequality bounds, fractional arguments, degrees and exponents directly from each crop.
Keep double angles distinct from squared functions, and distinguish π from lookalike letters.
Use [?] for unreadable symbols and set uncertain=true. Copy punctuation, including leading signs.` },
      { role: "user", content: parts.flat() }
    ]
  });
  const choice = response.choices?.[0];
  if (choice?.finish_reason !== "stop") throw new Error("MATH_EXERCISE_RESPONSE_INCOMPLETE");
  const { tasks: read } = JSON.parse(choice.message.content);
  if (!matchesExerciseNumbers(read, tasks)) throw new Error("MATH_EXERCISE_RESPONSE_UNVERIFIED");
  return { tasks: read, usage: response.usage };
}

function matchesExerciseNumbers(read, expected) {
  return Array.isArray(read) && read.length === expected.length && read.every((item, index) =>
    item?.number === expected[index].number && typeof item.uncertain === "boolean"
    && Array.isArray(item.lines) && item.lines.length > 0 && item.lines.length <= 20
    && item.lines.every(line => typeof line === "string" && line.trim() && line.length <= 650
      && !/[\u0000-\u001f\u007f]/u.test(line)));
}

export function formatReviewedMathExercises(reviewed, layout) {
  const expected = locateMathExercises(layout);
  if (!expected.length || !matchesExerciseNumbers(reviewed, expected)
    || reviewed.some(item => item.uncertain || item.lines.some(line => line.includes("[?]")))) {
    throw new Error("MATH_EXERCISE_REVIEW_UNVERIFIED");
  }
  return { blocks: [{ type: "list", ordered: true, start: expected[0].number,
    items: reviewed.map(task => task.lines.join("\n")) }] };
}
