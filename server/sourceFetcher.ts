import dns from 'node:dns/promises';
import net from 'node:net';
import type { MonitoredSource } from '../src/types.ts';

export interface RawDiscoveredItem {
  title: string;
  url: string;
  content: string;
  publishedDate: string; // YYYY-MM-DD or ''
  explicitDeadline?: string;
}

export interface SourceFetchOutcome {
  status: 'ok' | 'error' | 'skipped';
  error: string | null;
  items: RawDiscoveredItem[];
}

function isPrivateOrReservedIp(ip: string): boolean {
  const cleaned = ip.replace(/^::ffff:/i, '');
  if (net.isIPv4(cleaned)) {
    const parts = cleaned.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true; // link-local / cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
    if (a >= 224) return true; // multicast/reserved
    return false;
  }

  if (net.isIPv6(cleaned)) {
    const lower = cleaned.toLowerCase();
    if (lower === '::' || lower === '::1') return true;
    if (lower.startsWith('fe80:') || lower.startsWith('fc') || lower.startsWith('fd')) return true;
    return false;
  }

  return true;
}

export function validateUrlFormat(rawUrl: string): { valid: boolean; parsed?: URL; reason?: string } {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
    return { valid: false, reason: 'URL is required.' };
  }
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { valid: false, reason: 'Invalid URL syntax.' };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { valid: false, reason: 'Only http:// and https:// URLs are permitted.' };
  }

  if (parsed.username || parsed.password) {
    return { valid: false, reason: 'Embedded URL credentials are not allowed.' };
  }

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    return { valid: false, reason: 'Local or internal hostnames are blocked for security.' };
  }

  if (net.isIP(host) && isPrivateOrReservedIp(host)) {
    return { valid: false, reason: 'Private, loopback, or metadata IP addresses are blocked.' };
  }

  return { valid: true, parsed };
}

export async function validateSafePublicUrl(
  rawUrl: string,
): Promise<{ safe: boolean; url?: URL; reason?: string }> {
  const formatCheck = validateUrlFormat(rawUrl);
  if (!formatCheck.valid || !formatCheck.parsed) {
    return { safe: false, reason: formatCheck.reason };
  }

  const host = formatCheck.parsed.hostname.replace(/^\[|\]$/g, '');
  if (net.isIP(host)) {
    if (isPrivateOrReservedIp(host)) {
      return { safe: false, reason: 'Blocked private IP address.' };
    }
    return { safe: true, url: formatCheck.parsed };
  }

  try {
    const records = await dns.lookup(host, { all: true });
    if (!records.length) {
      return { safe: false, reason: 'Domain did not resolve to any public IP address.' };
    }
    for (const rec of records) {
      if (isPrivateOrReservedIp(rec.address)) {
        return { safe: false, reason: `Domain resolves to restricted address (${rec.address}).` };
      }
    }
    return { safe: true, url: formatCheck.parsed };
  } catch {
    // DNS may fail in restricted offline sandboxes; format is still validated
    return { safe: false, reason: `DNS lookup unavailable or failed for ${host}.` };
  }
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&rsquo;|&lsquo;/gi, "'")
    .replace(/&rdquo;|&ldquo;/gi, '"')
    .replace(/&ndash;|&mdash;/gi, '-')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex: string) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
    })
    .replace(/&#(\d+);/g, (_m, dec: string) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
    });
}

function stripTags(input: string): string {
  return decodeHtmlEntities(input)
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeIsoDate(raw?: string): string {
  if (!raw) return '';
  const cleaned = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(cleaned)) {
    return cleaned.slice(0, 10);
  }
  const parsed = new Date(cleaned);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toISOString().slice(0, 10);
  }
  return '';
}

function resolveItemUrl(candidate: string, baseUrl: string): string {
  try {
    const resolved = new URL(candidate.trim(), baseUrl);
    if (resolved.protocol === 'http:' || resolved.protocol === 'https:') {
      return resolved.toString();
    }
  } catch {
    // fall back
  }
  return baseUrl;
}

