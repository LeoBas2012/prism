// Uso: node src/services/alerts.test.mjs
import assert from "node:assert/strict";
import { alertFor, preview } from "./alerts.ts";

const base = { content: "ciao", dm: false, open: true, focused: true, myName: "anna" };
const check = (over, sound, notify) => assert.deepEqual(alertFor({ ...base, ...over }), { sound, notify }, JSON.stringify(over));

check({}, false, false);
check({ dm: true }, false, false);
check({ open: false }, true, false);
check({ focused: false }, true, false);
check({ focused: false, dm: true }, true, true);
check({ focused: false, content: "ehi @Anna" }, true, true);
check({ open: false, content: "ehi @anna" }, true, false);

assert.equal(preview("guarda ![foto.png](https://x/y.png)"), "guarda 📎 foto.png");
assert.equal(preview("a".repeat(200)).length, 140);
console.log("avvisi: ok");
