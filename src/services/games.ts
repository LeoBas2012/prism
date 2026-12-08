// shortcut: elenco fisso, aggiungere i giochi del gruppo quando mancano. Solo il nome del gioco lascia il PC.
const GAMES: Record<string, string> = {
  "minecraft.windows.exe": "Minecraft",
  "fortniteclient-win64-shipping.exe": "Fortnite",
  "valorant-win64-shipping.exe": "VALORANT",
  "league of legends.exe": "League of Legends",
  "cs2.exe": "Counter-Strike 2",
  "robloxplayerbeta.exe": "Roblox",
  "rocketleague.exe": "Rocket League",
  "gta5.exe": "GTA V",
  "gta5_enhanced.exe": "GTA V",
  "fc25.exe": "EA SPORTS FC",
  "fc26.exe": "EA SPORTS FC",
  "r5apex.exe": "Apex Legends",
  "r5apex_dx12.exe": "Apex Legends",
  "overwatch.exe": "Overwatch 2",
  "terraria.exe": "Terraria",
  "stardew valley.exe": "Stardew Valley",
  "among us.exe": "Among Us",
  "eldenring.exe": "Elden Ring",
  "rustclient.exe": "Rust",
  "dota2.exe": "Dota 2",
  "genshinimpact.exe": "Genshin Impact",
  "fallguys_client_game.exe": "Fall Guys",
};

/** Gioco aperto, dall'uscita CSV di `tasklist`. */
export function gameFrom(csv: string): string | null {
  for (const line of csv.split("\n")) {
    const cells = line.trim().slice(1, -1).split('","');
    const name = cells[0]!.toLowerCase();
    if (GAMES[name]) return GAMES[name];
    // Minecraft Java è un programma Java: lo dice il titolo della finestra.
    if (name === "javaw.exe" && cells.at(-1)!.startsWith("Minecraft")) return "Minecraft";
  }
  return null;
}
