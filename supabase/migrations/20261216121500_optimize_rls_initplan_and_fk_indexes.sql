-- Optimización de rendimiento y cobertura de claves foráneas (Supabase Advisors):
-- 1. Reemplaza auth.uid() por (select auth.uid()) en 7 políticas RLS para evaluación
--    única por consulta (InitPlan) sin alterar las reglas de autorización.
-- 2. Agrega índices faltantes en claves foráneas de SGME.

create index if not exists incoming_nominations_nominated_by_idx
  on public.incoming_nominations (nominated_by);

create index if not exists incoming_official_documents_uploaded_by_idx
  on public.incoming_official_documents (uploaded_by);

drop policy if exists "users can read their own profile" on public.profiles;
create policy "users can read their own profile"
  on public.profiles for select to authenticated
  using (user_id = (select auth.uid()) or public.has_role('ADMIN_OCRI'));

drop policy if exists "users can update their own profile" on public.profiles;
create policy "users can update their own profile"
  on public.profiles for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists "users can read their own role assignments" on public.user_roles;
create policy "users can read their own role assignments"
  on public.user_roles for select to authenticated
  using (user_id = (select auth.uid()) or public.has_role('ADMIN_OCRI'));

drop policy if exists "UNSAAC students create outgoing application drafts" on public.applications;
create policy "UNSAAC students create outgoing application drafts"
  on public.applications for insert to authenticated
  with check (
    applicant_id = (select auth.uid())
    and status = 'BORRADOR'
    and public.has_role('ESTUDIANTE_UNSAAC')
    and exists (
      select 1 from public.calls c
      where c.id = call_id and c.direction = 'SALIENTE' and c.status = 'ACTIVA'
    )
  );

drop policy if exists "applicants update their application drafts" on public.applications;
create policy "applicants update their application drafts"
  on public.applications for update to authenticated
  using (applicant_id = (select auth.uid()) and status = 'BORRADOR')
  with check (applicant_id = (select auth.uid()) and status in ('BORRADOR', 'ENVIADA'));

drop policy if exists "applicants add documents to their drafts" on public.application_documents;
create policy "applicants add documents to their drafts"
  on public.application_documents for insert to authenticated
  with check (
    exists (
      select 1 from public.applications a
      where a.id = application_id
        and a.applicant_id = (select auth.uid())
        and a.status = 'BORRADOR'
    )
  );

drop policy if exists "read own acceptance letter" on public.acceptance_letters;
create policy "read own acceptance letter"
  on public.acceptance_letters for select to authenticated
  using (
    public.has_role('ADMIN_OCRI')
    or exists (
      select 1 from public.applications a
      where a.id = application_id and a.applicant_id = (select auth.uid())
    )
  );
