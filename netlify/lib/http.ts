/* أدوات مشتركة للدوال الخلفية: أخطاء موحدة، قراءة JSON، مهلات */

export class ApiError extends Error {
  status: number
  code: string
  retryable: boolean
  constructor(status: number, code: string, message: string, retryable = false) {
    super(message)
    this.status = status
    this.code = code
    this.retryable = retryable
  }
}

export function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  })
}

export function handle(fn: (req: Request) => Promise<unknown>) {
  return async (req: Request) => {
    try {
      if (req.method === 'OPTIONS') return new Response(null, { status: 204 })
      const data = await fn(req)
      return json(data)
    } catch (e) {
      if (e instanceof ApiError) {
        return json({ error: { code: e.code, message: e.message, retryable: e.retryable } }, e.status)
      }
      const msg = e instanceof Error ? e.message : String(e)
      console.error('[unhandled]', msg)
      const timeout = /abort|timeout/i.test(msg)
      return json(
        {
          error: {
            code: timeout ? 'UPSTREAM_TIMEOUT' : 'INTERNAL',
            message: timeout ? 'استغرقت الخدمة الخارجية وقتاً أطول من المتوقع. حاولي مرة أخرى.' : 'حدث خطأ غير متوقع في الخادم.',
            retryable: true,
          },
        },
        timeout ? 504 : 500,
      )
    }
  }
}

export async function readJson<T>(req: Request): Promise<T> {
  if (req.method !== 'POST') throw new ApiError(405, 'METHOD', 'الطريقة غير مدعومة')
  try {
    return (await req.json()) as T
  } catch {
    throw new ApiError(400, 'BAD_JSON', 'تعذّر قراءة الطلب')
  }
}

export function env(name: string): string | undefined {
  // Netlify.env متاح في بيئة Netlify؛ process.env للاختبار المحلي
  const g = globalThis as unknown as { Netlify?: { env: { get(k: string): string | undefined } } }
  return g.Netlify?.env.get(name) ?? process.env[name]
}

export function domainOf(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url
  }
}

export function clip(s: string | undefined | null, n: number) {
  if (!s) return ''
  return s.length > n ? s.slice(0, n) : s
}
