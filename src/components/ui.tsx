import { StatusBar } from 'expo-status-bar';
import type { ReactNode } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { styles } from '../theme/styles';
import { WORD_LISTS } from '../domain/locations';
import type { Connection } from '../hooks/useLobby';
export function Screen({
  children,
  alignTop = false,
}: {
  children: ReactNode;
  alignTop?: boolean;
}) {
  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar style="light" />
      <View pointerEvents="none" style={styles.glow} />
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.flex}
      >
        <ScrollView
          contentContainerStyle={[styles.screen, alignTop && styles.screenTop]}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.content}>{children}</View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export function PageHeading({
  eyebrow,
  title,
  subtitle,
}: {
  eyebrow: string;
  title: string;
  subtitle?: string;
}) {
  return (
    <View style={styles.pageHeading}>
      <Text style={styles.eyebrow}>{eyebrow}</Text>
      <Text style={styles.pageTitle}>{title}</Text>
      {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
    </View>
  );
}

export function RoomCodeHeader({ code, shareHint = false }: { code: string; shareHint?: boolean }) {
  return (
    <View style={styles.roomHeader}>
      <Text style={styles.eyebrow}>LOBBY CODE</Text>
      <Text selectable style={styles.roomCode}>
        {code}
      </Text>
      {shareHint ? <Text style={styles.subtitle}>Share this code with your friends.</Text> : null}
    </View>
  );
}

export function ConnectionStatus({ state }: { state: Connection }) {
  if (state === 'live') return null;
  const label =
    state === 'offline'
      ? 'Offline — waiting for a connection'
      : state === 'connecting'
        ? 'Connecting to lobby…'
        : 'Reconnecting to lobby…';
  return (
    <View style={styles.connectionBanner}>
      <ActivityIndicator color="#64A7FF" size="small" />
      <Text style={styles.connectionText}>{label}</Text>
    </View>
  );
}

export function RoundPlayers({
  players,
  startingPlayerId,
}: {
  players: { id: string; name: string }[];
  startingPlayerId: string | null;
}) {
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
              {startsQuestioning ? (
                <View style={styles.starterBadge}>
                  <Text style={styles.starterBadgeText}>s</Text>
                </View>
              ) : null}
            </View>
          );
        })}
      </View>
    </View>
  );
}

export function NameInput({ name, setName }: { name: string; setName: (value: string) => void }) {
  return (
    <TextInput
      autoCapitalize="words"
      maxLength={24}
      onChangeText={setName}
      placeholder="e.g. Delon"
      placeholderTextColor="#526078"
      style={styles.input}
      value={name}
    />
  );
}

export function FieldLabel({ children }: { children: ReactNode }) {
  return <Text style={styles.label}>{children}</Text>;
}

export function WordListPicker({
  selectedId,
  onSelect,
}: {
  selectedId: string;
  onSelect: (id: (typeof WORD_LISTS)[number]['id']) => void;
}) {
  return (
    <View style={styles.wordListPicker}>
      {WORD_LISTS.map((wordList) => {
        const selected = wordList.id === selectedId;
        return (
          <Pressable
            accessibilityRole="radio"
            accessibilityState={{ checked: selected }}
            key={wordList.id}
            onPress={() => onSelect(wordList.id)}
            style={({ pressed }) => [
              styles.wordListOption,
              selected && styles.wordListOptionSelected,
              pressed && styles.pressed,
            ]}
          >
            <View style={styles.wordListCopy}>
              <Text style={[styles.wordListName, selected && styles.wordListNameSelected]}>
                {wordList.name}
              </Text>
              <Text style={styles.wordListDescription}>{wordList.description}</Text>
              <Text style={styles.wordListMeta}>{wordList.words.length} WORDS</Text>
            </View>
            <View style={[styles.radio, selected && styles.radioSelected]}>
              {selected ? <View style={styles.radioDot} /> : null}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

type ButtonProps = { label: string; onPress: () => void; disabled?: boolean };

export function PrimaryButton({ label, onPress, disabled = false }: ButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.primaryButton,
        disabled && styles.disabled,
        pressed && styles.pressed,
      ]}
    >
      <Text style={styles.primaryButtonText}>{label}</Text>
      <Text style={styles.buttonArrow}>→</Text>
    </Pressable>
  );
}

export function SecondaryButton({ label, onPress, disabled = false }: ButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.secondaryButton,
        disabled && styles.disabled,
        pressed && styles.pressed,
      ]}
    >
      <Text style={styles.secondaryButtonText}>{label}</Text>
    </Pressable>
  );
}

export function TextButton({ label, onPress }: ButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.textButton, pressed && styles.pressed]}
    >
      <Text style={styles.textButtonText}>{label}</Text>
    </Pressable>
  );
}

export function BackButton({ onPress, label = 'Back' }: { onPress: () => void; label?: string }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.backButton, pressed && styles.pressed]}
    >
      <Text style={styles.backArrow}>←</Text>
      <Text style={styles.backText}>{label}</Text>
    </Pressable>
  );
}
