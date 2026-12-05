/* طبقة الاتصال بالـBackend — منفصلة عن واجهة المستخدم */
import type { Analysis, Candidate, IdentifyResult, PairResult, Product, Research } from './types'

export class ClientError extends Error {
  code: string
  retryable: boolean
  status: number
  constructor(code: string, message: string, status = 0, retryable = false) {
    super(message)
    this.code = code
    this.status = status
    this.retryable = retryable
  }
}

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

export const api = {
  health: () => request<{ gemini: boolean; tavily: boolean }>('/api/health', { timeoutMs: 10_000 }),
  identify: (images: string[], hint?: string) => post<IdentifyResult>('/api/identify', { images, hint }),
  suggest: (q: string, signal?: AbortSignal) =>
    request<{ candidates: Candidate[]; degraded?: boolean }>(`/api/suggest?q=${encodeURIComponent(q)}`, { signal }),
  describe: (text: string, mode: 'description' | 'name') =>
    post<{ candidates: Candidate[]; note?: string }>('/api/describe', { text, mode }),
  research: (p: Pick<Product, 'brand' | 'name' | 'productType' | 'declaredConcentration'>) =>
    post<Research>('/api/research', p, 70_000),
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

export function errorMessage(e: unknown) {
  if (e instanceof ClientError) return e.message
  return 'حدث خطأ غير متوقع.'
}
