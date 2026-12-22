import { createHmac, timingSafeEqual } from 'node:crypto';

export function verifyGitHubSignature(payload, signature, secret) {
  if (!signature || !secret) return false;
  const expected = `sha256=${createHmac('sha256', secret).update(payload).digest('hex')}`;
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function installationRepositories(event) {
  return (event.repositories || event.repositories_added || []).map((repo) => repo.full_name).filter(Boolean);
}

export function pullRequestContribution(event) {
  const pr = event.pull_request;
  if (!pr) return null;
  return {
    id: `pr-${pr.number}`,
    repository: event.repository?.full_name,
    author: { id: pr.user?.login || 'unknown' },
    operation: pr.merged ? 'merge' : 'add',
    title: pr.title,
    manifest: {
      permissions: [],
      source: 'github-pull-request',
      transparent: true
    },
    files: []
  };
}

export function checkRunSummary(verdict) {
  const conclusion = verdict.decision === 'approved' ? 'success' : 'failure';
  return {
    name: 'TRUE review',
    conclusion,
    output: {
      title: `TRUE: ${verdict.decision}`,
      summary: `Lane: ${verdict.lane}\nCost: ${verdict.cost.chargedUnits} review units paid by contributor\nBlockers: ${verdict.blockers.join(', ') || 'none'}`
    }
  };
}
