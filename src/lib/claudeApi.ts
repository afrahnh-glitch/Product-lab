/**
 * طبقة الذكاء الاصطناعي داخل Claude — نفس واجهة api.ts لكن عبر قدرة sample.
 * لا يوجد اتصال بالإنترنت من داخل الصفحة: قوائم المكونات إما من صورة العبوة (موثّقة)
 * أو من معرفة Claude العامة (مُعلَّمة بوضوح أنها غير متحقق منها مباشرة).
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import type { Analysis, Candidate, IdentifyResult, PairResult, Product, Research } from './types'
import { ClientError } from './errors'
import { useCapability } from './runtime'
import { CLASS_INFO, detectActives } from '@/engine/ingredients'

type Sample = ((input: string, opts?: any) => Promise<{ text: string }>) & {
  json: <T>(input: string, opts?: any) => Promise<T>
  limits: () => Promise<{ images?: { maxCount: number } }>
}

async function getSample(): Promise<Sample> {
  const s = await useCapability<Sample>('sample')
  if (!s) throw new ClientError('NO_AI', 'Claude غير متاح في هذا العرض. افتحي الصفحة من داخل Claude.', 0)
  return s
}

const ERR: Record<string, string> = {
  not_granted: 'يلزم السماح للصفحة باستخدام Claude. أعيدي المحاولة واختاري «السماح».',
  sampling_disabled: 'Claude غير متاح لهذا الحساب حالياً.',
  rate_limited: 'طلبات كثيرة في وقت قصير. انتظري دقيقة ثم أعيدي المحاولة.',
  session_expired: 'انتهت الجلسة. سجّلي الدخول إلى Claude مرة أخرى.',
  image_rejected: 'تعذّرت قراءة الصورة. جرّبي صورة أخرى بصيغة JPG أو PNG.',
  images_unavailable: 'إرسال الصور غير متاح في هذا العرض.',
  refused: 'لم يتمكن Claude من معالجة هذا الطلب.',
  invalid_json: 'جاءت الإجابة بصيغة غير متوقعة. أعيدي المحاولة.',
  empty_completion: 'لم تصل إجابة. أعيدي المحاولة.',
  cancelled: 'أُلغي الطلب.',
}

async function ask<T>(prompt: string, opts: { tier?: 'quick' | 'default' | 'complex'; images?: Blob[]; signal?: AbortSignal; cache?: boolean } = {}): Promise<T> {
  const sample = await getSample()
  try {
    return await sample.json<T>(prompt, {
      modelTier: opts.tier ?? 'default',
      images: opts.images?.length ? opts.images : undefined,
      signal: opts.signal,
      cache: opts.cache === false ? false : undefined,
    })
  } catch (e: any) {
    const code = e?.code ?? 'upstream_error'
    throw new ClientError(code.toUpperCase(), ERR[code] ?? 'تعذّر الحصول على إجابة من Claude. أعيدي المحاولة.', 0, code === 'upstream_error' || code === 'invalid_json')
  }
}

function dataUrlToBlob(d: string): Blob {
  const [head, b64] = d.split(',')
  const mime = /data:([^;]+)/.exec(head)?.[1] ?? 'image/jpeg'
  const bin = atob(b64)
  const arr = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i)
  return new Blob([arr], { type: mime })
}

const arr = (x: unknown) => (Array.isArray(x) ? x : [])
const str = (x: unknown) => (typeof x === 'string' ? x : '')
const clean = (xs: unknown) =>
  arr(xs)
    .map((x) => String(x).replace(/\s+/g, ' ').replace(/[.;]+$/, '').trim())
    .filter((x) => x.length >= 2 && x.length <= 90)

export function verifyLinks(brand: string, name: string) {
  const q = encodeURIComponent(`${brand} ${name}`.trim())
  return [
    { label: 'بحث Google عن المكونات', url: `https://www.google.com/search?q=${q}+ingredients+INCI` },
    { label: 'INCIDecoder', url: `https://incidecoder.com/search?query=${q}` },
  ]
}

/* ---------- التعرف من الصورة ---------- */
const IDENTIFY = `أنت خبيرة في التعرف على عبوات منتجات العناية بالبشرة والمكياج من الصور.
اقرئي كل النصوص الظاهرة على العبوة (OCR) كما هي، ثم حددي هوية المنتج.

قواعد صارمة:
- لا تخترعي اسم منتج أو علامة تجارية. إن لم يكن الاسم مقروءاً فقولي ذلك وخفضي الثقة.
- من 1 إلى 3 احتمالات مرتبة من الأعلى ثقة. confidence بين 0 و1؛ 0.9+ فقط عندما يكون الاسم الكامل والعلامة مقروءين بوضوح.
- declaredConcentration و size فقط إن كانا مطبوعين على العبوة، وإلا null.
- category: "skincare" أو "makeup". productType بالعربية. brand و name كما على العبوة.
- imageQuality: "clear" أو "partial" أو "unclear". reason: جملة عربية قصيرة.
- inciFromImage: إن ظهرت قائمة المكونات (Ingredients/INCI) كاملة ومقروءة في إحدى الصور، انسخيها حرفياً عنصراً عنصراً بالترتيب. إن كانت ناقصة أو غير مقروءة فاجعليها null. لا تكملي من معرفتك.

أعيدي JSON فقط:
{"imageQuality":"clear","extractedText":["..."],"notes":"","inciFromImage":null,"candidates":[{"brand":"","name":"","productType":"","category":"skincare","confidence":0.0,"reason":"","declaredConcentration":null,"size":null}]}`

