import test from 'node:test';
import assert from 'node:assert/strict';
import { historicalRows, parseCsvRows } from '../src/historical-rows.js';
import { mobilityEligibility } from '../src/utils.js';

test('lee encabezados por bloques y omite registros sin identidad o destino', () => {
  const universities = ['UNIVERSIDAD DE ORIGEN', null, 'UNIVERSIDAD DE DESTINO'];
  const people = [null, null, null, 'APELLIDOS Y NOMBRES', 'CORREO ELECTRÓNICO'];
  const rows = [
    ['BUAP 2025-1'],
    universities,
    people,
    ['UNSAAC', null, 'BUAP', 'Estudiante A', ' 216017@unsaac.edu.pe '],
    universities,
    people,
    ['UNSAAC', null, null, 'Estudiante B', 'otro@example.edu'],
  ];
  const { records, skipped } = historicalRows(rows);
  assert.deepEqual(records, [
    {
      origin: 'UNSAAC',
      destination: 'BUAP',
      full_name: 'Estudiante A',
      email: '216017@unsaac.edu.pe',
      student_code: '216017',
      dni: null,
      program: null,
      period: '2025-I',
      mobility_scope: 'INTERNACIONAL',
      confirmed: true,
    },
  ]);
  assert.equal(skipped.length, 1);
  assert.equal(skipped[0].row, 7);
});

test('parsea CSV real multi-bloque con códigos, DNI, correos gmail y filas vacías', () => {
  const sampleCsv = [
    'BUAP 2025-1 ,,,,,,,,,,,,,,,,,,,,,,,,,,',
    'UNIVERSIDAD DE ORIGEN,,UNIVERSIDAD DE DESTINO,,NOMINADOS ,,,,,,,,,,,,,,,,,,,,,,',
    ',,,,N°,NOMBRES Y APELLIDOS,,,CORREO ELECTRÓNICO,,CARRERA PROFESIONAL,,,SEMESTRE QUE CURSA,,,TELEFONO/CELULAR,,DNI,¿ES BECARIO PRONABEC?,CARTA DE ACEPTACIÓN (SUBIR CARTA),,¿RECIBISTE LA SUBVENCION?,¿CUANDO VIAJAS?,CONFIRMACIÓN DE MOVILIDAD,CERTIFICADO DE NOTAS,RESOLUCION DE CONVALIDACION ',
    'UNSAAC,,BUAP,,1,Ariana Yummi Huarcaya Palomino ,,,216017@unsaac.edu.pe ,,Contabilidad ,,,7MO,,,917301615,,74581240,Si,Si,,No,2024-12-30,Si,,',
    'UNSAAC,,BUAP,,31,Daniela Bianca Pariguana Cutipa ,,,220129@gmail.com,,ciencias de la comunicación ,,,VI,,,921542269,,71535238,si,si,,,,si,,',
    'UNSAAC,,BUAP,,43,,,,,,,,,,,,,,,,,,,,,,',
    ',,,,,,, UNAL 2025-1 ,,,,,,,,,,,,,,,,,,,',
    'UNIVERSIDAD DE ORIGEN,,UNIVERSIDAD DE DESTINO,,NOMINADOS ,,,,,,,,,,,,,,,,,,,,CONFIRMACIÓN DE MOVILIDAD,PROMEDIO ACADEMICO ,NOTAS  ',
    ',,,,N°,APELLIDOS Y NOMBRES,,,CORREO ELECTRÓNICO,,CARRERA PROFESIONAL,,,SEMESTRE QUE ESTA CURSANDO,,,TELEFONO/CELULAR,,DNI,¿ES BECARIO PRONABEC?,CARTA DE ACEPTACIÓN (SUBIR CARTA),,¿RECIBISTE LA SUBVENCION?,¿CUANDO VIAJAS?,,,',
    'UNSAAC,,UNAL,,16,"Quispe Quispe, Magaly",,,211609@unsaac.edu.pe,,Antropología ,,,IX,,,991728612,,76454813,Si,Si,,,2025-03-19,si,2025-03-04,https://drive.google.com/x',
    'UNSAAC,,UNAL,,27,Jaider Willians Quispe Ancalle,,,,,,,,,,,,,,,,,,,,2025-06-04,https://drive.google.com/y',
    'UNICAMP 2025-I,,,,,,,,,,,,,,,,,,,,,,,,,,',
    'UNIVERSIDAD DE ORIGEN,,UNIVERSIDAD DE DESTINO,,NOMINADOS ,,,,,,,,,,,,,,,,,,,,CONFIRMACIÓN DE MOVILIDAD,,',
    ',,,,N°,APELLIDOS Y NOMBRES,,,CORREO ELECTRÓNICO,,CARRERA PROFESIONAL,,,SEMESTRE LA QUE CURSA,,,TELEFONO/CELULAR,,DNI,¿ES BECARIO PRONABEC?,CARTA DE ACEPTACIÓN(SUBIR CARTA),,¿RECIBISTE LA SUBVENCION?,¿CUANDO VIAJAS?,,,',
    'UNSAAC,,UNICAMP,,4,"Vargas Acurio, Carlos Gabriel",,,220657@unsaac.edu.pe,,Ingeniería Química,,,6TO SEMESTRE,,,955627393,,61944023,NO,SI,,,,NO,,',
  ].join('\n');

  const { records, skipped } = historicalRows(parseCsvRows(sampleCsv));
  assert.equal(records.length, 4);
  assert.equal(records[0].student_code, '216017');
  assert.equal(records[0].dni, '74581240');
  assert.equal(records[0].period, '2025-I');
  assert.equal(records[0].destination, 'BUAP');

  // Extrae código incluso cuando en el Excel anterior escribieron @gmail.com
  assert.equal(records[1].student_code, '220129');
  assert.equal(records[1].email, '220129@gmail.com');

  // Soporta nombres entre comillas con coma interna
  assert.equal(records[2].full_name, 'Quispe Quispe, Magaly');
  assert.equal(records[2].student_code, '211609');
  assert.equal(records[2].destination, 'UNAL');

  // Detecta confirmación = false cuando el registro dice NO
  assert.equal(records[3].student_code, '220657');
  assert.equal(records[3].confirmed, false);

  // Fila 43 vacía se ignora silenciosamente; fila 27 sin código ni correo se reporta en skipped
  assert.equal(skipped.length, 1);
  assert.equal(skipped[0].name, 'Jaider Willians Quispe Ancalle');
  assert.match(skipped[0].reason, /sin código ni correo/);
});

