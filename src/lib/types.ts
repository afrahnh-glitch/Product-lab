// أنواع البيانات المشتركة بين الواجهة والـBackend

export type Category = 'skincare' | 'makeup'

export type SourceKind = 'official' | 'retailer' | 'database' | 'scientific' | 'community' | 'other' | 'package' | 'pharmacy'

export interface SourceRef {
  url: string
  title: string
  domain: string
  kind: SourceKind
  accessedAt: string // ISO
}

/** مرشح لهوية منتج (من الصورة أو البحث أو الوصف) */
export interface Candidate {
  brand: string
  name: string
  productType: string
  category: Category
  confidence: number // 0..1
  reason?: string
  declaredConcentration?: string | null
  size?: string | null
  visibleText?: string[]
  imageUrl?: string | null
  imageSource?: string | null
  sourceUrl?: string | null
  origin: 'vision' | 'search' | 'description' | 'database'
  barcode?: string | null
}

export interface IdentifyResult {
  candidates: Candidate[]
  imageQuality: 'clear' | 'partial' | 'unclear'
  notes?: string
  extractedText?: string[]
  /** قائمة مكونات مقروءة من صورة ظهر العبوة (إن ظهرت كاملة) */
  inciFromImage?: string[] | null
}

export interface IngredientVersion {
  label: string
  inci: string[]
  sourceUrl: string
  note?: string
}

export interface Research {
  inci: string[] | null
  inciSourceUrl?: string | null
  inciVerified: boolean
  versions: IngredientVersion[]
  concentrations: { ingredient: string; value: string; sourceUrl: string }[]
  directions?: { text: string; sourceUrl: string } | null
  ph?: { value: string; sourceUrl: string } | null
  size?: string | null
  claims: { text: string; sourceUrl: string }[]
  sources: SourceRef[]
  notes: string[]
  verification: { checked: number; removed: string[] }
  imageUrl?: string | null
  imageSourceUrl?: string | null
  fetchedAt: string
  /** مصدر قائمة المكونات: بحث ويب موثّق، أو معرفة Claude العامة، أو صورة العبوة نفسها */
  origin?: 'web' | 'knowledge' | 'package' | 'pharmacy'
  knowledgeConfidence?: 'high' | 'medium' | 'low'
  fromCache?: boolean
  verifyLinks?: { label: string; url: string }[]
}

export interface ExperienceTheme {
  text: string
  tone: 'positive' | 'negative' | 'mixed'
  skinTypes: string[]
  sourceIds: number[]
}

/** ملخص تجارب المستخدمين المنشورة — آراء شخصية وليست دليلاً علمياً */
export interface Experiences {
  summary: string
  themes: ExperienceTheme[]
  sources: { id: number; url: string; title: string; domain: string }[]
  basedOn: number
  caveats: string[]
  fetchedAt: string
  fromCache?: boolean
}

export type Evidence = 'published' | 'inference'

export interface Analysis {
  summary: string
  keyActives: { name: string; role: string; evidence: Evidence }[]
  benefits: { text: string; evidence: Evidence }[]
  drawbacks: { text: string; evidence: Evidence }[]
  suitedSkin: string[]
  cautionSkin: string[]
  directions: string | null
  mustKnow: string[]
  warnings: string[]
  generatedAt: string
  model?: string
}

export interface Product {
  id: string
  createdAt: string
  updatedAt: string
  brand: string
  name: string
  productType: string
  category: Category
  declaredConcentration?: string | null
  size?: string | null
  photos: string[] // صور المستخدمة (data URLs مضغوطة)
  imageUrl?: string | null // صورة رسمية/قاعدة بيانات
  imageSource?: string | null
  identity: { method: Candidate['origin'] | 'manual'; confidence: number; confirmedAt: string }
  research?: Research
  analysis?: Analysis
  experiences?: Experiences
  saved: boolean
  isDemo?: boolean
}

export type CompatStatus = 'compatible' | 'precaution' | 'separate' | 'insufficient'

export interface RuleFinding {
  id: string
  status: CompatStatus
  title: string
  detail: string
  ingredientsA: string[]
  ingredientsB: string[]
  basis: string // أساس القاعدة
  lowConfidence?: boolean
}

export interface PairResult {
  aId: string
  bId: string
  status: CompatStatus
  findings: RuleFinding[]
  shared: string[]
  narrative?: {
    summary: string
    irritation: string
    interactions: string
    sameRoutine: string
    timing: string
    benefits: string
    notes: string[]
  }
  makeup?: MakeupPairInsight
}

export interface FormulaBase {
  label: string // مائية / سيليكونية / زيتية / ...
  key: 'water' | 'silicone' | 'oil' | 'water-in-silicone' | 'powder' | 'unknown'
  evidence: string[]
  filmFormers: string[]
  mineralFilters: string[]
}

export interface MakeupPairInsight {
  baseA: FormulaBase
  baseB: FormulaBase
  risks: { kind: 'pilling' | 'separation' | 'longevity' | 'flaking'; level: 'low' | 'possible' | 'notable'; text: string }[]
  tips: string[]
}

export interface Report {
  id: string
  kind: 'product' | 'compat' | 'makeup' | 'routine'
  title: string
  productIds: string[]
  createdAt: string
  reliability: number
  executiveSummary: string
  pairs?: PairResult[]
  routine?: RoutinePlan
  isDemo?: boolean
}

export interface RoutineStep {
  productId: string
  order: number
  slot: 'am' | 'pm'
  stepLabel: string
  frequency: string
  frequencySource: 'manufacturer' | 'general' | 'unknown'
  alternateNights?: boolean
}

export interface RoutinePlan {
  am: RoutineStep[]
  pm: RoutineStep[]
  separations: { aId: string; bId: string; reason: string }[]
  notes: string[]
}

export interface ApiErrorBody {
  error: { code: string; message: string; retryable?: boolean }
}
