export const WORD_LISTS = [
  {
    id: 'places',
    name: 'Locations',
    description: 'Familiar locations with plenty to talk about.',
    words: ['Airport', 'Amusement Park', 'Aquarium', 'Bank', 'Beach', 'Casino', 'Circus',
      'Coffee Shop', 'Concert', 'Cruise Ship', 'Hospital', 'Hotel', 'Library',
      'Movie Theater', 'Museum', 'Police Station', 'Restaurant', 'Space Station',
      'Supermarket', 'Zoo', 'Art Gallery', 'Bakery', 'Barbershop', 'Bus Station', 'Campground',
      'Car Dealership', 'Castle', 'Cathedral', 'Clothing Store', 'Construction Site',
      'Courtroom', 'Dentist Office', 'Fire Station', 'Farm', 'Fishing Boat',
      'Florist', 'Funeral Home', 'Gas Station', 'Gym', 'Harbor',
      'High School', 'Jail', 'Laundromat', 'Military Base', 'Nightclub',
      'Office', 'Park', 'Pharmacy', 'Pirate Ship', 'Post Office',
      'Race Track', 'School Bus', 'Ski Resort', 'Stadium', 'Submarine',
      'Theater Backstage', 'Train Station', 'University', 'Wedding', 'Workshop'],
  },
  {
    id: 'objects',
    name: 'Spyfall Word List',
    description: 'Same word list Spyfall had',
    words: ['Airplane', 'Bank', 'Beach', 'Broadway Theater', 'Casino', 'Cathedral',
      'Circus Tent', 'Corporate Party', 'Crusader Army', 'Day Spa', 'Embassy',
      'Hospital', 'Hotel', 'Military Base', 'Movie Studio', 'Ocean Liner',
      'Passenger Train', 'Pirate Ship', 'Polar Station', 'Police Station',
      'Restaurant', 'School', 'Service Station', 'Space Station', 'Submarine',
      'Supermarket', 'Theater', 'University', 'World War II Squad'],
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
