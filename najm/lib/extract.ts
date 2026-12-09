export function extract(text: string) {
  const note = (text.match(/<najm-note>([\s\S]*?)<\/najm-note>/) || [])[1]?.trim() || '';
  const suggest = ((text.match(/<najm-suggest>([\s\S]*?)<\/najm-suggest>/) || [])[1] || '')
    .split('\n').map((x) => x.replace(/^[\s\-*•\d.)]+/, '').trim()).filter(Boolean).slice(0, 4);
  const start = text.search(/<!DOCTYPE html>/i);
  const end = text.toLowerCase().lastIndexOf('</html>');
  const html = start >= 0 && end > start ? text.slice(start, end + 7) : '';
  return { note, suggest, html };
}

/** Assistant messages keep their suggestions after a marker so the chat can render them as buttons. */
export function withSuggest(note: string, suggest: string[]) {
  return suggest.length ? `${note}\n\n[[sug]]${JSON.stringify(suggest)}` : note;
}
