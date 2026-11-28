import crypto from 'node:crypto';
import type {
  AuditLogEntry,
  MonitoredSource,
  NationalUpdate,
  Opportunity,
  SyncEngineStats,
} from '../src/types.ts';
import { persistSyncBatch, readDb, saveSyncEngineState, type DatabaseSchema } from './db.ts';
import { fetchSourceAnnouncements, type RawDiscoveredItem } from './sourceFetcher.ts';
import {
  isAnnouncementExpired,
  isDeadlineExpired,
  processDiscoveredAnnouncement,
} from './updateProcessor.ts';

let syncLock = false;
let schedulerTimer: ReturnType<typeof setInterval> | null = null;
let startupTimer: ReturnType<typeof setTimeout> | null = null;

export function buildAuditLog(
  entry: Omit<AuditLogEntry, 'id' | 'timestamp'>,
): AuditLogEntry {
  return {
    id: `aud-${crypto.randomBytes(4).toString('hex')}`,
    timestamp: new Date().toISOString(),
    ...entry,
  };
}

export function appendAuditLog(
  db: DatabaseSchema,
  entry: Omit<AuditLogEntry, 'id' | 'timestamp'>,
): AuditLogEntry {
  const full = buildAuditLog(entry);
  db.syncAuditLogs.unshift(full);
  if (db.syncAuditLogs.length > 200) {
    db.syncAuditLogs = db.syncAuditLogs.slice(0, 200);
  }
  return full;
}

export interface SweepResult {
  expiredCount: number;
  expiredUpdates: NationalUpdate[];
  expiredOpportunities: Opportunity[];
  logs: AuditLogEntry[];
}

export function sweepExpiredItems(
  db: Pick<DatabaseSchema, 'nationalUpdates' | 'opportunities'> & {
    syncAuditLogs?: AuditLogEntry[];
  },
  actor: AuditLogEntry['actor'] = 'scheduler',
): SweepResult {
  let expiredCount = 0;
  const expiredUpdates: NationalUpdate[] = [];
  const expiredOpportunities: Opportunity[] = [];
  const logs: AuditLogEntry[] = [];
  const now = new Date();
  const today = now.toISOString().slice(0, 10);

  for (const item of db.nationalUpdates) {
    if (
      (item.status === 'auto_published' ||
        item.status === 'approved' ||
        item.status === 'pending_verification') &&
      isAnnouncementExpired(item, now)
    ) {
      item.status = 'expired';
      item.lastVerifiedDate = today;
      expiredCount += 1;
      expiredUpdates.push(item);
      const entry = buildAuditLog({
        actor,
        action: 'marked_expired',
        targetId: item.id,
        detail: `Marked update "${item.titleEn}" expired (deadline ${item.deadline}, published ${item.originalPublishedDate}).`,
      });
      if (db.syncAuditLogs) {
        db.syncAuditLogs.unshift(entry);
        if (db.syncAuditLogs.length > 200) {
          db.syncAuditLogs = db.syncAuditLogs.slice(0, 200);
        }
      }
      logs.push(entry);
    }
  }

  for (const opp of db.opportunities) {
    if ((opp.status === 'active' || opp.status === 'pending') && isDeadlineExpired(opp.deadline, now)) {
      opp.status = 'expired';
      opp.lastVerifiedDate = today;
      expiredCount += 1;
      expiredOpportunities.push(opp);
    }
  }

  return { expiredCount, expiredUpdates, expiredOpportunities, logs };
}

export interface IngestResult {
  outcome: 'created' | 'duplicate' | 'deadline_updated' | 'blocked';
  update?: NationalUpdate;
  reason?: string;
  logs: AuditLogEntry[];
}

