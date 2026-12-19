import test from 'node:test';
import assert from 'node:assert/strict';
import { ouvreEtFusionne, cheminContribution } from '../src/workflow.js';

const verdictVert = {
  decision: 'approved',
  lane: 'green',
  cost: { chargedUnits: 1 },
  blockers: [],
  issues: [],
};

const verdictEscalade = {
  decision: 'approved',
  lane: 'review',
  cost: { chargedUnits: 9 },
  blockers: ['texte ambigu'],
  issues: [],
};

function fauxGitHub({ caseOccupee = false } = {}) {
  const journal = [];
  const fetchImpl = async (url, options = {}) => {
    const chemin = url.replace('https://api.github.com', '');
    journal.push(`${options.method || 'GET'} ${chemin}`);
    const repond = (corps, status = 200) => ({
      ok: status < 400,
      status,
      text: async () => JSON.stringify(corps),
    });

    if (chemin === '/repos/trigorstudio/publictest_true') return repond({ default_branch: 'main' });
    if (chemin === '/repos/trigorstudio/publictest_true/git/ref/heads/main') {
      return repond({ object: { sha: 'sha-base' } });
    }
    if (chemin.endsWith('/git/refs') && options.method === 'POST') return repond({ ref: 'refs/heads/x' }, 201);
    if (chemin.includes('/contents/') && !options.method) {
      if (caseOccupee) return repond({ sha: 'sha-deja-la' });
      return repond({ message: 'Not Found' }, 404);
    }
    if (chemin.includes('/contents/') && options.method === 'PUT') return repond({ commit: { sha: 'sha-commit' } }, 201);
    if (chemin.endsWith('/pulls') && options.method === 'POST') {
      return repond({ number: 42, html_url: 'https://github.com/trigorstudio/publictest_true/pull/42' }, 201);
    }
    if (chemin.endsWith('/merge') && options.method === 'PUT') return repond({ merged: true });
    return repond({ message: `route inattendue ${chemin}` }, 500);
  };
  return { fetchImpl, journal };
}

const contribution = {
  cell: { x: 12, y: 7 },
  type: 'ile',
  variant: 'palmier',
  note: 'Un mot sur l’intention.',
  author: 'testeur',
};

test('le chemin de contribution suit contributions/<x>,<y>.json', () => {
  assert.equal(cheminContribution({ x: 3, y: 4 }), 'contributions/3,4.json');
  assert.throws(() => cheminContribution({ x: 'a', y: 4 }));
});

test('une contribution approuvée en voie verte passe par une PR puis est fusionnée', async () => {
  const { fetchImpl, journal } = fauxGitHub();
  const resultat = await ouvreEtFusionne({
    repo: 'trigorstudio/publictest_true', contribution, verdict: verdictVert,
    token: 'jeton-de-test', fetchImpl,
  });
  assert.equal(resultat.fusionnee, true);
  assert.equal(resultat.fichier, 'contributions/12,7.json');
  assert.equal(resultat.pullRequest.numero, 42);
  // la PR est créée avant la fusion, et la branche de base n'est jamais écrite directement
  const etapes = journal.filter((l) => l.includes('/pulls') || l.includes('/merge'));
  assert.match(etapes[0], /POST .*\/pulls$/);
  assert.match(etapes[1], /PUT .*\/pulls\/42\/merge$/);
  assert.equal(journal.some((l) => /PUT .*git\/refs\/heads\/main/.test(l)), false, 'jamais de commit direct sur main');
});

test('une contribution en escalade ouvre la PR sans la fusionner', async () => {
  const { fetchImpl, journal } = fauxGitHub();
  const resultat = await ouvreEtFusionne({
    repo: 'trigorstudio/publictest_true', contribution, verdict: verdictEscalade,
    token: 'jeton-de-test', fetchImpl,
  });
  assert.equal(resultat.fusionnee, false);
  assert.match(resultat.motif, /relecture humaine/);
  assert.equal(journal.some((l) => l.includes('/merge')), false);
});

test('une case déjà occupée est refusée : on ajoute, on ne supprime pas', async () => {
  const { fetchImpl } = fauxGitHub({ caseOccupee: true });
  await assert.rejects(
    () => ouvreEtFusionne({
      repo: 'trigorstudio/publictest_true', contribution, verdict: verdictVert,
      token: 'jeton-de-test', fetchImpl,
    }),
    /déjà occupée/,
  );
});

test('sans jeton, on refuse de tenter quoi que ce soit', async () => {
  await assert.rejects(
    () => ouvreEtFusionne({ repo: 'a/b', contribution, verdict: verdictVert, token: '' }),
    /Jeton GitHub absent/,
  );
});