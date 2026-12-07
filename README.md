# Prism

Chat desktop in stile "Dark Liquid Glass": Tauri v2, React, TypeScript, SQLite.

## Comandi

    npm install
    npm run tauri dev      # app in sviluppo
    npm run tauri build    # installer in src-tauri/target/release/bundle
    cargo test --manifest-path src-tauri/Cargo.toml

Servono Node.js, Rust e (su Windows) gli strumenti C++ di Visual Studio.

## Struttura

    src/components   interfaccia
    src/stores       stato (Zustand)
    src/services     database (api.ts) e rete futura (transport.ts)
    src/mocks        server, canali e utenti finti
    src-tauri/src    comandi Rust e SQLite

I dati stanno in `%APPDATA%\app.prism.chat\prism.db`.
