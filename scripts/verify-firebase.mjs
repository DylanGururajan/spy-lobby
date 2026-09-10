import { deleteApp, initializeApp } from 'firebase/app';
import { getAuth, signInAnonymously } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
} from 'firebase/firestore';

const firebaseConfig = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID,
};

if (Object.values(firebaseConfig).some((value) => !value)) {
  throw new Error('Firebase configuration is incomplete. Load .env.local before running this script.');
}

const runId = Date.now().toString(36).slice(-5).toUpperCase();
const roomCode = `T${runId}`;
const hostApp = initializeApp(firebaseConfig, `verify-host-${runId}`);
const guestApp = initializeApp(firebaseConfig, `verify-guest-${runId}`);
const hostAuth = getAuth(hostApp);
const guestAuth = getAuth(guestApp);
const hostDb = getFirestore(hostApp);
const guestDb = getFirestore(guestApp);

let hostUserId;
let guestUserId;
let hostPlayerId;
let sharedIdentityPlayerId;
let guestPlayerId;
let stage = 'authenticate clients';

try {
  hostUserId = (await signInAnonymously(hostAuth)).user.uid;
  guestUserId = (await signInAnonymously(guestAuth)).user.uid;

  const hostRoomRef = doc(hostDb, 'rooms', roomCode);
  const guestRoomRef = doc(guestDb, 'rooms', roomCode);
  hostPlayerId = doc(collection(hostRoomRef, 'players')).id;
  sharedIdentityPlayerId = doc(collection(hostRoomRef, 'players')).id;
  guestPlayerId = doc(collection(guestRoomRef, 'players')).id;

  stage = 'create room';
  await setDoc(hostRoomRef, {
    code: roomCode,
    hostId: hostPlayerId,
    hostUserId,
    status: 'lobby',
    createdAt: serverTimestamp(),
    expiresAt: Timestamp.fromMillis(Date.now() + 60_000),
    wordListId: 'places',
    location: null,
    spyPlayerId: null,
    startingPlayerId: null,
  });
  stage = 'create host player';
  await setDoc(doc(hostRoomRef, 'players', hostPlayerId), { name: 'Verification Host', ownerId: hostUserId, joinedAt: serverTimestamp() });

  // A separate game participant must not replace the first one even if the
  // browser happens to reuse the same anonymous-auth identity.
  stage = 'create second player with shared identity';
  await setDoc(doc(hostRoomRef, 'players', sharedIdentityPlayerId), { name: 'Same Identity Player', ownerId: hostUserId, joinedAt: serverTimestamp() });

  stage = 'guest reads room';
  const roomSeenByGuest = await getDoc(guestRoomRef);
  if (!roomSeenByGuest.exists()) throw new Error('Guest could not read the host room.');

  stage = 'create independent guest player';
  await setDoc(doc(guestRoomRef, 'players', guestPlayerId), { name: 'Verification Guest', ownerId: guestUserId, joinedAt: serverTimestamp() });
  stage = 'read player count';
  const playerCount = (await getDocs(collection(hostRoomRef, 'players'))).size;
  if (playerCount !== 3) throw new Error(`Expected 3 players, found ${playerCount}.`);

  let unauthorizedUpdateRejected = false;
  try {
    await updateDoc(guestRoomRef, { wordListId: 'animals' });
  } catch (error) {
    unauthorizedUpdateRejected = error?.code === 'permission-denied';
  }
  if (!unauthorizedUpdateRejected) throw new Error('A non-host was able to change room settings.');

  stage = 'host starts game';
  await updateDoc(hostRoomRef, { status: 'playing', location: 'Airport', spyPlayerId: guestPlayerId, startingPlayerId: hostPlayerId });
  stage = 'guest observes game';
  const startedRoom = await getDoc(guestRoomRef);
  if (startedRoom.data()?.status !== 'playing') throw new Error('Guest did not observe the host game update.');

  stage = 'host ends game';
  await updateDoc(hostRoomRef, { status: 'lobby', location: null, spyPlayerId: null, startingPlayerId: null });
  stage = 'guest observes lobby reset';
  const resetRoom = await getDoc(guestRoomRef);
  if (resetRoom.data()?.status !== 'lobby' || resetRoom.data()?.location !== null || resetRoom.data()?.spyPlayerId !== null || resetRoom.data()?.startingPlayerId !== null) {
    throw new Error('Guest did not observe the lobby reset.');
  }
  const retainedPlayerCount = (await getDocs(collection(guestRoomRef, 'players'))).size;
  if (retainedPlayerCount !== playerCount) throw new Error('Ending the game did not preserve all players.');

  stage = 'transfer host to another player with the same anonymous identity';
  await updateDoc(hostRoomRef, { hostId: sharedIdentityPlayerId, hostUserId });
  await deleteDoc(doc(hostRoomRef, 'players', hostPlayerId));
  hostPlayerId = undefined;

  stage = 'transfer host to independent guest';
  await updateDoc(hostRoomRef, { hostId: guestPlayerId, hostUserId: guestUserId });
  await deleteDoc(doc(hostRoomRef, 'players', sharedIdentityPlayerId));
  sharedIdentityPlayerId = undefined;

  stage = 'new host updates room';
  await updateDoc(guestRoomRef, { wordListId: 'animals' });
  let formerHostUpdateRejected = false;
  try {
    await updateDoc(hostRoomRef, { wordListId: 'places' });
  } catch (error) {
    formerHostUpdateRejected = error?.code === 'permission-denied';
  }
  if (!formerHostUpdateRejected) throw new Error('The former host retained room controls after transfer.');

  console.log(JSON.stringify({
    ok: true,
    roomCode,
    anonymousClients: 2,
    playersSharingOneAnonymousIdentity: 2,
    playerCount,
    guestRead: true,
    guestWriteRejected: true,
    hostUpdateObserved: true,
    endGameObserved: true,
    retainedPlayerCount,
    hostTransferObserved: true,
    formerHostUpdateRejected: true,
  }, null, 2));
} catch (error) {
  console.error(`Firebase verification failed during: ${stage}`);
  throw error;
} finally {
  if (guestPlayerId) await deleteDoc(doc(guestDb, 'rooms', roomCode, 'players', guestPlayerId)).catch(() => undefined);
  if (sharedIdentityPlayerId) await deleteDoc(doc(hostDb, 'rooms', roomCode, 'players', sharedIdentityPlayerId)).catch(() => undefined);
  if (hostPlayerId) await deleteDoc(doc(hostDb, 'rooms', roomCode, 'players', hostPlayerId)).catch(() => undefined);
  if (guestUserId) await deleteDoc(doc(guestDb, 'rooms', roomCode)).catch(() => undefined);
  if (hostUserId) await deleteDoc(doc(hostDb, 'rooms', roomCode)).catch(() => undefined);
  await Promise.all([deleteApp(hostApp), deleteApp(guestApp)]);
}
