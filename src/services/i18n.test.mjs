import assert from "node:assert/strict";
import { compile, resolveLang, translate } from "./i18n.ts";

const m = compile({ Salva: "Save", "Permessi di {}": "Permissions of {}", "{} ha scritto {}": "{} wrote {}", "Cerca…": "Search…", "Costa 5€ (circa)": "Costs €5 (approx.)" });
assert.equal(translate("Salva", m), "Save");
assert.equal(translate("  Salva\n   ", m), "  Save\n   ", "spazi intorno conservati");
assert.equal(translate("Permessi di generale", m), "Permissions of generale");
assert.equal(translate("Marco ha scritto ciao", m), "Marco wrote ciao");
assert.equal(translate("Error: Salva", m), "Save", "il prefisso degli errori sparisce");
assert.equal(translate("Cerca…", m), "Search…");
assert.equal(translate("Costa 5€ (circa)", m), "Costs €5 (approx.)", "caratteri speciali nelle chiavi");
assert.equal(translate("Salva tutto", m), null, "solo corrispondenze esatte");
assert.equal(translate("", m), null);
assert.equal(translate("   ", m), null);
assert.equal(translate("Permessi di ", m), null);

assert.equal(resolveLang("en", "it-IT"), "en");
assert.equal(resolveLang("auto", "fr-FR"), "fr");
assert.equal(resolveLang("auto", "ja-JP"), "it");
assert.equal(resolveLang("zz", "de"), "de");
console.log("i18n: ok");
