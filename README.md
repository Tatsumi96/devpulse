# DevPulse

> Tableau de bord local et open source pour suivre vos dépôts git en direct. Progression front/back, checklist, commits, graphe, activité, stats et contributeurs. Rust + Next.js, en lecture seule.

Outil local qui suit un ou plusieurs dépôts git en direct : progression
(globale, front, back), checklist, commits, graphe git, activité quotidienne,
statistiques de code, contributeurs, branches et journal.

- **API** : Rust (axum) sur `127.0.0.1:7878`. Lit les dépôts avec `git`, en lecture seule.
- **Interface** : Next.js + TypeScript sur `http://localhost:3939`.
- **Données de l'outil** (projets suivis, checklists, journal) : `data/`, jamais dans les dépôts suivis.

## Démarrer

```bash
pnpm install
pnpm dev          # API + interface, rechargement à chaud
# ou, version optimisée :
pnpm build && pnpm start
pnpm check        # tests Rust, types et lint
```

Puis ouvrir http://localhost:3939, et ajouter un dépôt par son chemin ou via « Découvrir ».

## Fonctionnement

- **En direct** : toutes les 3 s, l'API compare l'état de chaque dépôt (refs, HEAD,
  fichiers modifiés) et inscrit au journal les commits, checkouts, branches créées,
  synchronisations et modifications. L'interface recharge ses données dès que
  l'empreinte du dépôt change.
- **Parties** (front, back, docs…) : détectées d'après les dossiers (`frontend/`,
  `web/`, `backend/`, `server/`, `src-tauri/`, `docs/`…), modifiables dans Réglages.
- **Progression** : checklist propre à l'outil. Une tâche en cours compte pour moitié.
  Import Markdown (`- [ ]`, `- [~]`, `- [x]`, titres `#` = étapes, `#front`/`#back`)
  ou JSON (`[{ id, title, group, refs, area, status, note }]`). Une référence de type
  `US-04` ou `T-019` relie la tâche aux commits qui la citent.
- **Temps estimé** : écart entre commits successifs d'un même auteur ; une séance est
  coupée après 2 h sans commit, et son premier commit compte pour 30 min.

## Variables

| Variable | Défaut | Rôle |
|---|---|---|
| `DEVPULSE_PORT` | `7878` | Port de l'API |
| `DEVPULSE_DATA` | `./data` | Dossier des données de l'outil |
| `DEVPULSE_API` | `http://127.0.0.1:7878` | Adresse de l'API vue par l'interface |
