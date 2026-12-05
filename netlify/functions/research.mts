/**
 * البحث عن المنتج ومكوناته:
 * 1) Tavily: بحث عام (أولوية للموقع الرسمي) + بحث في قواعد بيانات المكونات.
 * 2) Tavily Extract: سحب نص الصفحات الأهم.
 * 3) Gemini: استخراج INCI والتعليمات من النصوص فقط.
 * 4) تحقق برمجي: حذف أي مكوّن أو قيمة لا تظهر في نص المصدر.
 */
import type { Config } from '@netlify/functions'
import { ApiError, clip, domainOf, handle, readJson } from '../lib/http'
import { geminiJson } from '../lib/gemini'
import { INGREDIENT_DBS, RETAILERS, SCIENTIFIC, tavilyExtract, tavilySearch, type TavilyResult } from '../lib/tavily'
import { cleanIngredient, jaccard, looksOfficial, valueInSource, verifyList } from '../lib/verify'
import type { Research, SourceKind, SourceRef } from '../../src/lib/types'

interface Body {
  brand: string
  name: string
  productType?: string
  declaredConcentration?: string | null
}

interface Extracted {
  sources: { id: number; matchesProduct: boolean; isOfficialBrandSite: boolean; mismatchReason?: string }[]
  inciLists: { sourceId: number; versionLabel?: string; ingredients: string[] }[]
  directions?: { text: string; sourceId: number } | null
  concentrations?: { ingredient: string; value: string; sourceId: number }[]
  ph?: { value: string; sourceId: number } | null
  size?: string | null
  claims?: { text: string; sourceId: number }[]
  versionsNote?: string
  image?: { url: string; sourceId: number } | null
}

const SYSTEM = `أنت محللة بيانات مكونات مستحضرات التجميل. ستتلقين نصوص صفحات ويب حقيقية مرقمة عن منتج محدد.
مهمتك استخراج المعلومات المنشورة فقط، دون أي إضافة من معرفتك.

قواعد صارمة:
- matchesProduct: هل الصفحة تخص المنتج المطلوب تحديداً (نفس العلامة ونفس المنتج، لا منتجاً مشابهاً من نفس العلامة)؟
- isOfficialBrandSite: هل الصفحة من الموقع الرسمي للعلامة التجارية؟
- inciLists: انسخي قائمة المكونات INCI حرفياً بالترتيب كما وردت في كل صفحة مطابقة، عنصراً عنصراً. لا تصححي ولا تكملي ولا تترجمي.
  إن احتوت الصفحة على أكثر من قائمة (إصدارات مختلفة، أحجام، دول، تركيبة جديدة/قديمة) فأعيدي كل قائمة منفصلة مع versionLabel يصف الفرق كما ورد.
  إن لم تكن القائمة كاملة في الصفحة فلا تُدرجيها.
- directions: طريقة الاستخدام كما وردت (مترجمة للعربية بأمانة) مع رقم المصدر، أو null.
- concentrations: فقط النسب المعلنة صراحة في النص (مثل "Niacinamide 10%").
- ph: فقط إن ذُكر صراحة.
- claims: حتى 5 ادعاءات معلنة من الشركة (بالعربية) مع رقم المصدر.
- versionsNote: إن وُجدت اختلافات بين القوائم في المصادر اشرحيها بإيجاز بالعربية، وإلا "".
- image: من روابط الصور المرفقة بالمصدر الرسمي أو قاعدة بيانات، اختاري رابطاً يبدو أنه صورة عبوة المنتج نفسه (packshot)، وإلا null.

أعيدي JSON فقط بالمفاتيح: sources, inciLists, directions, concentrations, ph, size, claims, versionsNote, image.`

function kindOf(domain: string, official: boolean): SourceKind {
  if (official) return 'official'
  if (INGREDIENT_DBS.some((d) => domain.endsWith(d))) return 'database'
  if (SCIENTIFIC.some((d) => domain.endsWith(d))) return 'scientific'
  if (RETAILERS.some((d) => domain.endsWith(d))) return 'retailer'
  if (/reddit|quora|youtube|tiktok|instagram|pinterest|facebook/.test(domain)) return 'community'
  return 'other'
}

const RANK: Record<SourceKind, number> = { official: 0, database: 1, retailer: 2, scientific: 3, other: 4, community: 5 }

