/**
 * A headline line whose closing word carries the accent colour.
 *
 * The hero's two lines were written with the last word highlighted. Keeping
 * that when the text became editable means deriving the accent from the
 * sentence rather than storing markup: the final word is the one that lands,
 * and it is the one that gets the colour.
 */
export function AccentedLine({ text }: { text: string }) {
  const words = text.trim().split(/\s+/);
  if (words.length === 0 || text.trim() === "") return null;

  const last = words.pop() as string;
  const lead = words.join(" ");

  return (
    <span className="block">
      {lead ? `${lead} ` : ""}
      <span className="text-signal-ink">{last}</span>
    </span>
  );
}
