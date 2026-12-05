/**
 * البحث عن المنتج ومكوناته — ضمن ميزانية زمنية صارمة (أقل من حد الدوال على Netlify):
 * 1) Tavily: بحثان متوازيان مع محتوى الصفحات مباشرة (رسمي/عام + قواعد بيانات المكونات).
 * 2) استخراج حتمي لقوائم INCI من النص + مقاطع مركّزة حول المكونات والتعليمات.
 * 3) Gemini (النموذج السريع): مطابقة المنتج واستخراج التعليمات والقائمة — إن سمح الوقت.
 * 4) تحقق برمجي: لا يُقبل مكوّن أو رقم لا يظهر حرفياً في نص المصدر.
 */
import type { Config } from '@netlify/functions'
import { ApiError, domainOf, handle, readJson } from '../lib/http'
import { geminiJson, hasGemini } from '../lib/gemini'
import { INGREDIENT_DBS, PHARMACIES, RETAILERS, SCIENTIFIC, tavilyExtract, tavilySearch, type TavilyResult } from '../lib/tavily'
import { cleanIngredient, jaccard, looksOfficial, valueInSource, verifyList } from '../lib/verify'
import { focusText, headingMatch, parseInciBlocks } from '../lib/inci'
import { cacheKey, readCache, writeCache } from '../lib/cache'
import type { Research, SourceKind, SourceRef } from '../../src/lib/types'

const BUDGET_MS = 25_000 // حد Netlify الفعلي ~30 ثانية

interface Body {
  brand: string
  name: string
  productType?: string
  declaredConcentration?: string | null
  fresh?: boolean
}

interface Extracted {
  sources: { id: number; matchesProduct: boolean; isOfficialBrandSite: boolean }[]
  inciLists: { sourceId: number; versionLabel?: string; ingredients: string[] }[]
  directions?: { text: string; sourceId: number } | null
  concentrations?: { ingredient: string; value: string; sourceId: number }[]
  ph?: { value: string; sourceId: number } | null
  size?: string | null
  claims?: { text: string; sourceId: number }[]
  versionsNote?: string
  image?: { url: string; sourceId: number } | null
}

const SYSTEM = `أنت محللة بيانات مكونات مستحضرات التجميل. ستتلقين مقاطع من صفحات ويب حقيقية مرقمة عن منتج محدد.
استخرجي المعلومات المنشورة فقط دون أي إضافة من معرفتك.

- matchesProduct: هل الصفحة عن المنتج المطلوب نفسه (نفس العلامة ونفس المنتج)؟ تجاهلي اختلاف الإملاء البريطاني/الأمريكي (Moisturising = Moisturizing) واختلاف الحجم.
- isOfficialBrandSite: هل هي من الموقع الرسمي للعلامة؟
- inciLists: انسخي قائمة المكونات حرفياً بالترتيب كما وردت، عنصراً عنصراً، دون تصحيح أو إكمال. إن وُجدت قوائم لإصدارات مختلفة فافصليها مع versionLabel. لا تدرجي قائمة ناقصة.
- directions: طريقة الاستخدام كما وردت (مترجمة للعربية بأمانة) مع رقم المصدر، أو null.
- concentrations: النسب المعلنة صراحة فقط. ph: إن ذُكر صراحة فقط.
- claims: حتى 4 ادعاءات معلنة من الشركة بالعربية مع رقم المصدر.
- versionsNote: اختلافات القوائم بين المصادر بإيجاز، أو "".
- image: من روابط الصور المرفقة بمصدر مطابق، رابط يبدو أنه صورة عبوة المنتج، أو null.

أعيدي JSON فقط بالمفاتيح: sources, inciLists, directions, concentrations, ph, size, claims, versionsNote, image.`

