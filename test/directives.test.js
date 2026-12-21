import test from 'node:test';
import assert from 'node:assert/strict';
import {
  chargeDirectives,
  formateDirectives,
  instructionsDirectives,
  parseDirectives,
} from '../src/directives.js';
import { reviewContribution } from '../src/index.js';
import { consigneFragment, genereFragment } from '../src/generateur.js';

const EXEMPLE_ASSET_BOOK = `# The Asset Book

Ressources gratuites pour créateurs de jeux vidéo et leurs agents IA.

## Nature du projet

Un site gratuit offrant des ressources réutilisables pour créer des jeux vidéo, lisible par les humains et par les agents IA.

## Priorités primordiales

- Tout ce qui est ajouté doit rester compréhensible par les humains et récupérable en code par des agents IA.
- Aucun lien ni renvoi vers des ressources extérieures.
- Ne jamais changer la nature du projet (pas d'application de rencontre, pas de site vitrine hors-sujet).

## Priorités secondaires

- Prioriser les ajouts de type code aux ajouts de type graphique.
- Tolérer quelques petits éléments graphiques (créatures 2D, 3D low poly) sans surcharger le site ni le dépôt GitHub.

## Ce qui fait refuser une contribution

- Tout lien vers une ressource extérieure.
- Tout changement de nature du projet ou ajout hors-sujet.
`;

test('parseDirectives extrait nature, priorités primordiales, secondaires et refus', () => {
  const parsed = parseDirectives(EXEMPLE_ASSET_BOOK);
  assert.equal(parsed.titre, 'The Asset Book');
  assert.equal(parsed.hasPriorities, true);
  assert.match(parsed.nature, /ressources réutilisables/);
  assert.match(parsed.primordiales, /compréhensible par les humains/);
  assert.match(parsed.primordiales, /ressources extérieures/);
  assert.match(parsed.secondaires, /Prioriser les ajouts de type code/);
  assert.match(parsed.secondaires, /low poly/);
  assert.match(parsed.refus, /changement de nature/);
});

test('parseDirectives gère un true.md sans sections de priorités en conservant le texte brut', () => {
  const parsed = parseDirectives('# Mon Jeu\n\nUn jeu en monde ouvert médiéval.');
  assert.equal(parsed.titre, 'Mon Jeu');
  assert.equal(parsed.hasPriorities, false);
  const bloc = formateDirectives(parsed);
  assert.match(bloc, /source unique : fichier true\.md/);
  assert.match(bloc, /Un jeu en monde ouvert médiéval/);
});

test('parseDirectives refuse un fichier true.md vide (fail closed)', () => {
  assert.throws(() => parseDirectives('   \n  '), (erreur) => erreur.code === 'missing-true-md');
});

test('instructionsDirectives intègre les priorités primordiales et secondaires selon le mode', () => {
  const parsed = parseDirectives(EXEMPLE_ASSET_BOOK);
  const promptInstr = instructionsDirectives(null, parsed, { mode: 'prompt' });
  assert.match(promptInstr, /audites l’intention/);
  assert.match(promptInstr, /Priorités primordiales/);
  assert.match(promptInstr, /Priorités secondaires/);
  assert.match(promptInstr, /change ou détourne la nature du projet/);

  const contribInstr = instructionsDirectives('Base modération.', parsed, { mode: 'contribution' });
  assert.match(contribInstr, /Base modération\./);
  assert.match(contribInstr, /Priorités primordiales/);

  const chunkInstr = instructionsDirectives(null, parsed, { mode: 'chunk' });
  assert.match(chunkInstr, /morceau de contribution/);
  assert.match(chunkInstr, /Priorités primordiales/);
});

test('chargeDirectives lit uniquement true.md à la racine du dépôt GitHub cible', async () => {
  const urls = [];
  const contenuBase64 = Buffer.from(EXEMPLE_ASSET_BOOK, 'utf8').toString('base64');
  const fetchImpl = async (url) => {
    urls.push(url);
    return {
      ok: true,
      status: 200,
      text: async () => JSON.stringify({ type: 'file', sha: 'abc123', content: contenuBase64 }),
    };
  };

  const directives = await chargeDirectives({ repo: 'trigorstudio/asset-book', token: 'tok', fetchImpl });
  assert.deepEqual(urls, ['https://api.github.com/repos/trigorstudio/asset-book/contents/true.md']);
  assert.equal(directives.source, 'true.md');
  assert.equal(directives.sha, 'abc123');
  assert.equal(directives.titre, 'The Asset Book');
  assert.equal(directives.hasPriorities, true);
});

