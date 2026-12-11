import { normalizeBilingualText } from '@/lib/arabic-search';
import type { IProduct } from '@/lib/types';

/**
 * Everyday (Egyptian) coffee words for the shop search.
 *
 * Each product gets "tags" worked out from its own data (roast level, origin, name, description),
 * and each word a shopper may type maps to one of those tags. So "بن فاتح محوّج" means
 * light roast + spiced with cardamom, and "برازيلي" means a coffee from Brazil. Nothing is
 * claimed that the product data doesn't say.
 */

type Concept = {
  /** Tag a product needs for an exact match */
  tag: string;
  /** Tags that come close (e.g. medium roast when light was asked for) */
  near?: string[];
};

const ROAST = {
  light: { tag: 'roast:light', near: ['roast:medium'] },
  medium: { tag: 'roast:medium', near: ['roast:medium_dark'] },
  dark: { tag: 'roast:dark', near: ['roast:medium_dark'] },
} satisfies Record<string, Concept>;

/** Words → concept. Keys are written as typed; they are normalized below. */
const WORDS: Array<[string[], Concept]> = [
  [['فاتح', 'فاتحه', 'فاتحة', 'خفيف', 'خفيفه', 'light', 'blonde'], ROAST.light],
  [['وسط', 'متوسط', 'متوسطه', 'medium'], ROAST.medium],
  [['غامق', 'غامقه', 'محروق', 'محروقه', 'تقيل', 'تقيله', 'قوي', 'قويه', 'dark', 'strong', 'bold'], ROAST.dark],
  [['محوج', 'محوّج', 'محوجه', 'محوّجه', 'حوايج', 'حبهان', 'هيل', 'cardamom', 'spiced'], { tag: 'cardamom' }],
  [['ساده', 'سادة', 'سادا', 'plain'], { tag: 'plain' }],
  [['تركي', 'تركيه', 'turkish'], { tag: 'turkish' }],
  [['عربي', 'عربيه', 'arabic', 'arabian'], { tag: 'arabic' }],
  [['اسبريسو', 'اسبرسو', 'اكسبريسو', 'اكسبرسو', 'إسبريسو', 'espresso', 'expresso'], { tag: 'espresso' }],
  [['ديكاف', 'ديكافين', 'منزوع', 'decaf', 'decaffeinated'], { tag: 'decaf' }],
  [['كبسولات', 'كبسوله', 'كبسولة', 'كبسول', 'كابسولات', 'كابسوله', 'كابسول', 'capsule', 'capsules', 'caps'], { tag: 'tab:capsules' }],
  [['حبوب', 'حب', 'beans', 'bean', 'whole'], { tag: 'tab:beans' }],
  [['مطحون', 'مطحونه', 'مطحونة', 'ground', 'grinded'], { tag: 'tab:ground' }],
  [['برازيلي', 'برازيليه', 'برازيل', 'brazil', 'brazilian'], { tag: 'origin:brazil' }],
  [['اثيوبي', 'اثيوبيه', 'اثيوبيا', 'حبشي', 'حبشيه', 'ethiopia', 'ethiopian'], { tag: 'origin:ethiopia' }],
  [['كولومبي', 'كولومبيه', 'كولومبيا', 'colombia', 'colombian'], { tag: 'origin:colombia' }],
  [['نيكاراجوا', 'نيكاراغوا', 'نيكاراجوي', 'nicaragua'], { tag: 'origin:nicaragua' }],
  [['بيرو', 'بيروفي', 'peru', 'peruvian'], { tag: 'origin:peru' }],
  [['يمني', 'يمنيه', 'يمن', 'yemen', 'yemeni'], { tag: 'origin:yemen' }],
  [['جواتيمالا', 'جواتيمالي', 'guatemala', 'guatemalan'], { tag: 'origin:guatemala' }],
  [['كيني', 'كينيا', 'kenya', 'kenyan'], { tag: 'origin:kenya' }],
  [['هندي', 'هند', 'india', 'indian'], { tag: 'origin:india' }],
];

/** Words that only fill the sentence ("عايز بن ...") and are skipped */
const FILLERS = [
  'بن', 'قهوه', 'قهوة', 'كوفي', 'coffee', 'عايز', 'عاوز', 'عايزه', 'عاوزه', 'عايزين', 'محتاج', 'محتاجه',
  'فيه', 'في', 'اللي', 'حاجه', 'نوع', 'انواع', 'كيس', 'من', 'مع', 'و', 'ب', 'لو', 'سمحت', 'the', 'a',
  'some', 'with', 'i', 'want', 'need', 'please', 'roast', 'roasted', 'تحميص', 'تحميصه', 'محمص', 'محمصه',
  'from', 'of', 'in', 'for', 'and', 'or', 'بتاع', 'بتاعه', 'او',
];

