(() => {
  const scriptOrigin = document.currentScript?.src ? new URL(document.currentScript.src).origin : window.location.origin;

  function injectStyles() {
    if (document.getElementById('true-connect-styles')) return;
    const style = document.createElement('style');
    style.id = 'true-connect-styles';
    style.textContent = `
      true-connect{display:inline-block;font-family:Inter,system-ui,sans-serif}
      .true-connect-button{border:1px solid #69f0c8;background:linear-gradient(135deg,#11271f,#173f34);color:#effff9;border-radius:12px;padding:.85rem 1.05rem;font-weight:750;font-size:1rem;cursor:pointer;box-shadow:0 0 0 1px rgba(121,255,225,.12),0 12px 30px rgba(0,0,0,.25)}
      .true-connect-button:hover{filter:brightness(1.12)}
    `;
    document.head.append(style);
  }

  class TrueConnect extends HTMLElement {
    connectedCallback() {
      injectStyles();
      if (this.rendered) return;
      this.rendered = true;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'true-connect-button';
      button.textContent = 'Contribuer avec TRUE protocol';
      button.addEventListener('click', () => {
        const params = new URLSearchParams();
        const projet = this.getAttribute('project');
        const repo = this.getAttribute('repo');
        const contexte = this.getAttribute('context');
        const demo = this.hasAttribute('demo');
        if (demo) params.set('demo', '1');
        else if (projet) params.set('project', projet);
        else if (repo) params.set('repo', repo);
        if (contexte) params.set('ctx', contexte);
        window.open(`${scriptOrigin}/connect.html?${params}`, 'true-connect', 'width=500,height=460');
      });
      this.append(button);
    }
  }

  // Après une contribution fusionnée, la fenêtre TRUE renvoie un signal : le site se
  // recharge pour afficher la nouveauté sans que l'utilisateur ait à faire F5.
  window.addEventListener('message', (event) => {
    if (event.origin !== scriptOrigin) return;
    const data = event.data || {};
    if (data.type === 'true:merged') {
      window.location.reload();
    }
  });

  if (!customElements.get('true-connect')) customElements.define('true-connect', TrueConnect);
})();
