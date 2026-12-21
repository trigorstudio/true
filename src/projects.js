import { readFileSync } from 'node:fs';

const projets = new Map([
  ['publictest_true', {
    repo: 'trigorstudio/publictest_true',
    politique: JSON.parse(readFileSync(new URL('../policies/archipel-css.json', import.meta.url), 'utf8')),
    mode: 'fragment',
    chemins: /^contributions\/(?!index\.|masquees\.)[-a-z0-9][a-z0-9,_-]*\.(?:html|css|json)$/,
    publication: 'merge-green',
  }],
]);

export function projetPour(id) {
  return projets.get(id);
}

export function cheminAutorise(projet, chemin) {
  return typeof chemin === 'string'
    && chemin === chemin.trim()
    && !/[^a-zA-Z0-9_.,/-]/.test(chemin)
    && chemin.split('/').every((partie) => partie && partie !== '.' && partie !== '..')
    && projet.chemins.test(chemin);
}
