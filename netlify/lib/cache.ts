/**
 * ذاكرة مشتركة للنتائج عبر Netlify Blobs: المنتج الذي بُحث عنه مرة يعود فوراً بعدها.
 * لا تُخزَّن إلا النتائج المفيدة (مثلاً قائمة مكونات موجودة) حتى تُعاد محاولة الفاشلة.
 */
import { getStore } from '@netlify/blobs'

const VERSION = 'v1'

export function cacheKey(...parts: string[]) {
  const norm = parts
    .join(' ')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/is(e|ing|er)/g, 'iz$1') // moisturising = moisturizing
    .replace(/[^a-z0-9؀-ۿ%.]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 300)
  return `${VERSION}/${norm}`
}

function store(name: string) {
  try {
    return getStore({ name, consistency: 'eventual' })
  } catch {
    return null // خارج Netlify (اختبارات محلية)
  }
}

export async function readCache<T>(name: string, key: string, maxAgeDays: number): Promise<T | null> {
  const s = store(name)
  if (!s) return null
  try {
    const entry = await s.getWithMetadata(key, { type: 'json' })
    if (entry === null) return null
    const at = Number((entry.metadata as { at?: number })?.at ?? 0)
    if (Date.now() - at > maxAgeDays * 86_400_000) return null
    return entry.data as T
  } catch (e) {
    console.warn('[cache] read failed', name, e instanceof Error ? e.message : e)
    return null
  }
}

export async function writeCache(name: string, key: string, value: unknown) {
  const s = store(name)
  if (!s) return
  try {
    await s.setJSON(key, value, { metadata: { at: Date.now() } })
  } catch (e) {
    console.warn('[cache] write failed', name, e instanceof Error ? e.message : e)
  }
}