const SPAM_JUNK_REGEX =
  /\b(casino|online\s+casino|spinsup|goldwin|chicken\s+road|sports\s*bet|sportsbook|lucky\s+hunter|spinrise|royal\s+reels|royal\s+ace|spree\s+casino|let['’]?s\s+lucky|slot\s+machine|jackpot|roulette|blackjack|poker|baccarat|gambling|betting\s+app|1xbet|melbet|mostbet|aviator\s+game|cialis|viagra|porn|xxx|escort)\b/i;

const CHROME_JUNK_REGEX =
  /\b(diamond\s+jubilee|estd\.\s*\d{4}|skip\s+to\s+(?:main\s+)?content|cookie\s+policy|privacy\s+policy|terms\s+(?:and\s+conditions|of\s+use)|all\s+rights\s+reserved|copyright\s+©)\b/i;

export function isSpamOrJunkEntry(title: string, url: string, content: string): boolean {
  const combined = `${title}\n${url}\n${content}`;
  if (SPAM_JUNK_REGEX.test(combined)) return true;
  if (CHROME_JUNK_REGEX.test(title)) return true;
  if (/^\s*university\s+of\s+karachi\s+جامعہ\s+کراچی/i.test(title)) return true;
  return false;
}

function normalizeUrlForDedupe(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl.trim());
    parsed.hash = '';
    for (const key of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'fbclid', 'gclid']) {
      parsed.searchParams.delete(key);
    }
    return parsed.toString().replace(/\/+$/, '').toLowerCase();
  } catch {
    return rawUrl.trim().toLowerCase();
  }
}

function detectsAccessRestriction(status: number, body: string): string | null {
  if (status === 401 || status === 403) {
    return `HTTP ${status}: Portal restricted automated access or requires login (not bypassed).`;
  }
  if (status === 429) {
    return 'HTTP 429: Rate limited by official portal (respecting cooldown).';
  }
  const lower = body.slice(0, 4000).toLowerCase();
  if (
    lower.includes('g-recaptcha') ||
    lower.includes('hcaptcha') ||
    lower.includes('cf-turnstile') ||
    lower.includes('verify you are human') ||
    lower.includes('just a moment...') ||
    lower.includes('attention required! | cloudflare')
  ) {
    return 'CAPTCHA / anti-bot challenge detected; skipped without bypassing.';
  }
  if (lower.includes('type="password"') && lower.includes('login') && body.length < 12000) {
    return 'Authentication wall detected; skipped without bypassing.';
  }
  return null;
}

