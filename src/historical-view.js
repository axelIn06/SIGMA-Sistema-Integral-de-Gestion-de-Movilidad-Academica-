import { esc } from './utils.js';
import { historicalRows } from './historical-rows.js';

function table(records) {
  if (!records.length) return '';
  return (
    '<div style="overflow:auto;max-height:20rem"><table><thead><tr><th>Estudiante</th><th>Periodo</th><th>Origen</th><th>Destino</th><th>Carrera</th></tr></thead><tbody>' +
    records
      .map(
        (r) =>
          '<tr><td>' +
          esc(r.full_name) +
          '<br><small>' +
          esc(r.email) +
          '</small></td><td>' +
          esc(r.period) +
          '</td><td>' +
          esc(r.origin) +
          '</td><td>' +
          esc(r.destination) +
          '</td><td>' +
          esc(r.program) +
          '</td></tr>',
      )
      .join('') +
    '</tbody></table></div>'
  );
}

export async function historicalView(client, modal, admin) {
  modal(
    '<section id="historical-view"><div class="section-title"><h2>Historial de movilidad</h2><button class="btn btn-soft" onclick="closeModal()">Cerrar</button></div></section>',
  );
  const root = document.querySelector('#historical-view');
  if (!client) {
    root.append('Se requiere conexión a SIGMA.');
    return;
  }
  if (!admin) {
    const { data, error } = await client
      .from('historical_mobilities')
      .select('full_name,email,period,origin,destination,program')
      .order('period', { ascending: false });
    root.insertAdjacentHTML(
      'beforeend',
      error
        ? 'No se pudo consultar el historial.'
        : table(data) || 'Aún no hay movilidades importadas vinculadas a tu cuenta.',
    );
    return;
  }
  root.insertAdjacentHTML(
    'beforeend',
    '<form><label>Archivo Excel<input type="file" accept=".xlsx" required></label><label>Hoja<select required></select></label><label>Periodo<input name="period" placeholder="2025-I" pattern="[0-9]{4}-(I|II)" required></label><p role="status"></p><div class="preview"></div><button class="btn btn-primary" disabled>Confirmar importación</button></form>',
  );
  const form = root.querySelector('form');
  const file = form.querySelector('[type=file]');
  const sheet = form.querySelector('select');
  const period = form.elements.period;
  const status = form.querySelector('[role=status]');
  const preview = form.querySelector('.preview');
  const submit = form.querySelector('button');
  let records = [];
  let version = 0;
  async function refresh(newFile) {
    const request = ++version;
    records = [];
    submit.disabled = true;
    preview.replaceChildren();
    if (newFile) sheet.replaceChildren();
    const book = file.files[0];
    if (!book) {
      status.textContent = '';
      return;
    }
    status.textContent = 'Leyendo Excel…';
    try {
      const { default: read, readSheetNames } = await import('read-excel-file');
      if (newFile) {
        const names = await readSheetNames(book);
        if (request !== version) return;
        for (const name of names) sheet.add(new Option(name, name));
        const match = book.name.match(/(20\d{2})\s*[-–]\s*(II|I|2|1)\b/i);
        period.value = match
          ? match[1] + '-' + ({ 1: 'I', 2: 'II' }[match[2]] || match[2].toUpperCase())
          : '';
      }
      const rows = await read(book, { sheet: sheet.value });
      if (request !== version) return;
      const parsed = historicalRows(rows);
      records = parsed.records;
      status.textContent =
        records.length +
        ' filas listas.' +
        (parsed.skipped.length
          ? ' Revisa las filas omitidas en Excel: ' + parsed.skipped.join(', ') + '.'
          : '');
      preview.innerHTML = table(records.map((r) => ({ ...r, period: period.value })));
      submit.disabled = !records.length;
    } catch {
      if (request === version)
        status.textContent = 'No se pudo leer la hoja. Selecciona un archivo .xlsx válido.';
    }
  }
  file.onchange = () => refresh(true);
  sheet.onchange = () => refresh(false);
  period.oninput = () => {
    preview.innerHTML = table(records.map((r) => ({ ...r, period: period.value })));
  };
  form.onsubmit = async (event) => {
    event.preventDefault();
    if (submit.disabled || !records.length) return;
    const payload = records.map((r) => ({ ...r, period: period.value }));
    for (const control of form.elements) control.disabled = true;
    try {
      const { data, error } = await client.rpc('import_historical_mobilities', {
        records: payload,
      });
      if (error) throw error;
      status.textContent = 'Importadas: ' + data + '. Duplicadas: ' + (payload.length - data) + '.';
      records = [];
    } catch (error) {
      status.textContent = 'No se completó la importación. ' + error.message;
    } finally {
      for (const control of form.elements) control.disabled = false;
      submit.disabled = !records.length;
    }
  };
}
