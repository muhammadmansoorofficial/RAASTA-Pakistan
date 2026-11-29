import crypto from 'node:crypto';
import type {
  MonitoredSource,
  NationalUpdate,
  Province,
  UpdateCategory,
  UpdateVerificationStatus,
} from '../src/types.ts';
import type { RawDiscoveredItem } from './sourceFetcher.ts';
import { isSpamOrJunkEntry, validateUrlFormat } from './sourceFetcher.ts';

const VALID_CATEGORIES: UpdateCategory[] = [
  'rss_news',
  'gov_jobs',
  'scholarships',
  'free_courses',
  'gov_schemes',
  'nadra_updates',
  'police_recruitment',
  'armed_forces',
  'university_admissions',
  'public_announcements',
  'citizen_services',
];

const CATEGORY_URDU_MAP: Record<UpdateCategory, string> = {
  rss_news: 'تازہ خبریں (آر ایس ایس)',
  gov_jobs: 'سرکاری ملازمت',
  scholarships: 'اسکالرشپ',
  free_courses: 'مفت کورس',
  gov_schemes: 'سرکاری اسکیم',
  nadra_updates: 'نادرا اپ ڈیٹ',
  police_recruitment: 'پولیس بھرتی',
  armed_forces: 'فوج / نیوی / ایئر فورس بھرتی',
  university_admissions: 'یونیورسٹی داخلہ',
  public_announcements: 'عوامی اعلان',
  citizen_services: 'شہری خدمت',
};

const SENSITIVE_MILITARY_REGEX =
  /\b(classified deployment|troop movement|brigade coordinates|nuclear command|ammunition depot|operational order|intelligence briefing)\b/i;

const CLOSED_OR_EXPIRED_REGEX =
  /\b(applications?\s+(?:are\s+)?closed|admissions?\s+(?:are\s+)?closed|last\s+date\s+(?:has\s+)?passed|date\s+expired|no\s+longer\s+accepting|registration\s+closed)\b/i;

const TIME_SENSITIVE_CATEGORIES = new Set<UpdateCategory>([
  'gov_jobs',
  'scholarships',
  'university_admissions',
  'police_recruitment',
  'armed_forces',
  'free_courses',
]);

export function isDeadlineExpired(deadline: string, referenceDate = new Date()): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(deadline)) return false;
  const todayIso = referenceDate.toISOString().slice(0, 10);
  return deadline < todayIso;
}

export function isAnnouncementExpired(
  item: Pick<NationalUpdate, 'deadline' | 'originalPublishedDate' | 'category' | 'titleEn' | 'summaryEn'>,
  referenceDate = new Date(),
): boolean {
  if (isDeadlineExpired(item.deadline, referenceDate)) return true;
  if (CLOSED_OR_EXPIRED_REGEX.test(`${item.titleEn} ${item.summaryEn}`)) return true;

  if (
    TIME_SENSITIVE_CATEGORIES.has(item.category) &&
    item.deadline === 'Not specified' &&
    /^\d{4}-\d{2}-\d{2}$/.test(item.originalPublishedDate)
  ) {
    const pubMs = Date.parse(`${item.originalPublishedDate}T00:00:00Z`);
    if (Number.isFinite(pubMs)) {
      const ageDays = (referenceDate.getTime() - pubMs) / (1000 * 60 * 60 * 24);
      if (ageDays > 45) return true;
    }
  }
  return false;
}

export function normalizeCanonicalKey(title: string, sourceUrl: string): string {
  let cleanUrl = sourceUrl.trim().toLowerCase();
  try {
    const parsed = new URL(sourceUrl.trim());
    const trackingParams = [
      'utm_source',
      'utm_medium',
      'utm_campaign',
      'utm_term',
      'utm_content',
      'fbclid',
      'gclid',
      'mc_cid',
      'mc_eid',
    ];
    for (const p of trackingParams) parsed.searchParams.delete(p);
    parsed.hash = '';
    cleanUrl = parsed.toString().toLowerCase();
  } catch {
    // fall back to trimmed string
  }
  const normUrl = cleanUrl.replace(/\/+$/, '').replace(/^https?:\/\/(www\.)?/, '');
  const normTitle = title
    .toLowerCase()
    .replace(/\(demo\)/gi, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 90);
  return crypto.createHash('sha256').update(`${normTitle}::${normUrl}`).digest('hex').slice(0, 24);
}

