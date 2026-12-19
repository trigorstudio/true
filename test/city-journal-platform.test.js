import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { createCity, addDistrict, registerRoleVersion, activateRoleVersion, testAndActivateRole, impoundRole } from '../src/city.js';
import { createSecurityJournal, recordSecurityEvent, pruneJournal, journalSummary } from '../src/journal.js';
import { createPlatformState, registerProject, allocateBudget, chargeReview, recordVerdict, projectDirectory } from '../src/platform.js';
import { verifyGitHubSignature, checkRunSummary } from '../src/github.js';

test('la cité accepte un quartier sans modifier l’ancien objet', () => {
  const city = createCity();
  const next = addDistrict(city, 'nord', { label: 'Nord' });
  assert.equal(city.districts.nord, undefined);
  assert.equal(next.districts.nord.label, 'Nord');
  assert.throws(() => { next.districts.nord.label = 'changed'; });
});

test('un quartier existant ne peut pas être modifié', () => {
  const city = addDistrict(createCity(), 'nord');
  assert.throws(() => addDistrict(city, 'nord'), /existant/);
});

test('une nouvelle version de rôle ne remplace pas l’historique', () => {
  let city = createCity();
  city = registerRoleVersion(city, 'mover', { module: 'local-test' });
  city = registerRoleVersion(city, 'mover', { module: 'local-test' });
  assert.equal(city.roles.mover.versions.length, 2);
  assert.equal(city.roles.mover.versions[0].number, 1);
  assert.equal(city.roles.mover.versions[1].number, 2);
});

test('une version candidate qui plante ne remplace pas la version active', () => {
  let city = createCity();
  city = registerRoleVersion(city, 'mover', { module: 'local-test' });
  city = activateRoleVersion(city, 'mover', 1);
  city = registerRoleVersion(city, 'mover', { module: 'local-test' });
  const result = testAndActivateRole(city, 'mover', 2, {
    'mover@2': { run: () => { throw new Error('crash'); } }
  });
  assert.equal(result.activated, false);
  assert.equal(result.rolledBack, true);
  assert.equal(result.city.activeVersions.mover, 1);
});

test('la fourrière retire le rôle actif sans effacer l’historique', () => {
  let city = createCity();
  city = registerRoleVersion(city, 'mover', { module: 'local-test' });
  city = activateRoleVersion(city, 'mover', 1);
  const impounded = impoundRole(city, 'mover', 'incident');
  assert.equal(impounded.activeVersions.mover, undefined);
  assert.equal(impounded.roles.mover.versions.length, 1);
});

test('le journal ne conserve ni IP ni email en clair', () => {
  const journal = createSecurityJournal({ salt: 's', now: () => new Date('2026-01-01T00:00:00Z') });
  const entry = recordSecurityEvent(journal, { action: 'review', outcome: 'rejected', ip: '1.2.3.4', email: 'a@b.c' });
  assert.notEqual(entry.ipHash, '1.2.3.4');
  assert.notEqual(entry.actorHash, 'a@b.c');
  assert.equal(JSON.stringify(entry).includes('1.2.3.4'), false);
  assert.equal(JSON.stringify(entry).includes('a@b.c'), false);
});

test('le journal expire selon sa rétention', () => {
  const journal = createSecurityJournal({ salt: 's', retentionDays: 1, now: () => new Date('2026-01-01T00:00:00Z') });
  recordSecurityEvent(journal, { action: 'review', outcome: 'accepted' });
  assert.equal(pruneJournal(journal, new Date('2026-01-03T00:00:00Z')), 1);
  assert.equal(journal.events.length, 0);
});

test('le résumé du journal expose la minimisation RGPD', () => {
  const journal = createSecurityJournal({ salt: 's' });
  recordSecurityEvent(journal, { action: 'review', outcome: 'accepted' });
  const summary = journalSummary(journal);
  assert.equal(summary.storesRawIp, false);
  assert.equal(summary.storesRawEmail, false);
  assert.equal(summary.events, 1);
});

test('le site central enregistre et filtre les projets', () => {
  const state = createPlatformState();
  registerProject(state, { id: 'monde', name: 'Monde Commun', repository: 'https://github.com/trigorstudio/monde-commun', values: ['jeu'] });
  registerProject(state, { id: 'secu', name: 'Security Commons', values: ['cybersécurité'] });
  assert.equal(projectDirectory(state).length, 2);
  assert.equal(projectDirectory(state, { value: 'jeu' })[0].id, 'monde');
});

test('le budget du contributeur paie la review', () => {
  const state = createPlatformState();
  allocateBudget(state, 'alice', 10);
  const charge = chargeReview(state, 'alice', 4);
  assert.equal(charge.insufficient, false);
  assert.equal(charge.charged, 4);
  assert.equal(charge.account.spentUnits, 4);
});

test('un budget insuffisant bloque avant la review', () => {
  const state = createPlatformState();
  allocateBudget(state, 'alice', 2);
  const charge = chargeReview(state, 'alice', 4);
  assert.equal(charge.insufficient, true);
  assert.equal(charge.charged, 0);
});

test('une malveillance double le malus du compte', () => {
  const state = createPlatformState();
  allocateBudget(state, 'alice', 10);
  const account = recordVerdict(state, 'alice', 'c1', { decision: 'rejected', lane: 'review', outcomeHint: 'malicious', cost: {} });
  assert.equal(account.reputation.malusMultiplier, 2);
  assert.equal(account.reputation.tier, 'restricted');
});

test('la signature GitHub est vérifiée en HMAC', () => {
  const payload = '{"x":1}';
  const signature = `sha256=${createHmac('sha256', 'secret').update(payload).digest('hex')}`;
  assert.equal(verifyGitHubSignature(payload, signature, 'secret'), true);
  assert.equal(verifyGitHubSignature(payload, signature, 'wrong'), false);
});

test('le check run GitHub reflète le verdict TRUE', () => {
  const check = checkRunSummary({ decision: 'approved', lane: 'green', cost: { chargedUnits: 1 }, blockers: [] });
  assert.equal(check.conclusion, 'success');
  assert.match(check.output.summary, /green/);
});
