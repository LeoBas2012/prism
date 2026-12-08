// Uso: node src/services/emoji.test.mjs
import assert from "node:assert/strict";
import { preview } from "./alerts.ts";
import { assetName, customReaction, expandEmoji } from "./emoji.ts";

const list = [{ name: "gatto", url: "https://x/g.webp" }];
assert.equal(expandEmoji("ciao :gatto: e :cane:", list), "ciao ![:gatto:](https://x/g.webp) e :cane:");
assert.equal(expandEmoji("`:gatto:` ```\n:gatto:\n``` :gatto:", list), "`:gatto:` ```\n:gatto:\n``` ![:gatto:](https://x/g.webp)");
assert.equal(expandEmoji("alle 12:30:00", list), "alle 12:30:00");
assert.deepEqual(customReaction(":gatto:https://x/g.webp"), list[0]);
assert.equal(customReaction("🔥"), null);
assert.equal(assetName("Mio Gatto (2).PNG"), "mio_gatto_2");
assert.equal(preview("ciao ![:gatto:](https://x/g.webp)"), "ciao :gatto:");
assert.equal(preview("![sticker:festa](https://x/s.webp)"), "Sticker festa");
console.log("emoji: ok");
