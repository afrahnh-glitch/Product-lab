/**
 * محرك قواعد التوافق — حتمي وشفاف.
 * كل قاعدة تذكر أساسها. لا تُعتبر المكونات المشتركة تعارضاً تلقائياً.
 * النتيجة النهائية لا يمكن للذكاء الاصطناعي أن يخفضها؛ يمكنه فقط إضافة شرح أو رفع الحذر بمبرر.
 */
import type { CompatStatus, PairResult, Product, RuleFinding } from '@/lib/types'
import { type ActiveClass, type DetectedActive, classesOf, isAdapaleneOnly, sharedIngredients } from './ingredients'
import { makeupPairInsight } from './makeup'

export const STATUS_ORDER: Record<CompatStatus, number> = { compatible: 0, precaution: 1, separate: 2, insufficient: 3 }

export const STATUS_META: Record<CompatStatus, { label: string; short: string }> = {
  compatible: { label: 'متوافق', short: 'متوافق' },
  precaution: { label: 'يحتاج إلى احتياط', short: 'احتياط' },
  separate: { label: 'يُفضّل الفصل بين الاستخدامات', short: 'فصل' },
  insufficient: { label: 'معلومات غير كافية للحكم', short: 'غير كافٍ' },
}

export function maxStatus(a: CompatStatus, b: CompatStatus): CompatStatus {
  // "insufficient" تُعامل منفصلة: لا تُستخدم هنا
  return STATUS_ORDER[a] >= STATUS_ORDER[b] ? a : b
}

type Classes = Map<ActiveClass, DetectedActive[]>

const names = (d?: DetectedActive[]) => (d ?? []).map((x) => x.ingredient)
const has = (c: Classes, k: ActiveClass) => c.has(k)
const exfoliants = (c: Classes) => (['aha', 'bha', 'pha'] as ActiveClass[]).filter((k) => c.has(k))
const exNames = (c: Classes) => exfoliants(c).flatMap((k) => names(c.get(k)))

interface Rule {
  id: string
  test: (a: Classes, b: Classes) => RuleFinding | null
}

function finding(
  id: string,
  status: CompatStatus,
  title: string,
  detail: string,
  ingredientsA: string[],
  ingredientsB: string[],
  basis: string,
): RuleFinding {
  return { id, status, title, detail, ingredientsA, ingredientsB, basis }
}

