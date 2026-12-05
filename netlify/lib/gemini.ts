/* عميل Gemini عبر REST — المفتاح من متغيرات البيئة فقط */
import { ApiError, env } from './http'

type Part = { text: string } | { inline_data: { mime_type: string; data: string } }

// نموذج دقيق للرؤية والتحليل، ونموذج سريع لمهام الاستخراج — كلاهما قابل للتغيير من متغيرات البيئة
const TIERS = {
  smart: () => [env('GEMINI_MODEL'), 'gemini-3.8-flash', 'gemini-flash-latest'],
  fast: () => [env('GEMINI_MODEL_FAST'), 'gemini-3.5-flash-lite', 'gemini-flash-lite-latest', 'gemini-flash-latest'],
}
export type Tier = keyof typeof TIERS

export function hasGemini() {
  return !!env('GEMINI_API_KEY')
}

async function call(model: string, key: string, system: string, parts: Part[], timeoutMs: number) {
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: 'user', parts }],
      generationConfig: { responseMimeType: 'application/json' },
    }),
    signal: AbortSignal.timeout(timeoutMs),
  })
  return res
}

export async function geminiJson<T>(
  system: string,
  parts: Part[],
  opts: { tier?: Tier; timeoutMs?: number } = {},
): Promise<{ data: T; model: string }> {
  const key = env('GEMINI_API_KEY')
  if (!key) throw new ApiError(503, 'MISSING_GEMINI_KEY', 'مفتاح Gemini API غير مُعدّ على الخادم بعد.')
  const deadline = Date.now() + (opts.timeoutMs ?? 24_000)
  const models = [...new Set(TIERS[opts.tier ?? 'smart']().filter(Boolean) as string[])]
  let model = models[0]
  let res = await call(model, key, system, parts, Math.max(3000, deadline - Date.now()))
  // نموذج غير متاح لهذا المفتاح → جرّب التالي
  for (let i = 1; i < models.length && (res.status === 404 || res.status === 400) && deadline - Date.now() > 4000; i++) {
    const t = await res.text()
    if (res.status === 400 && !/model|not found|not supported/i.test(t)) {
      res = new Response(t, { status: 400 })
      break
    }
    model = models[i]
    res = await call(model, key, system, parts, Math.max(3000, deadline - Date.now()))
  }
  if (res.status === 429) throw new ApiError(429, 'GEMINI_RATE_LIMIT', 'تم تجاوز حد الطلبات لخدمة Gemini مؤقتاً. حاولي بعد قليل.', true)
  if (res.status === 400 || res.status === 403) {
    const t = await res.text()
    console.error('[gemini]', res.status, t.slice(0, 500))
    throw new ApiError(502, 'GEMINI_REJECTED', /API key|PERMISSION/i.test(t) ? 'مفتاح Gemini غير صالح أو لا يملك صلاحية.' : 'رفضت خدمة Gemini الطلب.')
  }
  if (!res.ok) throw new ApiError(502, 'GEMINI_ERROR', 'تعذّر الوصول إلى خدمة Gemini.', true)
  const body = (await res.json()) as {
    candidates?: { content?: { parts?: { text?: string }[] }; finishReason?: string }[]
    promptFeedback?: { blockReason?: string }
  }
  if (body.promptFeedback?.blockReason) throw new ApiError(422, 'GEMINI_BLOCKED', 'لم تتمكن الخدمة من معالجة هذا المحتوى.')
  const text = body.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? ''
  return { data: parseLooseJson<T>(text), model }
}

export function parseLooseJson<T>(text: string): T {
  const cleaned = text.trim().replace(/^```(?:json)?/i, '').replace(/```$/, '').trim()
  try {
    return JSON.parse(cleaned) as T
  } catch {
    const s = cleaned.indexOf('{')
    const e = cleaned.lastIndexOf('}')
    if (s >= 0 && e > s) {
      try {
        return JSON.parse(cleaned.slice(s, e + 1)) as T
      } catch {
        /* fallthrough */
      }
    }
    throw new ApiError(502, 'GEMINI_BAD_OUTPUT', 'أعادت خدمة الذكاء الاصطناعي استجابة غير صالحة. حاولي مرة أخرى.', true)
  }
}

export function imagePart(dataUrl: string): Part {
  const m = /^data:(image\/[a-z+]+);base64,(.+)$/i.exec(dataUrl)
  if (!m) throw new ApiError(400, 'BAD_IMAGE', 'صيغة الصورة غير مدعومة.')
  return { inline_data: { mime_type: m[1], data: m[2] } }
}
