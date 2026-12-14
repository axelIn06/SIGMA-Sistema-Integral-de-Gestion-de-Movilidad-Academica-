const clean = (value) =>
  String(value ?? '')
    .trim()
    .replace(/\s+/g, ' ');

const header = (value) =>
  clean(value)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase();

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const PERIOD_RE = /(20\d{2})\s*[-–/]\s*(II|I|2|1)\b/i;

const PERUVIAN_DESTINATIONS = [
  /\b(UNMSM|UNI|PUCP|UNALM|UNFV|UNAC|UNSA|UNAP|UNCP|UNP|UNT|UNSCH|UNHEVAL|UNAS|UNJBG|UNTRM|UNPRG|UNMSM|UNU|UNAMBA|UNAJMA|UNAMAD|UNDC|UNF|UNACH|UNISCJSA|UNA\s*PUNO|UPCH|ULIMA|UPC|USIL|UDEP|UCSP|UCV|UPN|UTP|USMP|URP|UCSM)\b/i,
  /\b(PERU|PERÚ|LIMA|AREQUIPA|PUNO|TRUJILLO|PIURA|TACNA|AYACUCHO|HUANCAYO|CAJAMARCA|CUSCO|APURIMAC|APURÍMAC|MADRE DE DIOS)\b/i,
];

export function normalizePeriod(value) {
  const match = String(value ?? '').match(PERIOD_RE);
  if (!match) return '';
  const term = { 1: 'I', 2: 'II' }[match[2]] || match[2].toUpperCase();
  return `${match[1]}-${term}`;
}

export function extractStudentCode(explicitCode, email) {
  const direct = clean(explicitCode).toLowerCase().replace(/[^a-z0-9]/g, '');
  if (/^[a-z0-9]{4,20}$/.test(direct)) return direct;
  const local = clean(email).toLowerCase().split('@')[0] || '';
  if (/^\d{6}$/.test(local)) return local;
  return null;
}

export function inferHistoricalScope(origin, destination, fallback = 'INTERNACIONAL') {
  const target = clean(origin).toUpperCase().includes('UNSAAC') ? destination : origin;
  const text = clean(target);
  if (!text) return fallback;
  if (PERUVIAN_DESTINATIONS.some((pattern) => pattern.test(text))) return 'NACIONAL';
  return fallback;
}

function parseConfirmation(value) {
  const normalized = header(value);
  if (!normalized) return true;
  if (/^(NO|N|CANCELAD|DESIST|RENUNC|RECHAZ)/.test(normalized)) return false;
  return true;
}

function parseDni(value) {
  const digits = String(value ?? '').replace(/\D/g, '');
  return /^\d{8,15}$/.test(digits) ? digits : null;
}

