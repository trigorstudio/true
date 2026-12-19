import { readFileSync } from 'node:fs';
import { reviewContribution } from '../src/index.js';
import { ouvreEtFusionne } from '../src/workflow.js';
import { jetonPour } from '../src/githubapp.js';

function readBody(req) {
  if (req.body) return Promise.resolve(typeof req.body === 'string' ? JSON.parse(req.body) : req.body);
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (chunk) => {
      data += chunk;
      if (data.length > 100000) reject(new Error('Requête trop grande'));
    });
    req.on('end', () => {
      try { resolve(data ? JSON.parse(data) : {}); } catch (error) { reject(error); }
    });
    req.on('error', reject);
  });
}

function send(res, status, value) {
  if (typeof res.status === 'function') return res.status(status).json(value);
  res.writeHead(status, { 'content-type': 'application/json' });
  return res.end(JSON.stringify(value));
}

function chargePolitique(nom = 'example') {
  if (!/^[a-z0-9-]+$/i.test(nom)) throw new Error('Politique inconnue');
  return JSON.parse(readFileSync(new URL(`../policies/${nom}.json`, import.meta.url), 'utf8'));
}

export default async function handler(req, res) {
  res.setHeader('access-control-allow-origin', '*');
  res.setHeader('access-control-allow-headers', 'content-type,x-openrouter-key');
  res.setHeader('access-control-allow-methods', 'POST,OPTIONS');
  if (req.method === 'OPTIONS') {
    res.writeHead ? res.writeHead(204) : res.status(204);
    return res.end();
  }
  if (req.method !== 'POST') return send(res, 405, { error: 'Method not allowed' });

  let demande;
  try {
    demande = await readBody(req);
  } catch (error) {
    return send(res, 400, { error: 'corps-invalide', message: error.message });
  }

  const cle = req.headers['x-openrouter-key'] || demande.openRouterKey;
  if (!cle) return send(res, 401, { error: 'missing-openrouter-key', message: 'Clé OpenRouter du contributeur manquante.' });
  if (!/^[\w.-]+\/[\w.-]+$/.test(demande.repo || '')) {
    return send(res, 400, { error: 'invalid-repo', message: 'Repo cible invalide.' });
  }

  // Voie d'écriture : GitHub App installable si configurée, sinon jeton fixe restreint.
  let authentification;
  try {
    authentification = await jetonPour(demande.repo);
  } catch (error) {
    return send(res, 502, {
      error: 'github-app-failed',
      message: `L’app GitHub n’a pas pu fournir de jeton : ${error.message}`,
      verifier: ['installation de l’app sur ce dépôt', 'TRUE_GITHUB_APP_ID', 'TRUE_GITHUB_APP_PRIVATE_KEY'],
    });
  }
  const jeton = authentification.jeton;
  if (!jeton) {
    return send(res, 501, {
      error: 'github-token-missing',
      message: 'Aucune voie d’écriture GitHub n’est configurée : TRUE ne peut donc pas créer '
        + 'la branche ni la pull request.',
      requis: {
        recommande: {
          variables: ['TRUE_GITHUB_APP_ID', 'TRUE_GITHUB_APP_PRIVATE_KEY'],
          quoi: 'GitHub App installée sur le dépôt cible (app.yml) : jetons d’installation d’une heure, aucun secret longue durée',
        },
        repli: {
          variable: 'TRUE_GITHUB_WORK_TOKEN',
          portee: 'jeton à privilèges limités, restreint au seul dépôt cible',
          droits: ['contents: write', 'pull_requests: write'],
        },
        ou: 'Vercel → projet true → Settings → Environment Variables → Production',
      },
    });
  }

  const contribution = demande.contribution;
  if (!contribution || !contribution.cell) {
    return send(res, 400, {
      error: 'contribution-manquante',
      message: 'Envoyez une contribution structurée (cell, type, variant, note, interactions, manifest). '
        + 'La génération du JSON depuis un prompt libre n’est pas encore branchée côté serveur.',
      format: 'contributions/<x>,<y>.json — voir true.md du projet cible',
    });
  }

  try {
    const politique = chargePolitique(demande.policy || contribution.policy || 'example');
    const verdict = await reviewContribution(contribution, { policy: politique, openRouterKey: cle });

    if (verdict.decision !== 'approved') {
      return send(res, 200, {
        decision: verdict.decision,
        lane: verdict.lane,
        cost: verdict.cost,
        blockers: verdict.blockers,
        issues: verdict.issues,
        reviews: (verdict.reviews || []).map((r) => ({ kind: r.kind, decision: r.decision, reason: (r.reason || '').slice(0, 300) })),
        errors: verdict.errors,
        message: 'Contribution refusée par TRUE : rien n’a été écrit sur GitHub.',
      });
    }

    const resultat = await ouvreEtFusionne({
      repo: demande.repo,
      contribution,
      verdict,
      token: jeton,
      fusionAuto: (process.env.TRUE_AUTO_MERGE || 'oui') !== 'non',
    });

    return send(res, 200, {
      decision: verdict.decision,
      lane: verdict.lane,
      cost: verdict.cost,
      pullRequest: resultat.pullRequest,
      fichier: resultat.fichier,
      fusionnee: resultat.fusionnee,
      motif: resultat.motif,
      authentification: authentification.voie,
      message: resultat.fusionnee
        ? 'Contribution vérifiée par TRUE : pull request créée puis fusionnée.'
        : 'Contribution vérifiée : pull request créée, en attente de relecture humaine.',
    });
  } catch (error) {
    return send(res, 400, {
      error: 'work-failed',
      message: error.message,
      decision: 'rejected',
      failClosed: true,
    });
  }
}