import { STATUS_LABELS, esc, isClosedApplication } from './utils.js';

function cleanText(value, fallback = 'Sin registrar') {
  const text = String(value || '').trim();
  return text || fallback;
}

function inferHistoricalDirection(record) {
  const origin = String(record?.origin || '').toUpperCase();
  return origin.includes('UNSAAC') ? 'SALIENTE' : 'ENTRANTE';
}

function normalizeOperationalRow(app, callById) {
  const call = callById.get(app.callId);
  const period = cleanText(app.period || call?.period, 'Sin periodo');
  const direction = app.direction === 'ENTRANTE' ? 'ENTRANTE' : 'SALIENTE';
  const faculty = cleanText(app.faculty, 'Facultad por registrar');
  const program = cleanText(app.academicProgram, 'Carrera por registrar');
  const status = cleanText(app.status, 'SIN_ESTADO');
  const statusLabel = STATUS_LABELS[status] || status.replaceAll('_', ' ');
  return {
    source: 'OPERATIVO',
    period,
    direction,
    faculty,
    program,
    callOrDestination: cleanText(app.callTitle || call?.title, 'Convocatoria'),
    status,
    statusLabel,
    isInMobility: status === 'EN_MOVILIDAD',
    isConcluded: status === 'FINALIZADA',
    isObserved: status === 'OBSERVADA',
    isClosed: isClosedApplication(status),
    date: cleanText(app.submitted, '—'),
  };
}

function normalizeHistoricalRow(record) {
  const direction = inferHistoricalDirection(record);
  const period = cleanText(record.period, 'Sin periodo');
  const program = cleanText(record.program, 'Carrera no indicada');
  const confirmed = record.confirmed !== false;
  return {
    source: 'HISTORICO',
    period,
    direction,
    faculty: 'Historial importado',
    program,
    callOrDestination: `${cleanText(record.origin, '—')} -> ${cleanText(record.destination, '—')}`,
    status: confirmed ? 'HISTORICO_CONFIRMADO' : 'HISTORICO_NO_CONFIRMADO',
    statusLabel: confirmed ? 'Histórico confirmado' : 'Histórico no confirmado',
    isInMobility: false,
    isConcluded: confirmed,
    isObserved: false,
    isClosed: true,
    date: period,
  };
}

export function buildInstitutionalReport(
  applications = [],
  calls = [],
  historicalRecords = [],
  filters = {},
) {
  const callById = new Map((calls || []).map((call) => [call.id, call]));
  const periodFilter = String(filters.period || '').trim();
  const directionFilter = String(filters.direction || '').trim();
  const facultyFilter = String(filters.faculty || '').trim();
  const includeHistorical = filters.includeHistorical !== false;

  const operationalRows = (applications || [])
    .filter((app) => app && app.status && app.status !== 'BORRADOR')
    .map((app) => normalizeOperationalRow(app, callById));

  const historicalRows = includeHistorical
    ? (historicalRecords || []).map((record) => normalizeHistoricalRow(record))
    : [];

  const allAvailableRows = [...operationalRows, ...historicalRows];

  const availablePeriods = [...new Set(allAvailableRows.map((row) => row.period))]
    .filter((period) => period && period !== 'Sin periodo')
    .sort((a, b) => b.localeCompare(a, 'es'));

  const availableFaculties = [...new Set(operationalRows.map((row) => row.faculty))]
    .filter(Boolean)
    .sort((a, b) => a.localeCompare(b, 'es'));

  const matchesFilters = (row) =>
    (!periodFilter || row.period === periodFilter) &&
    (!directionFilter || row.direction === directionFilter) &&
    (!facultyFilter || row.faculty === facultyFilter);

  const filteredOperational = operationalRows.filter(matchesFilters);
  const filteredHistorical = historicalRows.filter(matchesFilters);
  const rows = [...filteredOperational, ...filteredHistorical];

  const totals = {
    totalRegistros: rows.length,
    totalExpedientes: filteredOperational.length,
    salientes: rows.filter((row) => row.direction === 'SALIENTE').length,
    entrantes: rows.filter((row) => row.direction === 'ENTRANTE').length,
    enMovilidad: filteredOperational.filter((row) => row.isInMobility).length,
    concluidos: filteredOperational.filter((row) => row.isConcluded).length,
    observados: filteredOperational.filter((row) => row.isObserved).length,
    historicos: filteredHistorical.length,
  };

  const periodMap = new Map();
  for (const row of rows) {
    if (!periodMap.has(row.period)) {
      periodMap.set(row.period, {
        period: row.period,
        salientes: 0,
        entrantes: 0,
        enMovilidad: 0,
        concluidos: 0,
        historicos: 0,
        total: 0,
      });
    }
    const bucket = periodMap.get(row.period);
    bucket.total += 1;
    if (row.direction === 'SALIENTE') bucket.salientes += 1;
    else bucket.entrantes += 1;
    if (row.source === 'HISTORICO') bucket.historicos += 1;
    if (row.isInMobility) bucket.enMovilidad += 1;
    if (row.source === 'OPERATIVO' && row.isConcluded) bucket.concluidos += 1;
  }
  const byPeriod = [...periodMap.values()].sort((a, b) => b.period.localeCompare(a.period, 'es'));

  const facultyMap = new Map();
  for (const row of filteredOperational) {
    if (!facultyMap.has(row.faculty)) {
      facultyMap.set(row.faculty, {
        faculty: row.faculty,
        salientes: 0,
        entrantes: 0,
        enMovilidad: 0,
        concluidos: 0,
        total: 0,
      });
    }
    const bucket = facultyMap.get(row.faculty);
    bucket.total += 1;
    if (row.direction === 'SALIENTE') bucket.salientes += 1;
    else bucket.entrantes += 1;
    if (row.isInMobility) bucket.enMovilidad += 1;
    if (row.isConcluded) bucket.concluidos += 1;
  }
  const byFaculty = [...facultyMap.values()].sort(
    (a, b) => b.total - a.total || a.faculty.localeCompare(b.faculty, 'es'),
  );

  const statusMap = new Map();
  for (const row of rows) {
    const key = row.status;
    if (!statusMap.has(key)) {
      statusMap.set(key, { status: key, label: row.statusLabel, count: 0 });
    }
    statusMap.get(key).count += 1;
  }
  const byStatus = [...statusMap.values()].sort(
    (a, b) => b.count - a.count || a.label.localeCompare(b.label, 'es'),
  );

  return {
    filters: {
      period: periodFilter,
      direction: directionFilter,
      faculty: facultyFilter,
      includeHistorical,
    },
    availablePeriods,
    availableFaculties,
    totals,
    byPeriod,
    byFaculty,
    byStatus,
    rows,
  };
}