export async function ingestRawItem(
  db: DatabaseSchema,
  rawItem: RawDiscoveredItem,
  source: MonitoredSource,
  actor: AuditLogEntry['actor'],
  isDemo = false,
): Promise<IngestResult> {
  const { candidate, blockedReason } = await processDiscoveredAnnouncement(rawItem, source, isDemo);
  if (blockedReason) {
    const log = appendAuditLog(db, {
      actor,
      action: 'source_skipped',
      targetId: source.id,
      detail: blockedReason,
    });
    return { outcome: 'blocked', reason: blockedReason, logs: [log] };
  }

  // Check exact hash or canonical URL+title match
  const existingIdx = db.nationalUpdates.findIndex(
    (u) =>
      u.contentHash === candidate.contentHash ||
      u.canonicalKey === candidate.canonicalKey ||
      (u.sourceUrl.trim().toLowerCase() === candidate.sourceUrl.trim().toLowerCase() &&
        u.titleEn.trim().toLowerCase() === candidate.titleEn.trim().toLowerCase()),
  );

  if (existingIdx !== -1) {
    const existing = db.nationalUpdates[existingIdx];
    // Detect deadline change on existing announcement
    if (
      candidate.deadline !== 'Not specified' &&
      candidate.deadline !== existing.deadline &&
      existing.deadline !== candidate.deadline
    ) {
      const prevDeadline = existing.deadline;
      existing.previousDeadline = prevDeadline;
      existing.deadline = candidate.deadline;
      existing.deadlineChangedAt = new Date().toISOString();
      existing.lastVerifiedDate = candidate.lastVerifiedDate;
      existing.contentHash = candidate.contentHash;
      if (isDeadlineExpired(candidate.deadline)) {
        existing.status = 'expired';
      } else if (existing.status === 'expired') {
        existing.status = candidate.trustedSource ? 'auto_published' : 'pending_verification';
      }
      const log = appendAuditLog(db, {
        actor,
        action: 'deadline_updated',
        targetId: existing.id,
        detail: `Deadline updated for "${existing.titleEn}": ${prevDeadline} -> ${candidate.deadline}.`,
      });
      return { outcome: 'deadline_updated', update: existing, logs: [log] };
    }

    db.syncEngineState.duplicatesSkippedCount += 1;
    const log = appendAuditLog(db, {
      actor,
      action: 'duplicate_skipped',
      targetId: existing.id,
      detail: `Skipped duplicate announcement "${candidate.titleEn}" from ${source.institutionCode}.`,
    });
    return {
      outcome: 'duplicate',
      update: existing,
      reason: 'Duplicate announcement skipped.',
      logs: [log],
    };
  }

  const created: NationalUpdate = {
    id: `upd-${crypto.randomBytes(4).toString('hex')}`,
    ...candidate,
  };

  db.nationalUpdates.unshift(created);
  db.syncEngineState.newAnnouncementsDetected += 1;

  let log: AuditLogEntry;
  if (created.status === 'auto_published') {
    db.syncEngineState.autoPublishedCount += 1;
    log = appendAuditLog(db, {
      actor,
      action: 'auto_published',
      targetId: created.id,
      detail: `Auto-published "${created.titleEn}" (${created.category}, ${created.province}) via ${created.processingMode}.`,
    });
  } else if (created.status === 'expired') {
    log = appendAuditLog(db, {
      actor,
      action: 'marked_expired',
      targetId: created.id,
      detail: `Discovered already-expired notice "${created.titleEn}" (deadline ${created.deadline}).`,
    });
  } else {
    log = appendAuditLog(db, {
      actor,
      action: 'queued_for_review',
      targetId: created.id,
      detail: `Queued "${created.titleEn}" for Admin verification (${created.validationWarnings.join('; ') || 'Manual check'}).`,
    });
  }

  return { outcome: 'created', update: created, logs: [log] };
}

