import { createHash, randomBytes } from 'node:crypto';

export function hashPii(value, salt) {
  if (!value) return undefined;
  return createHash('sha256').update(`${salt}:${String(value).toLowerCase()}`).digest('hex').slice(0, 24);
}

export function createSecurityJournal({ salt = randomBytes(16).toString('hex'), retentionDays = 90, now = () => new Date() } = {}) {
  return {
    salt,
    retentionDays,
    now,
    events: []
  };
}

export function recordSecurityEvent(journal, event) {
  const at = event.at || journal.now().toISOString();
  const entry = {
    id: event.id || `evt_${journal.events.length + 1}`,
    at,
    action: event.action,
    outcome: event.outcome,
    actorHash: hashPii(event.actorId || event.email, journal.salt),
    ipHash: hashPii(event.ip, journal.salt),
    project: event.project,
    contributionId: event.contributionId,
    reason: event.reason,
    expiresAt: new Date(new Date(at).getTime() + journal.retentionDays * 86400000).toISOString()
  };
  Object.keys(entry).forEach((key) => entry[key] === undefined && delete entry[key]);
  journal.events.push(entry);
  return entry;
}

export function pruneJournal(journal, at = journal.now()) {
  const before = journal.events.length;
  journal.events = journal.events.filter((event) => new Date(event.expiresAt) > at);
  return before - journal.events.length;
}

export function journalSummary(journal) {
  return {
    events: journal.events.length,
    byOutcome: journal.events.reduce((acc, event) => {
      acc[event.outcome || 'unknown'] = (acc[event.outcome || 'unknown'] || 0) + 1;
      return acc;
    }, {}),
    retentionDays: journal.retentionDays,
    storesRawIp: false,
    storesRawEmail: false
  };
}
