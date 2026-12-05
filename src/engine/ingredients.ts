/**
 * قاعدة معرفة المكونات — تُستخدم لاكتشاف فئات المواد الفعالة من قائمة INCI.
 * القاعدة تتعامل مع الأسماء فقط؛ لا تفترض تركيزاً غير معلن.
 */

export type ActiveClass =
  | 'retinoid'
  | 'aha'
  | 'bha'
  | 'pha'
  | 'vitc_laa'
  | 'vitc_derivative'
  | 'niacinamide'
  | 'bpo'
  | 'azelaic'
  | 'copper_peptide'
  | 'peptide'
  | 'hydroquinone'
  | 'brightening'
  | 'sunscreen_chemical'
  | 'sunscreen_mineral'
  | 'fragrance'
  | 'essential_oil'
  | 'drying_alcohol'
  | 'humectant'
  | 'barrier'
  | 'soothing'
  | 'sulfur'
  | 'bakuchiol'
  | 'antioxidant'

export interface ClassInfo {
  label: string
  role: string
  /** هل تُعد مادة فعالة قوية تؤثر في قرارات التوافق */
  potent: boolean
  /** يجب عدّ المادة نشطة فقط إن جاءت قبل المواد الحافظة (احتمال أنها مُعدِّل حموضة) */
  positionSensitive?: boolean
}

export const CLASS_INFO: Record<ActiveClass, ClassInfo> = {
  retinoid: { label: 'ريتينويد', role: 'يدعم تجدد الخلايا ويُستخدم لعلامات التقدم في العمر وحب الشباب، وقد يسبب جفافاً وتهيجاً في البداية.', potent: true },
  aha: { label: 'أحماض ألفا هيدروكسي (AHA)', role: 'مقشر كيميائي سطحي يحسن ملمس البشرة ونضارتها، وقد يزيد الحساسية للشمس.', potent: true, positionSensitive: true },
  bha: { label: 'حمض البيتا هيدروكسي (BHA)', role: 'مقشر ذائب في الدهون يعمل داخل المسام، يُستخدم للبشرة الدهنية والرؤوس السوداء.', potent: true, positionSensitive: true },
  pha: { label: 'أحماض بولي هيدروكسي (PHA)', role: 'مقشر لطيف بجزيئات أكبر، غالباً أقل تهييجاً من AHA.', potent: true, positionSensitive: true },
  vitc_laa: { label: 'فيتامين C (حمض الأسكوربيك)', role: 'مضاد أكسدة يدعم النضارة وتوحيد اللون، يحتاج عادة إلى وسط حمضي ويتأكسد بسهولة.', potent: true },
  vitc_derivative: { label: 'مشتق فيتامين C', role: 'صورة أكثر ثباتاً من فيتامين C، تأثيرها عادة ألطف من حمض الأسكوربيك.', potent: false },
  niacinamide: { label: 'نياسيناميد', role: 'يدعم حاجز البشرة ويساعد في توحيد اللون وتنظيم مظهر الدهون.', potent: false },
  bpo: { label: 'بنزويل بيروكسايد', role: 'مادة مؤكسدة مضادة للبكتيريا تُستخدم لحب الشباب، قد تسبب جفافاً وتبييض الأقمشة.', potent: true },
  azelaic: { label: 'حمض الأزيليك', role: 'يُستخدم لتوحيد اللون والبثور والاحمرار، قد يسبب وخزاً خفيفاً.', potent: true },
  copper_peptide: { label: 'ببتيدات النحاس', role: 'ببتيد مرتبط بالنحاس يُسوّق لدعم تجدد البشرة.', potent: false },
  peptide: { label: 'ببتيدات', role: 'سلاسل أحماض أمينية تُستخدم في منتجات العناية لدعم مظهر المرونة.', potent: false },
  hydroquinone: { label: 'هيدروكينون', role: 'مفتح للتصبغات يُصرف بوصفة طبية في كثير من الدول.', potent: true },
  brightening: { label: 'مكونات توحيد اللون', role: 'مواد تُستخدم لتحسين مظهر التصبغات مثل الأربوتين وحمض الترانيكساميك.', potent: false },
  sunscreen_chemical: { label: 'فلاتر شمس عضوية', role: 'تمتص الأشعة فوق البنفسجية.', potent: false },
  sunscreen_mineral: { label: 'فلاتر شمس معدنية', role: 'أكسيد الزنك أو ثاني أكسيد التيتانيوم.', potent: false },
  fragrance: { label: 'عطر / مكونات عطرية', role: 'تضيف رائحة، وقد تكون من مسببات التحسس عند بعض الأشخاص.', potent: false },
  essential_oil: { label: 'زيوت عطرية', role: 'زيوت نباتية عطرية قد تهيج البشرة الحساسة.', potent: false },
  drying_alcohol: { label: 'كحول طيّار', role: 'يساعد على سرعة الجفاف والإحساس الخفيف، وقد يجفف البشرة الحساسة بنسب عالية.', potent: false },
  humectant: { label: 'مرطبات جاذبة للماء', role: 'تجذب الماء للطبقة الخارجية من البشرة مثل الجلسرين وحمض الهيالورونيك.', potent: false },
  barrier: { label: 'داعمات الحاجز', role: 'سيراميدات وكوليسترول وأحماض دهنية تدعم حاجز البشرة.', potent: false },
  soothing: { label: 'مهدئات', role: 'مكونات تُستخدم لتلطيف مظهر الاحمرار مثل السنتيلا والبانثينول.', potent: false },
  sulfur: { label: 'كبريت', role: 'يُستخدم لحب الشباب ويمتص الدهون، وقد يسبب جفافاً.', potent: true },
  bakuchiol: { label: 'باكوتشيول', role: 'مكوّن نباتي يُسوّق كبديل ألطف للريتينول.', potent: false },
  antioxidant: { label: 'مضاد أكسدة', role: 'يساعد على حماية التركيبة والبشرة من الإجهاد التأكسدي، وقد يُستخدم لدعم ثبات فيتامين C.', potent: false },
}