export function computeContentHash(title: string, content: string, deadline: string): string {
  const norm = `${title.trim().toLowerCase()}||${content.trim().toLowerCase().slice(0, 600)}||${deadline}`;
  return crypto.createHash('sha256').update(norm).digest('hex').slice(0, 24);
}

const FALSE_POSITIVE_COURSE_PHRASES_REGEX =
  /\b(?:of|on|in|due|full)\s+course\b|\bcourse\s+books?\b|\bgolf\s+course\b|\bpma\s+long\s+course\b/gi;

function sanitizeForCourseCheck(text: string): string {
  return text.replace(FALSE_POSITIVE_COURSE_PHRASES_REGEX, ' ');
}

function matchCategoryInSlice(rawSlice: string): UpdateCategory | null {
  const lower = rawSlice.toLowerCase();
  const courseSlice = sanitizeForCourseCheck(lower);

  if (/\b(nadra|pak-id|cnic|b-form|crc|family registration|frcs?)\b/.test(lower)) {
    return 'nadra_updates';
  }
  if (/\b(police recruitment|police jobs|constable recruitment|sindh police|punjab police|kp police)\b/.test(lower)) {
    return 'police_recruitment';
  }
  if (/\b(join pak army|join pak navy|join paf|pma long course|armed forces recruitment|cadet induction)\b/.test(lower)) {
    return 'armed_forces';
  }
  if (
    /\b(free\s+(?:technical\s+|online\s+|short\s+)?courses?|courses?|trainings?|bootcamps?|certifications?|online\s+learning|digiskills|coursera|dlsei|skill\s+development|skills?\s+training|vocational\s+training|navttc|tevta)\b/.test(
      courseSlice,
    )
  ) {
    return 'free_courses';
  }
  if (
    /\b(laptop\s+scheme|scholarships?|stipends?|financial\s+aid|tuition\s+grant|ehsaas\s+undergraduate|seef|peef|hec\s+scholarship)\b/.test(
      lower,
    )
  ) {
    return 'scholarships';
  }
  if (/\b(admissions?|entry\s+test|merit\s+list|undergraduate\s+intake|fall\s+semester|spring\s+semester)\b/.test(lower)) {
    return 'university_admissions';
  }
  if (/\b(bisp|benazir\s+income|taleemi\s+wazaif|kafalat|govt\s+scheme|relief\s+package|solar\s+scheme)\b/.test(lower)) {
    return 'gov_schemes';
  }
  if (/\b(fpsc|spsc|ppsc|kppsc|bpsc|njp|government\s+jobs?|govt\s+jobs?|vacancies|bps-\d+|recruitment\s+drive)\b/.test(lower)) {
    return 'gov_jobs';
  }
  if (/\b(domicile|prc|passport\s+renewal|driving\s+license|vehicle\s+tax|e-services|birth\s+certificate|citizen\s+service)\b/.test(lower)) {
    return 'citizen_services';
  }
  return null;
}

