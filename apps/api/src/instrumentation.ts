import { envConfigure } from '@/env'

export function register() {
  console.log(`[APP] Version: ${process.env.NEXT_PUBLIC_APP_VERSION}`);
  envConfigure()
}
