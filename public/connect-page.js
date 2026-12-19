(() => {
  const params = new URLSearchParams(window.location.search);
  const repo = params.get('repo') || '';
  let openRouterKey = '';

  const lockIcon = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M7 10V8a5 5 0 0 1 10 0v2" stroke="#79ffe1" stroke-width="2"/><rect x="5" y="10" width="14" height="10" rx="2" fill="#173f34" stroke="#79ffe1" stroke-width="1.5"/><path d="M12 14v2" stroke="#bfffe9" stroke-width="2" stroke-linecap="round"/></svg>';
  const repoElement = document.getElementById('repo');
  const keyZone = document.getElementById('key-zone');
  const promptElement = document.getElementById('prompt');
  const workButton = document.getElementById('work');
  const statusElement = document.getElementById('status');

  repoElement.textContent = repo || 'repo non configuré';

  function renderKeyZone(editing = false) {
    keyZone.textContent = '';
    if (openRouterKey && !editing) {
      const box = document.createElement('button');
      box.type = 'button';
      box.className = 'secure-key-box';
      box.innerHTML = `${lockIcon}<span><strong>OpenRouter key secured</strong><br><small>Cliquer pour modifier la clé</small></span>`;
      box.addEventListener('click', () => renderKeyZone(true));
      keyZone.append(box);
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
    const saveKey = () => {
      openRouterKey = input.value.trim();
      if (openRouterKey) renderKeyZone();
    };
    save.addEventListener('click', saveKey);
    input.addEventListener('keydown', (event) => { if (event.key === 'Enter') saveKey(); });
    row.append(input, save);
    keyZone.append(row);
    input.focus();
  }

  function setStatus(message, kind = '') {
    statusElement.textContent = message;
    statusElement.className = `status ${kind}`;
  }

  async function work() {
    const prompt = promptElement.value.trim();
    setStatus('');
    if (!openRouterKey) return setStatus('Ajoutez d’abord votre clé OpenRouter.', 'error');
    if (!prompt) return setStatus('Écrivez un prompt pour votre agent.', 'error');
    if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) return setStatus('Le repo cible n’est pas configuré. Remplacez VOTRE_COMPTE/VOTRE_REPO dans le snippet.', 'error');

    workButton.disabled = true;
    setStatus('Préparation de la demande…');
    try {
      const response = await fetch('/api/work', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-openrouter-key': openRouterKey },
        body: JSON.stringify({ repo, prompt, protocol: 'TRUE/0.1' })
      });
      const result = await response.json().catch(() => ({}));
      setStatus(result.message || result.error || `Réponse ${response.status}`, response.ok ? 'ok' : 'error');
    } catch (error) {
      setStatus(error.message, 'error');
    } finally {
      workButton.disabled = false;
    }
  }

  workButton.addEventListener('click', work);
  renderKeyZone();
})();
