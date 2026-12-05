/**
 * اقتراحات فورية أثناء الكتابة من Open Beauty Facts (قاعدة بيانات مفتوحة، لا تحتاج مفتاحاً).
 * الصور من القاعدة نفسها وتخص المنتج المعروض.
 */
import type { Config } from '@netlify/functions'
import { handle } from '../lib/http'
import type { Candidate } from '../../src/lib/types'

interface ObfProduct {
  code?: string
  product_name?: string
  product_name_en?: string
  brands?: string
  image_front_small_url?: string
  image_front_url?: string
  categories_tags?: string[]
  quantity?: string
}

const cache = new Map<string, { at: number; data: Candidate[] }>()

function guessType(tags: string[] = []): { type: string; category: Candidate['category'] } {
  const t = tags.join(' ')
  if (/foundation/.test(t)) return { type: 'كريم أساس', category: 'makeup' }
  if (/concealer/.test(t)) return { type: 'كونسيلر', category: 'makeup' }
  if (/primer/.test(t)) return { type: 'برايمر', category: 'makeup' }
  if (/powder/.test(t)) return { type: 'بودرة', category: 'makeup' }
  if (/make-?up|lipstick|mascara/.test(t)) return { type: 'مكياج', category: 'makeup' }
  if (/sun/.test(t)) return { type: 'واقي شمس', category: 'skincare' }
  if (/serum/.test(t)) return { type: 'سيروم', category: 'skincare' }
  if (/cleans/.test(t)) return { type: 'منظف', category: 'skincare' }
  if (/cream|moistur/.test(t)) return { type: 'مرطب', category: 'skincare' }
  return { type: '', category: 'skincare' }
}

export default handle(async (req) => {
  const q = (new URL(req.url).searchParams.get('q') ?? '').trim().slice(0, 80)
  if (q.length < 2) return { candidates: [] }
  const hit = cache.get(q.toLowerCase())
  if (hit && Date.now() - hit.at < 10 * 60_000) return { candidates: hit.data, source: 'Open Beauty Facts' }

  const url = new URL('https://world.openbeautyfacts.org/cgi/search.pl')
  url.searchParams.set('search_terms', q)
  url.searchParams.set('search_simple', '1')
  url.searchParams.set('action', 'process')
  url.searchParams.set('json', '1')
  url.searchParams.set('page_size', '10')
  url.searchParams.set('fields', 'code,product_name,product_name_en,brands,image_front_small_url,image_front_url,categories_tags,quantity')

  try {
    const res = await fetch(url, {
      headers: { 'user-agent': 'ProductLab/1.0 (beauty analysis app)' },
      signal: AbortSignal.timeout(8000),
    })
    if (!res.ok) return { candidates: [], degraded: true }
    const body = (await res.json()) as { products?: ObfProduct[] }
    const data: Candidate[] = (body.products ?? [])
      .filter((p) => (p.product_name || p.product_name_en) && p.brands)
      .map((p) => {
        const g = guessType(p.categories_tags)
        return {
          brand: (p.brands ?? '').split(',')[0].trim(),
          name: (p.product_name_en || p.product_name || '').trim(),
          productType: g.type,
          category: g.category,
          confidence: 0.6,
          size: p.quantity || null,
          imageUrl: p.image_front_url || p.image_front_small_url || null,
          imageSource: 'Open Beauty Facts',
          sourceUrl: p.code ? `https://world.openbeautyfacts.org/product/${p.code}` : null,
          barcode: p.code ?? null,
          origin: 'database' as const,
        }
      })
    cache.set(q.toLowerCase(), { at: Date.now(), data })
    return { candidates: data, source: 'Open Beauty Facts' }
  } catch {
    return { candidates: [], degraded: true }
  }
})

export const config: Config = { path: '/api/suggest', method: ['GET'] }
