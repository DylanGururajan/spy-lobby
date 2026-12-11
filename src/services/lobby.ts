import { collection, doc, getDoc, getDocFromServer, getDocs, onSnapshot, orderBy, query, runTransaction, serverTimestamp, setDoc, Timestamp, updateDoc, type DocumentSnapshot } from 'firebase/firestore';
import { signInAnonymously } from 'firebase/auth';
import { chooseNextHost, createRoundAssignment, LobbySnapshot, Player, Room, roomTransitionSequence, RoomStatus } from '../domain/game';
import { DEFAULT_WORD_LIST_ID, getWordList } from '../domain/locations';
import { generateRoomCode } from '../domain/room-code';
import { getFirebase } from '../firebase/config';

const ROOM_LIFETIME_MS = 6 * 60 * 60 * 1000;
async function currentUserId() { const { auth } = getFirebase(); return auth.currentUser?.uid ?? (await signInAnonymously(auth)).user.uid; }

export type LobbyConnectionState = 'connecting' | 'live' | 'reconnecting' | 'offline';
export type LobbySubscription = { unsubscribe: () => void; refresh: () => Promise<void> };

export async function createRoom(name: string, wordListId: string = DEFAULT_WORD_LIST_ID) {
  const { db } = getFirebase(); const userId = await currentUserId();
  const selectedWordListId = getWordList(wordListId).id;
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const roomCode = generateRoomCode(); const roomRef = doc(db, 'rooms', roomCode); const playerRef = doc(collection(roomRef, 'players')); const playerId = playerRef.id;
    const created = await runTransaction(db, async (transaction) => {
      if ((await transaction.get(roomRef)).exists()) return false;
      transaction.set(roomRef, { code: roomCode, hostId: playerId, hostUserId: userId, status: RoomStatus.Lobby, roundId: 0, createdAt: serverTimestamp(), expiresAt: Timestamp.fromMillis(Date.now() + ROOM_LIFETIME_MS), wordListId: selectedWordListId, location: null, spyPlayerId: null, startingPlayerId: null });
      transaction.set(playerRef, { name, ownerId: userId, joinedAt: serverTimestamp(), acknowledgedRoundId: 0 }); return true;
    });
    if (created) return { roomCode, playerId };
  }
  throw new Error('Could not create a unique room. Please try again.');
}

export async function joinRoom(roomCode: string, name: string) {
  const { db } = getFirebase(); const userId = await currentUserId(); const roomRef = doc(db, 'rooms', roomCode); const snapshot = await getDoc(roomRef);
  if (!snapshot.exists()) throw new Error('Room not found. Check the code and try again.');
  if (snapshot.data().status !== RoomStatus.Lobby) throw new Error('This game has already started.');
  const playerRef = doc(collection(roomRef, 'players')); const playerId = playerRef.id;
  await setDoc(playerRef, { name, ownerId: userId, joinedAt: serverTimestamp(), acknowledgedRoundId: 0 });
  return { roomCode, playerId };
}

