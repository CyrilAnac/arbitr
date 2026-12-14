---
name: essai-portail-client
description: Essayer un changement d'arbitr sur une copie du projet d'essai ../portail-client (base, wiki et git compris), sur un autre port, sans toucher à l'instance de l'utilisateur. À utiliser pour voir une modification dans le vrai projet d'essai, vérifier une migration ou une synchronisation du wiki sur ses données, ou lancer l'interface pour la regarder.
---

# Essai sur une copie de portail-client

L'utilisateur fait souvent tourner arbitr dans `../portail-client` (port 4173). Ne jamais l'arrêter, ni écrire dans ce dossier : on travaille sur une copie.

## 1. Construire et copier

```sh
cd /Users/cyrilanaclet/Documents/projets_perso/arbitr && npm run build
ESSAI=$(mktemp -d)/portail-client
rsync -a --exclude node_modules ../portail-client/ "$ESSAI/"
```

La copie garde `.arbitr/` (la base, migrée au premier lancement : la base de l'utilisateur ne l'est pas), `docs/arbitr/` et `.git` (historique des fiches). Elle ne dépend pas de `node_modules` : on lance le CLI d'arbitr directement.

## 2a. Vérifier sans serveur (migration, synchronisation du wiki)

```sh
cat > "$ESSAI/../essai.mjs" <<'EOF'
import { openProject } from "/Users/cyrilanaclet/Documents/projets_perso/arbitr/cli/project.mjs";
import { syncWiki } from "/Users/cyrilanaclet/Documents/projets_perso/arbitr/cli/wiki-files.mjs";
const p = openProject(process.argv[2]);
console.log("1er passage :", await syncWiki(p, console.log));
console.log("2e passage (0 attendu) :", await syncWiki(p, console.log));
const s = await (await p.call("/api/state")).json();
console.log(s.entries.length, "fiches ·", s.questions.length, "questions ·", s.proposals.filter((x) => x.status === "pending").length, "cartes à trancher");
p.db.close();
EOF
node "$ESSAI/../essai.mjs" "$ESSAI"
git -C "$ESSAI" status --short docs/arbitr   # ce que la synchronisation a écrit
```

`openProject` applique les migrations. Un second passage qui rend autre chose que 0 signale une synchronisation qui ne se stabilise pas.

## 2b. Lancer l'interface

Changer le port de la copie (4173 est celui de l'utilisateur ; arbitr prendrait le suivant, mais un port explicite évite toute confusion), puis lancer en arrière-plan :

```sh
node -e 'const f=process.argv[1],c=JSON.parse(require("fs").readFileSync(f));c.port=4273;require("fs").writeFileSync(f,JSON.stringify(c,null,2)+"\n")' "$ESSAI/arbitr.config.json"
cd "$ESSAI" && node /Users/cyrilanaclet/Documents/projets_perso/arbitr/bin/arbitr.mjs --no-open
```

(avec `run_in_background`). L'adresse s'affiche dans la sortie (`http://127.0.0.1:4273`). Le runner démarre avec : un travail lancé depuis l'interface (commentaire IA, vérification, ticket) appelle vraiment `claude -p`, et un export de ticket vise la vraie destination de la copie. Ne lancer que ce qu'on veut essayer.

Pour regarder l'interface : navigateur (skill claude-in-chrome), nouvel onglet sur cette adresse. Si l'extension n'est pas connectée, `chrome.mjs` (à côté de ce fichier) pilote un Chrome sans interface, profil jetable dans le dossier courant (le scratchpad) :

```sh
cd <scratchpad> && node /Users/cyrilanaclet/Documents/projets_perso/arbitr/.claude/skills/essai-portail-client/chrome.mjs '[
  {"go":"http://127.0.0.1:4273/#reflection"},
  {"label":"ouvrir","js":"document.querySelector(\"[data-entry]\").click(); 1","wait":800,"shot":"1-fiche"}
]'
```

Chaque `js` est évalué dans la page (sa valeur est affichée), `shot` écrit `<nom>.png` dans le dossier courant, à lire ensuite ; les erreurs de la console sont listées à la fin. Les vues se choisissent par l'adresse (`#wiki`, `#reflection`, `#questions`…), les actions par leurs attributs `data-*` dans `public/app.js`. Pour préparer des données, appeler l'API de la copie (`curl -X POST http://127.0.0.1:4273/api/...`).

## 3. Finir

- Arrêter seulement le processus lancé à l'étape 2b (son identifiant de tâche), jamais un autre `arbitr`.
- La copie est jetable ; dire à l'utilisateur ce qui a été vérifié, et que son instance n'a pas été touchée.
- Pour qu'il voie le changement chez lui : `npm run build` ici, puis relancer `npx arbitr` dans `../portail-client`.