export function parseCsvRows(text) {
  const source = String(text ?? '').replace(/^\uFEFF/, '');
  const rows = [];
  let row = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < source.length; i += 1) {
    const ch = source[i];
    if (inQuotes) {
      if (ch === '"') {
        if (source[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\r') {
      if (source[i + 1] === '\n') i += 1;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else if (ch === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

function findHeaderIndex(labels, matcher) {
  return labels.findIndex((label) => label && matcher(label));
}

export function historicalRows(rows, options = {}) {
  const defaultPeriod = normalizePeriod(options.defaultPeriod || '');
  const defaultScope = options.defaultScope === 'NACIONAL' ? 'NACIONAL' : 'INTERNACIONAL';

  let columns = {};
  let blockPeriod = defaultPeriod;
  const records = [];
  const skipped = [];

  for (const [index, row] of rows.entries()) {
    if (!Array.isArray(row)) continue;
    const labels = row.map(header);

    const originIdx = findHeaderIndex(labels, (v) => v === 'UNIVERSIDAD DE ORIGEN' || v === 'ORIGEN');
    const destinationIdx = findHeaderIndex(
      labels,
      (v) => v === 'UNIVERSIDAD DE DESTINO' || v === 'DESTINO',
    );
    const nameIdx = findHeaderIndex(labels, (v) =>
      [
        'NOMBRES Y APELLIDOS',
        'APELLIDOS Y NOMBRES',
        'NOMBRE COMPLETO',
        'ESTUDIANTE',
      ].includes(v),
    );
    const confirmedIdx = findHeaderIndex(
      labels,
      (v) => v.includes('CONFIRMACION DE MOVILIDAD') || v === 'CONFIRMACION',
    );

    if (originIdx >= 0 || destinationIdx >= 0) {
      columns = {
        origin: originIdx,
        destination: destinationIdx,
        confirmed: confirmedIdx >= 0 ? confirmedIdx : -1,
      };
      if (nameIdx < 0) continue;
    }

    if (nameIdx >= 0) {
      columns = {
        ...columns,
        name: nameIdx,
        email: findHeaderIndex(labels, (v) =>
          [
            'CORREO ELECTRONICO',
            'CORREO',
            'EMAIL',
            'E-MAIL',
            'CORREO INSTITUCIONAL',
          ].includes(v),
        ),
        code: findHeaderIndex(labels, (v) =>
          [
            'CODIGO',
            'CODIGO DE ESTUDIANTE',
            'CODIGO UNIVERSITARIO',
            'CODIGO UNSAAC',
            'COD',
          ].includes(v),
        ),
        program: findHeaderIndex(labels, (v) =>
          ['CARRERA PROFESIONAL', 'CARRERA', 'ESCUELA PROFESIONAL', 'PROGRAMA'].includes(v),
        ),
        dni: findHeaderIndex(labels, (v) => ['DNI', 'N° DNI', 'NRO DNI', 'DOCUMENTO'].includes(v)),
        confirmed:
          confirmedIdx >= 0
            ? confirmedIdx
            : typeof columns.confirmed === 'number'
              ? columns.confirmed
              : -1,
      };
      continue;
    }

    // Detecta títulos de bloque con periodo (p. ej. "BUAP 2025-1", "UNICAMP 2025-I")
    const nonEmptyCells = row.map(clean).filter(Boolean);
    if (nonEmptyCells.length > 0 && nonEmptyCells.length <= 3) {
      const detected = nonEmptyCells.map(normalizePeriod).find(Boolean);
      if (detected) {
        blockPeriod = detected;
        continue;
      }
    }

    if (columns.name === undefined) continue;

    const full_name = clean(row[columns.name]);
    const rawEmail = columns.email >= 0 ? clean(row[columns.email]).toLowerCase() : '';
    const email = EMAIL_RE.test(rawEmail) ? rawEmail : null;
    const rawCode = columns.code >= 0 ? row[columns.code] : '';
    const student_code = extractStudentCode(rawCode, rawEmail);

    // Ignora filas vacías de plantilla (solo tienen origen/destino/número correlativo)
    if (!full_name && !rawEmail && !student_code) continue;

    const origin = columns.origin >= 0 ? clean(row[columns.origin]) : '';
    const destination = columns.destination >= 0 ? clean(row[columns.destination]) : '';
    const program = columns.program >= 0 ? clean(row[columns.program]) || null : null;
    const dni = columns.dni >= 0 ? parseDni(row[columns.dni]) : null;
    const confirmed =
      columns.confirmed >= 0 ? parseConfirmation(row[columns.confirmed]) : true;
    const period = blockPeriod || defaultPeriod;
    const mobility_scope = inferHistoricalScope(origin, destination, defaultScope);

    const reasons = [];
    if (!full_name) reasons.push('sin nombre');
    if (!email && !student_code) reasons.push('sin código ni correo');
    if (!origin || !destination) reasons.push('sin origen o destino');

    if (reasons.length) {
      skipped.push({ row: index + 1, name: full_name || rawEmail || '', reason: reasons.join(', ') });
      continue;
    }

    records.push({
      full_name,
      email,
      student_code,
      dni,
      origin,
      destination,
      program,
      period,
      mobility_scope,
      confirmed,
    });
  }

  return { records, skipped };
}
