// Uso: node src/services/discord.test.mjs
import assert from "node:assert/strict";
import { BASIC, channelsIn, iconUrl, inviteCode } from "../../supabase/functions/discord/parse.ts";

const raw = [
  { name: "Testo", type: 4, position: 0 },
  { name: "vocale", type: 2, position: 3 },
  { name: "annunci", type: 5, position: 2 },
  { name: "generale", type: 0, position: 1 },
  { name: "idee", type: 15, position: 4 },
  { name: "negozio", type: 6, position: 5 },
  { name: "  ", type: 0, position: 6 },
];
assert.deepEqual(channelsIn(raw), [
  { name: "generale", kind: "text", community: false },
  { name: "annunci", kind: "text", community: true },
  { name: "vocale", kind: "voice", community: false },
  { name: "idee", kind: "forum", community: false },
]);
assert.deepEqual(channelsIn("non è una lista"), []);
assert.equal(channelsIn(Array.from({ length: 150 }, (_, i) => ({ name: `c${i}`, type: 0, position: i }))).length, 100);
assert.match(iconUrl("1", "a_abc"), /abc\.gif/);
assert.match(iconUrl("1", "abc"), /abc\.png/);
assert.equal(inviteCode("https://discord.gg/abc-DEF_1"), "abc-DEF_1");
assert.equal(inviteCode("discord.com/invite/xyz12/"), "xyz12");
assert.equal(inviteCode("xyz12"), "xyz12");
assert.equal(inviteCode("https://esempio.it/xyz"), null);
assert.equal(inviteCode(""), null);
assert.equal(BASIC.length, 2);
console.log("discord ok");