export function csvCell(value) {
  let text = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(text)) {
    text = `'${text}`;
  }
  if (/[",\r\n]/.test(text)) {
    return `"${text.replaceAll('"', '""')}"`;
  }
  return text;
}

function csvLine(cells) {
  return cells.map(csvCell).join(',');
}

export function reportToCsv(report, meta = {}) {
  const generatedAt = meta.generatedAt || new Date().toISOString().slice(0, 10);
  const lines = [
    csvLine(['SIGMA OCRI - UNSAAC', 'Reporte institucional de movilidad académica']),
    csvLine(['Fecha de generación', generatedAt]),
    csvLine(['Periodo', report.filters.period || 'Todos']),
    csvLine(['Flujo', report.filters.direction || 'Todos']),
    csvLine(['Facultad', report.filters.faculty || 'Todas']),
    csvLine(['Incluye historial importado', report.filters.includeHistorical ? 'Sí' : 'No']),
    '',
    csvLine(['RESUMEN POR PERIODO']),
    csvLine([
      'Periodo',
      'SGMS Salientes',
      'SGME Entrantes',
      'En movilidad',
      'Concluidos operativos',
      'Históricos importados',
      'Total',
    ]),
    ...report.byPeriod.map((item) =>
      csvLine([
        item.period,
        item.salientes,
        item.entrantes,
        item.enMovilidad,
        item.concluidos,
        item.historicos,
        item.total,
      ]),
    ),
    '',
    csvLine(['RESUMEN POR FACULTAD (EXPEDIENTES OPERATIVOS)']),
    csvLine([
      'Facultad',
      'SGMS Salientes',
      'SGME Entrantes',
      'En movilidad',
      'Concluidos',
      'Total',
    ]),
    ...report.byFaculty.map((item) =>
      csvLine([
        item.faculty,
        item.salientes,
        item.entrantes,
        item.enMovilidad,
        item.concluidos,
        item.total,
      ]),
    ),
    '',
    csvLine(['DISTRIBUCION POR ESTADO']),
    csvLine(['Estado', 'Cantidad']),
    ...report.byStatus.map((item) => csvLine([item.label, item.count])),
    '',
    csvLine(['DETALLE CONSOLIDADO']),
    csvLine([
      'Origen',
      'Periodo',
      'Flujo',
      'Facultad',
      'Carrera / Programa',
      'Convocatoria / Destino',
      'Estado',
      'Fecha',
    ]),
    ...report.rows.map((row) =>
      csvLine([
        row.source === 'HISTORICO' ? 'Historial importado' : 'Expediente SIGMA',
        row.period,
        row.direction === 'SALIENTE' ? 'SGMS · Saliente' : 'SGME · Entrante',
        row.faculty,
        row.program,
        row.callOrDestination,
        row.statusLabel,
        row.date,
      ]),
    ),
  ];
  return `\uFEFF${lines.join('\r\n')}`;
}

