import { describe, expect, it } from 'vitest';

import {
  chooseNextHost,
  createRoundAssignment,
  roomTransitionSequence,
  RoomStatus,
  type Player,
} from './game';
import { chooseRandomWord, getWordList, WORD_LISTS } from './locations';
import { generateRoomCode, isRoomCode } from './room-code';

describe('generateRoomCode', () => {
  it('validates four-character lobby codes for invites and saved sessions', () => {
    expect(isRoomCode('AB23')).toBe(true);
    for (const invalid of ['ABC', 'ABC123', 'ab23', 'AB!?', '']) {
      expect(isRoomCode(invalid)).toBe(false);
    }
  });
  it('creates a four-character, unambiguous code', () => {
    expect(generateRoomCode(() => 0)).toBe('AAAA');
    expect(generateRoomCode(() => 0.999)).toBe('9999');
  });
});

describe('createRoundAssignment', () => {
  it('requires at least three players', () => {
    expect(() => createRoundAssignment(['one', 'two'], 'places')).toThrow('At least 3 players');
  });

  it('assigns one player as the undercover otter and one word from the chosen list', () => {
    const assignment = createRoundAssignment(['one', 'two', 'three'], 'animals', () => 0);
    expect(assignment).toEqual({ spyPlayerId: 'one', secretWord: 'Bear', startingPlayerId: 'one' });
  });

  it('randomly assigns a player to start the questioning', () => {
    const rolls = [0, 0, 0.999];
    const assignment = createRoundAssignment(
      ['one', 'two', 'three'],
      'animals',
      () => rolls.shift() ?? 0,
    );
    expect(assignment.startingPlayerId).toBe('three');
  });
});

describe('chooseNextHost', () => {
  const players: Player[] = [
    { id: 'host', name: 'Host', joinedAt: 1, acknowledgedRoundId: 0 },
    { id: 'second', name: 'Second', joinedAt: 2, acknowledgedRoundId: 0 },
    { id: 'third', name: 'Third', joinedAt: 3, acknowledgedRoundId: 0 },
  ];

  it('promotes the next player in join order', () => {
    expect(chooseNextHost(players, 'host')?.id).toBe('second');
  });

  it('returns null when nobody remains', () => {
    expect(chooseNextHost(players.slice(0, 1), 'host')).toBeNull();
  });
});

describe('roomTransitionSequence', () => {
  it('orders each start and end transition monotonically', () => {
    expect([
      roomTransitionSequence(0, RoomStatus.Lobby),
      roomTransitionSequence(1, RoomStatus.Playing),
      roomTransitionSequence(1, RoomStatus.Lobby),
      roomTransitionSequence(2, RoomStatus.Playing),
    ]).toEqual([0, 1, 2, 3]);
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