function extractAtomOrRssLink(block: string): string {
  // Prefer Atom <link ... rel="alternate" ... href="..."> or <link href="..."> without rel="self"/"enclosure"
  const linkTags = block.match(/<link\b[^>]*\/?>/gi) || [];
  let fallbackHref = '';
  for (const tag of linkTags) {
    const hrefMatch = /\bhref=["']([^"']+)["']/i.exec(tag);
    if (!hrefMatch?.[1]) continue;
    const relMatch = /\brel=["']([^"']+)["']/i.exec(tag);
    const rel = relMatch?.[1]?.toLowerCase().trim() || '';
    if (!rel || rel === 'alternate') {
      return decodeHtmlEntities(hrefMatch[1]).trim();
    }
    if (!fallbackHref && rel !== 'self' && rel !== 'enclosure') {
      fallbackHref = decodeHtmlEntities(hrefMatch[1]).trim();
    }
  }
  if (fallbackHref) return fallbackHref;

  const textLinkMatch = /<link[^>]*>([\s\S]*?)<\/link>/i.exec(block);
  if (textLinkMatch?.[1]) {
    return stripTags(textLinkMatch[1]);
  }

  const guidMatch = /<guid\b[^>]*isPermaLink=["']true["'][^>]*>([\s\S]*?)<\/guid>/i.exec(block);
  if (guidMatch?.[1]) {
    return stripTags(guidMatch[1]);
  }
  return '';
}

export function discoverAlternateFeedUrls(htmlBody: string, baseUrl: string): string[] {
  const found: string[] = [];
  const linkRegex = /<link\b[^>]*>/gi;
  let match: RegExpExecArray | null;
  while ((match = linkRegex.exec(htmlBody)) !== null && found.length < 3) {
    const tag = match[0];
    if (!/\brel=["'][^"']*\balternate\b[^"']*["']/i.test(tag)) continue;
    if (
      !/\btype=["']application\/(?:rss\+xml|atom\+xml|feed\+json|xml)["']/i.test(tag)
    ) {
      continue;
    }
    const hrefMatch = /\bhref=["']([^"']+)["']/i.exec(tag);
    if (!hrefMatch?.[1]) continue;
    const resolved = resolveItemUrl(decodeHtmlEntities(hrefMatch[1]), baseUrl);
    if (resolved !== baseUrl && !found.includes(resolved)) {
      found.push(resolved);
    }
  }
  return found;
}

function isXmlFeedBody(body: string): boolean {
  const head = body.slice(0, 4000).toLowerCase();
  return head.includes('<rss') || head.includes('<feed') || head.includes('<rdf:rdf');
}

export function extractItemsFromBody(
  body: string,
  sourceType: MonitoredSource['sourceType'],
  baseUrl: string,
): RawDiscoveredItem[] {
  const items: RawDiscoveredItem[] = [];
  const seenKeys = new Set<string>();
  const trimmed = body.trim();

  const pushUnique = (item: RawDiscoveredItem) => {
    if (!item.title || isSpamOrJunkEntry(item.title, item.url, item.content)) return;
    const key = `${normalizeUrlForDedupe(item.url)}::${item.title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().slice(0, 80)}`;
    if (seenKeys.has(key)) return;
    seenKeys.add(key);
    items.push(item);
  };

  // Support JSON API & JSON Feed 1.x (even when sourceType is rss if feed returns application/feed+json)
  if (sourceType === 'api' || (sourceType === 'rss' && trimmed.startsWith('{'))) {
    try {
      const parsed = JSON.parse(trimmed) as unknown;
      const list = Array.isArray(parsed)
        ? parsed
        : parsed && typeof parsed === 'object' && Array.isArray((parsed as { items?: unknown }).items)
          ? (parsed as { items: unknown[] }).items
          : parsed && typeof parsed === 'object' && Array.isArray((parsed as { data?: unknown }).data)
            ? (parsed as { data: unknown[] }).data
            : [];

      for (const entry of list.slice(0, 25)) {
        if (!entry || typeof entry !== 'object') continue;
        const rec = entry as Record<string, unknown>;
        const title = stripTags(String(rec.title ?? rec.name ?? '')).slice(0, 220);
        const url = resolveItemUrl(
          String(rec.url ?? rec.external_url ?? rec.link ?? baseUrl),
          baseUrl,
        );
        const content = stripTags(
          String(rec.content_text ?? rec.content_html ?? rec.description ?? rec.summary ?? rec.content ?? title),
        );
        const publishedDate = normalizeIsoDate(
          String(rec.date_published ?? rec.publishedAt ?? rec.publishedDate ?? rec.date ?? ''),
        );
        if (title) {
          pushUnique({
            title,
            url,
            content: content.slice(0, 2000),
            publishedDate,
            explicitDeadline: typeof rec.deadline === 'string' ? rec.deadline.trim() : undefined,
          });
        }
      }
      if (items.length > 0 || sourceType === 'api') {
        return items;
      }
    } catch {
      if (sourceType === 'api') return [];
    }
  }

  if (isXmlFeedBody(trimmed)) {
    const itemRegex = /<(?:item|entry)\b[^>]*>([\s\S]*?)<\/(?:item|entry)>/gi;
    let match: RegExpExecArray | null;
    while ((match = itemRegex.exec(trimmed)) !== null && items.length < 20) {
      const block = match[1];
      const titleMatch = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(block);
      const rawLink = extractAtomOrRssLink(block);
      const encodedMatch = /<content:encoded[^>]*>([\s\S]*?)<\/content:encoded>/i.exec(block);
      const descMatch =
        encodedMatch ||
        /<(description|summary|content)[^>]*>([\s\S]*?)<\/\1>/i.exec(block);
      const rawDesc = encodedMatch ? encodedMatch[1] : descMatch?.[2] ?? '';
      const dateMatch =
        /<(?:pubDate|published|updated|dc:date)[^>]*>([\s\S]*?)<\/(?:pubDate|published|updated|dc:date)>/i.exec(
          block,
        );
      const categories: string[] = [];
      const catRegex = /<category\b[^>]*>([\s\S]*?)<\/category>/gi;
      let catMatch: RegExpExecArray | null;
      while ((catMatch = catRegex.exec(block)) !== null && categories.length < 5) {
        const cleanedCat = stripTags(catMatch[1]);
        if (cleanedCat) categories.push(cleanedCat);
      }

      const title = stripTags(titleMatch?.[1] ?? '').slice(0, 220);
      const url = resolveItemUrl(rawLink || baseUrl, baseUrl);
      const descText = stripTags(rawDesc || title);
      const content = (categories.length > 0 && descText
        ? `${descText} [${categories.join(', ')}]`
        : descText || title
      ).slice(0, 2000);
      const publishedDate = normalizeIsoDate(stripTags(dateMatch?.[1] ?? ''));
      if (title) {
        pushUnique({ title, url, content, publishedDate });
      }
    }
    return items;
  }

  if (sourceType === 'sitemap' || body.includes('<urlset')) {
    const urlBlockRegex = /<url\b[^>]*>([\s\S]*?)<\/url>/gi;
    let match: RegExpExecArray | null;
    while ((match = urlBlockRegex.exec(body)) !== null && items.length < 12) {
      const block = match[1];
      const locMatch = /<loc[^>]*>([\s\S]*?)<\/loc>/i.exec(block);
      const modMatch = /<lastmod[^>]*>([\s\S]*?)<\/lastmod>/i.exec(block);
      const loc = stripTags(locMatch?.[1] ?? '');
      if (!loc) continue;
      const slug = loc.split('/').filter(Boolean).pop() ?? loc;
      const derivedTitle = slug
        .replace(/[-_]+/g, ' ')
        .replace(/\.[a-z0-9]+$/i, '')
        .trim();
      if (derivedTitle.length < 6) continue;
      pushUnique({
        title: derivedTitle.slice(0, 200),
        url: resolveItemUrl(loc, baseUrl),
        content: `Official portal update indexed from sitemap path: ${loc}`,
        publishedDate: normalizeIsoDate(stripTags(modMatch?.[1] ?? '')),
      });
    }
    return items;
  }

  // Permitted HTML extraction: inspect announcement-like links (excluding nav/login/bare-domain links)
  const anchorRegex = /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  const keywordRegex =
    /\b(job|jobs|vacancy|vacancies|career|careers|recruitment|scholarship|scholarships|admission|admissions|course|courses|training|notice|announcement|announcements|advertisement|merit|grant|bisp|nadra|hec|fpsc|spsc|ppsc|kppsc|bpsc|navttc|apply|open|2025|2026|2027)\b/i;
  const navSkipPathRegex = /\/(login|signin|register|contact|about|policies|sitemap|privacy|terms|faq)\/?$/i;
  const genericTextRegex = /^(www\.|https?:\/\/|more about |read more|view all|click here|home\b)/i;
  const baseNormalized = normalizeUrlForDedupe(baseUrl);
  let match: RegExpExecArray | null;
  while ((match = anchorRegex.exec(body)) !== null && items.length < 12) {
    const href = match[1];
    if (!href || href.startsWith('#') || href.startsWith('javascript:') || href.startsWith('mailto:')) {
      continue;
    }
    const text = stripTags(match[2])
      .replace(/[•·|]+$/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 200);
    if (text.length < 22 || genericTextRegex.test(text)) continue;
    const resolved = resolveItemUrl(href, baseUrl);
    if (normalizeUrlForDedupe(resolved) === baseNormalized) continue;
    try {
      const parsedResolved = new URL(resolved);
      if (navSkipPathRegex.test(parsedResolved.pathname)) continue;
      if (parsedResolved.pathname === '/' && !parsedResolved.search) continue;
    } catch {
      continue;
    }
    if (!keywordRegex.test(`${text} ${href}`)) continue;

    // Extract nearby date context from surrounding HTML snippet when available
    const windowStart = Math.max(0, match.index - 180);
    const windowEnd = Math.min(body.length, match.index + match[0].length + 220);
    const nearbyHtml = body.slice(windowStart, windowEnd);
    const timeAttrMatch = /<time[^>]*datetime=["']([^"']+)["']/i.exec(nearbyHtml);
    const isoNearMatch = /\b(202[4-7]-\d{2}-\d{2})\b/.exec(nearbyHtml);
    const textDateNearMatch =
      /\b([0-3]?\d\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*,?\s+202[4-7]|(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+[0-3]?\d,?\s+202[4-7])\b/i.exec(
        stripTags(nearbyHtml),
      );
    const publishedDate = normalizeIsoDate(
      timeAttrMatch?.[1] || isoNearMatch?.[1] || textDateNearMatch?.[1] || '',
    );

    pushUnique({
      title: text,
      url: resolved,
      content: text,
      publishedDate,
    });
  }

  return items;
}

const robotsCache = new Map<string, { disallowed: boolean; expiresAt: number }>();

async function isRobotsDisallowed(origin: string): Promise<boolean> {
  const cached = robotsCache.get(origin);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.disallowed;
  }
  let disallowed = false;
  try {
    const robotsUrl = new URL('/robots.txt', origin).toString();
    const robotsRes = await fetch(robotsUrl, {
      method: 'GET',
      headers: { 'User-Agent': 'RAASTA-Pakistan-CivicMonitor/1.0' },
      signal: AbortSignal.timeout(1500),
    });
    if (robotsRes.ok) {
      const robotsTxt = await robotsRes.text();
      if (/user-agent:\s*\*[\s\S]*?disallow:\s*\/\s*$/im.test(robotsTxt)) {
        disallowed = true;
      }
    }
  } catch {
    // robots.txt unavailable or timed out; continue to direct fetch check
  }
  robotsCache.set(origin, { disallowed, expiresAt: Date.now() + 5 * 60 * 1000 });
  return disallowed;
}

async function safeFetchPage(
  targetUrl: string,
  timeoutMs = 7000,
): Promise<
  | { ok: true; finalUrl: string; status: number; statusText: string; body: string }
  | { ok: false; skipped?: boolean; error: string }
> {
  try {
    const res = await fetch(targetUrl, {
      method: 'GET',
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; RAASTA-Pakistan/2.0; +https://pakistan.gov.pk)',
        Accept: 'application/rss+xml, application/atom+xml, application/xml, application/feed+json, application/json, text/html;q=0.9',
      },
      redirect: 'follow',
      signal: AbortSignal.timeout(timeoutMs),
    });

    const finalUrl = res.url || targetUrl;
    if (finalUrl !== targetUrl) {
      const redirSafety = await validateSafePublicUrl(finalUrl);
      if (!redirSafety.safe) {
        return {
          ok: false,
          error: `Blocked unsafe redirect destination: ${redirSafety.reason || 'restricted host'}`,
        };
      }
    }

    const body = await res.text();
    const restricted = detectsAccessRestriction(res.status, body);
    if (restricted) {
      return { ok: false, skipped: true, error: restricted };
    }

    if (!res.ok) {
      return {
        ok: false,
        error: `HTTP ${res.status} (${res.statusText || 'Request failed'})`,
      };
    }

    if (!body || !body.trim()) {
      return {
        ok: false,
        error: 'Empty response returned by source endpoint.',
      };
    }

    return { ok: true, finalUrl, status: res.status, statusText: res.statusText, body };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Network fetch error';
    return {
      ok: false,
      error: msg.includes('abort') || msg.includes('timeout') ? `Connection timed out (${Math.round(timeoutMs / 100) / 10}s).` : msg,
    };
  }
}

export async function fetchSourceAnnouncements(source: MonitoredSource): Promise<SourceFetchOutcome> {
  const safety = await validateSafePublicUrl(source.url);
  if (!safety.safe || !safety.url) {
    return {
      status: 'error',
      error: safety.reason || 'URL failed security validation.',
      items: [],
    };
  }

  if (await isRobotsDisallowed(safety.url.origin)) {
    return {
      status: 'skipped',
      error: 'Portal robots.txt disallows automated indexing (honoring policy).',
      items: [],
    };
  }

  const fetched = await safeFetchPage(safety.url.toString(), 7000);
  if (!fetched.ok) {
    return {
      status: fetched.skipped ? 'skipped' : 'error',
      error: fetched.error,
      items: [],
    };
  }

  // If source is RSS or HTML, check for <link rel="alternate" type="application/rss+xml|atom+xml">
  if (
    (source.sourceType === 'rss' || source.sourceType === 'html') &&
    !isXmlFeedBody(fetched.body) &&
    !(source.sourceType === 'rss' && fetched.body.trim().startsWith('{'))
  ) {
    const discoveredFeeds = discoverAlternateFeedUrls(fetched.body, fetched.finalUrl);
    for (const feedUrl of discoveredFeeds) {
      const feedSafety = await validateSafePublicUrl(feedUrl);
      if (!feedSafety.safe) continue;
      const feedRes = await safeFetchPage(feedUrl, 5000);
      if (feedRes.ok && (isXmlFeedBody(feedRes.body) || feedRes.body.trim().startsWith('{'))) {
        const feedItems = extractItemsFromBody(feedRes.body, 'rss', feedRes.finalUrl);
        if (feedItems.length > 0) {
          return { status: 'ok', error: null, items: feedItems };
        }
      }
    }

    if (source.sourceType === 'rss') {
      return {
        status: 'error',
        error: 'Endpoint returned HTML instead of valid RSS/Atom XML or JSON feed.',
        items: [],
      };
    }
  }

  const items = extractItemsFromBody(fetched.body, source.sourceType, fetched.finalUrl);
  if (source.sourceType === 'rss' && items.length === 0) {
    return {
      status: 'error',
      error: 'RSS/Atom feed parsed cleanly but contained zero valid non-spam items.',
      items: [],
    };
  }

  return {
    status: 'ok',
    error: null,
    items,
  };
}