export function reportToPrintableHtml(report, meta = {}) {
  const generatedAt = meta.generatedAt || new Date().toLocaleDateString('es-PE');
  const periodRows = report.byPeriod.length
    ? report.byPeriod
        .map(
          (item) =>
            `<tr><td><strong>${esc(item.period)}</strong></td><td>${item.salientes}</td><td>${item.entrantes}</td><td>${item.enMovilidad}</td><td>${item.concluidos}</td><td>${item.historicos}</td><td><strong>${item.total}</strong></td></tr>`,
        )
        .join('')
    : '<tr><td colspan="7">Sin registros para los filtros seleccionados.</td></tr>';

  const facultyRows = report.byFaculty.length
    ? report.byFaculty
        .map(
          (item) =>
            `<tr><td>${esc(item.faculty)}</td><td>${item.salientes}</td><td>${item.entrantes}</td><td>${item.enMovilidad}</td><td>${item.concluidos}</td><td><strong>${item.total}</strong></td></tr>`,
        )
        .join('')
    : '<tr><td colspan="6">Sin expedientes operativos registrados por facultad.</td></tr>';

  const statusRows = report.byStatus.length
    ? report.byStatus
        .map(
          (item) => `<tr><td>${esc(item.label)}</td><td><strong>${item.count}</strong></td></tr>`,
        )
        .join('')
    : '<tr><td colspan="2">Sin registros.</td></tr>';

  return `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8" />
<title>Reporte institucional SIGMA OCRI — UNSAAC</title>
<style>
  @page { size: A4; margin: 18mm; }
  body { font-family: "Times New Roman", Georgia, serif; color: #1f242c; margin: 0; line-height: 1.35; }
  header { border-bottom: 2px solid #7c1831; padding-bottom: 10px; margin-bottom: 16px; }
  h1 { font-size: 18px; margin: 0 0 4px; color: #7c1831; }
  h2 { font-size: 14px; margin: 18px 0 6px; color: #243b53; }
  p.meta { font-size: 12px; margin: 2px 0; color: #4b5563; }
  .kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin: 12px 0 16px; }
  .kpi { border: 1px solid #d7dce2; border-radius: 6px; padding: 8px 10px; background: #faf8f5; }
  .kpi strong { display: block; font-size: 18px; color: #7c1831; }
  .kpi span { font-size: 11px; color: #4b5563; }
  table { width: 100%; border-collapse: collapse; font-size: 11.5px; margin-bottom: 12px; }
  th, td { border: 1px solid #d7dce2; padding: 5px 7px; text-align: left; }
  th { background: #f3f5f7; font-weight: 700; }
  footer { margin-top: 22px; font-size: 10.5px; color: #6b7280; border-top: 1px solid #d7dce2; padding-top: 6px; }
</style>
</head>
<body>
  <header>
    <h1>Universidad Nacional de San Antonio Abad del Cusco — OCRI</h1>
    <p class="meta"><strong>SIGMA · Reporte institucional consolidado de movilidad académica</strong></p>
    <p class="meta">Fecha de generación: ${esc(generatedAt)} | Periodo: ${esc(report.filters.period || 'Todos')} | Flujo: ${esc(report.filters.direction || 'Todos')} | Facultad: ${esc(report.filters.faculty || 'Todas')}</p>
  </header>
  <section class="kpis">
    <div class="kpi"><strong>${report.totals.totalRegistros}</strong><span>Total consolidado</span></div>
    <div class="kpi"><strong>${report.totals.salientes}</strong><span>SGMS · Salientes</span></div>
    <div class="kpi"><strong>${report.totals.entrantes}</strong><span>SGME · Entrantes</span></div>
    <div class="kpi"><strong>${report.totals.historicos}</strong><span>Históricos importados</span></div>
  </section>
  <h2>1. Resumen por periodo académico</h2>
  <table><thead><tr><th>Periodo</th><th>SGMS</th><th>SGME</th><th>En movilidad</th><th>Concluidos</th><th>Históricos</th><th>Total</th></tr></thead><tbody>${periodRows}</tbody></table>
  <h2>2. Resumen por facultad (expedientes operativos)</h2>
  <table><thead><tr><th>Facultad</th><th>SGMS</th><th>SGME</th><th>En movilidad</th><th>Concluidos</th><th>Total</th></tr></thead><tbody>${facultyRows}</tbody></table>
  <h2>3. Distribución por estado</h2>
  <table><thead><tr><th>Estado</th><th>Cantidad</th></tr></thead><tbody>${statusRows}</tbody></table>
  <footer>Documento generado desde SIGMA OCRI. Los borradores estudiantiles no remitidos se excluyen de los indicadores institucionales.</footer>
</body>
</html>`;
}
