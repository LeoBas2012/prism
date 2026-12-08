// Uso: node src/services/community.test.mjs
import assert from "node:assert/strict";
import { canWrite } from "./community.ts";

const news = { id: "n", isCommunity: true, writerIds: ["scelto"] };
const server = { ownerId: "capo", categories: [{ channels: [news, { id: "g" }] }] };
assert.equal(canWrite(server, news, "capo"), true);
assert.equal(canWrite(server, news, "scelto"), true);
assert.equal(canWrite(server, news, "altro"), false);
assert.equal(canWrite(server, { id: "t", parentId: "n" }, "altro"), false);
assert.equal(canWrite(server, { id: "g" }, "altro"), true);
console.log("community ok");
