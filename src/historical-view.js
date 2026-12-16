import { esc } from './utils.js';
import { historicalRows, normalizePeriod, parseCsvRows } from './historical-rows.js';

function scopeBadge(scope) {
  return scope === 'NACIONAL'
    ? '<span class="badge info">Nacional</span>'
    : '<span class="badge neutral">Internacional</span>';
}

function statusBadge(confirmed) {
  return confirmed === false
    ? '<span class="badge warn">No confirmada</span>'
    : '<span class="badge ok">Confirmada</span>';
}

function renderTable(records, { deletable = false } = {}) {
  if (!records.length) return '';
  return (
    '<div class="historical-table-wrap"><table class="table"><thead><tr>' +
    '<th>Código</th><th>Estudiante</th><th>Periodo</th><th>Origen → Destino</th><th>Ámbito</th><th>Carrera</th><th>Estado</th>' +
    (deletable ? '<th></th>' : '') +
    '</tr></thead><tbody>' +
    records
      .map(
        (r) =>
          '<tr>' +
          '<td><strong>' +
          esc(r.student_code || '—') +
          '</strong>' +
          (r.dni ? '<br><small>DNI ' + esc(r.dni) + '</small>' : '') +
          '</td>' +
          '<td>' +
          esc(r.full_name) +
          (r.email ? '<br><small>' + esc(r.email) + '</small>' : '') +
          '</td>' +
          '<td><strong>' +
          esc(r.period || 'Falta periodo') +
          '</strong></td>' +
          '<td>' +
          esc(r.origin) +
          ' → ' +
          esc(r.destination) +
          '</td>' +
          '<td>' +
          scopeBadge(r.mobility_scope) +
          '</td>' +
          '<td>' +
          esc(r.program || '—') +
          '</td>' +
          '<td>' +
          statusBadge(r.confirmed) +
          '</td>' +
          (deletable
            ? '<td><button class="btn btn-soft btn-sm" type="button" data-delete-id="' +
              esc(r.id) +
              '">Eliminar</button></td>'
            : '') +
          '</tr>',
      )
      .join('') +
    '</tbody></table></div>'
  );
}

function filterStoredRecords(rows, query) {
  const term = String(query || '')
    .trim()
    .toLowerCase();
  if (!term) return rows;
  return rows.filter((r) =>
    [r.student_code, r.full_name, r.email, r.dni, r.period, r.origin, r.destination, r.program]
      .filter(Boolean)
      .some((value) => String(value).toLowerCase().includes(term)),
  );
}