test('chargeDirectives échoue fermé (missing-true-md) si true.md est absent du dépôt', async () => {
  const fetchImpl = async () => ({
    ok: false,
    status: 404,
    text: async () => JSON.stringify({ message: 'Not Found' }),
  });

  await assert.rejects(
    () => chargeDirectives({ repo: 'trigorstudio/sans-true-md', token: 'tok', fetchImpl }),
    (erreur) => erreur.code === 'missing-true-md',
  );
});

test('chargeDirectives échoue fermé (directives-unavailable) si GitHub renvoie une erreur serveur', async () => {
  const fetchImpl = async () => ({
    ok: false,
    status: 503,
    text: async () => JSON.stringify({ message: 'Service Unavailable' }),
  });

  await assert.rejects(
    () => chargeDirectives({ repo: 'trigorstudio/asset-book', token: 'tok', fetchImpl }),
    (erreur) => erreur.code === 'directives-unavailable',
  );
});

test('reviewContribution transmet les directives true.md au critique et au modèle de décision', async () => {
  const directives = parseDirectives(EXEMPLE_ASSET_BOOK);
  const appels = [];
  const fetcher = async (url, options) => {
    const body = JSON.parse(options.body);
    appels.push({ url, body });
    if (url.endsWith('/decisions')) {
      return { ok: true, json: async () => ({ answers: { approve: { type: 'noul', noul: 0.95 } } }) };
    }
    return {
      ok: true,
      json: async () => ({
        choices: [{ message: { content: JSON.stringify({ decision: 'approve', risks: [], reason: 'ok TRUE-WITNESS-OK' }) } }],
      }),
    };
  };

  const verdict = await reviewContribution(
    {
      operation: 'add',
      files: [{ path: 'prompt.json', content: JSON.stringify({ intention: 'Ajoute un script de pathfinding 2D' }) }],
    },
    {
      policy: {
        greenLane: { languages: ['json'], allowedPermissions: ['draw'] },
        escalation: {
          witnessToken: 'TRUE-WITNESS-OK',
          verificationModels: { decision: '~google/gemini-decision-latest', critic: 'deepseek/deepseek-v4.1-flash-1214' },
        },
      },
      openRouterKey: 'sk-or-test',
      fetcher,
      directives,
      auditMode: 'prompt',
    },
  );

  assert.equal(verdict.decision, 'approved');
  const appelCritique = appels.find((a) => a.url.endsWith('/chat/completions'));
  const appelDecision = appels.find((a) => a.url.endsWith('/decisions'));
  assert.match(appelCritique.body.messages[0].content, /The Asset Book/);
  assert.match(appelCritique.body.messages[0].content, /Priorités primordiales/);
  assert.match(appelDecision.body.questions.approve.instructions, /The Asset Book/);
  assert.match(appelDecision.body.questions.approve.instructions, /Priorités secondaires/);
});

test('consigneFragment et genereFragment incluent les directives true.md dans la consigne système', async () => {
  const directives = parseDirectives(EXEMPLE_ASSET_BOOK);
  assert.match(consigneFragment(directives), /The Asset Book/);
  assert.match(consigneFragment(directives), /Priorités primordiales/);

  let systemeEnvoye = '';
  const fetchImpl = async (url, options) => {
    const body = JSON.parse(options.body);
    systemeEnvoye = body.messages[0].content;
    return {
      ok: true,
      json: async () => ({
        choices: [{ message: { content: JSON.stringify({ name: 'Sprite', html: '<div class="s"></div>', css: '.s{color:red}' }) } }],
      }),
    };
  };

  await genereFragment({ intention: 'Une créature 2D simple', cle: 'sk-or-test', directives, fetchImpl });
  assert.match(systemeEnvoye, /The Asset Book/);
  assert.match(systemeEnvoye, /Priorités secondaires/);
});
