import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { siteOrigin } from '../../shared/utils/public-site.ts'
import { privatePageRule } from '../../shared/utils/search-indexing.ts'

export function readNuxtConfig() {
  // Exercise the actual config data with known pure helpers, without Nuxt or .env.
  // New runtime dependencies must be supplied explicitly; do not inherit secrets.
  const source = readFileSync(new URL('../../nuxt.config.ts', import.meta.url), 'utf8')
    .replace(/^import .*$/gm, '')
    .replace('export default defineNuxtConfig', 'globalThis.config = defineNuxtConfig')
  const context = {
    siteOrigin,
    privatePageRule,
    process: { env: { NODE_ENV: 'production' } },
    defineNuxtConfig: config => config
  }
  runInNewContext(source, context)
  return context.config
}
