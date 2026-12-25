import { useState } from 'react';
import { Text } from 'react-native';
import { ZodError } from 'zod';
import { act } from '../services/lobby';
import type { Room, Session } from '../services/room';
import { useLobby, message } from '../hooks/useLobby';
import { styles } from '../theme/styles';
import { Screen, RoomCodeHeader, ConnectionStatus, TextButton } from '../components/ui';
import { Lobby } from './Lobby';
import { Round, Results } from './Round';

type Action = Parameters<typeof act>[1];
export type Props = {
  session: Session;
  room: Room;
  host: boolean;
  busy: boolean;
  run: (a: Action) => Promise<boolean>;
};
export function RoomScreen({ session, exit }: { session: Session; exit: (why: string) => void }) {
  const { room, connection, error, setError } = useLobby(session, exit);
  const [busy, setBusy] = useState(false);
  async function run(action: Action) {
    if (busy) return false;
    setBusy(true);
    setError('');
    try {
      await act(session, action);
      if (action.type === 'leave') exit('');
      return true;
    } catch (e) {
      setError(
        e instanceof ZodError ? 'Enter 3–80 distinct words, up to 40 characters each.' : message(e),
      );
      return false;
    } finally {
      setBusy(false);
    }
  }
  const Content = room?.phase === 'playing' ? Round : room?.phase === 'results' ? Results : Lobby;
  return (
    <Screen alignTop>
      <RoomCodeHeader code={session.code} />
      <ConnectionStatus state={connection} />
      {room ? (
        <Content
          session={session}
          room={room}
          busy={busy}
          run={run}
          host={room.host === session.id}
        />
      ) : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <TextButton
        disabled={busy}
        label={room ? 'Leave game' : 'Return home'}
        onPress={() => (room ? run({ type: 'leave' }) : exit(''))}
      />
    </Screen>
  );
}
