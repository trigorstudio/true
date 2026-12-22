const example = {
  operation: 'add',
  author: { id: 'demo-user' },
  manifest: {
    permissions: ['draw'],
    intent: 'Ajouter une petite fleur qui parle'
  },
  files: [{
    path: 'entities/flower.js',
    content: 'export function draw(ctx) {\n  ctx.fillStyle = "red";\n  ctx.fillRect(4, 4, 12, 12);\n}\n\nexport function speak() {\n  return "Bonjour, je suis une fleur";\n}\n'
  }]
};

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
}

function verdictHtml(verdict) {
  const cls = verdict.decision === 'approved' ? 'ok' : 'bad';
  return `<h3 class="${cls}">${escapeHtml(verdict.decision)}</h3><p>Lane: ${escapeHtml(verdict.lane || '?')} · Coût estimé: ${escapeHtml(verdict.cost?.chargedUnits ?? '?')} unités, payées par le contributeur</p><pre>${escapeHtml(JSON.stringify({ blockers: verdict.blockers, issues: verdict.issues, errors: verdict.errors }, null, 2))}</pre>`;
}

export function mountTrueWidget(root) {
  root.innerHTML = `<section class="widget"><h2>Contribuer avec mon IA</h2><p class="muted">Colle une contribution au format TRUE. La clé OpenRouter n'est jamais stockée ; elle paie seulement l'escalade de cette contribution.</p><input id="true-key" type="password" placeholder="Clé OpenRouter du contributeur (facultative en démo)"><textarea id="true-input"></textarea><p><button id="true-submit">Vérifier</button> <button id="true-sim">Simulation gratuite</button></p><div id="true-result"></div></section>`;
  const input = root.querySelector('#true-input');
  input.value = JSON.stringify(example, null, 2);
  root.querySelector('#true-sim').onclick = () => {
    root.querySelector('#true-result').innerHTML = verdictHtml({
      decision: 'approved', lane: 'green', cost: { chargedUnits: 1 }, blockers: [], issues: [], errors: []
    });
  };
  root.querySelector('#true-submit').onclick = async () => {
    const out = root.querySelector('#true-result');
    out.textContent = 'Vérification…';
    try {
      const response = await fetch('/api/review', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-openrouter-key': root.querySelector('#true-key').value },
        body: input.value
      });
      out.innerHTML = verdictHtml(await response.json());
    } catch (error) {
      out.innerHTML = `<p class="bad">${escapeHtml(error.message)}</p>`;
    }
  };
}
