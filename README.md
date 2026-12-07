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

## Password dimenticata

L'app manda un codice via email. Richiede un server SMTP configurato su Supabase (il piano gratuito
non permette di personalizzare l'email con il provider predefinito). In alternativa, chi gestisce il progetto:

    node --env-file=.env scripts/reset-password.mjs email@esempio.it
