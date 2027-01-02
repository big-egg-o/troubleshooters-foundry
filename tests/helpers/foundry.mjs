/* global document, game */
import { readFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";
import Handlebars from "handlebars";
import { beforeEach, vi } from "vitest";
import en from "../../lang/en.json" with { type: "json" };

const localize = key => key.split(".").reduce((o, k) => o[k], en);
const format = (key, data) => localize(key).replace(/\{(\w+)\}/g, (_, field) => data[field]);
const template = path => readFileSync(path.replace("systems/troubleshooters/", ""), "utf8");
const hbs = Handlebars.create();
hbs.registerHelper({
  localize: (key, { hash }) => format(key, hash),
  eq: (a, b) => a === b,
  and: (a, b) => a && b,
  or: (a, b) => !!(a || b),
  not: value => !value,
  checked: value => value ? "checked" : "",
  disabled: value => value ? "disabled" : "",
  concat: (...args) => args.slice(0, -1).join(""),
  // The selected option is in brackets.
  selectOptions: (choices, { hash }) => Array.isArray(choices)
    ? choices.map(({ value, label }) => value === hash.selected ? `[${label}]` : label).join(", ") : "",
  formInput: () => ""
});

// Model the parts of Foundry's document sheet and dialogs used by these interactions.
class ActorSheet {
  _prepareContext() {
    return { document: this.document, rootId: "actor", tabs: this.constructor.TABS.sheet.tabs };
  }

  _processSubmitData() {
    return this.result;
  }

  _toggleDisabled(disabled) {
    for ( const control of this.element.elements ) control.disabled = disabled;
  }
}

class DocumentSheet {
  constructor({ document }) {
    this.document = document;
    this.render = vi.fn();
    this.close = vi.fn();
  }

  _prepareContext() {
    return { rootId: "wizard" };
  }

  _onChangeForm() {}
}

/** The fields Foundry would submit: checkboxes as booleans, disabled ones left out. */
class FormDataExtended {
  constructor(form) {
    this.object = Object.fromEntries([...form.elements].filter(field => field.name && !field.disabled)
      .map(field => [field.name, field.type === "checkbox" ? field.checked : field.value]));
  }
}

const input = vi.fn();
const wait = vi.fn();
const confirm = vi.fn();
const create = vi.fn();
const messages = {
  contents: [],
  get: vi.fn(id => messages.contents.find(m => m.id === id)),
  has: id => !!messages.get(id),
  find: test => messages.contents.find(test),
  filter: test => messages.contents.filter(test),
  values: () => messages.contents.values()
};
const user = { isGM: false };
const settings = {};
vi.stubGlobal("CONST", { DOCUMENT_OWNERSHIP_LEVELS: { OBSERVER: 2, OWNER: 3 } });
vi.stubGlobal("game", { user, messages, settings: { get: (_scope, key) => settings[key] },
  i18n: { lang: "en", localize, format, getListFormatter: () => new Intl.ListFormat("en") } });
vi.stubGlobal("fromUuidSync", () => null);
vi.stubGlobal("ChatMessage", { create, getSpeaker: () => ({}) });
vi.stubGlobal("foundry", {
  documents: {
    Combat: class {
      _sortCombatants(a, b) { return (b.initiative - a.initiative) || (a.id > b.id ? 1 : -1); }
      async _onEndTurn() {}
      _onDelete() {}
    },
    Combatant: class {
      get isDefeated() { return !!this.defeated; }
      async _preUpdate() {}
      getFlag(_scope, key) { return this.flags?.troubleshooters?.[key]; }
    }
  },
  applications: {
    api: { HandlebarsApplicationMixin: base => base, DialogV2: { input, wait, confirm }, DocumentSheetV2: DocumentSheet },
    ux: { FormDataExtended },
    sheets: { ActorSheetV2: ActorSheet, ItemSheetV2: ActorSheet },
    fields: {},
    handlebars: { renderTemplate: (path, data) => hbs.compile(template(path))(data) }
  },
  utils: { escapeHTML: Handlebars.escapeExpression, equals: isDeepStrictEqual,
    // Enough for a flag of this system.
    setProperty: (object, path, value) => { object.flags = { troubleshooters: { [path.split(".").at(-1)]: value } }; } }
});
beforeEach(() => {
  vi.resetAllMocks();
  delete game.dice3d;
  user.isGM = false;
  settings.messageMode = "public";
  settings.smartButtons = true;
  vi.stubGlobal("CONFIG", { sounds: {} });
  game.combat = null;
  user.targets = new Set();
  messages.contents = [];
});

/** Makes the next dice rolls give these totals. */
function rollTotals(...totals) {
  vi.stubGlobal("Roll", class { async evaluate() { return { total: totals.shift() }; } });
}

/** Renders the main part of the experience window into its form. */
async function renderWizard(wizard) {
  const form = wizard.form = document.createElement("form");
  const context = await wizard._prepareContext();
  form.innerHTML = hbs.compile(template(wizard.constructor.PARTS.main.template))(context);
  return { form, context };
}

/** Renders a character sheet's template into a form. */
async function renderSheet(sheet) {
  const { template: path, templates } = sheet.constructor.PARTS.sheet;
  const partials = Object.fromEntries(templates.map(partial => [partial, template(partial)]));
  const form = document.createElement("form");
  form.innerHTML = hbs.compile(template(path))(await sheet._prepareContext(), { partials });
  return form;
}

export { confirm, create, input, localize, messages, renderSheet, renderWizard, rollTotals, settings, user, wait };
