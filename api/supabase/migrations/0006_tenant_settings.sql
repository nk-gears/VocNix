-- 003-tenant-onboarding: schema additions (data-model.md)
alter table organizations add column contact_email text;
alter table organizations add column contact_phone text;
alter table organizations add column logo_url text;

-- Public-read bucket for organization logos (research.md #3). Uploads are
-- written server-side only (service role), never directly from the browser,
-- so the Pro/Enterprise plan gate stays server-authoritative.
insert into storage.buckets (id, name, public)
values ('organization-logos', 'organization-logos', true)
on conflict (id) do nothing;

create policy "Public read access for organization logos"
  on storage.objects for select
  using (bucket_id = 'organization-logos');
