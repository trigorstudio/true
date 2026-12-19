// Création d'une branche, d'un fichier de contribution et d'une pull request côté GitHub,
// puis fusion si le verdict TRUE l'autorise. Aucune modification directe de la branche par
// défaut : tout passe par une PR, même quand la fusion est automatique.

const API = 'https://api.github.com';

function entetes(token) {
  return {
    authorization: `Bearer ${token}`,
    accept: 'application/vnd.github+json',
    'x-github-api-version': '2022-11-28',
    'content-type': 'application/json',
    'user-agent': 'true-protocol',
  };
}

async function appel(token, chemin, options = {}, fetchImpl = fetch) {
  const reponse = await fetchImpl(`${API}${chemin}`, { ...options, headers: entetes(token) });
  const corps = await reponse.text();
  let donnees = {};
  try { donnees = corps ? JSON.parse(corps) : {}; } catch (error) { donnees = { raw: corps }; }
  if (!reponse.ok) {
    const erreur = new Error(`GitHub ${options.method || 'GET'} ${chemin} -> ${reponse.status} ${donnees.message || ''}`.trim());
    erreur.status = reponse.status;
    erreur.details = donnees;
    throw erreur;
  }
  return donnees;
}

export function cheminContribution(cell) {
  if (!cell || !Number.isInteger(cell.x) || !Number.isInteger(cell.y)) {
    throw new Error('Coordonnées de case invalides');
  }
  return `contributions/${cell.x},${cell.y}.json`;
}

export function messageDeCommit(contribution, verdict) {
  const cell = contribution.cell;
  const tete = `TRUE: case (${cell.x}, ${cell.y}) — ${contribution.type || 'ajout'}`;
  const corps = [
    `Voie : ${verdict.lane}`,
    `Coût payé par le contributeur : ${verdict.cost?.chargedUnits ?? '?'} unités`,
    verdict.blockers?.length ? `Réserves : ${verdict.blockers.join(', ')}` : 'Aucune réserve',
  ].join('\n');
  return { tete, corps };
}

// Ouvre la pull request et la fusionne si le verdict est favorable et la voie verte.
export async function ouvreEtFusionne({
  repo, contribution, verdict, token, fetchImpl = fetch, fusionAuto = true, chemin = null,
}) {
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo || '')) throw new Error('Dépôt cible invalide');
  if (!token) throw new Error('Jeton GitHub absent');

  const [proprietaire, nom] = repo.split('/');
  // Le projet décide où va le fichier ; sinon on retombe sur la convention des cases.
  const destination = chemin || cheminContribution(contribution.cell);

  // 1) branche de base et son sommet
  const infos = await appel(token, `/repos/${proprietaire}/${nom}`, {}, fetchImpl);
  const base = infos.default_branch || 'main';
  const reference = await appel(token, `/repos/${proprietaire}/${nom}/git/ref/heads/${base}`, {}, fetchImpl);
  const shaBase = reference.object.sha;

  // 2) branche de travail, nommée d'après la case et le verdict
  const branche = `true/case-${contribution.cell.x}-${contribution.cell.y}-${Date.now().toString(36)}`;
  await appel(token, `/repos/${proprietaire}/${nom}/git/refs`, {
    method: 'POST',
    body: JSON.stringify({ ref: `refs/heads/${branche}`, sha: shaBase }),
  }, fetchImpl);

  // 3) fichier de contribution (on ajoute ; si la case existe déjà, GitHub refusera sans sha)
  // plusieurs fichiers possibles (par exemple .html + .css + .json)
  const fichiers = Array.isArray(contribution.files) && contribution.files.length
    ? contribution.files
    : [{ path: destination, content: `${JSON.stringify(contribution, null, 2)}\n` }];
  const commit = messageDeCommit(contribution, verdict);
  for (const fichier of fichiers) {
    let shaExistant = null;
    try {
      const existant = await appel(token, `/repos/${proprietaire}/${nom}/contents/${encodeURI(fichier.path)}?ref=${base}`, {}, fetchImpl);
      shaExistant = existant.sha || null;
    } catch (erreur) {
      if (erreur.status !== 404) throw erreur;   // 404 = fichier libre, c'est normal
    }
    if (shaExistant) {
      throw new Error(`Le fichier ${fichier.path} existe déjà : on ajoute, on ne supprime pas.`);
    }
    const contenu = Buffer.from(fichier.content, 'utf8').toString('base64');
    await appel(token, `/repos/${proprietaire}/${nom}/contents/${encodeURI(fichier.path)}`, {
      method: 'PUT',
      body: JSON.stringify({ message: `${commit.tete}\n\n${commit.corps}`, content: contenu, branch: branche }),
    }, fetchImpl);
  }

  // 4) pull request
  const demande = await appel(token, `/repos/${proprietaire}/${nom}/pulls`, {
    method: 'POST',
    body: JSON.stringify({
      title: commit.tete,
      head: branche,
      base,
      body: [
        `Contribution proposée par ${contribution.author || 'un contributeur anonyme'}.`,
        '',
        commitmentTexte(verdict),
        '',
        `Fichier : \`${destination}\``,
      ].join('\n'),
    }),
  }, fetchImpl);

  // 5) fusion automatique seulement si TRUE approuve en voie verte
  const peutFusionner = fusionAuto && verdict.decision === 'approved' && verdict.lane === 'green';
  let fusion = null;
  if (peutFusionner) {
    fusion = await appel(token, `/repos/${proprietaire}/${nom}/pulls/${demande.number}/merge`, {
      method: 'PUT',
      body: JSON.stringify({
        commit_title: `${commit.tete} (fusion TRUE)`,
        merge_method: 'squash',
      }),
    }, fetchImpl).catch((erreur) => ({ erreur: erreur.message }));
  }

  return {
    branche,
    fichier: fichiers.map((f) => f.path).join(', '),
    pullRequest: { numero: demande.number, url: demande.html_url },
    fusionnee: Boolean(fusion && fusion.merged),
    motif: peutFusionner ? null : 'verdict non favorable ou voie escalade : relecture humaine requise',
  };
}

function commitmentTexte(verdict) {
  const lignes = [
    `**Verdict TRUE** : ${verdict.decision} (voie ${verdict.lane})`,
    `Coût de vérification : ${verdict.cost?.chargedUnits ?? '?'} unités, payées par la clé du contributeur.`,
  ];
  if (verdict.blockers?.length) lignes.push(`Réserves : ${verdict.blockers.join(', ')}`);
  if (verdict.issues?.length) {
    lignes.push('Contrôles déterministes :');
    verdict.issues.slice(0, 8).forEach((i) => lignes.push(`- ${i.code || i.type || 'issue'}${i.detail ? ` : ${i.detail}` : ''}`));
  }
  return lignes.join('\n');
}