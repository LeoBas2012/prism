// Uso: node src/services/look.test.mjs
import assert from "node:assert/strict";
import { cssFor, DEFAULT_LOOK, usableShortcut } from "./look.ts";

const base = cssFor({ ...DEFAULT_LOOK, tint: "" });
assert.equal(base.vars["--radius-xl"], "0.75rem");
assert.equal(base.vars["font-size"], "16px");
assert.equal(base.vars["--color-slab"], "", "senza tinta resta il colore di Prism");
assert.match(cssFor(DEFAULT_LOOK).vars["--color-slab"], /#262626/, "il tema di partenza ha la sua tinta");
assert.deepEqual(base.attrs, { density: "", avatar: "", motion: "" });
const custom = cssFor({ ...DEFAULT_LOOK, radius: 0, tint: "#ff0000", animations: false, font: "boh" });
assert.equal(custom.vars["--radius-2xl"], "0rem");
assert.match(custom.vars["--color-slab"], /#ff0000 22%/);
assert.equal(custom.attrs.motion, "off");
assert.equal(custom.vars["--font-sans"], base.vars["--font-sans"], "carattere sconosciuto: quello di Prism");
assert.equal(cssFor({ ...DEFAULT_LOOK, tint: "url(x)" }).vars["--color-void"], "");
assert.deepEqual(["Ctrl+KeyM", "Alt+Shift+KeyD", "F8", "Shift+F12", "KeyM", "Shift+KeyM"].map(usableShortcut), [true, true, true, true, false, false]);
console.log("aspetto: ok");
