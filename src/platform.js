import { initialReputation, applyOutcome, reviewPrice } from './reputation.js';

export function createPlatformState() {
  return {
    projects: {},
    accounts: {},
    contributions: {},
    audits: []
  };
}

export function registerProject(state, project) {
  if (!project?.id) throw new Error('Project id manquant');
  state.projects[project.id] = {
    id: project.id,
    name: project.name || project.id,
    repository: project.repository,
    policy: project.policy || 'policies/example.json',
    values: project.values || [],
    open: project.open !== false,
    createdAt: project.createdAt || new Date().toISOString()
  };
  return state.projects[project.id];
}

export function accountFor(state, id) {
  if (!state.accounts[id]) {
    state.accounts[id] = {
      id,
      reputation: initialReputation(id),
      monthlyBudgetUnits: 0,
      spentUnits: 0,
      signals: []
    };
  }
  return state.accounts[id];
}

export function allocateBudget(state, accountId, units) {
  const account = accountFor(state, accountId);
  account.monthlyBudgetUnits = Math.max(0, units);
  return account;
}

export function canAffordReview(account, baseUnits) {
  const price = reviewPrice(baseUnits, account.reputation);
  return account.spentUnits + price <= account.monthlyBudgetUnits;
}

export function chargeReview(state, accountId, baseUnits) {
  const account = accountFor(state, accountId);
  const price = reviewPrice(baseUnits, account.reputation);
  if (!canAffordReview(account, baseUnits)) {
    return { account, charged: 0, insufficient: true, price };
  }
  account.spentUnits += price;
  return { account, charged: price, insufficient: false, price };
}

export function recordVerdict(state, accountId, contributionId, verdict) {
  const account = accountFor(state, accountId);
  account.reputation = applyOutcome(account.reputation, verdict.outcomeHint);
  state.contributions[contributionId] = {
    id: contributionId,
    accountId,
    decision: verdict.decision,
    lane: verdict.lane,
    cost: verdict.cost,
    at: new Date().toISOString()
  };
  state.audits.push({
    type: 'verdict',
    accountId,
    contributionId,
    decision: verdict.decision,
    lane: verdict.lane,
    at: state.contributions[contributionId].at
  });
  return account;
}

export function projectDirectory(state, filter = {}) {
  return Object.values(state.projects)
    .filter((project) => project.open)
    .filter((project) => !filter.value || project.values.includes(filter.value))
    .sort((a, b) => a.name.localeCompare(b.name));
}
