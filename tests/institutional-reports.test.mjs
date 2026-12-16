import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildInstitutionalReport,
  csvCell,
  reportToCsv,
  reportToPrintableHtml,
} from '../src/institutional-reports.js';

const sampleCalls = [
  { id: 'c1', title: 'UNAM 2026-II', period: '2026-II', direction: 'SALIENTE' },
  { id: 'c2', title: 'Entrante 2026-II', period: '2026-II', direction: 'ENTRANTE' },
];

const sampleApps = [
  {
    id: 'a1',
    callId: 'c1',
    callTitle: 'UNAM 2026-II',
    direction: 'SALIENTE',
    period: '2026-II',
    faculty: 'FIEEIM',
    academicProgram: 'Ingeniería Informática y de Sistemas',
    status: 'EN_MOVILIDAD',
    submitted: '10/11/26',
  },
  {
    id: 'a2',
    callId: 'c2',
    callTitle: 'Entrante 2026-II',
    direction: 'ENTRANTE',
    period: '2026-II',
    faculty: 'FIEEIM',
    academicProgram: 'Ingeniería Informática y de Sistemas',
    status: 'OBSERVADA',
    submitted: '03/12/26',
  },
  {
    id: 'a3',
    callId: 'c1',
    callTitle: 'UNAM 2026-II',
    direction: 'SALIENTE',
    period: '2026-II',
    faculty: 'Facultad de Derecho',
    academicProgram: 'Derecho',
    status: 'BORRADOR',
    submitted: '—',
  },
];

const sampleHistorical = [
  {
    id: 'h1',
    period: '2024-I',
    origin: 'UNSAAC',
    destination: 'UNAM',
    program: 'Ingeniería Informática y de Sistemas',
    confirmed: true,
  },
  {
    id: 'h2',
    period: '2025-I',
    origin: 'Universidad de Chile',
    destination: 'UNSAAC',
    program: 'Arquitectura',
    confirmed: true,
  },
];

test('buildInstitutionalReport excluye borradores y agrupa por periodo, facultad y estado', () => {
  const report = buildInstitutionalReport(sampleApps, sampleCalls, sampleHistorical, {
    includeHistorical: true,
  });

  assert.equal(report.totals.totalExpedientes, 2);
  assert.equal(report.totals.historicos, 2);
  assert.equal(report.totals.totalRegistros, 4);
  assert.equal(report.totals.salientes, 2);
  assert.equal(report.totals.entrantes, 2);
  assert.equal(report.totals.enMovilidad, 1);
  assert.equal(report.totals.observados, 1);

  assert.deepEqual(
    report.byPeriod.map((p) => p.period),
    ['2026-II', '2025-I', '2024-I'],
  );
  assert.equal(report.byFaculty.length, 1);
  assert.equal(report.byFaculty[0].faculty, 'FIEEIM');
  assert.equal(report.byFaculty[0].total, 2);
});

test('buildInstitutionalReport respeta filtros por periodo, flujo, facultad e historial', () => {
  const onlyOutgoing = buildInstitutionalReport(sampleApps, sampleCalls, sampleHistorical, {
    direction: 'SALIENTE',
    includeHistorical: false,
  });
  assert.equal(onlyOutgoing.totals.totalRegistros, 1);
  assert.equal(onlyOutgoing.totals.historicos, 0);
  assert.equal(onlyOutgoing.totals.salientes, 1);

  const only2024 = buildInstitutionalReport(sampleApps, sampleCalls, sampleHistorical, {
    period: '2024-I',
    includeHistorical: true,
  });
  assert.equal(only2024.totals.totalRegistros, 1);
  assert.equal(only2024.totals.historicos, 1);
});

test('csvCell protege contra inyección de fórmulas y escapa comas y comillas', () => {
  assert.equal(csvCell('=SUM(A1:A2)'), "'=SUM(A1:A2)");
  assert.equal(csvCell('Facultad "A", Cusco'), '"Facultad ""A"", Cusco"');
  assert.equal(csvCell('2026-II'), '2026-II');
});

test('reportToCsv incluye BOM UTF-8, secciones agregadas y detalle consolidado', () => {
  const report = buildInstitutionalReport(sampleApps, sampleCalls, sampleHistorical);
  const csv = reportToCsv(report, { generatedAt: '2026-12-15' });

  assert.ok(csv.startsWith('\uFEFF'));
  assert.match(csv, /RESUMEN POR PERIODO/);
  assert.match(csv, /RESUMEN POR FACULTAD/);
  assert.match(csv, /DISTRIBUCION POR ESTADO/);
  assert.match(csv, /DETALLE CONSOLIDADO/);
  assert.match(csv, /2026-II/);
  assert.match(csv, /FIEEIM/);
});

test('reportToPrintableHtml escapa HTML y genera estructura imprimible A4', () => {
  const xssApps = [
    {
      ...sampleApps[0],
      faculty: '<script>alert(1)</script>',
    },
  ];
  const report = buildInstitutionalReport(xssApps, sampleCalls, []);
  const html = reportToPrintableHtml(report, { generatedAt: '15/12/2026' });

  assert.match(html, /@page\s*\{\s*size:\s*A4/);
  assert.match(html, /Reporte institucional consolidado/);
  assert.doesNotMatch(html, /<script>alert\(1\)<\/script>/);
  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
});
