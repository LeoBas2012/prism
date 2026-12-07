# Prism

Chat desktop in stile "Dark Liquid Glass": Tauri v2, React, TypeScript, SQLite.

## Comandi

    npm install
    npm run tauri dev      # app in sviluppo
    npm run tauri build    # installer in src-tauri/target/release/bundle
    cargo test --manifest-path src-tauri/Cargo.toml

Servono Node.js, Rust, (su Windows) gli strumenti C++ di Visual Studio e un file `.env` con
`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` e `VITE_LIVEKIT_URL`.

    node --env-file=.env supabase/tests/rls.test.mjs   # sicurezza e realtime sul progetto collegato

## Struttura

    src/components   interfaccia
    src/stores       stato (Zustand)
    src/services     Supabase e impostazioni locali
    supabase         migrazioni, funzione livekit-token, test
    src-tauri/src    impostazioni locali in SQLite

Account, server e messaggi stanno su Supabase; le impostazioni in `%APPDATA%pp.prism.chatprism.db`.

## Aggiornamenti (GitHub Releases)

L'app controlla all'avvio se c'è una versione nuova e mostra "Aggiorna" nella barra del titolo.

1. Una volta sola: in `src-tauri/tauri.conf.json` sostituire `OWNER/prism` con il repository GitHub
   (deve essere pubblico, altrimenti l'app non può scaricare).
2. Alzare la versione in `tauri.conf.json`, `Cargo.toml` e `package.json`.
3. In PowerShell:

       $env:TAURI_SIGNING_PRIVATE_KEY = "$HOME\.tauri\prism.key"
       $env:TAURI_SIGNING_PRIVATE_KEY_PASSWORD = ""
       npm run release

4. Creare la release con tag `v<versione>` allegando i due installer e `latest.json`
   (da `src-tauri/target/release/bundle`).

La chiave `~/.tauri/prism.key` non va in Git. Va conservata: senza, le app installate rifiutano gli aggiornamenti.

## Password dimenticata

L'app manda un codice via email. Richiede un server SMTP configurato su Supabase (il piano gratuito
non permette di personalizzare l'email con il provider predefinito). In alternativa, chi gestisce il progetto:

    node --env-file=.env scripts/reset-password.mjs email@esempio.it
