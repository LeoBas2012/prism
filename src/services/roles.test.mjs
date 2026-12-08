// Uso: node src/services/roles.test.mjs
import assert from "node:assert/strict";
import { can, memberGroups, statusOf } from "./roles.ts";

const server = {
  ownerId: "o",
  roles: [{ id: "r1", name: "Staff", canPin: true, canManageChannels: false }, { id: "r2", name: "VIP" }],
  memberRoles: { a: ["r2", "r1"], b: ["r2"] },
};
assert.ok(can(server, "o", "canPin") && can(server, "a", "canPin"));
assert.ok(!can(server, "b", "canPin") && !can(server, "a", "canManageChannels"));
assert.equal(statusOf({ status: "invisible" }, true), "offline");
assert.equal(statusOf({ status: "dnd" }, true), "dnd");
assert.equal(statusOf({ status: "dnd" }, false), "offline");

const users = ["a", "b", "c", "d"].map((id) => ({ id, status: id === "d" ? "invisible" : "online" }));
const groups = memberGroups(server, users, new Set(["a", "b", "c", "d"]));
assert.deepEqual(groups.map((g) => [g.title, g.list.map((u) => u.id).join("")]), [["Staff", "a"], ["VIP", "b"], ["Online", "c"], ["Offline", "d"]]);
const { asMember } = await import("./roles.ts");
const anna = { id: "a", name: "anna", avatar: "g.png", bio: "ciao", color: "#000000" };
const local = { profiles: { a: { nickname: "Capitana", bio: "", avatar: null } } };
assert.deepEqual(asMember(local, anna), { ...anna, name: "Capitana" }, "i campi vuoti usano il profilo globale");
assert.equal(asMember({ profiles: {} }, anna), anna);
console.log("ruoli: ok");
