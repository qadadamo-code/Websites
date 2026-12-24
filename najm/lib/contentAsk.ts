/** A number the owner wrote in the topic wins over the default count ("منشور واحد", "one post", "4 منشورات"). */
export function askedCount(topic: string | undefined): number | null {
  const v = String(topic || '');
  if (/(منشور|بوست|إعلان|اعلان|ستوري|قصة|مقال|ريل|فكرة)\s+(نصي\s+)?(واحد|واحدة)(?![\u0600-\u06FF])|\b(one|single|1)\s+(text\s+)?(post|story|ad|reel|article|idea)\b|(واحد|واحدة)\s+فقط/i.test(v)) return 1;
  const m = v.match(/(?:^|\D)([2-6])\s*(منشورات|بوستات|إعلانات|اعلانات|قصص|مقالات|أفكار|افكار|posts|stories|ads|reels|articles|ideas)/i);
  return m ? Number(m[1]) : null;
}
/** The owner asked for words only: no picture is made for the post. */
export const TEXT_ONLY = /نصي|نصية|بدون\s+صور|بلا\s+صور|text[- ]only|no\s+images?/i;

