import { collection, doc, getDoc, getDocs, onSnapshot, orderBy, query, runTransaction, serverTimestamp, setDoc, Timestamp, updateDoc } from 'firebase/firestore';
import { signInAnonymously } from 'firebase/auth';
import { chooseNextHost, createRoundAssignment, LobbySnapshot, Player, Room, RoomStatus } from '../domain/game';
import { DEFAULT_WORD_LIST_ID, getWordList } from '../domain/locations';
import { generateRoomCode } from '../domain/room-code';
import { getFirebase } from '../firebase/config';

const ROOM_LIFETIME_MS = 6 * 60 * 60 * 1000;
async function currentUserId() { const { auth } = getFirebase(); return auth.currentUser?.uid ?? (await signInAnonymously(auth)).user.uid; }

export async function createRoom(name: string, wordListId: string = DEFAULT_WORD_LIST_ID) {
  const { db } = getFirebase(); const userId = await currentUserId();
  const selectedWordListId = getWordList(wordListId).id;
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const roomCode = generateRoomCode(); const roomRef = doc(db, 'rooms', roomCode); const playerRef = doc(collection(roomRef, 'players')); const playerId = playerRef.id;
    const created = await runTransaction(db, async (transaction) => {
      if ((await transaction.get(roomRef)).exists()) return false;
      transaction.set(roomRef, { code: roomCode, hostId: playerId, hostUserId: userId, status: RoomStatus.Lobby, createdAt: serverTimestamp(), expiresAt: Timestamp.fromMillis(Date.now() + ROOM_LIFETIME_MS), wordListId: selectedWordListId, location: null, spyPlayerId: null, startingPlayerId: null });
      transaction.set(playerRef, { name, ownerId: userId, joinedAt: serverTimestamp() }); return true;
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
  await setDoc(playerRef, { name, ownerId: userId, joinedAt: serverTimestamp() });
  return { roomCode, playerId };
}

export function subscribeToLobby(roomCode: string, onChange: (lobby: LobbySnapshot | null) => void, onError: (error: Error) => void) {
  const { db } = getFirebase(); const roomRef = doc(db, 'rooms', roomCode); const playersQuery = query(collection(roomRef, 'players'), orderBy('joinedAt'));
  let room: Room | null = null; let players: Player[] = []; let roomLoaded = false;
  const emit = () => {
    if (!roomLoaded) return;
    if (!room) onChange(null); else onChange({ room, players });
  };
  const unsubscribeRoom = onSnapshot(roomRef, (snapshot) => {
    roomLoaded = true;
    if (!snapshot.exists()) room = null;
    else { const data = snapshot.data(); room = { code: roomCode, hostId: data.hostId, status: data.status, createdAt: timestampToMillis(data.createdAt), expiresAt: timestampToMillis(data.expiresAt), wordListId: getWordList(data.wordListId).id, location: data.location ?? null, spyPlayerId: data.spyPlayerId ?? null, startingPlayerId: data.startingPlayerId ?? null }; }
    emit();
  }, onError);
  const unsubscribePlayers = onSnapshot(playersQuery, (snapshot) => { players = snapshot.docs.map((playerDoc) => ({ id: playerDoc.id, name: playerDoc.data().name, joinedAt: timestampToMillis(playerDoc.data().joinedAt) })); emit(); }, onError);
  return () => { unsubscribeRoom(); unsubscribePlayers(); };
}

export async function leaveRoom(roomCode: string, playerId: string) {
  const { db } = getFirebase(); const userId = await currentUserId(); const roomRef = doc(db, 'rooms', roomCode); const playerRef = doc(roomRef, 'players', playerId);
  const orderedPlayers = await getDocs(query(collection(roomRef, 'players'), orderBy('joinedAt')));
  const players = orderedPlayers.docs.map((playerDoc) => ({ id: playerDoc.id, name: playerDoc.data().name, joinedAt: timestampToMillis(playerDoc.data().joinedAt) }));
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

export async function startRound(roomCode: string, playerId: string, players: Player[]) {
  if (players.length < 3) throw new Error('At least 3 players are required.');
  const { db } = getFirebase(); await currentUserId(); const roomRef = doc(db, 'rooms', roomCode); const roomSnapshot = await getDoc(roomRef);
  if (!roomSnapshot.exists()) throw new Error('Room not found.');
  if (roomSnapshot.data().hostId !== playerId) throw new Error('Only the host can start the game.');
  const latestPlayers = await getDocs(collection(roomRef, 'players'));
  if (latestPlayers.size < 3) throw new Error('At least 3 players are required.');
  const wordListId = getWordList(roomSnapshot.data().wordListId).id;
  const assignment = createRoundAssignment(latestPlayers.docs.map((player) => player.id), wordListId);
  await updateDoc(roomRef, { location: assignment.secretWord, spyPlayerId: assignment.spyPlayerId, startingPlayerId: assignment.startingPlayerId, status: RoomStatus.Playing });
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
