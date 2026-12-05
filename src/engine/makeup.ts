/**
 * تحليل قاعدة تركيبات المكياج — تقديري.
 * لا يُجزم بالتكتل لمجرد اختلاف القاعدة؛ التوافق الفعلي يتأثر بالتركيبة الكاملة وطريقة التطبيق.
 */
import type { FormulaBase, MakeupPairInsight, Product } from '@/lib/types'
import { normalizeInci } from './ingredients'

const SILICONE = /(dimethicone|methicone|siloxane|silsesquioxane|trimethylsiloxysilicate|polysilicone-\d+|dimethiconol|cyclomethicone|phenyl trimethicone)/
const SILICONE_EMULSIFIER = /(peg-10 dimethicone|lauryl peg-9 polydimethylsiloxyethyl dimethicone|cetyl peg\/ppg-10\/1 dimethicone|peg-9 polydimethylsiloxyethyl dimethicone|bis-peg\/ppg-14\/14 dimethicone|lauryl peg-10 tris\(trimethylsiloxy\)silylethyl dimethicone)/
const OIL = /( oil$| seed oil| butter$|caprylic\/capric triglyceride|isononyl isononanoate|isododecane|isohexadecane|squalane|mineral oil|paraffinum liquidum|petrolatum|ethylhexyl palmitate|c12-15 alkyl benzoate|octyldodecanol|diisostearyl malate|coco-caprylate)/
const WATER = /^(aqua|water|eau|aqua\/water|water\/aqua|aqua\/water\/eau|water\/eau)$/
const POWDER = /^(talc|mica|silica|nylon-12|zea mays starch|oryza sativa starch|boron nitride|magnesium stearate)$/
const FILM = /(acrylates copolymer|acrylates\/dimethicone copolymer|trimethylsiloxysilicate|polysilicone-11|vp\/hexadecene copolymer|polyvinyl alcohol|acrylates\/polytrimethylsiloxymethacrylate copolymer|styrene\/acrylates copolymer)/
const MINERAL = /(zinc oxide|titanium dioxide)/

export function detectBase(inci: string[] | null | undefined): FormulaBase {
  if (!inci?.length)
    return { key: 'unknown', label: 'غير معروفة', evidence: ['قائمة المكونات غير متوفرة'], filmFormers: [], mineralFilters: [] }
  const n = inci.map(normalizeInci)
  const top = n.slice(0, 5)
  const evidence: string[] = []
  const filmFormers = inci.filter((_, i) => FILM.test(n[i]))
  const mineralFilters = inci.filter((_, i) => MINERAL.test(n[i]) && i < 10)
  const siliconesTop = top.filter((x) => SILICONE.test(x))
  const oilsTop = top.filter((x) => OIL.test(x))
  const hasSiliconeEmulsifier = n.some((x) => SILICONE_EMULSIFIER.test(x))

  let key: FormulaBase['key'] = 'unknown'
  if (POWDER.test(n[0])) {
    key = 'powder'
    evidence.push(`المكوّن الأول: ${inci[0]}`)
  } else if (WATER.test(n[0]) && (siliconesTop.length || hasSiliconeEmulsifier) && (hasSiliconeEmulsifier || siliconesTop.length >= 2)) {
    key = 'water-in-silicone'
    evidence.push(`الماء أولاً مع سيليكونات في أعلى القائمة: ${siliconesTop.join('، ') || 'مستحلب سيليكوني'}`)
  } else if (WATER.test(n[0])) {
    key = 'water'
    evidence.push('الماء هو المكوّن الأول')
    if (siliconesTop.length) evidence.push(`توجد سيليكونات قرب أعلى القائمة: ${siliconesTop.join('، ')}`)
  } else if (SILICONE.test(n[0])) {
    key = 'silicone'
    evidence.push(`المكوّن الأول سيليكون: ${inci[0]}`)
  } else if (OIL.test(n[0]) || oilsTop.length >= 2) {
    key = 'oil'
    evidence.push(`زيوت أو إسترات في أعلى القائمة: ${oilsTop.join('، ') || inci[0]}`)
  } else {
    evidence.push(`المكوّن الأول: ${inci[0]} — لا يكفي لتصنيف القاعدة بثقة`)
  }

  const labels: Record<FormulaBase['key'], string> = {
    water: 'مائية',
    silicone: 'سيليكونية',
    oil: 'زيتية / إسترية',
    'water-in-silicone': 'مستحلب ماء في سيليكون',
    powder: 'بودرة',
    unknown: 'غير محددة',
  }
  return { key, label: labels[key], evidence, filmFormers, mineralFilters }
}

