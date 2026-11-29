import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  Calendar,
  CheckCircle2,
  ExternalLink,
  FileText,
  Globe,
  GraduationCap,
  Laptop,
  MapPin,
  Plus,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import type {
  CourseDeliveryMode,
  CourseProgramItem,
  Language,
  OfficialLearningPlatform,
  PageId,
  Province,
} from '../types';
import type { TranslationBundle } from '../i18n/translations';
import { safeExternalUrl } from '../utils/url';

interface FreeCoursesPageProps {
  language: Language;
  t: TranslationBundle;
  province: Province;
  onNavigate: (page: PageId) => void;
}

interface CoursesApiPayload {
  items: CourseProgramItem[];
  officialPlatforms: OfficialLearningPlatform[];
  lastSuccessfulSyncAt: string | null;
}

type ModalLanguageTab = 'en' | 'ur' | 'roman_urdu';

const MODE_OPTIONS: Array<'All' | CourseDeliveryMode> = [
  'All',
  'Online',
  'Physical',
  'Hybrid',
  'Not specified',
];

function getPlatformIcon(id: string): React.ComponentType<{ className?: string }> {
  if (id.includes('hec')) return GraduationCap;
  if (id.includes('digiskills')) return Laptop;
  if (id.includes('khan')) return BookOpen;
  return Award;
}

