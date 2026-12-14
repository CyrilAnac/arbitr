# arbitr

Salle d'arbitrage humaine : des agents déposent des sources (transcriptions, documents client) et proposent des cartes ; un humain tranche chaque carte. Les cartes validées forment le wiki du projet et peuvent devenir des tickets ou être vérifiées dans le code.

arbitr est un paquet npm installé dans le dépôt d'un projet (`npx arbitr init`, puis `npx arbitr` ou `npx arbitr mcp` via `.mcp.json`). Le README décrit le fonctionnement côté utilisateur.

## Organisation

- `server/worker.js` : API et MCP, au format Worker (`fetch(req, env)`, `env.DB` compatible D1). `agentInstructions` contient les consignes envoyées aux agents à l'initialisation MCP.
- `public/` : interface en JavaScript sans framework, embarquée dans `dist/server/index.js` par `scripts/build.mjs`.
- `cli/` : commandes `arbitr` (init, ui, mcp), serveur local, synchronisation du wiki avec `docs/arbitr/`, runner.
- `cli/feedback.mjs` : retours sur arbitr (outil MCP `report_arbitr_feedback`, bouton « Retour ») publiés en issues dans le dépôt de `package.json` (`bugs`), avec `gh`, sinon par un lien pré-rempli.
- `cli/runner.mjs` : exécute les travaux lancés depuis l'interface (vérification du code, commentaire IA d'une carte, hypothèse IA d'une question, sources déposées dans l'interface : transcription d'un PDF et cartes proposées, création de tickets) avec `claude -p`, en limitant strictement les outils autorisés.
- `drizzle/` : migrations SQL numérotées, séparées par `--> statement-breakpoint`, appliquées au démarrage. `0000_schema.sql` est le schéma complet ; une évolution s'ajoute en nouvelle migration, sans modifier les précédentes. Toujours lister les colonnes dans les `INSERT`.
- Carte : `category` (type : Fonctionnalité, Règle métier, Décision projet, Glossaire), `maturity` (Réflexion, Décidé, Implémenté), `priority`, `stakeholders` (JSON), `scope`, `delivery` (seulement si « Inclus »), `tags` (JSON, thèmes libres normalisés par `tagList()`, pour tous les types ; les agents réutilisent ceux du wiki, `knownTags()`). Les propriétés dépendent du type (`typeProps`, dans `server/worker.js` et `public/app.js`) ; celles qui ne s'appliquent pas restent vides. Sortie d'une pile : wiki, wiki + ticket ou écartée. Un ticket (`ticket_exports`) part d'une fiche (`entry`) « Décidé » : c'est une demande de création, traitée aussitôt par le runner (ou un agent), puis la fiche garde son lien (`entries.external_ticket`). Pas de page Tickets : tout se passe dans la fiche, destination comprise. Une fiche a au plus un ticket. Listes paramétrables dans `arbitr.config.json` (`env.SETTINGS`), validées par `properties()` dans `server/worker.js`.
- Identifiants courts : `entries.ref` (`WIKI-<n>`, attribué par `numberEntries()` à l'entrée dans le wiki, sauf glossaire, jamais changé) et `questions.ref` (`Q-<n>`). Le numéro écrit dans la fiche Markdown (`ref:`) fait foi ; deux fiches au même numéro après une fusion git : la plus petite par id le garde, l'autre est renumérotée.
- Archivage : `proposals.archived_at` et `archive_reason` suivent la version de la fiche ; archiver ou restaurer (`archiveFiche()`, origine de révision `archive` / `restore`) crée une révision au même contenu. Une fiche archivée reste publiée (`entries.wiki=1`) mais n'accepte ni mise à jour, ni ticket, ni vérification. Dans le fichier Markdown : `archivee:` et `motif_archivage:` en en-tête (absents : en vigueur), ligne lisible sous le titre, ignorée à la lecture.
- Commentaires (`comments`) : fil d'une carte (`proposal`) ou d'une fiche (`entry`), par un humain (`author` : `me()`) ou un agent (`agent=1`, outil MCP `add_comment`, sans autorisation), sans révision. Ils remplacent la note d'arbitrage (`proposals.comment`, gardée pour les anciennes versions). Ceux d'une carte rejoignent sa fiche quand elle entre dans le wiki ; ceux d'une fiche sont écrits dans son fichier Markdown (section `## Commentaires`, chaque commentaire marqué `<!-- arbitr-commentaire id=… -->`), fusionnés par identifiant entre postes (pour un même identifiant, le fichier fait foi). Le runner et les tickets reçoivent le fil (`threadOf()`). Journal : onglet Commentaires, et compteur des nouveaux des autres sur l'entrée Journal.
- Question ouverte (`questions`) : pas une carte. Origine (`asked_by` : partie prenante ou « Agent ») et destinataire (`asked_to`), ouverte depuis l'interface, par `open_questions` ou par le runner (`questions` de `report_source_analysis`), sans arbitrage. Une réponse la clôt et crée une source analysée par le runner (cartes proposées). Une source analysée par le runner peut aussi y répondre (`answers` de `report_source_analysis`, colonnes `proposed_*`) : réponse proposée, confirmée ou écartée par un humain (`/api/questions/proposed`) ; confirmée, la question est close avec cette source, sans nouvelle analyse.
- Un seul projet par instance : celui du dépôt, fourni par le CLI (`env.PROJECT`). Les routes et les outils MCP n'ont pas de paramètre `project`.
- Wiki et réflexion : le wiki ne contient que le décidé (« Décidé », « Implémenté », glossaire) ; une fiche « Réflexion » est publiée (`entries.wiki=1`) mais rangée à part : page « En réflexion » (`isReflection` dans `public/app.js`), dossier `docs/arbitr/reflexion/` (`ficheFolder` dans `cli/wiki-files.mjs`), status « en réflexion » dans `read_wiki`, ni ticket ni vérification du code. Une question peut porter sur une fiche (`questions.entry`).
- Données d'un projet : `.arbitr/` (base locale, non versionnée) et `docs/arbitr/*.md` (wiki publié, versionné, fait foi après git). Ce qui doit être vu par toute l'équipe passe par ces fichiers : l'historique d'une fiche se lit dans git (`cli/wiki-history.mjs`, `env.HISTORY`), la référence du ticket exporté est dans l'en-tête (`entries.external_ticket`).

## Travailler

- Node 22.13+ et aucune dépendance.
- `npm test` : build puis tests. À lancer après chaque modification. `scripts/test-env.mjs` monte un projet en mémoire.
- Projet d'essai : `../portail-client`, qui dépend d'arbitr par `file:../arbitr`. Après un changement : `npm run build` ici, puis relancer `npx arbitr` là-bas.

## Conventions

- Pas de consignes d'utilisation dans l'interface (« appuie sur… », « coche… pour… ») : uniquement des états, des données et des actions.
- Interface et textes en français.
- Ne jamais arrêter une instance arbitr qu'on n'a pas lancée soi-même : utiliser un autre port pour tester.
- Ce que rend un agent (références, citations, liens) est recoupé côté serveur avant d'être affiché.