function kindOf(domain: string, official: boolean): SourceKind {
  if (PHARMACIES.some((d) => domain.endsWith(d))) return 'pharmacy'
  if (official) return 'official'
  if (INGREDIENT_DBS.some((d) => domain.endsWith(d))) return 'database'
  if (SCIENTIFIC.some((d) => domain.endsWith(d))) return 'scientific'
  if (RETAILERS.some((d) => domain.endsWith(d))) return 'retailer'
  if (/reddit|quora|youtube|tiktok|instagram|pinterest|facebook/.test(domain)) return 'community'
  return 'other'
}
// الصيدليات المعتمدة (النهدي، الدواء) في المقدمة، ثم الموقع الرسمي
const RANK: Record<SourceKind, number> = { pharmacy: 0, package: 0, official: 1, database: 2, retailer: 3, scientific: 4, other: 5, community: 6 }
const imgUrl = (im: string | { url: string }) => (typeof im === 'string' ? im : im?.url)
/** Tavily قد يعيد الصور مصفوفة أو كائناً أو لا شيء — نطبعها دائماً إلى مصفوفة روابط */
const imgList = (v: unknown): string[] => (Array.isArray(v) ? v.map((x) => imgUrl(x as string)).filter((x): x is string => typeof x === 'string') : [])

