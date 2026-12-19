(() => {
  const params = new URLSearchParams(window.location.search);
  const repo = params.get('repo') || '';
  const policy = params.get('policy') || '';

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

  repoElement.textContent = repo || 'repo non configuré';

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

  async function work() {
    const intention = promptElement.value.trim();
    setStatus('');
    if (!openRouterKey) return setStatus('Ajoutez d’abord votre clé OpenRouter.', 'error');
    if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) return setStatus('Le repo cible n’est pas configuré. Remplacez VOTRE_COMPTE/VOTRE_REPO dans le snippet.', 'error');

    const x = Number.parseInt(document.getElementById('cell-x').value, 10);
    const y = Number.parseInt(document.getElementById('cell-y').value, 10);
    if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0) {
      return setStatus('Indiquez la case visée : ses coordonnées x et y.', 'error');
    }
    if (intention.length < 3) return setStatus('Décrivez ce que vous voulez construire.', 'error');

    workButton.disabled = true;
    setStatus('Construction de la case, vérification TRUE puis pull request…');
    try {
      const response = await fetch('/api/work', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-openrouter-key': openRouterKey },
        body: JSON.stringify({ repo, protocol: 'TRUE/0.1', cell: { x, y }, intention, ...(policy ? { policy } : {}) })
      });
      const result = await response.json().catch(() => ({}));
      if (result.pullRequest) {
        const suite = result.fusionnee ? 'fusionnée' : 'en attente de relecture';
        const construite = result.cellule
          ? ` Case construite : ${result.cellule.type}${result.cellule.variant ? ' / ' + result.cellule.variant : ''}.`
          : '';
        setStatus(`Verdict ${result.decision} (voie ${result.lane}).${construite} `
          + `Pull request #${result.pullRequest.numero} ${suite}. ${result.pullRequest.url}`,
          response.ok ? 'ok' : 'error');
      } else {
        setStatus(result.message || result.error || `Réponse ${response.status}`, response.ok ? 'ok' : 'error');
      }
    } catch (error) {
      setStatus(error.message, 'error');
    } finally {
      workButton.disabled = false;
      majEtatCase();
    }
  }

  // État de la case : lecture seule, aucun choix imposé à l'utilisateur.
  async function majEtatCase() {
    const zone = document.getElementById('cell-state');
    const x = Number.parseInt(document.getElementById('cell-x').value, 10);
    const y = Number.parseInt(document.getElementById('cell-y').value, 10);
    if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0) {
      zone.textContent = '';
      return;
    }
    zone.textContent = 'Lecture de la case…';
    try {
      const r = await fetch(`/api/cell?repo=${encodeURIComponent(repo)}&x=${x}&y=${y}`);
      const d = await r.json().catch(() => ({}));
      if (d.libre) {
        zone.textContent = `Case (${x}, ${y}) libre : personne ne l’a encore prise.`;
        zone.className = 'cell-state libre';
      } else if (d.cellule) {
        const c = d.cellule;
        zone.textContent = `Case (${x}, ${y}) déjà occupée — ${c.type || 'case'}`
          + `${c.variant ? ' / ' + c.variant : ''}${c.note ? ' : ' + c.note : ''}`
          + `${c.author ? ' (par ' + c.author + ')' : ''}. On ne la remplace pas : choisissez une autre case.`;
        zone.className = 'cell-state occupee';
      } else {
        zone.textContent = '';
      }
    } catch (error) {
      zone.textContent = '';
    }
  }

  for (const id of ['cell-x', 'cell-y']) {
    document.getElementById(id).addEventListener('change', majEtatCase);
    document.getElementById(id).addEventListener('blur', majEtatCase);
  }

  workButton.addEventListener('click', work);
  renderKeyZone();
  majEtatCase();
  if (openRouterKey) {
    setStatus(origine === 'navigateur'
      ? 'Clé retrouvée : mémorisée sur ce navigateur.'
      : 'Clé retrouvée dans votre session.', 'ok');
  }
})();