/** القواعد مكتوبة باتجاه واحد وتُطبّق على (أ،ب) و(ب،أ) */
const RULES: Rule[] = [
  {
    id: 'retinoid+exfoliant',
    test: (a, b) =>
      has(a, 'retinoid') && exfoliants(b).length
        ? finding(
            'retinoid+exfoliant',
            'separate',
            'ريتينويد مع مقشر حمضي',
            'استخدام الريتينويد مع أحماض AHA/BHA/PHA في الجلسة نفسها قد يزيد احتمالية الجفاف والاحمرار والتهيج. الشائع توزيعهما على ليالٍ مختلفة أو أوقات مختلفة، خاصة في بداية الاستخدام أو للبشرة الحساسة.',
            names(a.get('retinoid')),
            exNames(b),
            'إرشادات جلدية عامة حول تراكم التهيج عند الجمع بين مواد مقشرة ومجددة للبشرة.',
          )
        : null,
  },
  {
    id: 'retinoid+bpo',
    test: (a, b) => {
      if (!has(a, 'retinoid') || !has(b, 'bpo')) return null
      const adap = isAdapaleneOnly(a.get('retinoid'))
      return adap
        ? finding(
            'retinoid+bpo',
            'precaution',
            'أدابالين مع بنزويل بيروكسايد',
            'الأدابالين ثابت كيميائياً مع البنزويل بيروكسايد وتوجد مستحضرات دوائية تجمعهما، لكن الجمع قد يزيد الجفاف والتهيج.',
            names(a.get('retinoid')),
            names(b.get('bpo')),
            'ثبات الأدابالين مع البنزويل بيروكسايد معروف من مستحضرات مركبة مرخصة.',
          )
        : finding(
            'retinoid+bpo',
            'separate',
            'ريتينويد مع بنزويل بيروكسايد',
            'البنزويل بيروكسايد مادة مؤكسدة قد تقلل ثبات بعض الريتينويدات (مثل التريتينوين في تركيباته التقليدية) عند وضعهما معاً، إضافة إلى زيادة الجفاف. الشائع الفصل بينهما زمنياً (صباحاً/مساءً) ما لم يحدد الطبيب غير ذلك.',
            names(a.get('retinoid')),
            names(b.get('bpo')),
            'خاصية الأكسدة للبنزويل بيروكسايد وتعليمات استخدام شائعة للتريتينوين.',
          )
    },
  },
  {
    id: 'vitc+bpo',
    test: (a, b) =>
      has(a, 'vitc_laa') && has(b, 'bpo')
        ? finding(
            'vitc+bpo',
            'separate',
            'فيتامين C مع بنزويل بيروكسايد',
            'حمض الأسكوربيك مضاد أكسدة سريع التأكسد، والبنزويل بيروكسايد مادة مؤكسدة؛ وضعهما معاً قد يقلل فعالية فيتامين C. يُفضّل استخدام كل منهما في وقت مختلف.',
            names(a.get('vitc_laa')),
            names(b.get('bpo')),
            'كيمياء الأكسدة والاختزال لحمض الأسكوربيك.',
          )
        : null,
  },
  {
    id: 'vitc+exfoliant',
    test: (a, b) =>
      has(a, 'vitc_laa') && exfoliants(b).length
        ? finding(
            'vitc+exfoliant',
            'precaution',
            'فيتامين C (حمض الأسكوربيك) مع أحماض مقشرة',
            'كلاهما يعمل غالباً في وسط حمضي، والجمع قد يزيد الوخز أو التهيج لدى البشرة الحساسة. بعض المنتجات تجمعهما عمداً، لذلك الحكم يعتمد على التركيزات ودرجة الحموضة غير المتوفرة غالباً.',
            names(a.get('vitc_laa')),
            exNames(b),
            'تراكم الحموضة والتقشير؛ التركيزات وpH غير معلنة عادة.',
          )
        : null,
  },
  {
    id: 'retinoid+vitc',
    test: (a, b) =>
      has(a, 'retinoid') && has(b, 'vitc_laa')
        ? finding(
            'retinoid+vitc',
            'precaution',
            'ريتينويد مع فيتامين C',
            'لا يوجد تفاعل خطير معروف، لكن الجمع قد يزيد التهيج لدى بعض الأشخاص. الترتيب الشائع: فيتامين C صباحاً والريتينويد مساءً.',
            names(a.get('retinoid')),
            names(b.get('vitc_laa')),
            'ممارسة شائعة لتقليل التهيج والاستفادة من مضادات الأكسدة نهاراً.',
          )
        : null,
  },
  {
    id: 'exfoliant+exfoliant',
    test: (a, b) =>
      exfoliants(a).length && exfoliants(b).length
        ? finding(
            'exfoliant+exfoliant',
            'precaution',
            'مقشران حمضيان معاً',
            'استخدام منتجين يحتويان أحماضاً مقشرة في الروتين نفسه قد يؤدي إلى تقشير زائد وإضعاف حاجز البشرة. راقبي علامات التهيج وفكري في التناوب بينهما.',
            exNames(a),
            exNames(b),
            'تراكم التقشير الكيميائي.',
          )
        : null,
  },
  {
    id: 'retinoid+retinoid',
    test: (a, b) =>
      has(a, 'retinoid') && has(b, 'retinoid')
        ? finding(
            'retinoid+retinoid',
            'separate',
            'منتجان يحتويان ريتينويد',
            'وضع أكثر من منتج ريتينويد معاً يضاعف التعرض دون فائدة مثبتة ويزيد احتمال التهيج. اختاري واحداً في الجلسة.',
            names(a.get('retinoid')),
            names(b.get('retinoid')),
            'تكرار المادة الفعالة نفسها.',
          )
        : null,
  },
  {
    id: 'bpo+exfoliant',
    test: (a, b) =>
      has(a, 'bpo') && exfoliants(b).length
        ? finding(
            'bpo+exfoliant',
            'precaution',
            'بنزويل بيروكسايد مع أحماض مقشرة',
            'الجمع قد يزيد الجفاف والتقشر. يمكن استخدامهما في أوقات مختلفة إن ظهر تهيج.',
            names(a.get('bpo')),
            exNames(b),
            'تراكم الجفاف والتهيج.',
          )
        : null,
  },
  {
    id: 'hq+bpo',
    test: (a, b) =>
      has(a, 'hydroquinone') && has(b, 'bpo')
        ? finding(
            'hq+bpo',
            'separate',
            'هيدروكينون مع بنزويل بيروكسايد',
            'الجمع بين الهيدروكينون والبيروكسيدات قد يسبب تلوناً مؤقتاً في الجلد. يُفضّل الفصل بينهما، والهيدروكينون يُستخدم وفق إشراف طبي.',
            names(a.get('hydroquinone')),
            names(b.get('bpo')),
            'تحذيرات معروفة في نشرات الهيدروكينون.',
          )
        : null,
  },
  {
    id: 'copper+acid',
    test: (a, b) =>
      has(a, 'copper_peptide') && (has(b, 'vitc_laa') || exfoliants(b).length)
        ? finding(
            'copper+acid',
            'precaution',
            'ببتيدات النحاس مع أحماض أو فيتامين C',
            'يُقترح أحياناً الفصل بينهما لأن الوسط الحمضي ومضادات الأكسدة قد تؤثر على ثبات معقد النحاس. الأدلة المنشورة محدودة، لذا هذا احتياط وليس تعارضاً مؤكداً.',
            names(a.get('copper_peptide')),
            [...names(b.get('vitc_laa')), ...exNames(b)],
            'أدلة محدودة — احتياط.',
          )
        : null,
  },
  {
    id: 'azelaic+potent',
    test: (a, b) =>
      has(a, 'azelaic') && (has(b, 'retinoid') || exfoliants(b).length)
        ? finding(
            'azelaic+potent',
            'precaution',
            'حمض الأزيليك مع ريتينويد أو مقشر',
            'لا تعارض كيميائي معروف، لكن الجمع قد يزيد الوخز والتهيج، خاصة في الأسابيع الأولى.',
            names(a.get('azelaic')),
            [...names(b.get('retinoid')), ...exNames(b)],
            'تراكم التهيج.',
          )
        : null,
  },
  {
    id: 'vitc+niacinamide',
    test: (a, b) =>
      has(a, 'vitc_laa') && has(b, 'niacinamide')
        ? finding(
            'vitc+niacinamide',
            'compatible',
            'فيتامين C مع نياسيناميد',
            'المخاوف القديمة من الجمع بينهما مبنية على تجارب بظروف لا تشبه الاستخدام الفعلي؛ التركيبات الحديثة تُستخدم معاً عادة دون مشكلة. قد يلاحظ عدد قليل من الأشخاص احمراراً مؤقتاً.',
            names(a.get('vitc_laa')),
            names(b.get('niacinamide')),
            'مراجعة الأدلة المتاحة حول خرافة تعارض النياسيناميد وفيتامين C.',
          )
        : null,
  },
]

