import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const connectEmbed = readFileSync(new URL('../public/connect.js', import.meta.url), 'utf8');
const connectPage = readFileSync(new URL('../public/connect.html', import.meta.url), 'utf8');
const connectPageScript = readFileSync(new URL('../public/connect-page.js', import.meta.url), 'utf8');
const home = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');

test('le snippet embarqué ouvre une fenêtre TRUE au lieu de saisir la clé sur le site hôte', () => {
  assert.match(connectEmbed, /window\.open/);
  assert.match(connectEmbed, /connect\.html\?\$\{params\}/);
  assert.match(connectEmbed, /getAttribute\('project'\)/);
  assert.equal(connectEmbed.includes('password'), false);
  assert.equal(connectEmbed.includes('x-openrouter-key'), false);
});

test('la fenêtre connect hébergée contient la saisie sécurisée et le bouton Work', () => {
  assert.match(connectPage, /Cette fenêtre est hébergée par TRUE/);
  assert.match(connectPage, /id="prompt"/);
  assert.match(connectPage, /id="work"/);
  assert.match(connectPageScript, /OpenRouter key secured/);
  assert.match(connectPageScript, /Cliquer pour modifier la clé/);
});

test('la home expose le snippet et la présentation du protocole', () => {
  assert.match(home, /Ajoutez ça à votre projet/);
  assert.match(home, /true-connect project="VOTRE_PROJET"/);
  assert.match(home, /Comment ça marche/);
  assert.match(home, /vérification simple/);
  assert.match(home, /vérification poussée/);
  assert.match(home, /jetons OpenRouter/);
});

