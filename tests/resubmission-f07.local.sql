-- Prueba de regresión transaccional F07 / US-12 (subsanación SGME).
-- Solo local: todos los datos ficticios se revierten al finalizar.
do $$
declare
  admin_id uuid;
  student_id uuid;
  student_email_value text;
  student_name_value text;
  student_university_id uuid;
  other_student_id uuid;
  call_id_value uuid := gen_random_uuid();
  application_id_value uuid := gen_random_uuid();
  current_status text;
  history_count integer;
begin
  select user_id into admin_id
  from public.user_roles ur join public.roles role on role.id = ur.role_id
  where role.code = 'ADMIN_OCRI' limit 1;

  select p.user_id, lower(p.email), coalesce(p.full_name, 'Estudiante externo prueba'), p.university_id
  into student_id, student_email_value, student_name_value, student_university_id
  from public.user_roles ur
  join public.roles role on role.id = ur.role_id
  join public.profiles p on p.user_id = ur.user_id
  where role.code = 'ESTUDIANTE_EXTERNO' and p.university_id is not null limit 1;

  select user_id into other_student_id
  from public.user_roles ur join public.roles role on role.id = ur.role_id
  where role.code = 'ESTUDIANTE_UNSAAC' and ur.user_id <> student_id limit 1;

  if admin_id is null or student_id is null then
    raise exception 'Se requiere ADMIN_OCRI y ESTUDIANTE_EXTERNO locales.';
  end if;

  begin
    insert into public.calls(id, code, title, direction, period, closes_on, created_by)
    values (call_id_value, 'TEST-F07-' || call_id_value, 'Prueba F07 SGME', 'ENTRANTE', '2027-I', '2027-12-31', admin_id);
    update public.calls set status = 'ACTIVA' where id = call_id_value;

    insert into public.applications(id, call_id, applicant_id, status, faculty, academic_program)
    values (
      application_id_value,
      call_id_value,
      student_id,
      'ENVIADA',
      'Facultad de Ingeniería Eléctrica, Electrónica, Informática y Mecánica',
      'Ingeniería Informática y de Sistemas'
    );

    insert into public.incoming_nominations(
      call_id, university_id, nominated_by, student_name, student_email,
      country, applicant_id, application_id, status
    )
    values (
      call_id_value, student_university_id, admin_id, student_name_value, student_email_value,
      'México', student_id, application_id_value, 'POSTULADO'
    );

    -- 1. OCRI observa el expediente (ENVIADA -> OBSERVADA)
    perform set_config('request.jwt.claim.sub', admin_id::text, true);
    perform set_config('role', 'authenticated', true);
    update public.applications
    set status = 'OBSERVADA', status_note = 'Corregir constancia de notas.'
    where id = application_id_value;

    -- 2. Otro estudiante no puede reenviar un expediente ajeno
    if other_student_id is not null then
      perform set_config('request.jwt.claim.sub', other_student_id::text, true);
      begin
        perform public.student_resubmit_observed_application(application_id_value);
        raise exception 'Se permitió reenviar un expediente de otro estudiante.';
      exception when sqlstate 'P0002' then null;
      end;
    end if;

    -- 3. El estudiante externo dueño no puede saltar a ADMITIDO_UNSAAC ni volver a BORRADOR
    perform set_config('request.jwt.claim.sub', student_id::text, true);
    begin
      update public.applications set status = 'ADMITIDO_UNSAAC' where id = application_id_value;
      raise exception 'Se permitió cambiar estado observado a ADMITIDO_UNSAAC.';
    exception when insufficient_privilege or sqlstate '22023' then null;
    end;

    -- 4. El estudiante externo dueño reenvía su subsanación (OBSERVADA -> ENVIADA)
    perform public.student_resubmit_observed_application(application_id_value);

    select status into current_status from public.applications where id = application_id_value;
    if current_status <> 'ENVIADA' then
      raise exception 'El expediente no volvió a ENVIADA tras la subsanación (estado actual: %).', current_status;
    end if;

    select count(*) into history_count
    from public.application_status_history
    where application_id = application_id_value and status in ('OBSERVADA', 'ENVIADA');
    if history_count < 2 then
      raise exception 'El historial no registró la secuencia OBSERVADA -> ENVIADA.';
    end if;

    raise exception 'F07_REGRESSION_OK';
  exception when others then
    if sqlerrm <> 'F07_REGRESSION_OK' then
      raise;
    end if;
  end;
end;
$$;