export function detectCategoryDeterministic(text: string, fallback: UpdateCategory): UpdateCategory {
  const lines = text.split('\n');
  const titlePart = lines[0] || '';
  const bodyPart = lines.slice(1).join(' ');

  // Check headline/title first so scholarships, courses, or jobs in titles take precedence
  // over incidental mentions inside article bodies (e.g. a district news story mentioning scholarships).
  const titleMatch = matchCategoryInSlice(titlePart);
  if (titleMatch) {
    return titleMatch;
  }

  // For general news RSS feeds (fallback === 'rss_news'), keep articles whose headlines
  // are general news in 'rss_news' rather than letting passing body mentions pollute
  // Scholarships, Free Courses, or Jobs.
  if (fallback === 'rss_news') {
    return 'rss_news';
  }

  const fullMatch = matchCategoryInSlice(`${titlePart}\n${bodyPart}`);
  if (fullMatch) {
    return fullMatch;
  }

  return VALID_CATEGORIES.includes(fallback) ? fallback : 'public_announcements';
}

function detectProvinceAndCity(
  text: string,
  fallbackProvince: Province,
): { province: Province; city: string } {
  const lower = text.toLowerCase();
  const cities: string[] = [];
  const cityChecks: Array<[string, Province]> = [
    ['Karachi', 'Sindh'],
    ['Hyderabad', 'Sindh'],
    ['Sukkur', 'Sindh'],
    ['Larkana', 'Sindh'],
    ['Mirpurkhas', 'Sindh'],
    ['Jamshoro', 'Sindh'],
    ['Islamabad', 'Federal'],
    ['Rawalpindi', 'Punjab'],
    ['Lahore', 'Punjab'],
    ['Multan', 'Punjab'],
    ['Faisalabad', 'Punjab'],
    ['Peshawar', 'Khyber Pakhtunkhwa'],
    ['Quetta', 'Balochistan'],
  ];

  let inferredProvince: Province | null = null;
  for (const [cityName, prov] of cityChecks) {
    if (lower.includes(cityName.toLowerCase())) {
      cities.push(cityName);
      if (!inferredProvince) inferredProvince = prov;
    }
  }

  if (!inferredProvince) {
    if (/\bsindh\b|\bspsc\b|\bkarachi\b/.test(lower)) inferredProvince = 'Sindh';
    else if (/\bpunjab\b|\bppsc\b|\blahore\b/.test(lower)) inferredProvince = 'Punjab';
    else if (/\bkhyber pakhtunkhwa\b|\bkp\b|\bkppsc\b|\bpeshawar\b/.test(lower))
      inferredProvince = 'Khyber Pakhtunkhwa';
    else if (/\bbalochistan\b|\bbpsc\b|\bquetta\b/.test(lower)) inferredProvince = 'Balochistan';
    else if (/\bfederal\b|\bislamabad\b|\bfpsc\b|\bnadra\b/.test(lower)) inferredProvince = 'Federal';
    else if (/\bnationwide\b|\ball pakistan\b/.test(lower)) inferredProvince = 'All';
  }

  const province = inferredProvince ?? fallbackProvince ?? 'All';
  const city =
    cities.length > 0
      ? cities.join(', ')
      : province === 'All'
        ? 'All Pakistan'
        : province === 'Federal'
          ? 'Islamabad / Nationwide'
          : `${province} Districts`;

  return { province, city };
}

function extractDeadlineFromText(text: string, explicitDeadline?: string): string {
  if (explicitDeadline) {
    const trimmed = explicitDeadline.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
    if (/^rolling$/i.test(trimmed)) return 'Rolling';
  }

  // Match ISO YYYY-MM-DD near deadline words
  const isoMatch =
    /(?:deadline|last date(?: to apply| for submission)?|closing date|closes on|apply before|due date)[:\s-]*(\d{4}-\d{2}-\d{2})/i.exec(
      text,
    );
  if (isoMatch?.[1]) return isoMatch[1];

  // Match DD Month YYYY or Month DD, YYYY
  const textDateMatch =
    /(?:deadline|last date(?: to apply| for submission)?|closing date|closes on|apply before|valid till|valid until|until)[:\s-]*([0-3]?\d\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*,?\s+\d{4}|(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+[0-3]?\d,?\s+\d{4})/i.exec(
      text,
    );
  if (textDateMatch?.[1]) {
    const parsed = new Date(textDateMatch[1]);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toISOString().slice(0, 10);
    }
  }

  // Match DD/MM/YYYY or DD-MM-YYYY
  const dmyMatch =
    /(?:deadline|last date(?: to apply| for submission)?|closing date|closes on|apply before)[:\s-]*([0-3]?\d)[/-]([01]?\d)[/-](20\d{2})/i.exec(
      text,
    );
  if (dmyMatch) {
    const day = dmyMatch[1].padStart(2, '0');
    const month = dmyMatch[2].padStart(2, '0');
    const year = dmyMatch[3];
    return `${year}-${month}-${day}`;
  }

  if (/\brolling\b|\bopen year[- ]?round\b|\bno fixed deadline\b/i.test(text)) {
    return 'Rolling';
  }

  return 'Not specified';
}

