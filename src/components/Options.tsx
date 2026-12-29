import { useState } from 'react';
import { TextInput, Text, View, Pressable } from 'react-native';
import { parsePack, type Settings } from '../domain/round';
import { styles, colors } from '../theme/styles';
import { FieldLabel, SecondaryButton, WordListPicker } from './ui';

function Choices({
  items,
  value,
  onSelect,
}: {
  items: number[];
  value: number;
  onSelect: (n: number) => void;
}) {
  return (
    <View style={styles.wordGrid}>
      {items.map((n) => (
        <Pressable
          accessibilityRole="radio"
          accessibilityState={{ checked: value === n }}
          key={n}
          onPress={() => onSelect(n)}
          style={[styles.wordChip, value === n && { backgroundColor: colors.blue }]}
        >
          <Text style={styles.wordChipText}>{n || 'Off'}</Text>
        </Pressable>
      ))}
    </View>
  );
}
export function Options({ value, change }: { value: Settings; change: (s: Settings) => void }) {
  const [draft, setDraft] = useState(value.custom.join(', '));
  const [addingWords, setAddingWords] = useState(value.custom.length > 0);
  const patch = (p: Partial<Settings>) => change({ ...value, ...p });
  return (
    <>
      <FieldLabel>Word pack</FieldLabel>
      <WordListPicker
        selectedId={value.wordListId}
        onSelect={(wordListId) => patch({ wordListId })}
      />
      {addingWords ? (
        <>
          <FieldLabel>Custom · {value.custom.length} words</FieldLabel>
          <Text style={styles.smallMuted}>
            Add up to 80 words to the selected pack, separated by commas or new lines. Up to 40
            characters each.
          </Text>
          <TextInput
            multiline
            style={[styles.input, { height: 120 }]}
            value={draft}
            placeholder="Comet, Moon, Saturn"
            placeholderTextColor={colors.muted}
            onChangeText={(text) => {
              setDraft(text);
              patch({ custom: parsePack(text) });
            }}
          />
        </>
      ) : (
        <SecondaryButton label="Add custom words" onPress={() => setAddingWords(true)} />
      )}
      <FieldLabel>Otters</FieldLabel>
      <Choices items={[1, 2, 3]} value={value.otters} onSelect={(otters) => patch({ otters })} />
      <FieldLabel>Timer · minutes</FieldLabel>
      <Choices
        items={[0, 3, 5, 8, 10, 15]}
        value={value.minutes}
        onSelect={(minutes) => patch({ minutes })}
      />
    </>
  );
}
