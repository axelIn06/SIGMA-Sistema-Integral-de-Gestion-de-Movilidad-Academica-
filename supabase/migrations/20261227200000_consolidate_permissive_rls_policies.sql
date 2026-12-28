-- Consolida las políticas RLS permisivas redundantes (Supabase Advisor: multiple_permissive_policies)
-- en una sola política por tabla y acción, conservando exactamente las mismas reglas de acceso
-- y evaluación única de auth.uid() por consulta (InitPlan).

create or replace function private.prevent_terminal_application_reopen()
returns trigger
language plpgsql
set search_path = public, private
as $$
begin
  if old.status in ('RECHAZADA', 'NO_ACEPTADO_DESTINO')
    and new.status is distinct from old.status then
    raise exception 'Una postulación rechazada es definitiva y permanece únicamente en el historial.'
      using errcode = '22023';
  end if;
  if old.status <> 'BORRADOR' and new.status = 'BORRADOR' then
    raise exception 'Una postulación enviada no puede volver a borrador.'
      using errcode = '22023';
  end if;
  return new;
end;
$$;

-- 1. calls y tablas hijas: separar gestión OCRI a INSERT/UPDATE/DELETE para evitar
--    solapamiento con la política única de SELECT (que ya incluye ADMIN_OCRI).
drop policy if exists "OCRI administrators manage calls" on public.calls;
create policy "OCRI administrators insert calls"
  on public.calls for insert to authenticated
  with check (public.has_role('ADMIN_OCRI'));
create policy "OCRI administrators update calls"
  on public.calls for update to authenticated
  using (public.has_role('ADMIN_OCRI'))
  with check (public.has_role('ADMIN_OCRI'));
create policy "OCRI administrators delete calls"
  on public.calls for delete to authenticated
  using (public.has_role('ADMIN_OCRI'));

drop policy if exists "OCRI administrators manage call guidelines" on public.call_guidelines;
create policy "OCRI administrators insert call guidelines"
  on public.call_guidelines for insert to authenticated
  with check (public.has_role('ADMIN_OCRI'));
create policy "OCRI administrators update call guidelines"
  on public.call_guidelines for update to authenticated
  using (public.has_role('ADMIN_OCRI'))
  with check (public.has_role('ADMIN_OCRI'));
create policy "OCRI administrators delete call guidelines"
  on public.call_guidelines for delete to authenticated
  using (public.has_role('ADMIN_OCRI'));

drop policy if exists "OCRI administrators manage call notices" on public.call_notices;
create policy "OCRI administrators insert call notices"
  on public.call_notices for insert to authenticated
  with check (public.has_role('ADMIN_OCRI'));
create policy "OCRI administrators update call notices"
  on public.call_notices for update to authenticated
  using (public.has_role('ADMIN_OCRI'))
  with check (public.has_role('ADMIN_OCRI'));
create policy "OCRI administrators delete call notices"
  on public.call_notices for delete to authenticated
  using (public.has_role('ADMIN_OCRI'));

drop policy if exists "OCRI administrators manage call notice links" on public.call_notice_links;
create policy "OCRI administrators insert call notice links"
  on public.call_notice_links for insert to authenticated
  with check (public.has_role('ADMIN_OCRI'));
create policy "OCRI administrators update call notice links"
  on public.call_notice_links for update to authenticated
  using (public.has_role('ADMIN_OCRI'))
  with check (public.has_role('ADMIN_OCRI'));
create policy "OCRI administrators delete call notice links"
  on public.call_notice_links for delete to authenticated
  using (public.has_role('ADMIN_OCRI'));

drop policy if exists "OCRI administrators manage call requirements" on public.call_requirements;
create policy "OCRI administrators insert call requirements"
  on public.call_requirements for insert to authenticated
  with check (public.has_role('ADMIN_OCRI'));
create policy "OCRI administrators update call requirements"
  on public.call_requirements for update to authenticated
  using (public.has_role('ADMIN_OCRI'))
  with check (public.has_role('ADMIN_OCRI'));
create policy "OCRI administrators delete call requirements"
  on public.call_requirements for delete to authenticated
  using (public.has_role('ADMIN_OCRI'));

drop policy if exists "OCRI administrators manage call resources" on public.call_resources;
create policy "OCRI administrators insert call resources"
  on public.call_resources for insert to authenticated
  with check (public.has_role('ADMIN_OCRI'));
create policy "OCRI administrators update call resources"
  on public.call_resources for update to authenticated
  using (public.has_role('ADMIN_OCRI'))
  with check (public.has_role('ADMIN_OCRI'));