export default handle(async (req) => {
  const t0 = Date.now()
  const left = () => BUDGET_MS - (Date.now() - t0)
  // GET ?brand=&name= للفحص السريع من المتصفح، وPOST من التطبيق
  const body: Body =
    req.method === 'GET'
      ? { brand: new URL(req.url).searchParams.get('brand') ?? '', name: new URL(req.url).searchParams.get('name') ?? '' }
      : await readJson<Body>(req)
  const brand = (body.brand ?? '').trim()
  const name = (body.name ?? '').trim()
  if (!name) throw new ApiError(400, 'NO_NAME', 'اسم المنتج مطلوب.')
  const full = `${brand} ${name}`.trim()

  // نتيجة محفوظة من بحث سابق (أي مستخدمة) — فورية
  const key = cacheKey(brand, name)
  if (!body.fresh) {
    const hit = await readCache<Research>('research', key, 30)
    if (hit?.inci?.length) return { ...hit, fromCache: true }
  }

  // 1) بحثان متوازيان مع محتوى الصفحات
  const [pharm, general, dbs] = await Promise.allSettled([
    tavilySearch({ query: `${full} ingredients مكونات`, depth: 'advanced', maxResults: 4, includeDomains: PHARMACIES, includeImages: true, includeRaw: 'markdown', timeoutMs: 11_000 }),
    tavilySearch({ query: `${full} ingredients`, depth: 'advanced', maxResults: 7, includeImages: true, includeRaw: 'markdown', timeoutMs: 11_000 }),
    tavilySearch({ query: `${full} ingredients`, depth: 'basic', maxResults: 4, includeDomains: INGREDIENT_DBS, includeRaw: 'markdown', timeoutMs: 9_000 }),
  ])
  if (pharm.status === 'rejected' && general.status === 'rejected' && dbs.status === 'rejected') throw general.reason

  const pool = new Map<string, TavilyResult>()
  for (const r of [
    ...(pharm.status === 'fulfilled' ? pharm.value.results : []),
    ...(general.status === 'fulfilled' ? general.value.results : []),
    ...(dbs.status === 'fulfilled' ? dbs.value.results : []),
  ])
    if (!pool.has(r.url)) pool.set(r.url, r)
  if (!pool.size) return emptyResearch(['لم تُعد خدمة البحث أي نتائج لهذا المنتج.'])

  let ranked = [...pool.values()]
    .map((r) => {
      const d = domainOf(r.url)
      const text = r.raw_content || r.content || ''
      return { r, d, text, kind: kindOf(d, looksOfficial(d, brand)), match: headingMatch(brand, name, r.title, r.url, text) }
    })
    .filter((x) => x.kind !== 'community')
    .sort((a, b) => Number(b.match >= 0.6) - Number(a.match >= 0.6) || RANK[a.kind] - RANK[b.kind] || b.match - a.match || (b.r.score ?? 0) - (a.r.score ?? 0))
    .slice(0, 7)

  // صفحات بلا محتوى كامل: استخراج سريع إن سمح الوقت
  const thin = ranked.filter((x) => x.text.length < 800).slice(0, 3)
  if (thin.length && left() > 16_000) {
    try {
      const ex = await tavilyExtract(thin.map((x) => x.r.url), true, Math.min(8000, left() - 12_000))
      for (const e of ex.results ?? []) {
        const x = ranked.find((y) => y.r.url === e.url)
        if (x && e.raw_content) {
          x.text = e.raw_content
          x.r.images = [...imgList(x.r.images), ...imgList(e.images)]
        }
      }
    } catch {
      /* نكمل بما لدينا */
    }
  }

  const docs = ranked.map((x, i) => ({
    id: i + 1,
    url: x.r.url,
    title: x.r.title,
    domain: x.d,
    kind: x.kind,
    match: x.match,
    text: x.text,
    focus: focusText(x.text),
    parsed: parseInciBlocks(x.text),
    images: imgList(x.r.images).slice(0, 6),
  }))
  ranked = []

  // 2) Gemini (إن توفر الوقت والمفتاح)
  let data: Extracted | null = null
  let aiNote: string | null = null
  if (hasGemini() && left() > 7000) {
    const prompt = `المنتج المطلوب: ${full}${body.productType ? ` (${body.productType})` : ''}${body.declaredConcentration ? ` — التركيز على العبوة: ${body.declaredConcentration}` : ''}

${docs.map((d) => `=== المصدر [${d.id}] — ${d.domain} — ${d.title}\nURL: ${d.url}\nصور: ${d.images.join(' | ') || 'لا يوجد'}\n---\n${d.focus}`).join('\n\n')}`
    try {
      data = (await geminiJson<Extracted>(SYSTEM, [{ text: prompt }], { tier: 'fast', timeoutMs: left() - 1500 })).data
    } catch (e) {
      aiNote = 'تعذّر إكمال التحليل الذكي للمصادر في الوقت المتاح؛ اعتمدنا على الاستخراج المباشر من النص.'
      console.warn('[research] gemini skipped', e instanceof Error ? e.message : e)
    }
  }

  const now = new Date().toISOString()
  const notes: string[] = []
  if (aiNote) notes.push(aiNote)

  // المطابقة: حكم Gemini إن وُجد، وإلا مطابقة العنوان
  const aiMatch = new Map((data?.sources ?? []).map((s) => [Number(s.id), s]))
  const isMatch = (d: (typeof docs)[number]) => {
    const s = aiMatch.get(d.id)
    if (s) return !!s.matchesProduct || d.match >= 0.85
    return d.match >= 0.6
  }
  for (const d of docs) {
    const s = aiMatch.get(d.id)
    if (d.kind !== 'official' && s?.isOfficialBrandSite && isMatch(d) && !RETAILERS.some((r) => d.domain.endsWith(r)) && !INGREDIENT_DBS.some((r) => d.domain.endsWith(r)))
      d.kind = 'official'
  }
  const matching = docs.filter(isMatch)

  // 3) قوائم INCI: من Gemini (بعد التحقق) + الاستخراج الحتمي
  type L = { doc: (typeof docs)[number]; label: string; inci: string[]; ok: boolean; via: 'ai' | 'parser' }
  const removedAll: string[] = []
  let checked = 0
  const lists: L[] = []
  for (const l of data?.inciLists ?? []) {
    const doc = docs.find((d) => d.id === Number(l.sourceId))
    if (!doc || !isMatch(doc)) continue
    const raw = (l.ingredients ?? []).map(cleanIngredient).filter(Boolean)
    checked += raw.length
    const { kept, removed } = verifyList(raw, doc.text)
    removedAll.push(...removed)
    if (kept.length) lists.push({ doc, label: l.versionLabel?.trim() || '', inci: kept, ok: kept.length >= 5 && kept.length / raw.length >= 0.8, via: 'ai' })
  }
  for (const doc of matching)
    for (const p of doc.parsed.slice(0, 2))
      if (!lists.some((l) => l.doc === doc && jaccard(l.inci, p) > 0.8)) lists.push({ doc, label: '', inci: p, ok: p.length >= 5, via: 'parser' })

  lists.sort((a, b) => Number(b.ok) - Number(a.ok) || RANK[a.doc.kind] - RANK[b.doc.kind] || Number(a.via === 'parser') - Number(b.via === 'parser') || b.inci.length - a.inci.length)
  const primary = lists.find((l) => l.ok) ?? null
  if (!primary) notes.push('لم نعثر على قائمة مكونات كاملة يمكن التحقق منها في الصفحات المطابقة لهذا المنتج.')
  if (removedAll.length) notes.push(`استُبعد ${removedAll.length} مكوّن لم يظهر حرفياً في نص المصدر (حماية من الأخطاء).`)

  const versions = lists
    .filter((l) => l.ok && primary && l !== primary && l.doc !== primary.doc && jaccard(l.inci, primary.inci) < 0.85)
    .slice(0, 3)
    .map((l) => ({
      label: l.label || `قائمة من ${l.doc.domain}`,
      inci: l.inci,
      sourceUrl: l.doc.url,
      note: `تطابق مع القائمة الأساسية بنسبة ${Math.round(jaccard(l.inci, primary!.inci) * 100)}%`,
    }))
  if (versions.length) notes.push('وُجدت قوائم مكونات مختلفة بين المصادر — قد تكون إصدارات أو أسواقاً مختلفة؛ عُرضت كل قائمة منفصلة ولم تُدمج.')
  if (data?.versionsNote) notes.push(String(data.versionsNote))

  const byId = (id: number) => docs.find((d) => d.id === Number(id))
  const matchedDoc = (id: number) => {
    const d = byId(id)
    return d && isMatch(d) ? d : undefined
  }

  const dd = data?.directions ? matchedDoc(data.directions.sourceId) : undefined
  const directions = dd && data?.directions?.text ? { text: String(data.directions.text), sourceUrl: dd.url } : null
  const concentrations = (data?.concentrations ?? [])
    .map((c) => ({ c, d: matchedDoc(c.sourceId) }))
    .filter(({ c, d }) => d && valueInSource(String(c.value), d.text))
    .map(({ c, d }) => ({ ingredient: String(c.ingredient), value: String(c.value), sourceUrl: d!.url }))
  const phDoc = data?.ph ? matchedDoc(data.ph.sourceId) : undefined
  const ph = phDoc && valueInSource(String(data!.ph!.value), phDoc.text) ? { value: String(data!.ph!.value), sourceUrl: phDoc.url } : null
  const claims = (data?.claims ?? [])
    .map((c) => ({ c, d: matchedDoc(c.sourceId) }))
    .filter(({ d }) => d)
    .slice(0, 4)
    .map(({ c, d }) => ({ text: String(c.text), sourceUrl: d!.url }))

  let imageUrl: string | null = null
  let imageSourceUrl: string | null = null
  const imgDoc = data?.image ? matchedDoc(data.image.sourceId) : undefined
  if (imgDoc && data?.image?.url && imgDoc.images.includes(data.image.url) && /^https:\/\//.test(data.image.url)) {
    imageUrl = data.image.url
    imageSourceUrl = imgDoc.url
  }

  const sources: SourceRef[] = matching.map((d) => ({ url: d.url, title: d.title, domain: d.domain, kind: d.kind, accessedAt: now }))
  if (!matching.length) notes.push('الصفحات التي وصلنا إليها لم تكن عن هذا المنتج تحديداً. جرّبي كتابة الاسم كما هو على العبوة.')
  else if (!sources.some((s) => s.kind === 'official' || s.kind === 'pharmacy')) notes.push('لم نصل إلى صفحة رسمية من العلامة التجارية لهذا المنتج؛ الاعتماد على مصادر ثانوية.')

  const research: Research = {
    inci: primary?.inci ?? null,
    inciSourceUrl: primary?.doc.url ?? null,
    inciVerified: !!primary,
    versions,
    concentrations,
    directions,
    ph,
    size: data?.size ? String(data.size) : null,
    claims,
    sources,
    notes,
    verification: { checked: checked || (primary?.inci.length ?? 0), removed: removedAll.slice(0, 30) },
    imageUrl,
    imageSourceUrl,
    fetchedAt: now,
  }
  if (research.inci?.length) await writeCache('research', key, research)
  console.log('[research]', full, { ms: Date.now() - t0, docs: docs.length, matching: matching.length, inci: research.inci?.length ?? 0, ai: !!data })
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

export const config: Config = { path: '/api/research', method: ['POST', 'GET'] }
