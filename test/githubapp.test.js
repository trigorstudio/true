import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { creeJwt, jetonInstallation, jetonPour, videCache, normaliseCle } from '../src/githubapp.js';

const { privateKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
  publicKeyEncoding: { type: 'spki', format: 'pem' },
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
});

function fauxGitHub({ installation = { id: 4242 }, expire = new Date(Date.now() + 3600_000).toISOString() } = {}) {
  const appels = [];
  const fetchImpl = async (url, options = {}) => {
    appels.push({ url, auth: options.headers?.authorization, methode: options.method || 'GET' });
    const repondre = (corps, status = 200) => ({ ok: status < 400, status, text: async () => JSON.stringify(corps) });
    if (url.endsWith('/installation')) return repondre(installation);
    if (url.includes('/access_tokens')) return repondre({ token: 'ghs_jeton_installation', expires_at: expire });
    return repondre({ message: 'route inattendue' }, 500);
  };
  return { fetchImpl, appels };
}

test('le JWT est signé en RS256 et porte l’identifiant de l’app', () => {
  const jwt = creeJwt({ appId: 123456, clePrivee: privateKey });
  const [entete, charge, signature] = jwt.split('.');
  assert.equal(signature.length > 100, true);
  const lisible = JSON.parse(Buffer.from(entete, 'base64url').toString());
  assert.equal(lisible.alg, 'RS256');
  const contenu = JSON.parse(Buffer.from(charge, 'base64url').toString());
  assert.equal(contenu.iss, '123456');
  assert.ok(contenu.exp - contenu.iat <= 700, 'le JWT reste court (max 10 min côté GitHub)');
});

test('une clé PEM échappée dans une variable d’environnement est reconnue', () => {
  const echappee = privateKey.replace(/\n/g, '\\n');
  assert.match(normaliseCle(echappee), /-----BEGIN PRIVATE KEY-----/);
  assert.ok(creeJwt({ appId: 1, clePrivee: echappee }).split('.').length === 3);
});

test('le jeton d’installation est demandé au bon endroit puis mis en cache', async () => {
  videCache();
  const { fetchImpl, appels } = fauxGitHub();
  const premier = await jetonInstallation({
    appId: 7, clePrivee: privateKey, repo: 'trigorstudio/publictest_true', fetchImpl,
  });
  assert.equal(premier, 'ghs_jeton_installation');
  assert.ok(appels[0].url.endsWith('/repos/trigorstudio/publictest_true/installation'));
  assert.ok(appels[1].url.endsWith('/app/installations/4242/access_tokens'));
  assert.equal(appels[1].methode, 'POST', 'GitHub exige POST pour créer un jeton d’installation');
  assert.match(appels[0].auth, /^Bearer ey/, 'le premier appel est authentifié par le JWT');

  const second = await jetonInstallation({
    appId: 7, clePrivee: privateKey, repo: 'trigorstudio/publictest_true', fetchImpl,
  });
  assert.equal(second, 'ghs_jeton_installation');
  assert.equal(appels.length, 2, 'le second appel est servi par le cache');
});

test('un jeton expirant dans moins de 5 minutes est renouvelé', async () => {
  videCache();
  const bientot = new Date(Date.now() + 60_000).toISOString();
  const { fetchImpl, appels } = fauxGitHub({ expire: bientot });
  await jetonInstallation({ appId: 7, clePrivee: privateKey, repo: 'a/b', fetchImpl });
  await jetonInstallation({ appId: 7, clePrivee: privateKey, repo: 'a/b', fetchImpl });
  assert.equal(appels.length, 4, 'deux allers-retours : le cache ne sert pas un jeton presque expiré');
});

test('sans installation sur le dépôt, l’erreur le dit', async () => {
  videCache();
  const { fetchImpl } = fauxGitHub({ installation: { message: 'Not Found' } });
  await assert.rejects(
    () => jetonInstallation({ appId: 7, clePrivee: privateKey, repo: 'a/b', fetchImpl }),
    /Aucune installation/,
  );
});

test('la voie d’authentification préfère l’app, puis le jeton fixe, sinon rien', async () => {
  videCache();
  const { fetchImpl } = fauxGitHub();
  const parApp = await jetonPour('a/b', {
    fetchImpl,
    env: { TRUE_GITHUB_APP_ID: '7', TRUE_GITHUB_APP_PRIVATE_KEY: privateKey, TRUE_GITHUB_WORK_TOKEN: 'gpH_secours' },
  });
  assert.equal(parApp.voie, 'app');
  assert.equal(parApp.jeton, 'ghs_jeton_installation');

  const parJeton = await jetonPour('a/b', { fetchImpl, env: { TRUE_GITHUB_WORK_TOKEN: 'gpH_secours' } });
  assert.equal(parJeton.voie, 'jeton-fixe');
  assert.equal(parJeton.jeton, 'gpH_secours');

  const rien = await jetonPour('a/b', { fetchImpl, env: {} });
  assert.equal(rien.voie, null);
  assert.equal(rien.jeton, '');
});