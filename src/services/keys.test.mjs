// Uso: node src/services/keys.test.mjs
import assert from "node:assert/strict";
import { accelerator, keyLabel } from "./keys.ts";

const press = (code, mods = {}) => accelerator({ code, ctrlKey: false, altKey: false, shiftKey: false, ...mods });
assert.equal(press("KeyV"), "KeyV");
assert.equal(press("F8", { ctrlKey: true, shiftKey: true }), "Ctrl+Shift+F8");
assert.equal(press("ShiftLeft", { shiftKey: true }), null);
assert.equal(press("Escape"), null);
assert.equal(keyLabel("Ctrl+KeyV"), "Ctrl+V");
assert.equal(keyLabel("Digit1"), "1");
assert.equal(keyLabel("Space"), "Space");
console.log("tasti: ok");
