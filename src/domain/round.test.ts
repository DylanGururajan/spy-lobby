import { it, expect } from 'vitest';
import { defaults, deal, parsePack, settingsSchema, tally } from './round';
const ids = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
it('requires a majority of non-otters', () => {
  expect(() => deal(ids.slice(1), { ...defaults, otters: 3 }, [], [])).toThrow('7 players');
});
it('rotates multiple otters without duplicates', () => {
  const result = deal(ids, { ...defaults, otters: 3 }, ['a', 'b', 'c'], [], () => 0);
  expect(result.spies).toEqual(['d', 'e', 'f']);
  expect(result.starter).toBe('a');
});
it('allows repeats when rotation is off', () => {
  expect(deal(ids, { ...defaults, rotate: false }, ['a'], [], () => 0).spies).toEqual(['a']);
});
it('cycles even the smallest custom pack', () => {
  const settings = settingsSchema.parse({
    ...defaults,
    wordListId: 'custom',
    custom: parsePack(' A,a, B\n C '),
  });
  expect(deal(ids, settings, [], ['a', 'B'], () => 0).word).toBe('C');
  expect(settingsSchema.safeParse({ ...settings, custom: ['a', 'A', 'b'] }).success).toBe(false);
});
it('counts changed votes once and ignores abstentions', () => {
  expect(tally(['a', null, 'b', 'b'])).toEqual([
    ['b', 2],
    ['a', 1],
  ]);
});