/** أنماط INCI لكل فئة (مطابقة على الاسم بعد التطبيع) */
const PATTERNS: [ActiveClass, RegExp][] = [
  ['retinoid', /\b(retinol|retinal|retinaldehyde|retinyl (palmitate|acetate|propionate|retinoate)|hydroxypinacolone retinoate|tretinoin|adapalene|tazarotene|trifarotene|retinoic acid)\b/],
  ['aha', /\b(glycolic acid|lactic acid|mandelic acid|malic acid|tartaric acid)\b/],
  ['bha', /\b(salicylic acid|betaine salicylate|capryloyl salicylic acid|willow bark extract|salix alba (bark )?extract)\b/],
  ['pha', /\b(gluconolactone|lactobionic acid|maltobionic acid)\b/],
  ['vitc_laa', /^(l-)?ascorbic acid$|\b(l-ascorbic acid)\b/],
  ['vitc_derivative', /\b(ascorbyl glucoside|sodium ascorbyl phosphate|magnesium ascorbyl phosphate|3-o-ethyl ascorbic acid|ethyl ascorbic acid|ascorbyl tetraisopalmitate|tetrahexyldecyl ascorbate|ascorbyl palmitate)\b/],
  ['niacinamide', /\bniacinamide\b/],
  ['bpo', /\bbenzoyl peroxide\b/],
  ['azelaic', /\b(azelaic acid|potassium azeloyl diglycinate)\b/],
  ['copper_peptide', /\b(copper tripeptide-1|copper peptide)\b/],
  ['peptide', /\b(palmitoyl [a-z]*peptide-\d+|acetyl hexapeptide-\d+|[a-z]*peptide-\d+|matrixyl)\b/],
  ['hydroquinone', /\bhydroquinone\b/],
  ['brightening', /\b(alpha-arbutin|arbutin|tranexamic acid|kojic acid|licorice root extract|glycyrrhiza glabra|cysteamine)\b/],
  ['sunscreen_chemical', /\b(avobenzone|butyl methoxydibenzoylmethane|octocrylene|homosalate|octisalate|ethylhexyl salicylate|octinoxate|ethylhexyl methoxycinnamate|bemotrizinol|bis-ethylhexyloxyphenol methoxyphenyl triazine|tinosorb|uvinul|diethylamino hydroxybenzoyl hexyl benzoate|ethylhexyl triazone|methylene bis-benzotriazolyl tetramethylbutylphenol|drometrizole trisiloxane|ecamsule|terephthalylidene dicamphor sulfonic acid|oxybenzone|benzophenone-3)\b/],
  ['sunscreen_mineral', /\b(zinc oxide|titanium dioxide)\b/],
  ['fragrance', /\b(parfum|fragrance|aroma|linalool|limonene|citronellol|geraniol|eugenol|citral|coumarin|benzyl salicylate|hexyl cinnamal)\b/],
  ['essential_oil', /\b(lavandula angustifolia (flower )?oil|lavender oil|citrus [a-z]+ (peel )?oil|mentha piperita (oil)?|peppermint oil|eucalyptus [a-z]* ?oil|melaleuca alternifolia (leaf )?oil|tea tree oil|rosmarinus officinalis (leaf )?oil|cinnamomum)\b/],
  ['drying_alcohol', /^(alcohol denat\.?|alcohol|sd alcohol( \d+[a-z]*)?|ethanol|isopropyl alcohol)$/],
  ['humectant', /\b(glycerin|sodium hyaluronate|hyaluronic acid|hydrolyzed hyaluronic acid|panthenol|urea|betaine|propanediol|butylene glycol|sodium pca)\b/],
  ['barrier', /\b(ceramide [a-z0-9]+|ceramide|cholesterol|phytosphingosine|squalane)\b/],
  ['soothing', /\b(centella asiatica|madecassoside|asiaticoside|allantoin|bisabolol|panthenol|colloidal oatmeal|avena sativa)\b/],
  ['sulfur', /^sulfur$/],
  ['bakuchiol', /\bbakuchiol\b/],
  ['antioxidant', /\b(ferulic acid|resveratrol|ubiquinone|camellia sinensis leaf extract|green tea extract|astaxanthin)\b/],
]

