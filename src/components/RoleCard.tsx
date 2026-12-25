import { useState, useEffect } from 'react';
import { AppState, Platform, View, Text, Pressable } from 'react-native';
import { styles } from '../theme/styles';
export function RoleCard({
  word,
  isOtter,
  selectedWordList,
}: {
  word: string;
  isOtter: boolean;
  selectedWordList: { name: string; words: readonly string[] };
}) {
  const [roleRevealed, setRoleRevealed] = useState(false);
  useEffect(() => {
    const hide = () => setRoleRevealed(false);
    const sub = AppState.addEventListener('change', hide);
    if (Platform.OS === 'web') {
      document.addEventListener('visibilitychange', hide);
      window.addEventListener('blur', hide);
    }
    return () => {
      sub.remove();
      if (Platform.OS === 'web') {
        document.removeEventListener('visibilitychange', hide);
        window.removeEventListener('blur', hide);
      }
    };
  }, []);
  return (
    <>
      <Pressable
        accessibilityRole="button"
        onPress={() => setRoleRevealed((value) => !value)}
        style={({ pressed }) => [
          styles.roleCard,
          roleRevealed && styles.roleCardRevealed,
          pressed && styles.pressed,
        ]}
      >
        {roleRevealed ? (
          <>
            <Text style={styles.roleKicker}>{isOtter ? 'YOUR ROLE' : 'YOUR SECRET WORD'}</Text>
            <Text style={[styles.roleText, isOtter && styles.otterText]}>
              {isOtter ? 'OTTER' : word}
            </Text>
            <Text style={styles.roleHint}>
              {isOtter
                ? 'You do not know the word. Stay undercover and figure it out.'
                : 'Ask subtle questions and uncover the otter.'}
            </Text>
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
          <View>
            <Text style={styles.sectionTitle}>Possible words</Text>
            <Text style={styles.smallMuted}>
              {selectedWordList.name} · {selectedWordList.words.length} words
            </Text>
          </View>
        </View>
        <View style={styles.wordGrid}>
          {selectedWordList.words.map((word) => (
            <View key={word} style={styles.wordChip}>
              <Text style={styles.wordChipText}>{word}</Text>
            </View>
          ))}
        </View>
      </View>
    </>
  );
}