function extractFeeNote(text: string): { en: string; ur: string } {
  const pkrMatch = /(?:fee|challan|charges|cost)[^.\n]{0,60}?(?:rs\.?|pkr)\s*[\d,]+(?:\.\d+)?[^.\n]{0,40}/i.exec(
    text,
  );
  if (pkrMatch) {
    const snippet = pkrMatch[0].trim();
    return {
      en: snippet,
      ur: `اعلان میں درج فیس: ${snippet}`,
    };
  }
  if (/\b(free of cost|no application fee|100% free|tuition[- ]?free|no fee)\b/i.test(text)) {
    return {
      en: 'No fee stated (Free / Tuition-free in source notice).',
      ur: 'اعلان کے مطابق کوئی فیس نہیں (مفت)۔',
    };
  }
  return {
    en: 'Not stated in announcement.',
    ur: 'اعلان میں کوئی فیس بیان نہیں کی گئی۔',
  };
}

function extractEligibility(text: string): { en: string[]; ur: string[] } {
  const bullets: string[] = [];
  const patterns: Array<[RegExp, string]> = [
    [/\bmatric(?:ulation)?\b/i, 'Matriculation qualification mentioned in official notice.'],
    [/\bintermediate|hssc|fa\/fsc\b/i, 'Intermediate (HSSC / FA / FSc) mentioned in notice.'],
    [/\bbachelor|bs\b|graduation/i, 'Bachelor degree / Graduation criteria mentioned.'],
    [/\bmaster|mphil|phd\b/i, 'Master / Postgraduate qualification mentioned.'],
    [/\bdomicile\b/i, 'Relevant provincial / district domicile required.'],
    [/\bcnic|b-form\b/i, 'Valid Pakistani CNIC or NADRA B-Form required.'],
    [/\bage limit[:\s]*[^\n.;]{3,40}/i, 'Specific age limit criteria apply per official ad.'],
  ];

  for (const [re, label] of patterns) {
    if (re.test(text)) bullets.push(label);
  }

  if (bullets.length === 0) {
    bullets.push('Check the linked official announcement for complete eligibility details.');
  }

  return {
    en: bullets.slice(0, 4),
    ur: ['مکمل اہلیت اور شرائط کے لیے منسلک سرکاری اعلان ملاحظہ کریں۔'],
  };
}

