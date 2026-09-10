export const WORD_LISTS = [
  {
    id: 'places',
    name: 'Locations',
    description: 'Familiar locations with plenty to talk about.',
    words: ['Airport', 'Amusement Park', 'Aquarium', 'Art Gallery', 'Bakery', 'Bank', 'Barbershop',
      'Beach', 'Bus Station', 'Campground', 'Car Dealership', 'Casino', 'Castle',
      'Cathedral', 'Circus', 'Clothing Store', 'Coffee Shop', 'Concert',
      'Construction Site', 'Courtroom', 'Cruise Ship', 'Dentist Office', 'Farm',
      'Fire Station', 'Fishing Boat', 'Florist', 'Funeral Home', 'Gas Station',
      'Gym', 'Harbor', 'High School', 'Hospital', 'Hotel', 'Jail', 'Laundromat',
      'Library', 'Military Base', 'Movie Theater', 'Museum', 'Nightclub', 'Office',
      'Park', 'Pharmacy', 'Pirate Ship', 'Police Station', 'Post Office',
      'Race Track', 'Restaurant', 'School Bus', 'Ski Resort', 'Space Station',
      'Stadium', 'Submarine', 'Supermarket', 'Theater Backstage', 'Train Station',
      'University', 'Wedding', 'Workshop', 'Zoo'],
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