export function makeupPairInsight(a: Product, b: Product): MakeupPairInsight {
  const baseA = detectBase(a.research?.inci)
  const baseB = detectBase(b.research?.inci)
  const risks: MakeupPairInsight['risks'] = []
  const tips: string[] = [
    'ضعي طبقات رقيقة، وانتظري حتى تستقر الطبقة الأولى قبل الثانية.',
    'التطبيق بالضغط أو التربيت بدلاً من الفرك يقلل احتمال تحرك الطبقة السفلية.',
  ]
  const k = [baseA.key, baseB.key]

  if (k.includes('unknown')) {
    risks.push({ kind: 'separation', level: 'low', text: 'لا تتوفر بيانات كافية لتقدير تفاعل الطبقتين.' })
    return { baseA, baseB, risks, tips }
  }

  const waterVsSilicone =
    (baseA.key === 'water' && (baseB.key === 'silicone' || baseB.key === 'water-in-silicone')) ||
    (baseB.key === 'water' && (baseA.key === 'silicone' || baseA.key === 'water-in-silicone'))
  if (waterVsSilicone)
    risks.push({
      kind: 'separation',
      level: 'possible',
      text: 'اختلاف القاعدة (مائية مقابل سيليكونية) قد يسبب عدم تجانس أو تحرك الطبقات لدى بعض المستخدمات، لكنه ليس قاعدة ثابتة؛ كثير من التركيبات المختلفة تعمل معاً جيداً.',
    })

  if ((baseA.key === 'oil') !== (baseB.key === 'oil') && (baseA.key === 'oil' || baseB.key === 'oil'))
    risks.push({
      kind: 'longevity',
      level: 'possible',
      text: 'وجود قاعدة زيتية مع طبقة غير زيتية قد يُضعف ثبات الطبقة العليا أو يجعلها تنزلق، خاصة على البشرة الدهنية.',
    })

  const films = baseA.filmFormers.length + baseB.filmFormers.length
  if (baseA.filmFormers.length && baseB.filmFormers.length)
    risks.push({
      kind: 'pilling',
      level: films > 3 ? 'notable' : 'possible',
      text: `كلا المنتجين يحتوي مكونات مكوّنة للغشاء (${[...baseA.filmFormers, ...baseB.filmFormers].slice(0, 4).join('، ')}). وضع الطبقة الثانية قبل جفاف الأولى أو الفرك الزائد قد يؤدي إلى التكتل.`,
    })

  if (baseA.mineralFilters.length || baseB.mineralFilters.length)
    risks.push({
      kind: 'pilling',
      level: 'possible',
      text: 'الفلاتر المعدنية بنسب مرتفعة قد تجعل الطبقة التالية أكثر عرضة للتكتل أو المظهر الأبيض إن لم تُترك لتستقر.',
    })

  if (baseA.key === 'powder' || baseB.key === 'powder')
    risks.push({
      kind: 'flaking',
      level: 'low',
      text: 'البودرة فوق طبقة رطبة قد تظهر بقعاً؛ اتركي الطبقة السائلة تستقر قليلاً قبل التثبيت.',
    })

  if (!risks.length)
    risks.push({ kind: 'separation', level: 'low', text: 'لا توجد مؤشرات واضحة من المكونات على مشكلة في الطبقات.' })

  if (waterVsSilicone) tips.push('جرّبي التركيبة على جزء صغير من الوجه أولاً للتأكد من سلوك الطبقتين معاً على بشرتك.')
  return { baseA, baseB, risks, tips }
}
