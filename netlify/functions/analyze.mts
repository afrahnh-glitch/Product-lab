/**
 * تحليل المنتج الواحد — يعتمد على البيانات التي جُمعت فعلياً (INCI موثّق + تعليمات + ادعاءات).
 * يفصل بين المعلومات المنشورة (published) والاستنتاجات (inference).
 */
import type { Config } from '@netlify/functions'
import { ApiError, handle, readJson } from '../lib/http'
import { geminiJson } from '../lib/gemini'
import { squash } from '../lib/verify'
import { CLASS_INFO, detectActives } from '../../src/engine/ingredients'
import type { Analysis, Research } from '../../src/lib/types'

interface Body {
  brand: string
  name: string
  productType: string
  category: 'skincare' | 'makeup'
  declaredConcentration?: string | null
  research: Research
}

const SYSTEM = `أنت مستشارة تثقيفية متخصصة في مكونات مستحضرات التجميل. تكتبين بالعربية الفصحى المبسطة، بنبرة راقية وواضحة، وتخاطبين المستخدمة بصيغة المؤنث.
هذا تطبيق تثقيفي لا يشخص الأمراض الجلدية ولا الحساسية.

ستتلقين: هوية المنتج، قائمة مكوناته الموثقة، المواد الفعالة المكتشفة برمجياً، والتعليمات والادعاءات المنشورة مع مصادرها.

قواعد صارمة:
- لا تذكري أي مكوّن غير موجود في القائمة المعطاة.
- لا تخترعي نسباً أو تركيزات. إن لم يُعلن التركيز فقولي إنه غير معلن.
- evidence = "published" فقط إن كانت المعلومة واردة في التعليمات أو الادعاءات المنشورة المعطاة. أي استنتاج من المكونات أو معرفة عامة = "inference".
- الفوائد "محتملة" وليست مضمونة. العيوب تشمل احتمال التهيج أو التحسس دون تشخيص.
- suitedSkin و cautionSkin: أنواع بشرة (عادية، جافة، دهنية، مختلطة، حساسة، معرضة لحب الشباب) مع سبب مختصر بين قوسين.
- directions: انقلي طريقة الاستخدام المعلنة إن وُجدت، وإلا null. لا تكتبي طريقة من عندك.
- mustKnow: 3 إلى 5 نقاط مختصرة جداً هي أهم ما يجب أن تعرفه المستخدمة.
- warnings: تحذيرات فقط عند وجود مكونات تستدعي الحذر (ريتينويد، أحماض، بنزويل بيروكسايد، هيدروكينون، عطور، كحول بنسبة عالية...)، وإلا [].
- keyActives: المكونات الأساسية (حتى 6) ووظيفتها بجملة.

أعيدي JSON فقط:
{"summary":"","keyActives":[{"name":"","role":"","evidence":"inference"}],"benefits":[{"text":"","evidence":"inference"}],"drawbacks":[{"text":"","evidence":"inference"}],"suitedSkin":[""],"cautionSkin":[""],"directions":null,"mustKnow":[""],"warnings":[""]}`

export default handle(async (req) => {
  const b = await readJson<Body>(req)
  const inci = b.research?.inci
  if (!inci?.length) throw new ApiError(422, 'NO_INCI', 'لا يمكن التحليل دون قائمة مكونات موثقة.')

  const actives = detectActives(inci)
  const activeText = actives.length
    ? actives
        .map((a) => `- ${a.ingredient} → ${CLASS_INFO[a.cls].label}${a.likelyLow ? ' (موضعه بعد المواد الحافظة: يرجح أن تركيزه منخفض)' : ''}`)
        .join('\n')
    : 'لم تُكتشف مواد فعالة معروفة من قاعدة المعرفة.'

  const prompt = `المنتج: ${b.brand} ${b.name}
النوع: ${b.productType} (${b.category === 'makeup' ? 'مكياج' : 'عناية بالبشرة'})
التركيز المطبوع على العبوة: ${b.declaredConcentration || 'غير معلن'}
التركيزات المعلنة في المصادر: ${b.research.concentrations?.map((c) => `${c.ingredient} ${c.value}`).join('، ') || 'لا يوجد'}
درجة الحموضة المعلنة: ${b.research.ph?.value || 'غير معلنة'}

قائمة المكونات (INCI) الموثقة بالترتيب:
${inci.join(', ')}

المواد المكتشفة برمجياً:
${activeText}

طريقة الاستخدام المنشورة: ${b.research.directions?.text || 'غير متوفرة'}
ادعاءات الشركة المنشورة:
${b.research.claims?.map((c) => `- ${c.text}`).join('\n') || 'لا يوجد'}`

  const { data, model } = await geminiJson<Omit<Analysis, 'generatedAt' | 'model'>>(SYSTEM, [{ text: prompt }], { tier: 'smart', timeoutMs: 25_000 })

  // حماية: احذفي أي مادة فعالة غير موجودة في INCI
  const hay = inci.map(squash)
  const inInci = (n: string) => {
    const s = squash(n.replace(/\(.*?\)/g, ''))
    return s.length > 2 && hay.some((h) => h.includes(s) || s.includes(h))
  }
  const ev = (e: unknown) => (e === 'published' ? 'published' : 'inference') as 'published' | 'inference'
  const arr = (x: unknown) => (Array.isArray(x) ? x : [])

  const analysis: Analysis = {
    summary: String(data.summary ?? ''),
    keyActives: arr(data.keyActives)
      .filter((k) => k && inInci(String(k.name)))
      .slice(0, 6)
      .map((k) => ({ name: String(k.name), role: String(k.role ?? ''), evidence: ev(k.evidence) })),
    benefits: arr(data.benefits).slice(0, 8).map((x) => ({ text: String(x.text ?? x), evidence: ev(x.evidence) })),
    drawbacks: arr(data.drawbacks).slice(0, 8).map((x) => ({ text: String(x.text ?? x), evidence: ev(x.evidence) })),
    suitedSkin: arr(data.suitedSkin).map(String).slice(0, 6),
    cautionSkin: arr(data.cautionSkin).map(String).slice(0, 6),
    directions: b.research.directions?.text ?? null, // التعليمات من المصدر فقط
    mustKnow: arr(data.mustKnow).map(String).slice(0, 5),
    warnings: arr(data.warnings).map(String).slice(0, 6),
    generatedAt: new Date().toISOString(),
    model,
  }
  return analysis
})

export const config: Config = { path: '/api/analyze', method: ['POST'] }