/** مواد حافظة شائعة تُستخدم بنسب ≤1% — موضعها يساعد على تقدير موقع "حد 1%" تقريباً */
const ONE_PERCENT_MARKERS = /^(phenoxyethanol|ethylhexylglycerin|sodium benzoate|potassium sorbate|chlorphenesin|caprylyl glycol|1,2-hexanediol|methylparaben|propylparaben|parfum|fragrance|disodium edta|tetrasodium edta|xanthan gum|carbomer)$/

export function normalizeInci(name: string): string {
  return name
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/[‏‎*†]/g, '')
    .replace(/\(.*?nano.*?\)/g, '')
    .replace(/\s*\/\s*/g, '/')
    .trim()
}

export interface DetectedActive {
  cls: ActiveClass
  ingredient: string
  index: number
  /** تقدير: قد يكون التركيز منخفضاً بسبب موضعه بعد المواد الحافظة */
  likelyLow: boolean
}

export function onePercentLine(inci: string[]): number {
  const idx = inci.findIndex((i) => ONE_PERCENT_MARKERS.test(normalizeInci(i)))
  return idx === -1 ? inci.length : idx
}

export function detectActives(inci: string[] | null | undefined): DetectedActive[] {
  if (!inci?.length) return []
  const line = onePercentLine(inci)
  const out: DetectedActive[] = []
  inci.forEach((raw, index) => {
    const n = normalizeInci(raw)
    for (const [cls, re] of PATTERNS) {
      if (re.test(n)) {
        // citric acid & lactic acid often used as pH adjusters near the end
        const likelyLow = index > line || (CLASS_INFO[cls].positionSensitive === true && index > Math.max(line, 12))
        if (!out.some((d) => d.cls === cls && d.ingredient === raw)) out.push({ cls, ingredient: raw, index, likelyLow })
      }
    }
  })
  return out
}

export function classesOf(inci: string[] | null | undefined, opts: { includeLow?: boolean } = {}) {
  const set = new Map<ActiveClass, DetectedActive[]>()
  for (const d of detectActives(inci)) {
    if (!opts.includeLow && d.likelyLow && CLASS_INFO[d.cls].positionSensitive) continue
    const arr = set.get(d.cls) ?? []
    arr.push(d)
    set.set(d.cls, arr)
  }
  return set
}

export function sharedIngredients(a: string[] | null | undefined, b: string[] | null | undefined): string[] {
  if (!a?.length || !b?.length) return []
  const IGNORE = /^(aqua|water|eau|aqua\/water|aqua\/water\/eau|glycerin|butylene glycol|propanediol|phenoxyethanol|ethylhexylglycerin|disodium edta|xanthan gum|sodium hydroxide|citric acid|carbomer|caprylyl glycol|1,2-hexanediol|tocopherol)$/
  const setB = new Set(b.map(normalizeInci))
  return a.filter((x) => setB.has(normalizeInci(x)) && !IGNORE.test(normalizeInci(x)))
}

/** عزل بنزويل بيروكسايد/أدابالين كحالة خاصة: الأدابالين ثابت مع BPO (توجد تركيبات تجمعهما) */
export function isAdapaleneOnly(ds: DetectedActive[] | undefined) {
  return !!ds?.length && ds.every((d) => /adapalene/i.test(d.ingredient))
}
