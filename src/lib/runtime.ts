/**
 * التطبيق يعمل في بيئتين بنفس الكود:
 * - claude: صفحة داخل Claude — الذكاء الاصطناعي والتخزين عبر قدرات Claude، والشبكة الخارجية محجوبة.
 * - web: موقع مستقل (Netlify) — دوال خلفية مع Gemini وTavily.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */

type ClaudeRuntime = { use: (name: string) => Promise<any> }

export const claudeRuntime: ClaudeRuntime | null =
  typeof window !== 'undefined' && (window as any).claude && typeof (window as any).claude.use === 'function' ? ((window as any).claude as ClaudeRuntime) : null

export const MODE: 'claude' | 'web' = claudeRuntime ? 'claude' : 'web'
export const IN_CLAUDE = MODE === 'claude'

const memo = new Map<string, Promise<any>>()
export function useCapability<T = any>(name: string): Promise<T | null> {
  if (!claudeRuntime) return Promise.resolve(null)
  if (!memo.has(name)) memo.set(name, claudeRuntime.use(name).catch(() => null))
  return memo.get(name)!
}
