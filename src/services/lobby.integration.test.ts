import { it, expect, vi, beforeAll, afterAll, describe } from 'vitest';
import { initializeApp, deleteApp } from 'firebase/app';
import { getAuth, connectAuthEmulator, signInAnonymously } from 'firebase/auth';
import {
  getFirestore,
  connectFirestoreEmulator,
  getDocFromServer,
  updateDoc,
  doc,
  Timestamp,
  deleteDoc,
  setLogLevel,
  setDoc,
  serverTimestamp,
} from 'firebase/firestore';
import { act, createRoom, joinRoom, heartbeat } from './lobby';
import { decode, type Session } from './room';
import { defaults } from '../domain/round';

const projectId = 'demo-otter';
const host = process.env.FIRESTORE_EMULATOR_HOST;
const authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST;
function client(i: number) {
  const app = initializeApp({ projectId, apiKey: 'fake' }, 'emulated-' + i);
  const auth = getAuth(app),
    db = getFirestore(app);
  connectAuthEmulator(auth, 'http://' + authHost, { disableWarnings: true });
  const [addr, port] = host!.split(':');
  connectFirestoreEmulator(db, addr, Number(port));
  return { app, auth, db };
}
const clients: ReturnType<typeof client>[] = [];
let current = 0;
vi.mock('../firebase/config', () => ({ getFirebase: () => clients[current] }));
describe.skipIf(!host || !authHost)('local lobby transactions', () => {
  beforeAll(async () => {
    setLogLevel('silent');
    for (let i = 0; i < 5; i++) {
      const c = client(i);
      clients.push(c);
      await signInAnonymously(c.auth);
    }
  }, 30000);
  afterAll(async () => {
    await Promise.all(clients.map((c) => deleteApp(c.app)));
  });
  const ref = (s: Session) => doc(clients[0].db, 'lobbies', s.code);
  const read = async (s: Session) => decode((await getDocFromServer(ref(s))).data());
  async function make() {
    current = 0;
    const h = await createRoom('Host', defaults);
    current = 1;
    const a = await joinRoom(h.code, 'Second');
    current = 2;
    const b = await joinRoom(h.code, 'Third');
    return { h, a, b };
  }
  async function age(s: Session, field: 'expiresAt' | 'seen') {
    const url =
      'http://' +
      host +
      '/v1/projects/' +
      projectId +
      '/databases/(default)/documents/lobbies/' +
      s.code;
    const headers = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' };
    const current = await fetch(url, { headers });
    expect(current.ok).toBe(true);
    const { fields } = await current.json();
    const past = { timestampValue: '2020-01-01T00:00:00Z' };
    if (field === 'expiresAt') fields.expiresAt = past;
    else fields.players.mapValue.fields[s.id].mapValue.fields.seen = past;
    const response = await fetch(url, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ fields }),
    });
    expect(response.ok).toBe(true);
  }
  it('creates four-character lobbies and rejects six-character creation', async () => {
    current = 0;
    const h = await createRoom('Host', defaults);
    expect(h.code).toMatch(/^[A-Z0-9]{4}$/);
    const data = (await getDocFromServer(ref(h))).data()!;
    await expect(
      setDoc(doc(clients[0].db, 'lobbies', 'ABC123'), {
        ...data,
        players: { [h.id]: { ...data.players[h.id], seen: serverTimestamp() } },
      }),
    ).rejects.toMatchObject({ code: 'permission-denied' });
    await act(h, { type: 'leave' });
  });
  it('runs a round, restores a seat, resets and rejects stale actions', async () => {
    const { h, a } = await make();
    current = 0;
    await act(h, { type: 'settings', settings: { ...defaults, custom: ['Moon'], minutes: 3 } });
    await act(h, { type: 'start', round: 0 });
    current = 1;
    expect(await joinRoom(h.code, 'Second')).toEqual(a);
    await act(a, { type: 'ack', round: 1 });
    await heartbeat(a);
    expect((await read(h)).players[a.id].ack).toBe(1);
    expect((await read(h)).settings.custom).toEqual(['Moon']);
    await expect(
      updateDoc(doc(clients[1].db, 'lobbies', h.code), {
        ['players.' + a.id + '.vote']: h.id,
      }),
    ).rejects.toMatchObject({ code: 'permission-denied' });
    current = 3;
    await expect(joinRoom(h.code, 'Late')).rejects.toThrow('Wait');
    current = 0;
    await act(h, { type: 'end', round: 1 });
    expect((await read(h)).phase).toBe('results');
    await act(h, { type: 'reset', round: 1 });
    await act(h, { type: 'start', round: 1 });
    expect((await read(h)).round).toBe(2);
    await expect(act(h, { type: 'end', round: 1 })).rejects.toThrow('changed');
  });
  it('prevents unauthorized kicks and premature takeover, permits host kick', async () => {
    const { h, a, b } = await make();
    const guestRef = doc(clients[1].db, 'lobbies', h.code);
    await expect(updateDoc(guestRef, { host: a.id })).rejects.toMatchObject({
      code: 'permission-denied',
    });
    await expect(updateDoc(guestRef, { players: {} })).rejects.toMatchObject({
      code: 'permission-denied',
    });
    await expect(updateDoc(guestRef, { phase: 'playing' })).rejects.toMatchObject({
      code: 'permission-denied',
    });
    current = 0;
    await act(h, { type: 'kick', target: b.id });
    expect((await read(h)).players[b.id]).toBeUndefined();
  });
  it('lets a present player recover a stale host without losing the round', async () => {
    const { h, a } = await make();
    current = 0;
    await act(h, { type: 'start', round: 0 });
    await age(h, 'seen');
    current = 1;
    await act(a, { type: 'claim' });
    expect(await read(h)).toMatchObject({ host: a.id, phase: 'playing', round: 1 });
  });
  it('serializes departures and chooses a remaining host', async () => {
    const { h, a, b } = await make();
    current = 0;
    const one = act(h, { type: 'leave' });
    current = 1;
    const two = act(a, { type: 'leave' });
    await Promise.all([one, two]);
    expect((await read(h)).host).toBe(b.id);
    current = 2;
    await act(b, { type: 'leave' });
    expect((await getDocFromServer(ref(h))).exists()).toBe(false);
  }, 15000);
  it('serializes a simultaneous join and start', async () => {
    const { h } = await make();
    current = 0;
    const start = act(h, { type: 'start', round: 0 });
    current = 3;
    const join = joinRoom(h.code, 'Late');
    const results = await Promise.allSettled([start, join]);
    expect(results[0].status).toBe('fulfilled');
    const r = await read(h);
    expect(Object.keys(r.names).sort()).toEqual(Object.keys(r.players).sort());
    expect(Object.keys(r.players)).toHaveLength(results[1].status === 'fulfilled' ? 4 : 3);
  }, 15000);
  it('rejects expired rooms and cleans the entire record', async () => {
    const { h } = await make();
    await expect(updateDoc(ref(h), { expiresAt: Timestamp.now() })).rejects.toMatchObject({
      code: 'permission-denied',
    });
    await age(h, 'expiresAt');
    current = 3;
    await expect(joinRoom(h.code, 'Late')).rejects.toThrow('expired');
    await deleteDoc(ref(h));
    expect((await getDocFromServer(ref(h))).exists()).toBe(false);
  });
});