/* ---------- الاقتراحات والوصف ---------- */
const SUGGEST = (q: string, mode: 'suggest' | 'description') => `أنت خبيرة في منتجات التجميل والعناية بالبشرة المتوفرة عالمياً وفي الخليج.
${mode === 'suggest' ? 'المستخدمة كتبت جزءاً من اسم منتج أو علامة (بالعربية أو الإنجليزية أو بكتابة عربية لاسم أجنبي مثل «سيرافي» = CeraVe، «اورديناري» = The Ordinary، «لاروش» = La Roche-Posay).' : 'المستخدمة وصفت منتجاً بكلماتها (اللون، شكل العبوة، العلامة، النوع).'}
النص: «${q}»

اقترحي حتى ${mode === 'suggest' ? 6 : 5} منتجات حقيقية موجودة فعلاً تطابق النص، الأكثر احتمالاً أولاً.
قواعد صارمة:
- منتجات حقيقية تعرفينها فقط؛ لا تخترعي أسماء. إن لم تعرفي منتجاً مطابقاً فأعيدي قائمة فارغة.
- brand و name بالاسم الرسمي الإنجليزي كما يُباع. productType بالعربية. category: skincare أو makeup.
- confidence (0-1) مدى مطابقة المنتج للنص. reason: جملة عربية قصيرة جداً.

أعيدي JSON فقط: {"candidates":[{"brand":"","name":"","productType":"","category":"skincare","confidence":0.0,"reason":""}]}`

/* ---------- المكونات من المعرفة ---------- */
const RESEARCH = (p: { brand: string; name: string; productType?: string; declaredConcentration?: string | null }) => `أنت محللة مكونات مستحضرات تجميل دقيقة جداً.
المنتج: ${p.brand} ${p.name}${p.productType ? ` (${p.productType})` : ''}${p.declaredConcentration ? ` — التركيز على العبوة: ${p.declaredConcentration}` : ''}

المطلوب: ما تعرفينه عن قائمة مكوناته (INCI) وطريقة استخدامه المعلنة من الشركة.
قواعد صارمة جداً:
- اذكري القائمة فقط إن كنتِ تعرفينها لهذا المنتج تحديداً (لا لمنتج مشابه من نفس العلامة). إن لم تكوني متأكدة فاجعلي inci = null. القائمة الناقصة أسوأ من لا شيء.
- confidence: "high" إن كانت القائمة معروفة وثابتة، "medium" إن كانت قد تغيّرت بين الإصدارات، "low" إن كنتِ غير متأكدة (وفي هذه الحالة الأفضل null).
- versionNote: إن كان للمنتج إصدارات أو تركيبات مختلفة (حسب السوق أو إعادة التركيب) فاذكري ذلك بإيجاز بالعربية، وإلا "".
- directions: طريقة الاستخدام كما تعلنها الشركة عادة، بالعربية، أو null.
- concentrations: النسب التي تعلنها الشركة نفسها فقط (مثل الرقم في اسم المنتج)، وإلا [].
- claims: حتى 4 ادعاءات تعلنها الشركة، بالعربية.
- لا تكتبي أي روابط أو أسماء مصادر.

أعيدي JSON فقط:
{"inci":["Aqua"],"confidence":"high","versionNote":"","directions":null,"concentrations":[{"ingredient":"","value":""}],"claims":[""]}`

