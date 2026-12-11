const projectId = process.env.GCLOUD_PROJECT ?? 'blend-in-delon';
const authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST ?? process.env.AUTH_EMULATOR_HOST;
const firestoreHost = process.env.FIRESTORE_EMULATOR_HOST;

if (!authHost || !firestoreHost) throw new Error('Run this script through Firebase emulators:exec.');

const runId = Date.now().toString(36).slice(-5).toUpperCase();
const roomCode = `K${runId}`;
const authBase = `http://${authHost}/identitytoolkit.googleapis.com/v1`;
const documentsBase = `http://${firestoreHost}/v1/projects/${projectId}/databases/(default)/documents`;

async function createAnonymousUser() {
  const response = await fetch(`${authBase}/accounts:signUp?key=emulator-key`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ returnSecureToken: true }),
  });
  if (!response.ok) throw new Error(`Anonymous emulator sign-in failed: ${response.status} ${await response.text()}`);
  return response.json();
}

async function writeDocument(path, token, fields) {
  const response = await fetch(`${documentsBase}/${path}`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields }),
  });
  if (!response.ok) throw new Error(`Write ${path} failed: ${response.status} ${await response.text()}`);
}

async function deleteDocument(path, token) {
  return fetch(`${documentsBase}/${path}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
}

const stringValue = (value) => ({ stringValue: value });
const integerValue = (value) => ({ integerValue: String(value) });

const host = await createAnonymousUser();
const guest = await createAnonymousUser();
const hostPlayerId = 'host-player';
const guestPlayerId = 'guest-player';
const roomPath = `rooms/${roomCode}`;

await writeDocument(roomPath, host.idToken, {
  code: stringValue(roomCode),
  hostId: stringValue(hostPlayerId),
  hostUserId: stringValue(host.localId),
  status: stringValue('lobby'),
  roundId: integerValue(0),
});
await writeDocument(`${roomPath}/players/${hostPlayerId}`, host.idToken, {
  name: stringValue('Host'),
  ownerId: stringValue(host.localId),
  acknowledgedRoundId: integerValue(0),
});
await writeDocument(`${roomPath}/players/${guestPlayerId}`, guest.idToken, {
  name: stringValue('Guest'),
  ownerId: stringValue(guest.localId),
  acknowledgedRoundId: integerValue(0),
});

const guestKickAttempt = await deleteDocument(`${roomPath}/players/${hostPlayerId}`, guest.idToken);
if (guestKickAttempt.status !== 403) throw new Error(`Expected guest kick to be denied with 403, received ${guestKickAttempt.status}.`);

const hostKickAttempt = await deleteDocument(`${roomPath}/players/${guestPlayerId}`, host.idToken);
if (!hostKickAttempt.ok) throw new Error(`Expected host kick to succeed, received ${hostKickAttempt.status}: ${await hostKickAttempt.text()}`);

console.log(JSON.stringify({
  ok: true,
  roomCode,
  unauthorizedKickRejected: true,
  hostKickAllowed: true,
}, null, 2));
