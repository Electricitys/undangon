// Any setup scripts you might need go here

// Load .env files. `.env.local` holds the local secret + DB URI and takes
// precedence — dotenv never overrides already-set vars, so load it first.
import { config } from 'dotenv'

config({ path: '.env.local' })
config()
