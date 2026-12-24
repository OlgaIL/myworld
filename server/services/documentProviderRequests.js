import { AsyncLocalStorage } from "node:async_hooks";
import { query } from "../db/index.js";

const activeCounts = new AsyncLocalStorage();

export function measureDocumentProviderRequests(record, { initial = false, guest = false, persist = query } = {}) {
  const counts = { googleOcr: 0, timewebFormatting: 0, timewebFollowup: 0 };
  const startedAt = initial ? new Date() : null;
  let flushed = false;
  return {
    run: execute => activeCounts.run(counts, execute),
    async flush() {
      if (flushed || !record.provider_requests_id) return;
      flushed = true;
      if (!initial && !Object.values(counts).some(Boolean)) return;
      try {
        await persist(`insert into document_provider_requests
          (source_id, cohort_document_id, started_at, google_ocr, timeweb_formatting, timeweb_followup)
          values ($1, coalesce((select document_id from document_pages where photo_id = $2), $1),
            $3, $4, $5, $6)
          on conflict (source_id) do update set
            cohort_document_id = case when document_provider_requests.started_at is null
              then excluded.cohort_document_id else document_provider_requests.cohort_document_id end,
            started_at = least(document_provider_requests.started_at, excluded.started_at),
            google_ocr = document_provider_requests.google_ocr + excluded.google_ocr,
            timeweb_formatting = document_provider_requests.timeweb_formatting + excluded.timeweb_formatting,
            timeweb_followup = document_provider_requests.timeweb_followup + excluded.timeweb_followup`,
        [record.provider_requests_id, guest ? null : record.id, startedAt,
          counts.googleOcr, counts.timewebFormatting, counts.timewebFollowup]);
      } catch (error) {
        console.error("[document-provider-requests] write failed", { code: error?.code || "UNKNOWN" });
      }
    }
  };
}

export async function withDocumentProviderRequests(record, options, execute) {
  const measurement = measureDocumentProviderRequests(record, options);
  try { return await measurement.run(execute); }
  finally { await measurement.flush(); }
}

export function countGoogleOcrRequest() {
  const counts = activeCounts.getStore();
  if (counts) counts.googleOcr++;
}

export function measuredTimewebFetch(kind, send = globalThis.fetch) {
  return (...args) => {
    const counts = activeCounts.getStore();
    if (counts) counts[kind]++;
    return send(...args);
  };
}

export async function getDocumentProviderRequests(pages, execute = query) {
  const ids = pages.map(page => page.provider_requests_id).filter(Boolean);
  if (!ids.length) return null;
  const { rows: [totals] } = await execute(`select count(*)::int as measured_pages,
    count(started_at)::int as enrolled_pages, sum(google_ocr)::int as google_ocr,
    sum(timeweb_formatting)::int as timeweb_formatting, sum(timeweb_followup)::int as timeweb_followup
    from document_provider_requests where source_id = any($1::uuid[])`, [ids]);
  if (!totals.measured_pages) return null;
  return { googleOcr: totals.google_ocr, timewebFormatting: totals.timeweb_formatting,
    timewebFollowup: totals.timeweb_followup, partial: totals.enrolled_pages < pages.length };
}

export async function getDocumentProviderRequestAverages(hours, execute = query) {
  // Keep the original grouping for statistics even if the archive is reorganized later.
  const { rows: [totals] } = await execute(`with cohort as (
    select distinct cohort_document_id from document_provider_requests
    where started_at >= now() - ($1::int * interval '1 hour')
  ), documents as (
    select c.cohort_document_id, sum(r.google_ocr) as google_ocr,
      sum(r.timeweb_formatting + r.timeweb_followup) as timeweb
    from cohort c join document_provider_requests r using (cohort_document_id)
    where r.started_at is not null
    group by c.cohort_document_id
    having min(r.started_at) >= now() - ($1::int * interval '1 hour')
  )
  select count(*)::int as documents, avg(google_ocr)::float8 as google_ocr, avg(timeweb)::float8 as timeweb
  from documents`, [hours]);
  return { documents: totals.documents, googleOcr: totals.google_ocr, timeweb: totals.timeweb };
}
