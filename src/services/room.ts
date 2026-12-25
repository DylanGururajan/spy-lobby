import { Timestamp } from 'firebase/firestore';
import { z } from 'zod';
import { settingsSchema } from '../domain/round';

export const lifetime = 6 * 3600_000;
export const grace = 180_000;
export const playerSchema = z.object({
  name: z.string().trim().min(2).max(24),
  joined: z.number(),
  seen: z.instanceof(Timestamp),
  ack: z.number().int(),
  vote: z.string().nullable(),
});
const schema = z
  .object({
    host: z.string(),
    expiresAt: z.instanceof(Timestamp),
    settings: settingsSchema,
    players: z.record(z.string(), playerSchema),
    phase: z.enum(['lobby', 'playing', 'results']),
    round: z.number().int().nonnegative(),
    started: z.instanceof(Timestamp),
    spies: z.array(z.string()),
    names: z.record(z.string(), z.string()),
    word: z.string(),
    starter: z.string(),
    recent: z.array(z.string()),
  })
  .refine((r) => !!r.players[r.host] && (r.phase === 'lobby' || (r.spies.length > 0 && !!r.word)));
export type Room = z.infer<typeof schema>;
export type Session = { code: string; id: string };
export function decode(data: unknown) {
  const result = schema.safeParse(data);
  if (!result.success) throw new Error('This lobby is invalid. Please create a new room.');
  return result.data;
}
export function roster(room: Room) {
  return Object.entries(room.players)
    .map(([id, p]) => ({ ...p, id }))
    .sort((a, b) => a.joined - b.joined || a.id.localeCompare(b.id));
}
export function stale(room: Room, id: string, now = Date.now()) {
  return now - room.players[id].seen.toMillis() >= grace;
}
export function successor(room: Room) {
  const others = roster(room).filter((p) => p.id !== room.host);
  return (others.find((p) => !stale(room, p.id)) ?? others[0])?.id;
}