function sortSourcesForSync(sources: MonitoredSource[]): MonitoredSource[] {
  const typeWeight: Record<MonitoredSource['sourceType'], number> = {
    rss: 0,
    api: 1,
    sitemap: 2,
    html: 3,
  };
  return [...sources].sort((a, b) => {
    const aNever = a.lastCheckedAt ? 1 : 0;
    const bNever = b.lastCheckedAt ? 1 : 0;
    if (aNever !== bNever) return aNever - bNever;
    const wDiff = typeWeight[a.sourceType] - typeWeight[b.sourceType];
    if (wDiff !== 0) return wDiff;
    const aTime = a.lastCheckedAt ? Date.parse(a.lastCheckedAt) : 0;
    const bTime = b.lastCheckedAt ? Date.parse(b.lastCheckedAt) : 0;
    return aTime - bTime;
  });
}

export async function syncSingleSource(
  sourceId: string,
  actor: 'manual_sync' | 'scheduler' = 'manual_sync',
): Promise<{
  ok: boolean;
  found: boolean;
  summary: string;
  source?: MonitoredSource;
}> {
  const db = await readDb();
  const source = db.monitoredSources.find((s) => s.id === sourceId);
  if (!source) {
    return { ok: false, found: false, summary: 'Monitored source not found.' };
  }

  const outcome = await fetchSourceAnnouncements(source);
  const checkedIso = new Date().toISOString();
  source.lastCheckedAt = checkedIso;
  source.lastStatus = outcome.status;
  source.lastError = outcome.error;

  const touchedUpdates: NationalUpdate[] = [];
  const newLogs: AuditLogEntry[] = [];
  let createdCount = 0;
  let updatedCount = 0;
  let dupeCount = 0;

  if (outcome.status === 'ok') {
    source.lastSuccessAt = checkedIso;
    source.itemsDetected += outcome.items.length;

    for (const rawItem of outcome.items) {
      const res = await ingestRawItem(db, rawItem, source, actor, false);
      newLogs.push(...res.logs);
      if (res.update && (res.outcome === 'created' || res.outcome === 'deadline_updated')) {
        touchedUpdates.push(res.update);
      }
      if (res.outcome === 'created') createdCount += 1;
      else if (res.outcome === 'duplicate') dupeCount += 1;
      else if (res.outcome === 'deadline_updated') updatedCount += 1;
    }
  } else if (outcome.status === 'skipped') {
    newLogs.push(
      appendAuditLog(db, {
        actor,
        action: 'source_skipped',
        targetId: source.id,
        detail: `${source.institutionCode}: ${outcome.error || 'Access restricted'}`,
      }),
    );
  } else {
    newLogs.push(
      appendAuditLog(db, {
        actor,
        action: 'source_error',
        targetId: source.id,
        detail: `${source.institutionCode}: ${outcome.error || 'Fetch failed'}`,
      }),
    );
  }

  const summary =
    outcome.status === 'ok'
      ? `${source.institutionCode}: Fetched ${outcome.items.length} entries (New: ${createdCount}, Updated: ${updatedCount}, Duplicates skipped: ${dupeCount}).`
      : `${source.institutionCode}: ${outcome.status.toUpperCase()} — ${outcome.error || 'Unable to fetch source.'}`;

  newLogs.push(
    appendAuditLog(db, {
      actor,
      action: 'sync_completed',
      targetId: source.id,
      detail: summary,
    }),
  );

  await persistSyncBatch({
    sources: [source],
    updates: touchedUpdates,
    logs: newLogs,
    state: db.syncEngineState,
  });

  return { ok: outcome.status === 'ok', found: true, summary, source };
}

