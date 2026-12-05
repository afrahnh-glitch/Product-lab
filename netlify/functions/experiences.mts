/**
 * تجارب المستخدمين: بحث في Reddit والمراجعات المنشورة (عربي وإنجليزي)، ثم تلخيص
 * ما يتكرر فعلاً في النصوص. كل نقطة مربوطة بمصادرها، ولا تُكتب أي تجربة من خارج النصوص.
 */
import type { Config } from '@netlify/functions'
import { ApiError, clip, domainOf, handle, readJson } from '../lib/http'
import { geminiJson } from '../lib/gemini'
import { RETAILERS, tavilySearch, type TavilyResult } from '../lib/tavily'
import { cacheKey, readCache, writeCache } from '../lib/cache'
import { headingMatch } from '../lib/inci'
import type { Experiences, ExperienceTheme } from '../../src/lib/types'

const BUDGET_MS = 25_000

const SYSTEM = `أنت محللة آراء مستخدمات منتجات العناية بالبشرة والمكياج. ستتلقين نصوصاً حقيقية مرقمة (منشورات Reddit، مراجعات، مدونات) عن منتج محدد.
المطلوب تلخيص ما يتكرر فعلاً في هذه النصوص فقط.

قواعد صارمة:
- استخدمي فقط ما ورد في النصوص. لا تضيفي تجارب أو آراء من معرفتك.
- تجاهلي النصوص التي لا تتحدث عن هذا المنتج تحديداً، والإعلانات ووصف الشركة التسويقي.
- اكتبي بالعربية وبصياغتك (لا تقتبسي حرفياً)، بصيغة مثل «تذكر عدة مستخدمات أن…».
- كل نقطة (theme) يجب أن تذكر أرقام المصادر التي وردت فيها في sourceIds. لا تجمعي نقطة وردت في مصدر واحد مع صياغة توحي بالإجماع.
- tone: positive أو negative أو mixed. skinTypes: أنواع البشرة المذكورة صراحة مع التجربة (دهنية، جافة، مختلطة، حساسة، معرضة لحب الشباب) أو [].
- 3 إلى 8 نقاط مرتبة حسب عدد المصادر. summary: جملتان تلخصان الاتجاه العام بحذر.
- caveats: ملاحظات مثل قلة عدد المصادر، أو اختلاف الإصدارات، أو أن المراجعات من خارج المنطقة.

أعيدي JSON فقط:
{"summary":"","themes":[{"text":"","tone":"positive","skinTypes":[],"sourceIds":[1]}],"usedSourceIds":[1],"caveats":[""]}`

export default handle(async (req) => {
  const t0 = Date.now()
  const left = () => BUDGET_MS - (Date.now() - t0)
  const body =
    req.method === 'GET'
      ? { brand: new URL(req.url).searchParams.get('brand') ?? '', name: new URL(req.url).searchParams.get('name') ?? '', fresh: false }
      : await readJson<{ brand: string; name: string; fresh?: boolean }>(req)
  const brand = (body.brand ?? '').trim()
  const name = (body.name ?? '').trim()
  if (!name) throw new ApiError(400, 'NO_NAME', 'اسم المنتج مطلوب.')
  const full = `${brand} ${name}`.trim()

  const key = cacheKey(brand, name)
  if (!body.fresh) {
    const hit = await readCache<Experiences>('experiences', key, 14)
    if (hit) return { ...hit, fromCache: true }
  }

  const searches = await Promise.allSettled([
    tavilySearch({ query: `${full} review experience`, depth: 'advanced', maxResults: 6, includeDomains: ['reddit.com'], includeRaw: 'markdown', timeoutMs: 10_000 }),
    tavilySearch({ query: `${full} honest review worth it`, depth: 'basic', maxResults: 6, includeRaw: 'markdown', timeoutMs: 9_000 }),
    tavilySearch({ query: `${full} تجربتي رأيي`, depth: 'basic', maxResults: 4, includeRaw: 'markdown', timeoutMs: 9_000 }),
  ])
  if (searches.every((s) => s.status === 'rejected')) throw (searches[0] as PromiseRejectedResult).reason

  const pool = new Map<string, TavilyResult>()
  for (const s of searches) if (s.status === 'fulfilled') for (const r of s.value.results) if (!pool.has(r.url)) pool.set(r.url, r)

  const docs = [...pool.values()]
    .map((r) => ({ r, d: domainOf(r.url), text: r.raw_content || r.content || '' }))
    // نستبعد صفحات البيع وصفحة الشركة الرسمية (وصف تسويقي) ونبقي ما يتحدث عن المنتج
    .filter((x) => !RETAILERS.some((d) => x.d.endsWith(d)) || /review/i.test(x.r.url))
    .filter((x) => headingMatch(brand, name, x.r.title, x.r.url, x.text) >= 0.5)
    .slice(0, 9)
    .map((x, i) => ({ id: i + 1, url: x.r.url, title: x.r.title, domain: x.d, text: clip(x.text, 3500) }))

  const now = new Date().toISOString()
  if (docs.length === 0) {
    return { summary: '', themes: [], sources: [], basedOn: 0, caveats: ['لم نجد تجارب منشورة كافية عن هذا المنتج.'], fetchedAt: now } satisfies Experiences
  }
  if (left() < 6000) throw new ApiError(504, 'UPSTREAM_TIMEOUT', 'استغرق البحث وقتاً طويلاً. حاولي مرة أخرى.', true)

  const prompt = `المنتج: ${full}\n\n${docs.map((d) => `=== [${d.id}] ${d.domain} — ${d.title}\n${d.text}`).join('\n\n')}`
  const { data } = await geminiJson<{ summary?: string; themes?: ExperienceTheme[]; usedSourceIds?: number[]; caveats?: string[] }>(SYSTEM, [{ text: prompt }], {
    tier: 'fast',
    timeoutMs: left() - 1000,
  })

  const ids = new Set(docs.map((d) => d.id))
  const themes: ExperienceTheme[] = (Array.isArray(data.themes) ? data.themes : [])
    .map((t) => ({
      text: String(t?.text ?? '').trim(),
      tone: (['positive', 'negative', 'mixed'].includes(t?.tone) ? t.tone : 'mixed') as ExperienceTheme['tone'],
      skinTypes: Array.isArray(t?.skinTypes) ? t.skinTypes.map(String).slice(0, 4) : [],
      sourceIds: [...new Set((Array.isArray(t?.sourceIds) ? t.sourceIds : []).map(Number).filter((n) => ids.has(n)))],
    }))
    .filter((t) => t.text && t.sourceIds.length) // كل نقطة لها مصدر حقيقي
    .sort((a, b) => b.sourceIds.length - a.sourceIds.length)
    .slice(0, 8)

  const used = new Set(themes.flatMap((t) => t.sourceIds))
  const result: Experiences = {
    summary: themes.length ? String(data.summary ?? '') : '',
    themes,
    sources: docs.filter((d) => used.has(d.id)).map(({ id, url, title, domain }) => ({ id, url, title, domain })),
    basedOn: used.size,
    caveats: [
      ...(used.size < 3 && themes.length ? ['عدد المصادر قليل؛ تعاملي مع الخلاصة بحذر.'] : []),
      ...(Array.isArray(data.caveats) ? data.caveats.map(String).filter(Boolean).slice(0, 3) : []),
    ],
    fetchedAt: now,
  }
  if (themes.length) await writeCache('experiences', key, result)
  console.log('[experiences]', full, { ms: Date.now() - t0, docs: docs.length, themes: themes.length })
  return result
})

export const config: Config = { path: '/api/experiences', method: ['POST', 'GET'] }