/* ---------- قراءة INCI من صورة ظهر العبوة ---------- */
const READ_INCI = `في الصور قائمة مكونات (Ingredients / INCI) مطبوعة على عبوة منتج تجميل.
انسخي القائمة حرفياً كما هي مطبوعة، عنصراً عنصراً، بالترتيب، دون تصحيح أو إكمال من معرفتك.
إن كان جزء غير مقروء فضعي complete=false واذكري ذلك في note.
إن ظهرت طريقة استخدام (Directions/How to use) فانقليها مترجمة للعربية في directions، وإلا null.
أعيدي JSON فقط: {"inci":["..."],"complete":true,"note":"","directions":null}`

const ANALYZE = (p: Product, activeText: string) => `أنت مستشارة تثقيفية متخصصة في مكونات مستحضرات التجميل. تكتبين بالعربية الفصحى المبسطة، بنبرة راقية، وتخاطبين المستخدمة بصيغة المؤنث. هذا تطبيق تثقيفي لا يشخص الأمراض الجلدية ولا الحساسية.

المنتج: ${p.brand} ${p.name}
النوع: ${p.productType} (${p.category === 'makeup' ? 'مكياج' : 'عناية بالبشرة'})
التركيز المطبوع على العبوة: ${p.declaredConcentration || 'غير معلن'}
مصدر قائمة المكونات: ${p.research?.origin === 'package' ? 'صورة العبوة نفسها' : p.research?.origin === 'knowledge' ? 'معرفة عامة غير متحقق منها مباشرة' : 'مصادر ويب موثقة'}
قائمة المكونات (INCI) بالترتيب:
${p.research?.inci?.join(', ')}

المواد المكتشفة برمجياً:
${activeText}

طريقة الاستخدام المعروفة: ${p.research?.directions?.text || 'غير متوفرة'}

قواعد صارمة:
- لا تذكري أي مكوّن غير موجود في القائمة. لا تخترعي نسباً. إن لم يُعلن التركيز فقولي إنه غير معلن.
- evidence = "published" فقط لما تعلنه الشركة (التعليمات والادعاءات). أي استنتاج من المكونات = "inference".
- الفوائد "محتملة"؛ العيوب تشمل احتمال التهيج أو التحسس دون تشخيص.
- suitedSkin و cautionSkin: أنواع بشرة مع سبب مختصر بين قوسين.
- mustKnow: 3 إلى 5 نقاط مختصرة جداً. warnings: فقط عند وجود مكونات تستدعي الحذر، وإلا [].
- keyActives: المكونات الأساسية (حتى 6) ووظيفة كل منها بجملة.

أعيدي JSON فقط:
{"summary":"","keyActives":[{"name":"","role":"","evidence":"inference"}],"benefits":[{"text":"","evidence":"inference"}],"drawbacks":[{"text":"","evidence":"inference"}],"suitedSkin":[""],"cautionSkin":[""],"mustKnow":[""],"warnings":[""]}`

function toCandidates(raw: unknown, origin: Candidate['origin']): Candidate[] {
  return arr((raw as any)?.candidates)
    .filter((c: any) => c && (c.brand || c.name))
    .map((c: any): Candidate => ({
      brand: str(c.brand).trim(),
      name: str(c.name).trim(),
      productType: str(c.productType).trim(),
      category: c.category === 'makeup' ? 'makeup' : 'skincare',
      confidence: Math.max(0, Math.min(1, Number(c.confidence) || 0)),
      reason: str(c.reason) || undefined,
      declaredConcentration: c.declaredConcentration ?? null,
      size: c.size ?? null,
      visibleText: arr(c.visibleText).map(String).slice(0, 12),
      origin,
    }))
    .sort((a: Candidate, b: Candidate) => b.confidence - a.confidence)
}