export async function runSyncCycle(
  trigger: 'scheduler' | 'manual_sync',
): Promise<{ ok: boolean; summary: string; state: DatabaseSchema['syncEngineState'] }> {
  if (syncLock) {
    const db = await readDb();
    return {
      ok: false,
      summary: 'A synchronization cycle is already in progress.',
      state: db.syncEngineState,
    };
  }

  syncLock = true;
  const startedAtMs = Date.now();
  const startIso = new Date(startedAtMs).toISOString();
  const timeBudgetMs = process.env.VERCEL ? 7200 : 30000;

  let activeDb: DatabaseSchema | null = null;
  try {
    const db = await readDb();
    activeDb = db;
    db.syncEngineState.isSyncing = true;
    db.syncEngineState.lastSyncStartedAt = startIso;
    await saveSyncEngineState(db.syncEngineState);

    const sweep = sweepExpiredItems(db, trigger);
    const touchedUpdates = new Map<string, NationalUpdate>();
    for (const u of sweep.expiredUpdates) {
      touchedUpdates.set(u.id, u);
    }
    const newLogs: AuditLogEntry[] = [...sweep.logs];
    const touchedSources: MonitoredSource[] = [];

    const enabledSources = sortSourcesForSync(db.monitoredSources.filter((s) => s.enabled));

    let sourcesChecked = 0;
    let sourcesWorking = 0;
    let sourcesErrored = 0;
    let sourcesSkipped = 0;
    let cycleNew = 0;
    let cycleDupes = 0;
    let cycleUpdated = 0;
    let deferredDueToBudget = 0;

    // Process enabled sources in bounded parallel batches of 6
    const batchSize = 6;
    for (let i = 0; i < enabledSources.length; i += batchSize) {
      if (i > 0 && Date.now() - startedAtMs >= timeBudgetMs) {
        deferredDueToBudget = enabledSources.length - i;
        break;
      }

      const batch = enabledSources.slice(i, i + batchSize);
      const outcomes = await Promise.all(
        batch.map(async (src) => ({
          source: src,
          outcome: await fetchSourceAnnouncements(src),
        })),
      );

      for (const { source, outcome } of outcomes) {
        sourcesChecked += 1;
        const checkedIso = new Date().toISOString();
        source.lastCheckedAt = checkedIso;
        source.lastStatus = outcome.status;
        source.lastError = outcome.error;
        touchedSources.push(source);

        if (outcome.status === 'ok') {
          sourcesWorking += 1;
          source.lastSuccessAt = checkedIso;
          source.itemsDetected += outcome.items.length;

          for (const rawItem of outcome.items) {
            const res = await ingestRawItem(db, rawItem, source, trigger, false);
            newLogs.push(...res.logs);
            if (res.update && (res.outcome === 'created' || res.outcome === 'deadline_updated')) {
              touchedUpdates.set(res.update.id, res.update);
            }
            if (res.outcome === 'created') cycleNew += 1;
            else if (res.outcome === 'duplicate') cycleDupes += 1;
            else if (res.outcome === 'deadline_updated') cycleUpdated += 1;
          }
        } else if (outcome.status === 'skipped') {
          sourcesSkipped += 1;
          newLogs.push(
            appendAuditLog(db, {
              actor: trigger,
              action: 'source_skipped',
              targetId: source.id,
              detail: `${source.institutionCode}: ${outcome.error || 'Access restricted'}`,
            }),
          );
        } else {
          sourcesErrored += 1;
          newLogs.push(
            appendAuditLog(db, {
              actor: trigger,
              action: 'source_error',
              targetId: source.id,
              detail: `${source.institutionCode}: ${outcome.error || 'Fetch failed'}`,
            }),
          );
        }
      }
    }

    const doneIso = new Date().toISOString();
    const intervalMs = Math.max(5, db.syncEngineState.intervalMinutes || 60) * 60 * 1000;
    const budgetNote =
      deferredDueToBudget > 0
        ? ` (${deferredDueToBudget} queued for next rotation within serverless limit.)`
        : '';
    const summary = `Checked ${sourcesChecked} sources (${sourcesWorking} ok, ${sourcesSkipped} skipped, ${sourcesErrored} errors). New: ${cycleNew}, Updated: ${cycleUpdated}, Duplicates skipped: ${cycleDupes}, Expired marked: ${sweep.expiredCount}.${budgetNote}`;

    db.syncEngineState.isSyncing = false;
    db.syncEngineState.lastSuccessfulSyncAt = doneIso;
    if (trigger === 'scheduler') {
      db.syncEngineState.lastScheduledSyncAt = doneIso;
    }
    db.syncEngineState.nextScheduledSyncAt = new Date(Date.now() + intervalMs).toISOString();
    db.syncEngineState.totalSyncRuns += 1;
    db.syncEngineState.lastRunSummary = summary;

    newLogs.push(
      appendAuditLog(db, {
        actor: trigger,
        action: 'sync_completed',
        detail: summary,
      }),
    );

    await persistSyncBatch({
      sources: touchedSources,
      updates: Array.from(touchedUpdates.values()),
      expiredOpportunities: sweep.expiredOpportunities,
      logs: newLogs,
      state: db.syncEngineState,
    });

    return { ok: true, summary, state: db.syncEngineState };
  } finally {
    syncLock = false;
    if (activeDb?.syncEngineState.isSyncing) {
      try {
        activeDb.syncEngineState.isSyncing = false;
        await saveSyncEngineState(activeDb.syncEngineState);
      } catch {
        // Ignore cleanup error
      }
    }
  }
}

