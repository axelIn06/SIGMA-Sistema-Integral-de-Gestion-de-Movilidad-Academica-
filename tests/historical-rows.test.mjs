import test from 'node:test';
import assert from 'node:assert/strict';
import { historicalRows } from '../src/historical-rows.js';
test('lee encabezados por bloques y omite registros sin identidad o destino', () => {
  const universities = ['UNIVERSIDAD DE ORIGEN', null, 'UNIVERSIDAD DE DESTINO'];
  const people = [null, null, null, 'APELLIDOS Y NOMBRES', 'CORREO ELECTRÓNICO'];
  const rows = [
    universities,
    people,
    ['UNSAAC', null, 'BUAP', 'Estudiante A', ' PRUEBA@example.edu '],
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
      email: 'prueba@example.edu',
      program: null,
    },
  ]);
  assert.deepEqual(skipped, [6]);
});
