// Uso: node src/services/watch.test.mjs
import assert from "node:assert/strict";
import { expected, watchState, youtubeLink } from "./watch.ts";

assert.deepEqual(youtubeLink("https://music.youtube.com/watch?v=dQw4w9WgXcQ&list=RDAMVM"), { video: "dQw4w9WgXcQ" });
assert.deepEqual(youtubeLink("https://youtu.be/dQw4w9WgXcQ?t=3"), { video: "dQw4w9WgXcQ" });
assert.deepEqual(youtubeLink("https://www.youtube.com/playlist?list=PL1234567890ab"), { list: "PL1234567890ab" });
for (const bad of ["https://evil.com/watch?v=dQw4w9WgXcQ", "http://youtube.com/watch?v=dQw4w9WgXcQ", "ciao", "https://youtube.com/watch?v=x"]) assert.equal(youtubeLink(bad), null, bad);

let id = 0;
const e = (at, data) => ({ id: ++id, user: "a", at, data });
const events = [e(1000, { t: "add", video: "dQw4w9WgXcQ", title: "Uno" }), e(2000, { t: "add", video: "bad" }), e(3000, { t: "add", video: "aaaaaaaaaaa", title: "Due" })];
let s = watchState(events);
assert.deepEqual([s.queue.length, s.current.title, s.playing], [2, "Uno", true]);
assert.equal(expected(s, 11_000), 10);

s = watchState([...events, e(5000, { t: "pause", track: 1, at: 42 })]);
assert.equal(expected(s, 99_000), 42);

const ended = [...events, e(6000, { t: "ended", track: 1 }), e(6100, { t: "ended", track: 1 }), e(6200, { t: "pause", track: 1, at: 5 })];
s = watchState(ended);
assert.deepEqual([s.current.title, s.playing], ["Due", true], "il doppio avviso di fine non salta un brano");
assert.equal(watchState([...ended, e(7000, { t: "remove", track: 3 })]).current, null);
console.log("insieme: ok");
