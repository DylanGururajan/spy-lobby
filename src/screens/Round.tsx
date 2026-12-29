import { useState, useEffect } from 'react';
import { Text } from 'react-native';
import { wordsFor } from '../domain/round';
import { roster } from '../services/room';
import { styles } from '../theme/styles';
import { PrimaryButton, RoundPlayers, PageHeading } from '../components/ui';
import { RoleCard } from '../components/RoleCard';
import type { Props } from './RoomScreen';
function Timer({ until }: { until: number }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, []);
  const left = Math.max(0, Math.ceil((until - now) / 1000));
  return (
    <Text style={styles.sectionTitle}>
      {left
        ? Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0')
        : 'Time’s up! Finish your discussion.'}
    </Text>
  );
}
export function Round({ room: r, session: { id }, busy, run, host }: Props) {
  const players = roster(r);
  return (
    <>
      {r.settings.minutes ? (
        <Timer until={r.started.toMillis() + 60000 * r.settings.minutes} />
      ) : null}
      <RoundPlayers players={players} startingPlayerId={r.starter} />
      {host ? (
        <Text style={styles.deliveryStatus}>
          Round received by {players.filter((p) => p.ack === r.round).length} of {players.length}{' '}
          players
        </Text>
      ) : null}
      <RoleCard
        key={r.round}
        isOtter={r.spies.includes(id)}
        word={r.word}
        selectedWordList={wordsFor(r.settings)}
      />
      {host ? (
        <PrimaryButton
          disabled={busy}
          label="End round & reveal"
          onPress={() => run({ type: 'end', round: r.round })}
        />
      ) : null}
    </>
  );
}
export function Results({ room: r, run, host, busy }: Props) {
  return (
    <>
      <PageHeading
        eyebrow={'ROUND ' + r.round + ' · THE WORD'}
        title={r.word}
        subtitle={
          (r.spies.length > 1 ? 'Otters: ' : 'Otter: ') +
          r.spies.map((id) => r.names[id]).join(', ')
        }
      />
      {host ? (
        <PrimaryButton
          disabled={busy}
          label="Back to lobby"
          onPress={() => run({ type: 'reset', round: r.round })}
        />
      ) : (
        <Text style={styles.waiting}>Waiting for the host…</Text>
      )}
    </>
  );
}
