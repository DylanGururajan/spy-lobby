import { useState } from 'react';
import { Alert, Platform, Pressable, Text, View } from 'react-native';
import { wordsFor, minimum } from '../domain/round';
import { roster, stale } from '../services/room';
import { styles } from '../theme/styles';
import { Options } from '../components/Options';
import { Invite } from '../components/Invite';
import { PrimaryButton, SecondaryButton, BackButton } from '../components/ui';
import type { Props } from './RoomScreen';
export function Lobby({ room, host, run, busy, session }: Props) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(room.settings);
  const players = roster(room),
    s = room.settings,
    min = minimum(s);
  function kick(target: string, name: string) {
    const remove = () => run({ type: 'kick', target });
    const question = 'Remove ' + name + ' from this lobby?';
    if (Platform.OS === 'web') {
      if (window.confirm(question)) void remove();
    } else
      Alert.alert(question, undefined, [{ text: 'Cancel' }, { text: 'Remove', onPress: remove }]);
  }
  if (editing && host)
    return (
      <View style={styles.card}>
        <BackButton label="Back to lobby" onPress={() => setEditing(false)} />
        <Options value={draft} change={setDraft} />
        <PrimaryButton
          disabled={busy}
          label="Save settings"
          onPress={async () => {
            if (await run({ type: 'settings', settings: draft })) setEditing(false);
          }}
        />
      </View>
    );
  return (
    <>
      <View style={styles.settingsSummary}>
        <Text style={styles.settingsLabel}>{wordsFor(s).name}</Text>
        <Text style={styles.smallMuted}>
          {s.otters} {s.otters === 1 ? 'otter' : 'otters'} ·{' '}
          {s.minutes ? s.minutes + ' min' : 'No timer'} · Voting {s.voting ? 'on' : 'off'}
        </Text>
      </View>
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Players · {players.length}</Text>
        {players.map((p) => (
          <View key={p.id} style={styles.playerRow}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{p.name[0].toUpperCase()}</Text>
            </View>
            <Text style={styles.playerName}>
              {p.name}
              {stale(room, p.id) ? ' · away' : ''}
            </Text>
            {p.id === room.host ? (
              <Text style={styles.hostBadge}>HOST</Text>
            ) : host ? (
              <Pressable
                disabled={busy}
                onPress={() => kick(p.id, p.name)}
                style={styles.kickButton}
              >
                <Text style={styles.kickButtonText}>Kick</Text>
              </Pressable>
            ) : null}
          </View>
        ))}
        {host ? (
          <>
            <PrimaryButton
              disabled={busy || players.length < min}
              label={
                players.length < min
                  ? 'Waiting for ' + (min - players.length) + ' more'
                  : 'Start game'
              }
              onPress={() => run({ type: 'start', round: room.round })}
            />
            <SecondaryButton
              disabled={busy}
              label="Change settings"
              onPress={() => {
                setDraft(s);
                setEditing(true);
              }}
            />
          </>
        ) : (
          <Text style={styles.waiting}>Waiting for the host to start…</Text>
        )}
      </View>
      <Invite code={session.code} />
    </>
  );
}
