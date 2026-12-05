/**
 * بيانات تجريبية — منتجات خيالية بعلامة "Demo Lab" لأغراض التجربة فقط.
 * محفوظة في مساحة تخزين منفصلة عن بيانات المستخدمة، ولا تمثل منتجات حقيقية.
 */
import type { Product } from './types'

const now = new Date().toISOString()
const demoSource = (path: string) => ({
  url: `https://example.com/demo/${path}`,
  title: 'مصدر تجريبي (غير حقيقي)',
  domain: 'example.com',
  kind: 'other' as const,
  accessedAt: now,
})

function demo(p: Partial<Product> & Pick<Product, 'id' | 'name' | 'productType' | 'category'>, inci: string[], directions?: string): Product {
  return {
    brand: 'Demo Lab',
    createdAt: now,
    updatedAt: now,
    photos: [],
    identity: { method: 'manual', confidence: 1, confirmedAt: now },
    saved: true,
    isDemo: true,
    ...p,
    research: {
      inci,
      inciSourceUrl: demoSource(p.id).url,
      inciVerified: true,
      versions: [],
      concentrations: p.declaredConcentration ? [{ ingredient: 'المادة الفعالة', value: p.declaredConcentration, sourceUrl: demoSource(p.id).url }] : [],
      directions: directions ? { text: directions, sourceUrl: demoSource(p.id).url } : null,
      ph: null,
      claims: [],
      sources: [demoSource(p.id)],
      notes: ['منتج تجريبي خيالي لأغراض العرض فقط.'],
      verification: { checked: inci.length, removed: [] },
      fetchedAt: now,
    },
  }
}

export const DEMO_PRODUCTS: Product[] = [
  demo(
    { id: 'demo_retinol', name: 'Night Renewal Serum', productType: 'سيروم ليلي', category: 'skincare', declaredConcentration: '0.3%' },
    ['Aqua', 'Glycerin', 'Squalane', 'Retinol', 'Niacinamide', 'Ceramide NP', 'Tocopherol', 'Phenoxyethanol', 'Ethylhexylglycerin'],
    'مساءً فقط، مرتين أسبوعياً في البداية ثم بالتدريج.',
  ),
  demo(
    { id: 'demo_glycolic', name: 'Glow Exfoliating Toner', productType: 'تونر مقشر', category: 'skincare', declaredConcentration: '7%' },
    ['Aqua', 'Glycolic Acid', 'Aloe Barbadensis Leaf Juice', 'Glycerin', 'Sodium Hydroxide', 'Panthenol', 'Phenoxyethanol'],
    'مساءً على بشرة نظيفة، 2–3 مرات أسبوعياً.',
  ),
  demo(
    { id: 'demo_vitc', name: 'Bright C Serum', productType: 'سيروم', category: 'skincare', declaredConcentration: '15%' },
    ['Aqua', 'Ascorbic Acid', 'Propanediol', 'Ferulic Acid', 'Tocopherol', 'Sodium Hyaluronate', 'Phenoxyethanol'],
    'صباحاً قبل المرطب وواقي الشمس.',
  ),
  demo(
    { id: 'demo_spf', name: 'Daily Shield SPF 50', productType: 'واقي شمس', category: 'skincare' },
    ['Aqua', 'Zinc Oxide', 'Caprylic/Capric Triglyceride', 'Dimethicone', 'Glycerin', 'Niacinamide', 'Phenoxyethanol'],
    'آخر خطوة صباحاً، وأعيدي وضعه كل ساعتين عند التعرض للشمس.',
  ),
  demo(
    { id: 'demo_primer', name: 'Hydra Grip Primer', productType: 'برايمر', category: 'makeup' },
    ['Aqua', 'Glycerin', 'Butylene Glycol', 'Sodium Hyaluronate', 'Acrylates Copolymer', 'Xanthan Gum', 'Phenoxyethanol'],
  ),
  demo(
    { id: 'demo_foundation', name: 'Velvet Matte Foundation', productType: 'كريم أساس', category: 'makeup' },
    ['Cyclopentasiloxane', 'Aqua', 'Dimethicone', 'Talc', 'PEG-10 Dimethicone', 'Trimethylsiloxysilicate', 'Titanium Dioxide', 'Iron Oxides', 'Phenoxyethanol'],
  ),
]
