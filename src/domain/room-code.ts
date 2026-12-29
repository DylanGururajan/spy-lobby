export const ROOM_CODE_LENGTH = 4;
export const isRoomCode = (code: string) => /^[A-Z0-9]{4}$/.test(code);
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export function generateRoomCode(random = Math.random) {
  return Array.from(
    { length: ROOM_CODE_LENGTH },
    () => ALPHABET[Math.floor(random() * ALPHABET.length)],
  ).join('');
}