test('la home raconte le code de la route et le coût pour les malveillants', () => {
  assert.match(home, /Permet à n'importe qui de contribuer à votre projet avec son agent IA/);
  assert.match(home, /Le contributeur paie pour vous l'audit de sécurité de son apport/);
  assert.match(home, /code de la route pour les agents IA/);
  assert.match(home, /méta-vérifier votre apport/);
  assert.match(home, /vérification faible/);
  assert.match(home, /méta-vérification forte/);
  assert.match(home, /payé plusieurs fois pour finir par se faire rejeter et red flag/);
  assert.match(home, /Gemini Decision et DeepSeek V4\.1 Flash \(1214\)/);
  assert.match(home, /green flag/);
  assert.match(home, /leaderboard/);
});

test('la clé OpenRouter survit au rechargement dans la session web de l’utilisateur', () => {
  assert.match(connectPageScript, /sessionStorage\.setItem\(CLE_SESSION/);
  assert.match(connectPageScript, /sessionStorage\.getItem\(CLE_SESSION\)/);
  assert.match(connectPageScript, /const CLE_SESSION = 'true\.openrouter\.session'/);
  assert.match(connectPageScript, /localStorage\.setItem\(CLE_PERSIST/, 'persistance longue seulement en opt-in');
  assert.match(connectPageScript, /Oublier la clé/, 'l’utilisateur doit pouvoir effacer sa clé');
  assert.match(connectPageScript, /Se souvenir de la clé sur ce navigateur/);
  assert.match(connectPageScript, /sk-or-/, 'la clé est validée avant enregistrement');
});

test('la fenêtre Work est générique : aucun champ de projet, seulement la clé et le prompt', () => {
  assert.equal(/<input[^>]*id="cell-/.test(connectPage), false, 'aucun champ propre à un projet');
  assert.equal(/<select/.test(connectPage), false, 'aucun menu déroulant');
  assert.match(connectPage, /id="ctx-zone"/, 'le contexte du projet est affiché s’il est fourni');
  assert.match(connectPage, /Ce que vous voulez construire/);
  assert.match(connectPageScript, /JSON\.stringify\(\{ projectId, protocol: 'TRUE\/0\.1', intention, context: contexte \}\)/);
  assert.match(connectPageScript, /params\.get\('repo'\)\?\.toLowerCase\(\) === repoHistorique \? 'publictest_true'/);
  assert.match(connectEmbed, /getAttribute\('context'\)/, 'le site hôte passe ses données en paramètre');
});

function renderContext(context) {
  function element(tag) {
    return {
      tag,
      children: [],
      get childElementCount() { return this.children.filter((child) => child.tag).length; },
      append(...children) { this.children.push(...children); },
      replaceChildren(...children) { this.children = children; },
      addEventListener() {},
    };
  }
  const ids = new Map(['repo', 'key-zone', 'prompt', 'work', 'status', 'ctx-zone', 'ctx-state']
    .map((id) => [id, element('div')]));
  const zone = ids.get('ctx-zone');
  Object.defineProperty(zone, 'innerHTML', {
    set() { assert.fail('Le contexte ne doit pas être interprété comme du HTML'); },
  });
  const search = new URLSearchParams({ ctx: JSON.stringify(context) }).toString();
  runInNewContext(connectPageScript, {
    URLSearchParams,
    window: {
      location: { search },
      sessionStorage: { getItem: () => null },
      localStorage: { getItem: () => 'sk-or-test-placeholder' },
    },
    document: {
      getElementById: (id) => ids.get(id),
      createElement: element,
      createTextNode: (textContent) => ({ textContent }),
    },
  });
  return zone;
}

test('les noms et valeurs du contexte hôte restent du texte avec une clé mémorisée', () => {
  const label = '<em>champ</em>';
  const value = '<script>texte</script>';
  const zone = renderContext({
    cell: { name: value, [label]: '<img>', empty: '' },
    [label]: value,
    description: { note: value },
    constructor: 'texte',
    path: '/masqué',
    absent: null,
  });
  assert.equal(zone.hidden, false);
  const [title, chips] = zone.children;
  assert.equal(title.className, 'ctx-title');
  assert.equal(chips.className, 'ctx-chips');
  const rows = chips.children.map(({ tag, children: [heading, text] }) => {
    assert.equal(tag, 'span');
    assert.equal(heading.tag, 'b');
    assert.equal(text.tag, undefined);
    return [heading.textContent, text.textContent];
  });
  assert.deepEqual(rows, [
    ['nom', ` ${value}`],
    [label, ' <img>'],
    [label, ` ${value}`],
    ['description', ` ${JSON.stringify({ note: value })}`],
    ['constructor', ' texte'],
  ]);
});

test('le contexte reste masqué si aucun champ ne doit être affiché', () => {
  const zone = renderContext({ cell: { name: '' }, path: '/masqué', absent: null });
  assert.equal(zone.hidden, true);
  assert.deepEqual(zone.children, []);
});

test('le manifeste de GitHub App demande les droits d’écriture nécessaires aux PR', () => {
  const manifeste = readFileSync(new URL('../app.yml', import.meta.url), 'utf8');
  assert.match(manifeste, /contents: write/);
  assert.match(manifeste, /pull_requests: write/);
  assert.match(manifeste, /true-lemon\.vercel\.app/);
});

test('après une fusion, la fenêtre TRUE prévient la page hôte et se ferme', () => {
  assert.match(connectPageScript, /postMessage\(\{ type: 'true:merged'/);
  assert.match(connectPageScript, /window\.close\(\)/);
  assert.match(connectEmbed, /addEventListener\('message'/);
  assert.match(connectEmbed, /data\.type === 'true:merged'/);
  assert.match(connectEmbed, /window\.location\.reload\(\)/);
  assert.equal(/noopener/.test(connectEmbed), false, 'sans noopener, sinon la fenêtre ne peut pas répondre');
});

test('le bouton dit « Contribuer », pas « Connect »', () => {
  assert.match(connectEmbed, /Contribuer avec TRUE protocol/);
  assert.equal(/Connect with TRUE protocol/.test(connectEmbed), false);
});

test('la fenêtre ne répète plus deux fois la même phrase', () => {
  assert.match(connectPage, /TRUE audite et valide\./);
  assert.match(connectPageScript, /Construction et audit…/);
  assert.equal(/vérification TRUE puis pull request/.test(connectPageScript), false);
});
