import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Alert,
  AppState,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { LobbySnapshot, RoomStatus } from './src/domain/game';
import { DEFAULT_WORD_LIST_ID, getWordList, WORD_LISTS } from './src/domain/locations';
import { isFirebaseConfigured } from './src/firebase/config';
import { acknowledgeRound, createRoom, endRound, joinRoom, kickPlayer, leaveRoom as removePlayerFromRoom, startRound, subscribeToLobby, updateRoomSettings, type LobbyConnectionState } from './src/services/lobby';

type Session = { roomCode: string; playerId: string };
type EntryScreen = 'home' | 'create' | 'join';

export default function App() {
  const [entryScreen, setEntryScreen] = useState<EntryScreen>('home');
  const [name, setName] = useState('');
  const [roomCode, setRoomCode] = useState('');
  const [selectedWordListId, setSelectedWordListId] = useState<string>(DEFAULT_WORD_LIST_ID);
  const [editingSettings, setEditingSettings] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [lobby, setLobby] = useState<LobbySnapshot | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [roleRevealed, setRoleRevealed] = useState(false);
  const [connectionState, setConnectionState] = useState<LobbyConnectionState>('connecting');
  const [kickingPlayerId, setKickingPlayerId] = useState<string | null>(null);

  useEffect(() => {
    if (!session) return;
    let lastAcknowledgedRoundId = 0;
    const subscription = subscribeToLobby(
      session.roomCode,
      (nextLobby) => {
        if (!nextLobby) {
          setError('This room no longer exists.');
          setSession(null);
          setEntryScreen('home');
          return;
        }
        setLobby(nextLobby);
        if (nextLobby.room.status === RoomStatus.Playing && nextLobby.room.roundId > lastAcknowledgedRoundId) {
          lastAcknowledgedRoundId = nextLobby.room.roundId;
          void acknowledgeRound(session.roomCode, session.playerId, nextLobby.room.roundId)
            .catch((cause) => setError(readableError(cause)));
        }
      },
      (cause) => setError(readableError(cause)),
      setConnectionState,
    );
    // Firestore normally repairs its own stream, but an explicit authoritative
    // read prevents a suspended mobile browser from showing an old round forever.
    const watchdog = setInterval(() => { void subscription.refresh(); }, 5000);
    const refresh = () => { void subscription.refresh(); };
    const refreshWhenVisible = () => { if (document.visibilityState === 'visible') refresh(); };
    const appStateSubscription = Platform.OS === 'web'
      ? null
      : AppState.addEventListener('change', (state) => { if (state === 'active') refresh(); });
    if (Platform.OS === 'web') {
      window.addEventListener('online', refresh);
      document.addEventListener('visibilitychange', refreshWhenVisible);
    }
    return () => {
      clearInterval(watchdog);
      appStateSubscription?.remove();
      if (Platform.OS === 'web') {
        window.removeEventListener('online', refresh);
        document.removeEventListener('visibilitychange', refreshWhenVisible);
      }
      subscription.unsubscribe();
    };
  }, [session]);

  useEffect(() => setRoleRevealed(false), [lobby?.room.status]);

  useEffect(() => {
    if (!session || Platform.OS !== 'web') return;
    // Browsers may cancel async work during shutdown. Guaranteed crash/lost-network
    // presence requires a server-backed mechanism such as RTDB onDisconnect.
    const handlePageHide = (event: PageTransitionEvent) => {
      if (!event.persisted) void removePlayerFromRoom(session.roomCode, session.playerId);
    };
    window.addEventListener('pagehide', handlePageHide);
    return () => window.removeEventListener('pagehide', handlePageHide);
  }, [session]);

  const currentPlayer = useMemo(
    () => lobby?.players.find((player) => player.id === session?.playerId),
    [lobby, session],
  );

  async function perform(action: () => Promise<Session>) {
    setError(null);
    setBusy(true);
    try {
      setSession(await action());
    } catch (cause) {
      setError(readableError(cause));
    } finally {
      setBusy(false);
    }
  }

  function validName() {
    const clean = name.trim();
    if (clean.length < 2) {
      setError('Enter a name with at least 2 characters.');
      return null;
    }
    return clean;
  }

  function handleCreate() {
    const clean = validName();
    if (clean) void perform(() => createRoom(clean, selectedWordListId));
  }

  function handleJoin() {
    const clean = validName();
    if (!clean) return;
    const code = roomCode.trim().toUpperCase();
    if (code.length !== 6) {
      setError('Enter the 6-character lobby code.');
      return;
    }
    void perform(() => joinRoom(code, clean));
  }

  function navigate(screen: EntryScreen) {
    setError(null);
    setEntryScreen(screen);
  }

  async function leaveRoom() {
    if (!session || busy) return;
    setBusy(true);
    setError(null);
    try {
      await removePlayerFromRoom(session.roomCode, session.playerId);
      setSession(null);
      setLobby(null);
      setEditingSettings(false);
      setRoleRevealed(false);
      setEntryScreen('home');
    } catch (cause) {
      setError(readableError(cause));
    } finally {
      setBusy(false);
    }
  }

  function handleKick(playerId: string, playerName: string) {
    if (!session || kickingPlayerId) return;
    const remove = async () => {
      setKickingPlayerId(playerId);
      setError(null);
      try {
        await kickPlayer(session.roomCode, session.playerId, playerId);
      } catch (cause) {
        setError(readableError(cause));
      } finally {
        setKickingPlayerId(null);
      }
    };
    if (Platform.OS === 'web') {
      if (window.confirm(`Remove ${playerName} from the lobby?`)) void remove();
      return;
    }
    Alert.alert('Remove player?', `${playerName} will be removed from the lobby.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Kick', style: 'destructive', onPress: () => { void remove(); } },
    ]);
  }

  if (!session) {
    if (entryScreen === 'home') {
      return (
        <Screen>
          <View style={styles.homeHero}>
            <View style={styles.logoMark}>
              <Image accessibilityLabel="Undercover Otter detective logo" resizeMode="contain" source={require('./assets/otter-detective.png')} style={styles.logoImage} />
            </View>
            <Text style={styles.eyebrow}>SOCIAL DEDUCTION</Text>
            <Text style={styles.title}>UNDERCOVER OTTER</Text>
            <Text style={styles.subtitle}>One word. One otter.</Text>
          </View>
          <View style={styles.homeActions}>
            <PrimaryButton label="Make lobby" onPress={() => navigate('create')} />
            <SecondaryButton label="Join lobby" onPress={() => navigate('join')} />
            {!isFirebaseConfigured ? <Text style={styles.setupNotice}>Firebase setup is pending. Add the values from .env.example to connect lobbies.</Text> : null}
          </View>
        </Screen>
      );
    }

    if (entryScreen === 'create') {
      return (
        <Screen alignTop>
          <BackButton onPress={() => navigate('home')} />
          <PageHeading eyebrow="MAKE LOBBY" title="Set the rules" subtitle="Choose a name and the words in play. You can change these settings from the lobby." />
          <View style={styles.card}>
            <FieldLabel>Your name</FieldLabel>
            <NameInput name={name} setName={setName} />
            <View style={styles.sectionGap} />
            <FieldLabel>Word list</FieldLabel>
            <WordListPicker selectedId={selectedWordListId} onSelect={setSelectedWordListId} />
            <PrimaryButton disabled={busy || !isFirebaseConfigured} label={busy ? 'Creating…' : 'Create lobby'} onPress={handleCreate} />
            {busy ? <ActivityIndicator color="#4C9AFF" /> : null}
            {error ? <Text style={styles.error}>{error}</Text> : null}
            {!isFirebaseConfigured ? <Text style={styles.setupNotice}>Add your Firebase values to .env.local before creating a live lobby.</Text> : null}
          </View>
        </Screen>
      );
    }

    return (
      <Screen alignTop>
        <BackButton onPress={() => navigate('home')} />
        <PageHeading eyebrow="JOIN LOBBY" title="Find your friends" subtitle="Enter the code shown on the host’s screen." />
        <View style={styles.card}>
          <FieldLabel>Your name</FieldLabel>
          <NameInput name={name} setName={setName} />
          <FieldLabel>Lobby code</FieldLabel>
          <TextInput
            autoCapitalize="characters"
            autoCorrect={false}
            maxLength={6}
            onChangeText={(value) => setRoomCode(value.replace(/[^a-z0-9]/gi, '').toUpperCase())}
            placeholder="ABC123"
            placeholderTextColor="#526078"
            style={[styles.input, styles.codeInput]}
            value={roomCode}
          />
          <PrimaryButton disabled={busy || !isFirebaseConfigured} label={busy ? 'Joining…' : 'Join lobby'} onPress={handleJoin} />
          {busy ? <ActivityIndicator color="#4C9AFF" /> : null}
          {error ? <Text style={styles.error}>{error}</Text> : null}
          {!isFirebaseConfigured ? <Text style={styles.setupNotice}>Add your Firebase values to .env.local before joining a live lobby.</Text> : null}
        </View>
      </Screen>
    );
  }

  if (!lobby) {
    return <Screen><ActivityIndicator color="#4C9AFF" size="large" /><Text style={styles.loadingText}>Joining lobby {session.roomCode}…</Text></Screen>;
  }

  if (!currentPlayer) {
    return (
      <Screen>
        <PageHeading eyebrow="REMOVED" title="You were removed" subtitle="The host removed you from this lobby." />
        <PrimaryButton label="Return home" onPress={() => { setSession(null); setLobby(null); setEntryScreen('home'); }} />
      </Screen>
    );
  }

  const isHost = lobby.room.hostId === session.playerId;
  const selectedWordList = getWordList(lobby.room.wordListId);

  if (lobby.room.status === RoomStatus.Playing) {
    const isOtter = lobby.room.spyPlayerId === session.playerId;
    const acknowledgedPlayers = lobby.players.filter((player) => player.acknowledgedRoundId >= lobby.room.roundId).length;
    return (
      <Screen alignTop>
        <RoomCodeHeader code={session.roomCode} />
        <ConnectionStatus state={connectionState} />
        <RoundPlayers players={lobby.players} startingPlayerId={lobby.room.startingPlayerId} />
        {isHost ? <Text style={styles.deliveryStatus}>Round received by {acknowledgedPlayers} of {lobby.players.length} players</Text> : null}
        <View style={styles.gameIntro}>
          <Text style={styles.sectionTitle}>Your assigned role</Text>
          <Text style={styles.smallMuted}>Tap the card when no one else is looking.</Text>
        </View>
        <Pressable accessibilityRole="button" onPress={() => setRoleRevealed((value) => !value)} style={({ pressed }) => [styles.roleCard, roleRevealed && styles.roleCardRevealed, pressed && styles.pressed]}>
          {roleRevealed ? (
            <>
              <Text style={styles.roleKicker}>{isOtter ? 'YOUR ROLE' : 'YOUR SECRET WORD'}</Text>
              <Text style={[styles.roleText, isOtter && styles.otterText]}>{isOtter ? 'OTTER' : lobby.room.location}</Text>
              <Text style={styles.roleHint}>{isOtter ? 'You do not know the word. Stay undercover and figure it out.' : 'Ask subtle questions and uncover the otter.'}</Text>
              <Text style={styles.tapAgain}>Tap again to hide</Text>
            </>
          ) : (
            <>
              <Text style={styles.hiddenIcon}>?</Text>
              <Text style={styles.hiddenTitle}>Tap to reveal</Text>
              <Text style={styles.roleHint}>Keep this screen away from curious eyes.</Text>
            </>
          )}
        </Pressable>
        <View style={styles.card}>
          <View style={styles.listHeading}>
            <View><Text style={styles.sectionTitle}>Possible words</Text><Text style={styles.smallMuted}>{selectedWordList.name} · {selectedWordList.words.length} words</Text></View>
          </View>
          <View style={styles.wordGrid}>
            {selectedWordList.words.map((word) => <View key={word} style={styles.wordChip}><Text style={styles.wordChipText}>{word}</Text></View>)}
          </View>
        </View>
        {isHost ? (
          <PrimaryButton disabled={busy} label={busy ? 'Ending game…' : 'End game'} onPress={() => {
            setBusy(true); setError(null);
            endRound(session.roomCode, session.playerId)
              .catch((cause) => setError(readableError(cause)))
              .finally(() => setBusy(false));
          }} />
        ) : null}
        {busy ? <ActivityIndicator color="#4C9AFF" /> : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <SecondaryButton disabled={busy} label={busy ? 'Leaving…' : 'Leave game'} onPress={() => { void leaveRoom(); }} />
      </Screen>
    );
  }

  if (editingSettings && isHost) {
    return (
      <Screen alignTop>
        <BackButton label="Back to lobby" onPress={() => setEditingSettings(false)} />
        <PageHeading eyebrow="LOBBY SETTINGS" title="Change word list" subtitle="The new list will be used when you start this round." />
        <View style={styles.card}>
          <WordListPicker selectedId={selectedWordListId} onSelect={setSelectedWordListId} />
          <PrimaryButton disabled={busy} label={busy ? 'Saving…' : 'Save settings'} onPress={() => {
            setBusy(true); setError(null);
            updateRoomSettings(session.roomCode, session.playerId, selectedWordListId)
              .then(() => setEditingSettings(false))
              .catch((cause) => setError(readableError(cause)))
              .finally(() => setBusy(false));
          }} />
          {error ? <Text style={styles.error}>{error}</Text> : null}
        </View>
      </Screen>
    );
  }

  return (
    <Screen alignTop>
      <RoomCodeHeader code={session.roomCode} shareHint />
      <ConnectionStatus state={connectionState} />
      <View style={styles.settingsSummary}>
        <Text style={styles.settingsLabel}>WORD LIST</Text>
        <Text style={styles.settingsValue}>{selectedWordList.name}</Text>
      </View>
      <View style={styles.card}>
        <View style={styles.playerHeading}>
          <Text style={styles.sectionTitle}>Players</Text>
          <Text style={styles.playerCount}>{lobby.players.length}</Text>
        </View>
        <View style={styles.playerList}>
          {lobby.players.map((player) => (
            <View key={player.id} style={styles.playerRow}>
              <View style={styles.avatar}><Text style={styles.avatarText}>{player.name.slice(0, 1).toUpperCase()}</Text></View>
              <Text style={styles.playerName}>{player.name}</Text>
              {player.id === lobby.room.hostId ? <Text style={styles.hostBadge}>HOST</Text> : null}
              {isHost && player.id !== lobby.room.hostId ? (
                <Pressable accessibilityRole="button" disabled={kickingPlayerId !== null} onPress={() => handleKick(player.id, player.name)} style={({ pressed }) => [styles.kickButton, kickingPlayerId === player.id && styles.disabled, pressed && styles.pressed]}>
                  <Text style={styles.kickButtonText}>{kickingPlayerId === player.id ? 'Removing…' : 'Kick'}</Text>
                </Pressable>
              ) : null}
            </View>
          ))}
        </View>
        {isHost ? (
          <>
            <PrimaryButton disabled={busy || lobby.players.length < 3} label={lobby.players.length < 3 ? `Waiting for ${3 - lobby.players.length} more` : 'Start game'} onPress={() => {
              setBusy(true); setError(null);
              startRound(session.roomCode, session.playerId, lobby.players).catch((cause) => setError(readableError(cause))).finally(() => setBusy(false));
            }} />
            <SecondaryButton label="Change settings" onPress={() => { setSelectedWordListId(lobby.room.wordListId); setEditingSettings(true); setError(null); }} />
          </>
        ) : <View style={styles.waitingBox}><ActivityIndicator color="#4C9AFF" /><Text style={styles.waiting}>Waiting for the host to start…</Text></View>}
        {error ? <Text style={styles.error}>{error}</Text> : null}
      </View>
      <TextButton disabled={busy} label={busy ? 'Leaving…' : 'Leave lobby'} onPress={() => { void leaveRoom(); }} />
    </Screen>
  );
}

function Screen({ children, alignTop = false }: { children: ReactNode; alignTop?: boolean }) {
  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar style="light" />
      <View pointerEvents="none" style={styles.glow} />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.flex}>
        <ScrollView contentContainerStyle={[styles.screen, alignTop && styles.screenTop]} keyboardShouldPersistTaps="handled">
          <View style={styles.content}>{children}</View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function PageHeading({ eyebrow, title, subtitle }: { eyebrow: string; title: string; subtitle: string }) {
  return <View style={styles.pageHeading}><Text style={styles.eyebrow}>{eyebrow}</Text><Text style={styles.pageTitle}>{title}</Text><Text style={styles.subtitle}>{subtitle}</Text></View>;
}

function RoomCodeHeader({ code, shareHint = false }: { code: string; shareHint?: boolean }) {
  return <View style={styles.roomHeader}><Text style={styles.eyebrow}>LOBBY CODE</Text><Text selectable style={styles.roomCode}>{code}</Text>{shareHint ? <Text style={styles.subtitle}>Share this code with your friends.</Text> : null}</View>;
}

function ConnectionStatus({ state }: { state: LobbyConnectionState }) {
  if (state === 'live') return null;
  const label = state === 'offline' ? 'Offline — waiting for a connection' : state === 'connecting' ? 'Connecting to lobby…' : 'Reconnecting to lobby…';
  return <View style={styles.connectionBanner}><ActivityIndicator color="#64A7FF" size="small" /><Text style={styles.connectionText}>{label}</Text></View>;
}

function RoundPlayers({ players, startingPlayerId }: { players: LobbySnapshot['players']; startingPlayerId: string | null }) {
  return (
    <View style={styles.roundPlayers}>
      <Text style={styles.roundPlayersLabel}>PLAYERS</Text>
      <View style={styles.roundPlayerList}>
        {players.map((player) => {
          const startsQuestioning = player.id === startingPlayerId;
          return (
            <View
              accessible
              accessibilityLabel={`${player.name}${startsQuestioning ? ', starts the questioning' : ''}`}
              key={player.id}
              style={[styles.roundPlayerChip, startsQuestioning && styles.roundPlayerChipStarter]}
            >
              <Text style={styles.roundPlayerName}>{player.name}</Text>
              {startsQuestioning ? <View style={styles.starterBadge}><Text style={styles.starterBadgeText}>s</Text></View> : null}
            </View>
          );
        })}
      </View>
    </View>
  );
}

function NameInput({ name, setName }: { name: string; setName: (value: string) => void }) {
  return <TextInput autoCapitalize="words" maxLength={24} onChangeText={setName} placeholder="e.g. Delon" placeholderTextColor="#526078" style={styles.input} value={name} />;
}

function FieldLabel({ children }: { children: ReactNode }) {
  return <Text style={styles.label}>{children}</Text>;
}

function WordListPicker({ selectedId, onSelect }: { selectedId: string; onSelect: (id: string) => void }) {
  return <View style={styles.wordListPicker}>{WORD_LISTS.map((wordList) => {
    const selected = wordList.id === selectedId;
    return (
      <Pressable accessibilityRole="radio" accessibilityState={{ checked: selected }} key={wordList.id} onPress={() => onSelect(wordList.id)} style={({ pressed }) => [styles.wordListOption, selected && styles.wordListOptionSelected, pressed && styles.pressed]}>
        <View style={styles.wordListCopy}><Text style={[styles.wordListName, selected && styles.wordListNameSelected]}>{wordList.name}</Text><Text style={styles.wordListDescription}>{wordList.description}</Text><Text style={styles.wordListMeta}>{wordList.words.length} WORDS</Text></View>
        <View style={[styles.radio, selected && styles.radioSelected]}>{selected ? <View style={styles.radioDot} /> : null}</View>
      </Pressable>
    );
  })}</View>;
}

type ButtonProps = { label: string; onPress: () => void; disabled?: boolean };

function PrimaryButton({ label, onPress, disabled = false }: ButtonProps) {
  return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={({ pressed }) => [styles.primaryButton, disabled && styles.disabled, pressed && styles.pressed]}><Text style={styles.primaryButtonText}>{label}</Text><Text style={styles.buttonArrow}>→</Text></Pressable>;
}

function SecondaryButton({ label, onPress, disabled = false }: ButtonProps) {
  return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={({ pressed }) => [styles.secondaryButton, disabled && styles.disabled, pressed && styles.pressed]}><Text style={styles.secondaryButtonText}>{label}</Text></Pressable>;
}

function TextButton({ label, onPress }: ButtonProps) {
  return <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.textButton, pressed && styles.pressed]}><Text style={styles.textButtonText}>{label}</Text></Pressable>;
}

function BackButton({ onPress, label = 'Back' }: { onPress: () => void; label?: string }) {
  return <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.backButton, pressed && styles.pressed]}><Text style={styles.backArrow}>←</Text><Text style={styles.backText}>{label}</Text></Pressable>;
}

function readableError(cause: unknown) {
  return cause instanceof Error ? cause.message : 'Something went wrong. Please try again.';
}

const colors = {
  background: '#030711',
  surface: '#09111F',
  surfaceRaised: '#0D1829',
  border: '#172A45',
  blue: '#287BFF',
  blueLight: '#64A7FF',
  text: '#F4F8FF',
  muted: '#8291A8',
};

const styles = StyleSheet.create({
  flex: { flex: 1 },
  safeArea: { flex: 1, backgroundColor: colors.background },
  glow: { position: 'absolute', top: -180, alignSelf: 'center', width: 520, height: 420, borderRadius: 260, backgroundColor: '#071D42', opacity: 0.7 },
  screen: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 20, paddingVertical: 30 },
  screenTop: { justifyContent: 'flex-start' },
  content: { alignSelf: 'center', gap: 22, maxWidth: 580, width: '100%' },
  homeHero: { alignItems: 'center', gap: 10, paddingVertical: 34 },
  logoMark: { alignItems: 'center', height: 158, justifyContent: 'center', marginBottom: 8, shadowColor: colors.blue, shadowOpacity: 0.35, shadowRadius: 28, width: 158 },
  logoImage: { height: '100%', width: '100%' },
  eyebrow: { color: colors.blueLight, fontSize: 11, fontWeight: '900', letterSpacing: 2 },
  title: { color: colors.text, fontSize: 44, fontWeight: '900', letterSpacing: -1.5, lineHeight: 49, textAlign: 'center' },
  pageTitle: { color: colors.text, fontSize: 36, fontWeight: '900', letterSpacing: -1 },
  subtitle: { color: colors.muted, fontSize: 16, lineHeight: 23, textAlign: 'center' },
  pageHeading: { gap: 8 },
  homeActions: { gap: 13 },
  card: { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: 22, borderWidth: 1, gap: 14, padding: 18 },
  label: { color: '#AAB8CC', fontSize: 11, fontWeight: '900', letterSpacing: 1.4, textTransform: 'uppercase' },
  input: { backgroundColor: '#050B15', borderColor: '#203653', borderRadius: 13, borderWidth: 1, color: colors.text, fontSize: 17, paddingHorizontal: 16, paddingVertical: 15 },
  codeInput: { fontSize: 23, fontWeight: '900', letterSpacing: 6, textAlign: 'center' },
  sectionGap: { height: 2 },
  wordListPicker: { gap: 10 },
  wordListOption: { alignItems: 'center', backgroundColor: '#070E1A', borderColor: colors.border, borderRadius: 14, borderWidth: 1, flexDirection: 'row', gap: 12, padding: 15 },
  wordListOptionSelected: { backgroundColor: '#0A1A31', borderColor: colors.blue },
  wordListCopy: { flex: 1, gap: 4 },
  wordListName: { color: '#D8E2F0', fontSize: 16, fontWeight: '800' },
  wordListNameSelected: { color: '#FFFFFF' },
  wordListDescription: { color: colors.muted, fontSize: 13, lineHeight: 18 },
  wordListMeta: { color: colors.blueLight, fontSize: 9, fontWeight: '900', letterSpacing: 1.1, marginTop: 4 },
  radio: { alignItems: 'center', borderColor: '#354761', borderRadius: 99, borderWidth: 2, height: 22, justifyContent: 'center', width: 22 },
  radioSelected: { borderColor: colors.blue },
  radioDot: { backgroundColor: colors.blue, borderRadius: 99, height: 10, width: 10 },
  primaryButton: { alignItems: 'center', backgroundColor: colors.blue, borderRadius: 13, flexDirection: 'row', justifyContent: 'center', marginTop: 3, minHeight: 54, paddingHorizontal: 18 },
  primaryButtonText: { color: '#FFFFFF', flex: 1, fontSize: 16, fontWeight: '900', textAlign: 'center' },
  buttonArrow: { color: '#FFFFFF', fontSize: 21, fontWeight: '600', position: 'absolute', right: 18 },
  secondaryButton: { alignItems: 'center', backgroundColor: '#09121F', borderColor: '#29415F', borderRadius: 13, borderWidth: 1, justifyContent: 'center', minHeight: 52, paddingHorizontal: 18 },
  secondaryButtonText: { color: '#DDEAFF', fontSize: 15, fontWeight: '800' },
  textButton: { alignItems: 'center', paddingVertical: 10 },
  textButtonText: { color: colors.muted, fontSize: 14, fontWeight: '700' },
  backButton: { alignItems: 'center', alignSelf: 'flex-start', flexDirection: 'row', gap: 8, paddingVertical: 8 },
  backArrow: { color: colors.blueLight, fontSize: 20 },
  backText: { color: '#B9C8DB', fontSize: 14, fontWeight: '800' },
  disabled: { opacity: 0.4 },
  pressed: { opacity: 0.76, transform: [{ scale: 0.99 }] },
  error: { color: '#FF8796', fontSize: 14, lineHeight: 20, textAlign: 'center' },
  setupNotice: { color: colors.blueLight, fontSize: 13, lineHeight: 19, textAlign: 'center' },
  loadingText: { color: colors.muted, textAlign: 'center' },
  roomHeader: { alignItems: 'center', gap: 8, paddingTop: 16 },
  roomCode: { color: '#FFFFFF', fontSize: 45, fontWeight: '900', letterSpacing: 9, textShadowColor: colors.blue, textShadowRadius: 22 },
  connectionBanner: { alignItems: 'center', alignSelf: 'center', backgroundColor: '#0A1A31', borderColor: '#244B79', borderRadius: 999, borderWidth: 1, flexDirection: 'row', gap: 8, paddingHorizontal: 13, paddingVertical: 8 },
  connectionText: { color: colors.blueLight, fontSize: 12, fontWeight: '800' },
  deliveryStatus: { color: colors.muted, fontSize: 12, fontWeight: '700', textAlign: 'center' },
  roundPlayers: { alignItems: 'center', gap: 9 },
  roundPlayersLabel: { color: colors.muted, fontSize: 10, fontWeight: '900', letterSpacing: 1.4 },
  roundPlayerList: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' },
  roundPlayerChip: { alignItems: 'center', backgroundColor: colors.surface, borderColor: colors.border, borderRadius: 999, borderWidth: 1, flexDirection: 'row', gap: 7, paddingHorizontal: 12, paddingVertical: 8 },
  roundPlayerChipStarter: { backgroundColor: '#0A1A31', borderColor: colors.blue },
  roundPlayerName: { color: '#E9F1FC', fontSize: 14, fontWeight: '800' },
  starterBadge: { alignItems: 'center', backgroundColor: colors.blue, borderRadius: 999, height: 20, justifyContent: 'center', width: 20 },
  starterBadgeText: { color: '#FFFFFF', fontSize: 11, fontWeight: '900' },
  settingsSummary: { alignItems: 'center', backgroundColor: '#07101D', borderColor: colors.border, borderRadius: 12, borderWidth: 1, flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 12 },
  settingsLabel: { color: colors.muted, fontSize: 10, fontWeight: '900', letterSpacing: 1.4 },
  settingsValue: { color: colors.blueLight, fontSize: 14, fontWeight: '900' },
  sectionTitle: { color: colors.text, fontSize: 21, fontWeight: '900' },
  smallMuted: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  playerHeading: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' },
  playerCount: { backgroundColor: '#10284B', borderRadius: 999, color: colors.blueLight, fontWeight: '900', minWidth: 31, paddingHorizontal: 9, paddingVertical: 5, textAlign: 'center' },
  playerList: { gap: 2 },
  playerRow: { alignItems: 'center', borderBottomColor: '#111F32', borderBottomWidth: 1, flexDirection: 'row', gap: 12, paddingVertical: 11 },
  avatar: { alignItems: 'center', backgroundColor: '#10294E', borderRadius: 999, height: 40, justifyContent: 'center', width: 40 },
  avatarText: { color: colors.blueLight, fontSize: 16, fontWeight: '900' },
  playerName: { color: '#E9F1FC', flex: 1, fontSize: 16, fontWeight: '700' },
  hostBadge: { color: colors.blueLight, fontSize: 9, fontWeight: '900', letterSpacing: 1.2 },
  kickButton: { backgroundColor: '#2A1118', borderColor: '#71303D', borderRadius: 9, borderWidth: 1, paddingHorizontal: 11, paddingVertical: 7 },
  kickButtonText: { color: '#FF9AAA', fontSize: 11, fontWeight: '900', letterSpacing: 0.4 },
  waitingBox: { alignItems: 'center', flexDirection: 'row', gap: 10, justifyContent: 'center', paddingVertical: 13 },
  waiting: { color: colors.muted, fontSize: 14 },
  gameIntro: { gap: 4 },
  roleCard: { alignItems: 'center', backgroundColor: '#07101E', borderColor: '#1C3A61', borderRadius: 24, borderWidth: 1, gap: 14, justifyContent: 'center', minHeight: 320, padding: 26 },
  roleCardRevealed: { backgroundColor: '#09182D', borderColor: colors.blue },
  roleKicker: { color: colors.blueLight, fontSize: 11, fontWeight: '900', letterSpacing: 1.8 },
  roleText: { color: '#FFFFFF', fontSize: 42, fontWeight: '900', textAlign: 'center' },
  otterText: { color: '#FFB83D', fontSize: 56, letterSpacing: 4 },
  roleHint: { color: '#9DADC3', fontSize: 15, lineHeight: 22, maxWidth: 330, textAlign: 'center' },
  tapAgain: { color: '#56708F', fontSize: 11, fontWeight: '800', marginTop: 8 },
  hiddenIcon: { color: colors.blueLight, fontSize: 72, fontWeight: '300' },
  hiddenTitle: { color: colors.text, fontSize: 24, fontWeight: '900' },
  listHeading: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' },
  wordGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  wordChip: { backgroundColor: colors.surfaceRaised, borderColor: '#1B304B', borderRadius: 999, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 8 },
  wordChipText: { color: '#BCCAE0', fontSize: 13, fontWeight: '700' },
});
