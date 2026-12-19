function capabilityForbidden(policy, capability) {
  return policy.greenLane?.forbiddenCapabilities?.includes(capability);
}

export function evaluateGreenLane(contribution, analyses, policy) {
  const lane = policy.greenLane || {};
  const reasons = [];
  const files = analyses.length;
  const totalLines = analyses.reduce((sum, file) => sum + file.lines, 0);
  const totalTextBytes = analyses.reduce((sum, file) => sum + file.textBytes, 0);

  if (contribution.operation && contribution.operation !== 'add') {
    reasons.push({ code: 'not-additive', message: 'Seuls les ajouts sont admis en voie verte' });
  }
  if (!files) reasons.push({ code: 'no-files', message: 'Aucun fichier à vérifier' });
  if (files > (lane.maxFiles ?? Infinity)) reasons.push({ code: 'too-many-files', message: 'Trop de fichiers pour la voie verte' });
  if (totalLines > (lane.maxTotalLines ?? Infinity)) reasons.push({ code: 'too-many-lines', message: 'Contribution trop longue pour la voie verte' });
  if (totalTextBytes > (lane.maxTextBytes ?? Infinity)) reasons.push({ code: 'too-much-text', message: 'Trop de texte à modérer pour la voie verte' });

  const permissions = contribution.manifest?.permissions || contribution.permissions || [];
  const allowed = new Set(lane.allowedPermissions || []);
  for (const permission of permissions) {
    if (!allowed.has(permission)) reasons.push({ code: 'permission-not-allowed', permission, message: `Permission non admise en voie verte: ${permission}` });
  }

  for (const file of analyses) {
    if (!lane.languages?.includes(file.language)) {
      reasons.push({ code: 'language-not-covered', path: file.path, language: file.language, message: `Langage hors analyse automatique: ${file.language}` });
    }
    if (file.lines > (lane.maxFileLines ?? Infinity)) {
      reasons.push({ code: 'file-too-long', path: file.path, message: `Fichier trop long: ${file.path}` });
    }
    for (const capability of file.capabilities) {
      if (capabilityForbidden(policy, capability)) {
        reasons.push({ code: 'forbidden-capability', path: file.path, capability, message: `Capacité interdite en voie verte: ${capability}` });
      }
    }
    for (const issue of file.issues) {
      if (issue.severity === 'high') {
        reasons.push({ code: issue.code, path: file.path, message: issue.message });
      }
    }
  }

  return {
    lane: reasons.length ? 'review' : 'green',
    reasons,
    stats: { files, totalLines, totalTextBytes }
  };
}

export function escalationCost(baseCost, reputation = {}, policy = {}) {
  const multiplier = reputation.malusMultiplier || 1;
  const malice = policy.escalation?.maliciousCostMultiplier || 2;
  return {
    units: Math.ceil(baseCost * multiplier),
    multiplier,
    maliciousUnits: Math.ceil(baseCost * multiplier * malice),
    maliciousMultiplier: multiplier * malice
  };
}
