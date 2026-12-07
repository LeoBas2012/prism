// Uso: node src/services/mentions.test.mjs
import assert from "node:assert/strict";
import { mentionPattern, remarkMentions } from "./mentions.ts";

const found = (text, names) => text.match(mentionPattern(names)) ?? [];
assert.deepEqual(found("ciao @Anna!", ["anna"]), ["@Anna"]);
assert.deepEqual(found("@anna maria e @anna", ["anna", "anna maria"]), ["@anna maria", "@anna"]);
assert.deepEqual(found("mail@anna.it @annalisa", ["anna"]), []);
assert.deepEqual(found("@a.b @axb", ["a.b"]), ["@a.b"]);
assert.equal(mentionPattern([]), null);

const tree = { type: "root", children: [{ type: "text", value: "hey @bo ok" }, { type: "inlineCode", value: "@bo" }] };
remarkMentions(["bo"])()(tree);
assert.deepEqual(tree.children.map((c) => c.type), ["text", "emphasis", "text", "inlineCode"]);
console.log("menzioni: ok");
