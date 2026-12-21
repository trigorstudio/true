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

test('la fenêtre connect hébergée est compacte, sans texte inutile, avec directives, clé et bouton Work', () => {
  assert.match(connectEmbed, /width=500,height=460/);
  assert.equal(/Cette fenêtre est hébergée par TRUE/.test(connectPage), false, 'pas de paragraphe explicatif inutile');
  assert.match(connectPage, /id="directives-zone"/);
  assert.match(connectPage, /id="directives-toggle"/);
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
  assert.match(connectPageScript, /JSON\.stringify\(\{ projectId, protocol: 'TRUE\/0\.1', intention, context: contexte, preview: apercuAvant \}\)/);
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

test('la fenêtre reste concise et sans doublon', () => {
  assert.match(connectPageScript, /Construction et audit…/);
  assert.equal(/vérification TRUE puis pull request/.test(connectPageScript), false);
  assert.equal(/TRUE audite et valide\./.test(connectPage), false);
});

test('le mode aperçu avant ajout est coché par défaut et isole la preview dans une iframe sandboxée', async (t) => {
  assert.match(connectPage, /<input id="preview-mode" type="checkbox" checked>/);
  assert.match(connectPage, /id="preview-zone"/);
  assert.match(connectPage, /frame-src blob:/);

  function element(tag) {
    const listeners = new Map();
    const attrs = new Map();
    return {
      tag,
      children: [],
      attributes: attrs,
      hidden: false,
      disabled: false,
      checked: false,
      value: '',
      textContent: '',
      className: '',
      get childElementCount() { return this.children.filter((child) => child.tag).length; },
      append(...children) { this.children.push(...children); },
      replaceChildren(...children) { this.children = children; },
      setAttribute(name, value) { attrs.set(name, String(value)); },
      addEventListener(type, fn) { listeners.set(type, fn); },
      async trigger(type) {
        const fn = listeners.get(type);
        if (fn) return fn({ type });
      },
      focus() {},
      scrollIntoView() {},
    };
  }

  function findById(root, id) {
    if (!root || !root.children) return null;
    for (const child of root.children) {
      if (child.id === id) return child;
      const nested = findById(child, id);
      if (nested) return nested;
    }
    return null;
  }

  const ids = new Map([
    'repo', 'key-zone', 'prompt', 'work', 'status', 'ctx-zone', 'ctx-state',
    'preview-mode', 'preview-mode-label', 'preview-zone',
    'directives-zone', 'directives-summary', 'directives-badges', 'directives-details', 'directives-toggle',
  ].map((id) => [id, element('div')]));
  ids.get('preview-mode').checked = true;
  ids.get('preview-zone').hidden = true;
  ids.get('directives-zone').hidden = true;
  ids.get('directives-details').hidden = true;
  ids.get('prompt').value = 'Ajoute des étoiles';

  const appelsFetch = [];
  const blobsRevoques = [];
  const messagesParent = [];
  let fenetreFermee = false;
  let blobCompteur = 0;
  let refus;

  const contributionApercu = {
    cell: { x: 0, y: 0 },
    manifest: { adds: 'Ciel étoilé' },
    files: [
      { path: 'contributions/ciel-etoile-a1b2.html', content: '<div class="ciel"></div>' },
      { path: 'contributions/ciel-etoile-a1b2.css', content: '.ciel { background: #000; }' },
      { path: 'contributions/ciel-etoile-a1b2.json', content: '{"name":"Ciel étoilé"}' },
    ],
  };

  runInNewContext(connectPageScript, {
    URLSearchParams,
    Blob: class FakeBlob {
      constructor(parts, opts) { this.parts = parts; this.type = opts?.type; }
    },
    URL: {
      createObjectURL(blob) { blobCompteur += 1; return `blob:preview-${blobCompteur}`; },
      revokeObjectURL(url) { blobsRevoques.push(url); },
    },
    setTimeout(fn) { fn(); },
    fetch: async (url, options = {}) => {
      if (String(url).startsWith('/api/directives')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            projectId: 'publictest_true',
            repo: 'trigorstudio/publictest_true',
            titre: 'Page noire',
            directivePrincipale: 'Une page noire collaborative pour des ajouts HTML/CSS.',
            pegi: 7,
            drapeaux: [
              { id: 'grossierete', libelle: 'Grossièretés', autorise: false },
              { id: 'violence', libelle: 'Violence', autorise: false },
            ],
            details: {
              nature: 'Une page noire collaborative.',
              primordiales: '- On ajoute, on ne supprime pas.',
              secondaires: '- Privilégier des créations légères.',
              interdictions: '- Aucun script.',
            },
          }),
        };
      }
      const body = JSON.parse(options.body);
      appelsFetch.push({ url, body });
      if (refus) return { ok: true, status: 200, json: async () => refus };
      if (body.preview) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            preview: true,
            decision: 'approved',
            lane: 'green',
            contribution: contributionApercu,
            message: 'Aperçu prêt',
          }),
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          decision: 'approved',
          lane: 'green',
          fusionnee: true,
          pullRequest: { numero: 12, url: 'https://github.com/trigorstudio/publictest_true/pull/12' },
        }),
      };
    },
    window: {
      location: { search: '?project=publictest_true' },
      sessionStorage: { getItem: () => 'sk-or-test-key-123456' },
      localStorage: { getItem: () => null },
      opener: { postMessage: (msg) => messagesParent.push(msg) },
      close: () => { fenetreFermee = true; },
      addEventListener() {},
    },
    document: {
      getElementById: (id) => ids.get(id) || findById(ids.get('preview-zone'), id),
      createElement: element,
      createTextNode: (textContent) => ({ textContent }),
    },
  });

  // Directives chargées en 1 ligne + PEGI/drapeaux + panneau dépliable
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(ids.get('directives-zone').hidden, false);
  assert.equal(ids.get('directives-summary').textContent, 'Une page noire collaborative pour des ajouts HTML/CSS.');
  assert.equal(ids.get('directives-badges').children[0].textContent, 'PEGI 7+');
  assert.equal(ids.get('directives-badges').children[1].textContent, '0/2 drapeaux autorisés');
  assert.equal(ids.get('directives-details').hidden, true);
  await ids.get('directives-toggle').trigger('click');
  assert.equal(ids.get('directives-details').hidden, false);
  assert.equal(ids.get('directives-toggle').attributes.get('aria-expanded'), 'true');
  await ids.get('directives-toggle').trigger('click');
  assert.equal(ids.get('directives-details').hidden, true);

  // Par défaut : aperçu avant ajout
  assert.equal(ids.get('preview-mode-label').textContent, 'Aperçu avant ajout');
  assert.equal(ids.get('work').textContent, 'Voir l’aperçu');

  // 1) Génération de l'aperçu : la fenêtre ne se ferme pas et affiche l'iframe sandboxée
  await ids.get('work').trigger('click');
  assert.equal(appelsFetch.length, 1);
  assert.equal(appelsFetch[0].body.preview, true);
  assert.equal(fenetreFermee, false);
  assert.equal(ids.get('preview-zone').hidden, false);
  const iframe = ids.get('preview-zone').children.find((child) => child.tag === 'iframe');
  assert.ok(iframe, 'une iframe d’aperçu doit être rendue');
  assert.equal(iframe.attributes.get('sandbox'), '');
  assert.equal(iframe.src, 'blob:preview-1');

  // 2) Annulation : masque la preview et libère le blob
  const cancelBtn = findById(ids.get('preview-zone'), 'cancel-preview');
  assert.ok(cancelBtn);
  await cancelBtn.trigger('click');
  assert.equal(ids.get('preview-zone').hidden, true);
  assert.deepEqual(blobsRevoques, ['blob:preview-1']);
  assert.equal(fenetreFermee, false);

  // 3) Nouvel aperçu puis confirmation : publie la contribution et ferme la fenêtre
  await ids.get('work').trigger('click');
  const confirmBtn = findById(ids.get('preview-zone'), 'confirm-work');
  assert.ok(confirmBtn);
  await confirmBtn.trigger('click');
  assert.equal(appelsFetch.length, 3);
  assert.equal(appelsFetch[2].body.preview, false);
  assert.deepEqual(appelsFetch[2].body.contribution, contributionApercu);
  assert.equal(fenetreFermee, true);
  assert.equal(messagesParent.length, 1);
  assert.equal(messagesParent[0].type, 'true:merged');

  // 4) Bascule en mode ajout automatique : envoie preview: false directement
  fenetreFermee = false;
  ids.get('preview-mode').checked = false;
  await ids.get('preview-mode').trigger('change');
  assert.equal(ids.get('preview-mode-label').textContent, 'Ajout automatique');
  assert.equal(ids.get('work').textContent, 'Work');
  await ids.get('work').trigger('click');
  assert.equal(appelsFetch.length, 4);
  assert.equal(appelsFetch[3].body.preview, false);
  assert.equal(fenetreFermee, true);

  const status = ids.get('status');
  await t.test('un refus du prompt affiche le motif, les règles et les problèmes en texte brut', async () => {
    Object.defineProperty(status, 'innerHTML', {
      set() { assert.fail('Le motif de refus ne doit pas être interprété comme du HTML'); },
    });
    refus = {
      step: 'prompt-audit',
      decision: 'rejected',
      message: 'Le prompt a été refusé à l’audit.',
      blockers: ['text-moderation:doubt'],
      reviews: [{ reason: 'p(approve)=0.65. <em>Le projet interdit la navigation en JavaScript.</em> TRUE-WITNESS-OK' }, { reason: ' ' }],
      issues: [{ message: 'Caractères Unicode invisibles détectés' }, { message: 'Caractères Unicode invisibles détectés' }],
      errors: [],
    };
    await ids.get('work').trigger('click');
    assert.equal(status.className, 'status error');
    assert.equal(status.textContent, [
      'Le prompt a été refusé à l’audit.',
      '• La conformité du texte aux règles n’a pas pu être établie.',
      '• <em>Le projet interdit la navigation en JavaScript.</em>',
      '• Caractères Unicode invisibles détectés',
    ].join('\n'));
  });

  await t.test('un refus technique à la confirmation est distingué d’un refus pour non-conformité', async () => {
    refus = null;
    fenetreFermee = false;
    ids.get('preview-mode').checked = true;
    await ids.get('preview-mode').trigger('change');
    await ids.get('work').trigger('click');
    refus = {
      decision: 'rejected',
      message: 'Contribution refusée par TRUE : rien n’a été écrit sur GitHub.',
      blockers: ['review-unavailable', 'no-review'],
      reviews: [],
      issues: [],
      errors: [{ kind: 'text-moderation', message: 'OpenRouter 503' }],
    };
    await findById(ids.get('preview-zone'), 'confirm-work').trigger('click');
    assert.equal(status.className, 'status error');
    assert.equal(status.textContent, 'Le service d’audit n’a pas fourni de réponse exploitable. Rien n’a été écrit.');
    assert.equal(fenetreFermee, false);
  });

  await t.test('un refus sans détails conserve le message fourni', async () => {
    refus = { decision: 'rejected', message: 'La vérification a échoué.' };
    await ids.get('work').trigger('click');
    assert.equal(status.className, 'status error');
    assert.equal(status.textContent, refus.message);
  });
});
