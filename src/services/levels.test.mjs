import assert from "node:assert/strict";
import { createRequire } from "node:module";
const src = (await import("node:fs")).readFileSync(new URL("./levels.ts", import.meta.url), "utf8").replace(/export /g, "").replace(/: number/g, "");
const { levelOf, levelProgress } = new Function(src + "; return { levelOf, levelProgress };")();
assert.equal(levelOf(0), 0); assert.equal(levelOf(99), 0); assert.equal(levelOf(100), 1); assert.equal(levelOf(399), 1); assert.equal(levelOf(400), 2);
assert.equal(levelProgress(100), 0); assert.ok(levelProgress(250) > 0.49 && levelProgress(250) < 0.51);
console.log("levels: ok");
