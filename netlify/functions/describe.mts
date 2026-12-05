/**
 * البحث الموسّع والوصف التقريبي: يبحث في الإنترنت عبر Tavily ثم يستخرج مرشحين
 * من نتائج البحث فقط (كل مرشح مربوط بصفحة حقيقية). لا يُخترع منتج غير موجود في النتائج.
 */
import type { Config } from '@netlify/functions'
import { ApiError, clip, domainOf, handle, readJson } from '../lib/http'
import { geminiJson } from '../lib/gemini'
import { tavilySearch } from '../lib/tavily'
import type { Candidate } from '../../src/lib/types'

const SYSTEM = `أنت مساعدة متخصصة في تحديد منتجات التجميل والعناية بالبشرة.
ستتلقين وصفاً أو اسماً جزئياً من المستخدمة، ونتائج بحث حقيقية مرقمة.

المطلوب: تحديد المنتجات المحتملة (حتى 5) التي تطابق الوصف، اعتماداً على نتائج البحث فقط.
قواعد صارمة:
- كل مرشح يجب أن يكون مذكوراً صراحة في إحدى النتائج، واذكري رقمها في sourceId.
- لا تخترعي منتجات أو أسماء غير موجودة في النتائج.
- confidence (0-1) تعكس مدى تطابق المرشح مع وصف المستخدمة (اللون، شكل العبوة، النوع، العلامة).
- reason: جملة عربية قصيرة: لماذا يطابق أو ما الذي لم نتمكن من تأكيده.
- imageUrl: اختاري من قائمة الصور المرفقة بالنتيجة نفسها فقط صورة يبدو من رابطها أو وصفها أنها صورة المنتج نفسه؛ وإن لم تتأكدي فاجعليها null.
- brand و name بالإنجليزية كما في المصدر. productType بالعربية. category: skincare أو makeup.

أعيدي JSON فقط: {"candidates":[{"brand":"","name":"","productType":"","category":"skincare","confidence":0.0,"reason":"","sourceId":1,"imageUrl":null}],"note":""}`

export default handle(async (req) => {
  const body = await readJson<{ text: string; mode?: 'description' | 'name' }>(req)
  const text = (body.text ?? '').trim().slice(0, 300)
  if (text.length < 3) throw new ApiError(400, 'TOO_SHORT', 'اكتبي وصفاً أطول قليلاً.')

  const query =
    body.mode === 'description'
      ? `${text} skincare makeup product`
      : `${text} product`
  const t0 = Date.now()
  const search = await tavilySearch({ query, depth: 'advanced', maxResults: 8, includeImages: true, timeoutMs: 10_000 })
  const results = search.results ?? []
  if (!results.length) return { candidates: [], note: 'لم يُعثر على نتائج مطابقة.' }

  const block = results
    .map((r, i) => {
      const imgs = (Array.isArray(r.images) ? r.images : [])
        .map((im) => (typeof im === 'string' ? im : im?.url))
        .filter(Boolean)
        .slice(0, 5)
      return `[${i + 1}] ${r.title}\nURL: ${r.url}\n${clip(r.content, 700)}\nصور الصفحة: ${imgs.join(' | ') || 'لا يوجد'}`
    })
    .join('\n\n')

  const { data } = await geminiJson<{ candidates: (Partial<Candidate> & { sourceId?: number })[]; note?: string }>(SYSTEM, [
    { text: `${body.mode === 'description' ? 'وصف المستخدمة' : 'ما كتبته المستخدمة'}: «${text}»\n\nنتائج البحث:\n${block}` },
  ], { tier: 'fast', timeoutMs: 24_000 - (Date.now() - t0) })

  const candidates: Candidate[] = []
  for (const c of data.candidates ?? []) {
    const src = results[(Number(c.sourceId) || 0) - 1]
    if (!src || !(c.name || c.brand)) continue
    const pageImages = new Set((Array.isArray(src.images) ? src.images : []).map((im) => (typeof im === 'string' ? im : im?.url)))
    const img = c.imageUrl && pageImages.has(c.imageUrl) ? c.imageUrl : null
    candidates.push({
      brand: String(c.brand ?? '').trim(),
      name: String(c.name ?? '').trim(),
      productType: String(c.productType ?? '').trim(),
      category: (c.category === 'makeup' ? 'makeup' : 'skincare') as Candidate['category'],
      confidence: Math.max(0, Math.min(1, Number(c.confidence) || 0)),
      reason: c.reason ? String(c.reason) : undefined,
      imageUrl: img,
      imageSource: img ? domainOf(src.url) : null,
      sourceUrl: src.url,
      origin: body.mode === 'description' ? 'description' : 'search',
    })
  }
  candidates.sort((a, b) => b.confidence - a.confidence)
  return { candidates: candidates.slice(0, 5), note: data.note }
})

export const config: Config = { path: '/api/describe', method: ['POST'] }