export function subscribeToLobby(
  roomCode: string,
  onChange: (lobby: LobbySnapshot | null) => void,
  onError: (error: Error) => void,
  onConnectionChange: (state: LobbyConnectionState) => void = () => undefined,
): LobbySubscription {
  const { db } = getFirebase(); const roomRef = doc(db, 'rooms', roomCode); const playersQuery = query(collection(roomRef, 'players'), orderBy('joinedAt'));
  let room: Room | null = null; let players: Player[] = []; let roomLoaded = false; let playersLoaded = false; let stopped = false; let refreshInFlight = false; let connectionState: LobbyConnectionState | null = null; let latestTransitionSequence = -1;
  const reportConnection = (state: LobbyConnectionState) => {
    if (state === connectionState) return;
    connectionState = state;
    onConnectionChange(state);
  };
  const emit = () => {
    if (!roomLoaded || !playersLoaded) return;
    if (!room) onChange(null); else onChange({ room, players });
  };
  const applyRoomSnapshot = (snapshot: DocumentSnapshot) => {
    if (stopped) return;
    roomLoaded = true;
    if (!snapshot.exists()) room = null;
    else {
      const data = snapshot.data();
      const nextRoom: Room = { code: roomCode, hostId: data.hostId, status: data.status, roundId: data.roundId ?? 0, createdAt: timestampToMillis(data.createdAt), expiresAt: timestampToMillis(data.expiresAt), wordListId: getWordList(data.wordListId).id, location: data.location ?? null, spyPlayerId: data.spyPlayerId ?? null, startingPlayerId: data.startingPlayerId ?? null };
      const transitionSequence = roomTransitionSequence(nextRoom.roundId, nextRoom.status);
      if (transitionSequence < latestTransitionSequence) return;
      latestTransitionSequence = transitionSequence;
      room = nextRoom;
    }
    emit();
  };
  const handleListenError = (error: Error) => {
    if (stopped) return;
    reportConnection(isBrowserOffline() ? 'offline' : 'reconnecting');
    onError(error);
  };
  reportConnection('connecting');
  const unsubscribeRoom = onSnapshot(roomRef, { includeMetadataChanges: true }, (snapshot) => {
    applyRoomSnapshot(snapshot);
    reportConnection(snapshot.metadata.fromCache ? (isBrowserOffline() ? 'offline' : 'reconnecting') : 'live');
  }, handleListenError);
  const unsubscribePlayers = onSnapshot(playersQuery, (snapshot) => {
    playersLoaded = true;
    players = snapshot.docs.map((playerDoc) => ({ id: playerDoc.id, name: playerDoc.data().name, joinedAt: timestampToMillis(playerDoc.data().joinedAt), acknowledgedRoundId: playerDoc.data().acknowledgedRoundId ?? 0 }));
    emit();
  }, handleListenError);
  const refresh = async () => {
    if (stopped || refreshInFlight) return;
    if (isBrowserOffline()) { reportConnection('offline'); return; }
    refreshInFlight = true;
    try {
      applyRoomSnapshot(await getDocFromServer(roomRef));
      reportConnection('live');
    } catch {
      if (!stopped) reportConnection(isBrowserOffline() ? 'offline' : 'reconnecting');
    } finally {
      refreshInFlight = false;
    }
  };
  return {
    refresh,
    unsubscribe: () => { stopped = true; unsubscribeRoom(); unsubscribePlayers(); },
  };
}

export async function leaveRoom(roomCode: string, playerId: string) {
  const { db } = getFirebase(); const userId = await currentUserId(); const roomRef = doc(db, 'rooms', roomCode); const playerRef = doc(roomRef, 'players', playerId);
  const orderedPlayers = await getDocs(query(collection(roomRef, 'players'), orderBy('joinedAt')));
  const players = orderedPlayers.docs.map((playerDoc) => ({ id: playerDoc.id, name: playerDoc.data().name, joinedAt: timestampToMillis(playerDoc.data().joinedAt), acknowledgedRoundId: playerDoc.data().acknowledgedRoundId ?? 0 }));
  const successor = chooseNextHost(players, playerId);

  await runTransaction(db, async (transaction) => {
    const roomSnapshot = await transaction.get(roomRef);
    const playerSnapshot = await transaction.get(playerRef);
    if (!playerSnapshot.exists()) return;
    if (playerSnapshot.data().ownerId !== userId) throw new Error('You can only remove your own player.');
    if (!roomSnapshot.exists()) { transaction.delete(playerRef); return; }

    if (roomSnapshot.data().hostId !== playerId) { transaction.delete(playerRef); return; }
    if (!successor) { transaction.delete(playerRef); transaction.delete(roomRef); return; }

    const successorRef = doc(roomRef, 'players', successor.id);
    const successorSnapshot = await transaction.get(successorRef);
    if (!successorSnapshot.exists()) throw new Error('Could not reassign the host. Please try again.');
    transaction.update(roomRef, {
      hostId: successor.id,
      hostUserId: successorSnapshot.data().ownerId,
      ...(roomSnapshot.data().status === RoomStatus.Playing
        ? { status: RoomStatus.Lobby, location: null, spyPlayerId: null, startingPlayerId: null }
        : {}),
    });
    transaction.delete(playerRef);
  });
}

