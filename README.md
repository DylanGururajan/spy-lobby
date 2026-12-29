# Undercover Otter

A lightweight social-deduction lobby built with Expo, React Native, TypeScript, Firebase Authentication, and Cloud Firestore. One to three undercover otters try to discover the word the other players share.

**Play Here:** https://undercover-otter.web.app/

## Playing

- Make a lobby and share its four-character code, QR or invitation link. A link fills the code; guests choose their name. The device remembers the name and most recent session.
- Choose a starter list and optionally add up to 80 custom words separated by commas or newlines. The combined list is deduplicated and displayed alphabetically. The host can edit settings in the lobby. The last five words are avoided when the pack is large enough.
- Choose 1, 2 or 3 otters (minimum 3, 5 or 7 players respectively). Otters are chosen randomly each round; consecutive assignments are allowed. Up to 30 players per room.
- The optional timer is a discussion cue, not an automatic reveal. The host ends the round to reveal the word and otters. Assignments are not cryptographically private.
- A role hides on backgrounding or a new round. Leaving as a non-host does not end a game. Explicit host departure returns everyone to the lobby; lost connectivity instead allows takeover without interrupting play.

## Setup

1. Run `npm install`.
2. Create a Firebase project and register a **Web app** inside it.
3. Enable **Authentication > Sign-in method > Anonymous**.
4. Create a Cloud Firestore database.
5. Copy `.env.example` to `.env.local` and add the Firebase Web app configuration.
6. Publish `firestore.rules` in the Firebase console.
7. Run `npm run web` for the PWA or `npm start` and scan the QR code with Expo Go.

## Firebase deployment

The project includes Firebase CLI configuration for Firestore rules and Hosting. After connecting a Firebase project and creating `.env.local`, deploy with:

```bash
npm run firebase:deploy
```

The `EXPO_PUBLIC_` Firebase values identify the client project and are not server secrets. Access is controlled by Authentication and Firestore Security Rules.

**Rollout:** pushes to `main` test and build the app, deploy Firestore rules, then deploy live Hosting. Rules deployment must succeed before the new web bundle is published. The existing `FIREBASE_SERVICE_ACCOUNT_BLEND_IN_DELON` GitHub secret is used for both deployments; its service account needs the **Firebase Rules Admin** role (`roles/firebaserules.admin`) in addition to its Hosting permissions. PR previews deploy Hosting only and do not change production rules, so schema-changing previews require compatible rules to be deployed separately.

New clients use one transactional document per room in `lobbies`, not legacy `rooms`. Old and new clients cannot play together. Existing rooms aren't migrated or deleted. The legacy verification scripts still exercise the old schema; the emulator suite also exercises the new service. If anonymous sign-in succeeds but lobby creation reports insufficient permissions, check that the latest `firestore.rules` were deployed to the same project as the web app.

## Recovery and expiration

Players are keyed by anonymous Firebase UID. Reopening on the same browser profile/device restores the saved seat, including during play; clearing storage loses that identity. Use separate browser profiles to test different players. Closing a tab no longer counts as explicitly leaving.

Foreground clients send presence roughly every 75–85 seconds and refresh on resume/reconnect. After 180 seconds without a host heartbeat, an active player can automatically take over. Backgrounding counts as inactivity. Inactive players remain on the roster until they leave or the host removes them. Presence writes notify all listeners, so read volume grows with group size.

Rooms expire after six hours. Rules reject subsequent updates, and connected clients attempt cleanup. For fully abandoned rooms enable Firestore TTL on **lobbies.expiresAt** in the Firebase project. New rooms have no player subcollections.

## Verification

```bash
npm run check # lint, TypeScript and unit tests
npm run firebase:verify:emulator # Java 21, local Auth and Firestore
npm run doctor
npm run build:web
```

The static PWA bundle is written to `dist/` and can be deployed to a free static host such as Cloudflare Pages. The web manifest and iOS home-screen metadata live in `public/` and are copied into every web build.

Starter word lists live in `src/domain/locations.ts`. Their IDs are persisted in lobby settings, so the words can be replaced later without changing the lobby UI or synchronization code.

For local web testing only, run `npx firebase emulators:start --only auth,firestore --project demo-otter` and in a second terminal run `EXPO_PUBLIC_FIREBASE_PROJECT_ID=demo-otter npm run web`. This project ID routes both services to localhost. Otherwise the checked-in defaults point to the live project.