export default handle(async (req) => {
  const body = await readJson<Body>(req)
  const brand = (body.brand ?? '').trim()
  const name = (body.name ?? '').trim()
  if (!name) throw new ApiError(400, 'NO_NAME', 'اسم المنتج مطلوب.')
  const full = `${brand} ${name}`.trim()

  const [general, dbs] = await Promise.allSettled([
    tavilySearch({ query: `${full} ingredients official`, depth: 'advanced', maxResults: 8, includeImages: true }),
    tavilySearch({ query: `${full} ingredients`, depth: 'basic', maxResults: 5, includeDomains: INGREDIENT_DBS }),
  ])
  if (general.status === 'rejected' && dbs.status === 'rejected') throw general.reason

  const pool = new Map<string, TavilyResult>()
  for (const r of [
    ...(general.status === 'fulfilled' ? general.value.results : []),
    ...(dbs.status === 'fulfilled' ? dbs.value.results : []),
  ]) {
    if (!pool.has(r.url)) pool.set(r.url, r)
  }
  if (!pool.size) {
    return emptyResearch(['لم تُعد خدمة البحث أي نتائج لهذا المنتج.'])
  }

  const ranked = [...pool.values()]
    .map((r) => {
      const d = domainOf(r.url)
      return { r, d, kind: kindOf(d, looksOfficial(d, brand)) }
    })
    .filter((x) => x.kind !== 'community')
    .sort((a, b) => RANK[a.kind] - RANK[b.kind] || (b.r.score ?? 0) - (a.r.score ?? 0))

  const toExtract = ranked.slice(0, 4)
  let extracted: { url: string; raw_content: string; images?: string[] }[] = []
  try {
    extracted = (await tavilyExtract(toExtract.map((x) => x.r.url), true)).results ?? []
  } catch (e) {
    console.warn('[extract] failed, falling back to snippets', e)
  }

  const docs = toExtract.map((x, i) => {
    const ex = extracted.find((e) => e.url === x.r.url)
    const text = ex?.raw_content || x.r.raw_content || x.r.content || ''
    const imgs = [...(ex?.images ?? []), ...(x.r.images ?? []).map((im) => (typeof im === 'string' ? im : im.url))].slice(0, 8)
    return { id: i + 1, url: x.r.url, title: x.r.title, domain: x.d, kind: x.kind, text: clip(text, 14_000), images: imgs }
  })

  const prompt = `المنتج المطلوب: ${full}${body.productType ? ` (${body.productType})` : ''}${body.declaredConcentration ? ` — التركيز المطبوع على العبوة: ${body.declaredConcentration}` : ''}

${docs
  .map((d) => `=== المصدر [${d.id}] — ${d.domain} — ${d.title}\nURL: ${d.url}\nصور: ${d.images.join(' | ') || 'لا يوجد'}\n---\n${d.text}`)
  .join('\n\n')}`

  const { data } = await geminiJson<Extracted>(SYSTEM, [{ text: prompt }])
  const now = new Date().toISOString()
  const notes: string[] = []

  const matching = new Set((data.sources ?? []).filter((s) => s.matchesProduct).map((s) => Number(s.id)))
  const officialByModel = new Set((data.sources ?? []).filter((s) => s.isOfficialBrandSite).map((s) => Number(s.id)))
  for (const d of docs) {
    if (d.kind !== 'official' && officialByModel.has(d.id) && !RETAILERS.some((r) => d.domain.endsWith(r)) && !INGREDIENT_DBS.some((r) => d.domain.endsWith(r)))
      d.kind = 'official'
  }

  // التحقق من قوائم المكونات
  const removedAll: string[] = []
  let checked = 0
  const verifiedLists = (data.inciLists ?? [])
    .map((l) => {
      const doc = docs.find((d) => d.id === Number(l.sourceId))
      if (!doc || !matching.has(doc.id)) return null
      const raw = (l.ingredients ?? []).map(cleanIngredient).filter(Boolean)
      checked += raw.length
      const { kept, removed } = verifyList(raw, doc.text)
      removedAll.push(...removed)
      const ratio = raw.length ? kept.length / raw.length : 0
      return { doc, label: l.versionLabel?.trim() || '', inci: kept, ok: kept.length >= 3 && ratio >= 0.85, removed }
    })
    .filter((x): x is NonNullable<typeof x> => !!x && x.inci.length > 0)
    .sort((a, b) => Number(b.ok) - Number(a.ok) || RANK[a.doc.kind] - RANK[b.doc.kind])

  const primary = verifiedLists.find((l) => l.ok) ?? null
  if (!primary) notes.push('لم نعثر على قائمة مكونات كاملة يمكن التحقق منها من المصادر المتاحة.')
  if (removedAll.length) notes.push(`استُبعد ${removedAll.length} مكوّن لم يظهر حرفياً في نص المصدر (حماية من الأخطاء).`)

  // الإصدارات المختلفة: قوائم لا تتطابق مع الأساسية
  const versions = verifiedLists
    .filter((l) => l.ok && l !== primary)
    .filter((l) => !primary || jaccard(l.inci, primary.inci) < 0.9 || (l.label && l.label !== primary.label))
    .map((l) => ({
      label: l.label || `قائمة من ${l.doc.domain}`,
      inci: l.inci,
      sourceUrl: l.doc.url,
      note: primary ? `تطابق مع القائمة الأساسية بنسبة ${Math.round(jaccard(l.inci, primary.inci) * 100)}%` : undefined,
    }))
  if (versions.length) notes.push('وُجدت قوائم مكونات مختلفة في المصادر — قد تكون إصدارات أو تركيبات مختلفة؛ عُرضت كل قائمة منفصلة.')
  if (data.versionsNote) notes.push(String(data.versionsNote))

  const docById = (id: number) => docs.find((d) => d.id === Number(id))

  const directions =
    data.directions && docById(data.directions.sourceId) && matching.has(Number(data.directions.sourceId))
      ? { text: String(data.directions.text), sourceUrl: docById(data.directions.sourceId)!.url }
      : null

  const concentrations = (data.concentrations ?? [])
    .filter((c) => {
      const d = docById(c.sourceId)
      return d && matching.has(d.id) && valueInSource(String(c.value), d.text)
    })
    .map((c) => ({ ingredient: String(c.ingredient), value: String(c.value), sourceUrl: docById(c.sourceId)!.url }))

  const ph =
    data.ph && docById(data.ph.sourceId) && valueInSource(String(data.ph.value), docById(data.ph.sourceId)!.text)
      ? { value: String(data.ph.value), sourceUrl: docById(data.ph.sourceId)!.url }
      : null

  const claims = (data.claims ?? [])
    .filter((c) => docById(c.sourceId) && matching.has(Number(c.sourceId)))
    .slice(0, 5)
    .map((c) => ({ text: String(c.text), sourceUrl: docById(c.sourceId)!.url }))

  let imageUrl: string | null = null
  let imageSourceUrl: string | null = null
  if (data.image?.url) {
    const d = docById(data.image.sourceId)
    if (d && matching.has(d.id) && d.images.includes(data.image.url) && /^https:\/\//.test(data.image.url)) {
      imageUrl = data.image.url
      imageSourceUrl = d.url
    }
  }

  const usedIds = new Set<number>([...matching])
  const sources: SourceRef[] = docs
    .filter((d) => usedIds.has(d.id))
    .map((d) => ({ url: d.url, title: d.title, domain: d.domain, kind: d.kind, accessedAt: now }))
  if (!sources.some((s) => s.kind === 'official')) notes.push('لم نصل إلى صفحة رسمية من العلامة التجارية لهذا المنتج؛ الاعتماد على مصادر ثانوية.')
  if (!matching.size) notes.push('النتائج التي وصلنا إليها لم تكن عن هذا المنتج تحديداً.')

  const research: Research = {
    inci: primary?.inci ?? null,
    inciSourceUrl: primary?.doc.url ?? null,
    inciVerified: !!primary,
    versions,
    concentrations,
    directions,
    ph,
    size: data.size ? String(data.size) : null,
    claims,
    sources,
    notes,
    verification: { checked, removed: removedAll.slice(0, 30) },
    imageUrl,
    imageSourceUrl,
    fetchedAt: now,
  }
  return research
})

function emptyResearch(notes: string[]): Research {
  return {
    inci: null,
    inciVerified: false,
    versions: [],
    concentrations: [],
    directions: null,
    ph: null,
    claims: [],
    sources: [],
    notes,
    verification: { checked: 0, removed: [] },
    fetchedAt: new Date().toISOString(),
  }
}

export const config: Config = { path: '/api/research', method: ['POST'] }
