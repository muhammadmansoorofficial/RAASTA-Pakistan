import type {
  CourseDeliveryMode,
  CourseProgramItem,
  NationalUpdate,
  OfficialLearningPlatform,
  Opportunity,
  Province,
} from '../src/types.ts';
import { getPublicOpportunities, getUpdatesFeedContext } from './db.ts';
import { isAnnouncementExpired, isDeadlineExpired } from './updateProcessor.ts';

export const OFFICIAL_LEARNING_PLATFORMS: OfficialLearningPlatform[] = [
  {
    id: 'platform-hec-dlsei',
    nameEn: 'HEC DLSEI (Coursera Partnership)',
    nameUr: 'ایچ ای سی ڈی ایل ایس ای آئی (کورسرا پارٹنرشپ)',
    providerEn: 'Higher Education Commission (HEC Pakistan)',
    providerUr: 'ہائر ایجوکیشن کمیشن پاکستان (HEC)',
    descriptionEn:
      'Official HEC Digital Learning Skills & Enrichment Initiative offering Pakistani university students verified access to Coursera courses, Specializations, Guided Projects, and Professional Certificates.',
    descriptionUr:
      'ہائر ایجوکیشن کمیشن کا آفیشل ڈیجیٹل لرننگ پروگرام جو پاکستانی طلبہ کو کورسرا کورسز اور سرٹیفکیٹس تک تصدیق شدہ رسائی فراہم کرتا ہے۔',
    mode: 'Online',
    officialUrl: 'https://dlsei.hec.gov.pk/',
  },
  {
    id: 'platform-digiskills',
    nameEn: 'DigiSkills.pk',
    nameUr: 'ڈیجی اسکلز پاکستان (DigiSkills.pk)',
    providerEn: 'Ministry of IT & Telecom / Virtual University / Ignite',
    providerUr: 'وزارتِ آئی ٹی / ورچوئل یونیورسٹی / اگنائٹ',
    descriptionEn:
      'Pakistan’s national online freelancing and digital skills training program under MoITT, executed by Virtual University of Pakistan and Ignite.',
    descriptionUr:
      'وزارتِ آئی ٹی کے تحت پاکستان کا قومی مفت آن لائن فری لانسنگ اور ڈیجیٹل اسکلز تربیتی پروگرام۔',
    mode: 'Online',
    officialUrl: 'https://digiskills.pk/',
  },
  {
    id: 'platform-khan-academy',
    nameEn: 'Khan Academy',
    nameUr: 'خان اکیڈمی (Khan Academy)',
    providerEn: 'Khan Academy (Non-Profit Educational Platform)',
    providerUr: 'خان اکیڈمی (غیر منافع بخش تعلیمی پلیٹ فارم)',
    descriptionEn:
      'Free self-paced learning library covering mathematics, science, computing, and economics for school and college learners.',
    descriptionUr:
      'اسکول اور کالج کے طلبہ کے لیے ریاضی، سائنس، کمپیوٹنگ اور معاشیات کی مفت آن لائن تعلیم۔',
    mode: 'Online',
    officialUrl: 'https://www.khanacademy.org/',
  },
  {
    id: 'platform-tech-valley',
    nameEn: 'Tech Valley Pakistan',
    nameUr: 'ٹیک ویلی پاکستان (Tech Valley)',
    providerEn: 'Tech Valley Pakistan',
    providerUr: 'ٹیک ویلی پاکستان',
    descriptionEn:
      'Digital literacy, educator development, and Google for Education & skills initiatives operating across Pakistan.',
    descriptionUr:
      'پاکستان میں ڈیجیٹل خواندگی، اساتذہ کی تربیت اور گوگل فار ایجوکیشن کے تعلیمی پروگرام۔',
    mode: 'Hybrid',
    officialUrl: 'https://techvalley.pk/',
  },
];

const STRICT_COURSE_MATCH_REGEX =
  /\b(free (?:technical |online |short )?courses?|coursera|dlsei|digiskills|khan academy|tech valley|navttc|tevta|vocational training|skill(?:s)? training|ai course|emerging technology centres|google for education|coding bootcamp|certification (?:batch|course|program))\b/i;

