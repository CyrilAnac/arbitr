// Actions des boutons : une clé data-… (onAction) ou une valeur de data-act
// (onAct), déclarées par le module de leur domaine. Le clic est réparti dans
// events.js.
const byKey = new Map(),
  byAct = new Map();
function add(map, handlers) {
  for (const [k, f] of Object.entries(handlers)) {
    if (map.has(k)) throw Error("Action déclarée deux fois : " + k);
    map.set(k, f);
  }
}
export const onAction = (handlers) => add(byKey, handlers);
export const onAct = (handlers) => add(byAct, handlers);
// Action d'un bouton (son dataset) : data-act, sinon sa clé d'action. Un
// bouton porte une seule clé d'action.
export const actionFor = (d) =>
  d.act !== undefined ? byAct.get(d.act) : byKey.get(Object.keys(d).find((k) => byKey.has(k)));
