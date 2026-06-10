# IA4C Cockpit

Outil de pilotage des chantiers de la taskforce **IA4C** (IA pour les Consultants) d'AI Builders.

Trois vues complémentaires pour réconcilier la maille macro (chantiers) et la maille micro (tâches) :

| Vue | Maille | Contenu |
|-----|--------|---------|
| **Cockpit** | Chantier | RAG déclaré + RAG suggéré, pilote, prochain jalon, avancement calculé, commentaire hebdo + fraîcheur, alertes |
| **Kanban** | Tâche | 4 colonnes (À faire / En cours / En attente / Terminé), drag & drop, filtres par chantier et par personne, checklists |
| **Jalons** | Transverse | Tous les jalons du semestre triés par mois — la vision globale |

## Intelligence intégrée

Le serveur calcule en continu, par chantier :
- **RAG suggéré** : passe à l'orange si jalon dépassé, tâche en retard ou point hebdo > 7 jours ; au rouge si la dérive s'aggrave (≥ 2 jalons dépassés, ≥ 3 tâches en retard, jalon dépassé de plus de 7 jours).
- **Alertes** : liste lisible des dérives (affichée sur la carte du chantier).
- **Fraîcheur du point hebdo** : chaque modification du commentaire ou du RAG est historisée (table `updates_hebdo`).

## Lancement local

```bash
npm install
npm start
# → http://localhost:3000
```

Les données sont stockées dans un fichier SQLite (`sql.js`, zéro dépendance native) :
`./.storage/ia4c.db` en local, `/app/.storage/ia4c.db` en production (volume persistant Coolify, via `STORAGE_DIR`).

Au premier démarrage, la base est initialisée avec les 5 chantiers de la taskforce.

## API (pour les routines à venir)

Toutes les réponses sont en JSON.

| Méthode | Route | Usage |
|---------|-------|-------|
| `GET` | `/api/health` | Sonde de vie |
| `GET` | `/api/etat` | État complet : chantiers + tâches + jalons + indicateurs calculés |
| `GET` | `/api/digest` | **Synthèse pour routines** : RAG par chantier, tâches en retard / en attente, jalons sous 7 jours — idéal pour un update quotidien ou des notifications |
| `POST/PATCH/DELETE` | `/api/chantiers[/:id]` | CRUD chantiers (DELETE = archivage, données conservées) |
| `GET` | `/api/chantiers/:id/historique` | Historique des points hebdo |
| `POST/PATCH/DELETE` | `/api/jalons[/:id]` | CRUD jalons |
| `POST/PATCH/DELETE` | `/api/taches[/:id]` | CRUD tâches (le passage à `termine` horodate `done_at`) |

Exemple de routine quotidienne (n8n, script planifié…) :

```bash
curl https://<url-app>/api/digest
# → { synthese, chantiers: [{rag, rag_suggere, alertes…}], taches_en_retard, taches_en_attente, jalons_sous_7j }
```

## Déploiement

Déployé sur l'instance Coolify AI Builders via le skill `coolify-deploy`
(Dockerfile multi-stage, volume persistant monté automatiquement sur `/app/.storage`).
