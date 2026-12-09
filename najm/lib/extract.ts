export function extract(text: string) {
  const note = (text.match(/<najm-note>([\s\S]*?)<\/najm-note>/) || [])[1]?.trim() || '';
  const start = text.search(/<!DOCTYPE html>/i);
  const end = text.toLowerCase().lastIndexOf('</html>');
  const html = start >= 0 && end > start ? text.slice(start, end + 7) : '';
  return { note, html };
}
