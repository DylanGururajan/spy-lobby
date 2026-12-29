import { z } from 'zod';
import { getWordList, WORD_LISTS } from './locations';

export const settingsSchema = z.object({
  wordListId: z.enum(WORD_LISTS.map((x) => x.id)),
  custom: z.array(z.string().trim().min(1).max(40)).max(80),
  minutes: z.number().int().min(0).max(60),
  otters: z.number().int().min(1).max(3),
});
export type Settings = z.infer<typeof settingsSchema>;
export const defaults: Settings = {
  wordListId: 'places',
  custom: [],
  minutes: 0,
  otters: 1,
};
export function wordsFor(s: Settings) {
  const pack = getWordList(s.wordListId);
  const unique = new Map<string, string>();
  for (const word of [...pack.words, ...s.custom]) {
    const clean = word.trim();
    const key = clean.toLowerCase();
    if (key && !unique.has(key)) unique.set(key, clean);
  }
  return {
    name: pack.name,
    words: [...unique.values()].sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' })),
  };
}
export const minimum = (s: Settings) => 2 * s.otters + 1;
export function parsePack(text: string) {
  const words = new Map<string, string>();
  for (const item of text.split(/[,\n]/)) {
    const w = item.trim();
    if (w) words.set(w.toLowerCase(), w);
  }
  return [...words.values()];
}
export function deal(ids: string[], options: Settings, recent: string[], random = Math.random) {
  if (ids.length < minimum(options))
    throw new Error('Need at least ' + minimum(options) + ' players.');
  const pick = <T>(items: readonly T[]) => items[Math.floor(random() * items.length)];
  const pool = [...ids],
    spies: string[] = [];
  while (spies.length < options.otters) {
    const id = pick(pool);
    spies.push(id);
    pool.splice(pool.indexOf(id), 1);
  }
  const words = wordsFor(options).words;
  const available = words.filter((w) => !recent.slice(-Math.min(5, words.length - 1)).includes(w));
  const word = pick(available.length ? available : words);
  return { spies, word, starter: pick(ids), recent: [...recent, word].slice(-5) };
}
