import { z } from 'zod';
import { getWordList, WORD_LISTS } from './locations';

export const settingsSchema = z
  .object({
    wordListId: z.enum([...WORD_LISTS.map((x) => x.id), 'custom']),
    custom: z.array(z.string().trim().min(1).max(40)).max(80),
    minutes: z.number().int().min(0).max(60),
    otters: z.number().int().min(1).max(3),
    voting: z.boolean(),
    rotate: z.boolean(),
  })
  .refine(
    (s) => s.wordListId !== 'custom' || new Set(s.custom.map((w) => w.toLowerCase())).size >= 3,
    'Use at least three distinct custom words.',
  );
export type Settings = z.infer<typeof settingsSchema>;
export const defaults: Settings = {
  wordListId: 'places',
  custom: [],
  minutes: 0,
  otters: 1,
  voting: false,
  rotate: true,
};
export const wordsFor = (s: Settings) =>
  s.wordListId === 'custom' ? { name: 'Custom pack', words: s.custom } : getWordList(s.wordListId);
export const minimum = (s: Settings) => 2 * s.otters + 1;
export function parsePack(text: string) {
  const words = new Map<string, string>();
  for (const item of text.split(/[,\n]/)) {
    const w = item.trim();
    if (w) words.set(w.toLowerCase(), w);
  }
  return [...words.values()];
}
export function deal(
  ids: string[],
  options: Settings,
  previous: string[],
  recent: string[],
  random = Math.random,
) {
  if (ids.length < minimum(options))
    throw new Error('Need at least ' + minimum(options) + ' players.');
  const pick = <T>(items: readonly T[]) => items[Math.floor(random() * items.length)];
  const pool = [...ids],
    spies: string[] = [];
  while (spies.length < options.otters) {
    const fresh = pool.filter((id) => !previous.includes(id));
    const id = pick(options.rotate && fresh.length ? fresh : pool);
    spies.push(id);
    pool.splice(pool.indexOf(id), 1);
  }
  const words = wordsFor(options).words;
  const available = words.filter((w) => !recent.slice(-Math.min(5, words.length - 1)).includes(w));
  const word = pick(available.length ? available : words);
  return { spies, word, starter: pick(ids), recent: [...recent, word].slice(-5) };
}
export function tally(votes: (string | null)[]) {
  const counts = new Map<string, number>();
  for (const vote of votes) if (vote) counts.set(vote, (counts.get(vote) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1]);
}
