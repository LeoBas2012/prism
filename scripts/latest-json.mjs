// Dopo `npm run release`: scrive il latest.json da allegare alla release GitHub insieme agli installer.
import { readFileSync, writeFileSync } from "node:fs";

const { version, plugins } = JSON.parse(readFileSync("src-tauri/tauri.conf.json", "utf8"));
const base = plugins.updater.endpoints[0].replace("latest/download/latest.json", `download/v${version}`);
const dir = "src-tauri/target/release/bundle";
const asset = (path) => ({
  url: `${base}/${path.split("/")[1]}`,
  signature: readFileSync(`${dir}/${path}.sig`, "utf8"),
});
const nsis = asset(`nsis/Prism_${version}_x64-setup.exe`);
const msi = asset(`msi/Prism_${version}_x64_en-US.msi`);
const platforms = { "windows-x86_64": nsis, "windows-x86_64-nsis": nsis, "windows-x86_64-msi": msi };
writeFileSync(`${dir}/latest.json`, JSON.stringify({ version, pub_date: new Date().toISOString(), platforms }, null, 2));
console.log(`${dir}/latest.json`);
