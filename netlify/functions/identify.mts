/**
 * التعرف البصري على المنتج من صورة أو أكثر (Gemini Vision + قراءة النص OCR).
 * لا يخترع اسماً؛ يعيد حتى 3 احتمالات مع نسبة ثقة ويطلب التأكيد دائماً.
 */
import type { Config } from '@netlify/functions'
import { ApiError, handle, readJson } from '../lib/http'
import { geminiJson, imagePart } from '../lib/gemini'
import type { Candidate, IdentifyResult } from '../../src/lib/types'

const SYSTEM = `أنت خبيرة في التعرف على عبوات منتجات العناية بالبشرة والمكياج من الصور.
مهمتك: قراءة كل النصوص الظاهرة على العبوة (OCR) بدقة كما هي، ثم تحديد هوية المنتج.

قواعد صارمة:
- لا تخترعي اسم منتج أو علامة تجارية. إن لم يكن الاسم مقروءاً فقولي ذلك وخفضي نسبة الثقة.
- اعتمدي فقط على ما يظهر في الصور: النصوص، الشعار، شكل العبوة، الألوان.
- أعيدي من 1 إلى 3 احتمالات مرتبة من الأعلى ثقة. لا تكرري الاحتمال نفسه.
- confidence رقم بين 0 و1 يعكس مدى تأكدك فعلاً: 0.9+ فقط عندما يكون الاسم الكامل والعلامة مقروءين بوضوح.
- declaredConcentration: فقط إن كانت النسبة مطبوعة على العبوة (مثل "10%")، وإلا null.
- size: فقط إن كان الحجم مطبوعاً (مثل "30ml")، وإلا null.
- category: "skincare" أو "makeup".
- productType: نوع المنتج بالعربية (سيروم، مرطب، واقي شمس، كريم أساس، برايمر، كونسيلر، بودرة تثبيت، منظف، تونر...).
- اكتبي brand و name بلغتهما الأصلية كما على العبوة (غالباً إنجليزية).
- imageQuality: "clear" إن كانت الصورة واضحة، "partial" إن كان جزء من النص مقروءاً، "unclear" إن كانت غير واضحة.
- reason: جملة عربية قصيرة تشرح على ماذا اعتمدتِ.
- inciFromImage: إن ظهرت قائمة المكونات (Ingredients/INCI) كاملة ومقروءة في إحدى الصور فانسخيها حرفياً عنصراً عنصراً بالترتيب، وإلا null. لا تكملي من معرفتك.

أعيدي JSON فقط بهذا الشكل:
{"imageQuality":"clear|partial|unclear","extractedText":["..."],"notes":"...","inciFromImage":null,"candidates":[{"brand":"","name":"","productType":"","category":"skincare","confidence":0.0,"reason":"","declaredConcentration":null,"size":null,"visibleText":["..."]}]}`

export default handle(async (req) => {
  const body = await readJson<{ images: string[]; hint?: string }>(req)
  const images = (body.images ?? []).slice(0, 4)
  if (!images.length) throw new ApiError(400, 'NO_IMAGES', 'لم تُرسل أي صورة.')
  const parts = [
    ...images.map(imagePart),
    { text: `عدد الصور: ${images.length} (قد تكون للعبوة نفسها من زوايا مختلفة).${body.hint ? ` ملاحظة من المستخدمة: ${body.hint}` : ''}` },
  ]
  const { data } = await geminiJson<IdentifyResult & { candidates: Partial<Candidate>[] }>(SYSTEM, parts, { tier: 'smart', timeoutMs: 25_000 })

  const candidates: Candidate[] = (data.candidates ?? [])
    .filter((c) => c && (c.brand || c.name))
    .slice(0, 3)
    .map((c) => ({
      brand: String(c.brand ?? '').trim(),
      name: String(c.name ?? '').trim(),
      productType: String(c.productType ?? '').trim(),
      category: (c.category === 'makeup' ? 'makeup' : 'skincare') as Candidate['category'],
      confidence: Math.max(0, Math.min(1, Number(c.confidence) || 0)),
      reason: c.reason ? String(c.reason) : undefined,
      declaredConcentration: c.declaredConcentration ?? null,
      size: c.size ?? null,
      visibleText: Array.isArray(c.visibleText) ? c.visibleText.slice(0, 12).map(String) : [],
      origin: 'vision' as const,
    }))
    .sort((a, b) => b.confidence - a.confidence)

  const quality = data.imageQuality === 'clear' || data.imageQuality === 'partial' ? data.imageQuality : 'unclear'
  // في الصور غير الواضحة نخفض الثقة القصوى
  if (quality === 'unclear') candidates.forEach((c) => (c.confidence = Math.min(c.confidence, 0.5)))

  const result: IdentifyResult = {
    candidates,
    imageQuality: quality,
    notes: data.notes ? String(data.notes) : undefined,
    extractedText: Array.isArray(data.extractedText) ? data.extractedText.slice(0, 30).map(String) : [],
    inciFromImage: Array.isArray(data.inciFromImage) && data.inciFromImage.length >= 5 ? data.inciFromImage.map((x) => String(x).trim()).filter(Boolean) : null,
  }
  return result
})

export const config: Config = { path: '/api/identify', method: ['POST'] }
