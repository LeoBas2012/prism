// Ogni suono della soundboard ha il suo file, e i grilli (tagliati a 3 secondi, 128 kbps) restano brevi.
import assert from "node:assert/strict";
import { existsSync, statSync } from "node:fs";
import { BOARD_SOUNDS, isSoundId } from "./boardSounds.ts";

for (const { id } of BOARD_SOUNDS) assert.ok(existsSync(new URL(`../../public/sounds/${id}.mp3`, import.meta.url)), `manca ${id}.mp3`);
assert.ok(statSync(new URL("../../public/sounds/cricket.mp3", import.meta.url)).size <= 4 * 16000, "grilli più lunghi di 4 secondi");
assert.ok(isSoundId("quack") && !isSoundId("../x"));
console.log("boardSounds: ok");
