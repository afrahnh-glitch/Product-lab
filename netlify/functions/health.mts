import type { Config } from '@netlify/functions'
import { hasGemini } from '../lib/gemini'
import { hasTavily } from '../lib/tavily'
import { handle } from '../lib/http'

/** يبيّن أي الخدمات مُعدّة دون كشف المفاتيح */
export default handle(async () => ({ gemini: hasGemini(), tavily: hasTavily(), time: new Date().toISOString() }))

export const config: Config = { path: '/api/health', method: ['GET'] }