export function startSyncScheduler(): void {
  // Serverless environments use Vercel Cron (/api/cron/sync) rather than in-process timers
  if (process.env.VERCEL) return;
  if (schedulerTimer || startupTimer) return;

  // Run initial scheduled check 1.5 seconds after server startup (non-blocking)
  startupTimer = setTimeout(() => {
    startupTimer = null;
    void (async () => {
      try {
        const db = await readDb();
        if (db.syncEngineState.schedulerEnabled) {
          await runSyncCycle('scheduler');
        }
      } catch {
        // Ignore startup check failure
      }
    })();
  }, 1500);

  // Check every 60 seconds whether the scheduled interval has elapsed
  schedulerTimer = setInterval(() => {
    void (async () => {
      try {
        const db = await readDb();
        if (!db.syncEngineState.schedulerEnabled || syncLock) return;
        const nextRun = db.syncEngineState.nextScheduledSyncAt
          ? Date.parse(db.syncEngineState.nextScheduledSyncAt)
          : 0;
        if (!nextRun || Date.now() >= nextRun) {
          await runSyncCycle('scheduler');
        }
      } catch {
        // Ignore periodic check failure
      }
    })();
  }, 60 * 1000);
}

export function computeEngineStats(
  db: Pick<DatabaseSchema, 'monitoredSources' | 'nationalUpdates' | 'syncEngineState'>,
): SyncEngineStats {
  const totalSources = db.monitoredSources.length;
  const workingSources = db.monitoredSources.filter((s) => s.lastStatus === 'ok').length;
  const errorSources = db.monitoredSources.filter((s) => s.lastStatus === 'error').length;

  const autoPublishedPosts = db.nationalUpdates.filter(
    (u) => u.status === 'auto_published' || u.status === 'approved',
  ).length;
  const pendingVerification = db.nationalUpdates.filter(
    (u) => u.status === 'pending_verification',
  ).length;
  const expiredAnnouncements = db.nationalUpdates.filter((u) => u.status === 'expired').length;

  return {
    totalSources,
    workingSources,
    errorSources,
    newAnnouncementsDetected: db.syncEngineState.newAnnouncementsDetected,
    autoPublishedPosts,
    pendingVerification,
    expiredAnnouncements,
    duplicateAnnouncements: db.syncEngineState.duplicatesSkippedCount,
    lastSuccessfulSyncAt: db.syncEngineState.lastSuccessfulSyncAt,
    lastScheduledSyncAt: db.syncEngineState.lastScheduledSyncAt,
    nextScheduledSyncAt: db.syncEngineState.nextScheduledSyncAt,
    schedulerEnabled: db.syncEngineState.schedulerEnabled,
    intervalMinutes: db.syncEngineState.intervalMinutes,
    isSyncing: db.syncEngineState.isSyncing,
    totalSyncRuns: db.syncEngineState.totalSyncRuns,
    lastRunSummary: db.syncEngineState.lastRunSummary,
  };
}
