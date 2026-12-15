# Undercover Otter

A lightweight social-deduction lobby built with Expo, React Native, TypeScript, Firebase Authentication, and Cloud Firestore. One player is the undercover otter; everyone else receives the same location.

**Play Here: ** https://undercover-otter.web.app/

## Current MVP

- Open on the web or in Expo Go without a visible login
- Create or join a six-character room
- Choose between starter word lists and change the selection before the game starts
- Synchronize lobby players in real time
- Recover stale lobby clients with authoritative refreshes after reconnects, foregrounding, and a short lobby watchdog
- Let the host remove a non-host player from the lobby
- Remove players when they leave and promote the next player if the host exits
- Let the host randomly select a secret word and undercover otter
- Track a monotonic round ID and show the host how many players acknowledged the current round
- Privately reveal each player's role and show the round's possible words
- Mark rooms for expiration after six hours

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
npm run firebase:verify
```

The `EXPO_PUBLIC_` Firebase values identify the client project and are not server secrets. Access is controlled by Authentication and Firestore Security Rules.

The merge workflow deploys Firebase Hosting. When `firestore.rules` changes, run `npm run firebase:deploy` from an authenticated development machine so the rules and hosting release are published together.

Rooms include an `expiresAt` timestamp. Optionally configure a Firestore TTL policy on that field for the `rooms` collection group.

On web, leaving through the UI reliably removes the player. Closing or navigating away from the page triggers the same cleanup through `pagehide`, but abrupt browser termination or network loss can interrupt that request. Guaranteed presence would require Firebase Realtime Database `onDisconnect` plus backend synchronization.

## Verification

```bash
npm test
npm run typecheck
npm run doctor
npm run build:web
```

The static PWA bundle is written to `dist/` and can be deployed to a free static host such as Cloudflare Pages. The web manifest and iOS home-screen metadata live in `public/` and are copied into every web build.

Starter word lists live in `src/domain/locations.ts`. Their IDs are persisted in lobby settings, so the words can be replaced later without changing the lobby UI or synchronization code.
