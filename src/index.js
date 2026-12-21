import { analyzeContribution } from './static.js';
import { evaluateGreenLane, escalationCost } from './road.js';
import { OpenRouterReviewer, chooseReviewer } from './openrouter.js';
import { initialReputation } from './reputation.js';
import { instructionsDirectives, parseDirectives } from './directives.js';

function normalizeDecision(value) {
  if (value === 'approve' || value === 'approved') return 'approved';
  if (value === 'reject' || value === 'rejected') return 'rejected';
  return 'doubt';
}

function isMaliciousReview(review) {
  const text = `${(review.risks || []).join(' ')} ${review.reason || ''}`.toLowerCase();
  return /malicious|malveill|attack|attaque|exfiltrat|backdoor|injection/.test(text);
}

export function chunksForReview(analyses) {
  return analyses.map((file) => ({
    path: file.path,
    language: file.language,
    structure: file.structure,
    texts: file.texts,
    capabilities: file.capabilities,
    deterministicIssues: file.issues
  }));
}

export async function reviewContribution(contribution, options = {}) {
  const policy = options.policy || {};
  const directivesBrutes = options.directives || null;
  const directives = typeof directivesBrutes === 'string' ? parseDirectives(directivesBrutes) : directivesBrutes;
  const analyses = analyzeContribution(contribution);
  const road = evaluateGreenLane(contribution, analyses, policy);
  const reputation = { ...initialReputation(contribution.author?.id), ...(contribution.reputation || options.reputation || {}) };
  const witnessToken = policy.escalation?.witnessToken || 'TRUE-WITNESS-OK';
  const verificationModels = policy.escalation?.verificationModels;
  const fallbackModel = chooseReviewer(policy.escalation?.reviewerModels || [], options.random) || 'deepseek/deepseek-v4.1-flash-1214';
  const model = verificationModels ? `${verificationModels.decision} + ${verificationModels.critic}` : fallbackModel;
  const reviewer = options.reviewer || new OpenRouterReviewer({
    key: options.openRouterKey,
    model: fallbackModel,
    criticModel: verificationModels?.critic,
    decisionModel: verificationModels?.decision,
    permissivite: directives?.permissivite,
    approveThreshold: policy.escalation?.approveThreshold,
    fetcher: options.fetcher,
    onCall: options.onCall
  });

  const texts = analyses.flatMap((file) => file.texts.map((text) => ({ ...text, path: file.path })));
  const auditMode = options.auditMode || 'contribution';
  const moderationInstructions = instructionsDirectives(
    policy.escalation?.moderationInstructions,
    directives,
    { mode: auditMode }
  );
  const chunkInstructions = instructionsDirectives(null, directives, { mode: 'chunk' });
  const reviews = [];
  const errors = [];
  let textVerdict = null;
  let baseCost = road.lane === 'green' ? 1 : 4 + analyses.length;

  if (texts.length) {
    try {
      textVerdict = await reviewer.moderateTexts(texts, witnessToken, moderationInstructions);
      reviews.push({ kind: 'text-moderation', model, ...textVerdict, decision: normalizeDecision(textVerdict.decision) });
    } catch (error) {
      errors.push({ kind: 'text-moderation', message: error.message });
    }
  }

  if (road.lane !== 'green') {
    const chunks = chunksForReview(analyses);
    for (const chunk of chunks) {
      try {
        const verdict = await reviewer.reviewChunk(chunk, witnessToken, chunkInstructions);
        reviews.push({ kind: 'chunk-review', path: chunk.path, model, ...verdict, decision: normalizeDecision(verdict.decision) });
      } catch (error) {
        errors.push({ kind: 'chunk-review', path: chunk.path, message: error.message });
      }
    }
  }

  const requiredCount = (texts.length ? 1 : 0) + (road.lane === 'green' ? 0 : analyses.length);
  let decision = 'approved';
  const blockers = [];

  if (reviews.length < requiredCount || errors.length) {
    decision = 'rejected';
    blockers.push('review-unavailable');
  }
  for (const review of reviews) {
    const witnessOk = review.witnessOk ?? String(review.reason || '').includes(witnessToken);
    if (!witnessOk) {
      decision = 'rejected';
      blockers.push('witness-failed');
    }
    if (review.decision !== 'approved') {
      decision = 'rejected';
      blockers.push(`${review.kind}:${review.decision}`);
    }
  }
  if (!reviews.length && (requiredCount || road.lane !== 'green')) {
    decision = 'rejected';
    blockers.push('no-review');
  }
  if (!texts.length && road.lane === 'green' && !reviews.length) {
    decision = 'approved';
  }

  const malicious = reviews.some(isMaliciousReview);
  const pricing = escalationCost(baseCost, reputation, policy);
  const cost = {
    ...pricing,
    chargedUnits: malicious ? pricing.maliciousUnits : pricing.units,
    payer: 'contributor',
    currency: 'review-units'
  };

  return {
    decision,
    lane: road.lane,
    escalated: road.lane !== 'green',
    failClosed: true,
    doubtPolicy: policy.escalation?.doubt || 'reject',
    malicious,
    outcomeHint: decision === 'approved' ? 'accepted' : malicious ? 'malicious' : 'rejected',
    cost,
    model,
    stats: road.stats,
    issues: [
      ...road.reasons,
      ...analyses.flatMap((file) => file.issues)
    ],
    reviews,
    errors,
    blockers,
    analyses: analyses.map(({ structure, ...file }) => ({ ...file, structureBytes: Buffer.byteLength(structure) }))
  };
}
