import type { NationalUpdate, Opportunity } from '../types';

const CLOSED_OR_EXPIRED_REGEX =
  /\b(applications?\s+(?:are\s+)?closed|admissions?\s+(?:are\s+)?closed|last\s+date\s+(?:has\s+)?passed|date\s+expired|no\s+longer\s+accepting|registration\s+closed)\b/i;

const TIME_SENSITIVE_CATEGORIES = new Set<NationalUpdate['category']>([
  'gov_jobs',
  'scholarships',
  'university_admissions',
  'police_recruitment',
  'armed_forces',
  'free_courses',
]);

export function isIsoDateExpired(deadline: string | undefined, referenceDate = new Date()): boolean {
  if (!deadline || !/^\d{4}-\d{2}-\d{2}$/.test(deadline.trim())) return false;
  const todayIso = referenceDate.toISOString().slice(0, 10);
  return deadline.trim() < todayIso;
}

export function isUpdateExpired(
  item: Pick<NationalUpdate, 'status' | 'deadline' | 'originalPublishedDate' | 'category' | 'titleEn' | 'summaryEn'>,
  referenceDate = new Date(),
): boolean {
  if (item.status === 'expired') return true;
  if (isIsoDateExpired(item.deadline, referenceDate)) return true;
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

export function isOpportunityExpired(
  item: Pick<Opportunity, 'status' | 'deadline' | 'lastVerifiedDate' | 'titleEn' | 'descriptionEn'>,
  referenceDate = new Date(),
): boolean {
  if (item.status === 'expired') return true;
  if (isIsoDateExpired(item.deadline, referenceDate)) return true;
  if (CLOSED_OR_EXPIRED_REGEX.test(`${item.titleEn} ${item.descriptionEn}`)) return true;
  return false;
}
