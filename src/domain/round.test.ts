import { it, expect } from 'vitest';
import { defaults, deal, parsePack, settingsSchema, wordsFor } from './round';
import { getWordList, WORD_LISTS } from './locations';
const ids = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
it('requires a majority of non-otters', () => {
  expect(() => deal(ids.slice(1), { ...defaults, otters: 3 }, [])).toThrow('7 players');
});
it('chooses multiple otters without duplicates within a round', () => {
  const result = deal(ids, { ...defaults, otters: 3 }, [], () => 0);
  expect(result.spies).toEqual(['a', 'b', 'c']);
  expect(result.starter).toBe('a');
});
it('allows the same otter in consecutive rounds', () => {
  const first = deal(ids, defaults, [], () => 0);
  const second = deal(ids, defaults, first.recent, () => 0);
  expect(second.spies).toEqual(first.spies);
});
it('parses comma- and newline-separated custom words without duplicates', () => {
  expect(parsePack(' A,a, B\n C , , ')).toEqual(['a', 'B', 'C']);
});
it('adds even a single custom word without replacing the starter pack', () => {
  const settings = settingsSchema.parse({ ...defaults, custom: ['Moon'] });
  const result = wordsFor(settings);
  expect(result.words).toContain('Moon');
  expect(result.words).toEqual(expect.arrayContaining([...getWordList('places').words]));
  expect(result.words).toHaveLength(getWordList('places').words.length + 1);
});
it('deduplicates custom words against each other and the starter pack, ignoring case', () => {
  const result = wordsFor({ ...defaults, custom: ['airport', 'Moon', 'moon', ' Airport '] });
  expect(result.words.filter((w) => w.toLowerCase() === 'airport')).toEqual(['Airport']);
  expect(result.words.filter((w) => w.toLowerCase() === 'moon')).toHaveLength(1);
});
it('alphabetizes every combined word pack without modifying starter lists', () => {
  for (const pack of WORD_LISTS) {
    const original = [...pack.words];
    const { words } = wordsFor({ ...defaults, wordListId: pack.id, custom: ['Zzz', 'aardvark'] });
    expect(words[0]).toBe('aardvark');
    expect(words.at(-1)).toBe('Zzz');
    expect(words).toEqual(
      [...words].sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' })),
    );
    expect(pack.words).toEqual(original);
  }
});
it('deals from the combined list and avoids recent words', () => {
  const settings = { ...defaults, custom: ['aardvark'] };
  const first = deal(ids, settings, [], () => 0);
  expect(first.word).toBe('aardvark');
  expect(deal(ids, settings, first.recent, () => 0).word).toBe('Airport');
});
it('allows no additions and enforces custom word limits', () => {
  expect(settingsSchema.safeParse(defaults).success).toBe(true);
  expect(settingsSchema.safeParse({ ...defaults, custom: ['x'.repeat(41)] }).success).toBe(false);
  expect(
    settingsSchema.safeParse({
      ...defaults,
      custom: Array.from({ length: 81 }, (_, i) => String(i)),
    }).success,
  ).toBe(false);
});
