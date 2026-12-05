/* طبقة الاتصال بالـBackend — منفصلة عن واجهة المستخدم */
import type { Analysis, Candidate, Experiences, IdentifyResult, PairResult, Product, Research } from './types'

import { ClientError } from './errors'
import { IN_CLAUDE } from './runtime'
import { claudeApi } from './claudeApi'
export { ClientError, errorMessage } from './errors'

async function request<T>(path: string, init?: RequestInit & { timeoutMs?: number }): Promise<T> {
  if (typeof navigator !== 'undefined' && !navigator.onLine)
    throw new ClientError('OFFLINE', 'لا يوجد اتصال بالإنترنت. تحققي من الاتصال وحاولي مرة أخرى.', 0, true)
  let res: Response
  try {
    res = await fetch(path, {
      ...init,
      headers: { 'content-type': 'application/json', ...(init?.headers ?? {}) },
      signal: init?.signal ?? AbortSignal.timeout(init?.timeoutMs ?? 65_000),
    })
  } catch (e) {
    const msg = e instanceof Error ? e.message : ''
    if (/abort|timeout/i.test(msg)) throw new ClientError('TIMEOUT', 'انتهت مهلة الطلب. حاولي مرة أخرى.', 0, true)
    throw new ClientError('NETWORK', 'تعذّر الاتصال بالخادم. تحققي من الشبكة.', 0, true)
  }
  const text = await res.text()
  let body: unknown = null
  try {
    body = text ? JSON.parse(text) : null
  } catch {
    // HTML (مثلاً عند تشغيل الواجهة بدون الدوال الخلفية)
    if (res.status === 404 || /<html/i.test(text))
      throw new ClientError('NO_BACKEND', 'الخدمات الخلفية غير متاحة في هذه النسخة.', res.status)
  }
  if (!res.ok) {
    const err = (body as { error?: { code: string; message: string; retryable?: boolean } })?.error
    if (!err && (res.status === 502 || res.status === 504))
      throw new ClientError('TIMEOUT', 'استغرق البحث وقتاً أطول من المسموح. حاولي مرة أخرى — النتائج غالباً تكون أسرع في المحاولة الثانية.', res.status, true)
    if (!err && res.status === 404) throw new ClientError('NO_BACKEND', 'الخدمات الخلفية غير متاحة في هذه النسخة.', 404)
    throw new ClientError(err?.code ?? 'HTTP_' + res.status, err?.message ?? 'حدث خطأ غير متوقع.', res.status, err?.retryable ?? res.status >= 500)
  }
  return body as T
}

const post = <T>(path: string, data: unknown, timeoutMs?: number) =>
  request<T>(path, { method: 'POST', body: JSON.stringify(data), timeoutMs })

const webApi = {
  health: () => request<{ gemini: boolean; tavily: boolean }>('/api/health', { timeoutMs: 10_000 }).then((h) => ({ ...h, mode: 'web' as const })),
  identify: (images: string[], hint?: string) => post<IdentifyResult>('/api/identify', { images, hint }),
  readInci: async (images: string[], p: Pick<Product, 'brand' | 'name'>): Promise<Research> => {
    const r = await post<IdentifyResult>('/api/identify', { images, hint: 'صور لقائمة المكونات على ظهر العبوة' })
    if (!r.inciFromImage?.length) throw new ClientError('NO_INCI_IN_IMAGE', 'لم نتمكن من قراءة قائمة المكونات في الصورة. صوّري الجزء المكتوب فيه Ingredients بوضوح.', 0)
    const now = new Date().toISOString()
    return {
      inci: r.inciFromImage, inciSourceUrl: null, inciVerified: true, versions: [], concentrations: [], directions: null, ph: null, size: null, claims: [],
      sources: [{ url: '', title: 'صورة قائمة المكونات على العبوة', domain: 'صورتك', kind: 'package', accessedAt: now }],
      notes: ['قائمة المكونات مقروءة من صورة العبوة نفسها.'], verification: { checked: r.inciFromImage.length, removed: [] }, fetchedAt: now, origin: 'package',
      verifyLinks: [{ label: 'INCIDecoder', url: `https://incidecoder.com/search?query=${encodeURIComponent(p.brand + ' ' + p.name)}` }],
    }
  },
  suggest: (q: string, signal?: AbortSignal) =>
    request<{ candidates: Candidate[]; degraded?: boolean }>(`/api/suggest?q=${encodeURIComponent(q)}`, { signal }),
  describe: (text: string, mode: 'description' | 'name') =>
    post<{ candidates: Candidate[]; note?: string }>('/api/describe', { text, mode }),
  research: (p: Pick<Product, 'brand' | 'name' | 'productType' | 'declaredConcentration'>, fresh = false) =>
    post<Research>('/api/research', { brand: p.brand, name: p.name, productType: p.productType, declaredConcentration: p.declaredConcentration, fresh }, 70_000),
  experiences: (p: Pick<Product, 'brand' | 'name'>, fresh = false) => post<Experiences>('/api/experiences', { brand: p.brand, name: p.name, fresh }, 40_000),
  analyze: (p: Product) =>
    post<Analysis>('/api/analyze', {
      brand: p.brand,
      name: p.name,
      productType: p.productType,
      category: p.category,
      declaredConcentration: p.declaredConcentration,
      research: p.research,
    }),
  compat: (mode: 'skincare' | 'makeup', products: Product[], pairs: PairResult[]) =>
    post<{ pairs: { aId: string; bId: string; status: PairResult['status']; raised: string | null; narrative: NonNullable<PairResult['narrative']> }[] }>(
      '/api/compat',
      {
        mode,
        products: products.map((p) => ({
          id: p.id,
          brand: p.brand,
          name: p.name,
          productType: p.productType,
          inci: p.research?.inci ?? null,
          directions: p.research?.directions?.text ?? null,
          ph: p.research?.ph?.value ?? null,
          concentrations: p.research?.concentrations.map((c) => `${c.ingredient} ${c.value}`),
        })),
        pairs: pairs.map(({ aId, bId, status, findings, shared, makeup }) => ({ aId, bId, status, findings, shared, makeup })),
      },
    ),
}

type Api = Pick<typeof webApi, 'identify' | 'readInci' | 'suggest' | 'describe' | 'research' | 'analyze' | 'compat'> & {
  experiences?: typeof webApi.experiences
  health: () => Promise<{ gemini: boolean; tavily: boolean; mode: 'web' | 'claude' }>
}

/** الواجهة الموحدة: داخل Claude تعمل عبر Claude، وعلى الويب عبر الدوال الخلفية */
export const api: Api = IN_CLAUDE ? (claudeApi as unknown as Api) : webApi