const APPLY_INSTRUCTION_REGEX =
  /\b(how to apply|apply (?:online|now|at|via|through|before)|register (?:online|now|at|via|through)|registration (?:process|portal|open|link|form)|submit (?:your |the )?application|enroll (?:online|now|at|via|through)|candidates (?:can|may|are advised to) apply|interested candidates)\b/i;

function normalizeUrlKey(raw: string): string {
  return raw.trim().toLowerCase().replace(/\/+$/, '').replace(/^https?:\/\/(www\.)?/, '');
}

function inferDeliveryMode(text: string): CourseDeliveryMode {
  const hasOnline =
    /\b(online|virtual|remote|coursera|dlsei|digiskills|khan academy|e-learning|webinar|self-paced|digital learning)\b/i.test(
      text,
    );
  const hasPhysical =
    /\b(in-person|physical|on-campus|classroom|centres?|centers?|institute|workshop|campus|vocational training centre)\b/i.test(
      text,
    );
  if (hasOnline && hasPhysical) return 'Hybrid';
  if (hasOnline) return 'Online';
  if (hasPhysical) return 'Physical';
  return 'Not specified';
}

function extractVerifiedHowToApply(
  rawLines: string[],
  fallbackText: string,
  titleText: string,
): { en: string; ur: string } {
  const normTitle = titleText.trim().toLowerCase();
  const meaningfulLines = rawLines
    .map((line) => line.trim())
    .filter(
      (line) =>
        line.length > 0 &&
        line.toLowerCase() !== normTitle &&
        !/^(check|verify) the linked official/i.test(line),
    );

  if (meaningfulLines.length > 0) {
    const joined = meaningfulLines.join(' ');
    if (APPLY_INSTRUCTION_REGEX.test(joined)) {
      const snippet = joined.slice(0, 320);
      return {
        en: snippet,
        ur: snippet,
      };
    }
  }

  const sentences = fallbackText
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter(
      (s) =>
        s.length >= 20 &&
        s.length <= 260 &&
        s.toLowerCase() !== normTitle &&
        APPLY_INSTRUCTION_REGEX.test(s),
    );

  if (sentences.length > 0) {
    return {
      en: sentences[0],
      ur: sentences[0],
    };
  }

  return {
    en: 'Not specified',
    ur: 'درج نہیں',
  };
}

function mapOpportunityCourse(opp: Opportunity, now: Date): CourseProgramItem {
  const expired = opp.status === 'expired' || isDeadlineExpired(opp.deadline, now);
  const combined = `${opp.titleEn} ${opp.descriptionEn} ${opp.cityOrScopeEn} ${opp.stipendOrScopeEn}`;
  const howToApply = extractVerifiedHowToApply(
    opp.eligibilityEn || [],
    opp.descriptionEn || '',
    opp.titleEn || '',
  );

  return {
    id: opp.id,
    origin: 'opportunity',
    titleEn: opp.titleEn,
    titleUr: opp.titleUr || opp.titleEn,
    providerEn: opp.organizationEn,
    providerUr: opp.organizationUr || opp.organizationEn,
    descriptionEn: opp.descriptionEn || 'Not specified',
    descriptionUr: opp.descriptionUr || opp.descriptionEn || 'درج نہیں',
    mode: inferDeliveryMode(combined),
    province: opp.province,
    officialUrl: opp.officialUrl,
    howToApplyEn: howToApply.en,
    howToApplyUr: howToApply.ur,
    deadline: opp.deadline && opp.deadline.trim() ? opp.deadline.trim() : 'Not specified',
    publishedDate:
      opp.lastVerifiedDate && opp.lastVerifiedDate.trim()
        ? opp.lastVerifiedDate.trim()
        : 'Not specified',
    status: expired ? 'expired' : 'active',
    verifiedSource: Boolean(opp.verifiedSource),
  };
}