export async function kickPlayer(roomCode: string, hostPlayerId: string, targetPlayerId: string) {
  if (hostPlayerId === targetPlayerId) throw new Error('The host cannot kick themselves.');
  const { db } = getFirebase(); const userId = await currentUserId(); const roomRef = doc(db, 'rooms', roomCode); const targetRef = doc(roomRef, 'players', targetPlayerId);
  await runTransaction(db, async (transaction) => {
    const roomSnapshot = await transaction.get(roomRef);
    const targetSnapshot = await transaction.get(targetRef);
    if (!roomSnapshot.exists()) throw new Error('Room not found.');
    if (roomSnapshot.data().hostId !== hostPlayerId || roomSnapshot.data().hostUserId !== userId) throw new Error('Only the host can remove players.');
    if (roomSnapshot.data().status !== RoomStatus.Lobby) throw new Error('Players can only be removed from the lobby.');
    if (!targetSnapshot.exists()) return;
    transaction.delete(targetRef);
  });
}

export async function startRound(roomCode: string, playerId: string, players: Player[]) {
  if (players.length < 3) throw new Error('At least 3 players are required.');
  const { db } = getFirebase(); await currentUserId(); const roomRef = doc(db, 'rooms', roomCode);
  const latestPlayers = await getDocs(collection(roomRef, 'players'));
  if (latestPlayers.size < 3) throw new Error('At least 3 players are required.');
  await runTransaction(db, async (transaction) => {
    const roomSnapshot = await transaction.get(roomRef);
    if (!roomSnapshot.exists()) throw new Error('Room not found.');
    if (roomSnapshot.data().hostId !== playerId) throw new Error('Only the host can start the game.');
    if (roomSnapshot.data().status !== RoomStatus.Lobby) throw new Error('The game has already started.');
    const wordListId = getWordList(roomSnapshot.data().wordListId).id;
    const assignment = createRoundAssignment(latestPlayers.docs.map((player) => player.id), wordListId);
    transaction.update(roomRef, { location: assignment.secretWord, spyPlayerId: assignment.spyPlayerId, startingPlayerId: assignment.startingPlayerId, status: RoomStatus.Playing, roundId: (roomSnapshot.data().roundId ?? 0) + 1 });
  });
}

export async function acknowledgeRound(roomCode: string, playerId: string, roundId: number) {
  if (!Number.isInteger(roundId) || roundId < 1) return;
  const { db } = getFirebase(); await currentUserId();
  await updateDoc(doc(db, 'rooms', roomCode, 'players', playerId), { acknowledgedRoundId: roundId });
}

export async function endRound(roomCode: string, playerId: string) {
  const { db } = getFirebase(); await currentUserId(); const roomRef = doc(db, 'rooms', roomCode); const roomSnapshot = await getDoc(roomRef);
  if (!roomSnapshot.exists()) throw new Error('Room not found.');
  if (roomSnapshot.data().hostId !== playerId) throw new Error('Only the host can end the game.');
  if (roomSnapshot.data().status !== RoomStatus.Playing) throw new Error('The game has already ended.');
  await updateDoc(roomRef, { location: null, spyPlayerId: null, startingPlayerId: null, status: RoomStatus.Lobby });
}

export async function updateRoomSettings(roomCode: string, playerId: string, wordListId: string) {
  const { db } = getFirebase(); await currentUserId(); const roomRef = doc(db, 'rooms', roomCode); const roomSnapshot = await getDoc(roomRef);
  if (!roomSnapshot.exists()) throw new Error('Room not found.');
  if (roomSnapshot.data().hostId !== playerId) throw new Error('Only the host can change settings.');
  if (roomSnapshot.data().status !== RoomStatus.Lobby) throw new Error('Settings cannot be changed after the game starts.');
  await updateDoc(roomRef, { wordListId: getWordList(wordListId).id });
}

function timestampToMillis(value: unknown) { return value instanceof Timestamp ? value.toMillis() : Date.now(); }
function isBrowserOffline() { return typeof navigator !== 'undefined' && navigator.onLine === false; }
