import { describe, expect, it } from 'vitest';

import { createRoundAssignment } from './game';
import { chooseRandomWord, getWordList, WORD_LISTS } from './locations';
import { generateRoomCode } from './room-code';

describe('generateRoomCode', () => {
  it('creates a six-character, unambiguous code', () => {
    expect(generateRoomCode(() => 0)).toBe('AAAAAA');
    expect(generateRoomCode(() => 0.999)).toBe('999999');
  });
});

describe('createRoundAssignment', () => {
  it('requires at least three players', () => {
    expect(() => createRoundAssignment(['one', 'two'], 'places')).toThrow('At least 3 players');
  });

  it('assigns one player as the undercover otter and one word from the chosen list', () => {
    const assignment = createRoundAssignment(['one', 'two', 'three'], 'animals', () => 0);
    expect(assignment).toEqual({ spyPlayerId: 'one', secretWord: 'Bear' });
  });
});

describe('word lists', () => {
  it('selects from the configured location pack', () => {
    expect(chooseRandomWord('places', () => 0)).toBe(getWordList('places').words[0]);
    expect(chooseRandomWord('places', () => 0.999)).toBe(getWordList('places').words.at(-1));
  });

  it('ships with three unique starter lists', () => {
    expect(WORD_LISTS).toHaveLength(3);
    expect(new Set(WORD_LISTS.map((wordList) => wordList.id)).size).toBe(3);
  });

  it('falls back to the default list for unknown ids', () => {
    expect(getWordList('not-real').id).toBe('places');
  });
});
