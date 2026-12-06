import { z } from 'zod';

export const IdSchema = z.string().min(1);
export type Id = z.infer<typeof IdSchema>;

/** Any CSS color; the editor writes #rrggbb. */
export const ColorSchema = z.string().min(1);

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
