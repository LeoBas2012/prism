// Uso: node src/services/alerts.test.mjs
import assert from "node:assert/strict";
import { alertFor, clock, mediaKind, preview, voiceName, voiceSeconds, wave, waveOf } from "./alerts.ts";

const base = { content: "ciao", dm: false, open: true, focused: true, myName: "anna" };
const check = (over, sound, notify) => assert.deepEqual(alertFor({ ...base, ...over }), { sound, notify }, JSON.stringify(over));

check({}, false, false);
check({ dm: true }, false, false);
check({ open: false }, true, false);
check({ focused: false }, true, false);
check({ focused: false, dm: true }, true, true);
check({ focused: false, content: "ehi @Anna" }, true, true);
check({ open: false, content: "ehi @anna" }, true, false);

assert.equal(preview("guarda ![foto.png](https://x/y.png)"), "guarda 📎 foto.png");
assert.equal(preview("a".repeat(200)).length, 140);
assert.equal(preview("**Serata** con le *idee* e `codice` ~~no~~"), "Serata con le idee e codice no");
assert.equal(preview("nome_con_trattini e 2 * 3 * 4"), "nome_con_trattini e 2 * 3 * 4");
assert.equal(preview("```js\nlet a;\n```").trim(), "let a;");
assert.equal(preview(`[${voiceName(12.4)}](https://x/v)`), "🎤 Messaggio vocale");
assert.equal(voiceSeconds(voiceName(0.2)), 1);
assert.equal(voiceSeconds("canzone.mp3"), null);
const levels = Array.from({ length: 100 }, (_, i) => (i % 10) / 10);
const w = waveOf(levels);
assert.match(w, /^[0-9a-z]{32}$/);
assert.equal(voiceSeconds(voiceName(12, w)), 12, "il nome con la forma d'onda resta un vocale");
assert.equal(wave(voiceName(12, w)).length, 32);
assert.equal(wave(voiceName(3)).length, 32, "senza forma d'onda ne esiste una di riserva");
assert.equal(waveOf([]).length, 32, "registrazione senza livelli");
assert.deepEqual(["a.MP3", "v.weba", "f.webm", "f.mp4", "d.pdf"].map(mediaKind), ["audio", "audio", "video", "video", null]);
assert.equal(clock(75.9), "1:15");
console.log("avvisi: ok");
