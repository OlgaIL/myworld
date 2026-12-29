import { Fragment as ReactFragment, useCallback, useEffect, useId, useRef, useState } from "react";
import { getAiUnavailableMessage } from "../constants/documentStatuses";
import { buildManualFormattedContent, formatFormattedLine, nestFormattedLists } from "../utils/formattedText";
import { FormattedList } from "./FormattedList.js";
import { getFormattedHtml, getFormattedText } from "../utils/formattedClipboard.js";
import { splitAnswerBlanks } from "../utils/answerBlanks.js";
import { getDocumentCodeText } from "../utils/documentCodeText.js";
import DocumentCodeBlocks, { getCodeNotes } from "./DocumentCodeBlocks";
import DocumentLinks from "./DocumentLinks";
import DocumentResultNotes from "./DocumentResultNotes";
import { isRedundantFormattedVariant } from "../utils/formattedVariantVisibility.js";
import { mergeFormattedTables, promoteDocumentTitle } from "../utils/mergeFormattedTables.js";
import { getTableAttemptState, tableFailureMessage } from "../utils/tableAttemptState.js";
import { getTableHeaderRows } from "../utils/tableHeaders.js";
import { useDocumentFormulas } from "../hooks/useDocumentFormulas.js";
import { mergeFormattedFormulas } from "../utils/mergeFormattedFormulas.js";
import DocumentFormulas, { FormulaValue } from "./DocumentFormulas.jsx";
import { canAutoRestoreTables, consumePendingTableRestore } from "../utils/tableFlow.js";
import { getDocumentTables, restoreDocumentTables } from "../services/api.js";
import { TABLE_TRIAL_LIMIT } from "../../../shared/tableLimits.mjs";
import { restoreLetteredLists } from "../../../shared/letteredList.mjs";
import {
  COPY_GUIDE_USED_EVENT,
  hasUsedCopyButton,
  rememberCopyButtonUse
} from "../utils/copyGuide";
import AuthProviderButtons from "./AuthProviderButtons";
import DocumentScreenStyles from "./DocumentScreenStyles";
const defaultTableApi = { get: getDocumentTables, restore: restoreDocumentTables };
const tableLimitMessage = `Вы использовали все ${TABLE_TRIAL_LIMIT} бесплатные сборки таблиц.`;
const tablePackageMessage = "Чтобы собирать новые таблицы, пополните пакет обработок.";

function DocumentLoginPrompt({ message, authProviders, onProviderLogin }) {
  return (
    <div className="document-page__format-login">
      <p>{message}</p>
      <AuthProviderButtons providers={authProviders} onProviderLogin={onProviderLogin} compact />
    </div>
  );
}

function TableLoginPrompt({ authProviders, onProviderLogin }) {
  const [showProviders, setShowProviders] = useState(false);
  const providersId = useId();
  return (
    <div className="document-page__table-message">
      <p>
        На фото найдена таблица.<br />
        Войдите, чтобы восстановить строки и столбцы.<br />
        Повторно загружать фото не нужно.
      </p>
      <button className="document-improvement__button" type="button" aria-expanded={showProviders} aria-controls={showProviders ? providersId : undefined}
        onClick={() => setShowProviders(true)}>
        Войти и восстановить таблицу
      </button>
      {showProviders && <div id={providersId}>
        <AuthProviderButtons providers={authProviders} compact source="guest_table_restore"
          onProviderLogin={(providerId, options) => onProviderLogin?.(providerId, { ...options, restoreTables: true })} />
      </div>}
      <small>После входа сборка запустится автоматически, если доступна попытка.</small>
    </div>
  );
}

function CopyIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="9" y="9" width="10" height="10" rx="2" ry="2" />
      <path d="M7 15H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2v1" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}

function CopyButton({ label, guideLabel, guidePlacement = "above", guideAtTail = false, copied, disabled, onClick }) {
  const [showGuide, setShowGuide] = useState(() => !hasUsedCopyButton());

  useEffect(() => {
    function hideGuide() {
      setShowGuide(false);
    }

    window.addEventListener(COPY_GUIDE_USED_EVENT, hideGuide);
    return () => window.removeEventListener(COPY_GUIDE_USED_EVENT, hideGuide);
  }, []);

  async function handleCopy() {
    const copiedSuccessfully = await onClick?.();
    if (copiedSuccessfully === true) {
      rememberCopyButtonUse();
      setShowGuide(false);
    }
  }

  return (
    <span className="document-page__copy-wrap">
      {showGuide && guideLabel && (
        <span
          className={`document-page__copy-guide document-page__copy-guide--${guidePlacement} ${guideAtTail ? "document-page__copy-guide--tail-label" : ""}`}
          aria-hidden="true"
        >
          <span>{guideLabel}</span>
          <svg viewBox="0 0 150 44">
            {guidePlacement === "below" ? (
              <>
                <path d="M8 28c68 8 117 1 125-24" />
                <path d="m123 13 10-9 5 13" />
              </>
            ) : (
              <>
                <path d="M8 6c68-13 117-2 125 34" />
                <path d="m123 31 10 9 5-13" />
              </>
            )}
          </svg>
        </span>
      )}
      <button
        className="document-page__copy"
        type="button"
        disabled={disabled}
        onClick={handleCopy}
        title={copied ? "Скопировано" : label}
        aria-label={copied ? "Скопировано" : label}
      >
        {copied ? <CheckIcon /> : <CopyIcon />}
      </button>
    </span>
  );
}

function LockIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="5" y="10" width="14" height="10" rx="2" />
      <path d="M8 10V7a4 4 0 0 1 8 0v3" />
    </svg>
  );
}

function buildFallbackFormattedContent(text) {
  const blocks = String(text || "")
    .split(/\n\s*\n/)
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => ({ type: "paragraph", text: part }));

  return blocks.length > 0 ? { blocks } : null;
}

function renderHighlightedText(value, highlight) {
  const text = String(value || "");
  const phrase = String(highlight || "");
  const searchableText = text.toLocaleLowerCase("ru-RU");
  const searchablePhrase = phrase.toLocaleLowerCase("ru-RU");

  if (!phrase || !searchableText.includes(searchablePhrase)) {
    return text;
  }

  const parts = [];
  let cursor = 0;
  let matchIndex = searchableText.indexOf(searchablePhrase);

  while (matchIndex !== -1) {
    if (matchIndex > cursor) {
      parts.push(text.slice(cursor, matchIndex));
    }
    parts.push(
      <mark className="document-page__correction-highlight" key={`${matchIndex}-${parts.length}`}>
        {text.slice(matchIndex, matchIndex + phrase.length)}
      </mark>
    );
    cursor = matchIndex + phrase.length;
    matchIndex = searchableText.indexOf(searchablePhrase, cursor);
  }

  if (cursor < text.length) {
    parts.push(text.slice(cursor));
  }

  return parts;
}

