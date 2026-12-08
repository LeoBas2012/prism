// Uso: node src/services/extra.test.mjs
import assert from "node:assert/strict";
import { runCommand } from "./commands.ts";
import { gameFrom } from "./games.ts";
import { mentionQuery } from "./mentions.ts";
import { parsePoll, tally, voteChanges } from "./polls.ts";
import { duration } from "./time.ts";

const { content, reactions } = runCommand("/sondaggio Pizza? | sì | no");
assert.deepEqual(parsePoll(content), { question: "Pizza?", options: ["sì", "no"] });
assert.equal(parsePoll("📊 **Ciao**\nsolo testo"), null);
const [one, two] = reactions;
const seeds = reactions.map((emoji) => ({ userId: "a", emoji }));
assert.deepEqual(tally(2, [...seeds, { userId: "b", emoji: two }], "a"), [[], ["b"]], "le caselle dell'autore non sono voti");
assert.deepEqual(tally(2, [{ userId: "a", emoji: one }], "a"), [["a"], []]);
assert.deepEqual(voteChanges(2, reactions, 0), [two], "l'autore vota togliendo le altre");
assert.deepEqual(voteChanges(2, [one], 1), [one, two]);
assert.deepEqual(voteChanges(2, [one], 0), [one], "ritiro");
assert.deepEqual(voteChanges(2, [], 1), [two]);

assert.deepEqual([duration(0), duration(247_000), duration(3_729_000)], ["0:00", "4:07", "1:02:09"]);
assert.deepEqual(mentionQuery("ciao @Mar", 9), { start: 5, query: "mar" });
assert.equal(mentionQuery("mail a@b", 8), null);

assert.equal(gameFrom('"explorer.exe","1"\r\n"cs2.exe","2"\r\n'), "Counter-Strike 2");
assert.equal(gameFrom('"javaw.exe","3","Console","1","900 K","Running","pc","0:01","Minecraft* 1.21"'), "Minecraft");
assert.equal(gameFrom('"javaw.exe","3","Console","1","900 K","Running","pc","0:01","IntelliJ"'), null);
console.log("novità: ok");
