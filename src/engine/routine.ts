/**
 * بناء روتين صباحي ومسائي — ترتيب حسب نوع المنتج وخصائص المكونات.
 * التكرار يُؤخذ من تعليمات الشركة فقط إن وُجدت؛ لا توصيات علاجية شخصية.
 */
import type { Product, RoutinePlan, RoutineStep } from '@/lib/types'
import { classesOf } from './ingredients'
import { evaluatePair } from './compat'

interface Kind {
  key: string
  label: string
  order: number
  re: RegExp
}

const KINDS: Kind[] = [
  { key: 'oil-cleanser', label: 'منظف زيتي', order: 5, re: /(cleansing (oil|balm)|بلسم|زيت منظف|micellar|ميسيلار)/i },
  { key: 'cleanser', label: 'منظف', order: 10, re: /(cleanser|wash|foam|gel cleanser|غسول|منظف)/i },
  { key: 'toner', label: 'تونر', order: 20, re: /(toner|tonic|mist|تونر|بخاخ)/i },
  { key: 'exfoliant', label: 'مقشر', order: 30, re: /(exfoliat|peel|aha|bha|مقشر|تقشير)/i },
  { key: 'essence', label: 'إيسنس', order: 35, re: /(essence|إيسنس)/i },
  { key: 'serum', label: 'سيروم', order: 40, re: /(serum|ampoule|booster|سيروم|أمبول)/i },
  { key: 'treatment', label: 'علاج موضعي', order: 50, re: /(treatment|spot|retinol|retinoid|علاج|ريتينول)/i },
  { key: 'eye', label: 'كريم العين', order: 55, re: /(eye|العين)/i },
  { key: 'moisturizer', label: 'مرطب', order: 60, re: /(moistur|cream|lotion|gel-cream|emulsion|مرطب|كريم|لوشن)/i },
  { key: 'face-oil', label: 'زيت وجه', order: 70, re: /(face oil|facial oil|زيت)/i },
  { key: 'sunscreen', label: 'واقي شمس', order: 90, re: /(sunscreen|spf|sun|واقي)/i },
]

export function kindOf(p: Product): Kind {
  const c = classesOf(p.research?.inci)
  const t = `${p.productType} ${p.name}`
  if (/(spf|sunscreen|واقي)/i.test(t) || ((c.has('sunscreen_chemical') || c.has('sunscreen_mineral')) && /(spf|sun)/i.test(t)))
    return KINDS.find((k) => k.key === 'sunscreen')!
  return KINDS.find((k) => k.re.test(t)) ?? { key: 'other', label: p.productType || 'منتج', order: 45, re: /./ }
}

function slotsFor(p: Product): ('am' | 'pm')[] {
  const k = kindOf(p)
  const c = classesOf(p.research?.inci)
  if (k.key === 'sunscreen') return ['am']
  if (c.has('retinoid')) return ['pm']
  if (c.has('aha') || c.has('bha') || c.has('pha')) return ['pm']
  if (c.has('vitc_laa')) return ['am']
  if (k.key === 'oil-cleanser' || k.key === 'face-oil') return ['pm']
  return ['am', 'pm']
}

function frequencyOf(p: Product): { text: string; source: RoutineStep['frequencySource'] } {
  const d = p.research?.directions?.text
  if (d) return { text: d, source: 'manufacturer' }
  return { text: 'غير محدد في المصادر — اتبعي التعليمات المطبوعة على العبوة', source: 'unknown' }
}

export function buildRoutine(products: Product[]): RoutinePlan {
  const skincare = products.filter((p) => p.category === 'skincare')
  const am: RoutineStep[] = []
  const pm: RoutineStep[] = []
  const notes: string[] = []
  const separations: RoutinePlan['separations'] = []

  for (const p of skincare) {
    const k = kindOf(p)
    const f = frequencyOf(p)
    for (const slot of slotsFor(p)) {
      const step: RoutineStep = { productId: p.id, order: k.order, slot, stepLabel: k.label, frequency: f.text, frequencySource: f.source }
      ;(slot === 'am' ? am : pm).push(step)
    }
  }

  // حل التعارضات داخل نفس الفترة
  const resolve = (list: RoutineStep[], other: RoutineStep[], slot: 'am' | 'pm') => {
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = skincare.find((p) => p.id === list[i].productId)!
        const b = skincare.find((p) => p.id === list[j].productId)!
        const r = evaluatePair({ a, b, mode: 'skincare' })
        if (r.status !== 'separate') continue
        const reason = r.findings.find((f) => f.status === 'separate')?.title ?? 'يفضل الفصل'
        separations.push({ aId: a.id, bId: b.id, reason })
        // إن كان أحدهما موجوداً في الفترة الأخرى أيضاً، احذفه من هذه الفترة
        const bElsewhere = other.some((s) => s.productId === b.id)
        const aElsewhere = other.some((s) => s.productId === a.id)
        if (bElsewhere) {
          list.splice(j, 1)
          j--
        } else if (aElsewhere) {
          list.splice(i, 1)
          i--
          break
        } else {
          list[j].alternateNights = true
          list[i].alternateNights = true
          notes.push(
            `${slot === 'pm' ? 'مساءً' : 'صباحاً'}: «${a.name}» و«${b.name}» يُفضّل عدم استخدامهما في الجلسة نفسها؛ اقتُرح التناوب بينهما (ليلة لكل منتج).`,
          )
        }
      }
    }
  }
  resolve(pm, am, 'pm')
  resolve(am, pm, 'am')

  am.sort((x, y) => x.order - y.order)
  pm.sort((x, y) => x.order - y.order)

  const amHasSpf = am.some((s) => s.stepLabel === 'واقي شمس')
  if (am.length && !amHasSpf) notes.push('الروتين الصباحي لا يحتوي واقي شمس.')
  notes.push('الترتيب المقترح مبني على قاعدة عامة: من الأخف قواماً إلى الأثقل، وواقي الشمس آخر خطوة صباحاً.')
  notes.push('هذا ترتيب تنظيمي وليس خطة علاجية؛ للحالات الجلدية أو الأدوية الموصوفة اتبعي توجيه الطبيب.')

  return { am, pm, separations, notes }
}
