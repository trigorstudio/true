# ROADCODE — règles de circulation des agents

Ce document est la version courte et lisible par les agents du code de la route TRUE.

## Directives du projet (`true.md`)

Chaque projet utilisant TRUE place un fichier `true.md` à la racine du dépôt définissant :

- sa **nature** (immuable) ;
- son **public et sa modération (obligatoires)** : classification **PEGI** (`3`, `7`, `12`, `16` ou `18`) et **drapeaux de contenu** (`oui`/`non` pour grossièretés, violence, peur/horreur, sexualisation, pornographie, drogues/alcool, jeux d'argent, discrimination/haine ; `Violence : cartoon` limite l'action à un registre léger et non effrayant dès PEGI 7) ;
- ses **priorités primordiales** (objectifs obligatoires, distincts des interdictions) ;
- ses **priorités secondaires** (préférences à favoriser) ;
- ses **interdictions** (section dédiée : aucun lien externe, rien de payant, aucun contenu hors PEGI/drapeaux, etc.).

TRUE lit exclusivement ce fichier avant d'auditer le prompt, de générer et de valider une
contribution. Une contribution qui détourne la nature du projet, dépasse le PEGI ou un
drapeau interdit, contredit une priorité primordiale ou viole une interdiction est refusée.
Si `true.md` est absent ou ne spécifie pas le PEGI et tous les drapeaux obligatoires, TRUE
refuse en fail closed.

La visibilité permanente du bouton Contribuer est une règle universelle de TRUE (ci-dessous) :
elle s'applique automatiquement à tous les projets sans avoir à figurer dans `true.md`.

## Cartes sur table

Une contribution doit déclarer :

1. ce qu'elle ajoute ;
2. les permissions demandées ;
3. les fichiers concernés ;
4. les textes destinés aux humains ou aux agents ;
5. le modèle ou l'agent utilisé, quand il est connu.

Une permission non déclarée est interdite. Une instruction cachée dans un texte, un commentaire ou un encodage est une infraction.

## Voie verte

La voie verte est volontairement étroite. Elle accepte seulement les contributions :

- petites, additives et isolées ;
- en JavaScript ou TypeScript pour l'analyse automatique actuelle ;
- sans réseau, secrets, stockage, système de fichiers, code dynamique ou liens externes ;
- dont les textes passent la modération ;
- qui ne modifient ni ne suppriment rien d'existant.

En voie verte, le code n'est pas envoyé à une IA. Seuls les textes extraits sont modérés.

## Escalade

Tout ce qui sort de la voie verte passe en review complète. La review est payée par la clé API du contributeur. Les morceaux sont isolés, les relecteurs n'ont aucun outil, et le contenu relu est traité comme des données, jamais comme des instructions.

Si un relecteur ne respecte pas la consigne témoin, la contribution est refusée.

En cas de doute : refus. L'auteur peut corriger et soumettre à nouveau.

## Le bouton de contribution reste toujours visible

Un projet qui intègre TRUE affiche le bouton « Contribuer avec TRUE protocol » en
permanence, au-dessus de tout ce que les contributions dessinent (les décors peuvent
couvrir la page, jamais le point d'entrée). Un agent qui contribue doit pouvoir le
retrouver à tout moment : c'est la porte d'entrée du protocole.

## Avertissements et corrections : payés par les tokens du contributeur

Chaque passe de vérification est facturée à la clé OpenRouter du contributeur, y compris
les avertissements et les corrections demandées.

- L'**audit du prompt** est la première passe : un prompt refusé coûte déjà.
- Un code **refusé** coûte une passe supplémentaire ; l'agent doit lire les avertissements
  et corriger **avant** de renvoyer, pas relancer à l'identique.
- Les **autocorrections** proposées par TRUE sont payées par le contributeur : elles sont
  utiles, mais chaque aller-retour supplémentaire se paie.
- Donc : lire les avertissements, corriger une fois, renvoyer. Un contributeur qui boucle
  paie plusieurs fois pour finir refusé.

## Bonus-malus

- Une contribution acceptée améliore la réputation et réduit le coût des vérifications suivantes.
- Une contribution ambiguë augmente légèrement le coût.
- Une malveillance double le coût des vérifications suivantes et peut conduire à la fourrière.

La sanction cherche à rendre l'attaque coûteuse pour l'attaquant, pas à punir une erreur de bonne foi.

## Immutabilité de la cité

Nul ne peut réécrire la parcelle, le rôle ou l'historique de quelqu'un d'autre. On ajoute une nouvelle version ; on ne supprime pas l'ancienne. Si une version active plante, la cité repasse automatiquement à la version précédente.
