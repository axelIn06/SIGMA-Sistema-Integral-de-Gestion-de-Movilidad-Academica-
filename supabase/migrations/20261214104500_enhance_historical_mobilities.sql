-- Extiende el historial importado del sistema anterior para vincular
-- automáticamente por código universitario (además del correo), registrar
-- ámbito/DNI/confirmación y considerar estas movilidades en los límites.

alter table public.historical_mobilities
  add column if not exists student_code text,
  add column if not exists dni text,
  add column if not exists mobility_scope text not null default 'INTERNACIONAL',
  add column if not exists confirmed boolean not null default true;

-- Completa el código universitario en registros ya importados cuyo correo
-- corresponda al patrón institucional UNSAAC (6 dígitos).
update public.historical_mobilities
set student_code = split_part(email, '@', 1)
where student_code is null
  and email ~ '^[0-9]{6}@';

alter table public.historical_mobilities
  alter column email drop not null;

alter table public.historical_mobilities
  drop constraint if exists historical_mobilities_email_check,
  drop constraint if exists historical_mobilities_identity_check,
  drop constraint if exists historical_mobilities_student_code_check,
  drop constraint if exists historical_mobilities_dni_check,
  drop constraint if exists historical_mobilities_mobility_scope_check;

alter table public.historical_mobilities
  add constraint historical_mobilities_email_check
    check (
      email is null
      or (email = lower(trim(email)) and email ~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$')
    ),
  add constraint historical_mobilities_student_code_check
    check (
      student_code is null
      or (student_code = lower(trim(student_code)) and student_code ~ '^[a-z0-9]{4,20}$')
    ),
  add constraint historical_mobilities_dni_check
    check (dni is null or dni ~ '^[0-9]{8,15}$'),
  add constraint historical_mobilities_mobility_scope_check
    check (mobility_scope in ('NACIONAL', 'INTERNACIONAL')),
  add constraint historical_mobilities_identity_check
    check (email is not null or student_code is not null);

drop index if exists public.historical_mobility_identity;
create unique index historical_mobility_identity
  on public.historical_mobilities (
    coalesce(student_code, email),
    period,
    lower(trim(origin)),
    lower(trim(destination))
  );

create index if not exists historical_mobilities_student_code_idx
  on public.historical_mobilities (student_code)
  where student_code is not null;

create index if not exists historical_mobilities_email_idx
  on public.historical_mobilities (email)
  where email is not null;

grant delete on public.historical_mobilities to authenticated;

drop policy if exists historical_delete on public.historical_mobilities;
create policy historical_delete
  on public.historical_mobilities
  for delete
  to authenticated
  using (public.has_role('ADMIN_OCRI'));

-- Vincula el historial cuando el estudiante crea y verifica su cuenta, ya sea
-- por su correo institucional o por su código UNSAAC (parte local del correo).
drop policy if exists historical_read on public.historical_mobilities;
create policy historical_read
  on public.historical_mobilities
  for select
  to authenticated
  using (
    public.has_role('ADMIN_OCRI')
    or (
      (public.has_role('ESTUDIANTE_UNSAAC') or public.has_role('ESTUDIANTE_EXTERNO'))
      and exists (
        select 1
        from public.profiles p
        join public.university_email_domains d
          on d.university_id = p.university_id
          and d.email_domain = split_part(p.email, '@', 2)
        where p.user_id = (select auth.uid())
          and p.email_verified_at is not null
          and d.is_active
          and d.is_verified
          and (
            (historical_mobilities.email is not null and historical_mobilities.email = p.email)
            or (
              public.has_role('ESTUDIANTE_UNSAAC')
              and historical_mobilities.student_code is not null
              and historical_mobilities.student_code = split_part(p.email, '@', 1)
            )
          )
      )
    )
  );

create or replace function public.import_historical_mobilities(records jsonb)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  imported integer;
begin
  if not public.has_role('ADMIN_OCRI') then
    raise exception 'Solo OCRI puede importar';
  end if;

  insert into public.historical_mobilities (
    period,
    full_name,
    email,
    student_code,
    dni,
    origin,
    destination,
    program,
    mobility_scope,
    confirmed
  )
  select
    upper(trim(r.period)),
    trim(r.full_name),
    nullif(lower(trim(coalesce(r.email, ''))), ''),
    nullif(lower(trim(coalesce(r.student_code, ''))), ''),
    nullif(regexp_replace(coalesce(r.dni, ''), '[^0-9]', '', 'g'), ''),
    trim(r.origin),
    trim(r.destination),
    nullif(trim(coalesce(r.program, '')), ''),
    case
      when upper(trim(coalesce(r.mobility_scope, ''))) = 'NACIONAL' then 'NACIONAL'
      else 'INTERNACIONAL'
    end,
    coalesce(r.confirmed, true)
  from jsonb_to_recordset(records) as r(
    period text,
    full_name text,
    email text,
    student_code text,
    dni text,
    origin text,
    destination text,
    program text,
    mobility_scope text,
    confirmed boolean
  )
  on conflict do nothing;

  get diagnostics imported = row_count;
  return imported;
end;
$$;

revoke all on function public.import_historical_mobilities(jsonb) from public, anon;
grant execute on function public.import_historical_mobilities(jsonb) to authenticated;

create or replace function public.delete_historical_mobility(target_id uuid)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  deleted_rows integer;
begin
  if not public.has_role('ADMIN_OCRI') then
    raise exception 'Solo OCRI puede eliminar registros históricos';
  end if;

  delete from public.historical_mobilities where id = target_id;
  get diagnostics deleted_rows = row_count;
  return deleted_rows > 0;
end;
$$;

revoke all on function public.delete_historical_mobility(uuid) from public, anon;
grant execute on function public.delete_historical_mobility(uuid) to authenticated;

-- Incluye las movilidades importadas del sistema anterior (confirmadas y
-- salientes desde UNSAAC) al validar los límites reglamentarios.
create or replace function private.enforce_outgoing_mobility_limits()
returns trigger
language plpgsql
security definer
set search_path = public, private
as $$
declare
  current_call public.calls;
  mobility_year text;
  applicant_email text;
  applicant_code text;
  previous_app_count integer;
  previous_hist_count integer;
begin
  if new.status not in ('ACEPTADO', 'EN_MOVILIDAD', 'FINALIZADA')
    or old.status in ('ACEPTADO', 'EN_MOVILIDAD', 'FINALIZADA') then
    return new;
  end if;

  select * into current_call from public.calls where id = new.call_id;
  if current_call.direction <> 'SALIENTE' or current_call.activity_type <> 'MOVILIDAD' then
    return new;
  end if;

  mobility_year := substring(current_call.period from '^[0-9]{4}');

  select lower(p.email) into applicant_email
  from public.profiles p
  where p.user_id = new.applicant_id;

  applicant_code := coalesce(
    nullif(lower(trim(new.student_code)), ''),
    nullif(split_part(coalesce(applicant_email, ''), '@', 1), '')
  );

  if exists (
    select 1
    from public.applications previous
    join public.calls previous_call on previous_call.id = previous.call_id
    where previous.applicant_id = new.applicant_id
      and previous.id <> new.id
      and previous.status in ('ACEPTADO', 'EN_MOVILIDAD', 'FINALIZADA')
      and previous_call.direction = 'SALIENTE'
      and previous_call.activity_type = 'MOVILIDAD'
      and substring(previous_call.period from '^[0-9]{4}') = mobility_year
  ) or exists (
    select 1
    from public.historical_mobilities h
    where h.confirmed
      and upper(trim(h.origin)) like '%UNSAAC%'
      and substring(h.period from '^[0-9]{4}') = mobility_year
      and (
        (applicant_email is not null and h.email = applicant_email)
        or (applicant_code is not null and h.student_code = applicant_code)
      )
  ) then
    raise exception 'El estudiante ya registra una movilidad en %. Solo puede realizar una movilidad por año.', mobility_year
      using errcode = '23514';
  end if;

  if exists (
    select 1
    from public.applications previous
    join public.calls previous_call on previous_call.id = previous.call_id
    where previous.applicant_id = new.applicant_id
      and previous.id <> new.id
      and previous.status in ('ACEPTADO', 'EN_MOVILIDAD', 'FINALIZADA')
      and previous_call.direction = 'SALIENTE'
      and previous_call.activity_type = 'MOVILIDAD'
      and previous_call.mobility_scope = current_call.mobility_scope
  ) or exists (
    select 1
    from public.historical_mobilities h
    where h.confirmed
      and upper(trim(h.origin)) like '%UNSAAC%'
      and h.mobility_scope = current_call.mobility_scope
      and (
        (applicant_email is not null and h.email = applicant_email)
        or (applicant_code is not null and h.student_code = applicant_code)
      )
  ) then
    raise exception 'El estudiante ya utilizó su única movilidad %.', lower(current_call.mobility_scope)
      using errcode = '23514';
  end if;

  select count(*) into previous_app_count
  from public.applications previous
  join public.calls previous_call on previous_call.id = previous.call_id
  where previous.applicant_id = new.applicant_id
    and previous.id <> new.id
    and previous.status in ('ACEPTADO', 'EN_MOVILIDAD', 'FINALIZADA')
    and previous_call.direction = 'SALIENTE'
    and previous_call.activity_type = 'MOVILIDAD';

  select count(*) into previous_hist_count
  from public.historical_mobilities h
  where h.confirmed
    and upper(trim(h.origin)) like '%UNSAAC%'
    and (
      (applicant_email is not null and h.email = applicant_email)
      or (applicant_code is not null and h.student_code = applicant_code)
    );

  if previous_app_count + previous_hist_count >= 2 then
    raise exception 'El estudiante ya alcanzó el máximo de 2 movilidades académicas registradas.'
      using errcode = '23514';
  end if;

  return new;
end;
$$;
