import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { identity } from '../services/lobby';
import type { Session } from '../services/room';
import { message } from './useLobby';

const key = 'otter.session.v2',
  nameKey = 'otter.name';
export function useSession() {
  const [session, setSession] = useState<Session | null>(null);
  const [name, setName] = useState('');
  const [notice, setNotice] = useState('');
  const [ready, setReady] = useState(false);
  const [invite, setInvite] = useState(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return '';
    const code = new URLSearchParams(window.location.search).get('room')?.toUpperCase() ?? '';
    return /^[A-Z0-9]{6}$/.test(code) ? code : '';
  });
  useEffect(() => {
    let active = true;
    async function load() {
      const [saved, last] = await Promise.all([
        AsyncStorage.getItem(key),
        AsyncStorage.getItem(nameKey),
      ]);
      if (active) setName(last ?? '');
      if (saved) {
        const { code, id } = JSON.parse(saved);
        if (
          (!invite || code === invite) &&
          /^[A-Z0-9]{6}$/.test(code) &&
          id === (await identity()) &&
          active
        )
          setSession({ code, id });
      }
    }
    void load()
      .catch((e) => setNotice(message(e)))
      .finally(() => {
        if (active) setReady(true);
      });
    return () => {
      active = false;
    };
  }, [invite]);
  const exit = useCallback((why: string) => {
    void AsyncStorage.removeItem(key).catch(() => {});
    setSession(null);
    setNotice(why);
    if (Platform.OS === 'web' && window.location.search)
      window.history.replaceState(null, '', window.location.pathname);
    setInvite('');
  }, []);
  function enter(next: Session) {
    setSession(next);
    setNotice('');
    void AsyncStorage.multiSet([
      [key, JSON.stringify(next)],
      [nameKey, name.trim()],
    ]).catch(() => setNotice('Could not save this session.'));
  }
  return { session, name, setName, notice, ready, invite, enter, exit };
}
