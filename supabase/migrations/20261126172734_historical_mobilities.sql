create table public.historical_mobilities (
  id uuid primary key default gen_random_uuid(),
  period text not null check (period ~ '^[0-9]{4}-(I|II)$'),
  full_name text not null check (trim(full_name) <> ''),
  email text not null check (email = lower(trim(email)) and email ~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$'),
  origin text not null check (trim(origin) <> ''),
  destination text not null check (trim(destination) <> ''),
  program text,
  created_at timestamptz not null default now()
);
create unique index historical_mobility_identity on public.historical_mobilities
  (email, period, lower(trim(origin)), lower(trim(destination)));
alter table public.historical_mobilities enable row level security;
revoke all on public.historical_mobilities from public, anon, authenticated;
grant select, insert on public.historical_mobilities to authenticated;

create policy historical_import on public.historical_mobilities for insert to authenticated
  with check (public.has_role('ADMIN_OCRI'));
create policy historical_read on public.historical_mobilities for select to authenticated
  using (public.has_role('ADMIN_OCRI') or (
    email = lower((select auth.jwt()->>'email'))
    and (public.has_role('ESTUDIANTE_UNSAAC') or public.has_role('ESTUDIANTE_EXTERNO'))
    and exists (select 1 from public.profiles p join public.university_email_domains d
      on d.university_id = p.university_id and d.email_domain = split_part(historical_mobilities.email, '@', 2)
      where p.user_id = (select auth.uid()) and p.email_verified_at is not null and p.email = historical_mobilities.email
      and d.is_active and d.is_verified)
  ));

create function public.import_historical_mobilities(records jsonb) returns integer
language plpgsql security invoker set search_path = '' as $$
declare imported integer;
begin
  if not public.has_role('ADMIN_OCRI') then raise exception 'Solo OCRI puede importar'; end if;
  insert into public.historical_mobilities(period,full_name,email,origin,destination,program)
  select r.period,r.full_name,r.email,r.origin,r.destination,r.program
  from jsonb_to_recordset(records) as r(period text,full_name text,email text,origin text,destination text,program text)
  on conflict do nothing;
  get diagnostics imported = row_count;
  return imported;
end;
$$;
revoke all on function public.import_historical_mobilities(jsonb) from public, anon;
grant execute on function public.import_historical_mobilities(jsonb) to authenticated;