export async function processDiscoveredAnnouncement(
  item: RawDiscoveredItem,
  source: MonitoredSource,
  isDemo = false,
): Promise<{
  candidate: Omit<NationalUpdate, 'id'>;
  blockedReason?: string;
}> {
  const combinedText = `${item.title}\n${item.content}`;
  const today = new Date().toISOString().slice(0, 10);
  const nowIso = new Date().toISOString();

  if (SENSITIVE_MILITARY_REGEX.test(combinedText)) {
    return {
      candidate: {} as Omit<NationalUpdate, 'id'>,
      blockedReason: 'Blocked sensitive operational content per RAASTA national safety policy.',
    };
  }

  if (isSpamOrJunkEntry(item.title, item.url, item.content)) {
    return {
      candidate: {} as Omit<NationalUpdate, 'id'>,
      blockedReason: 'Blocked spam, gambling, or generic navigation chrome entry.',
    };
  }

  const processingMode: NationalUpdate['processingMode'] = 'rule_parser';
  const category = detectCategoryDeterministic(combinedText, source.categoryDefault);
  const { province, city } = detectProvinceAndCity(combinedText, source.provinceDefault);
  const deadline = extractDeadlineFromText(combinedText, item.explicitDeadline);
  const fee = extractFeeNote(combinedText);
  const eligibility = extractEligibility(combinedText);

  const titleEn = item.title.trim().slice(0, 200);
  const titleUr = `${CATEGORY_URDU_MAP[category]}: ${titleEn}`.slice(0, 220);

  const summaryEn = (
    item.content.length > 20
      ? item.content
      : `Official announcement from ${source.nameEn}: ${titleEn}. Verify complete notice on source portal.`
  ).slice(0, 700);

  const summaryUr =
    `${source.nameUr} کی جانب سے ${CATEGORY_URDU_MAP[category]} سے متعلق نیا اعلان۔ مکمل تفصیلات کے لیے سرکاری لنک ملاحظہ کریں۔`.slice(
      0,
      700,
    );

  const summaryRomanUrdu =
    `${source.nameEn} ki taraf se ${titleEn} ka elaan jari hua hai. Mukammal tafseelat aur aakhri tareekh ke liye sarkari website check karein.`.slice(
      0,
      700,
    );

  const urlCheck = validateUrlFormat(item.url);
  const validationWarnings: string[] = [];

  if (!urlCheck.valid) {
    validationWarnings.push(urlCheck.reason || 'Source URL failed format validation.');
  }
  if (!source.trusted) {
    validationWarnings.push('Source is marked untrusted/unverified and requires manual review.');
  }
  if (titleEn.length < 10) {
    validationWarnings.push('Extracted title is too short.');
  }
  if (summaryEn.length < 20) {
    validationWarnings.push('Extracted summary lacks sufficient detail.');
  }
  if (
    deadline === 'Not specified' &&
    item.content.trim().length <= item.title.trim().length + 5 &&
    !/\b(2025|2026|2027|open|announced|admissions|recruitment|career|scholarship)\b/i.test(titleEn)
  ) {
    validationWarnings.push(
      'Uncertain bare link without announcement body or deadline; queued for review.',
    );
  }
  if (
    deadline === 'Not specified' &&
    source.categoryDefault !== 'rss_news' &&
    (category === 'gov_jobs' || category === 'scholarships')
  ) {
    validationWarnings.push('Deadline not explicitly stated; verify before publishing.');
  }

  const originalPublishedDate = item.publishedDate || today;
  let status: UpdateVerificationStatus = 'auto_published';
  if (
    isAnnouncementExpired({
      deadline,
      originalPublishedDate,
      category,
      titleEn,
      summaryEn,
    })
  ) {
    status = 'expired';
  } else if (validationWarnings.length > 0) {
    status = 'pending_verification';
  }

  const canonicalKey = normalizeCanonicalKey(titleEn, item.url);
  const contentHash = computeContentHash(titleEn, summaryEn, deadline);

  return {
    candidate: {
      sourceId: source.id,
      sourceNameEn: source.nameEn,
      sourceNameUr: source.nameUr,
      sourceUrl: urlCheck.valid ? item.url : source.url,
      canonicalKey,
      contentHash,
      category,
      province,
      city,
      titleEn,
      titleUr,
      summaryEn,
      summaryUr,
      summaryRomanUrdu,
      eligibilityEn: eligibility.en,
      eligibilityUr: eligibility.ur,
      feeNoteEn: fee.en,
      feeNoteUr: fee.ur,
      deadline,
      originalPublishedDate,
      discoveredAt: nowIso,
      lastVerifiedDate: today,
      status,
      processingMode,
      validationWarnings,
      trustedSource: source.trusted,
      isDemo,
    },
  };
}
