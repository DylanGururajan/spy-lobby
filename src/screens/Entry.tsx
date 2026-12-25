import logo from '../../assets/otter-detective.png';
import { useState } from 'react';
import { Text, TextInput, Image, View } from 'react-native';
import {
  Screen,
  PrimaryButton,
  SecondaryButton,
  BackButton,
  NameInput,
  FieldLabel,
  PageHeading,
} from '../components/ui';
import { Options } from '../components/Options';
import { defaults } from '../domain/round';
import { createRoom, joinRoom } from '../services/lobby';
import { isFirebaseConfigured } from '../firebase/config';
import { styles } from '../theme/styles';
import type { useSession } from '../hooks/useSession';
import { ZodError } from 'zod';
import { message } from '../hooks/useLobby';
export function Entry({ name, setName, invite, notice, enter }: ReturnType<typeof useSession>) {
  const [page, setPage] = useState(invite ? 'join' : 'home');
  const [code, setCode] = useState(invite);
  const [settings, setSettings] = useState(defaults);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit() {
    if (name.trim().length < 2) return setError('Enter at least two characters.');
    if (page === 'join' && code.length !== 6) return setError('Enter a six-character code.');
    setBusy(true);
    setError('');
    try {
      enter(page === 'join' ? await joinRoom(code, name) : await createRoom(name, settings));
    } catch (e) {
      setError(
        e instanceof ZodError ? 'Enter 3–80 distinct words, up to 40 characters each.' : message(e),
      );
    } finally {
      setBusy(false);
    }
  }
  if (page === 'home')
    return (
      <Screen>
        <View style={styles.homeHero}>
          <View style={styles.logoMark}>
            <Image
              accessibilityLabel="Undercover Otter detective logo"
              resizeMode="contain"
              source={logo}
              style={styles.logoImage}
            />
          </View>
          <Text style={styles.eyebrow}>SOCIAL DEDUCTION</Text>
          <Text style={styles.title}>UNDERCOVER OTTER</Text>
          <Text style={styles.subtitle}>One word. One otter.</Text>
        </View>
        <View style={styles.homeActions}>
          <PrimaryButton label="Make lobby" onPress={() => setPage('create')} />
          <SecondaryButton label="Join lobby" onPress={() => setPage('join')} />
        </View>
        {notice ? <Text style={styles.subtitle}>{notice}</Text> : null}
      </Screen>
    );
  return (
    <Screen alignTop>
      <BackButton
        onPress={() => {
          if (!busy) {
            setPage('home');
            setError('');
          }
        }}
      />
      <PageHeading
        eyebrow="UNDERCOVER OTTER"
        title={page === 'join' ? 'Find your friends' : 'Set the rules'}
        subtitle={
          page === 'join'
            ? 'Use the code from your host.'
            : 'You can adjust these options in the lobby.'
        }
      />
      <View style={styles.card}>
        <FieldLabel>Your name</FieldLabel>
        <NameInput name={name} setName={setName} />
        {page === 'join' ? (
          <>
            <FieldLabel>Lobby code</FieldLabel>
            <TextInput
              style={styles.input}
              value={code}
              maxLength={6}
              placeholder="ABC123"
              placeholderTextColor="#526078"
              onChangeText={(v) => setCode(v.replace(/[^a-z0-9]/gi, '').toUpperCase())}
            />
          </>
        ) : (
          <Options value={settings} change={setSettings} />
        )}
        <PrimaryButton
          disabled={busy || !isFirebaseConfigured}
          label={busy ? 'Connecting…' : page === 'join' ? 'Join lobby' : 'Create lobby'}
          onPress={submit}
        />
        {error ? <Text style={styles.error}>{error}</Text> : null}
      </View>
    </Screen>
  );
}