export async function historicalView(client, modal, admin, onChanged = null) {
  modal(
    '<section id="historical-view"><div class="modal-head"><div><span class="eyebrow">Historial desde 2022</span><h2>Historial de movilidad anterior</h2><p class="muted">' +
      (admin
        ? 'Carga hojas de Excel o CSV de periodos anteriores y consulta los registros vinculados automáticamente por código universitario o correo.'
        : 'Movilidades anteriores vinculadas automáticamente a tu código universitario o correo institucional.') +
      '</p></div><button class="modal-close" type="button" onclick="closeModal()">×</button></div></section>',
    'historical-dialog',
  );
  const root = document.querySelector('#historical-view');
  if (!client) {
    root.insertAdjacentHTML(
      'beforeend',
      '<p class="muted">Se requiere conexión a SIGMA para consultar el historial.</p>',
    );
    return;
  }

  if (!admin) {
    const { data, error } = await client
      .from('historical_mobilities')
      .select(
        'full_name,email,student_code,dni,period,origin,destination,program,mobility_scope,confirmed',
      )
      .order('period', { ascending: false });
    if (error) {
      root.insertAdjacentHTML(
        'beforeend',
        '<div class="empty">No se pudo consultar el historial importado.</div>',
      );
      return;
    }
    const rows = data || [];
    const confirmedCount = rows.filter((item) => item.confirmed !== false).length;
    root.insertAdjacentHTML(
      'beforeend',
      rows.length
        ? '<p class="historical-summary">Se encontraron <strong>' +
            rows.length +
            '</strong> ' +
            (rows.length === 1 ? 'registro histórico' : 'registros históricos') +
            ' vinculados a tu cuenta (' +
            confirmedCount +
            ' confirmadas).</p>' +
            renderTable(rows)
        : '<div class="empty">Aún no hay movilidades anteriores vinculadas a tu cuenta.</div>',
    );
    return;
  }

  root.insertAdjacentHTML(
    'beforeend',
    '<div class="historical-tabs" role="tablist">' +
      '<button class="btn btn-primary btn-sm" type="button" data-tab="import">Importar Excel / CSV</button>' +
      '<button class="btn btn-soft btn-sm" type="button" data-tab="stored">Registros guardados (<span data-stored-count>…</span>)</button>' +
      '</div>' +
      '<div data-panel="import">' +
      '<form class="historical-form">' +
      '<div class="historical-form-grid">' +
      '<label class="field"><span>Archivo Excel o CSV</span><input class="input" type="file" accept=".xlsx,.csv" required></label>' +
      '<label class="field" data-sheet-field><span>Hoja de Excel</span><select class="input"></select></label>' +
      '<label class="field"><span>Periodo por defecto (si no figura en el archivo)</span><input class="input" name="period" placeholder="Ej. 2025-I" pattern="[0-9]{4}-(I|II)"></label>' +
      '<label class="field"><span>Ámbito por defecto</span><select class="input" name="scope"><option value="INTERNACIONAL">Internacional</option><option value="NACIONAL">Nacional</option></select></label>' +
      '</div>' +
      '<p class="historical-status" role="status"></p>' +
      '<div class="historical-skipped"></div>' +
      '<div class="preview"></div>' +
      '<div class="historical-actions"><button class="btn btn-primary" type="submit" disabled>Confirmar importación</button></div>' +
      '</form>' +
      '</div>' +
      '<div data-panel="stored" hidden>' +
      '<div class="historical-search-bar"><input class="input" type="search" placeholder="Buscar por código, nombre, correo, DNI, universidad o periodo…"></div>' +
      '<div class="stored-list"><div class="empty">Cargando registros…</div></div>' +
      '</div>',
  );

  const tabButtons = [...root.querySelectorAll('[data-tab]')];
  const importPanel = root.querySelector('[data-panel="import"]');
  const storedPanel = root.querySelector('[data-panel="stored"]');
  const storedCountEl = root.querySelector('[data-stored-count]');
  const storedListEl = root.querySelector('.stored-list');
  const searchInput = storedPanel.querySelector('input[type="search"]');

  const form = root.querySelector('form');
  const fileInput = form.querySelector('[type=file]');
  const sheetField = form.querySelector('[data-sheet-field]');
  const sheetSelect = sheetField.querySelector('select');
  const periodInput = form.elements.period;
  const scopeSelect = form.elements.scope;
  const statusEl = form.querySelector('[role=status]');
  const skippedEl = form.querySelector('.historical-skipped');
  const previewEl = form.querySelector('.preview');
  const submitBtn = form.querySelector('button[type="submit"]');

  let rawRows = [];
  let records = [];
  let storedRows = [];
  let version = 0;

  function setActiveTab(tab) {
    importPanel.hidden = tab !== 'import';
    storedPanel.hidden = tab !== 'stored';
    for (const btn of tabButtons) {
      const active = btn.dataset.tab === tab;
      btn.classList.toggle('btn-primary', active);
      btn.classList.toggle('btn-soft', !active);
    }
  }

  for (const btn of tabButtons) {
    btn.onclick = () => setActiveTab(btn.dataset.tab);
  }

  function renderStored() {
    const filtered = filterStoredRecords(storedRows, searchInput.value);
    storedListEl.innerHTML = filtered.length
      ? renderTable(filtered, { deletable: true })
      : '<div class="empty">No hay registros históricos que coincidan con la búsqueda.</div>';

    for (const delBtn of storedListEl.querySelectorAll('[data-delete-id]')) {
      delBtn.onclick = async () => {
        const id = delBtn.dataset.deleteId;
        if (!window.confirm('¿Eliminar este registro del historial importado?')) return;
        delBtn.disabled = true;
        const { error } = await client.rpc('delete_historical_mobility', { target_id: id });
        if (error) {
          delBtn.disabled = false;
          window.alert('No se pudo eliminar: ' + error.message);
          return;
        }
        storedRows = storedRows.filter((item) => item.id !== id);
        storedCountEl.textContent = String(storedRows.length);
        renderStored();
        if (typeof onChanged === 'function') await onChanged();
      };
    }
  }

  async function loadStored() {
    const { data, error } = await client
      .from('historical_mobilities')
      .select(
        'id,full_name,email,student_code,dni,period,origin,destination,program,mobility_scope,confirmed',
      )
      .order('period', { ascending: false })
      .order('created_at', { ascending: false });
    if (error) {
      storedCountEl.textContent = '0';
      storedListEl.innerHTML =
        '<div class="empty">No se pudo cargar el historial guardado: ' +
        esc(error.message) +
        '</div>';
      return;
    }
    storedRows = data || [];
    storedCountEl.textContent = String(storedRows.length);
    renderStored();
  }

  searchInput.oninput = renderStored;

  function recomputePreview() {
    if (!rawRows.length) {
      records = [];
      previewEl.replaceChildren();
      skippedEl.replaceChildren();
      submitBtn.disabled = true;
      return;
    }
    const parsed = historicalRows(rawRows, {
      defaultPeriod: periodInput.value,
      defaultScope: scopeSelect.value,
    });
    records = parsed.records;
    const missingPeriodCount = records.filter((r) => !r.period).length;
    const periods = [...new Set(records.map((r) => r.period).filter(Boolean))];

    statusEl.textContent =
      records.length +
      ' registros listos' +
      (periods.length ? ' (' + periods.join(', ') + ')' : '') +
      '.' +
      (missingPeriodCount
        ? ' Falta indicar el periodo por defecto (formato AAAA-I o AAAA-II) para ' +
          missingPeriodCount +
          ' filas.'
        : '') +
      (parsed.skipped.length ? ' ' + parsed.skipped.length + ' filas omitidas.' : '');

    skippedEl.innerHTML = parsed.skipped.length
      ? '<details class="historical-skipped-details"><summary>Ver ' +
        parsed.skipped.length +
        ' filas omitidas</summary><ul>' +
        parsed.skipped
          .map(
            (item) =>
              '<li>Fila ' +
              esc(item.row) +
              (item.name ? ' (' + esc(item.name) + ')' : '') +
              ': ' +
              esc(item.reason) +
              '</li>',
          )
          .join('') +
        '</ul></details>'
      : '';

    previewEl.innerHTML = renderTable(records);
    submitBtn.disabled = !records.length || missingPeriodCount > 0;
  }

  async function refreshFile(newFile) {
    const request = ++version;
    rawRows = [];
    records = [];
    submitBtn.disabled = true;
    previewEl.replaceChildren();
    skippedEl.replaceChildren();
    if (newFile) sheetSelect.replaceChildren();

    const file = fileInput.files[0];
    if (!file) {
      statusEl.textContent = '';
      return;
    }

    const isCsv = /\.csv$/i.test(file.name);
    sheetField.hidden = isCsv;
    statusEl.textContent = isCsv ? 'Leyendo CSV…' : 'Leyendo Excel…';

    try {
      if (newFile) {
        const detectedFromName = normalizePeriod(file.name);
        if (detectedFromName) periodInput.value = detectedFromName;
      }

      if (isCsv) {
        const text = await file.text();
        if (request !== version) return;
        rawRows = parseCsvRows(text);
      } else {
        const { default: read, readSheetNames } = await import('read-excel-file');
        if (newFile) {
          const names = await readSheetNames(file);
          if (request !== version) return;
          for (const name of names) sheetSelect.add(new Option(name, name));
          if (!periodInput.value && names[0]) {
            const detectedFromSheet = normalizePeriod(names[0]);
            if (detectedFromSheet) periodInput.value = detectedFromSheet;
          }
        }
        const selectedSheet = sheetSelect.value;
        if (!periodInput.value && selectedSheet) {
          const detectedFromSheet = normalizePeriod(selectedSheet);
          if (detectedFromSheet) periodInput.value = detectedFromSheet;
        }
        rawRows = await read(file, { sheet: selectedSheet });
        if (request !== version) return;
      }

      recomputePreview();
    } catch {
      if (request === version) {
        statusEl.textContent =
          'No se pudo leer el archivo. Selecciona un archivo .xlsx o .csv válido.';
      }
    }
  }

  fileInput.onchange = () => refreshFile(true);
  sheetSelect.onchange = () => refreshFile(false);
  periodInput.oninput = recomputePreview;
  scopeSelect.onchange = recomputePreview;

  form.onsubmit = async (event) => {
    event.preventDefault();
    if (submitBtn.disabled || !records.length) return;
    const payload = records.map((r) => ({
      period: r.period,
      full_name: r.full_name,
      email: r.email,
      student_code: r.student_code,
      dni: r.dni,
      origin: r.origin,
      destination: r.destination,
      program: r.program,
      mobility_scope: r.mobility_scope,
      confirmed: r.confirmed,
    }));
    for (const control of form.elements) control.disabled = true;
    statusEl.textContent = 'Guardando registros en SIGMA…';
    try {
      const { data, error } = await client.rpc('import_historical_mobilities', {
        records: payload,
      });
      if (error) throw error;
      statusEl.textContent =
        'Importación completada. Nuevos registros: ' +
        data +
        '. Duplicados omitidos: ' +
        (payload.length - data) +
        '.';
      records = [];
      rawRows = [];
      await loadStored();
      if (typeof onChanged === 'function') await onChanged();
    } catch (error) {
      statusEl.textContent = 'No se completó la importación. ' + error.message;
    } finally {
      for (const control of form.elements) control.disabled = false;
      submitBtn.disabled = !records.length;
    }
  };

  await loadStored();
}