test('mobilityEligibility considera movilidades históricas por código y detecta 2 o más intercambios', () => {
  const application = {
    id: 'app-new',
    applicantId: 'user-1',
    direction: 'SALIENTE',
    activityType: 'MOVILIDAD',
    mobilityScope: 'INTERNACIONAL',
    period: '2026-I',
    code: '220129',
    applicant: { email: '220129@unsaac.edu.pe' },
  };
  const historical = [
    {
      student_code: '220129',
      email: '220129@gmail.com',
      period: '2024-I',
      origin: 'UNSAAC',
      destination: 'UNMSM',
      mobility_scope: 'NACIONAL',
      confirmed: true,
    },
    {
      student_code: '220129',
      email: '220129@gmail.com',
      period: '2025-I',
      origin: 'UNSAAC',
      destination: 'BUAP',
      mobility_scope: 'INTERNACIONAL',
      confirmed: true,
    },
  ];
  const result = mobilityEligibility(application, [], historical);
  assert.equal(result.applies, true);
  assert.ok(result.conflicts.some((c) => c.includes('única movilidad internacional')));
  assert.ok(result.conflicts.some((c) => c.includes('máximo de 2 movilidades')));

  // Si la movilidad histórica no fue confirmada, no debe generar conflicto
  const unconfirmedOnly = mobilityEligibility(
    application,
    [],
    [{ ...historical[1], confirmed: false }],
  );
  assert.deepEqual(unconfirmedOnly.conflicts, []);
});
