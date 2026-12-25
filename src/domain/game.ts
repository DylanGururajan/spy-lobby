import { chooseRandomWord } from './locations';

export enum RoomStatus {
  Lobby = 'lobby',
  Playing = 'playing',
}
export type Player = { id: string; name: string; joinedAt: number; acknowledgedRoundId: number };
export type Room = {
  code: string;
  hostId: string;
  status: RoomStatus;
  roundId: number;
  createdAt: number;
  expiresAt: number;
  wordListId: string;
  location: string | null;
  spyPlayerId: string | null;
  startingPlayerId: string | null;
};
export type LobbySnapshot = { room: Room; players: Player[] };

export function chooseNextHost(players: Player[], leavingPlayerId: string) {
  return players.find((player) => player.id !== leavingPlayerId) ?? null;
}

export function roomTransitionSequence(roundId: number, status: RoomStatus) {
  return roundId * 2 + (status === RoomStatus.Lobby ? 0 : -1);
}

export function createRoundAssignment(
  playerIds: string[],
  wordListId: string,
  random = Math.random,
) {
  if (playerIds.length < 3) throw new Error('At least 3 players are required.');
  return {
    spyPlayerId: playerIds[Math.floor(random() * playerIds.length)],
    secretWord: chooseRandomWord(wordListId, random),
    startingPlayerId: playerIds[Math.floor(random() * playerIds.length)],
  };
}
