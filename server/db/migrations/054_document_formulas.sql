alter table document_ocr_layouts add column if not exists formula_state jsonb
  check (formula_state is null or jsonb_typeof(formula_state) = 'object');
