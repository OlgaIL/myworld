import sharp from "sharp";
import { layoutWords, linesOf } from "./tableLayout.js";

function rules(data, width, height, vertical) {
  const across = vertical ? height : width;
  const axes = vertical ? width : height;
  const candidates = [];
  for (let offset = 0; offset < axes; offset++) {
    let best = null;
    for (let step = -12; step <= 12; step++) {
      const slope = step * 0.002;
      let ink = 0;
      for (let along = 0; along < across; along += 3) {
        const axis = Math.round(offset + slope * (along - across / 2));
        if (axis >= 0 && axis < axes && data[vertical ? along * width + axis : axis * width + along] < 135) ink++;
      }
      if (ink >= Math.ceil(across / 3) * 0.62 && (!best || ink > best.ink)) best = { offset, slope, ink };
    }
    if (best) candidates.push(best);
  }
  const result = [];
  for (const candidate of candidates.sort((a, b) => b.ink - a.ink)) {
    if (!result.some(line => Math.abs(line.offset - candidate.offset) < 8)) result.push(candidate);
  }
  return result.sort((a, b) => a.offset - b.offset);
}

export async function findSkewedTableGrid(image, layout) {
  const source = sharp(image, { limitInputPixels: 40_000_000 });
  const meta = await source.metadata();
  if (meta.orientation > 1 || meta.width !== layout.width || meta.height !== layout.height) return null;
  const { data, info: { width, height } } = await source.resize({ width: 1400, height: 1400, fit: "inside", withoutEnlargement: true })
    .flatten({ background: "#fff" }).greyscale().raw().toBuffer({ resolveWithObject: true });
  const horizontal = rules(data, width, height, false), vertical = rules(data, width, height, true);
  if (horizontal.length < 4 || horizontal.length > 100 || vertical.length < 3 || vertical.length > 20) return null;
  const axes = [[horizontal, height, width], [vertical, width, height]];
  if (axes.some(([lines, size, across]) => lines.at(-1).offset - lines[0].offset < size * 0.65
    || lines.some((line, i) => i && line.offset - lines[i - 1].offset
      - Math.abs(line.slope - lines[i - 1].slope) * across / 2 < 9))) return null;
  const rows = Array.from({ length: horizontal.length - 1 }, () =>
    Array.from({ length: vertical.length - 1 }, () => []));
  const words = layoutWords(layout.textAnnotations);
  let inside = 0;
  for (const word of words) {
    const x = word.x * width / meta.width, y = word.y * height / meta.height;
    const row = horizontal.findIndex(line => y < line.offset + line.slope * (x - width / 2)) - 1;
    const col = vertical.findIndex(line => x < line.offset + line.slope * (y - height / 2)) - 1;
    if (row < 0 || col < 0) continue;
    rows[row][col].push(word);
    inside++;
  }
  if (inside < 6 || inside < words.length * 0.9) return null;
  return { headers: [], rows: rows.map(row => row.map(cell => linesOf(cell)
    .map(line => line.words.map(word => word.text).join(" ")).join("\n"))) };
}
