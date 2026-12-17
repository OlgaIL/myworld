import assert from "node:assert/strict";
import test from "node:test";
import { tablesToContent, validateTableLayout, validateTablePayload } from "../services/documentTableService.js";
import { isTableSuspected } from "../utils/tableDetection.js";
import { findBorderlessValueTable, hasAlignedShortValueRows } from "../utils/borderlessTable.js";
import { findNumericTable } from "../utils/numericTable.js";
import { enrichWithVerifiedOcrLayout } from "../services/ocrLayoutService.js";
import { locateTableLayouts } from "../utils/tableLayout.js";
import { validateTablesAgainstImageGrid } from "../utils/tableImageGrid.js";

test("validates a headerless equation grid without sacrificing the first numbered row", () => {
  const rows = [["1", "x² = 4", "4", "x − 1 = 0"], ["2", "x³ = 8", "5", "x + 1 = 0"],
    ["3", "x⁴ = 16", "6", "x − 2 = 0"]];
  const map = { status: "detected", tables: [{ id: "grid-1", headerEnd: 0, columns: [{}, {}, {}, {}],
    ys: [0, 20, 40, 60], dataRows: rows.map((cells, i) => ({ cells, sourceRow: i + 1, bounds: [20 * i, 20 * (i + 1)] })) }] };
  const table = { gridId: "grid-1", headers: [], rows, sourceRows: [1, 2, 3] };
  assert.throws(() => validateTablePayload({ tables: [table] }), error => error.diagnostic?.reason === "COLUMN_COUNT");
  const [parsed] = validateTablePayload({ tables: [table] }, { headerlessWidths: { "grid-1": 4 } });
  assert.equal(validateTablesAgainstImageGrid([parsed], map).valid, true);
  const missing = { ...parsed, rows: parsed.rows.slice(1), sourceRows: [2, 3] };
  assert.equal(validateTablesAgainstImageGrid([missing], map).reason, "TABLE_GRID_ROWS_MISSING");
});

const table = {
  title: "Таблица 17 — Вводы, МВт",
  headers: ["Наименование", "2027 г.", "2028 г.", "2029 г."],
  rows: [
    ["Всего", "216,8", "221,0", "530,6"],
    ["ТЭС", "–", "–", "460,0"],
    ["СЭС", "216,8", "221,0", "70,6"]
  ]
};

function annotation(description, x, y) {
  return { description, boundingPoly: { vertices: [
    { x, y }, { x: x + 35, y }, { x: x + 35, y: y + 12 }, { x, y: y + 12 }
  ] } };
}

function tableAnnotations() {
  const words = [annotation("page", 0, 0)];
  for (let col = 1; col < table.headers.length; col++) {
    words.push(annotation(String(2026 + col), 30 + col * 110, 40));
  }
  for (let row = 0; row < table.rows.length; row++) {
    table.rows[row].forEach((cell, col) => {
      if (cell !== "–") words.push(annotation(cell, 30 + col * 110, 80 + row * 30));
    });
  }
  return words;
}

test("rebuilds aligned numeric rows without a header and corrects unreadable metadata", async () => {
  const rows = [["192", "43", "8"], ["189", "113", "28"], ["34785", "86", "20"],
    ["35033", "81", "21"], ["34869", "147", "37"]];
  const words = rows.flatMap((row, i) => row.map((value, col) => annotation(value, 65 + col * 160, 10 + i * 33)));
  const layout = { text: rows.flat().join("\n"), textAnnotations: [annotation("page", 0, 0), ...words] };
  assert.deepEqual(findNumericTable(layout), { headers: [], rows });
  assert.equal(isTableSuspected({ ocr_text: layout.text }, layout), true);
  assert.equal(findNumericTable({ ...layout, textAnnotations: layout.textAnnotations.slice(0, -1) }), null);
  const enrich = async () => ({ title: "Неразборчивый текст", textQuality: "no_meaningful_text",
    notes: "Набор чисел без смысловой нагрузки.", hasTable: false });
  assert.deepEqual(await enrichWithVerifiedOcrLayout(layout.text, {}, { layout, enrich }),
    { title: "Таблица с числами", textQuality: "", notes: "", hasTable: true });
});
test("pairs right-aligned measurements with wrapped labels and reference lines", () => {
  const words = [annotation("page", 0, 0), annotation("Документ", 30, 30)];
  for (const [index, label] of ["Т4 свободный", "Второй", "Третий", "Четвёртый", "Пятый"].entries()) {
    const y = 110 + index * 75;
    words.push(annotation(label, 30, y), annotation(`${index + 2},5 ммоль/л`, 870, y),
      annotation("Пояснение к показателю", 30, y + 23), annotation("1 - 9 ммоль/л", 870, y + 23));
  }
  const result = findBorderlessValueTable({ width: 1000, textAnnotations: words });
  assert.equal(result.rows.length, 5);
  assert.deepEqual(result.rows[0], ["Т4 свободный\nПояснение к показателю", "2,5 ммоль/л\n1 - 9 ммоль/л"]);
  assert.equal(result.before, "Документ");
});

