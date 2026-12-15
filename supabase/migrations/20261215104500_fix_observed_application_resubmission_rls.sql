-- F07 / US-12: permite que el postulante (SGMS o SGME) reenvíe su propia postulación
-- observada exclusivamente hacia ENVIADA, y reemplace/elimine archivos previos durante
-- la subsanación manteniendo RLS estricto.

drop policy if exists "applicants resubmit observed applications" on public.applications;
create policy "applicants resubmit observed applications"
  on public.applications for update to authenticated
  using (applicant_id = (select auth.uid()) and status = 'OBSERVADA')
  with check (applicant_id = (select auth.uid()) and status = 'ENVIADA');

drop policy if exists "applicants delete their private application files" on storage.objects;
drop policy if exists "applicants delete draft or observed application files" on storage.objects;
create policy "applicants delete draft or observed application files"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'application-documents'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and exists (
      select 1 from public.applications application
      where application.id::text = (storage.foldername(name))[2]
        and application.applicant_id = (select auth.uid())
        and application.status in ('BORRADOR', 'OBSERVADA')
    )
  );
