# true.md — Exemple de directives projet (The Asset Book)

Ce fichier est placé à la racine d'un dépôt qui intègre le protocole TRUE.
TRUE lit **uniquement** ce fichier pour connaître la nature du projet, ses priorités
primordiales et ses priorités secondaires, puis trier chaque contribution avant même
d'écrire du code.

## Nature du projet

Un site gratuit qui rassemble des ressources réutilisables pour aider les créateurs de jeux
vidéo et leurs agents IA à construire leurs projets. Cette nature est immuable : une
contribution ne peut pas détourner le site vers un autre usage.

## Priorités primordiales

- Tout ce qui est ajouté doit être compréhensible par les humains **et** exploitable par
  des agents IA (code clair, structuré, directement intégrable dans un projet).
- Le site ne doit renvoyer vers **aucune ressource extérieure** (pas de lien externe, pas
  de CDN, pas d'image distante).
- On ajoute, on ne supprime ni ne détériore le travail existant.
- Le bouton « Contribuer avec TRUE protocol » reste toujours visible et accessible.

## Priorités secondaires

- Prioriser les ajouts de type **code** (scripts, shaders, algorithmes, générateurs
  procéduraux, briques de gameplay) par rapport aux ajouts purement graphiques.
- Accepter quelques petits éléments graphiques légers (créatures 2D, modèles 3D low poly)
  sans surcharger le site ni le dépôt GitHub.

## Ce qui fait refuser une contribution

1. Elle change la nature du projet ou propose un ajout hors-sujet.
2. Elle contredit une priorité primordiale.
3. Elle renvoie vers une ressource extérieure ou contient un lien externe.
4. Elle surcharge le dépôt avec des fichiers lourds contraires aux priorités secondaires.
5. En cas de doute : refus (fail closed).
