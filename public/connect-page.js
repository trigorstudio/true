(() => {
  const params = new URLSearchParams(window.location.search);
  const repoHistorique = 'trigorstudio/publictest_true';
  const projectId = params.get('project')
    || (params.get('repo')?.toLowerCase() === repoHistorique ? 'publictest_true' : '');
  const repo = projectId === 'publictest_true' ? repoHistorique : '';
  // Données fournies par le site hôte : TRUE les affiche, l'utilisateur ne les modifie pas.
  let contexte = {};
  try {
    contexte = JSON.parse(params.get('ctx') || '{}') || {};
  } catch (error) {
    contexte = {};
  }

  // --- persistance de la clé -------------------------------------------------
  // Par défaut : sessionStorage, c'est-à-dire la session web de l'utilisateur
  // (effacée à la fermeture de l'onglet, conservée sur un simple rechargement).
  // Ensuite seulement, s'il le demande explicitement, dans localStorage pour ce navigateur.
  const CLE_SESSION = 'true.openrouter.session';
  const CLE_PERSIST = 'true.openrouter.persist';

  function lireStockage() {
    try {
      const enSession = window.sessionStorage.getItem(CLE_SESSION);
      if (enSession) return { cle: enSession, origine: 'session' };
      const persistante = window.localStorage.getItem(CLE_PERSIST);
      if (persistante) return { cle: persistante, origine: 'navigateur' };
    } catch (error) {
      // stockage refusé (navigation privée stricte) : on continue sans persistance
    }
    return { cle: '', origine: '' };
  }

  const restauree = lireStockage();
  let openRouterKey = restauree.cle || '';
  let origine = restauree.origine;
  let memoriser = origine === 'navigateur';

  function ecrireStockage(cle) {
    try {
      if (cle) window.sessionStorage.setItem(CLE_SESSION, cle);
      else window.sessionStorage.removeItem(CLE_SESSION);
    } catch (error) { /* stockage indisponible */ }
    try {
      if (cle && memoriser) window.localStorage.setItem(CLE_PERSIST, cle);
      else window.localStorage.removeItem(CLE_PERSIST);
    } catch (error) { /* stockage indisponible */ }
  }

  function oublier() {
    openRouterKey = '';
    origine = '';
    memoriser = false;
    ecrireStockage('');
    renderKeyZone(true);
    setStatus('Clé effacée de ce navigateur.', '');
  }

  const lockIcon = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M7 10V8a5 5 0 0 1 10 0v2" stroke="#79ffe1" stroke-width="2"/><rect x="5" y="10" width="14" height="10" rx="2" fill="#173f34" stroke="#79ffe1" stroke-width="1.5"/><path d="M12 14v2" stroke="#bfffe9" stroke-width="2" stroke-linecap="round"/></svg>';
  const repoElement = document.getElementById('repo');
  const keyZone = document.getElementById('key-zone');
  const promptElement = document.getElementById('prompt');
  const workButton = document.getElementById('work');
  const statusElement = document.getElementById('status');

  repoElement.textContent = repo || projectId || 'projet non configuré';

  const LIBELLE_ORIGINE = {
    session: 'Clé conservée pour cette session — vous n’avez pas à la ressaisir.',
    navigateur: 'Clé mémorisée sur ce navigateur.',
  };

  function renderKeyZone(editing = false) {
    keyZone.textContent = '';
    if (openRouterKey && !editing) {
      const box = document.createElement('button');
      box.type = 'button';
      box.className = 'secure-key-box';
      box.innerHTML = `${lockIcon}<span><strong>OpenRouter key secured</strong><br>`
        + `<small>Cliquer pour modifier la clé</small>`
        + `${origine ? `<br><small class="key-origin">${LIBELLE_ORIGINE[origine] || ''}</small>` : ''}</span>`;
      box.addEventListener('click', () => renderKeyZone(true));
      keyZone.append(box);

      const oublierBouton = document.createElement('button');
      oublierBouton.type = 'button';
      oublierBouton.className = 'forget-key';
      oublierBouton.textContent = 'Oublier la clé';
      oublierBouton.addEventListener('click', oublier);
      keyZone.append(oublierBouton);
      return;
    }

    const row = document.createElement('div');
    row.className = 'key-row';
    const input = document.createElement('input');
    input.id = 'openrouter-key';
    input.type = 'password';
    input.autocomplete = 'off';
    input.placeholder = 'sk-or-…';
    input.value = openRouterKey;
    const save = document.createElement('button');
    save.type = 'button';
    save.textContent = 'Secure';

    const options = document.createElement('label');
    options.className = 'key-options';
    const case1 = document.createElement('input');
    case1.type = 'checkbox';
    case1.id = 'remember-key';
    case1.checked = memoriser;
    case1.addEventListener('change', () => { memoriser = case1.checked; });
    options.append(case1, document.createTextNode(' Se souvenir de la clé sur ce navigateur'));

    const aide = document.createElement('small');
    aide.className = 'key-help';
    aide.textContent = 'Par défaut la clé ne vit que dans cette session : elle disparaît quand '
      + 'vous fermez l’onglet. Elle reste sur true, jamais transmise au site qui affiche le bouton.';

    const saveKey = () => {
      const valeur = input.value.trim();
      if (!valeur) return setStatus('Clé vide : rien à enregistrer.', 'error');
      if (!/^sk-or-[A-Za-z0-9_-]{8,}$/.test(valeur)) {
        return setStatus('Cette clé ne ressemble pas à une clé OpenRouter (elle commence par sk-or-).', 'error');
      }
      openRouterKey = valeur;
      origine = memoriser ? 'navigateur' : 'session';
      ecrireStockage(valeur);
      setStatus(memoriser
        ? 'Clé enregistrée pour cette session et mémorisée sur ce navigateur.'
        : 'Clé enregistrée dans votre session.', 'ok');
      renderKeyZone();
    };

    save.addEventListener('click', saveKey);
    input.addEventListener('keydown', (event) => { if (event.key === 'Enter') saveKey(); });
    row.append(input, save);
    keyZone.append(row, options, aide);
    input.focus();
  }

  function setStatus(message, kind = '') {
    statusElement.textContent = message;
    statusElement.className = `status ${kind}`;
  }

  const LIBELLES_CONTEXTE = { x: 'x', y: 'y', z: 'z', name: 'nom', description: 'description', image: 'image' };

  function afficheContexte() {
    const zone = document.getElementById('ctx-zone');
    const chips = document.createElement('div');
    chips.className = 'ctx-chips';

    function ajouteLigne(cle, valeur) {
      const chip = document.createElement('span');
      const libelle = document.createElement('b');
      libelle.textContent = Object.hasOwn(LIBELLES_CONTEXTE, cle) ? LIBELLES_CONTEXTE[cle] : cle;
      chip.append(libelle, document.createTextNode(` ${valeur}`));
      chips.append(chip);
    }

    const cell = contexte.cell || {};
    for (const cle of Object.keys(cell)) {
      if (cell[cle] === null || cell[cle] === undefined || cell[cle] === '') continue;
      ajouteLigne(cle, String(cell[cle]));
    }
    for (const cle of Object.keys(contexte)) {
      if (cle === 'cell' || cle === 'path' || contexte[cle] === null || contexte[cle] === undefined) continue;
      const valeur = typeof contexte[cle] === 'object' ? JSON.stringify(contexte[cle]) : String(contexte[cle]);
      ajouteLigne(cle, valeur.slice(0, 120));
    }
    zone.hidden = chips.childElementCount === 0;
    if (zone.hidden) return;

    const titre = document.createElement('p');
    titre.className = 'ctx-title';
    titre.textContent = 'Contexte fourni par le projet — non modifiable';
    zone.replaceChildren(titre, chips);
  }

  // Si le projet transmet des coordonnées, on montre l'état de la case en lecture seule.
  async function afficheEtatCase() {
    const zone = document.getElementById('ctx-state');
    const cell = contexte.cell || {};
    if (!repo || !Number.isInteger(cell.x) || !Number.isInteger(cell.y)) return;
    try {
      const r = await fetch(`/api/cell?repo=${encodeURIComponent(repo)}&x=${cell.x}&y=${cell.y}`);
      const d = await r.json().catch(() => ({}));
      if (d.libre) zone.textContent = 'Case libre : personne ne l’a encore prise.';
      else if (d.cellule) {
        zone.textContent = `Case déjà occupée — ${d.cellule.type || 'case'}`
          + `${d.cellule.variant ? ' / ' + d.cellule.variant : ''}`
          + `${d.cellule.note ? ' : ' + d.cellule.note : ''}. On ne la remplace pas.`;
      }
    } catch (error) { /* silencieux : l'état n'est qu'une aide */ }
  }

  async function work() {
    const intention = promptElement.value.trim();
    setStatus('');
    if (!openRouterKey) return setStatus('Ajoutez d’abord votre clé OpenRouter.', 'error');
    if (!projectId) return setStatus('Indiquez l’identifiant d’un projet enregistré dans le snippet.', 'error');
    if (intention.length < 3) return setStatus('Décrivez ce que vous voulez construire.', 'error');

    workButton.disabled = true;
    setStatus('Construction et audit…');
    try {
      const response = await fetch('/api/work', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-openrouter-key': openRouterKey },
        body: JSON.stringify({ projectId, protocol: 'TRUE/0.1', intention, context: contexte })
      });
      const result = await response.json().catch(() => ({}));
      if (result.pullRequest) {
        const suite = result.fusionnee ? 'fusionnée' : 'en attente de relecture';
        setStatus(`Verdict ${result.decision} (voie ${result.lane}) — pull request #${result.pullRequest.numero} ${suite}. `
          + (result.fusionnee ? 'La page se recharge…' : result.pullRequest.url),
        response.ok ? 'ok' : 'error');
        if (result.fusionnee) {
          // On previent la page qui a ouvert cette fenetre, puis on se ferme.
          try {
            if (window.opener) window.opener.postMessage({ type: 'true:merged', repo, numero: result.pullRequest.numero }, '*');
          } catch (error) { /* fenetre ouverte sans parent */ }
          setTimeout(() => window.close(), 1200);
        }
      } else {
        setStatus(result.message || result.error || `Réponse ${response.status}`, response.ok ? 'ok' : 'error');
      }
    } catch (error) {
      setStatus(error.message, 'error');
    } finally {
      workButton.disabled = false;
      afficheEtatCase();
    }
  }

  workButton.addEventListener('click', work);
  renderKeyZone();
  afficheContexte();
  afficheEtatCase();
  if (openRouterKey) {
    setStatus(origine === 'navigateur'
      ? 'Clé retrouvée : mémorisée sur ce navigateur.'
      : 'Clé retrouvée dans votre session.', 'ok');
  }
})();