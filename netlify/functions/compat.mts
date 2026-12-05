/**
 * شرح نتائج مختبر التوافق. الحكم الأساسي يصدر عن محرك القواعد في الواجهة،
 * وGemini يكتب الشرح فقط. لا يمكنه خفض مستوى الحذر، ويمكنه رفعه فقط مع مكوّن موجود فعلاً.
 */
import type { Config } from '@netlify/functions'
import { ApiError, handle, readJson } from '../lib/http'
import { geminiJson } from '../lib/gemini'
import { squash } from '../lib/verify'
import type { CompatStatus, PairResult } from '../../src/lib/types'

interface Body {
  mode: 'skincare' | 'makeup'
  products: { id: string; brand: string; name: string; productType: string; inci: string[] | null; directions?: string | null; ph?: string | null; concentrations?: string[] }[]
  pairs: Pick<PairResult, 'aId' | 'bId' | 'status' | 'findings' | 'shared' | 'makeup'>[]
}

type Narr = NonNullable<PairResult['narrative']>
interface Out {
  pairs: (Narr & { aId: string; bId: string; raiseTo?: CompatStatus | null; raiseReason?: string; raiseIngredients?: string[] })[]
}

const ORDER: Record<CompatStatus, number> = { compatible: 0, precaution: 1, separate: 2, insufficient: 3 }

const SYSTEM_SKIN = `أنت خبيرة تثقيفية في كيمياء مستحضرات العناية بالبشرة، تكتبين بالعربية بصيغة المؤنث، بإيجاز ووضوح.
ستتلقين منتجات بقوائم مكوناتها، وأزواجاً مع "حكم محرك القواعد" ونتائجه.

لكل زوج اكتبي:
- summary: جملة أو جملتان تلخصان العلاقة بين المنتجين.
- irritation: احتمالية زيادة التهيج عند الجمع (منخفضة/متوسطة/مرتفعة) مع السبب من المكونات.
- interactions: التداخلات المعروفة بين المواد الفعالة إن وُجدت، أو "لا توجد تداخلات معروفة بين مكونات هذين المنتجين".
- sameRoutine: مدى ملاءمة استخدامهما في الروتين نفسه.
- timing: إمكانية توزيعهما على أوقات مختلفة (صباح/مساء/ليالٍ متبادلة) إن كان ذلك مفيداً.
- benefits: الفوائد المحتملة من الجمع إن وُجدت.
- notes: ملاحظات إضافية مختصرة (مثل غياب بيانات التركيز أو pH).

قواعد صارمة:
- لا تعتبري وجود مكونين معاً تعارضاً تلقائياً.
- لا تخالفي حكم محرك القواعد ولا تخفضيه. يمكنك اقتراح رفعه (raiseTo) فقط إن وجدتِ سبباً علمياً موثقاً مرتبطاً بمكونات موجودة فعلاً، واذكريها في raiseIngredients.
- لا تخترعي نسباً أو تفاعلات غير مثبتة. وضحي عند غياب بيانات التركيز.
- لا تشخصي الحساسية، ولا توصي بخلط المنتجات في الكف أو العبوة.

أعيدي JSON فقط: {"pairs":[{"aId":"","bId":"","summary":"","irritation":"","interactions":"","sameRoutine":"","timing":"","benefits":"","notes":[""],"raiseTo":null,"raiseReason":"","raiseIngredients":[]}]}`

const SYSTEM_MAKEUP = `أنت خبيرة في تركيبات المكياج وتوافق الطبقات، تكتبين بالعربية بصيغة المؤنث وبإيجاز.
لكل زوج من منتجات المكياج ستصلك قاعدة التركيبة المقدّرة برمجياً (مائية/سيليكونية/زيتية...) والمخاطر المقدّرة.

اكتبي لكل زوج:
- summary: خلاصة توافق الطبقتين.
- irritation: احتمالية التكتل (pilling) وأسبابها المحتملة من المكونات.
- interactions: أسباب محتملة لعدم تجانس الطبقات أو التقشر أو ضعف الثبات.
- sameRoutine: ترتيب التطبيق المناسب.
- timing: نصائح التطبيق (الانتظار بين الطبقات، الكمية، الأداة).
- benefits: ما يضيفه الجمع إن وُجد.
- notes: ملاحظات.

قواعد صارمة:
- لا تجزمي بأن منتجين سيتكتلان لمجرد اختلاف القاعدة؛ وضحي أن التوافق الفعلي يتأثر بالتركيبة الكاملة وطريقة التطبيق ونوع البشرة.
- لا تذكري مكونات غير موجودة في القوائم. لا تخترعي بيانات.
- raiseTo دائماً null.

أعيدي JSON فقط: {"pairs":[{"aId":"","bId":"","summary":"","irritation":"","interactions":"","sameRoutine":"","timing":"","benefits":"","notes":[""],"raiseTo":null}]}`

