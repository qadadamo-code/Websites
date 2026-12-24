/** One CSV cell, safe to open in a spreadsheet program. Text typed by a stranger (a customer's name, a note)
 *  that starts like a formula (= + - @, tab, carriage return) would be run as one by Excel or Sheets, so it
 *  gets a leading apostrophe and stays text. Plain numbers, negative ones too, are left as they are. */
export function csvCell(v: unknown): string {
  const x = v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v);
  const y = /^[=+\-@\t\r]/.test(x) && !/^-?\d+(?:\.\d+)?$/.test(x) ? "'" + x : x;
  return /[",\n\r]/.test(y) ? '"' + y.replace(/"/g, '""') + '"' : y;
}
export function csvRow(cells: unknown[]): string { return cells.map(csvCell).join(','); }
