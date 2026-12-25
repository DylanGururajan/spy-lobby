import {
  doc,
  runTransaction,
  serverTimestamp,
  Timestamp,
  updateDoc,
  FieldPath,
  getDocFromServer,
  snapshotEqual,
  type DocumentSnapshot,
} from 'firebase/firestore';
import { signInAnonymously } from 'firebase/auth';
import { getFirebase } from '../firebase/config';
import { generateRoomCode } from '../domain/room-code';
import { deal, settingsSchema, type Settings } from '../domain/round';
import { decode, lifetime, successor, stale, playerSchema, type Room, type Session } from './room';

export const roomRef = (code: string) => doc(getFirebase().db, 'lobbies', code);
export async function identity() {
  const { auth } = getFirebase();
  await auth.authStateReady();
  return auth.currentUser?.uid ?? (await signInAnonymously(auth)).user.uid;
}
function player(name: string, joined: number) {
  const clean = playerSchema.shape.name.parse(name);
  return { name: clean, joined, seen: serverTimestamp(), vote: null, ack: 0 };
}
export async function createRoom(name: string, options: Settings) {
  const id = await identity(),
    settings = settingsSchema.parse(options);
  for (let i = 0; i < 5; i++) {
    const code = generateRoomCode(),
      ref = roomRef(code);
    const ok = await runTransaction(ref.firestore, async (tx) => {
      if ((await tx.get(ref)).exists()) return false;
      tx.set(ref, {
        host: id,
        settings,
        expiresAt: Timestamp.fromMillis(Date.now() + lifetime),
        players: { [id]: player(name, 0) },
        phase: 'lobby',
        round: 0,
        started: serverTimestamp(),
        spies: [],
        names: {},
        word: '',
        starter: '',
        recent: [],
      });
      return true;
    });
    if (ok) return { code, id };
  }
  throw new Error('Please try making another lobby.');
}

type Action =
  | { type: 'join'; name: string }
  | { type: 'leave' | 'claim' }
  | { type: 'kick'; target: string }
  | { type: 'settings'; settings: Settings }
  | { type: 'start' | 'end' | 'reset'; round: number }
  | { type: 'vote'; target: string; round: number }
  | { type: 'ack'; round: number };

export async function joinRoom(code: string, name: string) {
  const session = { id: await identity(), code };
  await act(session, { type: 'join', name });
  return session;
}
export function heartbeat({ code, id }: Session) {
  return updateDoc(roomRef(code), new FieldPath('players', id, 'seen'), serverTimestamp());
}
function requireLobby(r: Room) {
  if (r.phase !== 'lobby') throw new Error('Wait for the next lobby.');
}
// The transaction reads the entire roster on every retry, including concurrent joins and departures.
export async function act({ code, id }: Session, a: Action) {
  const ref = roomRef(code);
  // Each player writes only their own acknowledgment. Rules check the round
  // at commit time, so synchronized acknowledgments don't invalidate one another.
  if (a.type === 'ack') return updateDoc(ref, new FieldPath('players', id, 'ack'), a.round);
  // A concurrent commit can invalidate a rules check before Firestore reports
  // a transaction conflict. Retry only when the underlying document changed.
  let previous: DocumentSnapshot | undefined;
  for (let attempt = 0; ; attempt++) {
    try {
      return await runTransaction(ref.firestore, async (tx) => {
        const snapshot = await tx.get(ref);
        previous = snapshot;
        if (!snapshot.exists()) throw new Error('Room not found. Check your code.');
        const r = decode(snapshot.data()),
          me = r.players[id];
        if (r.expiresAt.toMillis() <= Date.now()) throw new Error('This room has expired.');
        if (a.type === 'join') {
          if (me) return;
          requireLobby(r);
          if (Object.keys(r.players).length >= 30) throw new Error('This room is full.');
          const order = Math.max(...Object.values(r.players).map((p) => p.joined)) + 1;
          tx.update(ref, { players: { ...r.players, [id]: player(a.name, order) } });
          return;
        }
        if (!me) throw new Error('You are no longer in this room.');
        if ('round' in a && a.round !== r.round) throw new Error('The round has changed.');
        if (a.type === 'leave') {
          const next = successor(r);
          delete r.players[id];
          if (id !== r.host) tx.update(ref, { players: r.players });
          else if (!next) tx.delete(ref);
          else tx.update(ref, { players: r.players, host: next, phase: 'lobby' });
          return;
        }
        if (a.type === 'claim') {
          if (id !== r.host && stale(r, r.host))
            tx.update(ref, { host: id, ['players.' + id + '.seen']: serverTimestamp() });
          return;
        }
        if (a.type === 'vote') {
          if (
            r.phase !== 'playing' ||
            !r.settings.voting ||
            !r.players[a.target] ||
            a.target === id
          )
            throw new Error('Invalid vote.');
          tx.update(ref, new FieldPath('players', id, 'vote'), a.target);
          return;
        }
        if (id !== r.host) throw new Error('Only the host can do that.');
        if (a.type === 'end' || a.type === 'reset') {
          if (r.phase !== (a.type === 'end' ? 'playing' : 'results'))
            throw new Error('The round has changed.');
          tx.update(ref, { phase: a.type === 'end' ? 'results' : 'lobby' });
          return;
        }
        requireLobby(r);
        if (a.type === 'settings') tx.update(ref, { settings: settingsSchema.parse(a.settings) });
        if (a.type === 'kick') {
          if (a.target === id) throw new Error('You cannot remove yourself.');
          delete r.players[a.target];
          tx.update(ref, { players: r.players });
        }
        if (a.type === 'start') {
          const ids = Object.keys(r.players);
          const names = Object.fromEntries(ids.map((uid) => [uid, r.players[uid].name]));
          for (const p of Object.values(r.players)) p.vote = null;
          tx.update(ref, {
            ...deal(ids, r.settings, r.spies, r.recent),
            names,
            players: r.players,
            started: serverTimestamp(),
            round: r.round + 1,
            phase: 'playing',
          });
        }
      });
    } catch (error) {
      if (
        attempt >= 3 ||
        !(error instanceof Error) ||
        !('code' in error) ||
        error.code !== 'permission-denied' ||
        !previous
      )
        throw error;
      if (snapshotEqual(previous, await getDocFromServer(ref))) throw error;
    }
  }
}