export interface PairInput {
  a: Product
  b: Product
  mode: 'skincare' | 'makeup'
}

export function evaluatePair({ a, b, mode }: PairInput): PairResult {
  const inciA = a.research?.inci
  const inciB = b.research?.inci
  const shared = sharedIngredients(inciA, inciB)

  if (!inciA?.length || !inciB?.length) {
    const missing = [!inciA?.length ? a : null, !inciB?.length ? b : null].filter(Boolean) as Product[]
    return {
      aId: a.id,
      bId: b.id,
      status: 'insufficient',
      shared,
      findings: [
        {
          id: 'missing-inci',
          status: 'insufficient',
          title: 'قائمة المكونات غير متوفرة',
          detail: `لم نعثر على قائمة مكونات كاملة وموثقة لـ: ${missing.map((p) => `${p.brand} ${p.name}`).join('، ')}. لا يمكن الحكم على التوافق دون معرفة المكونات.`,
          ingredientsA: [],
          ingredientsB: [],
          basis: 'غياب البيانات',
        },
      ],
    }
  }

  const ca = classesOf(inciA)
  const cb = classesOf(inciB)
  const caLow = classesOf(inciA, { includeLow: true })
  const cbLow = classesOf(inciB, { includeLow: true })
  const findings: RuleFinding[] = []

  if (mode === 'skincare') {
    for (const rule of RULES) {
      const f1 = rule.test(ca, cb)
      const f2 = rule.test(cb, ca)
      const f = f1 ?? (f2 ? { ...f2, ingredientsA: f2.ingredientsB, ingredientsB: f2.ingredientsA } : null)
      if (f && !findings.some((x) => x.id === f.id)) findings.push(f)
    }
    // مواد في موضع منخفض (احتمال تركيز منخفض) — تنبيه مخفف
    for (const rule of RULES) {
      if (findings.some((x) => x.id === rule.id)) continue
      const f = rule.test(caLow, cbLow) ?? rule.test(cbLow, caLow)
      if (f && f.status !== 'compatible') {
        findings.push({
          ...f,
          status: 'precaution',
          lowConfidence: true,
          detail: `${f.detail} ملاحظة: المكوّن يظهر بعد المواد الحافظة في القائمة، ما يرجّح (تقديراً لا جزماً) أن تركيزه منخفض أو أنه مُعدِّل حموضة.`,
        })
      }
    }
    // تحسس محتمل: عطور/زيوت عطرية في المنتجين
    const fragA = [...names(ca.get('fragrance')), ...names(ca.get('essential_oil'))]
    const fragB = [...names(cb.get('fragrance')), ...names(cb.get('essential_oil'))]
    if (fragA.length && fragB.length) {
      findings.push(
        finding(
          'fragrance-both',
          'precaution',
          'مكونات عطرية في المنتجين',
          'وجود مكونات عطرية في أكثر من طبقة يزيد إجمالي التعرض لها؛ قد يهم ذلك أصحاب البشرة الحساسة أو من لديهم تاريخ تحسس. هذا ليس تشخيصاً للحساسية.',
          fragA,
          fragB,
          'مسببات التحسس العطرية المعروفة.',
        ),
      )
    }
  }

  let status: CompatStatus = 'compatible'
  for (const f of findings) if (f.status !== 'insufficient') status = maxStatus(status, f.status)

  const result: PairResult = { aId: a.id, bId: b.id, status, findings, shared }

  if (mode === 'makeup') {
    const insight = makeupPairInsight(a, b)
    result.makeup = insight
    const notable = insight.risks.some((r) => r.level === 'notable')
    const possible = insight.risks.some((r) => r.level === 'possible')
    result.status = notable || possible ? 'precaution' : 'compatible'
    if (insight.baseA.key === 'unknown' || insight.baseB.key === 'unknown') {
      result.findings.push(
        finding('base-unknown', 'precaution', 'تعذّر تحديد قاعدة التركيبة بدقة', 'المكونات المتاحة لا تكفي لتحديد طبيعة القاعدة بثقة؛ النتيجة تقديرية.', [], [], 'نقص البيانات'),
      )
    }
  }
  return result
}

