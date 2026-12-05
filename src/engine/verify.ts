/**
 * التحقق من مخرجات الذكاء الاصطناعي مقابل نص المصدر الفعلي.
 * أي مكوّن لا يظهر في نص المصدر يُحذف — هكذا نمنع اختلاق المكونات.
 */

export function squash(s: string) {
  return s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9%]/g, '')
}

export function verifyList(list: string[], sourceText: string) {
  const hay = squash(sourceText)
  const kept: string[] = []
  const removed: string[] = []
  for (const raw of list) {
    const item = cleanIngredient(raw)
    if (!item) continue
    const s = squash(item)
    if (s.length < 2) continue
    // محاولة ثانية: الاسم قبل الأقواس (مثل "Aqua (Water)")
    const base = squash(item.replace(/\(.*?\)/g, ''))
    if (hay.includes(s) || (base.length > 2 && hay.includes(base))) kept.push(item)
    else removed.push(item)
  }
  return { kept, removed }
}

export function cleanIngredient(s: string) {
  return String(s)
    .replace(/^[^\p{L}\p{N}(]+/u, '')
    .replace(/[.;]+$/, '')
    .replace(/\s+/g, ' ')
    .trim()
}

export function jaccard(a: string[], b: string[]) {
  const A = new Set(a.map(squash))
  const B = new Set(b.map(squash))
  const inter = [...A].filter((x) => B.has(x)).length
  const uni = new Set([...A, ...B]).size
  return uni ? inter / uni : 0
}

/** هل القيمة الرقمية (تركيز، pH) موجودة فعلاً في نص المصدر */
export function valueInSource(value: string, sourceText: string) {
  const nums = value.match(/\d+(?:[.,]\d+)?/g)
  if (!nums) return false
  const hay = sourceText.replace(/(\d),(\d)/g, '$1.$2')
  const isPct = value.includes('%')
  return nums.every((n) => {
    const esc = n.replace(',', '.').replace('.', '\\.')
    // رقم كامل غير مقتطع من رقم أكبر، ومتبوع بـ% إن كانت القيمة نسبة
    return new RegExp(`(?<![\\d.])${esc}(?![\\d])${isPct ? '\\s*%' : ''}`).test(hay)
  })
}

export function brandSlug(brand: string) {
  return brand
    .toLowerCase()
    .replace(/^the\s+/, '')
    .replace(/[^a-z0-9]/g, '')
}

export function looksOfficial(domain: string, brand: string) {
  const slug = brandSlug(brand)
  if (slug.length < 3) return false
  const d = domain.replace(/[^a-z0-9.]/g, '')
  return d.split('.').some((part) => part.includes(slug) || (slug.includes(part) && part.length >= 5))
}
