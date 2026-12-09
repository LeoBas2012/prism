// Uso: node src/services/activity.test.mjs
import assert from "node:assert/strict";
import { boardItems, kindOf, TITLES, trisGame } from "./activity.ts";
import { chessGame } from "./chessGame.ts";

let n = 0;
const e = (user, data) => ({ id: ++n, user, data });
assert.equal(kindOf(TITLES.chess), "chess");
assert.equal(kindOf("**Tris**"), null);

const drawn = [e("b", { t: "line", points: [1, 2], color: "red;x", width: 999 }), e("b", { t: "line", points: ["1", 2] }), e("b", { t: "clear" })];
const items = boardItems(drawn, "a");
assert.equal(items.length, 1, "solo il creatore cancella, i dati rotti si scartano");
assert.deepEqual([items[0].color, items[0].width], ["#111111", 60]);
assert.equal(boardItems([...drawn, e("a", { t: "clear" })], "a").length, 0);

const move = (u, cell) => e(u, { t: "move", cell });
const tris = [move("a", 0), e("b", { t: "join" }), e("c", { t: "join" }), move("b", 3), move("a", 0), move("c", 4), move("b", 3), move("a", 1), move("b", 4), move("a", 2), move("b", 5)];
const t = trisGame(tris, "a");
assert.deepEqual([t.guest, t.winner, t.over, t.cells[5]], ["b", 0, true, null]);
assert.equal(trisGame([...tris, e("c", { t: "reset" })], "a").winner, 0, "un estraneo non azzera");
assert.equal(trisGame([...tris, e("b", { t: "reset" })], "a").over, false);

const mv = (u, from, to) => e(u, { t: "move", from, to });
const c = chessGame([e("b", { t: "join" }), mv("b", "e7", "e5"), mv("a", "e2", "e5"), mv("a", "f2", "f3"), mv("b", "e7", "e5"), mv("a", "g2", "g4"), mv("b", "d8", "h4")], "a");
assert.equal(c.game.isCheckmate(), true);
console.log("attività: ok");
