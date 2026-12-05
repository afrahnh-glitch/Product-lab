import type { Product } from '@/lib/types'

export interface ReliabilityBreakdown {
  score: number
  label: string
  items: { label: string; ok: boolean; weight: number }[]
}

/** درجة موثوقية البيانات (0-100) مبنية على ما تم جمعه فعلياً */
export function productReliability(p: Product): ReliabilityBreakdown {
  const r = p.research
  const items = [
    { label: 'مصدر موثوق (صيدلية معتمدة، الموقع الرسمي، أو العبوة)', ok: !!r?.sources.some((s) => s.kind === 'official' || s.kind === 'package' || s.kind === 'pharmacy'), weight: 30 },
    { label: 'قائمة مكونات كاملة (INCI)', ok: !!r?.inci?.length, weight: 25 },
    { label: r?.origin === 'package' ? 'المكونات مقروءة من العبوة' : 'تم التحقق من المكونات مقابل نص المصدر', ok: !!r?.inciVerified, weight: 15 },
    { label: 'أكثر من مصدر مستقل', ok: r?.origin === 'package' || (r ? new Set(r.sources.map((s) => s.domain)).size : 0) >= 2, weight: 10 },
    { label: 'تعليمات الاستخدام معلنة', ok: !!r?.directions, weight: 10 },
    { label: 'تركيز المادة الفعالة معلن', ok: !!(r?.concentrations.length || p.declaredConcentration), weight: 10 },
  ]
  const score = items.reduce((s, i) => s + (i.ok ? i.weight : 0), 0)
  return { score, label: reliabilityLabel(score), items }
}

export function reliabilityLabel(score: number) {
  if (score >= 80) return 'موثوقية عالية'
  if (score >= 55) return 'موثوقية جيدة'
  if (score >= 30) return 'موثوقية محدودة'
  return 'بيانات ناقصة'
}

export function groupReliability(products: Product[]) {
  if (!products.length) return 0
  return Math.round(products.reduce((s, p) => s + productReliability(p).score, 0) / products.length)
}
