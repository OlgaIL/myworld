import { lazy, Suspense } from "react";
import DocumentResultNotes from "./DocumentResultNotes";
import "./DocumentFormulas.css";

const FormulaNotation = lazy(() => import("./FormulaNotation.jsx"));
const labels = { excel: "Excel", math: "Математика", chemistry: "Химия" };

export function FormulaValue({ formula }) {
  if (formula.type === "excel") return <code>{formula.text}</code>;
  return <Suspense fallback={<code>{formula.text}</code>}><FormulaNotation formula={formula} /></Suspense>;
}

export default function DocumentFormulas({ result, entries, inserted, placementAvailable, copiedMap, onCopy, CopyButton }) {
  const { state, requesting, error, check } = result;
  const pending = state.status === "processing" || requesting;
  const failed = state.status === "error";
  const canCheck = failed || state.hasSuggested || state.status === "suggested";
  const suggested = !pending && !failed && state.hasSuggested;
  const uncertain = entries.filter(formula => formula.uncertain).map(formula => formula.id);
  const unplaced = placementAvailable ? entries.filter(formula => !inserted.has(formula.id)).map(formula => formula.id) : [];
  return <div className="document-page__table-panel">
    {pending && <p role="status">Проверяем формулы…</p>}
    {!!entries.length && <ol className="document-page__formulas" role="list">
      {entries.map((formula, index) => {
        const key = `formula-${formula.id}`;
        const copyValue = formula.type === "math" && !formula.uncertain && formula.latex
          ? formula.latex : formula.text;
        return <li className="document-page__formula-card" key={formula.id}>
          {formula.type === "excel" && formula.condition && <p className="document-page__formula-condition">{formula.condition}</p>}
          <div className="document-page__formula-row">
            <span className="document-page__formula-number" aria-hidden="true">{index + 1}.</span>
            <div className="document-page__formula-value"><FormulaValue formula={formula} /></div>
            <CopyButton label="Скопировать формулу" copied={Boolean(copiedMap?.[key])}
              onClick={() => onCopy(key, copyValue)} />
          </div>
          <div className="document-page__formula-type">{labels[formula.type]}</div>
        </li>;
      })}
    </ol>}
    {!pending && canCheck && state.canRetry && <button className="document-improvement__button" type="button" onClick={check}>
      {failed ? "Попробовать ещё раз" : "Проверить по фото"}
    </button>}
    {(failed || error || suggested || uncertain.length > 0 || unplaced.length > 0) && <DocumentResultNotes>
      {failed && <p role="status">Не удалось проверить формулы.</p>}
      {error && <p role="alert">{error}</p>}
      {suggested && <p>На фото есть фрагменты, которые нужно сверить.</p>}
      {uncertain.length > 0 && <p>Сверьте символы с фото в формулах № {uncertain.join(", ")}.</p>}
      {unplaced.length > 0 && <p>Место в оформленном тексте требует сверки для формул № {unplaced.join(", ")}.</p>}
    </DocumentResultNotes>}
  </div>;
}
