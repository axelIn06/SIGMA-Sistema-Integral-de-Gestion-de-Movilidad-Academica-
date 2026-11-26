const clean = (value) =>
  String(value ?? '')
    .trim()
    .replace(/\s+/g, ' ');
const header = (value) =>
  clean(value)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase();

export function historicalRows(rows) {
  let columns = {};
  const records = [];
  const skipped = [];
  for (const [index, row] of rows.entries()) {
    const labels = row.map(header);
    const origin = labels.indexOf('UNIVERSIDAD DE ORIGEN');
    const destination = labels.indexOf('UNIVERSIDAD DE DESTINO');
    if (origin >= 0 || destination >= 0) columns = { origin, destination };
    const name = labels.findIndex((v) =>
      ['NOMBRES Y APELLIDOS', 'APELLIDOS Y NOMBRES', 'NOMBRE COMPLETO'].includes(v),
    );
    if (name >= 0) {
      columns.name = name;
      columns.email = labels.findIndex((v) =>
        ['CORREO ELECTRONICO', 'CORREO', 'EMAIL', 'CORREO INSTITUCIONAL'].includes(v),
      );
      columns.program = labels.indexOf('CARRERA PROFESIONAL');
      continue;
    }
    if (columns.name === undefined) continue;
    const full_name = clean(row[columns.name]);
    const email = clean(row[columns.email]).toLowerCase();
    if (!full_name && !email) continue;
    const record = {
      full_name,
      email,
      origin: clean(row[columns.origin]),
      destination: clean(row[columns.destination]),
      program: clean(row[columns.program]) || null,
    };
    if (
      full_name &&
      /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) &&
      record.origin &&
      record.destination
    )
      records.push(record);
    else skipped.push(index + 1);
  }
  return { records, skipped };
}
