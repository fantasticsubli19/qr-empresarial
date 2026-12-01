-- QR EMPRESARIAL: ejecutar en Supabase SQL Editor
create extension if not exists pgcrypto;

create table if not exists public.companies (
  id uuid primary key default gen_random_uuid(),
  business_name text not null,
  contact_email text,
  phone text,
  owner_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.qr_codes (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  name text not null,
  slug text not null unique,
  destination_url text not null check (destination_url ~* '^https?://'),
  status text not null default 'active' check (status in ('active','inactive')),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.scan_events (
  id uuid primary key default gen_random_uuid(),
  qr_code_id uuid not null references public.qr_codes(id) on delete cascade,
  scanned_at timestamptz not null default now(),
  user_agent text,
  referer text
);

create index if not exists idx_companies_owner on public.companies(owner_id);
create index if not exists idx_qr_company on public.qr_codes(company_id);
create index if not exists idx_qr_slug on public.qr_codes(slug);
create index if not exists idx_scans_qr_date on public.scan_events(qr_code_id,scanned_at desc);

alter table public.companies enable row level security;
alter table public.qr_codes enable row level security;
alter table public.scan_events enable row level security;

drop policy if exists owner_manage_companies on public.companies;
create policy owner_manage_companies on public.companies
for all to authenticated
using (owner_id = (select auth.uid()))
with check (owner_id = (select auth.uid()));

drop policy if exists owner_manage_qr on public.qr_codes;
create policy owner_manage_qr on public.qr_codes
for all to authenticated
using (exists(select 1 from public.companies c where c.id=company_id and c.owner_id=(select auth.uid())))
with check (
  created_by = (select auth.uid()) and
  exists(select 1 from public.companies c where c.id=company_id and c.owner_id=(select auth.uid()))
);

drop policy if exists owner_read_scans on public.scan_events;
create policy owner_read_scans on public.scan_events
for select to authenticated
using (exists(
  select 1 from public.qr_codes q
  join public.companies c on c.id=q.company_id
  where q.id=qr_code_id and c.owner_id=(select auth.uid())
));

-- Los escaneos solo se insertan desde la Edge Function con la clave de servidor.
