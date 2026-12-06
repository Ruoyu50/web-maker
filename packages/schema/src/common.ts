import { z } from 'zod';

export const IdSchema = z.string().min(1);
export type Id = z.infer<typeof IdSchema>;

/** A color is either a literal CSS color or a reference to a project color token. */
export const ColorValueSchema = z.union([z.string().min(1), z.object({ token: IdSchema })]);
export type ColorValue = z.infer<typeof ColorValueSchema>;

/** A font family is either a literal CSS family name or a reference to a project font token. */
export const FontValueSchema = z.union([z.string().min(1), z.object({ token: IdSchema })]);
export type FontValue = z.infer<typeof FontValueSchema>;

const ID_ALPHABET = '0123456789abcdefghijklmnopqrstuvwxyz';

/** Short random id (12 chars, base36). Uses crypto when available. */
export function createId(prefix = ''): string {
  const bytes = new Uint8Array(12);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  let id = '';
  for (const b of bytes) id += ID_ALPHABET[b % ID_ALPHABET.length];
  return prefix ? `${prefix}_${id}` : id;
}
