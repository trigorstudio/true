const REPERTOIRES_PROTEGES = new Set(['.git', '.github', '.true']);
const FICHIERS_PROTEGES = new Set([
  'true.md', 'true.json', '.gitignore', '.gitattributes', '.gitmodules', '.env',
  'vercel.json', 'netlify.toml', 'dockerfile', 'package.json', 'package-lock.json',
  'pnpm-lock.yaml', 'yarn.lock', 'license', 'security.md',
]);

export const CODE_FICHIER_PROTEGE = 'protected-file';
export const MESSAGE_FICHIER_PROTEGE =
  'TRUE interdit de modifier les fichiers protégés : true.md, configuration Git ou CI, déploiement et dépendances.';

export function cheminProtege(chemin) {
  if (typeof chemin !== 'string') return false;
  const parties = chemin.trim().toLowerCase().split(/[\\/]+/).filter(Boolean);
  const nom = parties.at(-1) || '';
  return parties.some((partie) => REPERTOIRES_PROTEGES.has(partie))
    || FICHIERS_PROTEGES.has(nom)
    || /^(?:true\.config\.|\.env\.|docker-compose\.)/.test(nom);
}
