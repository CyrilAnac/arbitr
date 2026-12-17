// Interface d'arbitr : modules par domaine (public/js/), sans construction.
import "./js/actions.js";
import "./js/agents.js";
import "./js/base.js";
import "./js/board.js";
import "./js/comments.js";
import "./js/dialog.js";
import "./js/drag.js";
import "./js/events.js";
import "./js/feedback.js";
import "./js/journal.js";
import "./js/mentions.js";
import "./js/keyboard.js";
import "./js/party.js";
import "./js/questions.js";
import "./js/review.js";
import "./js/settings.js";
import "./js/sheet.js";
import "./js/sources.js";
import "./js/state.js";
import "./js/tickets.js";
import "./js/wiki.js";
import { $ } from "./js/base.js";
import { load, readRoute } from "./js/core.js";
import { poll } from "./js/refresh.js";

readRoute();
poll();
load().catch((e) => {
  $("#main").textContent = e.message;
});