export const FreeCoursesPage: React.FC<FreeCoursesPageProps> = ({
  language,
  t,
  province,
  onNavigate,
}) => {
  const [courses, setCourses] = useState<CourseProgramItem[]>([]);
  const [platforms, setPlatforms] = useState<OfficialLearningPlatform[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [modeFilter, setModeFilter] = useState<'All' | CourseDeliveryMode>('All');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'expired'>('all');
  const [selectedCourse, setSelectedCourse] = useState<CourseProgramItem | null>(null);
  const [modalTab, setModalTab] = useState<ModalLanguageTab>('en');

  const [showSuggestModal, setShowSuggestModal] = useState(false);
  const [suggestTitle, setSuggestTitle] = useState('');
  const [suggestOrg, setSuggestOrg] = useState('');
  const [suggestUrl, setSuggestUrl] = useState('');
  const [suggestProvince, setSuggestProvince] = useState<Exclude<Province, 'All'>>('Federal');
  const [suggestDeadline, setSuggestDeadline] = useState('');
  const [suggestDesc, setSuggestDesc] = useState('');
  const [suggestStatus, setSuggestStatus] = useState<'idle' | 'submitting' | 'done' | 'err'>('idle');
  const [suggestErr, setSuggestErr] = useState('');

  const ArrowIcon = language === 'ur' ? ArrowLeft : ArrowRight;

  const fetchCourses = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/courses');
      if (!res.ok) {
        throw new Error('Failed to load free courses and official learning platforms.');
      }
      const data = (await res.json()) as CoursesApiPayload;
      setCourses(data.items ?? []);
      setPlatforms(data.officialPlatforms ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchCourses();
  }, [fetchCourses]);

  useEffect(() => {
    setModalTab(language === 'ur' ? 'ur' : 'en');
  }, [language, selectedCourse]);

  const filteredCourses = useMemo(() => {
    const q = search.trim().toLowerCase();
    return courses.filter((course) => {
      if (
        province !== 'All' &&
        course.province !== province &&
        course.province !== 'All' &&
        course.province !== 'Federal'
      ) {
        return false;
      }
      if (modeFilter !== 'All' && course.mode !== modeFilter) return false;
      if (statusFilter !== 'all' && course.status !== statusFilter) return false;
      if (!q) return true;
      return (
        course.titleEn.toLowerCase().includes(q) ||
        course.titleUr.toLowerCase().includes(q) ||
        course.providerEn.toLowerCase().includes(q) ||
        course.providerUr.toLowerCase().includes(q) ||
        course.descriptionEn.toLowerCase().includes(q) ||
        course.mode.toLowerCase().includes(q)
      );
    });
  }, [courses, province, modeFilter, statusFilter, search]);

  const formatModeLabel = (mode: CourseDeliveryMode): string => {
    return t.coursesSection.modes[mode] || mode;
  };

  const formatFieldOrNotSpecified = (val: string | undefined, targetLang: ModalLanguageTab = language): string => {
    if (!val || val.trim() === '' || val.trim().toLowerCase() === 'not specified' || val.trim() === 'درج نہیں') {
      return targetLang === 'ur' ? 'درج نہیں' : 'Not specified';
    }
    return val;
  };

  const scrollToCourses = () => {
    const target = document.getElementById('courses-aggregator');
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleHeroSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    scrollToCourses();
  };

  const handleOpenDetails = (course: CourseProgramItem) => {
    setModalTab(language === 'ur' ? 'ur' : 'en');
    setSelectedCourse(course);
  };

  const handleSuggestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSuggestStatus('submitting');
    setSuggestErr('');

    try {
      const res = await fetch('/api/opportunities/suggest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category: 'course',
          titleEn: suggestTitle,
          organizationEn: suggestOrg,
          officialUrl: suggestUrl,
          province: suggestProvince,
          deadline: suggestDeadline || 'Not specified',
          descriptionEn: suggestDesc,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Could not submit suggestion.');
      }
      setSuggestStatus('done');
      setSuggestTitle('');
      setSuggestOrg('');
      setSuggestUrl('');
      setSuggestDeadline('');
      setSuggestDesc('');
    } catch (err) {
      setSuggestStatus('err');
      setSuggestErr(err instanceof Error ? err.message : 'Submission error');
    }
  };

  const uiText = {
    portalSeal:
      language === 'ur'
        ? 'سرکاری تصدیق شدہ تعلیمی و تربیتی پورٹل'
        : 'Official Citizen Education & Skills Directory',
    heroSearchPlaceholder:
      language === 'ur'
        ? 'کورس، کورسرا، ڈیجی اسکلز، ادارہ یا شہر تلاش کریں...'
        : 'Search courses, Coursera, DigiSkills, provider, or city...',
    heroSearchBtn: language === 'ur' ? 'تلاش کریں' : 'Search Courses',
    partnersHeading:
      language === 'ur' ? 'آفیشل پارٹنر پلیٹ فارمز' : 'Official Partner Platforms',
    partnersSubheading:
      language === 'ur'
        ? 'مستقل سرکاری و تعلیمی پورٹلز تک براہِ راست رسائی — نیچے دیے گئے لائیو کورس اعلانات سے الگ۔'
        : 'Direct verified access to permanent institutional learning portals—kept distinct from live course announcements below.',
    visitPortal: language === 'ur' ? 'پورٹل کھولیں' : 'Visit Portal',
    applyNow: language === 'ur' ? 'ابھی اپلائی کریں' : 'Apply Now',
    officialLinkBtn: language === 'ur' ? 'آفیشل لنک' : 'Official Link',
    requirementsHeading:
      modalTab === 'ur'
        ? 'کورس کی مکمل تفصیلات و شرائط'
        : modalTab === 'roman_urdu'
          ? 'Course ki Tafseelat aur Sharaait'
          : 'Full Course Requirements',
    stepsHeading:
      modalTab === 'ur'
        ? 'مرحلہ وار درخواست کا طریقہ'
        : modalTab === 'roman_urdu'
          ? 'Apply Karne ka Marhala-waar Tareeqa'
          : 'Step-by-step How to Apply',
    liveCountSuffix: language === 'ur' ? 'تصدیق شدہ اعلانات' : 'Verified Announcements',
  };

  const buildModalContent = (course: CourseProgramItem, tab: ModalLanguageTab) => {
    const deadlineText = formatFieldOrNotSpecified(course.deadline, tab);
    const publishedText = formatFieldOrNotSpecified(course.publishedDate, tab);
    const modeText =
      tab === 'ur'
        ? t.coursesSection.modes[course.mode] || course.mode
        : course.mode;

    if (tab === 'ur') {
      const hasHowToApply =
        course.howToApplyUr &&
        course.howToApplyUr !== 'درج نہیں' &&
        course.howToApplyUr.toLowerCase() !== 'not specified';

      const steps = hasHowToApply
        ? [
            course.howToApplyUr,
            `سرکاری رجسٹریشن لنک (${course.providerUr}) کھول کر اصل فارم اور شرائط کی تصدیق کریں۔`,
          ]
        : [
            'طریقہ کار: درج نہیں (اصل نوٹس میں الگ ہدایات موجود نہیں ہیں)۔',
            `تازہ رجسٹریشن کی تصدیق کے لیے نیچے دیے گئے "${uiText.applyNow}" سرکاری لنک پر جائیں۔`,
          ];

      return {
        title: course.titleUr,
        provider: course.providerUr,
        description: course.descriptionUr,
        requirements: [
          { label: 'طریقہ تدریس (Mode)', value: modeText },
          { label: 'صوبہ / دائرہ کار', value: t.provinces[course.province] },
          { label: 'آخری تاریخ', value: deadlineText },
          { label: 'اشاعت / اپ ڈیٹ', value: publishedText },
          {
            label: 'تصدیق کی حیثیت',
            value: course.verifiedSource ? 'تصدیق شدہ سرکاری/مستند ذریعہ' : 'عوامی لنک (تصدیق جاری)',
          },
        ],
        steps,
      };
    }

    if (tab === 'roman_urdu') {
      const hasHowToApply =
        course.howToApplyEn &&
        course.howToApplyEn.toLowerCase() !== 'not specified';

      const steps = hasHowToApply
        ? [
            course.howToApplyEn,
            `Official portal (${course.providerEn}) khol kar apni ahmiyat aur registration form confirm karein.`,
          ]
        : [
            'Apply karne ka mukammal tareeqa source notice mein darj nahi (Not specified).',
            `Tasdeeq aur registration ke liye neeche diye gaye "${course.providerEn}" ke official link par click karein.`,
          ];

      return {
        title: course.titleEn,
        provider: course.providerEn,
        description: `${course.providerEn} ki taraf se "${course.titleEn}" se mutalliq yeh taleemi/tarbiyati update jari hui hai. ${course.descriptionEn !== course.titleEn ? course.descriptionEn : ''}`.trim(),
        requirements: [
          { label: 'Mode (Tareeqa)', value: course.mode },
          { label: 'Province / Scope', value: course.province },
          { label: 'Last Date', value: formatFieldOrNotSpecified(course.deadline, 'en') },
          { label: 'Published / Updated', value: formatFieldOrNotSpecified(course.publishedDate, 'en') },
          {
            label: 'Source Verification',
            value: course.verifiedSource ? 'Tasdeeq shuda sarkari/mustanad zariya' : 'Official link check karein',
          },
        ],
        steps,
      };
    }

    // English
    const hasHowToApply =
      course.howToApplyEn && course.howToApplyEn.toLowerCase() !== 'not specified';

    const steps = hasHowToApply
      ? [
          course.howToApplyEn,
          `Open the official registration portal for ${course.providerEn} below to verify eligibility and complete your submission.`,
        ]
      : [
          'Not specified in the published announcement text.',
          `Open the official portal link for ${course.providerEn} below to check verified enrollment instructions directly.`,
        ];

    return {
      title: course.titleEn,
      provider: course.providerEn,
      description: course.descriptionEn,
      requirements: [
        { label: 'Delivery Mode', value: course.mode },
        { label: 'Province / Scope', value: t.provinces[course.province] },
        { label: 'Last Date', value: formatFieldOrNotSpecified(course.deadline, 'en') },
        { label: 'Published / Updated', value: formatFieldOrNotSpecified(course.publishedDate, 'en') },
        {
          label: 'Verification Status',
          value: course.verifiedSource ? t.common.verifiedSource : t.common.unverifiedSource,
        },
      ],
      steps,
    };
  };

  return (
    <div className="space-y-8">
      {/* 1. NADRA-Style Green & White Hero Section with Light Glass Search Bar */}
      <section className="rounded-2xl overflow-hidden border border-emerald-900/15 dark:border-emerald-800/60 bg-white/80 dark:bg-slate-900/80 backdrop-blur-md">
        <div className="bg-gradient-to-br from-emerald-900 via-emerald-800 to-emerald-700 px-6 py-8 sm:px-10 sm:py-10 text-white">
          <div className="max-w-4xl space-y-5">
            <div className="inline-flex items-center gap-2 text-xs font-semibold tracking-wide text-emerald-100">
              <ShieldCheck className="w-4 h-4 text-emerald-200 shrink-0" />
              <span>{uiText.portalSeal}</span>
            </div>

            <h1 className="text-2xl sm:text-4xl font-bold tracking-tight text-white leading-tight text-balance">
              {t.coursesSection.heroTitle}
            </h1>

            <p className="text-sm sm:text-base text-emerald-50/95 leading-relaxed max-w-2xl">
              {t.coursesSection.heroSubtitle}
            </p>

            {/* Light Glass Search Bar inside Hero */}
            <form
              onSubmit={handleHeroSearchSubmit}
              className="bg-white/85 dark:bg-slate-900/85 backdrop-blur-md rounded-xl p-1.5 border border-white/60 dark:border-emerald-700/50 flex flex-col sm:flex-row items-stretch sm:items-center gap-2 max-w-2xl"
            >
              <div className="relative flex-1 flex items-center">
                <Search className="w-4 h-4 text-emerald-800 dark:text-emerald-400 absolute start-3.5 pointer-events-none" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={uiText.heroSearchPlaceholder}
                  className="w-full ps-10 pe-8 py-2.5 text-sm bg-transparent text-slate-900 dark:text-slate-100 placeholder:text-slate-500 dark:placeholder:text-slate-400 focus:outline-none"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    aria-label={t.common.resetFilters}
                    className="absolute end-2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <button
                type="submit"
                className="px-5 py-2.5 text-xs sm:text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {uiText.heroSearchBtn}
              </button>
            </form>

            {/* Primary & Secondary Action Buttons */}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={scrollToCourses}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-emerald-900 bg-white hover:bg-emerald-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>{t.coursesSection.primaryCta}</span>
                <ArrowIcon className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('guides')}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-emerald-950/35 hover:bg-emerald-950/55 backdrop-blur-sm border border-white/25 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <FileText className="w-4 h-4" />
                <span>{t.coursesSection.secondaryCta}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Crisp Glass Institutional Trust Strip at base of Hero */}
        <div className="px-6 py-3.5 sm:px-10 bg-white/70 dark:bg-slate-900/75 border-t border-emerald-900/10 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-400 tabular-nums">
          <div className="flex flex-wrap items-center gap-4">
            <span className="inline-flex items-center gap-1.5 font-medium text-emerald-800 dark:text-emerald-400">
              <CheckCircle2 className="w-4 h-4" />
              <span>4 {uiText.partnersHeading}</span>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {courses.length} {uiText.liveCountSuffix}
            </span>
          </div>
          <span>
            {language === 'ur'
              ? 'صرف تصدیق شدہ سرکاری و تعلیمی ذرائع'
              : 'Verified Institutional Portals & Official Announcements Only'}
          </span>
        </div>
      </section>

      {/* 2. Official Partner Platforms (Neat Row of Government-Style Portal Cards) */}
      <section aria-labelledby="official-platforms-heading" className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 pb-2 border-b border-emerald-900/10 dark:border-slate-800">
          <div className="space-y-1">
            <h2
              id="official-platforms-heading"
              className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white"
            >
              {uiText.partnersHeading}
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 max-w-3xl">
              {uiText.partnersSubheading}
            </p>
          </div>
        </div>

        {loading && platforms.length === 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4" aria-busy="true">
            {[1, 2, 3, 4].map((n) => (
              <div
                key={n}
                className="bg-white/75 dark:bg-slate-900/75 backdrop-blur-sm border border-emerald-900/10 dark:border-slate-800 rounded-xl p-5 space-y-3"
              >
                <div className="h-9 w-9 bg-slate-200 dark:bg-slate-800 rounded-lg" />
                <div className="h-4 w-3/4 bg-slate-200 dark:bg-slate-800 rounded" />
                <div className="h-12 w-full bg-slate-100 dark:bg-slate-800/60 rounded" />
              </div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {platforms.map((platform) => {
              const IconComp = getPlatformIcon(platform.id);
              return (
                <article
                  key={platform.id}
                  className="bg-white/75 dark:bg-slate-900/75 backdrop-blur-sm border border-emerald-900/10 dark:border-slate-800 rounded-xl p-5 hover:border-emerald-600/50 dark:hover:border-emerald-500/50 transition-colors flex flex-col justify-between gap-4"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-3">
                      <div className="w-10 h-10 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200/70 dark:border-emerald-800/60 flex items-center justify-center text-emerald-700 dark:text-emerald-400 shrink-0">
                        <IconComp className="w-5 h-5" />
                      </div>
                      <span className="text-xs font-semibold text-emerald-800 dark:text-emerald-400">
                        {formatModeLabel(platform.mode)}
                      </span>
                    </div>

                    <div className="space-y-1">
                      <h3 className="text-base font-bold text-slate-900 dark:text-white leading-snug">
                        {language === 'ur' ? platform.nameUr : platform.nameEn}
                      </h3>
                      <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        {language === 'ur' ? platform.providerUr : platform.providerEn}
                      </p>
                    </div>

                    <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed line-clamp-3">
                      {language === 'ur' ? platform.descriptionUr : platform.descriptionEn}
                    </p>
                  </div>

                  <a
                    href={safeExternalUrl(platform.officialUrl)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 rounded-lg transition-colors whitespace-nowrap"
                  >
                    <Globe className="w-3.5 h-3.5" />
                    <span>{uiText.visitPortal}</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* 3. Live Course & Training Announcements Grid (Official Service Card Style) */}
      <section id="courses-aggregator" aria-labelledby="live-courses-heading" className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-2 border-b border-emerald-900/10 dark:border-slate-800">
          <div className="space-y-1">
            <h2
              id="live-courses-heading"
              className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white"
            >
              {t.coursesSection.aggregatorTitle}
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
              {t.coursesSection.aggregatorSubtitle}
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              setSuggestStatus('idle');
              setSuggestErr('');
              setShowSuggestModal(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-emerald-800 dark:text-emerald-300 bg-emerald-700/10 dark:bg-emerald-950/60 hover:bg-emerald-700/15 dark:hover:bg-emerald-900/60 border border-emerald-700/20 dark:border-emerald-800 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{t.common.suggestListing}</span>
          </button>
        </div>

        {/* Clean Glass Filter Toolbar */}
        <div className="bg-white/75 dark:bg-slate-900/75 backdrop-blur-sm border border-emerald-900/10 dark:border-slate-800 rounded-xl p-4">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-6 relative">
              <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3.5 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t.common.searchPlaceholder}
                className="w-full ps-10 pe-9 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-2 focus:outline-emerald-700"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  aria-label={t.common.resetFilters}
                  className="absolute top-1/2 -translate-y-1/2 end-2.5 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="md:col-span-3">
              <select
                aria-label={t.coursesSection.modeFilterLabel}
                value={modeFilter}
                onChange={(e) => setModeFilter(e.target.value as 'All' | CourseDeliveryMode)}
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-100 focus:outline-2 focus:outline-emerald-700"
              >
                {MODE_OPTIONS.map((m) => (
                  <option key={m} value={m}>
                    {m === 'All'
                      ? `${t.coursesSection.modeFilterLabel}: ${t.common.all}`
                      : formatModeLabel(m)}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-3 p-1 bg-emerald-950/5 dark:bg-slate-800/80 border border-emerald-900/10 dark:border-slate-700 rounded-xl flex items-center gap-1">
              {(['all', 'active', 'expired'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`flex-1 py-1.5 px-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                    statusFilter === st
                      ? 'bg-white/95 dark:bg-slate-950/90 text-emerald-800 dark:text-emerald-400 border-emerald-700/20 dark:border-emerald-700/40'
                      : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {t.common[st]}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Loading / Error / Empty / Course Service Cards */}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5" aria-busy="true">
            {[1, 2].map((n) => (
              <div
                key={n}
                className="bg-white/75 dark:bg-slate-900/75 backdrop-blur-sm border border-emerald-900/10 dark:border-slate-800 rounded-xl p-6 space-y-3"
              >
                <div className="h-3 w-40 bg-slate-200 dark:bg-slate-800 rounded" />
                <div className="h-5 w-3/4 bg-slate-200 dark:bg-slate-800 rounded" />
                <div className="h-4 w-full bg-slate-100 dark:bg-slate-800/60 rounded" />
              </div>
            ))}
          </div>
        ) : error ? (
          <div className="bg-white/75 dark:bg-slate-900/75 backdrop-blur-sm border border-red-200 dark:border-red-900 rounded-xl p-6 text-center space-y-3">
            <p className="text-sm font-medium text-red-700 dark:text-red-400">{error}</p>
            <button
              type="button"
              onClick={() => void fetchCourses()}
              className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 rounded-lg cursor-pointer"
            >
              {t.common.retry}
            </button>
          </div>
        ) : filteredCourses.length === 0 ? (
          <div className="bg-white/75 dark:bg-slate-900/75 backdrop-blur-sm border border-emerald-900/10 dark:border-slate-800 rounded-xl p-8 text-center space-y-3">
            <p className="text-base font-bold text-slate-900 dark:text-white">{t.common.emptyTitle}</p>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              {courses.length === 0 ? t.home.noLiveSectionData : t.coursesSection.emptyLiveCourses}
            </p>
            {(search || modeFilter !== 'All' || statusFilter !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setModeFilter('All');
                  setStatusFilter('all');
                }}
                className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
              >
                {t.common.resetFilters}
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {filteredCourses.map((course) => {
              const expired = course.status === 'expired';
              const displayDeadline = formatFieldOrNotSpecified(course.deadline);
              const displayPublished = formatFieldOrNotSpecified(course.publishedDate);
              const displayHowToApply = formatFieldOrNotSpecified(
                language === 'ur' ? course.howToApplyUr : course.howToApplyEn,
              );

              return (
                <article
                  key={course.id}
                  className={`bg-white/75 dark:bg-slate-900/75 backdrop-blur-sm border rounded-xl overflow-hidden flex flex-col justify-between transition-colors ${
                    expired
                      ? 'border-red-300/70 dark:border-red-900/60'
                      : 'border-emerald-900/10 dark:border-slate-800 hover:border-emerald-600/40'
                  }`}
                >
                  {/* Official Card Header Strip */}
                  <div className="px-5 py-3 bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
                    <div className="flex items-center gap-2">
                      {expired ? (
                        <span className="badge-expired-glow">{t.common.expiredLabel}</span>
                      ) : (
                        <span className="badge-live">
                          <span
                            className="w-1.5 h-1.5 rounded-full bg-emerald-600 dark:bg-emerald-400"
                            aria-hidden="true"
                          />
                          <span>{t.common.liveLabel}</span>
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                        <span>{t.provinces[course.province]}</span>
                      </span>
                    </div>

                    <span className="font-semibold text-slate-700 dark:text-slate-300">
                      {t.coursesSection.modeLabel}: {formatModeLabel(course.mode)}
                    </span>
                  </div>

                  {/* Card Body */}
                  <div className="p-5 space-y-3.5 flex-1">
                    <div className="space-y-1">
                      <h3 className="text-lg font-bold text-slate-900 dark:text-white leading-snug">
                        {language === 'ur' ? course.titleUr : course.titleEn}
                      </h3>
                      <p className="text-xs font-semibold text-emerald-800 dark:text-emerald-400">
                        {t.coursesSection.providerLabel}:{' '}
                        {language === 'ur' ? course.providerUr : course.providerEn}
                      </p>
                    </div>

                    <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed line-clamp-3">
                      {language === 'ur' ? course.descriptionUr : course.descriptionEn}
                    </p>

                    <div className="bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-800 rounded-lg p-3 text-xs text-slate-700 dark:text-slate-300 space-y-1">
                      <p className="font-bold text-slate-900 dark:text-white">
                        {t.coursesSection.howToApplyLabel}
                      </p>
                      <p className="leading-relaxed">{displayHowToApply}</p>
                    </div>

                    <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                      <span>
                        {t.coursesSection.lastDateLabel}:{' '}
                        <strong className="text-slate-900 dark:text-white">{displayDeadline}</strong>
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                        <span>
                          {t.coursesSection.publishedUpdatedLabel}: {displayPublished}
                        </span>
                      </span>
                    </div>
                  </div>

                  {/* Action Footer */}
                  <div className="px-5 py-3.5 bg-slate-50/70 dark:bg-slate-900 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => handleOpenDetails(course)}
                      className="px-4 py-2 text-xs font-semibold text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 rounded-lg whitespace-nowrap cursor-pointer"
                    >
                      {t.common.viewDetails}
                    </button>

                    <a
                      href={safeExternalUrl(course.officialUrl)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 rounded-lg whitespace-nowrap"
                    >
                      <span>{uiText.officialLinkBtn}</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Multi-Language Course View Details Modal (English / Urdu / Roman Urdu) */}
      {selectedCourse &&
        (() => {
          const modalContent = buildModalContent(selectedCourse, modalTab);
          const isRtlTab = modalTab === 'ur';
          return (
            <div className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-sm flex items-center justify-center p-4">
              <div
                dir={isRtlTab ? 'rtl' : 'ltr'}
                className="bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-emerald-900/15 dark:border-slate-700 rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto"
              >
                {/* Modal Top Green Government Header */}
                <div className="bg-emerald-800 text-white px-6 py-4 flex items-start justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-emerald-100">
                      <span>
                        {selectedCourse.status === 'expired'
                          ? t.common.expiredLabel
                          : t.common.liveLabel}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{t.provinces[selectedCourse.province]}</span>
                      <span aria-hidden="true">·</span>
                      <span>{selectedCourse.mode}</span>
                    </div>
                    <h2 className="text-lg sm:text-xl font-bold leading-snug text-white">
                      {modalContent.title}
                    </h2>
                    <p className="text-xs text-emerald-100">{modalContent.provider}</p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setSelectedCourse(null)}
                    aria-label={t.common.close}
                    className="w-9 h-9 rounded-lg bg-white/10 hover:bg-white/20 border border-white/20 flex items-center justify-center text-white cursor-pointer shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="p-6 space-y-5">
                  {/* Multi-Language Translation Tabs: English | Urdu | Roman Urdu */}
                  <div
                    dir="ltr"
                    role="tablist"
                    aria-label="Course explanation language tabs"
                    className="p-1 bg-slate-100 dark:bg-slate-800 rounded-lg flex items-center gap-1"
                  >
                    {(
                      [
                        { id: 'en', label: 'English' },
                        { id: 'ur', label: 'اردو (Urdu)' },
                        { id: 'roman_urdu', label: 'Roman Urdu (Hinglish)' },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={modalTab === tab.id}
                        onClick={() => setModalTab(tab.id)}
                        className={`flex-1 py-2 px-3 text-xs font-semibold rounded-md border transition-colors whitespace-nowrap cursor-pointer ${
                          modalTab === tab.id
                            ? 'bg-white/95 dark:bg-slate-950/90 text-emerald-800 dark:text-emerald-400 border-emerald-700/20 dark:border-emerald-700/40'
                            : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  {/* Summary / Description */}
                  <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                    {modalContent.description}
                  </p>

                  {/* Full Course Requirements Table */}
                  <div className="space-y-2.5">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      {uiText.requirementsHeading}
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl p-4 text-xs tabular-nums">
                      {modalContent.requirements.map((req) => (
                        <div key={req.label}>
                          <p className="text-slate-500 dark:text-slate-400">{req.label}</p>
                          <p className="font-semibold text-slate-900 dark:text-white mt-0.5">
                            {req.value}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Step-by-step How to Apply */}
                  <div className="space-y-2.5">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      {uiText.stepsHeading}
                    </h3>
                    <ol className="space-y-2 list-decimal ps-5 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                      {modalContent.steps.map((step, idx) => (
                        <li key={idx}>{step}</li>
                      ))}
                    </ol>
                  </div>

                  {/* Footer Actions with Green Apply Now Button */}
                  <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => setSelectedCourse(null)}
                      className="px-4 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg cursor-pointer"
                    >
                      {t.common.close}
                    </button>
                    <a
                      href={safeExternalUrl(selectedCourse.officialUrl)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 px-5 py-2.5 text-xs sm:text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 rounded-lg transition-colors whitespace-nowrap"
                    >
                      <span>{uiText.applyNow}</span>
                      <ExternalLink className="w-4 h-4" />
                    </a>
                  </div>
                </div>
              </div>
            </div>
          );
        })()}

      {/* Suggest Course Modal (reuses existing POST /api/opportunities/suggest) */}
      {showSuggestModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-emerald-900/15 dark:border-slate-700 rounded-xl max-w-lg w-full p-6 space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                  {t.opportunities.suggestTitle}
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                  {t.opportunities.suggestSubtitle}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowSuggestModal(false)}
                className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {suggestStatus === 'done' ? (
              <div className="p-4 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 rounded-lg text-sm text-emerald-900 dark:text-emerald-200 space-y-3">
                <p>{t.opportunities.suggestSuccess}</p>
                <button
                  type="button"
                  onClick={() => setShowSuggestModal(false)}
                  className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 rounded-lg cursor-pointer"
                >
                  {t.common.close}
                </button>
              </div>
            ) : (
              <form onSubmit={handleSuggestSubmit} className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {language === 'ur' ? 'کورس کا عنوان' : 'Course / Program Title'}
                  </label>
                  <input
                    required
                    type="text"
                    value={suggestTitle}
                    onChange={(e) => setSuggestTitle(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {language === 'ur' ? 'ادارہ / فراہم کنندہ' : 'Official Provider / Institution'}
                  </label>
                  <input
                    required
                    type="text"
                    value={suggestOrg}
                    onChange={(e) => setSuggestOrg(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      {t.provinceLabel}
                    </label>
                    <select
                      value={suggestProvince}
                      onChange={(e) => setSuggestProvince(e.target.value as Exclude<Province, 'All'>)}
                      className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                    >
                      <option value="Federal">Federal</option>
                      <option value="Sindh">Sindh</option>
                      <option value="Punjab">Punjab</option>
                      <option value="Khyber Pakhtunkhwa">Khyber Pakhtunkhwa</option>
                      <option value="Balochistan">Balochistan</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      {t.coursesSection.lastDateLabel}
                    </label>
                    <input
                      type="date"
                      value={suggestDeadline}
                      onChange={(e) => setSuggestDeadline(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {language === 'ur' ? 'آفیشل رجسٹریشن لنک (https://...)' : 'Official Registration URL (https://...)'}
                  </label>
                  <input
                    required
                    type="url"
                    placeholder="https://..."
                    value={suggestUrl}
                    onChange={(e) => setSuggestUrl(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {language === 'ur' ? 'مختصر تفصیل اور طریقہ کار' : 'Summary & Application Notes'}
                  </label>
                  <textarea
                    rows={3}
                    value={suggestDesc}
                    onChange={(e) => setSuggestDesc(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                  />
                </div>

                {suggestStatus === 'err' && (
                  <p className="text-xs text-red-700 dark:text-red-400">{suggestErr}</p>
                )}

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowSuggestModal(false)}
                    className="px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 rounded-lg cursor-pointer"
                  >
                    {t.common.cancel}
                  </button>
                  <button
                    type="submit"
                    disabled={suggestStatus === 'submitting'}
                    className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
                  >
                    {suggestStatus === 'submitting' ? t.common.submitting : t.common.submit}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