export default handle(async (req) => {
  const b = await readJson<Body>(req)
  if (!b.products?.length || !b.pairs?.length) throw new ApiError(400, 'EMPTY', 'أضيفي منتجين على الأقل.')
  const byId = new Map(b.products.map((p) => [p.id, p]))
  const evalPairs = b.pairs.filter((p) => p.status !== 'insufficient').slice(0, 15)
  if (!evalPairs.length) return { pairs: [] }

  const productBlock = b.products
    .map(
      (p) =>
        `• [${p.id}] ${p.brand} ${p.name} — ${p.productType}\n  INCI: ${p.inci?.join(', ') ?? 'غير متوفر'}\n  التعليمات: ${p.directions ?? 'غير متوفرة'}${p.ph ? `\n  pH: ${p.ph}` : ''}${p.concentrations?.length ? `\n  تركيزات معلنة: ${p.concentrations.join('، ')}` : ''}`,
    )
    .join('\n')

  const pairBlock = evalPairs
    .map((p) => {
      const base =
        b.mode === 'makeup' && p.makeup
          ? `\n  قاعدة (أ): ${p.makeup.baseA.label} — ${p.makeup.baseA.evidence.join('؛ ')}\n  قاعدة (ب): ${p.makeup.baseB.label} — ${p.makeup.baseB.evidence.join('؛ ')}\n  مخاطر مقدّرة: ${p.makeup.risks.map((r) => `${r.kind}/${r.level}: ${r.text}`).join(' | ')}`
          : ''
      return `◆ الزوج (أ=${p.aId}, ب=${p.bId}) — حكم محرك القواعد: ${p.status}\n  نتائج القواعد: ${p.findings.map((f) => `${f.title}: ${f.detail}`).join(' | ') || 'لا توجد قواعد منطبقة'}\n  مكونات مشتركة: ${p.shared.join('، ') || 'لا يوجد'}${base}`
    })
    .join('\n')

  const { data } = await geminiJson<Out>(b.mode === 'makeup' ? SYSTEM_MAKEUP : SYSTEM_SKIN, [
    { text: `المنتجات:\n${productBlock}\n\nالأزواج:\n${pairBlock}` },
  ], { tier: 'smart', timeoutMs: 25_000 })

  const out = (data.pairs ?? []).map((n) => {
    const pair = evalPairs.find((p) => (p.aId === n.aId && p.bId === n.bId) || (p.aId === n.bId && p.bId === n.aId))
    if (!pair) return null
    let status = pair.status
    let raised: string | null = null
    if (b.mode === 'skincare' && n.raiseTo && (n.raiseTo === 'precaution' || n.raiseTo === 'separate') && ORDER[n.raiseTo] > ORDER[status]) {
      const all = [...(byId.get(pair.aId)?.inci ?? []), ...(byId.get(pair.bId)?.inci ?? [])].map(squash)
      const ev = (n.raiseIngredients ?? []).filter((x) => all.some((h) => h.includes(squash(x)) && squash(x).length > 2))
      if (ev.length) {
        // رفع محافظ: درجة واحدة كحد أقصى فوق حكم القواعد
        status = ORDER[status] + 1 >= ORDER[n.raiseTo] ? n.raiseTo : status === 'compatible' ? 'precaution' : 'separate'
        raised = `${n.raiseReason ?? ''} (${ev.join('، ')})`
      }
    }
    const s = (x: unknown) => (typeof x === 'string' ? x : '')
    return {
      aId: pair.aId,
      bId: pair.bId,
      status,
      raised,
      narrative: {
        summary: s(n.summary),
        irritation: s(n.irritation),
        interactions: s(n.interactions),
        sameRoutine: s(n.sameRoutine),
        timing: s(n.timing),
        benefits: s(n.benefits),
        notes: Array.isArray(n.notes) ? n.notes.map(String).filter(Boolean).slice(0, 4) : [],
      },
    }
  })
  return { pairs: out.filter(Boolean) }
})

export const config: Config = { path: '/api/compat', method: ['POST'] }
