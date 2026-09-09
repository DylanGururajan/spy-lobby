export const WORD_LISTS = [
  {
    id: 'places',
    name: 'Places',
    description: 'Familiar locations with plenty to talk about.',
    words: ['Airport', 'Amusement Park', 'Aquarium', 'Bank', 'Beach', 'Casino', 'Circus', 'Coffee Shop', 'Concert', 'Cruise Ship', 'Hospital', 'Hotel', 'Library', 'Movie Theater', 'Museum', 'Police Station', 'Restaurant', 'Space Station', 'Supermarket', 'Zoo'],
  },
  {
    id: 'objects',
    name: 'Everyday Objects',
    description: 'Ordinary things that become suspicious fast.',
    words: ['Backpack', 'Bicycle', 'Blanket', 'Camera', 'Candle', 'Clock', 'Headphones', 'Key', 'Laptop', 'Mirror', 'Mug', 'Notebook', 'Pillow', 'Remote', 'Scissors', 'Shoes'],
  },
  {
    id: 'animals',
    name: 'Animals',
    description: 'Easy to learn and great for quick rounds.',
    words: ['Bear', 'Cat', 'Dolphin', 'Eagle', 'Elephant', 'Fox', 'Frog', 'Giraffe', 'Horse', 'Kangaroo', 'Lion', 'Octopus', 'Owl', 'Penguin', 'Shark', 'Wolf'],
  },
] as const;

export type WordListId = (typeof WORD_LISTS)[number]['id'];
export const DEFAULT_WORD_LIST_ID: WordListId = 'places';

export function getWordList(id: string | null | undefined) {
  return WORD_LISTS.find((wordList) => wordList.id === id) ?? WORD_LISTS[0];
}

export function chooseRandomWord(wordListId: string, random = Math.random) {
  const words = getWordList(wordListId).words;
  return words[Math.floor(random() * words.length)];
}
