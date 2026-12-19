import { readFileSync } from 'node:fs';
import { reviewContribution } from '../src/index.js';
import { ouvreEtFusionne } from '../src/workflow.js';
import { jetonPour } from '../src/githubapp.js';
import { genereCase, genereFragment } from '../src/generateur.js';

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

// Nom de fichier lisible : minuscules, accents retirés, tirets.
function slugifie(texte) {
  return String(texte || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
}

// Le premier fichier déclaré fait foi quand le projet n'a pas fixé de chemin.
function fileNameFrom(contribution) {
  const premier = Array.isArray(contribution?.files) ? contribution.files[0] : null;
  return premier && premier.path ? premier.path : null;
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

  let contribution = demande.contribution;
  let cellule = null;

  // Voie libre : le contributeur décrit ce qu'il veut. Le site hôte peut fournir un contexte
  // (coordonnées, nom, description, image, chemin de destination) ; TRUE ne l'invente pas.
  // Mode fragment : la contribution est du HTML + CSS libres. Activé quand la politique
  // du projet accepte ces langages (archipel-css) ou quand le client le demande.
  const modeFragment = demande.mode === 'fragment'
    || String(demande.policy || '').includes('css')
    || String(contribution?.policy || '').includes('css');

  if (!contribution && demande.intention && modeFragment) {
    const contexte = demande.context && typeof demande.context === 'object' ? demande.context : {};
    // Nom de fichier : le projet peut l'imposer (contexte.base), sinon on le tire du nom de
    // la contribution avec un suffixe court — sans ça, deux contributions sans contexte
    // tombaient sur le même fichier et la seconde était refusée (« existe déjà »).
    const baseImpose = typeof contexte.base === 'string' && /^[\w./-]+$/.test(contexte.base) && !/\.\./.test(contexte.base);
    const base = baseImpose ? contexte.base : null;

    // ÉTAPE 1 — audit du prompt seul, avant d'écrire quoi que ce soit. Le texte de
    // l'utilisateur est modéré avec sa clé ; un drapeau rouge arrête tout ici.
    try {
      // Le prompt seul : un fichier « texte » d'une ligne sert de porteur à la modération.
      // (Sans fichier, la voie est dite « review » faute de matière à revoir et le verdict
      //  sort « no-review » : le prompt serait refusé pour une raison technique.)
      const textePrompt = JSON.stringify({ intention: String(demande.intention).slice(0, 600) });
      const politique = chargePolitique(demande.policy || 'example');
      const auditPrompt = await reviewContribution(
        {
          operation: 'add',
          author: 'contributeur-web',
          manifest: {
            permissions: ['draw'],
            files: ['prompt.json'],
            texts: [textePrompt],
            intent: String(demande.intention).slice(0, 600),
          },
          files: [{ path: 'prompt.json', content: textePrompt }],
        },
        { policy: politique, openRouterKey: cle },
      );
      if (auditPrompt.decision !== 'approved') {
        return send(res, 200, {
          step: 'prompt-audit',
          decision: auditPrompt.decision,
          lane: auditPrompt.lane,
          cost: auditPrompt.cost,
          blockers: auditPrompt.blockers,
          message: 'Le prompt a été refusé à l’audit : rien n’a été écrit, rien n’a été créé.',
        });
      }
    } catch (error) {
      return send(res, 400, { error: 'prompt-audit-failed', message: error.message, failClosed: true });
    }

    let fragment;
    try {
      fragment = await genereFragment({ intention: demande.intention, cle, contexte });
    } catch (error) {
      return send(res, 422, {
        error: 'generation-failed',
        message: `Impossible de construire la contribution : ${error.message}`,
      });
    }
    const suffixe = Math.random().toString(16).slice(2, 6);
    const baseFinale = base || `contributions/${slugifie(fragment.name) || 'contribution'}-${suffixe}`;
    const meta = {
      name: fragment.name,
      createdAt: new Date().toISOString(),
      ...(contexte.cell ? { cell: contexte.cell } : {}),
      scope: contexte.scope === 'world' ? 'world' : 'cell',
      author: 'contributeur-web',
      note: String(demande.intention).slice(0, 240),
    };
    const fichiers = [
      { path: `${baseFinale}.html`, content: `${fragment.html}\n` },
      { path: `${baseFinale}.css`, content: `/* ${fragment.name} */\n${fragment.css}\n` },
      { path: `${baseFinale}.json`, content: `${JSON.stringify(meta, null, 2)}\n` },
    ];
    contribution = {
      operation: 'add',
      author: 'contributeur-web',
      cell: contexte.cell || { x: 0, y: 0 },
      files: fichiers,
      manifest: {
        adds: fragment.name,
        permissions: ['draw'],
        files: fichiers.map((f) => f.path),
        texts: [fragment.name, meta.note],
        model: 'deepseek/deepseek-v4.1-flash-1214',
        intention: String(demande.intention).slice(0, 240),
      },
    };
    demande.__chemin = fichiers[0].path;
  }

  if (!contribution && demande.intention) {
    const contexte = demande.context && typeof demande.context === 'object' ? demande.context : {};
    let destination = null;
    if (typeof contexte.path === 'string') {
      const cell = contexte.cell || {};
      const substitue = contexte.path
        .replace(/\{x\}/g, String(Number.isInteger(cell.x) ? cell.x : ''))
        .replace(/\{y\}/g, String(Number.isInteger(cell.y) ? cell.y : ''));
      if (/\.\./.test(substitue) || !/^[\w./{},-]+\.json$/.test(substitue) || substitue.length > 120) {
        return send(res, 400, { error: 'invalid-path', message: 'Chemin de destination invalide (attendu : *.json, sans ..).' });
      }
      destination = substitue;
    }
    try {
      cellule = await genereCase({ intention: demande.intention, cle, contexte });
    } catch (error) {
      return send(res, 422, {
        error: 'generation-failed',
        message: `Impossible de construire la contribution : ${error.message}`,
        note: 'Reformulez votre intention, ou fournissez directement le JSON de la contribution.',
      });
    }
    if (!destination) {
      const cell = contexte.cell || {};
      destination = Number.isInteger(cell.x) && Number.isInteger(cell.y)
        ? `contributions/${cell.x},${cell.y}.json`
        : `contributions/${Date.now().toString(36)}.json`;
    }
    const fichier = {
      ...(contexte.cell ? { cell: contexte.cell } : {}),
      type: cellule.type,
      variant: cellule.variant,
      details: cellule.details || [],
      note: cellule.note,
      interactions: cellule.interactions,
      author: 'contributeur-web',
      context: contexte,
      manifest: {
        adds: cellule.note ? cellule.note.slice(0, 120) : `une contribution ${cellule.type}`,
        permissions: ['draw'],
        files: [destination],
        texts: [cellule.note, ...cellule.interactions.filter((i) => i.text).map((i) => i.text)],
        model: 'deepseek/deepseek-v4.1-flash-1214',
        intention: String(demande.intention).slice(0, 240),
      },
    };
    contribution = {
      ...fichier,
      files: [{ path: destination, content: JSON.stringify(fichier, null, 2) }],
    };
    demande.__chemin = destination;
  }

  if (!contribution || !contribution.cell) {
    return send(res, 400, {
      error: 'contribution-manquante',
      message: 'Envoyez soit une intention libre (intention + cell), soit une contribution '
        + 'structurée (cell, type, variant, note, interactions, manifest) avec ses fichiers.',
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
      chemin: demande.__chemin || fileNameFrom(contribution),
      fusionAuto: (process.env.TRUE_AUTO_MERGE || 'oui') !== 'non',
    });

    return send(res, 200, {
      decision: verdict.decision,
      lane: verdict.lane,
      cost: verdict.cost,
      pullRequest: resultat.pullRequest,
      fichier: resultat.fichier,
      cellule,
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