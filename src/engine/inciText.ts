/**
 * استخراج حتمي لقوائم INCI من نص الصفحة، وتجهيز مقاطع مركّزة للذكاء الاصطناعي.
 * هذا يجعل البحث أسرع، ويعمل حتى لو تأخر Gemini، ولا يضيع قائمة المكونات في صفحات طويلة.
 */
import { squash } from './verify'

const HEAD = /(full\s+ingredients?\s+list|ingredients?\s*\(inci\)|inci\s+list|key ingredients|ingredients?|inci|ingr[ée]dients|composition)\s*[:：\-–]?/gi
const STOP = /(\n\s*\n|may contain|\+\/-|please (be aware|note|refer)|ingredient lists? (are|is|may) (subject|updated)|directions|how to use|how to apply|warnings?:|caution|\bcertified\b|disclaimer|this list|for the most|\*\s*(organic|natural|from)|read more|show (more|less)|frequently asked)/i
const PLAUSIBLE = /^[\p{L}0-9 \-\/().,'’%+&]+$/u
const COMMON = /^(ماء|مياه|جليسرين|جلسرين|aqua|water|eau|glycerin|butylene glycol|propanediol|niacinamide|dimethicone|cyclopentasiloxane|alcohol|isododecane|caprylic\/capric triglyceride|squalane|talc|mica|zinc oxide|titanium dioxide|sodium hyaluronate|phenoxyethanol|isohexadecane)/i

function splitList(seg: string): string[] {
  const s = seg.replace(/\r/g, '').replace(/\[[^\]]*\]\([^)]*\)/g, (m) => m.replace(/\]\([^)]*\)/, '').replace('[', ''))
  let items = s.split(/\s*[,،;]\s*|\s+•\s+|\s·\s/)
  if (items.length < 5) items = s.split(/\n\s*[-*•]?\s*/)
  return items
    .map((x) =>
      x
        .replace(/\s+/g, ' ')
        .trim()
        .replace(/^[^\p{L}\p{N}(]+/u, '')
        .replace(/[.;:]+$/, '')
        .trim(),
    )
    .filter((x) => x.length >= 2 && x.length <= 90 && x.split(' ').length <= 9)
}

/** يعيد القوائم المرشحة من النص (أطولها أولاً) */
export function parseInciBlocks(text: string): string[][] {
  const out: string[][] = []
  HEAD.lastIndex = 0
  let m: RegExpExecArray | null
  while ((m = HEAD.exec(text))) {
    const start = m.index + m[0].length
    let seg = text.slice(start, start + 4000)
    const stop = seg.slice(30).search(STOP)
    if (stop >= 0) seg = seg.slice(0, stop + 30)
    const items = splitList(seg)
    // نأخذ أطول تتابع متصل من العناصر المعقولة
    const run: string[] = []
    for (const it of items) {
      if (PLAUSIBLE.test(it)) run.push(it)
      else if (run.length >= 5) break
      else run.length = 0
    }
    if (run.length >= 5 && run.slice(0, 6).some((x) => COMMON.test(x)) && !out.some((o) => o.join() === run.join())) out.push(run)
    if (out.length >= 4) break
  }
  return out.sort((a, b) => b.length - a.length)
}

/** مقاطع مركّزة حول المكونات والتعليمات والنسب — بدل قص الصفحة من بدايتها */
export function focusText(text: string, maxLen = 7000): string {
  const re = /(ingredients?|inci|directions|how to use|how to apply|suggested use|ph\b|\d+(\.\d+)?\s?%|apply|use (morning|evening|daily|once|twice)|warning|caution)/gi
  const ranges: [number, number][] = []
  let m: RegExpExecArray | null
  while ((m = re.exec(text)) && ranges.length < 60) {
    const a = Math.max(0, m.index - 300)
    const b = Math.min(text.length, m.index + 1400)
    const last = ranges[ranges.length - 1]
    if (last && a <= last[1]) last[1] = Math.max(last[1], b)
    else ranges.push([a, b])
  }
  let out = text.slice(0, 600)
  for (const [a, b] of ranges) {
    if (out.length >= maxLen) break
    out += '\n…\n' + text.slice(a, b)
  }
  return out.slice(0, maxLen)
}

/** تطبيع الاسم للمطابقة (يعالج الفرق بين الإملاء البريطاني والأمريكي) */
function tokens(s: string) {
  return s
    .toLowerCase()
    .replace(/is(e|ing|er)/g, 'iz$1')
    .replace(/our\b/g, 'or')
    .split(/[^a-z0-9%.]+/)
    .filter((t) => t.length > 1 && !['the', 'and', 'for', 'with', 'by', 'de', 'la', 'le'].includes(t))
}

/** هل الصفحة تخص المنتج؟ — مطابقة تقريبية للعنوان والرابط */
export function headingMatch(brand: string, name: string, title: string, url: string, text: string) {
  const hay = tokens(`${title} ${url.replace(/[-_/]/g, ' ')} ${text.slice(0, 1500)}`)
  const set = new Set(hay)
  const want = tokens(name)
  if (!want.length) return 0
  const hit = want.filter((t) => set.has(t)).length / want.length
  const b = squash(brand)
  const brandOk = !b || squash(`${title} ${url} ${text.slice(0, 3000)}`).includes(b)
  return brandOk ? hit : hit * 0.5
}
