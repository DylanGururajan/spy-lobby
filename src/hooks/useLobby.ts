import { useEffect, useState } from 'react';
import { AppState, Platform } from 'react-native';
import { onSnapshot, getDocFromServer, deleteDoc } from 'firebase/firestore';
import { act, heartbeat, roomRef } from '../services/lobby';
import { decode, stale, type Session, type Room } from '../services/room';

export type Connection = 'live' | 'connecting' | 'offline' | 'reconnecting';
export const message = (e: unknown) =>
  e instanceof Error ? e.message : 'Something went wrong. Try again.';
export function useLobby(session: Session, exit: (why: string) => void) {
  const [room, setRoom] = useState<Room | null>(null);
  const [connection, setConnection] = useState<Connection>('connecting');
  const [error, setError] = useState('');
  useEffect(() => {
    const ref = roomRef(session.code);
    let active = true,
      latest: Room | undefined,
      lastPulse = 0,
      ackPending = false,
      claiming = false,
      refreshing = false;
    let stop = () => {};
    let retry: ReturnType<typeof setTimeout> | undefined;
    const report = (e: unknown) => {
      if (active) setError(message(e));
    };
    const visible = () =>
      Platform.OS === 'web'
        ? document.visibilityState === 'visible'
        : AppState.currentState === 'active';
    function expire() {
      if (!active) return;
      void deleteDoc(ref).catch(() => {}); // Server rules check expiration; TTL handles abandoned rooms.
      exit('This lobby expired after six hours.');
    }
    function tick() {
      if (!active || !latest || !visible()) return;
      const now = Date.now();
      if (now >= latest.expiresAt.toMillis()) {
        expire();
        return;
      }
      const me = latest.players[session.id];
      if (latest.phase === 'playing' && me.ack !== latest.round && !ackPending) {
        ackPending = true;
        void act(session, { type: 'ack', round: latest.round })
          .catch(report)
          .finally(() => {
            ackPending = false;
          });
      }
      if (latest.host !== session.id && stale(latest, latest.host) && !claiming) {
        claiming = true;
        void act(session, { type: 'claim' })
          .catch(report)
          .finally(() => {
            claiming = false;
          });
      }
      if (now - lastPulse >= 75000) {
        lastPulse = now;
        void heartbeat(session).catch((e) => {
          lastPulse = 0;
          report(e);
        });
      }
    }
    function listen() {
      stop = onSnapshot(
        ref,
        { includeMetadataChanges: true },
        (snap) => {
          if (!active || snap.metadata.hasPendingWrites) return;
          if (snap.metadata.fromCache) {
            setConnection(
              typeof navigator !== 'undefined' && navigator.onLine === false
                ? 'offline'
                : 'reconnecting',
            );
            return;
          }
          if (!snap.exists()) {
            exit('This lobby is closed.');
            return;
          }
          try {
            latest = decode(snap.data());
            if (!latest.players[session.id]) {
              exit('You are no longer in this lobby.');
              return;
            }
            if (!lastPulse) lastPulse = latest.players[session.id].seen.toMillis();
            setRoom(latest);
            setConnection('live');
            tick();
          } catch (e) {
            exit(message(e));
          }
        },
        (e) => {
          if (!active) return;
          setConnection('reconnecting');
          report(e);
          retry = setTimeout(listen, 15000);
        },
      );
    }
    function resume() {
      if (!active || !visible() || refreshing) return;
      refreshing = true;
      // Refresh the listener, never replace newer listener state with a late manual read.
      void getDocFromServer(ref)
        .catch(() => {
          if (active) setConnection('offline');
        })
        .finally(() => {
          refreshing = false;
        });
      tick();
    }
    listen();
    const timer = setInterval(tick, 10000);
    const sub = Platform.OS === 'web' ? null : AppState.addEventListener('change', resume);
    if (Platform.OS === 'web') {
      window.addEventListener('online', resume);
      document.addEventListener('visibilitychange', resume);
    }
    return () => {
      active = false;
      stop();
      clearTimeout(retry);
      clearInterval(timer);
      sub?.remove();
      if (Platform.OS === 'web') {
        window.removeEventListener('online', resume);
        document.removeEventListener('visibilitychange', resume);
      }
    };
  }, [session, exit]);
  return { room, connection, error, setError };
}
