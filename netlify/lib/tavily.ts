/* عميل Tavily — بحث واستخراج محتوى الصفحات */
import { ApiError, env } from './http'

export interface TavilyResult {
  title: string
  url: string
  content: string
  raw_content?: string | null
  score?: number
  images?: (string | { url: string; description?: string })[]
}

export function hasTavily() {
  return !!env('TAVILY_API_KEY')
}

function key() {
  const k = env('TAVILY_API_KEY')
  if (!k) throw new ApiError(503, 'MISSING_TAVILY_KEY', 'مفتاح Tavily API غير مُعدّ على الخادم بعد.')
  return k
}

async function post<T>(path: string, body: unknown, timeoutMs: number): Promise<T> {
  const res = await fetch(`https://api.tavily.com/${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${key()}` },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  })
  if (res.status === 401 || res.status === 403) throw new ApiError(502, 'TAVILY_AUTH', 'مفتاح Tavily غير صالح.')
  if (res.status === 429 || res.status === 432 || res.status === 433)
    throw new ApiError(429, 'TAVILY_LIMIT', 'تم تجاوز حد الاستخدام لخدمة البحث. حاولي لاحقاً.', true)
  if (!res.ok) throw new ApiError(502, 'TAVILY_ERROR', 'تعذّر الوصول إلى خدمة البحث.', true)
  return (await res.json()) as T
}

export async function tavilySearch(opts: {
  query: string
  depth?: 'basic' | 'advanced'
  maxResults?: number
  includeDomains?: string[]
  includeImages?: boolean
  includeRaw?: boolean | 'markdown' | 'text'
  timeoutMs?: number
}) {
  return post<{ results: TavilyResult[]; images?: (string | { url: string; description?: string })[] }>(
    'search',
    {
      query: opts.query,
      search_depth: opts.depth ?? 'basic',
      max_results: opts.maxResults ?? 6,
      include_domains: opts.includeDomains?.length ? opts.includeDomains : undefined,
      include_images: opts.includeImages ?? false,
      include_raw_content: opts.includeRaw ?? false,
    },
    opts.timeoutMs ?? 12_000,
  )
}

export async function tavilyExtract(urls: string[], includeImages = false, timeoutMs = 10_000) {
  if (!urls.length) return { results: [] as { url: string; raw_content: string; images?: string[] }[], failed_results: [] }
  return post<{ results: { url: string; raw_content: string; images?: string[] }[]; failed_results: unknown[] }>(
    'extract',
    { urls: urls.slice(0, 5), include_images: includeImages, extract_depth: 'basic' },
    timeoutMs,
  )
}

/** صيدليات سعودية تعتمدها المستخدمة كمصادر موثوقة لقوائم المكونات */
export const PHARMACIES = ['nahdionline.com', 'al-dawaa.com']
export const PHARMACY_NAMES: Record<string, string> = { 'nahdionline.com': 'صيدلية النهدي', 'al-dawaa.com': 'صيدليات الدواء' }

export const INGREDIENT_DBS = ['incidecoder.com', 'skinsort.com', 'cosdna.com', 'incibeauty.com', 'skincarisma.com']
export const RETAILERS = ['sephora.com', 'ulta.com', 'boots.com', 'lookfantastic.com', 'cultbeauty.co.uk', 'yesstyle.com', 'stylevana.com', 'faces.sa', 'niceonesa.com', 'nahdionline.com', 'iherb.com', 'amazon.com', 'amazon.sa']
export const SCIENTIFIC = ['ncbi.nlm.nih.gov', 'pubmed.ncbi.nlm.nih.gov', 'aad.org', 'dermnetnz.org', 'ec.europa.eu', 'fda.gov', 'cosmeticsinfo.org', 'cir-safety.org']