const sameish = (a: string, b: string) => {
  const s = (x: string) => x.toLowerCase().replace(/[^a-z0-9]/g, '')
  return s(a) === s(b)
}

export const claudeApi = {
  async health() {
    const s = await useCapability('sample')
    return { gemini: !!s, tavily: !!s, mode: 'claude' as const }
  },

  async identify(images: string[]): Promise<IdentifyResult> {
    const raw = await ask<any>(IDENTIFY + `\n\nعدد الصور: ${images.length} (للعبوة نفسها من زوايا مختلفة).`, {
      tier: 'default',
      images: images.slice(0, 4).map(dataUrlToBlob),
    })
    const quality = raw?.imageQuality === 'clear' || raw?.imageQuality === 'partial' ? raw.imageQuality : 'unclear'
    const candidates = toCandidates(raw, 'vision').slice(0, 3)
    if (quality === 'unclear') candidates.forEach((c) => (c.confidence = Math.min(c.confidence, 0.5)))
    const inci = clean(raw?.inciFromImage)
    return {
      candidates,
      imageQuality: quality,
      notes: str(raw?.notes) || undefined,
      extractedText: arr(raw?.extractedText).map(String).slice(0, 30),
      inciFromImage: inci.length >= 5 ? inci : null,
    }
  },

  async suggest(q: string, signal?: AbortSignal) {
    const raw = await ask<any>(SUGGEST(q, 'suggest'), { tier: 'quick', signal })
    return { candidates: toCandidates(raw, 'search').slice(0, 6) }
  },

  async describe(text: string, mode: 'description' | 'name') {
    const raw = await ask<any>(SUGGEST(text, mode === 'description' ? 'description' : 'suggest'), { tier: mode === 'description' ? 'default' : 'quick' })
    return { candidates: toCandidates(raw, mode === 'description' ? 'description' : 'search').slice(0, 5) }
  },

  async research(p: Pick<Product, 'brand' | 'name' | 'productType' | 'declaredConcentration'>): Promise<Research> {
    const raw = await ask<any>(RESEARCH(p), { tier: 'default' })
    const inci = clean(raw?.inci)
    const conf = raw?.confidence === 'high' || raw?.confidence === 'medium' ? raw.confidence : 'low'
    const usable = inci.length >= 5 && conf !== 'low'
    const notes = [
      usable
        ? 'قائمة المكونات من معرفة Claude العامة بهذا المنتج، وليست مقروءة من مصدر مباشر الآن. للتأكد التام صوّري قائمة المكونات على ظهر العبوة.'
        : 'لا تتوفر قائمة مكونات مؤكدة لهذا المنتج في معرفة Claude. صوّري قائمة المكونات على ظهر العبوة لنكمل التحليل بدقة.',
    ]
    if (str(raw?.versionNote)) notes.push(str(raw.versionNote))
    const now = new Date().toISOString()
    return {
      inci: usable ? inci : null,
      inciSourceUrl: null,
      inciVerified: false,
      versions: [],
      concentrations: arr(raw?.concentrations)
        .filter((c: any) => c?.ingredient && c?.value && (p.name.includes(String(c.value)) || p.declaredConcentration === c.value))
        .map((c: any) => ({ ingredient: String(c.ingredient), value: String(c.value), sourceUrl: '' })),
      directions: usable && str(raw?.directions) ? { text: str(raw.directions), sourceUrl: '' } : null,
      ph: null,
      size: null,
      claims: usable ? arr(raw?.claims).map(String).filter(Boolean).slice(0, 4).map((t: string) => ({ text: t, sourceUrl: '' })) : [],
      sources: [],
      notes,
      verification: { checked: 0, removed: [] },
      fetchedAt: now,
      origin: 'knowledge',
      knowledgeConfidence: conf,
      verifyLinks: verifyLinks(p.brand, p.name),
    }
  },

  /** قراءة قائمة المكونات من صورة العبوة — أعلى درجات الموثوقية المتاحة هنا */
  async readInci(images: string[], p: Pick<Product, 'brand' | 'name'>): Promise<Research> {
    const raw = await ask<any>(READ_INCI, { tier: 'default', images: images.slice(0, 4).map(dataUrlToBlob), cache: false })
    const inci = clean(raw?.inci)
    if (inci.length < 3) throw new ClientError('NO_INCI_IN_IMAGE', 'لم نتمكن من قراءة قائمة المكونات في الصورة. صوّري الجزء المكتوب فيه Ingredients بوضوح وبإضاءة جيدة.', 0)
    const now = new Date().toISOString()
    const complete = raw?.complete !== false
    return {
      inci,
      inciSourceUrl: null,
      inciVerified: complete,
      versions: [],
      concentrations: [],
      directions: str(raw?.directions) ? { text: str(raw.directions), sourceUrl: '' } : null,
      ph: null,
      size: null,
      claims: [],
      sources: [{ url: '', title: 'صورة قائمة المكونات على العبوة', domain: 'صورتك', kind: 'package', accessedAt: now }],
      notes: [complete ? 'قائمة المكونات مقروءة من صورة العبوة نفسها.' : `القائمة مقروءة من صورة العبوة لكنها قد تكون ناقصة. ${str(raw?.note)}`],
      verification: { checked: inci.length, removed: [] },
      fetchedAt: now,
      origin: 'package',
      verifyLinks: verifyLinks(p.brand, p.name),
    }
  },

  async analyze(p: Product): Promise<Analysis> {
    const inci = p.research?.inci
    if (!inci?.length) throw new ClientError('NO_INCI', 'لا يمكن التحليل دون قائمة مكونات.', 0)
    const actives = detectActives(inci)
    const activeText = actives.length
      ? actives.map((a) => `- ${a.ingredient} → ${CLASS_INFO[a.cls].label}${a.likelyLow ? ' (يرجح أن تركيزه منخفض)' : ''}`).join('\n')
      : 'لا يوجد.'
    const raw = await ask<any>(ANALYZE(p, activeText), { tier: 'default' })
    const inInci = (n: string) => {
      const s = n.toLowerCase().replace(/\(.*?\)/g, '').replace(/[^a-z0-9]/g, '')
      return s.length > 2 && inci.some((h) => {
        const x = h.toLowerCase().replace(/[^a-z0-9]/g, '')
        return x.includes(s) || s.includes(x)
      })
    }
    const ev = (e: unknown) => (e === 'published' ? 'published' : 'inference') as 'published' | 'inference'
    return {
      summary: str(raw?.summary),
      keyActives: arr(raw?.keyActives).filter((k: any) => k && inInci(String(k.name))).slice(0, 6).map((k: any) => ({ name: String(k.name), role: str(k.role), evidence: ev(k.evidence) })),
      benefits: arr(raw?.benefits).slice(0, 8).map((x: any) => ({ text: String(x?.text ?? x), evidence: ev(x?.evidence) })),
      drawbacks: arr(raw?.drawbacks).slice(0, 8).map((x: any) => ({ text: String(x?.text ?? x), evidence: ev(x?.evidence) })),
      suitedSkin: arr(raw?.suitedSkin).map(String).slice(0, 6),
      cautionSkin: arr(raw?.cautionSkin).map(String).slice(0, 6),
      directions: p.research?.directions?.text ?? null,
      mustKnow: arr(raw?.mustKnow).map(String).slice(0, 5),
      warnings: arr(raw?.warnings).map(String).slice(0, 6),
      generatedAt: new Date().toISOString(),
      model: 'Claude',
    }
  },

  async compat(mode: 'skincare' | 'makeup', products: Product[], pairs: PairResult[]) {
    const ORDER = { compatible: 0, precaution: 1, separate: 2, insufficient: 3 } as const
    const evalPairs = pairs.filter((p) => p.status !== 'insufficient').slice(0, 15)
    if (!evalPairs.length) return { pairs: [] }
    const block = products
      .map((p) => `• [${p.id}] ${p.brand} ${p.name} — ${p.productType}\n  INCI: ${p.research?.inci?.join(', ') ?? 'غير متوفر'}\n  التعليمات: ${p.research?.directions?.text ?? 'غير متوفرة'}`)
      .join('\n')
    const pairsText = evalPairs
      .map(
        (p) =>
          `◆ (أ=${p.aId}, ب=${p.bId}) حكم محرك القواعد: ${p.status}\n  نتائج القواعد: ${p.findings.map((f) => `${f.title}: ${f.detail}`).join(' | ') || 'لا توجد'}\n  مشتركة: ${p.shared.join('، ') || 'لا يوجد'}${
            p.makeup ? `\n  قاعدة (أ): ${p.makeup.baseA.label}؛ قاعدة (ب): ${p.makeup.baseB.label}؛ مخاطر: ${p.makeup.risks.map((r) => r.text).join(' | ')}` : ''
          }`,
      )
      .join('\n')
    const prompt = `أنت خبيرة تثقيفية في ${mode === 'makeup' ? 'تركيبات المكياج وتوافق الطبقات' : 'كيمياء مستحضرات العناية بالبشرة'}، تكتبين بالعربية بصيغة المؤنث وبإيجاز.
لكل زوج اكتبي: summary، irritation (${mode === 'makeup' ? 'احتمالية التكتل وأسبابها' : 'احتمالية زيادة التهيج مع السبب'})، interactions، sameRoutine، timing، benefits، notes.
قواعد صارمة:
- لا تعتبري وجود مكونين معاً تعارضاً تلقائياً. لا تخالفي حكم محرك القواعد ولا تخفضيه.
${mode === 'skincare' ? '- يمكنك اقتراح رفعه (raiseTo: precaution أو separate) فقط لسبب علمي موثق مرتبط بمكونات موجودة فعلاً، واذكريها في raiseIngredients. وإلا raiseTo = null.' : '- لا تجزمي بالتكتل لمجرد اختلاف القاعدة؛ التوافق الفعلي يتأثر بالتركيبة الكاملة وطريقة التطبيق. raiseTo دائماً null.'}
- لا تخترعي نسباً أو تفاعلات غير مثبتة. لا تشخصي الحساسية. لا توصي بخلط المنتجات في الكف.

المنتجات:
${block}

الأزواج:
${pairsText}

أعيدي JSON فقط: {"pairs":[{"aId":"","bId":"","summary":"","irritation":"","interactions":"","sameRoutine":"","timing":"","benefits":"","notes":[""],"raiseTo":null,"raiseReason":"","raiseIngredients":[]}]}`
    const raw = await ask<any>(prompt, { tier: 'default' })
    const byId = new Map(products.map((p) => [p.id, p]))
    const out = arr(raw?.pairs)
      .map((n: any) => {
        const pair = evalPairs.find((p) => (p.aId === n?.aId && p.bId === n?.bId) || (p.aId === n?.bId && p.bId === n?.aId))
        if (!pair) return null
        let status = pair.status
        let raised: string | null = null
        if (mode === 'skincare' && (n.raiseTo === 'precaution' || n.raiseTo === 'separate') && ORDER[n.raiseTo as 'precaution'] > ORDER[status]) {
          const all = [...(byId.get(pair.aId)?.research?.inci ?? []), ...(byId.get(pair.bId)?.research?.inci ?? [])].map((x) => x.toLowerCase())
          const ev = arr(n.raiseIngredients).map(String).filter((x: string) => x.length > 2 && all.some((h) => h.includes(x.toLowerCase())))
          if (ev.length) {
            status = ORDER[status] + 1 >= ORDER[n.raiseTo as 'precaution'] ? n.raiseTo : status === 'compatible' ? 'precaution' : 'separate'
            raised = `${str(n.raiseReason)} (${ev.join('، ')})`
          }
        }
        return {
          aId: pair.aId,
          bId: pair.bId,
          status,
          raised,
          narrative: {
            summary: str(n.summary),
            irritation: str(n.irritation),
            interactions: str(n.interactions),
            sameRoutine: str(n.sameRoutine),
            timing: str(n.timing),
            benefits: str(n.benefits),
            notes: arr(n.notes).map(String).filter(Boolean).slice(0, 4),
          },
        }
      })
      .filter(Boolean) as { aId: string; bId: string; status: PairResult['status']; raised: string | null; narrative: NonNullable<PairResult['narrative']> }[]
    return { pairs: out }
  },

  sameish,
}