function getLinkedTextBody(text, title, links) {
  let body = text.trim();
  if (title && body.split(/\r?\n/u, 1)[0].trim() === title) {
    body = body.slice(body.indexOf(title) + title.length).trimStart();
  }
  const addresses = links.flatMap(item => [item.text, item.ocrText]).filter(Boolean)
    .sort((first, second) => second.length - first.length);
  for (const address of new Set(addresses)) {
    const literal = [...address].map(char => char.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&"))
      .join("(?:[\\t ]*\\r?\\n[\\t ]*)?");
    body = body.replace(new RegExp(`(?<![\\p{L}\\p{N}])${literal}(?![\\p{L}\\p{N}/%_#&=+-])`, "gu"), "");
  }
  return body.trim();
}

function getLinkedCodeReview(review, title, links) {
  const addresses = new Set(links.flatMap(item => [item.text, item.ocrText]).filter(Boolean));
  return { ...review, blocks: review.blocks.flatMap(block => {
    if (block.kind === "text") {
      const text = getLinkedTextBody(block.text, title, links);
      return text ? [{ ...block, text }] : [];
    }
    // Older OCR results can classify standalone URLs with query parameters as code.
    const lines = block.lines.filter(line => !addresses.has(line.text.trim()));
    if (!lines.some(line => line.text.trim())) return [];
    return [block.kind === "program" ? block : { ...block, lines }];
  }) };
}

function getLinksWithReview(items, codeReview) {
  if (!items?.length || !codeReview) return items;
  const codeLines = codeReview.blocks.flatMap(block => block.lines || []);
  return items.map(item => {
    const markedLines = codeLines.filter(line => line.text.trim() === item.text
      && (line.uncertain || line.marks?.length));
    if (!markedLines.length) return item;
    const marks = new Set(item.marks);
    for (const line of markedLines) {
      const offset = line.text.length - line.text.trimStart().length;
      for (const index of line.marks || []) {
        if (index >= offset && index < offset + item.text.length) marks.add(index - offset);
      }
    }
    return { ...item, status: item.status === "ready" ? "review" : item.status,
      marks: marks.size ? [...marks] : item.text.split("").map((_, index) => index) };
  });
}

function FormattedContent({ content, highlightedText, formulasByText }) {
  function renderProse(text) {
    return splitAnswerBlanks(text).map((part, index) => index % 2 === 0
      ? <ReactFragment key={index}>{renderHighlightedText(part, highlightedText)}</ReactFragment>
      : <span className="document-page__answer-blank" key={index}><span>{part}</span></span>);
  }

  function renderText(value, format = false) {
    const parts = formulasByText?.get(value);
    return parts ? parts.map((part, index) => typeof part === "string"
      ? <ReactFragment key={index}>{renderProse(part)}</ReactFragment>
      : <span className="document-page__inline-formula" key={index}><FormulaValue formula={part} /></span>)
      : renderProse(format ? formatFormattedLine(value) : String(value ?? ""));
  }
  return (
    <div className="document-page__formatted-content">
      {nestFormattedLists(content.blocks).map((block, index) => {
        if (block.type === "table") {
          const headerRows = getTableHeaderRows(block);
          return (
            <figure className="document-page__table-figure" key={`${block.type}-${index}`}>
              <div className="document-page__table-scroll">
                <table className={`${block.headers.length > 4 ? "document-page__table--compact" : ""} ${headerRows.length > 1 ? "document-page__table--grouped" : ""}`.trim() || undefined}>
                  {headerRows.length > 0 && <thead>{headerRows.map((row,rowIndex)=><tr key={rowIndex}>{row.map(cell=>(
                    <th scope={cell.colSpan>1?"colgroup":"col"} colSpan={cell.colSpan} rowSpan={cell.rowSpan}
                      key={cell.col}>{renderText(cell.text)}</th>
                  ))}</tr>)}</thead>}
                  <tbody>{block.rows.map((row, rowIndex) => (
                    <tr key={rowIndex}>{row.map((cell, cellIndex) => (
                      <td key={cellIndex}
                        className={[
                          cellIndex === block.excelFormulaColumn && "document-page__excel-formula-cell",
                          block.unverifiedCells?.some(cell => cell.row === rowIndex && cell.col === cellIndex) && "document-page__cell-review"
                        ].filter(Boolean).join(" ") || undefined}
                        title={block.unverifiedCells?.find(review=>review.row===rowIndex&&review.col===cellIndex)?.reason
                          || (block.unverifiedCells?.some(cell=>cell.row===rowIndex&&cell.col===cellIndex)?"Сверьте эту ячейку с фото":undefined)}
                      >{renderText(cell)}</td>
                    ))}</tr>
                  ))}</tbody>
                </table>
              </div>
              {Boolean(block.unverifiedCells?.length) && (
                <DocumentResultNotes as="figcaption">Выделенные ячейки требуют сверки с фото.</DocumentResultNotes>
              )}
            </figure>
          );
        }
        if (block.type === "heading") {
          return (
            <h3 key={`${block.type}-${index}`}>
              {renderText(block.text, true)}
            </h3>
          );
        }

        if (block.type === "list") {
          return (
            <FormattedList key={`${block.type}-${index}`} block={block}
              renderText={text => renderText(text)} />
          );
        }

        return (
          <p key={`${block.type}-${index}`} className={block.needsReview ? "document-page__field-review" : undefined}
            title={block.needsReview ? block.reviewReason || "Сверьте эту строку с фото" : undefined}>
            {renderText(block.text, true)}
          </p>
        );
      })}
    </div>
  );
}

function TextCorrections({ corrections, onToggle, onHighlight, updatingId, error }) {
  return (
    <div className="document-page__corrections">
      <p className="document-page__corrections-title">Сделаны замены:</p>
      <div className="document-page__corrections-list" role="list">
        {corrections.map((correction) => {
          const updating = updatingId === correction.id;
          const actionLabel = correction.applied ? "Отменить замену" : "Вернуть замену";

          return (
            <span
              className={`document-page__correction ${correction.applied ? "" : "document-page__correction--inactive"}`}
              role="listitem"
              key={correction.id}
              onMouseEnter={() => onHighlight?.(correction)}
              onMouseLeave={() => onHighlight?.(null)}
            >
              <span className="document-page__correction-control">
                <button
                  className="document-page__correction-change"
                  type="button"
                  onClick={() => onToggle?.(correction)}
                  disabled={!onToggle || Boolean(updatingId)}
                  title={actionLabel}
                >
                  <span className="document-page__correction-original">{correction.original}</span>
                  <span className="document-page__correction-arrow" aria-hidden="true">→</span>
                  <span className="document-page__correction-replacement">{correction.replacement}</span>
                </button>
                <button
                  className="document-page__correction-toggle"
                  type="button"
                  onClick={() => onToggle?.(correction)}
                  disabled={!onToggle || Boolean(updatingId)}
                  title={actionLabel}
                  aria-label={actionLabel}
                >
                  <span aria-hidden="true">{updating ? "…" : correction.applied ? "↶" : "↷"}</span>
                </button>
              </span>
            </span>
          );
        })}
      </div>
      {error && <p className="document-page__corrections-error">{error}</p>}
    </div>
  );
}

function DocumentTextVariants({
  documentId,
  info,
  improvementRequest,
  textQualityMeta,
  copiedMap,
  onCopy,
  onLinkCopySuccess,
  authProviders,
  onProviderLogin,
  onToggleCorrection,
  updatingCorrectionId,
  correctionError,
  isAuthenticated,
  packageRemaining = 0,
  giftRemaining = 0,
  tableTrialAvailable = false,
  tableTrialRemaining,
  onTableReady,
  initialTab,
  activeTab: controlledTab,
  onTabChange,
  onVariantReady,
  promoteTitle = true,
  autoRestoreTables = false,
  autoTablePending = false,
  improvementSection,
  enrichmentPending,
  tableApi = defaultTableApi,
  formulaApi
}) {
  const [tabSelection, setTabSelection] = useState({ documentId: null, tab: "text" });
  const [correctionHighlight, setCorrectionHighlight] = useState({ documentId: null, correctionId: "" });
  const [tableResult, setTableResult] = useState({ documentId: null, info: null });
  const [tablePendingDocumentId, setTablePendingDocumentId] = useState(null);
  const tableRequestInFlight = useRef(false);
  const [tableLoadingDocumentId, setTableLoadingDocumentId] = useState(null);
  const [tableRequestError, setTableRequestError] = useState({ documentId: null, message: "" });
  const processedText = info?.cleanText || "";
  const ocrText = info?.text || "";
  const formulaResult = useDocumentFormulas({ key: documentId, id: info?.formulaGuest ? info.id : info?.filename || documentId,
    guest: Boolean(info?.formulaGuest), initial: info?.formulas, api: formulaApi });
  const formulaState = formulaResult.state;
  const formulaEntries = formulaState?.items || [];
  const originalText = improvementRequest?.originalCleanText || processedText || ocrText;
  const codeReview = info?.codeReview?.blocks?.length ? info.codeReview : null;
  const originalOcrText = codeReview?.sourceText || improvementRequest?.originalOcrText || ocrText;
  const textVariant = codeReview ? getDocumentCodeText(codeReview) : originalText;
  const improvedText = improvementRequest?.status === "improved"
    ? improvementRequest.improvedText || processedText
    : "";
  const improvedContent = improvedText.trim() ? buildManualFormattedContent(improvedText) : null;
  const improvedHasRichContent = improvedContent?.blocks.some((block) => ["table", "list"].includes(block.type));
  const storedFormattedContent = Array.isArray(info?.formattedContent?.blocks)
    && info.formattedContent.blocks.length > 0
    ? restoreLetteredLists(info.formattedContent, ocrText)
    : null;
  const rawFormattedContent = isAuthenticated && !enrichmentPending
    ? improvedText.trim()
      ? improvedContent
      : storedFormattedContent || buildFallbackFormattedContent(originalText)
    : null;
  const baseFormattedContent = promoteTitle ? promoteDocumentTitle(rawFormattedContent, info?.title) : rawFormattedContent;
  const currentTableInfo = tableResult.documentId === documentId
    && (tableResult.info?.tableStatus === "ready" || info?.tableStatus !== "ready")
    ? tableResult.info : info;
  const visibleTableError = tableRequestError.documentId === documentId ? tableRequestError.message : "";
  const tableContent = Array.isArray(currentTableInfo?.tableContent?.blocks)
    ? currentTableInfo.tableContent : null;
  const tableDocumentUnavailable = Boolean(enrichmentPending)
    || info?.status !== "processed";
  const storedTableReady = !tableDocumentUnavailable && currentTableInfo?.tableStatus === "ready" && Boolean(tableContent?.blocks.length);
  const tableAttempts = getTableAttemptState(currentTableInfo);
  const [, refreshRetryTime] = useState(0);
  useEffect(() => {
    if (!tableAttempts.waiting) return undefined;
    const delay = Math.max(0, new Date(currentTableInfo?.tableRetryAfter).getTime() - Date.now());
    const timer = setTimeout(() => refreshRetryTime((value) => value + 1), Math.min(delay + 20, 2147483647));
    return () => clearTimeout(timer);
  }, [currentTableInfo?.tableRetryAfter, tableAttempts.waiting]);
  const formattedMerge = storedTableReady
    ? mergeFormattedTables(baseFormattedContent, tableContent, {
      corrections: info?.corrections || [], allowOcrFallback: !improvedText.trim()
    })
    : { content: baseFormattedContent, merged: false };
  const formulaMerge = mergeFormattedFormulas(formattedMerge.content, formulaEntries);
  const reviewedTables = storedTableReady
    ? mergeFormattedFormulas(tableContent, formulaEntries.filter(item => item.type === "excel"))
    : formulaMerge.excelTable ? { content: { blocks: [formulaMerge.excelTable] }, rendered: formulaMerge.rendered } : null;
  const tableReady = isAuthenticated && !tableDocumentUnavailable && Boolean(reviewedTables);
  const hasTable = info?.hasTable || (!isAuthenticated && formulaState?.hasExcelTable);
  const formattedContent = formulaMerge.content;
  const formattedText = getFormattedText(formattedContent);
  const hideFormatted = codeReview?.codeOnly || (!formulaMerge.inserted.size && isRedundantFormattedVariant({
    content: formattedContent, text: originalText, isAuthenticated, status: info?.status,
    formattedIsRedundant: originalText === (processedText || ocrText) && !improvedText.trim()
      && info?.formattedIsRedundant === true,
    enrichmentPending, hasTable: hasTable || currentTableInfo?.hasTable,
    tableStatus: currentTableInfo?.tableStatus, tableContent
  }));
  const tableLocked = !isAuthenticated || (!tableReady && currentTableInfo?.tableStatus !== "ready"
    && Number(packageRemaining) + Number(giftRemaining) <= 0
    && !(tableTrialRemaining === undefined ? tableTrialAvailable : tableTrialRemaining > 0));
  const tablePending = isAuthenticated && !tableReady && (autoTablePending || tablePendingDocumentId === documentId)
    && currentTableInfo?.tableStatus !== "ready";
  const linkItems = getLinksWithReview(info?.documentLinks?.items, codeReview);
  const hasLinks = Boolean(linkItems?.length);
  const variants = [
    ...(!hideFormatted || hasLinks ? [{ id: "formatted", label: "Оформленный", text: hideFormatted ? textVariant : formattedText,
      formatted: true, linksOnly: hideFormatted, locked: !isAuthenticated && !hideFormatted,
      html: !hideFormatted && formattedContent ? getFormattedHtml(formattedContent) : undefined }] : []),
    ...((hasTable || tableReady) && ["processed", "recognized"].includes(info?.status) ? [{ id: "tables", label: "Таблицы",
      text: tableReady ? getFormattedText(reviewedTables.content) : "", tables: true, locked: tableLocked,
      disabled: tableDocumentUnavailable,
      html: tableReady ? getFormattedHtml(reviewedTables.content) : undefined }] : []),
    ...(!codeReview?.codeOnly && formulaState && formulaState.status !== "empty" ? [{ id: "formulas", label: "Формулы", formulas: true,
      text: formulaEntries.map(item => item.text).join("\n") }] : []),
    { id: "text", label: "Текст", text: textVariant },
    ...(originalOcrText.trim() && (codeReview ? originalOcrText !== textVariant : originalOcrText.trim() !== originalText.trim())
      ? [{ id: "source", label: "Исходный (без замен)", text: originalOcrText }]
      : []),
    ...(improvedText.trim() && improvedText.trim() !== originalText.trim()
      ? [{ id: "improved", label: "Улучшенный", text: improvedText,
        html: improvedHasRichContent ? getFormattedHtml(improvedContent) : undefined }]
      : [])
  ];
  const defaultTab = isAuthenticated && !enrichmentPending && !hideFormatted && !codeReview ? "formatted" : "text";
  const requestedTab = controlledTab ?? (tabSelection.documentId === documentId ? tabSelection.tab : initialTab) ?? defaultTab;
  const activeVariant = variants.find(variant => variant.id === requestedTab && !variant.disabled)
    || variants.find(variant => variant.id === "text");
  const activeTab = activeVariant.id;
  const variantId=activeVariant.id,variantText=activeVariant.text,variantHtml=activeVariant.html;
  const copyPending=Boolean(["tables","formatted"].includes(variantId)
    && (tablePending || (!tableReady && currentTableInfo?.tableStatus === "ready" && !tableContent && !visibleTableError)));
  const formattedAvailable=variants.some(v=>v.id==="formatted"&&!v.disabled&&!v.locked&&!v.linksOnly);
  useEffect(()=>{
    onVariantReady?.({id:variantId,text:variantText,html:variantHtml,formattedAvailable,pending:copyPending});
  },[variantId,variantText,variantHtml,formattedAvailable,copyPending,onVariantReady]);
  useEffect(() => {
    if (tableDocumentUnavailable || tableReady || !["tables", "formatted"].includes(activeTab) || !isAuthenticated || info?.tableStatus !== "ready"
      || info?.tableContent?.blocks?.length
      || (tableResult.documentId === documentId && tableResult.info?.tableContent)) return undefined;
    let cancelled = false;
    tableApi.get(documentId).then((result) => {
      if (!cancelled) setTableResult({ documentId, info: result });
    }).catch(() => {
      if (!cancelled) setTableRequestError({ documentId, message: "Не удалось загрузить сохранённые таблицы." });
    }).finally(() => {
      if (!cancelled) setTableLoadingDocumentId(null);
    });
    setTableLoadingDocumentId(documentId);
    return () => { cancelled = true; };
  }, [activeTab, documentId, info?.tableStatus, info?.tableContent, isAuthenticated, tableApi, tableResult.documentId, tableResult.info?.tableContent, tableDocumentUnavailable, tableReady]);
  const readableText = activeVariant?.text || "";
  const showTextLinks = activeTab === "text" && hasLinks;
  const showLinks = showTextLinks || (activeVariant.formatted && hasLinks);
  const linkedTitle = showTextLinks ? String(info?.title || "").trim() : "";
  const displayedCode = activeTab === "text" && codeReview
    ? (showTextLinks ? getLinkedCodeReview(codeReview, linkedTitle, linkItems) : codeReview)
    : null;
  const hasProgram = displayedCode?.blocks.some(block => block.kind === "program");
  const onlyShortCodes = !hasProgram && displayedCode?.codeOnly && displayedCode.blocks.length === 1;
  const linkedText = showTextLinks && !displayedCode ? getLinkedTextBody(readableText, linkedTitle, linkItems) : "";
  const codeNotes = getCodeNotes(displayedCode);
  const linkReview = showLinks && linkItems.some(item => item.status !== "ready");
  const linkReviewFailed = showLinks && linkItems.some(item => item.status === "unavailable");
  const qualityNote = !activeVariant.formatted && !activeVariant.tables && !activeVariant.formulas && textQualityMeta;
  const links = showLinks && <DocumentLinks key={documentId} documentId={documentId}
    items={linkItems} copiedMap={copiedMap} onCopy={onCopy} onCopySuccess={onLinkCopySuccess}
    CopyButton={CopyButton} formatted={activeVariant.formatted} />;
  const copyActiveVariant = () => onCopy(`text-${activeVariant.id}`, readableText,
    activeVariant.html ? { html: activeVariant.html } : undefined);
  const corrections = Array.isArray(info?.corrections) ? info.corrections : [];
  const highlightedCorrection = correctionHighlight.documentId === documentId
    ? corrections.find((correction) => correction.id === correctionHighlight.correctionId)
    : null;
  const highlightedText = highlightedCorrection
    ? (highlightedCorrection.applied ? highlightedCorrection.replacement : highlightedCorrection.original)
    : "";
  const showCorrections = info?.hasRecognitionErrors === true
    && corrections.length > 0
    && !activeVariant.linksOnly
    && !(codeReview && activeVariant.id === "text")
    && !["source", "improved", "tables", "formulas"].includes(activeVariant.id);

  const handleRestoreTables = useCallback(async function handleRestoreTables() {
    if (tableDocumentUnavailable || tableReady || tablePending || tableLocked || tableAttempts.disabled || tableRequestInFlight.current) return;
    tableRequestInFlight.current = true;
    setTableRequestError({ documentId, message: "" });
    setTablePendingDocumentId(documentId);
    try {
      const result = await tableApi.restore(documentId);
      setTableResult({ documentId, info: result });
      if (result.tableStatus === "ready") onTableReady?.();
    } catch (error) {
      const code = error.response?.data?.error;
      if (["TABLE_DOCUMENT_NOT_READY", "TABLE_ATTEMPT_LIMIT", "TABLE_RETRY_NOT_USEFUL", "TABLE_RETRY_LATER"].includes(code) && error.response?.data?.info) {
        setTableResult({ documentId, info: error.response.data.info });
        return;
      }
      const message = code === "TABLE_BUSY"
        ? "Таблица уже обрабатывается. Повторите через минуту."
        : code === "TABLE_PACKAGE_REQUIRED"
          ? `${tableLimitMessage} ${tablePackageMessage}`
          : "Не удалось восстановить таблицу. Попробуйте позже.";
      setTableRequestError({ documentId, message });
    } finally {
      tableRequestInFlight.current = false;
      setTablePendingDocumentId(null);
    }
  }, [documentId, onTableReady, tableApi, tableAttempts.disabled, tableDocumentUnavailable, tableLocked, tablePending, tableReady]);

  useEffect(() => {
    if (!autoRestoreTables || !isAuthenticated || !info) return;
    if (!consumePendingTableRestore(documentId)) return;
    if (canAutoRestoreTables({ isAuthenticated, info: currentTableInfo, tableLocked, enrichmentPending })) {
      void handleRestoreTables();
    }
  }, [autoRestoreTables, currentTableInfo, documentId, enrichmentPending, handleRestoreTables, info, isAuthenticated, tableLocked]);

  function handleCorrectionHighlight(correction) {
    setCorrectionHighlight({
      documentId,
      correctionId: correction?.id || ""
    });
  }

  function selectTab(tab) {
    setTabSelection({ documentId, tab });
    onTabChange?.(tab);
  }

  const tableProgress = <p className="document-page__table-progress" role="status">Собираем таблицу…</p>;

  return (
    <section className="document-page__text">
      <DocumentScreenStyles />
      <div className="document-page__text-tabs" role="tablist" aria-label="Варианты текста">
        {variants.map((variant) => (
          <button
            className={`document-page__text-tab ${activeVariant.id === variant.id ? "document-page__text-tab--active" : ""} ${variant.tables && !variant.disabled && !tableReady && tableAttempts.failed ? "document-page__text-tab--failed" : ""}`}
            type="button"
            role="tab"
            aria-selected={activeVariant.id === variant.id}
            disabled={variant.disabled}
            aria-label={variant.disabled ? undefined : variant.tables && tablePending ? "Таблицы — собираем" : variant.tables && !isAuthenticated ? "Таблицы — восстановить после входа" : variant.tables && variant.locked ? "Таблицы — нужен пакет обработок" : variant.tables && !tableReady && tableAttempts.failed ? "Таблицы — не получилось" : variant.tables && !tableReady && currentTableInfo?.tableStatus !== "ready"
              ? "Таблицы не собраны. Собрать?" : undefined}
            title={variant.disabled ? "Сначала повторите обработку документа." : variant.tables && tablePending ? "Собираем таблицу…" : variant.tables && !isAuthenticated ? "Войдите, чтобы восстановить таблицу" : variant.tables && variant.locked ? "Пополните пакет обработок" : variant.tables && !tableReady && tableAttempts.failed ? "Не получилось собрать таблицы" : variant.tables && !tableReady && currentTableInfo?.tableStatus !== "ready"
              ? "Таблицы не собраны. Собрать?" : undefined}
            key={variant.id}
            onClick={() => selectTab(variant.id)}
          >
            {variant.label}
            {variant.tables && tablePending && <span className="gallery__upload-spinner upload-status-spinner" aria-hidden="true" />}
            {variant.tables && !variant.locked && !tablePending && !variant.disabled && !tableReady && tableAttempts.failed && <span className="document-page__table-failed" aria-hidden="true">!</span>}
            {variant.tables && isAuthenticated && !tablePending && !variant.disabled && !tableReady && !tableAttempts.failed && currentTableInfo?.tableStatus !== "ready" && (
              <span className="document-page__table-cue" aria-hidden="true">?</span>
            )}
            {variant.locked && !tablePending && !variant.disabled && <LockIcon />}
          </button>
        ))}
      </div>
      {tablePending && !activeVariant.tables && !activeVariant.formatted && tableProgress}

      {activeVariant.formulas ? (
        <DocumentFormulas result={formulaResult} entries={formulaEntries} inserted={formulaMerge.inserted}
          placementAvailable={Boolean(formattedMerge.content)} copiedMap={copiedMap} onCopy={onCopy} CopyButton={CopyButton} />
      ) : activeVariant.tables ? (
        <div className="document-page__table-panel">
          {tablePending ? tableProgress : tableReady ? (
            <>
              <div className="document-page__text-body">
                <FormattedContent content={reviewedTables.content} highlightedText="" formulasByText={reviewedTables.rendered} />
                <CopyButton
                  label="Скопировать таблицы в Word или Excel"
                  guideLabel="Копировать таблицы"
                  copied={Boolean(copiedMap?.["text-tables"])}
                  onClick={copyActiveVariant}
                />
              </div>
              <p className="document-page__table-full-text">
                Здесь только таблицы, можете скопировать только их.
                <br />
                Чтобы увидеть полный текст с таблицами и скопировать всё, переключитесь во вкладку{" "}
                <button type="button" onClick={() => selectTab("formatted")}>«Оформленный»</button>.
              </p>
            </>
          ) : tableAttempts.blocked ? (
            <div className="document-page__table-message" role="status">
              <p>{tableFailureMessage(currentTableInfo)}</p>
              <button className="document-improvement__button" type="button" disabled>Собрать таблицы</button>
            </div>
          ) : tableAttempts.exhausted ? (
            <div className="document-page__table-message" role="status">
              <p>Не удалось собрать таблицы в этом документе.</p>
              <button className="document-improvement__button" type="button" disabled>Собрать таблицы</button>
            </div>
          ) : tableLocked ? (
            isAuthenticated ? (
              <div className="document-page__table-message">
                <p>{tableLimitMessage}<br />{tablePackageMessage}</p>
                <a className="processing-package-button" href="/packages">Пополнить пакет</a>
              </div>
            ) : (
              <TableLoginPrompt
                authProviders={authProviders}
                onProviderLogin={onProviderLogin}
              />
            )
          ) : currentTableInfo?.tableStatus === "ready" ? (
            <div className="document-page__table-message">
              <p>{tableLoadingDocumentId === documentId ? "Загружаем сохранённые таблицы…" :
                visibleTableError || "Сохранённые таблицы пока недоступны. Откройте вкладку ещё раз."}</p>
            </div>
          ) : (
            <div className="document-page__table-message">
              {tableAttempts.failed && <p>{tableFailureMessage(currentTableInfo)}</p>}
              {(!currentTableInfo?.tableStatus || currentTableInfo.tableStatus === "not_started") && (
                <p>Похоже, на фото есть таблицы.<br />Попробовать собрать их, сохранив расположение строк и столбцов?</p>
              )}
              {visibleTableError && <p role="alert">{visibleTableError}</p>}
              {tableAttempts.waiting && <p role="status">Повторить сборку можно будет чуть позже.</p>}
              <button className="document-improvement__button" type="button" onClick={() => handleRestoreTables()} disabled={tableAttempts.disabled}>
                {tableAttempts.failed ? "Попробовать ещё раз" : "Собрать таблицы"}
              </button>
              {Number(packageRemaining) + Number(giftRemaining) <= 0 && (
                <small>{tableTrialRemaining === undefined
                  ? `Первые ${TABLE_TRIAL_LIMIT} успешные сборки бесплатны.`
                  : `Остаток бесплатных сборок — ${tableTrialRemaining}.`}
                  <br />Неудачная сборка не расходует лимит.</small>
              )}
            </div>
          )}
        </div>
      ) : activeVariant.linksOnly ? null
      : activeVariant.formatted && isAuthenticated && copyPending ? (
        <div className="document-page__formatted">
          <div className="document-page__table-message" role="status">
            <span className="gallery__upload-spinner upload-status-spinner" aria-hidden="true" />
            <p>Обработка текста…</p>
          </div>
        </div>
      ) : activeVariant.formatted ? (
        <div className="document-page__formatted">
          {storedTableReady && !formattedMerge.merged && !baseFormattedContent?.blocks.some((block) => block.type === "table") && (
            <p className="document-page__table-message">{baseFormattedContent?.blocks.some((block) => block.type === "table_source")
              ? "Таблицы доступны во вкладке «Таблицы», но не появились в оформленном тексте. Попробуйте загрузить документ заново."
              : "Таблица не появилась в оформленном тексте? Загрузите документ заново."}</p>
          )}
          {formattedContent ? (
            <div className="document-page__text-body">
              <FormattedContent content={formulaMerge.displayContent} highlightedText={highlightedText}
                formulasByText={formulaMerge.rendered} />
              <CopyButton
                label="Скопировать оформленный текст"
                guideLabel="Копировать текст целиком"
                copied={Boolean(copiedMap?.["text-formatted"])}
                onClick={copyActiveVariant}
              />
            </div>
          ) : enrichmentPending && isAuthenticated ? (
            <div className="document-page__format-login">
              <p>{getAiUnavailableMessage(info?.error)}</p>
            </div>
          ) : (
            <DocumentLoginPrompt
              message="Оформленный вариант доступен после входа."
              authProviders={authProviders}
              onProviderLogin={onProviderLogin}
            />
          )}
        </div>
      ) : (
        <div className="document-page__text-body">
          {showTextLinks
            ? <div className="document-page__linked-text">
              {linkedTitle && <h3>{linkedTitle}</h3>}
              {links}
              {displayedCode?.blocks.length > 0
                ? <DocumentCodeBlocks review={displayedCode} copiedMap={copiedMap} onCopy={onCopy} CopyButton={CopyButton} />
                : linkedText && <p>{renderHighlightedText(linkedText, highlightedText)}</p>}
            </div>
            : displayedCode
            ? <DocumentCodeBlocks review={displayedCode} copiedMap={copiedMap} onCopy={onCopy} CopyButton={CopyButton} />
            : activeVariant.id === "improved" && improvedHasRichContent
            ? <FormattedContent content={improvedContent} highlightedText={highlightedText} />
            : <p>{readableText
              ? renderHighlightedText(readableText, highlightedText)
              : "Текст пока не загружен."}</p>}
          {readableText && (showTextLinks || !onlyShortCodes) && (
            <CopyButton
              label={hasProgram && displayedCode.codeOnly ? "Скопировать программный код" : "Скопировать текст"}
              guideLabel="Копировать текст целиком"
              copied={Boolean(copiedMap?.[`text-${activeVariant.id}`])}
              onClick={copyActiveVariant}
            />
          )}
        </div>
      )}

      {activeVariant.formatted && links}

      {showCorrections && (
        <TextCorrections
          corrections={corrections}
          onToggle={onToggleCorrection}
          onHighlight={handleCorrectionHighlight}
          updatingId={updatingCorrectionId}
          error={correctionError}
        />
      )}
      {improvementSection && !["source", "tables", "formulas"].includes(activeVariant.id) && (
        <div className="document-page__improvement-inline">{improvementSection}</div>
      )}
      {(linkReview || codeNotes.failed || codeNotes.uncertain || codeNotes.indentation || qualityNote) && <DocumentResultNotes>
        {linkReview && <p>Сверьте отмеченные ссылки с фото.</p>}
        {linkReviewFailed && <p>Для части ссылок автоматическая сверка не удалась. Показан текст распознавания.</p>}
        {codeNotes.failed && <p role="status">Перепроверка кода не удалась. Показан текст распознавания.</p>}
        {codeNotes.uncertain && <p>Сверьте выделенные места с фото.</p>}
        {codeNotes.indentation && <p>Сверьте пробелы и табуляцию в отступах, если это важно для программы.</p>}
        {qualityNote && <p>Пометка: {textQualityMeta.label.toLowerCase()}</p>}
      </DocumentResultNotes>}
    </section>
  );
}

export { CopyButton };
export default DocumentTextVariants;