test("recognizes aligned short values and accepts only a separately verified OCR conflict", () => {
  const words = [annotation("page", 0, 0), annotation("Предмет", 40, 35), annotation("Оценка", 850, 35)];
  const labels = ["Первый", "Второй", "Третий", "Четвёртый", "Пятый", "Шестой"];
  for (const [i, label] of labels.entries()) {
    words.push(annotation(label, 40, 90 + i * 32), annotation(i === 3 ? "50" : "5", 850, 90 + i * 32));
  }
  const grid = [{ title: "", headers: ["Предмет", "Оценка"], rows: labels.map(label => [label, "5"]) }];
  assert.equal(hasAlignedShortValueRows({ width: 1000, textAnnotations: words }), true);
  const unchecked = locateTableLayouts(grid, words);
  assert.equal(unchecked.reason, "CELL_VALUE_MISMATCH");
  assert.deepEqual(unchecked.at, [0, 3, 1]);
  assert.equal(unchecked.cellBox.text, "50");
  assert.equal(locateTableLayouts(grid, words, { verifiedCells: new Set(["0:3:1"]) }).valid, true);
});

test("validates rows and columns against independent OCR coordinates", () => {
  assert.deepEqual(validateTableLayout([table], tableAnnotations()), { valid: true, reason: null });
  assert.equal(tablesToContent([table]).blocks[1].rows[0][3], "530,6");
});

test("preserves empty leading supplier codes while checking the remaining columns", () => {
  const sparse = { title: "Поставщики", headers: ["Код", "Поставщик", "Сумма"],
    rows: [["", "Альфа", "283,54"], ["", "Бета", "50,00"]] };
  const annotations = [annotation("page", 0, 0), annotation("Код", 30, 40),
    annotation("Поставщик", 140, 40), annotation("Сумма", 250, 40),
    annotation("Альфа", 140, 80), annotation("283,54", 250, 80),
    annotation("Бета", 140, 110), annotation("50,00", 250, 110)];
  assert.deepEqual(validateTablePayload({ tables: [sparse] }), [sparse]);
  assert.equal(validateTableLayout([sparse], annotations).valid, true);
  const shifted = structuredClone(sparse);
  shifted.rows[1] = ["", "50,00", "Бета"];
  assert.equal(validateTableLayout([shifted], annotations).valid, false);
  assert.throws(() => validateTablePayload({ tables: [{ ...sparse, rows: [["", "", ""], sparse.rows[1]] }] }), /TABLE_INVALID_STRUCTURE/);
});

test("rejects a transposed table even if all numbers are present", () => {
  const transposed = { title: table.title, headers: ["Наименование", "Всего", "ТЭС", "СЭС"],
    rows: [
      ["2027 г.", "216,8", "–", "216,8"],
      ["2028 г.", "221,0", "–", "221,0"],
      ["2029 г.", "530,6", "460,0", "70,6"]
    ] };
  assert.equal(validateTableLayout([transposed], tableAnnotations()).valid, false);
});

test("rejects invented or shifted values and ragged model output", () => {
  const shifted = structuredClone(table);
  shifted.rows[0][1] = "999,9";
  assert.equal(validateTableLayout([shifted], tableAnnotations()).valid, false);
  assert.throws(() => validateTablePayload({ tables: [{ ...table,
    rows: [["Всего", "216,8"]] }] }), /TABLE_INVALID_STRUCTURE/);
});

test("accepts a visually identical Latin OCR label only when row values and coordinates match", () => {
  const bill = { title: "", headers: ["Вид услуги", "2027 г."],
    rows: [["ХВС", "255,79"], ["Итого", "3969,25"]] };
  const annotations = [annotation("page", 0, 0),
    annotation("Вид", 30, 40), annotation("2027", 140, 40),
    annotation("XBC", 30, 80), annotation("255,79", 140, 80),
    annotation("Итого", 30, 110), annotation("3969,25", 140, 110)];
  assert.equal(validateTableLayout([bill], annotations).valid, true);
  const wrong = structuredClone(bill);
  wrong.rows[0][1] = "255,78";
  assert.equal(validateTableLayout([wrong], annotations).valid, false);
});

test("detects printed captions and tabular OCR without opening numeric prose", () => {
  assert.equal(isTableSuspected({ has_table: true }), true);
  assert.equal(isTableSuspected({ ocr_text: "Величина представлена в таблице 18." }), false);
  assert.equal(isTableSuspected({ ocr_text: "Таблица 18 – Установленная мощность\nВсего" }), true);
  assert.equal(isTableSuspected({ ocr_text: `Расчет размера платы за горячую воду
Вид услуги
Ед.изм.
Норматив потребления
Объем потребления
Тариф, руб.
Начислено
Отопление
Гкал
0,018100
0,964644
1 766,50
1 704,04
ГВС: тепловая энергия
Гкал
0,066100
0,764711
1 766,50
1 350,86
Холодная вода для ГВС
м3
3,300000
11,569000
26,09
301,84
Итого
3 969,25` }), true);
  assert.equal(isTableSuspected({ ocr_text: `Счёт за горячую воду
Тариф пересмотрен в мае.
Начислено за период 1500 рублей.
Итого к оплате 1500 рублей.
Для расчёта использовали показания 11,569 и 0,764711.` }), false);
});
