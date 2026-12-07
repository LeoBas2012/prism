// node src/services/presence.test.mjs
import assert from "node:assert/strict";
import { voiceMembers } from "./presence.ts";

assert.deepEqual(voiceMembers([]), {});
// Due app dello stesso utente (una in voce, una no) e un secondo server.
assert.deepEqual(
  voiceMembers([{ anna: [{ voice: null }, { voice: "a" }], bruno: [{}] }, { bruno: [{ voice: "b" }], carla: [{ voice: "b" }] }]),
  { a: ["anna"], b: ["bruno", "carla"] },
);
console.log("ok");
