import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Briefcase,
  Calculator,
  Calendar,
  ExternalLink,
  FileCheck2,
  GraduationCap,
  MapPin,
  Newspaper,
  Radio,
  Search,
  ShieldCheck,
  TriangleAlert,
} from 'lucide-react';
import type {
  DocumentGuide,
  Language,
  NationalUpdate,
  Opportunity,
  PageId,
  Province,
  UpdateCategory,
} from '../types';
import type { TranslationBundle } from '../i18n/translations';
import { isOpportunityExpired, isUpdateExpired } from '../utils/dates';
import { safeExternalUrl } from '../utils/url';

interface HomePageProps {
  language: Language;
  t: TranslationBundle;
  opportunities: Opportunity[];
  guides: DocumentGuide[];
  nationalUpdates: NationalUpdate[];
  onNavigate: (page: PageId) => void;
  onOpenUpdateCategory: (category: UpdateCategory | 'all') => void;
  onSearchUpdates: (query: string) => void;
}

const ALL_UPDATE_CATEGORIES: UpdateCategory[] = [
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

interface UnifiedFeedCardItem {
  id: string;
  title: string;
  summary: string;
  sourceName: string;
  sourceUrl: string;
  province: Province;
  categoryLabel: string;
  publishedDate: string;
  deadline: string;
  expired: boolean;
  onOpen: () => void;
}

function normalizeDedupeUrl(rawUrl: string): string {
  return rawUrl.trim().toLowerCase().replace(/\/+$/, '').replace(/^https?:\/\/(www\.)?/, '');
}

function sortNewestFirst(a: NationalUpdate, b: NationalUpdate): number {
  const pubCmp = (b.originalPublishedDate || '').localeCompare(a.originalPublishedDate || '');
  if (pubCmp !== 0) return pubCmp;
  return (b.discoveredAt || '').localeCompare(a.discoveredAt || '');
}

export const HomePage: React.FC<HomePageProps> = ({
  language,
  t,
  opportunities,
  guides,
  nationalUpdates,
  onNavigate,
  onOpenUpdateCategory,
  onSearchUpdates,
}) => {
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [studentImgFailed, setStudentImgFailed] = useState(false);
  const [heroSearch, setHeroSearch] = useState('');
  const ArrowIcon = language === 'ur' ? ArrowLeft : ArrowRight;

  const cleanUpdates = useMemo(
    () =>
      nationalUpdates
        .filter(
          (u) =>
            !u.isDemo &&
            (u.status === 'auto_published' ||
              u.status === 'approved' ||
              u.status === 'expired'),
        )
        .sort(sortNewestFirst),
    [nationalUpdates],
  );

  const cleanOpportunities = useMemo(
    () =>
      opportunities.filter(
        (o) => !o.isDemo && (o.status === 'active' || o.status === 'expired'),
      ),
    [opportunities],
  );

  const tickerItems = useMemo(
    () => cleanUpdates.filter((u) => !isUpdateExpired(u)).slice(0, 14),
    [cleanUpdates],
  );

  const toCardFromUpdate = (upd: NationalUpdate): UnifiedFeedCardItem => ({
    id: upd.id,
    title: language === 'ur' ? upd.titleUr : upd.titleEn,
    summary: language === 'ur' ? upd.summaryUr : upd.summaryEn,
    sourceName: language === 'ur' ? upd.sourceNameUr : upd.sourceNameEn,
    sourceUrl: upd.sourceUrl,
    province: upd.province,
    categoryLabel: t.updates.categories[upd.category],
    publishedDate: upd.originalPublishedDate,
    deadline: upd.deadline,
    expired: isUpdateExpired(upd),
    onOpen: () => onOpenUpdateCategory(upd.category),
  });

  const toCardFromOpportunity = (opp: Opportunity, targetPage: PageId): UnifiedFeedCardItem => ({
    id: opp.id,
    title: language === 'ur' ? opp.titleUr : opp.titleEn,
    summary: language === 'ur' ? opp.descriptionUr : opp.descriptionEn,
    sourceName: language === 'ur' ? opp.organizationUr : opp.organizationEn,
    sourceUrl: opp.officialUrl,
    province: opp.province,
    categoryLabel: t.nav[targetPage],
    publishedDate: opp.lastVerifiedDate,
    deadline: opp.deadline,
    expired: isOpportunityExpired(opp),
    onOpen: () => onNavigate(targetPage),
  });

  const rssNewsItems = useMemo(() => {
    const matching = cleanUpdates.filter(
      (u) => u.category === 'rss_news' || u.sourceId.startsWith('src-rss-'),
    );
    const active = matching.filter((u) => !isUpdateExpired(u));
    const expired = matching.filter((u) => isUpdateExpired(u));
    return [...active, ...expired].slice(0, 6).map(toCardFromUpdate);
  }, [cleanUpdates, language, t]);

  const latestNewsItems = useMemo(
    () =>
      cleanUpdates
        .filter((u) => !isUpdateExpired(u))
        .slice(0, 6)
        .map(toCardFromUpdate),
    [cleanUpdates, language, t],
  );

  const allJobsItems = useMemo(() => {
    const oppJobs = cleanOpportunities
      .filter((o) => o.category === 'job')
      .map((o) => toCardFromOpportunity(o, 'jobs'));
    const seenUrls = new Set(oppJobs.map((i) => normalizeDedupeUrl(i.sourceUrl)));
    const updateJobs = cleanUpdates
      .filter(
        (u) =>
          (u.category === 'gov_jobs' ||
            u.category === 'police_recruitment' ||
            u.category === 'armed_forces') &&
          !seenUrls.has(normalizeDedupeUrl(u.sourceUrl)),
      )
      .map(toCardFromUpdate);
    const combined = [...oppJobs, ...updateJobs];
    return [
      ...combined.filter((i) => !i.expired),
      ...combined.filter((i) => i.expired),
    ].slice(0, 6);
  }, [cleanOpportunities, cleanUpdates, language, t]);

  const admissionsItems = useMemo(() => {
    const matching = cleanUpdates.filter((u) => u.category === 'university_admissions');
    return [
      ...matching.filter((u) => !isUpdateExpired(u)),
      ...matching.filter((u) => isUpdateExpired(u)),
    ]
      .slice(0, 4)
      .map(toCardFromUpdate);
  }, [cleanUpdates, language, t]);

  const scholarshipsItems = useMemo(() => {
    const oppSch = cleanOpportunities
      .filter((o) => o.category === 'scholarship')
      .map((o) => toCardFromOpportunity(o, 'scholarships'));
    const seenUrls = new Set(oppSch.map((i) => normalizeDedupeUrl(i.sourceUrl)));
    const updateSch = cleanUpdates
      .filter(
        (u) =>
          u.category === 'scholarships' &&
          !seenUrls.has(normalizeDedupeUrl(u.sourceUrl)),
      )
      .map(toCardFromUpdate);
    const combined = [...oppSch, ...updateSch];
    return [
      ...combined.filter((i) => !i.expired),
      ...combined.filter((i) => i.expired),
    ].slice(0, 4);
  }, [cleanOpportunities, cleanUpdates, language, t]);

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const u of cleanUpdates) {
      counts[u.category] = (counts[u.category] || 0) + 1;
    }
    return counts;
  }, [cleanUpdates]);

  const topGuides = guides.slice(0, 4);

  const quickIcons: Record<string, React.ComponentType<{ className?: string }>> = {
    scholarships: GraduationCap,
    jobs: Briefcase,
    guides: FileCheck2,
    report: TriangleAlert,
  };

  const renderSectionCards = (
    items: UnifiedFeedCardItem[],
    columnsClass = 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3',
  ) => {
    if (items.length === 0) {
      return (
        <div className="bg-white/75 dark:bg-slate-900/75 backdrop-blur-sm border border-emerald-900/10 dark:border-slate-800 rounded-xl p-6 text-center text-sm text-slate-600 dark:text-slate-400">
          {t.home.noLiveSectionData}
        </div>
      );
    }

    return (
      <div className={`grid ${columnsClass} gap-4`}>
        {items.map((item) => (
          <article
            key={item.id}
            className={`bg-white/75 dark:bg-slate-900/75 backdrop-blur-sm border rounded-xl p-5 flex flex-col justify-between gap-3 transition-colors ${
              item.expired
                ? 'border-red-300/70 dark:border-red-900/60'
                : 'border-emerald-900/10 dark:border-slate-800 hover:border-emerald-600/40 dark:hover:border-emerald-500/40'
            }`}
          >
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {item.expired ? (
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
                <span className="font-semibold text-emerald-800 dark:text-emerald-400">
                  {item.categoryLabel}
                </span>
                <span aria-hidden="true">·</span>
                <span>{t.provinces[item.province]}</span>
              </div>

              <h3 className="text-sm font-bold text-slate-900 dark:text-white leading-snug">
                {item.title}
              </h3>

              <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2 leading-relaxed">
                {item.summary}
              </p>
            </div>

            <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 space-y-2 text-xs tabular-nums">
              <div className="flex flex-wrap items-center justify-between gap-2 text-slate-500 dark:text-slate-400">
                <span className="truncate font-medium text-slate-700 dark:text-slate-300">
                  {t.common.sourceLabel}: {item.sourceName}
                </span>
                <span className="inline-flex items-center gap-1 shrink-0">
                  <Calendar className="w-3 h-3" />
                  <span>
                    {t.common.publishedDate}: {item.publishedDate}
                  </span>
                </span>
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500 dark:text-slate-400">
                  {item.deadline !== 'Not specified' ? (
                    <>
                      {t.common.deadline}:{' '}
                      <strong className="text-slate-800 dark:text-slate-200">{item.deadline}</strong>
                    </>
                  ) : (
                    <span>{item.sourceName}</span>
                  )}
                </span>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={item.onOpen}
                    className="text-emerald-800 dark:text-emerald-400 font-semibold hover:underline cursor-pointer"
                  >
                    {t.common.viewDetails}
                  </button>
                  <a
                    href={safeExternalUrl(item.sourceUrl)}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={t.common.officialWebsite}
                    className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300 hover:text-emerald-800 dark:hover:text-emerald-400"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>
            </div>
          </article>
        ))}
      </div>
    );
  };

  return (
    <div className="space-y-10">
      {/* Top Continuously Scrolling Latest News Ticker */}
      <section
        aria-label={t.home.tickerTitle}
        className="bg-emerald-950/95 dark:bg-slate-900/90 backdrop-blur-sm border border-emerald-800/50 text-white rounded-xl overflow-hidden flex items-stretch"
      >
        <button
          type="button"
          onClick={() => onOpenUpdateCategory('rss_news')}
          className="px-3.5 py-2.5 bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-bold uppercase tracking-wider flex items-center gap-2 shrink-0 cursor-pointer transition-colors"
        >
          <span className="w-2 h-2 rounded-full bg-white" aria-hidden="true" />
          <span className="whitespace-nowrap">{t.common.liveLabel}</span>
          <span className="hidden sm:inline whitespace-nowrap">· {t.home.tickerTitle}</span>
        </button>

        {tickerItems.length === 0 ? (
          <div className="px-4 py-2.5 text-xs text-emerald-100/85 flex items-center">
            <span>{t.home.tickerEmpty}</span>
          </div>
        ) : (
          <div className="raasta-ticker-viewport flex-1 min-w-0 flex items-center">
            <div dir="ltr" className="raasta-ticker-track items-center py-2.5">
              {[0, 1].map((copyIdx) => (
                <div
                  key={copyIdx}
                  aria-hidden={copyIdx === 1}
                  className="flex items-center gap-6 px-4 shrink-0"
                >
                  {tickerItems.map((item) => (
                    <a
                      key={`${copyIdx}-${item.id}`}
                      href={safeExternalUrl(item.sourceUrl)}
                      target="_blank"
                      rel="noopener noreferrer"
                      tabIndex={copyIdx === 1 ? -1 : 0}
                      dir={language === 'ur' ? 'rtl' : 'ltr'}
                      className="inline-flex items-center gap-2 text-xs text-emerald-50 hover:text-emerald-300 whitespace-nowrap transition-colors"
                    >
                      <span className="font-semibold text-emerald-300">
                        [{language === 'ur' ? item.sourceNameUr : item.sourceNameEn}]
                      </span>
                      <span>{language === 'ur' ? item.titleUr : item.titleEn}</span>
                      <span className="text-emerald-200/70 tabular-nums">
                        ({item.originalPublishedDate})
                      </span>
                      <ExternalLink className="w-3 h-3 text-emerald-200/70 shrink-0" />
                    </a>
                  ))}
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Grand NADRA-Style Green & White Portal Hero with Frosted Glass Search */}
      <section className="rounded-2xl overflow-hidden border border-emerald-900/15 dark:border-emerald-800/60 bg-white/80 dark:bg-slate-900/80 backdrop-blur-md">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-7 bg-gradient-to-br from-emerald-900 via-emerald-800 to-emerald-700 p-6 sm:p-8 lg:p-10 text-white flex flex-col justify-center space-y-5">
            <div className="inline-flex items-center gap-2 text-xs font-semibold tracking-wide text-emerald-100">
              <ShieldCheck className="w-4 h-4 text-emerald-200 shrink-0" />
              <span>{t.home.kicker}</span>
            </div>

            <h1
              className="font-bold tracking-tight text-white leading-tight"
              style={{ fontSize: 'clamp(1.75rem, 3.2vw, 2.75rem)', textWrap: 'balance' }}
            >
              {t.home.heroTitle}
            </h1>

            <p className="text-sm sm:text-base text-emerald-50/95 leading-relaxed max-w-2xl">
              {t.home.heroSubtitle}
            </p>

            {/* Light Glass Search Bar */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                onSearchUpdates(heroSearch);
              }}
              className="bg-white/85 dark:bg-slate-900/85 backdrop-blur-md border border-white/60 dark:border-emerald-700/50 rounded-xl p-1.5 flex flex-col sm:flex-row gap-2 max-w-2xl"
            >
              <div className="relative flex-1 min-w-0">
                <Search className="w-4 h-4 text-emerald-800 dark:text-emerald-400 absolute top-1/2 -translate-y-1/2 start-3.5 pointer-events-none" />
                <input
                  type="text"
                  value={heroSearch}
                  onChange={(e) => setHeroSearch(e.target.value)}
                  placeholder={t.home.searchPlaceholder}
                  aria-label={t.home.searchPlaceholder}
                  className="w-full ps-10 pe-3 py-2.5 text-sm bg-transparent text-slate-900 dark:text-white placeholder:text-slate-500 dark:placeholder:text-slate-400 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                className="px-5 py-2.5 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {t.home.searchButton}
              </button>
            </form>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => onNavigate('guides')}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-emerald-950 bg-white hover:bg-emerald-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>{t.home.primaryCta}</span>
                <ArrowIcon className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('scholarships')}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-emerald-950/35 hover:bg-emerald-950/55 backdrop-blur-sm border border-white/25 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>{t.home.secondaryCta}</span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 min-h-[240px] lg:min-h-[320px] bg-emerald-950 relative overflow-hidden">
            {!heroImgFailed ? (
              <img
                src="/src/assets/images/hero_pakistan_civic_1795725311710.jpg"
                alt="Pakistani citizens and students accessing civic guidance kiosks in a modern resource center"
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                onError={() => setHeroImgFailed(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-emerald-900 via-emerald-800 to-slate-900 flex flex-col items-center justify-center p-6 text-center text-white">
                <MapPin className="w-10 h-10 text-emerald-200 mb-3" />
                <p className="text-base font-semibold">{t.brand}</p>
                <p className="text-xs text-emerald-100 mt-1">{t.footer.sindhFocus}</p>
              </div>
            )}
            <div className="absolute inset-x-0 bottom-0 bg-slate-950/65 backdrop-blur-sm border-t border-white/15 px-5 py-3 text-white">
              <p className="text-xs font-medium text-emerald-200">
                {language === 'ur' ? 'سندھ اور پاکستان · مستند لائیو معلومات' : 'Sindh & Pakistan · Live Verified Sources'}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 4-Column Quick-Start Strip */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-white">{t.home.quickStartTitle}</h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">{t.home.quickStartSubtitle}</p>
          </div>
          <div className="flex items-center gap-3 text-xs font-medium">
            <button
              type="button"
              onClick={() => onNavigate('calculators')}
              className="inline-flex items-center gap-1.5 text-emerald-800 dark:text-emerald-400 hover:underline cursor-pointer"
            >
              <Calculator className="w-3.5 h-3.5" />
              <span>{t.nav.calculators}</span>
            </button>
            <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => onNavigate('courses')}
              className="inline-flex items-center gap-1.5 text-emerald-800 dark:text-emerald-400 hover:underline cursor-pointer"
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>{t.nav.courses}</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {t.home.quickCards.map((card) => {
            const Icon = quickIcons[card.page] || GraduationCap;
            return (
              <button
                key={card.page}
                type="button"
                onClick={() => onNavigate(card.page)}
                className="text-start bg-white/75 dark:bg-slate-900/75 backdrop-blur-sm border border-emerald-900/10 dark:border-slate-800 hover:border-emerald-600/60 dark:hover:border-emerald-500/60 rounded-xl p-5 transition-colors flex flex-col justify-between gap-4 cursor-pointer group focus-visible:outline-2 focus-visible:outline-emerald-700"
              >
                <div className="space-y-2.5">
                  <div className="w-10 h-10 rounded-lg bg-emerald-700/10 dark:bg-emerald-500/15 border border-emerald-700/15 dark:border-emerald-500/25 text-emerald-800 dark:text-emerald-400 flex items-center justify-center">
                    <Icon className="w-5 h-5" />
                  </div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white group-hover:text-emerald-800 dark:group-hover:text-emerald-400 transition-colors">
                    {card.title}
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">{card.desc}</p>
                </div>
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800 dark:text-emerald-400">
                  <span>{t.common.viewDetails}</span>
                  <ArrowIcon className="w-3.5 h-3.5" />
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Section 1: RSS News & Live Headlines */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <Radio className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
              <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                {t.home.rssSectionTitle}
              </h2>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-400">{t.home.rssSectionSubtitle}</p>
          </div>
          <button
            type="button"
            onClick={() => onOpenUpdateCategory('rss_news')}
            className="text-sm font-semibold text-emerald-800 dark:text-emerald-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            {t.home.viewAll}
          </button>
        </div>

        {renderSectionCards(rssNewsItems)}
      </section>

      {/* Section 2: Latest Verified News & Notices */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <Newspaper className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
              <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                {t.home.latestSectionTitle}
              </h2>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-400">{t.home.latestSectionSubtitle}</p>
          </div>
          <button
            type="button"
            onClick={() => onOpenUpdateCategory('all')}
            className="text-sm font-semibold text-emerald-800 dark:text-emerald-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            {t.home.viewAll}
          </button>
        </div>

        {renderSectionCards(latestNewsItems)}
      </section>

      {/* Section 3: All Jobs */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-white">
              {t.home.jobsSectionTitle}
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">{t.home.jobsSectionSubtitle}</p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('jobs')}
            className="text-sm font-semibold text-emerald-800 dark:text-emerald-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            {t.home.viewAll}
          </button>
        </div>

        {renderSectionCards(allJobsItems)}
      </section>

      {/* Section 4 & 5: University Admissions + Scholarships */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-start">
        <div className="space-y-4">
          <div className="flex items-end justify-between gap-2">
            <div>
              <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                {t.home.admissionsSectionTitle}
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                {t.home.admissionsSectionSubtitle}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onOpenUpdateCategory('university_admissions')}
              className="text-sm font-semibold text-emerald-800 dark:text-emerald-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              {t.home.viewAll}
            </button>
          </div>
          {renderSectionCards(admissionsItems, 'grid-cols-1')}
        </div>

        <div className="space-y-4">
          <div className="flex items-end justify-between gap-2">
            <div>
              <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                {t.home.scholarshipsSectionTitle}
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                {t.home.scholarshipsSectionSubtitle}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('scholarships')}
              className="text-sm font-semibold text-emerald-800 dark:text-emerald-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              {t.home.viewAll}
            </button>
          </div>
          {renderSectionCards(scholarshipsItems, 'grid-cols-1')}
        </div>
      </section>

      {/* Document Guides & Complete Categories Hub */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: All Citizen & Update Categories */}
        <div className="lg:col-span-7 bg-white/75 dark:bg-slate-900/75 backdrop-blur-sm border border-emerald-900/10 dark:border-slate-800 rounded-xl p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
            <div>
              <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                {t.home.categoriesHubTitle}
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                {t.home.categoriesHubSubtitle}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onOpenUpdateCategory('all')}
              className="text-sm font-semibold text-emerald-800 dark:text-emerald-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              {t.home.viewAll}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {ALL_UPDATE_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => onOpenUpdateCategory(cat)}
                className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs font-semibold bg-white/80 dark:bg-slate-800/70 text-slate-800 dark:text-slate-100 border border-emerald-900/10 dark:border-slate-700 hover:border-emerald-600 dark:hover:border-emerald-500 rounded-lg transition-colors text-start cursor-pointer"
              >
                <span className="truncate">{t.updates.categories[cat]}</span>
                <span className="text-emerald-800 dark:text-emerald-400 tabular-nums shrink-0 font-bold">
                  {categoryCounts[cat] || 0}
                </span>
              </button>
            ))}
          </div>

          <div className="pt-3 border-t border-emerald-900/10 dark:border-slate-800 flex flex-wrap gap-2">
            {(['internships', 'courses', 'guides', 'calculators', 'report'] as PageId[]).map(
              (page) => (
                <button
                  key={page}
                  type="button"
                  onClick={() => onNavigate(page)}
                  className="px-3 py-1.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300 bg-emerald-700/10 dark:bg-emerald-950/60 border border-emerald-700/20 dark:border-emerald-800 hover:bg-emerald-700/15 dark:hover:bg-emerald-900/60 rounded-lg transition-colors cursor-pointer"
                >
                  {t.nav[page]}
                </button>
              ),
            )}
          </div>
        </div>

        {/* Right: Document Guides Highlight + Student Image */}
        <div className="lg:col-span-5">
          <div className="rounded-xl overflow-hidden border border-emerald-900/10 dark:border-slate-800 bg-white/75 dark:bg-slate-900/75 backdrop-blur-sm">
            <div className="h-44 overflow-hidden bg-emerald-950/10 dark:bg-slate-800">
              {!studentImgFailed ? (
                <img
                  src="/src/assets/images/scholarships_sindh_students_1795725312407.jpg"
                  alt="University students in Sindh studying together with laptops and textbooks"
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  onError={() => setStudentImgFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full bg-emerald-900 flex items-center justify-center text-white">
                  <GraduationCap className="w-10 h-10 text-emerald-200" />
                </div>
              )}
            </div>
            <div className="p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">{t.nav.guides}</h3>
                <button
                  type="button"
                  onClick={() => onNavigate('guides')}
                  className="text-xs font-semibold text-emerald-800 dark:text-emerald-400 hover:underline cursor-pointer"
                >
                  {t.home.viewAll}
                </button>
              </div>
              <div className="divide-y divide-emerald-900/10 dark:divide-slate-800">
                {topGuides.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => onNavigate('guides')}
                    className="w-full py-3 text-start flex items-center justify-between gap-3 hover:text-emerald-800 dark:hover:text-emerald-400 transition-colors cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {language === 'ur' ? g.titleUr : g.titleEn}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {language === 'ur' ? g.authorityUr : g.authorityEn}
                      </p>
                    </div>
                    <ArrowIcon className="w-4 h-4 shrink-0 text-emerald-700 dark:text-emerald-400" />
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Sindh-First Expansion Roadmap */}
      <section className="bg-gradient-to-br from-emerald-950 via-emerald-900 to-slate-900 border border-emerald-800/60 text-white rounded-2xl p-6 sm:p-8 space-y-6">
        <div className="max-w-2xl space-y-2">
          <h2 className="text-xl sm:text-2xl font-bold">{t.home.expansionTitle}</h2>
          <p className="text-sm text-emerald-100/85 leading-relaxed">{t.home.expansionSubtitle}</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {t.home.expansionStages.map((stage) => (
            <div
              key={stage.region}
              className="bg-white/10 backdrop-blur-sm border border-white/15 rounded-xl p-5 space-y-2"
            >
              <p className="text-xs font-semibold text-emerald-300">{stage.status}</p>
              <h3 className="text-base font-bold text-white">{stage.region}</h3>
              <p className="text-sm text-emerald-50/85 leading-relaxed">{stage.detail}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
