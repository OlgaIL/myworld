alter table photos add column if not exists document_links jsonb;
alter table guest_documents add column if not exists document_links jsonb;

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
