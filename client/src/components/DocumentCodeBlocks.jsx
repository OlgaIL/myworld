import "./DocumentCodeBlocks.css";

function CodeLine({ line }) {
  if (!line.marks?.length) return line.uncertain ? <mark>{line.text}</mark> : line.text;
  const marks = new Set(line.marks);
  return [...line.text].map((character, index) =>
    marks.has(index) ? <mark key={index}>{character}</mark> : character);
}

export default function DocumentCodeBlocks({ review, copiedMap, onCopy, CopyButton }) {
  return <div className="document-code">
    {review.blocks.map((block, index) => {
      if (block.kind === "text") return <p key={index}>{block.text}</p>;
      const key = `code-${index}`;
      const isProgram = block.kind === "program";
      return <section key={key} aria-label={isProgram ? "Программный код" : "Короткие коды"}>
        {isProgram ? (
          <pre className="document-code__program"><code>{block.lines.map((line, lineIndex) =>
            <span key={lineIndex}>{lineIndex > 0 && "\n"}<CodeLine line={line} /></span>
          )}</code></pre>
        ) : block.lines.map((line, lineIndex) => {
          const lineKey = `${key}-${lineIndex}`;
          return <div className="document-code__short" key={lineKey}>
            {line.prefix && <span>{line.prefix}</span>}
            <code><CodeLine line={line} /></code>
            <CopyButton label={`Скопировать код ${line.text}`} copied={Boolean(copiedMap?.[lineKey])}
              onClick={() => onCopy(lineKey, line.text)} />
          </div>;
        })}
      </section>;
    })}
  </div>;
}

export function getCodeNotes(review) {
  const blocks = review?.blocks.filter(block => block.kind !== "text") || [];
  const lines = blocks.flatMap(block => block.lines);
  return {
    failed: blocks.some(block => block.status === "error"),
    uncertain: lines.some(line => line.uncertain || line.marks?.length),
    indentation: lines.some(line => line.indentUncertain)
  };
}
