import { esc } from './utils.js';
import {
  buildInstitutionalReport,
  reportToCsv,
  reportToPrintableHtml,
} from './institutional-reports.js';

function renderPeriodTable(items) {
  if (!items.length) {
    return '<div class="empty">No hay registros para los filtros seleccionados.</div>';
  }
  return (
    '<div class="table-wrap"><table class="table"><thead><tr>' +
    '<th>Periodo</th><th>SGMS</th><th>SGME</th><th>En movilidad</th><th>Concluidos</th><th>Históricos</th><th>Total</th>' +
    '</tr></thead><tbody>' +
    items
      .map(
        (item) =>
          `<tr><td><strong>${esc(item.period)}</strong></td><td>${item.salientes}</td><td>${item.entrantes}</td><td>${item.enMovilidad}</td><td>${item.concluidos}</td><td>${item.historicos}</td><td><strong>${item.total}</strong></td></tr>`,
      )
      .join('') +
    '</tbody></table></div>'
  );
}

function renderFacultyTable(items) {
  if (!items.length) {
    return '<div class="empty">Sin expedientes operativos clasificados por facultad en esta selección.</div>';
  }
  return (
    '<div class="table-wrap"><table class="table"><thead><tr>' +
    '<th>Facultad</th><th>SGMS</th><th>SGME</th><th>En movilidad</th><th>Concluidos</th><th>Total</th>' +
    '</tr></thead><tbody>' +
    items
      .map(
        (item) =>
          `<tr><td>${esc(item.faculty)}</td><td>${item.salientes}</td><td>${item.entrantes}</td><td>${item.enMovilidad}</td><td>${item.concluidos}</td><td><strong>${item.total}</strong></td></tr>`,
      )
      .join('') +
    '</tbody></table></div>'
  );
}

function renderStatusTable(items) {
  if (!items.length) {
    return '<div class="empty">No hay estados registrados para esta selección.</div>';
  }
  return (
    '<div class="table-wrap"><table class="table"><thead><tr>' +
    '<th>Estado</th><th>Cantidad</th>' +
    '</tr></thead><tbody>' +
    items
      .map((item) => `<tr><td>${esc(item.label)}</td><td><strong>${item.count}</strong></td></tr>`)
      .join('') +
    '</tbody></table></div>'
  );
}

export function openInstitutionalReportsView({
  applications = [],
  calls = [],
  historicalRecords = [],
  modal,
  toast,
}) {
  const initial = buildInstitutionalReport(applications, calls, historicalRecords, {
    includeHistorical: true,
  });

  const periodOptions = initial.availablePeriods
    .map((period) => `<option value="${esc(period)}">${esc(period)}</option>`)
    .join('');
  const facultyOptions = initial.availableFaculties
    .map((faculty) => `<option value="${esc(faculty)}">${esc(faculty)}</option>`)
    .join('');

  modal(
    `<section id="institutional-reports-view" class="reports-view">
      <div class="modal-head">
        <div>
          <span class="eyebrow">OCRI · Reportes institucionales</span>
          <h2>Reportes consolidados de movilidad</h2>
          <p class="muted">Agrupa expedientes operativos y registros históricos por periodo, flujo y facultad. Exporta a CSV compatible con Excel o imprime en PDF.</p>
        </div>
        <button class="modal-close" type="button" onclick="closeModal()" aria-label="Cerrar reportes">×</button>
      </div>
      <form class="reports-filters" id="institutionalReportFilters" onsubmit="event.preventDefault()">
        <label class="field">
          <span>Periodo</span>
          <select class="input" name="period">
            <option value="">Todos los periodos</option>
            ${periodOptions}
          </select>
        </label>
        <label class="field">
          <span>Flujo</span>
          <select class="input" name="direction">
            <option value="">Todos los flujos</option>
            <option value="SALIENTE">SGMS · Saliente</option>
            <option value="ENTRANTE">SGME · Entrante</option>
          </select>
        </label>
        <label class="field">
          <span>Facultad</span>
          <select class="input" name="faculty">
            <option value="">Todas las facultades</option>
            ${facultyOptions}
          </select>
        </label>
        <label class="reports-checkbox">
          <input type="checkbox" name="includeHistorical" checked />
          <span>Incluir historial importado</span>
        </label>
      </form>
      <div class="reports-actions">
        <button class="btn btn-primary" type="button" id="exportReportCsvBtn">Exportar CSV / Excel</button>
        <button class="btn btn-soft" type="button" id="printReportPdfBtn">Imprimir / Guardar PDF</button>
      </div>
      <div id="institutionalReportBody" aria-live="polite"></div>
    </section>`,
    'historical-dialog reports-dialog',
  );

  const root = document.querySelector('#institutional-reports-view');
  const form = root.querySelector('#institutionalReportFilters');
  const body = root.querySelector('#institutionalReportBody');
  const csvBtn = root.querySelector('#exportReportCsvBtn');
  const pdfBtn = root.querySelector('#printReportPdfBtn');

  let currentReport = initial;

  function renderReport() {
    currentReport = buildInstitutionalReport(applications, calls, historicalRecords, {
      period: form.elements.period.value,
      direction: form.elements.direction.value,
      faculty: form.elements.faculty.value,
      includeHistorical: form.elements.includeHistorical.checked,
    });

    const t = currentReport.totals;
    body.innerHTML = `
      <div class="reports-kpis">
        <article class="reports-kpi"><strong>${t.totalRegistros}</strong><span>Total consolidado</span></article>
        <article class="reports-kpi"><strong>${t.totalExpedientes}</strong><span>Expedientes operativos</span></article>
        <article class="reports-kpi"><strong>${t.salientes}</strong><span>SGMS · Salientes</span></article>
        <article class="reports-kpi"><strong>${t.entrantes}</strong><span>SGME · Entrantes</span></article>
        <article class="reports-kpi"><strong>${t.enMovilidad}</strong><span>En movilidad</span></article>
        <article class="reports-kpi"><strong>${t.historicos}</strong><span>Históricos importados</span></article>
      </div>
      <div class="reports-section">
        <h3>Resumen por periodo académico</h3>
        ${renderPeriodTable(currentReport.byPeriod)}
      </div>
      <div class="reports-section">
        <h3>Resumen por facultad (expedientes operativos)</h3>
        ${renderFacultyTable(currentReport.byFaculty)}
      </div>
      <div class="reports-section">
        <h3>Distribución por estado</h3>
        ${renderStatusTable(currentReport.byStatus)}
      </div>
    `;
  }

  form.oninput = renderReport;
  form.onchange = renderReport;

  csvBtn.onclick = () => {
    const today = new Date().toISOString().slice(0, 10);
    const csv = reportToCsv(currentReport, { generatedAt: today });
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `reporte-institucional-sigma-ocri-${today}.csv`;
    document.body.append(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    if (typeof toast === 'function') toast('Reporte institucional exportado en CSV.');
  };

  pdfBtn.onclick = () => {
    const htmlDoc = reportToPrintableHtml(currentReport, {
      generatedAt: new Date().toLocaleDateString('es-PE'),
    });
    const popup = window.open('', '_blank', 'noopener,noreferrer,width=920,height=720');
    if (!popup) {
      if (typeof toast === 'function') {
        toast('Permite ventanas emergentes para abrir la vista imprimible en PDF.');
      }
      return;
    }
    popup.document.open();
    popup.document.write(htmlDoc);
    popup.document.close();
    popup.focus();
    setTimeout(() => popup.print(), 250);
  };

  renderReport();
}