export function allPairs<T>(items: T[]): [T, T][] {
  const out: [T, T][] = []
  for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) out.push([items[i], items[j]])
  return out
}

/** ملاحظات عامة على مستوى المجموعة */
export function groupNotes(products: Product[]): string[] {
  const notes: string[] = []
  const all = products.map((p) => classesOf(p.research?.inci))
  const photosens = all.some((c) => c.has('aha') || c.has('retinoid') || c.has('bha'))
  const hasSpf = all.some((c) => c.has('sunscreen_chemical') || c.has('sunscreen_mineral'))
  if (photosens)
    notes.push('بعض المنتجات تحتوي مواد (أحماض AHA أو ريتينويد) قد تزيد حساسية البشرة للشمس؛ استخدام واقي الشمس نهاراً مهم مع هذه المنتجات.')
  if (photosens && !hasSpf) notes.push('لا يوجد واقي شمس ضمن المنتجات المضافة إلى المختبر.')
  const fromKnowledge = products.filter((p) => p.research?.origin === 'knowledge').map((p) => p.name)
  if (fromKnowledge.length)
    notes.push(`قوائم مكونات هذه المنتجات من معرفة Claude العامة وليست من العبوة: ${fromKnowledge.join('، ')}. للحكم الأدق صوّري قائمة المكونات من صفحة كل منتج.`)
  return notes
}