/** Phrases folded to one word before splitting */
const PHRASES: Array<[RegExp, string]> = [
  [/(من غير|بدون|بلا|without)\s+(ال)?(كافيين|caffeine)/g, ' decaf '],
  [/(من غير|بدون|بلا|without)\s+(ال)?(هيل|حبهان|حوايج|cardamom)/g, ' plain '],
];

const LEXICON = new Map<string, Concept>();
for (const [words, concept] of WORDS) for (const w of words) LEXICON.set(normalizeBilingualText(w), concept);
const FILLER = new Set(FILLERS.map(normalizeBilingualText));

/** "بالحبهان" → "حبهان", "والبرازيلي" → "برازيلي" */
function lookup(token: string): Concept | 'filler' | null {
  const tries = [token];
  for (const p of ['و', 'بال', 'لل', 'ال', 'ب', 'ف']) {
    if (token.startsWith(p) && token.length - p.length >= 2) tries.push(token.slice(p.length));
  }
  for (const t of tries) {
    const c = LEXICON.get(t);
    if (c) return c;
  }
  return tries.some((t) => FILLER.has(t)) ? 'filler' : null;
}

/** The tags a product earns from its own data */
export function productTags(p: IProduct, categorySlugs: string[]): string[] {
  const text = normalizeBilingualText(
    [p.name, p.name_en, p.nameAr, p.description, p.description_en, p.description_ar, p.originCountry, p.originCountryAr, ...(p.flavorNotes ?? []), ...(p.tastingNotes_en ?? [])]
      .filter(Boolean)
      .join(' '),
  );
  const has = (re: RegExp) => re.test(text);
  const tags = new Set<string>();
  const roast = String(p.roastLevel || '').toLowerCase();
  if (roast) tags.add(`roast:${roast}`);
  const cardamom = has(/cardamom|هيل|حبهان/);
  if (cardamom) tags.add('cardamom');
  if (has(/turkish|تركي/)) tags.add('turkish');
  if (has(/\barabic coffee|oriental arabic|قهوه عربي/)) tags.add('arabic');
  if (has(/espresso|اسبريسو/)) tags.add('espresso');
  if (has(/decaf/)) tags.add('decaf');
  if (categorySlugs.includes('coffee-capsules')) tags.add('tab:capsules');
  if (categorySlugs.includes('coffee-beans')) tags.add('tab:beans');
  if (categorySlugs.includes('grinded')) tags.add('tab:ground');
  if (categorySlugs.includes('grinded') && !cardamom) tags.add('plain');
  const origins: Array<[string, RegExp]> = [
    ['brazil', /brazil/],
    ['ethiopia', /ethiopia/],
    ['colombia', /colombia/],
    ['nicaragua', /nicaragua/],
    ['peru', /\bperu/],
    ['yemen', /yemen/],
    ['guatemala', /guatemala/],
    ['kenya', /kenya/],
    ['india', /\bindia\b/],
  ];
  for (const [name, re] of origins) if (has(re)) tags.add(`origin:${name}`);
  return [...tags];
}

export interface ParsedQuery {
  /** Each concept with the word the shopper used for it */
  concepts: Array<Concept & { word: string }>;
  /** Words we don't know: they must appear in the product's name, notes or category */
  free: string[];
  /** Filler words typed ("بن", "قهوة", "عايز"…) */
  fillers: string[];
  /** Unknown words as typed, keyed by their folded form */
  typed: Map<string, string>;
}

export function parseQuery(query: string): ParsedQuery {
  // As the shopper wrote each word, to quote it back ("فاتحة", not the folded "فاتحه")
  const typed = new Map<string, string>();
  for (const w of query.slice(0, 80).split(/\s+/).filter(Boolean)) typed.set(normalizeBilingualText(w), w);
  let text = normalizeBilingualText(query.slice(0, 80));
  for (const [re, to] of PHRASES) text = text.replace(re, to);
  const out: ParsedQuery = { concepts: [], free: [], fillers: [], typed: new Map() };
  for (const token of text.split(' ').filter(Boolean)) {
    const hit = lookup(token);
    if (hit === 'filler') out.fillers.push(token);
    else if (hit) {
      if (!out.concepts.some((c) => c.tag === hit.tag)) out.concepts.push({ ...hit, word: typed.get(token) ?? token });
    } else out.free.push(token);
    if (!hit) out.typed.set(token, typed.get(token) ?? token);
  }
  return out;
}
