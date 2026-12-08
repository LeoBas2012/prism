// Uso: node src/services/commands.test.mjs
import assert from "node:assert/strict";
import { format } from "../../supabase/functions/webhook/format.ts";
import { runCommand } from "./commands.ts";

const max = () => 0.999;
assert.equal(runCommand("ciao /dado"), null);
assert.equal(runCommand("/dadone"), null);
assert.equal(runCommand("/dado", max).content, "🎲 1d6: 6");
assert.equal(runCommand("/dado 2d20", max).content, "🎲 2d20: 20 + 20 = **40**");
assert.equal(runCommand("/dado 100", () => 0).content, "🎲 1d100: 1");
assert.ok(runCommand("/dado 99d6").error);
assert.equal(runCommand("/moneta", () => 0).content, "🪙 Testa");
assert.deepEqual(runCommand("/sondaggio Pizza? | sì | no").reactions, ["1️⃣", "2️⃣"]);
assert.ok(runCommand("/sondaggio solo domanda").error);

assert.equal(format({ content: " ciao " }, null), "ciao");
assert.equal(format({ text: "da slack" }, null), "da slack");
assert.equal(format({ content: 3 }, null), "");
const push = { repository: { full_name: "a/b" }, sender: { login: "leo" }, commits: [{ message: "fix [x](http://y)\ndettagli" }] };
assert.equal(format(push, "push"), "**a/b**: leo ha caricato 1 commit\n- fix xhttp://y");
assert.equal(format({}, "ping"), "");
console.log("comandi: ok");
