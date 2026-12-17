# arbitr

Salle d'arbitrage humaine : des agents déposent des sources (transcriptions, documents client) et proposent des cartes ; un humain tranche chaque carte. Les cartes validées forment le wiki du projet et peuvent devenir des tickets ou être vérifiées dans le code.

arbitr est un paquet npm installé dans le dépôt d'un projet (`npx arbitr init`, puis `npx arbitr` ou `npx arbitr mcp` via `.mcp.json`). Le README décrit le fonctionnement côté utilisateur.

Prototype en développement, sans données réelles (jeux de données factices) : ce qui devient obsolète se supprime (code, colonnes par une nouvelle migration, anciens formats lus), sans compatibilité.

## Code

- `server/` : API et MCP, un module par domaine (`cards`, `fiches`, `questions`, `sources`, `source-jobs`, `comments`, `tickets`, `checks`, `ai`, `repo`, `settings`, `feedback`, `party`), plus `jobs` (file des travaux du runner). Un seul projet par base, celui du dépôt (`env.PROJECT` : nom et identifiant, pour l'interface) : ni table `projects` ni colonne `project`, ni paramètre `project` dans les routes et outils MCP. État du runner : table `runner` (une ligne). Pas d'étape de construction.
  - Chaque module déclare ce qu'il expose : `routes` (POST de l'interface), `reads` (GET), `tools` (outils MCP des agents : schéma, description, `run`, `adapt` pour les valeurs paramétrées) et `runnerTools` (appels réservés au runner, hors MCP). `server/index.js` (HTTP) et `server/mcp.js` les réunissent.
  - `server/db.js` : SQLite (`node:sqlite`) et migrations (clés étrangères suspendues pendant une migration, vérifiées avant de la valider ; une requête refuse un nombre d'arguments différent de ses `?`) ; `server/core.js` : erreurs (`Problem`), contrôles des champs, requêtes (`sql`, `rows`, `first`, `db.batch` pour une transaction).
  - `server/instructions.js` : `agentInstructions` (consignes envoyées aux agents à l'initialisation MCP) et `cardRules` (rédaction des cartes et réponses aux questions, commun aux agents et au runner). Une règle sur les cartes s'écrit dans `cardRules`, pas dans un seul des deux.
  - `server/properties.js` : `properties()`, propriétés d'une carte, validées avec les listes de `arbitr.config.json` (`env.SETTINGS`).
- `shared/model.js` : modèle commun (types, propriétés par type, maturités, identifiants). `shared/markdown.js` : markdown léger des textes libres (`markdown()`, aperçu `plainText()`), pour l'interface (`rich()`, `plain()`, `linked()` pour un texte court d'agent, de `base.js`) et le document d'une partie prenante ; tout le reste est échappé. Références `@WIKI-<n>` / `@Q-<n>` : liens vers la fiche ou la question chargée (`refLink()` de `base.js`, panneau latéral), texte si l'identifiant est inconnu ou hors interface ; saisie après « @ » dans les champs de texte (`public/js/mentions.js`) ; règle des agents et du runner : `refRule` (`server/instructions.js`).
- `public/` : interface en JavaScript sans framework, servie telle quelle par `server/index.js`. `app.js` charge les modules de `public/js/`, un par domaine (`review`, `wiki`, `sheet`, `questions`, `sources`, `tickets`, `agents`, `party`, `journal`, `board`, `settings`…).
  - `state.js` : état partagé (`data`, `view`, `selected`, `busy`…), lu directement, modifié par ses setters (`setBusy(true)`). Panneau latéral (`sheet.js`, vues de `sheetViews`) : une fiche (`sheetEntry`) ou une question (`sheetQuestion`, `questionPanel()`). `base.js` : outils et petits composants. `state.js`, `base.js` et `actions.js` n'importent aucun autre module de l'interface : ils sont évalués avant ceux qui s'en servent au chargement.
  - Boutons : chaque module déclare ses actions (`onAction({ clé: (d, t) => … })` pour un attribut `data-clé`, `onAct({ "nom": … })` pour `data-act="nom"`) ; `events.js` répartit les clics. Un bouton porte une seule clé d'action.
  - Au premier niveau d'un module, pas d'appel à un autre module hors `state.js`, `base.js` et `actions.js` (modules en cycle : un nom importé n'est peut-être pas encore initialisé) ; le démarrage est dans `app.js`.
- `cli/` : commandes `arbitr` (init, ui, mcp) et serveur local.
  - `cli/wiki-files.mjs` : synchronisation avec `docs/arbitr/` (fiches, commentaires, questions, index).
  - `cli/server.mjs` : serveur local. Toute modification (POST de l'interface, outil MCP, appel du runner hors lectures et réservations, liste `quiet`) attend la synchronisation avant de répondre : `docs/arbitr/` est à jour dès la réponse. Le suivi du dossier lit ce qui arrive par git ou à la main. `synced_rev` reste nécessaire : il distingue une décision locale pas encore écrite (échec d'écriture, arrêt brutal) d'un fichier revenu en arrière (changement de branche).
  - `cli/wiki-history.mjs` : historique d'une fiche lu dans git (`env.HISTORY`).
  - `cli/runner.mjs` : travaux lancés depuis l'interface, appelés dans le processus de l'interface (`runnerTools`, pas de MCP) : une boucle réserve le prochain travail (`claim_next_job`) et le traite selon sa sorte (vérification du code, commentaire IA d'une carte, hypothèse IA d'une question, source déposée : transcription d'un PDF, lecture d'un lien, cartes proposées ; création de tickets), avec `claude -p` et des outils strictement limités.
  - `cli/feedback.mjs` : retours sur arbitr (outil MCP `report_arbitr_feedback`, bouton « Retour »), publiés en issues dans le dépôt de `package.json` (`bugs`) avec `gh`, sinon par un lien pré-rempli.
- `drizzle/` : migrations SQL numérotées, séparées par `--> statement-breakpoint`, appliquées au démarrage. `0000_schema.sql` est le schéma de départ ; une évolution s'ajoute en nouvelle migration, sans modifier les précédentes. Toujours lister les colonnes dans les `INSERT`.

## Modèle

- **Carte** (`proposals`) : `category` (Fonctionnalité, Règle métier, Décision projet, Glossaire), `maturity` (Réflexion, Décidé, Implémenté), `priority`, `stakeholders` (JSON), `scope`, `delivery` (seulement si « Inclus »), `tags` (JSON, normalisés par `tagList()`, réutilisés du wiki par les agents : `knownTags()`). Les propriétés dépendent du type (`typeProps`, dans `shared/model.js`) ; les autres restent vides.
- **Sortie d'une carte** (`outcome` de `/api/review`) : `wiki`, `ticket` (wiki + ticket), `rejected` ou `pending` (brouillon). `/api/review/batch` (interface seulement) : `wiki` ou `rejected` pour plusieurs cartes, chacune par `review()`, celles refusées laissées (`skipped`). Validée, elle devient une fiche ou la révision suivante de la fiche qu'elle cible (`target`, `base_rev`). De même `/api/checks/batch` et `/api/ai/batch` (`ids`, `requestEach()` de `server/jobs.js`) demandent vérifications du code et commentaires IA ; dans l'interface, ces lots forment la section « Actions groupées » d'une pile (`bulkKinds`, `public/js/review.js`), sur les cartes affichées : onglet, recherche et sous-pile (regroupement par type ou par tag, `deckItems()`, choix gardé dans le navigateur).
- **Fiche** (`entries`) : sa version courante est une carte (`entries.proposal`), chaque version une révision (`revisions`, origine `arbitrage`, `wiki`, `direct`, `repo`, `archive`, `restore`).
- **Wiki et réflexion** : le wiki ne contient que le décidé (« Décidé », « Implémenté », glossaire). Une fiche « Réflexion » est publiée (`entries.wiki=1`) mais rangée à part : page « En réflexion » (`isReflection`), dossier `docs/arbitr/reflexion/` (`ficheFolder`), status « en réflexion » dans `read_wiki`. Ni ticket ni vérification du code.
- **Archivage** : `proposals.archived_at` et `archive_reason` suivent la version de la fiche ; archiver ou restaurer (`archiveFiche()`) crée une révision au même contenu. Une fiche archivée reste publiée mais n'accepte ni mise à jour, ni ticket, ni vérification.
- **Identifiants** : `WIKI-<n>` (`entries.ref`, attribué par `numberEntries()` à l'entrée dans le wiki, sauf glossaire) et `Q-<n>` (`questions.ref`, `numberQuestions()`). Le numéro écrit dans le fichier fait foi ; deux numéros identiques après une fusion git : la plus petite par id le garde, l'autre est renumérotée.
- **Source** (`sources`) : document déposé (texte au-delà de 128 Kio dans `transcript_parts`), éventuellement document clé. Les agents la lisent avec `list_sources` et `read_source` (par tranches).
- **Travaux du runner** (`jobs`, `server/jobs.js`) : une ligne par travail demandé, réservé ou en échec (`kind` : `check`, `review`, `hypothesis`, `source`, `ticket` ; `target` : carte, question, dépôt de source ou ticket ; `claim`, `claim_until`, `error`). Le résultat s'écrit dans la table du domaine ; des déclencheurs (migration 0019) créent le travail d'un dépôt ou d'un ticket et le retirent quand le résultat est écrit ou la cible supprimée. Chaque domaine déclare sa sorte (`jobKind` : ce que reçoit le runner, durée de réservation) ; `claim_next_job`, `renew_job` et `fail_job` sont communs. L'interface lit `jobs` dans l'état (`withJobs()`).
- **Analyses** (vérification du code : `code_status`, `code_comment`, `checked_at` ; commentaire IA : `ai_review`, `ai_at`) : portées par la carte, demande dans `jobs` ; une relance garde le résultat précédent jusqu'au nouveau. Une nouvelle version de fiche reprend celles de la précédente (déclencheur `entries_keep_analyses`, migration 0021) ; si le titre, le contenu ou le type ont changé, `code_rev` / `ai_rev` gardent la révision analysée (NULL : porte sur cette version). Écrites dans le fichier de la fiche (`## Analyses`), fusionnées entre postes par `newerAnalysis()` (`shared/model.js`), opération `analysis` de `server/repo.js`.
- **Ticket** (`ticket_exports`) : part d'une fiche « Décidé », une au plus par fiche. C'est une demande de création, traitée aussitôt par le runner (ou un agent) ; la fiche garde ensuite son lien (`entries.external_ticket`). Pas de page Tickets : tout se passe dans la fiche, destination comprise.
- **Commentaires** (`comments`) : fil d'une carte (`proposal`) ou d'une fiche (`entry`), par un humain (`author` : `me()`) ou un agent (`agent=1`, `add_comment`), sans révision. Ceux d'une carte rejoignent sa fiche quand elle entre dans le wiki. Le runner et les tickets reçoivent le fil (`threadOf()`).
- **Question** (`questions`) : pas une carte, pas d'arbitrage. Tags (`tags`, même vocabulaire que les cartes : `knownTags()` réunit fiches publiées et questions hors sans suite), modifiables dans tout état (`/api/questions/tags`). Origine (`asked_by` : partie prenante ou « Agent »), destinataire (`asked_to`), fiche concernée facultative (`entry`). Ouverte depuis l'interface, par `open_questions` ou par le runner. Une réponse la clôt et crée une source, analysée par le runner. Une source peut aussi proposer une réponse (`answers` de `submit_proposals` ou de `report_source_analysis`, `proposeAnswers()`, colonnes `proposed_*`), confirmée ou écartée par un humain. Décider ou archiver une fiche classe sans suite les questions choisies (`drop_questions`, `droppedQuestions()`) ; une fiche archivée ne reçoit plus de question.
- **Document d'une partie prenante** (`server/party.js`) : ce qui attend sa décision (`partyItems()`, `shared/model.js`, commun à la vue Partie prenante) : questions ouvertes qui lui sont posées et fiches en réflexion qui la concernent, ou les points choisis (`items` : Q-<n>, WIKI-<n> ; une question emporte sa fiche), sans rien d'interne : `html` à coller, `page` téléchargée avec un champ de réponse par point (sauvegarde dans le navigateur du client, script inclus), `markdown` (agents). Construit à la demande, jamais enregistré ; les cases cochées de la vue restent en mémoire de l'interface. La page produit un fichier de réponses (`server/answer-file.js` : en-tête `answersHeading()`, une section `## Q-<n> · titre` par point) ; au dépôt d'une source, `fileAnswers()` le reconnaît et propose ses réponses telles quelles, prioritaires sur celles d'un agent ou du runner. Sa réponse revient comme une source ; un extrait qui cite des identifiants (`citedRefs()`) doit citer celui de la question d'une réponse proposée ou de la fiche d'une révision (`citesOwnRef()`).

## Partagé ou local

- `docs/arbitr/` (versionné, fait foi après git) : ce que toute l'équipe doit voir.
  - Fiches, une par fichier ; dossier `reflexion/` pour les fiches en réflexion. En-tête : `ref`, `revision`, propriétés, `archivee` / `motif_archivage`, `ticket`. Lignes lisibles sous le titre (archivée, en réflexion), ignorées à la lecture. Une retouche à la main devient une carte « Modifiée dans le dépôt ».
  - Analyses d'une fiche (vérification du code, commentaire IA), section `## Analyses` avant les commentaires, marqueur `<!-- arbitr-analyse … -->` ; hors contenu (pas de retouche à arbitrer).
  - Commentaires d'une fiche, à la fin de son fichier (`## Commentaires`, marqueur `<!-- arbitr-commentaire id=… -->`), fusionnés par identifiant entre postes.
  - Questions, une par fichier dans `questions/` (`renderQuestion()` / `parseQuestion()`), révision suivie par `questions.synced_rev`. Le fichier fait foi sans arbitrage, sauf révision locale pas encore écrite.
  - Index `README.md` du wiki, de `reflexion/` et de `questions/`.
- `.arbitr/` (base locale, non versionnée) : le travail d'arbitrage de chacun. Sources, cartes à trancher ou écartées, tickets pas encore exportés, analyses des cartes pas encore validées, hypothèses IA, réponses proposées, journal.

## Travailler

- Node 22.13+ et aucune dépendance.
- `npm test` : tests. À lancer après chaque modification. `scripts/test-env.mjs` monte un projet en mémoire.
- Projet d'essai : `../portail-client`, qui dépend d'arbitr par `file:../arbitr`. Pour voir un changement sans toucher à l'instance de l'utilisateur : skill `essai-portail-client` (copie du projet, autre port). Pour l'utilisateur : relancer `npx arbitr` là-bas (le paquet est un lien vers ce dossier : la branche courante d'arbitr est celle qui tourne).

## Ajouter ou modifier une fonctionnalité

Passer en revue, et dire dans le compte rendu ce qui ne s'applique pas :

- **Serveur** : route API et outil MCP (schéma, description), déclarés dans le module du domaine ; mêmes contrôles des deux côtés. Un appel réservé au runner va dans `runnerTools`, pas dans les outils MCP.
- **Agents** : `agentInstructions`, `cardRules`, prompts du runner (`cli/runner.mjs`) ; un agent MCP et le runner doivent pouvoir faire la même chose.
- **États** : fiche en réflexion, archivée, glossaire (sans maturité ni identifiant), carte de mise à jour (`target`) ou retouche du dépôt (`origin` `repo`) ; question ouverte, répondue, sans suite.
- **Partage** : partagé par git (`cli/wiki-files.mjs`, format lisible, fusion entre postes) ou local à `.arbitr/` ; le dire dans le README.
- **Interface** : vues concernées (arbitrage, wiki, réflexion, questions, partie prenante, journal), raccourcis clavier, boutons proposés seulement quand l'action est permise.
- **Données** : nouvelle migration ; ce qui devient obsolète se supprime.
- **Recoupement** : ce que rend un agent (références, citations, liens) est vérifié côté serveur.
- **Documentation** : README (fonctionnement), CLAUDE.md (modèle, emplacements), consignes des agents.
- **Tests** : le cas nominal, les refus et les états ci-dessus.

## Conventions

- Pas de consignes d'utilisation dans l'interface (« appuie sur… », « coche… pour… ») : uniquement des états, des données et des actions.
- Interface et textes en français.
- Ne jamais arrêter une instance arbitr qu'on n'a pas lancée soi-même : utiliser un autre port pour tester.
- Ce que rend un agent (références, citations, liens) est recoupé côté serveur avant d'être affiché.
