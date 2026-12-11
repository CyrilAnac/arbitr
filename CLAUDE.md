# arbitr

Salle d'arbitrage humaine : des agents déposent des sources (transcriptions, documents client) et proposent des cartes ; un humain tranche chaque carte. Les cartes validées forment le wiki du projet et peuvent devenir des tickets ou être vérifiées dans le code.

arbitr est un paquet npm installé dans le dépôt d'un projet (`npx arbitr init`, puis `npx arbitr` ou `npx arbitr mcp` via `.mcp.json`). Le README décrit le fonctionnement côté utilisateur.

## Organisation

- `server/worker.js` : API et MCP, au format Worker (`fetch(req, env)`, `env.DB` compatible D1). `agentInstructions` contient les consignes envoyées aux agents à l'initialisation MCP.
- `public/` : interface en JavaScript sans framework, embarquée dans `dist/server/index.js` par `scripts/build.mjs`.
- `cli/` : commandes `arbitr` (init, ui, mcp), serveur local, synchronisation du wiki avec `docs/arbitr/`, runner.
- `cli/runner.mjs` : exécute les travaux lancés depuis l'interface (vérification du code, commentaire IA, export de tickets) avec `claude -p`, en limitant strictement les outils autorisés.
- `drizzle/` : migrations SQL numérotées, séparées par `--> statement-breakpoint`, appliquées au démarrage. Toujours lister les colonnes dans les `INSERT`.
- Données d'un projet : `.arbitr/` (base locale, non versionnée) et `docs/arbitr/*.md` (wiki publié, versionné, fait foi après git).

## Travailler

- Node 22.13+ et aucune dépendance.
- `npm test` : build puis tests. À lancer après chaque modification.
- `npm start` : instance de développement hors dépôt, base `.data/arbitr.sqlite`, port 4173.
- Projet d'essai : `../portail-client`, qui dépend d'arbitr par `file:../arbitr`. Après un changement : `npm run build` ici, puis relancer `npx arbitr` là-bas.

## Conventions

- Pas de consignes d'utilisation dans l'interface (« appuie sur… », « coche… pour… ») : uniquement des états, des données et des actions.
- Interface et textes en français.
- Ne jamais arrêter une instance arbitr qu'on n'a pas lancée soi-même : utiliser un autre port pour tester.
- Ce que rend un agent (références, citations, liens) est recoupé côté serveur avant d'être affiché.
