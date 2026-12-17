# arbitr

Salle d’arbitrage installée dans le dépôt d’un projet. Les agents y déposent les informations tirées des réunions et des documents client, un humain tranche chaque carte, et les décisions validées sont publiées en Markdown à côté du code. Interface en français, base SQLite locale, serveur MCP pour n’importe quel agent.

## Installer arbitr dans un projet

Prérequis :

- Node.js 22.13+ ;
- [Claude Code](https://claude.com/claude-code), installé et connecté sur la machine qui lance `npx arbitr`, pour les travaux lancés depuis l’interface : vérification du code, commentaire IA et correction proposée d’une carte, hypothèse IA d’une question, transcription d’un PDF, lecture d’un lien et cartes proposées pour une source déposée, export de ticket en un clic. Le reste d’arbitr (arbitrage, wiki, serveur MCP) fonctionne sans.

arbitr n’est pas publié sur npm : il s’installe depuis GitHub, dans le projet ou sur la machine.

```
npm install --save-dev github:CyrilAnac/arbitr   # dans un projet JavaScript, puis npx arbitr …
npm install -g github:CyrilAnac/arbitr           # sur la machine, puis arbitr … (projet dans un autre langage)
npx arbitr init                                  # ou arbitr init
```

Pour une équipe, viser un commit ou un tag (`github:CyrilAnac/arbitr#<commit>`) donne la même version à tous. Mettre à jour : relancer la même commande, puis relancer l’interface et les sessions des agents (un processus garde le code avec lequel il a démarré).

`init` crée :

- `arbitr.config.json` : nom du projet, dossier du wiki, port et agent ;
- `.arbitr/` : la base locale, ajoutée au `.gitignore` ;
- `docs/arbitr/` : le wiki publié ;
- l’entrée `arbitr` dans `.mcp.json` (`npx arbitr mcp` si arbitr est dans les dépendances du projet, sinon `arbitr mcp`) ; à versionner pour que l’agent de chaque développeur ait les outils d’arbitr ;
- une section dans `AGENTS.md` ou `CLAUDE.md` (qui importe alors `AGENTS.md`).

La commande ne remplace aucun contenu existant et peut être relancée. Un projet qui n’est pas en JavaScript n’a besoin que de Node.js.

Lire le wiki ne demande pas arbitr : `docs/arbitr/` est du Markdown versionné, lisible dans le dépôt et par les agents. arbitr sert à arbitrer : chaque poste a sa propre base (`.arbitr/`), et ce qu’il valide arrive aux autres par git.

## Lancer arbitr

- `npx arbitr` ouvre l’interface (`--no-open` pour ne pas lancer le navigateur).
- `npx arbitr mcp` est le serveur MCP de l’agent. Un agent qui lit `.mcp.json`, comme Claude Code, le démarre à l’ouverture du projet ; il ne démarre pas l’interface.

Le serveur local lance aussi le runner, qui exécute les travaux demandés depuis l’interface avec l’agent configuré. Au démarrage, il vérifie que la commande répond (`claude --version`). Sinon, l’en-tête de l’interface indique « Agent indisponible » avec la raison, les actions qui dépendent de l’agent sont désactivées, et le runner refait le test toutes les 30 secondes. Une connexion manquante (`claude` installé mais pas connecté) ne se voit qu’au premier travail, dont l’échec affiche la réponse de l’agent.

Une seule interface tourne par dépôt : un second lancement réutilise la première. Si l’interface est ouverte, `npx arbitr mcp` lui transmet les appels de l’agent ; sinon il les traite lui-même et relit `docs/arbitr/` avant chaque appel. Sans interface, le runner ne tourne pas : les travaux demandés attendent son ouverture. Si `.arbitr/` est supprimé ou recréé pendant que l’interface tourne, elle rouvre la base et relit le wiki depuis `docs/arbitr/`. Le port vient de la configuration (4173 par défaut) ; s’il est pris par autre chose, arbitr prend le suivant.

## Travailler avec l’agent

À la connexion, le serveur MCP transmet à l’agent les consignes d’arbitr : format des cartes, citations, catégories, révision d’une fiche, questions, commentaires, vérification du code et export des tickets. Les règles de rédaction des cartes sont les mêmes pour l’agent et pour le runner. Dans un dépôt, le projet est implicite. Outils :

- wiki et cartes : `read_wiki`, `submit_proposals` (cartes et réponses aux questions ouvertes), `add_comment` ;
- sources : `list_sources`, `read_source` (texte par tranches), `set_key_document`, `set_source_sharing` ;
- questions : `open_questions`, `list_questions`, `party_document` (document pour une partie prenante) ;
- vérification du code : `list_pending_code_checks`, `report_code_check` ;
- tickets : `list_ready_tickets`, `set_ticket_destination`, `claim_ticket_export`, `confirm_ticket_export` ;
- retours sur arbitr : `report_arbitr_feedback`.

Le runner n'utilise pas le serveur MCP : il tourne dans le processus qui sert l'interface et appelle arbitr directement, pour réserver ses travaux et en rendre le résultat.

Exemple : « Ajoute à arbitr le compte rendu de l’atelier d’hier. » L’agent propose une carte par information utile, chacune avec une citation exacte du document et ses propriétés quand la source les indique. Les cartes arrivent dans une nouvelle pile du backlog.

L’agent dépose le document entier et préfère proposer une carte de trop qu’en oublier une : l’arbitrage fait le tri. Quand une carte repose sur un passage peut-être mal transcrit (nom propre, chiffre, terme métier déformé), il la propose quand même avec la lecture la plus probable, et décrit le doute (`doubt` de `submit_proposals`) : il s’affiche en commentaire de l’agent sur la carte. Le runner fait de même quand il analyse une source déposée depuis l’interface.

## Ajouter une source depuis l’interface

Dans **Sources**, « Ajouter une source » reçoit un fichier, un texte collé ou un lien. Un fichier peut aussi être glissé sur la vue. Formats acceptés : texte, Markdown, sous-titres (`.vtt`, `.srt`), Word (`.docx`) et PDF. On choisit le titre, la catégorie, et si la source est un document clé ou doit donner des cartes.

« Partage dans le dépôt » choisit ce qui en est écrit dans `docs/arbitr/sources/` : texte entier, extraits ou locale (voir **Le wiki dans le dépôt**) ; sans choix, il suit « Document clé » et « Proposer des cartes ». Il se change ensuite depuis la fenêtre de la source, qui indique aussi qui l’a déposée, quand des cartes en ont été proposées, et combien de passages sont dans le dépôt. Le texte d’un fichier texte ou `.docx` est lu dans le navigateur et devient tout de suite une source. Un PDF est transcrit par le runner, dix pages à la fois ; les citations des cartes sont ensuite comparées à cette transcription. Un lien seul (Notion, Google Docs, page web) est lu par le runner, qui reprend le titre de la page si aucun n’est donné ; avec un fichier ou un texte, le lien est celui de la source originale. Le runner ne reçoit que les outils de lecture du site : `notion-fetch` du connecteur Notion, la lecture de Google Docs et Drive, ou pour un autre site la lecture web limitée à son domaine. Une page Notion ou Google demande que le connecteur soit actif dans Claude Code sur la machine du runner (`claude mcp list`). Avec « Proposer des cartes », le runner lit la source et le wiki publié, puis propose des cartes selon les mêmes règles que les agents. Elles passent par les contrôles de `submit_proposals` : une citation introuvable est renvoyée une fois à l’agent pour correction. Les cartes arrivent ensuite dans le backlog. Le runner ouvre aussi les questions que la source laisse en suspens, s’il ne les trouve pas déjà parmi les questions du projet. Si la source répond à une question ouverte, il relève la réponse et l’extrait qui la contient (recoupé par le serveur) : la question affiche « Réponse trouvée », à confirmer, à reprendre dans la réponse ou à écarter. Confirmée, elle clôt la question avec cette source, sans nouvelle analyse. Un agent qui dépose un document fait de même : il joint à `submit_proposals` les réponses qu’il y trouve (`answers`), avec leur extrait, même sans carte. Si la source tranche une fiche en réflexion, le runner en propose la révision en « Décidé » plutôt qu’une nouvelle carte ; les agents suivent la même règle. Une source déjà enregistrée peut être analysée de nouveau depuis sa fenêtre.

Tant que le travail n’est pas terminé, la source apparaît sous « En cours », avec son état (en attente, transcription ou analyse en cours, échec). Un travail en échec peut être relancé, et un travail qui n’est pas en cours peut être retiré.

## Propriétés d’une carte

- **Type** :
  - **Fonctionnalité** : ce que l’utilisateur peut faire, un parcours ;
  - **Règle métier** : une contrainte, un calcul, une condition ;
  - **Décision projet** : technique, organisation, planning, contrat ;
  - **Glossaire** : ce que veut dire un terme dans le projet.

Un point qui reste à éclaircir n’est pas une carte : c’est une question ouverte (voir **Questions**).

Chaque fiche du wiki a un identifiant court, `WIKI-<n>`, sauf au glossaire où le terme suffit ; chaque question a un `Q-<n>`. L’identifiant est attribué à l’entrée dans le wiki et ne change plus, même si la fiche change de type ou sort du wiki. Il se cite dans les échanges, les tickets et les commits, se recherche dans l’interface et dans `read_wiki`, et désigne une fiche à mettre à jour dans `submit_proposals` (`target`). Si deux personnes publient en parallèle et obtiennent le même numéro, la synchronisation qui suit la fusion git renumérote l’une des deux fiches, la même sur chaque poste.

Une fiche qui n’est plus en vigueur s’**archive** depuis sa fenêtre, avec un motif facultatif ; elle se **restaure** de la même façon. Archiver crée une révision : la fiche garde son identifiant et son historique, quitte les vues et l’onglet « En vigueur » du wiki pour l’onglet « Archivées », et ne reçoit plus de mise à jour, de ticket ni de vérification du code (une mise à jour en attente est écartée). Son fichier reste dans `docs/arbitr/`, avec `archivee` et `motif_archivage` en en-tête, une ligne « Fiche archivée le … » sous le titre, et une section « Archivées » dans l’index. `read_wiki` la renvoie toujours, après les fiches en vigueur, avec `status: "archivée"` : un agent qui retombe sur le sujet signale qu’il a déjà été traité, au lieu de l’appliquer.

Une fiche archivée et une question classée sans suite se **suppriment** depuis leur panneau, après confirmation : c’est définitif. La fiche part avec ses versions, ses commentaires, ses analyses et son ticket ; ses questions restent, sans fiche. Leur fichier quitte `docs/arbitr/` et, s’il revient (changement de branche, git), il est retiré à nouveau au lieu d’être relu ; la liste des éléments supprimés reste dans `.arbitr/`. Chez un collègue qui récupère la suppression par git, la fiche quitte le wiki et la question disparaît. Seul un humain supprime : aucun outil MCP ne le fait.

Les propriétés dépendent du type : maturité pour les fonctionnalités, règles métier et décisions projet ; périmètre, livraison et jalon pour les fonctionnalités et règles métier ; priorité et parties prenantes pour tous sauf le glossaire. Les autres restent vides, et ne s’écrivent pas dans le fichier de la fiche. Les vues Maturité et Livraison, et la page Évolutions, ne montrent que les cartes concernées.

- **Maturité** : réflexion, décidé, implémenté. Un ticket se crée depuis une fiche « Décidé ».
- **Priorité** : P1, P2, P3 par défaut.
- **Parties prenantes** : une ou plusieurs.
- **Périmètre** : inclus (au devis, facturé) ou évolution (demande d’évolution de la plateforme, pas encore facturée). Sans indication explicite, une carte est une évolution. Pour une carte ou une fiche « Réflexion », le périmètre ne compte pas : il est masqué, et se choisit en la décidant.
- **Livraison** : V1, V2, V3 par défaut, seulement pour un périmètre inclus.
- **Jalon** : à préciser, puis V1, V2, V3 par défaut, seulement pour une évolution. Les jalons se paramètrent à part des livraisons.
- **Tags** : thèmes libres (module, domaine, parcours : « paiement », « espace client »), pour tous les types, glossaire compris. Ils regroupent les fiches d’un même sujet, quel que soit leur type. Écrits en minuscules, sans « # », dix au plus par carte.

L’agent propose les tags de chaque carte, en reprenant d’abord ceux du wiki : le schéma de `submit_proposals` et l’analyse d’une source par le runner lui donnent la liste des tags déjà utilisés. L’arbitre les ajuste avant de trancher. Sur une fiche publiée, les tags se changent directement dans sa fenêtre, ce qui crée une révision. Le tableau du wiki les affiche, se filtre par tag (liste ou clic sur un tag), et la recherche les inclut. Dans le fichier de la fiche, ils s’écrivent en en-tête (`tags: ["paiement","relances"]`), seulement s’il y en a ; `read_wiki` les renvoie et accepte `tag` pour ne rendre que les fiches d’un thème.

Les questions portent aussi des tags, du même vocabulaire : proposés par l’agent (`open_questions`) ou par le runner, saisis à la création d’une question, et modifiables ensuite dans la question, ouverte, répondue ou sans suite, sans changer ce qu’elle demande. Les tags suggérés réunissent ceux des fiches publiées et des questions (hors sans suite). La page Questions se filtre par tag ; `list_questions` les renvoie ; le fichier de la question les porte en en-tête, comme une fiche.

Les priorités, livraisons, jalons des évolutions, parties prenantes et catégories de sources se règlent dans **Paramètres**. Leur ordre se change par glisser-déposer. Elles sont enregistrées dans `arbitr.config.json` (`priorities`, `deliveries`, `milestones`, `stakeholders`, `sourceKinds`) et partagées avec l’équipe par git. Une valeur retirée des paramètres reste sur les cartes qui la portent. Le schéma de `submit_proposals` propose aux agents les valeurs des paramètres, et le serveur refuse les autres.

La **version en cours** du projet est l’une des livraisons. Elle s’affiche sous le nom du projet, où elle se change, et est enregistrée dans `arbitr.config.json` (`currentDelivery`).

## Questions

**Questions** regroupe les points à éclaircir. Une question a une origine (qui la pose : une partie prenante ou l’agent) et un destinataire (à qui elle est posée : une partie prenante), un contexte et éventuellement une priorité. Elle s’ouvre depuis la page, ou par un agent avec `open_questions` : elle arrive alors directement, sans arbitrage, avec l’origine « Agent ». Une question déjà ouverte avec le même texte n’est pas reposée.

Les questions ouvertes forment une pile par destinataire, comme les piles d’arbitrage, avec ce qu’elles contiennent de questions prioritaires, de réponses trouvées et d’hypothèses IA ; en dessous, la liste compacte des questions de la sélection, une ligne chacune. Origine, destinataire, tag et recherche filtrent les piles et la liste. Une pile s’ouvre sur une question à la fois, avec son contexte et l’extrait de la source qui l’a soulevée. Une ligne de la liste, ouverte, répondue ou sans suite, ouvre la question dans le panneau latéral. Une réponse clôt la question et devient une source (« Réponse à Q-3 – … », masquée par défaut dans Sources) ; le runner en propose des cartes, qui arrivent dans le backlog. « Hypothèse IA » demande au runner une idée de réponse tirée du wiki, des documents clés et des réponses déjà données : « Fondée » si le projet dit la réponse, « Probable » si elle s’en déduit, « Sans hypothèse » si rien de pertinent ne permet de répondre. Les fiches et citations sur lesquelles elle s’appuie sont recoupées par le serveur. La réponse proposée peut être reprise dans la réponse, puis modifiée. Une question peut aussi être classée sans suite, puis rouverte. Les agents lisent les questions et leurs réponses avec `list_questions`. Les questions sont partagées avec l’équipe par git, dans `docs/arbitr/questions/` (voir **Le wiki dans le dépôt**).

## Arbitrer

**Arbitrage** montre le backlog : une pile par source qui a encore des cartes à trancher. Dans une pile, les cartes s’empilent ; les flèches du clavier passent d’une carte à l’autre. Pour chaque carte : vérifier l’extrait, modifier si besoin le contenu et le type, régler les propriétés, puis choisir la sortie. « Enregistrer » garde un brouillon. Une pile peut se regrouper **par type** ou **par tag** en sous-piles (choix gardé dans le navigateur) : on tranche alors une sous-pile à la fois, et la suivante s’ouvre quand elle est vide. Une carte à plusieurs tags est dans la sous-pile de chacun ; celles sans tag forment « Sans tag ». Les **actions groupées**, repliées par défaut derrière le bouton du même nom, portent sur les cartes affichées de la pile (onglet, sous-pile et recherche compris), après confirmation : « Tout vérifier dans le code » et « Tout commenter par IA » demandent au runner la vérification ou le commentaire des cartes qui n’en ont pas encore (ni demande en cours) ; dans « À trancher », « Tout écarter » et « Tout valider » tranchent d’un coup les cartes, avec leurs brouillons : chacune comme si elle était tranchée seule, dans le wiki, en réflexion ou dans les évolutions selon sa maturité et son périmètre. Une carte refusée (changée entre-temps, fiche archivée, en réflexion ou évolution pour la vérification) est laissée et nommée. Les agents n’ont pas ces actions : un humain tranche. Une pile disparaît du backlog quand toutes ses cartes sont traitées ; elle reste consultable depuis Sources.

- **Wiki** : la carte devient une fiche, ou une nouvelle révision d’une fiche existante (carte « Décidé » ou « Implémenté »).
- **Wiki + ticket** : la même chose, et la création du ticket est demandée ; elle part une quinzaine de secondes plus tard, le temps de pouvoir annuler. Proposé seulement pour une carte « Décidé » incluse au périmètre, une fois la destination des tickets configurée.
- **En réflexion** : à la place des deux précédentes pour une carte « Réflexion » ; la fiche rejoint les fiches en réflexion.
- **Évolution** : à la place des deux premières pour une carte décidée ou implémentée hors du périmètre ; la fiche rejoint les évolutions.
- **Écarter**.

La dernière carte tranchée seule s’annule : « Annuler » dans le message qui confirme la décision, ou Z dans l’arbitrage. La carte revient dans sa pile, à trancher, avec ce qui avait été décidé (contenu, propriétés, commentaires). Une nouvelle fiche quitte le wiki (son fichier est effacé de `docs/arbitr/`, son numéro libéré) ; pour une mise à jour, la version précédente de la fiche redevient courante, dans une nouvelle révision (« Mise à jour annulée »). L’annulation est refusée si la fiche a changé depuis, si une question porte sur la nouvelle fiche, ou si le ticket demandé est déjà en cours de création. Une retouche faite dans le dépôt ne s’annule pas ainsi : le fichier fait foi.

Sous la carte, son fil de commentaires (et, pour une mise à jour, celui de la fiche qu’elle révise) : on y discute avant de trancher. Un commentaire en cours d’écriture part avec la décision. Quand la carte entre dans le wiki, ses commentaires rejoignent la fiche.

La sortie suit la maturité et le périmètre choisis sur la carte. Une mise à jour qui fait changer d’espace une fiche existante l’indique au-dessus des boutons (« WIKI-12 retourne en réflexion », « WIKI-12 entre dans le wiki », « WIKI-12 rejoint les évolutions, hors du périmètre facturé »).

## Wiki, fiches en réflexion et évolutions

Le **wiki** ne contient que ce qui est décidé et inclus au périmètre : les fiches « Décidé » ou « Implémenté » incluses (ou sans périmètre, comme les décisions projet), et le glossaire. C’est la source de vérité des développeurs. Les fiches « Réflexion », où rien n’est encore décidé, ont leur propre page, **En réflexion**, et leur propre dossier dans le dépôt (`docs/arbitr/reflexion/`). Elles gardent une trace des pistes : un développeur, ou son agent, sait qu’un point n’est pas encore défini, au lieu de le découvrir ou de l’implémenter.

La page En réflexion présente ses fiches comme le wiki (tableau, filtres, panneau latéral), avec les questions ouvertes de chacune. Dans le panneau, une fiche en réflexion porte ses questions ouvertes, « Nouvelle question » (rattachée à la fiche) et **« Décider »** : on choisit son périmètre, et la fiche passe à « Décidé » ; incluse, elle entre dans le wiki, sinon elle rejoint les évolutions, sous le même identifiant WIKI-n ; son fichier change de dossier, et le journal note « Fiche décidée ». Changer la maturité dans une vue ou par une mise à jour a le même effet, dans un sens ou dans l’autre. Une fiche en réflexion n’a ni ticket ni vérification du code. Une piste abandonnée s’archive. Décider ou archiver une fiche qui a des questions ouvertes les classe sans suite, sauf celles qu’on décoche ; une fiche archivée ne reçoit plus de question.

Une question peut porter sur une fiche (« Fiche concernée », ou `fiche` dans `open_questions`) : elle s’affiche sur la fiche, et sa réponse cite la fiche, pour que les cartes proposées la décident ou la révisent. `read_wiki` donne à chaque fiche son statut : « en vigueur », « en réflexion » (avec `open_questions`), « évolution » (avec son jalon `milestone`) ou « archivée » ; les consignes demandent aux agents de ne jamais implémenter une fiche en réflexion et de signaler qu’elle n’est pas définie, avec ses questions et leurs destinataires, et de ne pas implémenter une évolution.

Les **évolutions** sont les fiches décidées hors du périmètre facturé : les demandes d’évolution de la plateforme. Elles ont leur page, **Évolutions**, en colonnes : « À préciser », puis un jalon par colonne (paramétrés dans Paramètres). Une fiche se déplace d’un jalon à l’autre par glisser-déposer (ou Alt+← / Alt+→), ce qui crée une révision ; « À trancher » ajoute les cartes en évolution pas encore tranchées. « Nouvelle évolution » crée une fiche directement. Dans le panneau, **« Inclure au périmètre »** la fait entrer dans le wiki, sous le même identifiant. Une évolution n’a ni ticket ni vérification du code. Dans le dépôt, elles sont dans `docs/arbitr/evolutions/`, avec la ligne « **Évolution** · jalon … : hors du périmètre facturé, ne pas implémenter. » sous le titre et un index par jalon ; l’index du wiki y renvoie. Le journal note « Évolution », « Fiche passée en évolution » et « Évolution incluse au périmètre ».

Un ticket part toujours d’une fiche du wiki « Décidé » (jamais d’une évolution), et une fiche a au plus un ticket. Dans la fiche, le bloc « Ticket » montre la destination des tickets du projet (ou « Copier la demande pour l’agent » si elle n’est pas configurée), « Créer le ticket » (création par le runner, voir plus bas) et « Lier un ticket » (ticket créé à la main : copier le contenu, puis saisir l’outil, la référence et le lien). Une fois le ticket créé, la fiche garde son lien ; « Modifier » en corrige l’outil, la référence ou le lien, « Retirer le lien » le détache de la fiche (le ticket reste dans l’outil), qui peut ensuite en recevoir un autre. En cas d’échec, la raison s’affiche, avec « Relancer », « Copier la demande pour l’agent » (corriger la procédure), « Lier un ticket » ou « Annuler ».

Le **Wiki** s’ouvre sur ses types (fonctionnalités, règles métier, décisions projet, glossaire), avec leurs effectifs ; une recherche porte sur toutes les fiches. Un type s’affiche en tableau, avec les colonnes de ses propriétés : les fiches « Décidé » et de la version en cours viennent en tête, puis par priorité. Les filtres rapides (Décidé, version en cours) restent actifs d’une visite à l’autre sur la machine ; maturité, priorité, livraison et partie prenante se filtrent aussi, et un clic sur un en-tête trie la colonne. Une ligne ouvre la fiche dans le panneau latéral, qui reste ouvert pendant qu’on parcourt le tableau (↑ / ↓ pour la fiche voisine, dans le même onglet).

Le **panneau latéral** a des onglets : chacun montre une fiche, une question, ou une recherche (onglet vide, voir « Chercher et demander à l’IA »). Un élément (ligne d’un tableau, référence `@WIKI-<n>`, question d’une fiche) s’ouvre dans un nouvel onglet, ou dans l’onglet actif s’il est vide (sans saisie ni demande) ; déjà ouvert, son onglet devient actif. Dans un tableau, ↑ / ↓ passent à l’élément voisin dans le même onglet. Les onglets restent d’une page à l’autre et au rechargement (gardés dans le navigateur, par projet) ; seule la croix d’un onglet, ou Maj+X pour l’onglet actif, le ferme. « + », ou Maj+T depuis n’importe quel écran, ouvre un onglet vide. Un onglet dont l’élément a été supprimé se ferme. Sur un écran large, le panneau prend sa place à droite de la page ; sinon il passe par-dessus. Sa largeur se règle en glissant son bord gauche (← / → sur la poignée, double-clic pour revenir à la largeur d’origine). Échap le réduit (Maj+M le réduit ou le rouvre) : il devient une bande sur le bord droit, avec ses onglets ; un onglet de la bande, ou l’ouverture d’un élément, le rouvre. Sans onglet, la bande reste affichée : son bouton (ou Maj+M) ouvre le panneau sur un onglet vide. Le raccourci d’un bouton s’affiche dans son infobulle ; « ? » les rappelle tous. Largeur et réduction sont gardées dans le navigateur.

Depuis le **Wiki**, une fiche peut être révisée ; la version publiée reste en place pendant l’arbitrage. « Nouvelle fiche » publie directement une fiche, rattachée à une source existante (extrait facultatif, vérifié dans la source) ou à la source du jour « Arbitrage <nom> – <date> », qui regroupe les fiches créées ce jour-là. Le nom de l’arbitre vient de `git config user.name` et se change dans Paramètres, pour cette machine seulement.

Chaque fiche a un fil de **commentaires** : précisions, échanges, motifs d’arbitrage. Un commentaire ne change pas la fiche et ne crée pas de révision. Les agents lisent le fil avec la fiche (`read_wiki`) et commentent, sans autorisation, avec `add_comment` (signé « Agent ») : un écart constaté dans le code, un lien avec un commit, un élément utile à la décision.

**Sources** regroupe les documents clés, puis les sources par catégorie. Une source s’ouvre en pleine page : son texte à gauche, à droite ses actions (document clé, proposer des cartes, catégorie, lien d’origine) et les cartes qui en viennent. Les réponses données aux questions (« Réponse à Q-3 – … ») y sont masquées par défaut ; « Réponses aux questions » les affiche à la suite, et le choix est gardé sur la machine. Elles restent accessibles depuis leur question et depuis les cartes qui en viennent. Le contenu des cartes et des fiches, les commentaires, les questions et les sources sont mis en forme comme du Markdown léger : paragraphes, retours à la ligne, titres, listes, citations, séparateurs, gras, italique, code et liens (`[texte](https://…)` ou adresse nue en `http(s)`). Le texte reste enregistré tel quel ; aucun HTML n’en est repris. Le contenu d’une carte ou d’une fiche (30 000 caractères au plus) suit le gabarit de son type : un premier paragraphe énonce l’information (la fonctionnalité, la règle, la décision retenue, la définition), puis viennent des sections `## ` facultatives, dans cet ordre : Objectif, Acteurs, Déclencheur, Comportement attendu, Cas particuliers pour une fonctionnalité ; Contexte, Exceptions pour une règle ; Contexte, Options envisagées, Justification, Impacts pour une décision ; Synonymes, Contexte d’usage pour un terme ; Sources et Voir aussi pour tous. Une nouvelle fiche part de ces titres, remplacés si l’on change de type avant d’écrire ; une section laissée vide est retirée à l’enregistrement. L’interface met l’énoncé en avant et chaque section sous son titre ; les listes du wiki n’en montrent que l’énoncé. Une fiche ou une question se cite avec son identifiant précédé de @ (`@WIKI-32`, `@Q-4`), partout où l’on écrit : contenu, commentaire, réponse, motif d’archivage. Un terme du glossaire, qui n’a pas d’identifiant, et une source se citent par leur nom entre crochets (`@[SDA]`, `@[Réunion du 16/12]`) ; un terme se reconnaît aussi par un de ses synonymes. Après « @ », la saisie propose les fiches, les questions, les termes et les sources dont l’identifiant ou le titre correspond. Une fiche ou une question montre en bas de son panneau ce qui la cite (« Cité par »), et un terme les fiches qui le citent par son nom ou un synonyme. Les agents et le runner citent de la même façon dans leurs cartes, commentaires, constats de vérification du code, commentaires IA et hypothèses. Dans l’interface, une référence devient un lien qui ouvre la fiche, la question ou la source (un terme montre sa définition au survol) ; un identifiant inconnu reste du texte, un nom inconnu (par exemple une source restée sur un autre poste) devient le nom seul. Dans le document envoyé à une partie prenante et dans les fichiers de `docs/arbitr/`, elle reste écrite telle quelle. **Journal** liste les révisions des fiches, avec ce qui a changé d’une révision à l’autre, les commentaires, les cartes écartées, les questions ouvertes et répondues, et les tickets créés : un tableau, une ligne par événement, par jour, du plus récent au plus ancien. Les rafales (même action, même source ou même auteur, moins de 2 minutes d’écart, par exemple une pile tranchée d’un coup) tiennent sur une ligne, qui se déplie. Par défaut, les 7 derniers jours (ou 30 jours, ou tout) ; au-delà de 200 lignes, « Plus ancien » charge la suite. Une ligne ouvre sa fiche ou sa question dans le panneau latéral (↑ / ↓ passent à la voisine), ou sa carte dans sa pile. Filtres : une fiche ou une question (chacun de ses événements, sans rafale), l’auteur d’un commentaire ou d’une question, un tag (celui de la fiche, de la question ou de la carte). Les commentaires des autres (agents compris) écrits depuis la dernière visite de l’onglet Commentaires sont comptés sur l’entrée Journal du menu et marqués dans l’onglet.

Les **vues** Maturité et Livraison rangent en colonnes les fiches du wiki (avec ou sans ticket), et en option les cartes à trancher. Elles se filtrent par partie prenante. Les cartes y sont triées par priorité. Déplacer une carte vers une autre colonne change sa propriété (glisser-déposer, ou Alt+← / Alt+→) ; pour une fiche du wiki, c’est une nouvelle révision, et une mise à jour en attente sur cette fiche suit le changement.

La vue **Partie prenante** montre, pour la partie prenante choisie, ce qui attend une décision de sa part : les questions ouvertes qui lui sont posées et les fiches du wiki en réflexion qui la concernent. C'est un tableau, prévu pour des centaines de points : chaque fiche en réflexion suivie de ses questions, puis les autres questions. Des onglets séparent questions et pistes ; la recherche, la priorité, le tag (celui de la fiche, pour une question) et l'origine filtrent ; un clic sur un en-tête trie la colonne. Une fiche ou une question s'ouvre dans le panneau latéral, ↑ / ↓ passant à la ligne voisine. Une question s'y traite comme dans sa pile de réponse : répondre, confirmer ou écarter une réponse trouvée, demander une hypothèse IA, la modifier, la classer sans suite ; une fois close, le panneau montre sa réponse.

Ces points s’envoient aussi à la partie prenante, qui n’a accès ni à arbitr ni au dépôt : les points cochés, ou à défaut tous les points affichés. Une question cochée emporte sa fiche, en contexte (case à moitié cochée). Les cases cochées restent en mémoire, par partie prenante, jusqu'au rechargement de la page ; une question close entre-temps est décochée. « Copier » met dans le presse-papiers un document à coller dans un mail, Google Docs ou Word (mise en forme gardée, ou Markdown en texte brut). « Télécharger » en fait un fichier HTML autonome, à joindre. Le document reprend les fiches en réflexion, texte complet, avec sous chacune les questions qui la concernent, puis les autres questions ; chaque point garde son identifiant (WIKI-<n>, Q-<n>) et un emplacement de réponse. Rien d’interne n’y figure : ni origine, ni priorité, ni hypothèse IA, ni commentaire. Il est construit à la demande, sans être enregistré. Un agent obtient le même document, en Markdown, avec `party_document` (tous les points, ou ceux de `items`).

Dans le fichier téléchargé, chaque question, et chaque fiche sans question, a un champ de réponse. Ce qui est saisi est gardé dans le navigateur du client au fil de la frappe, et imprimé à la place des champs. « Enregistrer mes réponses » produit un fichier texte (`reponses-….txt`) : une ligne d'en-tête (« Réponses de … au document … »), puis une section par point répondu, sous son identifiant ; « Copier mes réponses » donne le même texte à coller dans un mail. Le fichier ne s'utilise que dans un navigateur : ouvert dans l'aperçu d'une messagerie, il reste lisible mais ses boutons ne marchent pas.

La réponse de la partie prenante (fichier de réponses, mail, document annoté, notes) se dépose comme une source. Un fichier de réponses est reconnu au dépôt, quel que soit le chemin (interface, agent, PDF transcrit) : chaque réponse à une question encore ouverte devient aussitôt sa « Réponse trouvée », telle qu'écrite, sans analyse ; elle l'emporte sur celle qu'un agent ou le runner donnerait pour la même question. Les avis sur les fiches passent par l'analyse de la source. Les identifiants qu’elle cite rattachent ce qui est écrit dessous au bon point : réponse trouvée pour une question, révision pour une fiche en réflexion qu’elle tranche. Le texte des fiches et des questions recopié du document n’est pas repris comme une information nouvelle. Le serveur recoupe ces rattachements : une réponse ou une révision dont l’extrait cite un autre identifiant que le sien est refusée.

## Retours sur arbitr

Une remarque, une suggestion ou un problème sur arbitr lui-même devient une issue publique dans [CyrilAnac/arbitr](https://github.com/CyrilAnac/arbitr/issues) :

- **Par l’agent** : quand on lui fait une remarque sur arbitr, il propose de la remonter, rédige l’issue (`report_arbitr_feedback`), montre le texte exact et les issues proches, et ne publie qu’après accord. Il n’y met pas de contenu du projet sans accord explicite.
- **Par l’interface** : bouton « Retour » dans l’en-tête, avec un aperçu avant publication. Une erreur inattendue affichée dans l’interface propose « Signaler ».

L’issue porte un contexte technique : version d’arbitr et son commit (celui du dossier git lié, ou celui de l’archive GitHub installée par npm, écrit dans `cli/version.json`), versions de Node, système, agent, et depuis l’interface la vue et le navigateur. Elle est créée avec la GitHub CLI (`gh`, connectée), au nom du compte GitHub de la personne ; sans elle, un lien ouvre le formulaire de création pré-rempli sur GitHub, où il faut être connecté.

## Raccourcis clavier

« ? », ou le bouton « ? » en haut à droite, affiche la liste. Dans une pile : ← / → pour changer de carte, W (Wiki), T (Wiki + ticket), X (Écarter), S (Enregistrer) ; Z annule la dernière décision. Partout : / pour la recherche de la page. Dans les vues et les paramètres, les raccourcis visent la carte ou la valeur sous la souris, sinon celle sélectionnée avec Tab : Alt+← / Alt+→ pour la déplacer, Entrée pour ouvrir une carte. Après un déplacement au clavier, la même carte reste visée tant que la souris ne bouge pas. Les raccourcis à une touche sont inactifs pendant une saisie.

## Le wiki dans le dépôt

Le travail d’arbitrage (cartes, brouillons, analyses des cartes pas encore validées, texte entier des sources partagées en extraits, sources locales) reste dans `.arbitr/`, qui n’est pas versionné. Les fiches validées vivent dans `docs/arbitr/`, une par fichier Markdown, avec leur identifiant (`ref`) et leurs propriétés en en-tête (`maturite`, `priorite`, `parties`, `perimetre`, `livraison` ou `jalon`), leur citation et un index `README.md`. Les fiches en réflexion sont dans `docs/arbitr/reflexion/`, avec la ligne « **En réflexion** : rien n’est décidé, ne pas implémenter. » sous le titre et leur propre index, les évolutions dans `docs/arbitr/evolutions/` ; l’index du wiki y renvoie. Le dossier suit la maturité et le périmètre : une fiche décidée ou incluse change de dossier, et git suit le déplacement (l’historique est conservé). Un fichier rangé à la main dans le mauvais dossier est remis à sa place.

Ce qui est partagé passe par ces fichiers :

- **Historique** : chaque fiche affiche ses révisions. Celles qui ont été commitées viennent de git (`git log` du fichier, avec l’auteur et le commit) et sont les mêmes pour toute l’équipe ; celles validées ici et pas encore commitées sont marquées « non commitée », celles remplacées avant d’être commitées « jamais commitée ». Hors d’un dépôt git, seul l’historique local est affiché.
- **Analyses** : la vérification du code et le commentaire IA de la fiche, sous « ## Analyses », avant les commentaires : le constat ou la recommandation, la date et, si le contenu a changé depuis, la révision analysée, puis le texte ; un marqueur invisible porte la date exacte (et les données du commentaire IA). Elles ne font pas de révision et ne se retouchent pas à la main. Entre deux postes, la plus à jour l’emporte : celle qui porte sur la révision la plus récente, sinon la plus tardive.
- **Commentaires** : écrits à la fin de la fiche, sous « ## Commentaires », un par bloc (auteur, date, révision, puis le texte), avec un marqueur invisible qui porte son identifiant. Ils ne font pas de révision. Deux postes qui commentent la même fiche gardent les deux : chacun lit les commentaires reçus par git et réécrit le fichier avec les siens.
- **Questions** : une par fichier dans `docs/arbitr/questions/`, avec leur identifiant (`ref: Q-<n>`), leur statut (ouverte, répondue, sans suite), leur origine, leur destinataire, leur priorité, la fiche concernée, l’extrait qui les a soulevées et leur réponse ; un index `questions/README.md` les range par destinataire, et l’index du wiki y renvoie. Une question ouverte, modifiée, répondue ou classée ici est écrite aussitôt ; reçue par git ou retouchée à la main, le fichier fait foi, sans arbitrage. Deux questions ouvertes en parallèle sous le même numéro : la synchronisation renumérote l’une des deux, la même sur chaque poste. Une question absente du dépôt (changement de branche) n’existe plus. L’hypothèse IA et la réponse trouvée dans une source, à confirmer, restent sur le poste ; une question répondue ailleurs arrive sans les cartes proposées à partir de sa réponse, arbitrées sur l’autre poste.
- **Sources** : une par fichier dans `docs/arbitr/sources/`, avec en en-tête leur partage (`partage: "entier"` ou `"extraits"`), leur catégorie, document clé, lien d’origine, date de dépôt, auteur (`par`), date des dernières cartes proposées (`analysee`) et empreinte ; un index `sources/README.md` range les documents clés, puis les sources par catégorie. Une fiche (et une question) renvoie au fichier de sa source par un lien, et porte son id en en-tête (`source_id`). Le partage se règle à chaque source :
  - **Texte entier** : le document tel quel. Par défaut pour un document clé et pour une source déposée sans proposer de cartes.
  - **Extraits** : seulement les passages cités par les cartes (hors cartes écartées), les questions qu’elle soulève et les réponses qu’on y trouve, chacun étendu à ses lignes dans son paragraphe (300 caractères de contexte au plus de chaque côté) ; « […] » marque ce qui est coupé. Par défaut pour une source dont des cartes sont proposées. Le texte entier reste sur le poste qui l’a déposée, ou derrière son lien d’origine ; les extraits suivent les cartes proposées ensuite.
  - **Locale** : pas dans le dépôt (document confidentiel). Une fiche qui en vient arrive ailleurs avec sa seule citation. Les réponses données aux questions et les sources du jour des fiches créées dans le wiki sont locales : leur texte est déjà dans le dépôt.

  Le poste qui a déposé une source écrit son texte ; un autre poste la reçoit telle quelle, ne peut pas en proposer de cartes si ce sont des extraits (elles l’ont été sur le premier poste), et ne peut que la garder ou la rendre locale. Catégorie, document clé et partage font une révision : la plus récente l’emporte. Une source retirée du dépôt (rendue locale ailleurs, fichier supprimé, changement de branche) devient locale sur chaque poste, qui garde ce qu’il en avait ; son fichier revenu la partage de nouveau. Déposer ici le texte entier d’une source reçue en extraits en fait une source de ce poste.
- **Ticket exporté** : sa référence est écrite dans l’en-tête de la fiche (`ticket: {"outil", "reference", "lien", "date"}`), sans nouvelle révision ; modifiée, elle prend la date de la modification ; retirée, l’en-tête garde `ticket: {"retire": true, "date"}`. Reçu par git, le plus récent l’emporte : un ticket lié après un retrait, ou un retrait après un ticket.

Le reste (sources locales, texte entier des sources partagées en extraits, cartes à trancher ou écartées, tickets pas encore exportés, hypothèses IA, demandes à l’IA, journal) est le travail d’arbitrage de chacun et reste dans `.arbitr/`. Ce dossier fait foi pour le wiki publié : il se partage par git, et les agents le lisent comme le reste du code. On committe ces fichiers quand on le souhaite, par exemple avec la modification de code qui les concerne.

arbitr écrit ce dossier au moment de chaque changement, avant de le confirmer, qu’il vienne de l’interface, d’un agent ou du runner (ticket créé, question ouverte par l’analyse d’une source) : un commit fait juste après le contient. arbitr suit aussi le dossier tant que l’interface est ouverte, et le relit à chaque démarrage :

- **Validation dans arbitr** : la fiche est écrite, avec sa nouvelle révision (`revision` dans l’en-tête).
- **Fiche reçue par git** (clone, `git pull`, changement de branche) : une fiche inconnue ou une révision plus récente devient la version publiée, telle quelle. Elle a déjà été arbitrée ailleurs. Une fiche absente de la branche n’est plus publiée.
- **Retouche à la main** (même révision, texte différent) : elle devient une carte « Modifiée dans le dépôt », dans le paquet de sa source, en regard de la fiche publiée. Validée, elle devient la révision suivante ; écartée, le fichier reprend la version publiée. Défaite avant d’être tranchée, la carte quitte l’arbitrage : elle est écartée, avec ses commentaires.
- **Conflit** : si le dépôt reçoit une révision plus récente qu’une validation locale pas encore committée, la version du dépôt l’emporte. Deux révisions committées en parallèle donnent un conflit git sur le fichier, comme pour du code.

arbitr ne supprime jamais un fichier qu’il ne connaît pas. Les autres fichiers du dossier (notes de l’équipe, par exemple) ne sont pas touchés.

## Documents clés et commentaire IA

Une source peut être marquée **document clé** : devis, cahier des charges, contrat… L’agent la dépose ainsi (« dépose le devis comme document clé »), avec ou sans propositions, ou on la marque depuis sa fenêtre dans « Sources ». Les documents clés sont regroupés en tête de cette vue.

Sur une carte, la section **Commentaire IA** lance l’agent configuré (`claude -p`), comme la vérification du code. Il travaille dans un dossier temporaire qui ne contient que le wiki publié et les documents clés, en lecture seule, sans réseau ni accès au code. Il reçoit aussi le résultat de la vérification du code, si elle a été faite. Il rend :

- une recommandation (« Valider », « À préciser », « Écarter » ou « Sans avis ») et un avis argumenté ;
- les fiches du wiki liées à la carte (confirme, complète, contredit, doublon) ;
- ce qu’en disent les documents clés, avec des citations exactes.

arbitr recoupe la réponse : une fiche ou un document inconnus sont retirés, une citation absente du document est effacée. Le commentaire n’est jamais une décision : la carte reste à trancher. Une fois la carte validée, il reste avec la fiche, daté, et s’écrit dans son fichier (voir « Analyses » plus bas) ; le panneau de la fiche l’affiche.

## Vérifier le code

Le bouton « Vérifier dans le code » d’une carte lance l’agent configuré (`"agent": "claude"`, option `"model"`) en mode non interactif dans le dépôt, avec les seuls outils Read, Grep et Glob. Le constat s’affiche sur la carte pendant l’arbitrage : « Pas implémenté », « Partiellement », « Déjà fait » ou « Écart », avec les fichiers concernés et la révision examinée. Si l’agent ne peut pas conclure, la vérification est en échec avec ce qui lui manque. « Relancer » recommence la vérification ; le constat précédent reste affiché jusqu’au nouveau. Sur une fiche, le constat est gardé par écrit, avec sa date : une nouvelle révision le reprend. Si son titre, son contenu ou son type ont changé depuis, il est marqué « sur la révision N, modifiée depuis » et « Tout vérifier dans le code » le refait ; une nouvelle priorité, des tags, le passage à « Implémenté » ou l’archivage le laissent à jour. Une fiche archivée ou en réflexion affiche son constat sans le relancer.

## Proposer une correction

Après une vérification du code ou un commentaire IA, une carte à trancher et une fiche (sauf archivée) ont une section **Proposer une correction** : une demande libre (par exemple « l’implémentation a raison »), puis « Proposer ». L’agent configuré reçoit le texte, les propriétés et les commentaires, le constat de la vérification du code, le commentaire IA et la demande. Il travaille dans le dépôt, en lecture seule (code et wiki publié), et rend un titre et un contenu corrigés, avec une note sur ce qu’il a changé. Rien n’est modifié de lui-même : « Reprendre » ouvre la modification de la carte, ou la mise à jour de la fiche soumise à l’arbitrage, remplies avec la correction, à relire avant d’appliquer. « Écarter » la retire. Une nouvelle demande garde la correction précédente affichée jusqu’à la suivante. La correction reste sur le poste (`.arbitr/`), sans être écrite dans le dépôt.

## Chercher et demander à l’IA

Un onglet vide du panneau latéral (« + » ou Maj+T) est une barre de recherche. Le texte saisi cherche les fiches (wiki, réflexion, archivées), les questions et les sources : identifiant exact (`WIKI-32`, `Q-4`, ou le seul numéro) d’abord, puis titre, puis contenu. ↓ passe du champ aux résultats ; un résultat s’ouvre dans un nouvel onglet, la recherche reste dans le sien. Sous les résultats, le texte peut aussi devenir :

- **une question à l’IA** (« Demander à l’IA », Ctrl+Entrée) : l’agent configuré y répond avec le wiki publié, toutes les sources et les questions du projet (dossier temporaire, lecture seule, sans le code). Il rend une réponse et ce sur quoi elle s’appuie : fiches, questions, extraits de sources ;
- **une question** ou **une fiche** : « Nouvelle question » et « Nouvelle fiche » ouvrent le formulaire de création rempli avec le texte ; « Rédiger … avec l’IA » demande d’abord à l’agent de la reformuler et de la compléter avec ce que dit le projet (wiki, documents clés, questions) : titre, contenu, type et maturité d’une fiche, destinataire, priorité et fiche concernée d’une question, tags, et une note sur ce qu’il a repris et ce qui reste à préciser. « Créer la fiche » ou « Ouvrir la question » ouvre le formulaire rempli avec ce brouillon, à relire avant de créer.

arbitr recoupe ce que rend l’agent : une fiche, une question ou une source inconnues sont retirées, une citation absente de sa source est effacée, une partie prenante ou une priorité hors des listes du projet sont laissées vides. Les demandes s’affichent sous le champ, la plus récente en tête, et restent dans l’onglet (au rechargement aussi) jusqu’à leur croix. Une demande en échec se relance. Elles restent sur le poste (`.arbitr/`), sans être écrites dans le dépôt.

## Transférer les tickets

La destination des tickets et la procédure pour les créer sont fixées une fois pour le projet, par un agent : on lui demande « Configure la destination des tickets d’arbitr ». Il demande où créer les tickets (outil, dépôt, équipe ou projet) et les conventions de l’équipe, vérifie son accès et sait retrouver un ticket par son marqueur, puis enregistre avec `set_ticket_destination` la destination, la procédure d’export qu’il a vérifiée (comment chercher un ticket existant, comment le créer : outil ou commande, champs, labels, assignation, modèle) et les outils dont elle a besoin. arbitr l’écrit dans `arbitr.tickets.md`, à la racine du dépôt, partagé par l’équipe avec git :

```markdown
---
outil: "Linear"
cible: "Équipe PORTAIL"
outils_agent: ["mcp__linear"]
---

# Procédure d'export des tickets

1. Chercher le marqueur avec `list_issues` (query : le marqueur)…
2. Créer avec `create_issue` : équipe PORTAIL, label « métier »…
```

Dans l’interface, la destination s’affiche dans le bloc « Ticket » de chaque fiche, et dans **Paramètres** avec sa procédure ; « Copier la demande pour l’agent » donne le texte à lui transmettre pour la configurer ou la modifier, ou pour corriger la procédure après un échec (avec l’erreur). Sans destination, ni « Créer le ticket » ni « Wiki + ticket » ne sont proposés. Le fichier se relit à chaque appel : modifié par git ou à la main, il vaut aussitôt.

### Export en un clic

« Créer le ticket » met la demande en file. Le serveur arbitr local lance alors l’agent configuré (`claude -p`) dans le dépôt, avec la destination, sa procédure et le marqueur du ticket. L’agent suit la procédure : il cherche d’abord le marqueur dans la destination pour ne pas créer de doublon, puis crée le ticket. arbitr enregistre la référence et le lien. En cas d’échec, la raison s’affiche sur le ticket, avec « Relancer ».

L’agent peut lire les fichiers du dépôt (la procédure peut renvoyer à un modèle de ticket) et n’a accès qu’aux outils de la destination :

- **GitHub Issues** : `gh issue list/view/create`, `gh search issues`, `gh label list`, avec l’authentification `gh` de la machine. arbitr relit ensuite le ticket avec `gh` pour vérifier qu’il porte le marqueur.
- **GitLab Issues** : la même chose avec `glab`.
- **Autre outil** : les outils de `outils_agent` (`agent_tools` de `set_ticket_destination`), par exemple `["mcp__linear"]` pour un serveur MCP Linear configuré dans Claude Code, ou `["Bash(jira issue create *)", "Bash(jira issue list *)"]`. Sans eux, l’export échoue sans lancer l’agent. Un serveur MCP doit être configuré sur chaque machine qui lance `npx arbitr`.

### Export par l’agent

Avec un agent connecté à arbitr et au connecteur de l’outil : « Crée les tickets demandés. » L’agent reprend les demandes qui ne sont pas encore traitées, réserve chaque ticket, cherche son marqueur stable (`Arbitr:ID`) dans la destination, le crée si besoin en suivant la procédure, puis enregistre la référence et le lien dans arbitr. Les réservations expirent après 15 minutes.

Le ticket créé garde le contenu de la fiche au moment de sa création.

## Développement

L’interface se trouve dans `public/`, le serveur dans `server/` (un module par domaine : cartes, fiches, questions, sources, tickets…), le modèle commun dans `shared/`, les migrations SQL dans `drizzle/` et la commande `arbitr` dans `bin/` et `cli/`. Aucune étape de construction : le paquet s’exécute tel quel. `npm test` teste les flux avec SQLite en mémoire.

Pour essayer une modification, relancer `npx arbitr` dans un dépôt qui installe ce dossier (`npm install --save-dev ../arbitr`), par exemple le projet d’essai `portail-client`.

Le schéma de la base part de `drizzle/0000_schema.sql` ; les évolutions s’ajoutent en nouvelles migrations numérotées et s’appliquent au démarrage. Une base `.arbitr/` créée par une version antérieure au schéma actuel est refusée avec un message : arrêter les processus arbitr du dépôt (interface et serveur MCP de l’agent), puis supprimer le dossier ; le wiki publié est relu depuis `docs/arbitr/`.
