import { randomBytes } from 'crypto'

/**
 * A join code for a shared team.
 *
 * Not a slug and not derived from the team name: this is a **capability** — the
 * whole security model of the link is that it cannot be guessed — so it is
 * random, the same reasoning as the randomized upload filenames in
 * `Media/hooks.ts`. 16 base32-ish characters from 12 random bytes gives ~96 bits.
 *
 * Ambiguous characters are excluded because this code gets pasted into WhatsApp
 * and read aloud: `0/O` and `1/I/l` are the pairs people mistype.
 */
const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789'

export const generateJoinCode = (length = 16): string => {
  const bytes = randomBytes(length)
  let out = ''
  for (let i = 0; i < length; i += 1) out += ALPHABET[bytes[i]! % ALPHABET.length]
  return out
}
