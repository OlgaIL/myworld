import katex from "katex";
import "katex/dist/katex.min.css";

export default function FormulaNotation({ formula }) {
  if (!formula.latex || formula.uncertain) return <code>{formula.text}</code>;
  try {
    const markup = katex.renderToString(formula.latex, {
      throwOnError: true, trust: false, maxExpand: 100, maxSize: 8
    });
    return <span dangerouslySetInnerHTML={{ __html: markup }} />;
  } catch {
    return <code>{formula.text}</code>;
  }
}
