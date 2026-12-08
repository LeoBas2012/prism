// Uso: node src/services/spoiler.test.mjs
import assert from "node:assert/strict";
import { preview } from "./alerts.ts";
import { firstLink } from "./links.ts";
import { remarkSpoilers } from "./spoiler.ts";

const text = (value) => ({ type: "text", value });
const show = (nodes) => nodes.map((n) => (n.value ?? (n.data ? `[${show(n.children)}]` : `<${show(n.children ?? [])}>`))).join("");
const run = (...children) => {
  const tree = { type: "root", children };
  remarkSpoilers()(tree);
  return show(tree.children);
};
assert.equal(run(text("a ||b|| c ||d||")), "a [b] c [d]");
assert.equal(run(text("||a "), { type: "strong", children: [text("b")] }, text(" c|| d")), "[a <b> c] d");
assert.equal(run(text("a || b")), "a || b");
assert.equal(run(text("||||")), "||||");
assert.equal(run({ type: "inlineCode", value: "||x||" }), "||x||");
assert.equal(preview("il finale: ||muore||"), "il finale: ▮▮▮");
assert.equal(firstLink("||https://spoiler.it||"), null);
console.log("spoiler: ok");
