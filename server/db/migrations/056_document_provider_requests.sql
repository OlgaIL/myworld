alter table photos add column provider_requests_id uuid not null default gen_random_uuid();
alter table guest_documents add column provider_requests_id uuid not null default gen_random_uuid();

create or replace view guest_documents_visible as
  select * from guest_documents
  union all
  select (jsonb_populate_record(null::guest_documents,
    to_jsonb(p) || jsonb_build_object(
      'id', c.guest_document_id, 'guest_session_id', c.guest_session_id,
      'status', 'claimed', 'claimed_photo_id', p.id, 'claimed_at', c.claimed_at,
      'expires_at', c.expires_at
    ))).*
  from guest_document_claims c join photos p on p.id = c.photo_id;

-- Random keys preserve aggregate statistics when uploads are removed.
create table document_provider_requests (
  source_id uuid primary key,
  cohort_document_id uuid not null,
  started_at timestamptz,
  google_ocr integer not null check (google_ocr >= 0),
  timeweb_formatting integer not null check (timeweb_formatting >= 0),
  timeweb_followup integer not null check (timeweb_followup >= 0)
);

create index document_provider_requests_start_idx on document_provider_requests (started_at)
  where started_at is not null;
create index document_provider_requests_cohort_idx on document_provider_requests (cohort_document_id);