create policy "OCRI administrators delete call resources"
  on public.call_resources for delete to authenticated
  using (public.has_role('ADMIN_OCRI'));

-- 2. profiles (SELECT)
drop policy if exists "users can read their own profile" on public.profiles;
drop policy if exists "external managers read affiliated applicant profiles" on public.profiles;
create policy "authorized users read profiles"
  on public.profiles for select to authenticated
  using (
    user_id = (select auth.uid())
    or public.has_role('ADMIN_OCRI')
    or exists (
      select 1 from public.applications application
      where application.applicant_id = profiles.user_id
        and private.external_manager_can_read_application(application.id)
    )
  );

-- 3. applications (SELECT y UPDATE)
drop policy if exists "applicants read their own applications" on public.applications;
drop policy if exists "OCRI reads submitted applications" on public.applications;
drop policy if exists "external managers read affiliated incoming applications" on public.applications;
create policy "authorized users read applications"
  on public.applications for select to authenticated
  using (
    applicant_id = (select auth.uid())
    or (public.has_role('ADMIN_OCRI') and status <> 'BORRADOR')
    or private.external_manager_can_read_application(id)
  );

drop policy if exists "OCRI updates submitted applications" on public.applications;
drop policy if exists "applicants update their application drafts" on public.applications;
drop policy if exists "applicants resubmit observed applications" on public.applications;
create policy "authorized users update applications"
  on public.applications for update to authenticated
  using (
    (public.has_role('ADMIN_OCRI') and status <> 'BORRADOR')
    or (applicant_id = (select auth.uid()) and status in ('BORRADOR', 'OBSERVADA'))
  )
  with check (
    (public.has_role('ADMIN_OCRI') and status <> 'BORRADOR')
    or (applicant_id = (select auth.uid()) and status in ('BORRADOR', 'ENVIADA'))
  );

-- 4. application_documents (SELECT y UPDATE)
drop policy if exists "applicants read their own application documents" on public.application_documents;
drop policy if exists "OCRI reads submitted application documents" on public.application_documents;
drop policy if exists "external managers read affiliated incoming documents" on public.application_documents;
create policy "authorized users read application documents"
  on public.application_documents for select to authenticated
  using (
    exists (
      select 1 from public.applications application
      where application.id = application_documents.application_id
        and (
          application.applicant_id = (select auth.uid())
          or (public.has_role('ADMIN_OCRI') and application.status <> 'BORRADOR')
        )
    )
    or private.external_manager_can_read_application(application_id)
  );

drop policy if exists "OCRI updates submitted application documents" on public.application_documents;
drop policy if exists "applicants update draft or observed application documents" on public.application_documents;
create policy "authorized users update application documents"
  on public.application_documents for update to authenticated
  using (
    exists (
      select 1 from public.applications application
      where application.id = application_documents.application_id
        and (
          (application.applicant_id = (select auth.uid()) and application.status in ('BORRADOR', 'OBSERVADA'))
          or (public.has_role('ADMIN_OCRI') and application.status <> 'BORRADOR')
        )
    )
  )
  with check (
    exists (
      select 1 from public.applications application
      where application.id = application_documents.application_id
        and (
          (application.applicant_id = (select auth.uid()) and application.status in ('BORRADOR', 'OBSERVADA'))
          or (public.has_role('ADMIN_OCRI') and application.status <> 'BORRADOR')
        )
    )
  );

-- 5. application_status_history (SELECT)
drop policy if exists "applicants and OCRI read visible application history" on public.application_status_history;
drop policy if exists "external managers read affiliated application history" on public.application_status_history;
create policy "authorized users read application status history"
  on public.application_status_history for select to authenticated
  using (
    exists (
      select 1 from public.applications application
      where application.id = application_status_history.application_id
        and (
          application.applicant_id = (select auth.uid())
          or (public.has_role('ADMIN_OCRI') and application.status <> 'BORRADOR')
        )
    )
    or private.external_manager_can_read_application(application_id)
  );

-- 6. acceptance_letters (SELECT)
drop policy if exists "read own acceptance letter" on public.acceptance_letters;
drop policy if exists "external managers read affiliated acceptance letters" on public.acceptance_letters;
create policy "authorized users read acceptance letters"
  on public.acceptance_letters for select to authenticated
  using (
    public.has_role('ADMIN_OCRI')
    or exists (
      select 1 from public.applications a
      where a.id = acceptance_letters.application_id
        and a.applicant_id = (select auth.uid())
    )
    or private.external_manager_can_read_application(application_id)
  );
