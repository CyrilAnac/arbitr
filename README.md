# arbitr

Salle d’arbitrage installée dans le dépôt d’un projet. Les agents y déposent les informations tirées des réunions et des documents client, un humain tranche chaque carte, et les décisions validées sont publiées en Markdown à côté du code. Interface en français, base SQLite locale, serveur MCP pour n’importe quel agent.

## Installer arbitr dans un projet

Prérequis :

- Node.js 22.13+ ;
- [Claude Code](https://claude.com/claude-code), installé et connecté sur la machine qui lance `npx arbitr`, pour les travaux lancés depuis l’interface : vérification du code, commentaire IA et export en un clic. Le reste d’arbitr (arbitrage, wiki, serveur MCP) fonctionne sans.

```
npm install --save-dev arbitr   # prototype : npm install --save-dev ../arbitr
npx arbitr init
```

`init` crée :

- `arbitr.config.json` : nom du projet, dossier du wiki, port et agent ;
- `.arbitr/` : la base locale, ajoutée au `.gitignore` ;
- `docs/arbitr/` : le wiki publié ;
- l’entrée `arbitr` dans `.mcp.json` ;
- une section dans `AGENTS.md` ou `CLAUDE.md` (qui importe alors `AGENTS.md`).

La commande ne remplace aucun contenu existant et peut être relancée. Un projet qui n’est pas en JavaScript n’a besoin que de Node.js.

## Lancer arbitr

- `npx arbitr` ouvre l’interface (`--no-open` pour ne pas lancer le navigateur).
- `npx arbitr mcp` est le serveur MCP de l’agent. Un agent qui lit `.mcp.json`, comme Claude Code, le démarre à l’ouverture du projet, et l’interface démarre avec lui.

Le serveur local lance aussi le runner, qui exécute les travaux demandés depuis l’interface avec l’agent configuré. Au démarrage, il vérifie que la commande répond (`claude --version`). Sinon, l’en-tête de l’interface indique « Agent indisponible » avec la raison, les actions qui dépendent de l’agent sont désactivées, et le runner refait le test toutes les 30 secondes. Une connexion manquante (`claude` installé mais pas connecté) ne se voit qu’au premier travail, dont l’échec affiche la réponse de l’agent.

Une seule interface tourne par dépôt : un second lancement réutilise la première. Seul le processus qui sert l’interface écrit dans la base : si elle est déjà ouverte, `npx arbitr mcp` lui transmet les appels de l’agent, et reprend la main si elle s’arrête. Si `.arbitr/` est supprimé ou recréé pendant que l’interface tourne, elle rouvre la base et relit le wiki depuis `docs/arbitr/`. Le port vient de la configuration (4173 par défaut) ; s’il est pris par autre chose, arbitr prend le suivant.

## Travailler avec l’agent

À la connexion, le serveur MCP transmet à l’agent les consignes d’arbitr : format des cartes, citations, catégories, révision d’une fiche, vérification du code et export des tickets. Dans un dépôt, le projet est implicite. Outils : `read_wiki`, `submit_proposals`, `list_pending_code_checks`, `report_code_check`, `list_ready_tickets`, `claim_ticket_export`, `confirm_ticket_export`, ainsi que `claim_next_code_check`, `renew_code_check`, `fail_code_check` et `report_runner_agent` pour le runner.

Exemple : « Ajoute à arbitr le compte rendu de l’atelier d’hier. » L’agent propose une carte par information utile, chacune avec une citation exacte du document. Les cartes arrivent dans un nouveau paquet de la salle d’arbitrage.

## Arbitrer

Chaque source forme un paquet. Dans un paquet, les cartes s’empilent ; les flèches du clavier passent d’une carte à l’autre. Pour chaque carte : vérifier l’extrait, modifier si besoin le contenu et la catégorie, choisir la version, le périmètre et les destinations, puis valider ou écarter. « Enregistrer » garde un brouillon.

- **Wiki du projet** : la carte devient une fiche, ou une nouvelle révision d’une fiche existante.
- **Préparer un ticket** : la carte rejoint « Tickets à exporter », indépendamment du wiki.

Depuis le wiki, une fiche peut être révisée ; la version publiée reste en place pendant l’arbitrage.

## Le wiki dans le dépôt

Le travail d’arbitrage (sources, cartes, brouillons, vérifications) reste dans `.arbitr/`, qui n’est pas versionné. Les fiches validées vivent dans `docs/arbitr/`, une par fichier Markdown, avec leur citation et un index `README.md`. Ce dossier fait foi pour le wiki publié : il se partage par git, et les agents le lisent comme le reste du code. On committe ces fichiers quand on le souhaite, par exemple avec la modification de code qui les concerne.

arbitr suit ce dossier tant que l’interface est ouverte, et le relit à chaque démarrage :

- **Validation dans arbitr** : la fiche est écrite, avec sa nouvelle révision (`revision` dans l’en-tête).
- **Fiche reçue par git** (clone, `git pull`, changement de branche) : une fiche inconnue ou une révision plus récente devient la version publiée, telle quelle. Elle a déjà été arbitrée ailleurs. Une fiche absente de la branche n’est plus publiée.
- **Retouche à la main** (même révision, texte différent) : elle devient une carte « Modifiée dans le dépôt », dans le paquet de sa source, en regard de la fiche publiée. Validée, elle devient la révision suivante ; écartée, le fichier reprend la version publiée. Défaite avant d’être tranchée, la carte disparaît.
- **Conflit** : si le dépôt reçoit une révision plus récente qu’une validation locale pas encore committée, la version du dépôt l’emporte. Deux révisions committées en parallèle donnent un conflit git sur le fichier, comme pour du code.

arbitr ne supprime jamais un fichier qu’il ne connaît pas. Les autres fichiers du dossier (notes de l’équipe, par exemple) ne sont pas touchés.

## Documents clés et commentaire IA

Une source peut être marquée **document clé** : devis, cahier des charges, contrat… L’agent la dépose ainsi (« dépose le devis comme document clé »), avec ou sans propositions, ou on la marque depuis sa fenêtre dans « Sources ». Les documents clés sont regroupés en tête de cette vue.

Sur une carte, la section **Commentaire IA** lance l’agent configuré (`claude -p`), comme la vérification du code. Il travaille dans un dossier temporaire qui ne contient que le wiki publié et les documents clés, en lecture seule, sans réseau ni accès au code. Il reçoit aussi le résultat de la vérification du code, si elle a été faite. Il rend :

- une recommandation (« Valider », « À préciser », « Écarter » ou « Sans avis ») et un avis argumenté ;
- les fiches du wiki liées à la carte (confirme, complète, contredit, doublon) ;
- ce qu’en disent les documents clés, avec des citations exactes.

arbitr recoupe la réponse : une fiche ou un document inconnus sont retirés, une citation absente du document est effacée. Le commentaire n’est jamais une décision : la carte reste à trancher.

## Vérifier le code

Le bouton « Vérifier dans le code » d’une carte lance l’agent configuré (`"agent": "claude"`, option `"model"`) en mode non interactif dans le dépôt, avec les seuls outils Read, Grep et Glob. Le constat s’affiche sur la carte pendant l’arbitrage : « Pas implémenté », « Partiellement », « Déjà fait » ou « Écart », avec les fichiers concernés et la révision examinée. « Relancer » recommence la vérification. La vue « Vérifications du code » regroupe les demandes et les retours.

## Transférer les tickets

La destination des tickets est fixée une fois pour le projet, dans `arbitr.config.json`, et partagée par l’équipe avec le reste du dépôt :

```json
"tickets": {
  "tool": "GitHub Issues",
  "target": "acme/portail-client",
  "instructions": "Label « métier ». Le titre commence par le module concerné."
}
```

Tant qu’elle n’est pas configurée, l’agent ne peut pas exporter : il demande où envoyer les tickets, en proposant les issues du dépôt git d’origine s’il est sur GitHub ou GitLab, vérifie qu’il y a accès, puis l’enregistre (`set_ticket_destination`). On peut aussi l’écrire à la main. Arbitrer une carte vers un ticket reste possible sans destination ; le ticket attend dans « Tickets à exporter ».

### Export en un clic

Le bouton « Exporter » d’un ticket (ou « Tout exporter ») le met en file. Le serveur arbitr local lance alors l’agent configuré (`claude -p`) dans le dépôt, avec la destination, ses consignes et le marqueur du ticket. L’agent cherche d’abord le marqueur dans la destination pour ne pas créer de doublon, puis crée le ticket. arbitr enregistre la référence et le lien. En cas d’échec, la raison s’affiche sur le ticket, avec « Relancer ».

L’agent n’a accès qu’aux outils de la destination :

- **GitHub Issues** : `gh issue list/view/create`, `gh search issues`, `gh label list`, avec l’authentification `gh` de la machine. arbitr relit ensuite le ticket avec `gh` pour vérifier qu’il porte le marqueur.
- **GitLab Issues** : la même chose avec `glab`.
- **Autre outil** : les outils listés dans `tickets.agentTools`, par exemple `["mcp__linear"]` pour un serveur MCP Linear configuré dans Claude Code, ou `["Bash(jira issue create *)", "Bash(jira issue list *)"]`. Sans eux, l’export échoue sans lancer l’agent.

### Export par l’agent

Avec un agent connecté à arbitr et au connecteur de l’outil : « Exporte les tickets prêts. » L’agent réserve chaque ticket, cherche son marqueur stable (`Arbitr:ID`) dans la destination, le crée si besoin en suivant les consignes, puis enregistre la référence et le lien dans arbitr. Les réservations expirent après 15 minutes.

Pour un transfert manuel, ouvrir « Tickets à exporter », copier le contenu, créer le ticket puis saisir sa référence. L’historique conserve le contenu validé au moment de la demande d’export.

## Développement

L’interface se trouve dans `public/`, le serveur dans `server/`, les migrations SQL dans `drizzle/` et la commande `arbitr` dans `bin/` et `cli/`. `npm run build` assemble le serveur et ses assets dans `dist/`. `npm test` construit le projet et teste les flux avec SQLite en mémoire.

Pour essayer une modification, lancer `npx arbitr` dans un dépôt qui installe ce dossier (`npm install --save-dev ../arbitr`), par exemple le projet d’essai `portail-client`, après `npm run build`.

Le schéma de la base est dans une seule migration, `drizzle/0000_schema.sql`. Les évolutions suivantes s’ajoutent en nouvelles migrations numérotées. Une base `.arbitr/` créée par une version antérieure au schéma actuel est refusée avec un message : arrêter les processus arbitr du dépôt (interface et serveur MCP de l’agent), puis supprimer le dossier ; le wiki publié est relu depuis `docs/arbitr/`.