function mapUpdateCourse(upd: NationalUpdate, now: Date): CourseProgramItem {
  const expired =
    upd.status === 'expired' ||
    isAnnouncementExpired(
      {
        deadline: upd.deadline,
        originalPublishedDate: upd.originalPublishedDate,
        category: upd.category,
        titleEn: upd.titleEn,
        summaryEn: upd.summaryEn,
      },
      now,
    );

  const combined = `${upd.titleEn} ${upd.summaryEn} ${upd.sourceNameEn} ${upd.city}`;
  const howToApply = extractVerifiedHowToApply(
    upd.eligibilityEn || [],
    upd.summaryEn || '',
    upd.titleEn || '',
  );

  return {
    id: upd.id,
    origin: 'national_update',
    titleEn: upd.titleEn,
    titleUr: upd.titleUr || upd.titleEn,
    providerEn: upd.sourceNameEn,
    providerUr: upd.sourceNameUr || upd.sourceNameEn,
    descriptionEn: upd.summaryEn || 'Not specified',
    descriptionUr: upd.summaryUr || upd.summaryEn || 'درج نہیں',
    mode: inferDeliveryMode(combined),
    province: upd.province,
    officialUrl: upd.sourceUrl,
    howToApplyEn: howToApply.en,
    howToApplyUr: howToApply.ur,
    deadline: upd.deadline && upd.deadline.trim() ? upd.deadline.trim() : 'Not specified',
    publishedDate:
      (upd.originalPublishedDate || upd.lastVerifiedDate || '').trim() || 'Not specified',
    status: expired ? 'expired' : 'active',
    verifiedSource: Boolean(upd.trustedSource),
  };
}

export interface AggregatedCoursesResponse {
  items: CourseProgramItem[];
  officialPlatforms: OfficialLearningPlatform[];
  lastSuccessfulSyncAt: string | null;
}

export async function getAggregatedCoursesSnapshot(filters?: {
  province?: string;
  mode?: string;
  status?: string;
  search?: string;
}): Promise<AggregatedCoursesResponse> {
  // Strictly read-only queries; never modifies national_updates or opportunities rows.
  const [opportunities, updatesCtx] = await Promise.all([
    getPublicOpportunities(),
    getUpdatesFeedContext(),
  ]);

  const now = new Date();

  const manualCourses = opportunities
    .filter((opp) => !opp.isDemo && opp.category === 'course')
    .map((opp) => mapOpportunityCourse(opp, now));

  const seenUrls = new Set(manualCourses.map((c) => normalizeUrlKey(c.officialUrl)));

  const matchedUpdates = updatesCtx.nationalUpdates
    .filter(
      (upd) =>
        !upd.isDemo &&
        (upd.status === 'auto_published' ||
          upd.status === 'approved' ||
          upd.status === 'expired') &&
        (upd.category === 'free_courses' ||
          STRICT_COURSE_MATCH_REGEX.test(`${upd.titleEn} ${upd.summaryEn}`)),
    )
    .filter((upd) => !seenUrls.has(normalizeUrlKey(upd.sourceUrl)))
    .map((upd) => mapUpdateCourse(upd, now));

  let items = [...manualCourses, ...matchedUpdates];

  const province = filters?.province?.trim();
  if (province && province !== 'All') {
    items = items.filter(
      (item) =>
        item.province === (province as Province) ||
        item.province === 'All' ||
        item.province === 'Federal',
    );
  }

  const mode = filters?.mode?.trim();
  if (mode && mode !== 'All') {
    items = items.filter((item) => item.mode === mode);
  }

  const status = filters?.status?.trim();
  if (status === 'active' || status === 'expired') {
    items = items.filter((item) => item.status === status);
  }

  const search = filters?.search?.trim().toLowerCase();
  if (search) {
    items = items.filter((item) =>
      `${item.titleEn} ${item.titleUr} ${item.providerEn} ${item.descriptionEn} ${item.mode}`
        .toLowerCase()
        .includes(search),
    );
  }

  // Active items first, then newest publishedDate descending
  items.sort((a, b) => {
    if (a.status !== b.status) {
      return a.status === 'active' ? -1 : 1;
    }
    return (b.publishedDate || '').localeCompare(a.publishedDate || '');
  });

  return {
    items,
    officialPlatforms: OFFICIAL_LEARNING_PLATFORMS,
    lastSuccessfulSyncAt: updatesCtx.syncEngineState.lastSuccessfulSyncAt,
  };
}
