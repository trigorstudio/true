export function initialReputation(id = 'anonymous') {
  return {
    id,
    score: 0,
    accepted: 0,
    rejected: 0,
    malicious: 0,
    malusMultiplier: 1,
    tier: 'new'
  };
}

export function tierFor(score) {
  if (score >= 20) return 'trusted';
  if (score >= 5) return 'regular';
  if (score < 0) return 'restricted';
  return 'new';
}

export function applyOutcome(reputation, outcome) {
  const next = { ...initialReputation(reputation.id), ...reputation };
  if (outcome === 'accepted') {
    next.accepted += 1;
    next.score += 1;
    next.malusMultiplier = Math.max(1, next.malusMultiplier * 0.9);
  } else if (outcome === 'rejected') {
    next.rejected += 1;
    next.score -= 1;
    next.malusMultiplier = Math.min(4, next.malusMultiplier * 1.15);
  } else if (outcome === 'malicious') {
    next.malicious += 1;
    next.score -= 5;
    next.malusMultiplier = Math.min(8, next.malusMultiplier * 2);
  }
  next.malusMultiplier = Number(next.malusMultiplier.toFixed(2));
  next.tier = tierFor(next.score);
  return next;
}

export function reviewPrice(baseUnits, reputation) {
  return Math.ceil(baseUnits * (reputation?.malusMultiplier || 1));
}
