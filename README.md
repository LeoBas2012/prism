<div align="center">

<img src="assets/prism-icon.svg" width="96" alt="">

# Prism

**Chat desktop per il tuo gruppo di amici, in stile "Dark Liquid Glass".**

Server, canali, messaggi diretti, vocale e condivisione schermo.
Tauri v2 · React · TypeScript · Supabase · LiveKit

<img src="docs/images/chat.png" width="900" alt="Un canale testuale di Prism">

</div>

## Cosa fa

- **Server e canali** testuali e vocali, ingresso con codice invito
- **Chat in tempo reale** con Markdown, risposte, reazioni, emoji, menzioni, allegati e immagini
- **Messaggi vocali**, e audio e video che si ascoltano e guardano in chat
- **Messaggi diretti**, presenza online e "sta scrivendo"
- **Vocale** con webcam, condivisione schermo, scelta dei dispositivi e volume per persona
- **Chiamate dirette** con squillo e notifica
- **Spoiler** con `||testo||`
- **Sfondi** a gradiente o una tua immagine per tutta la finestra, colore di accento e intensità del vetro
- **Profili**: avatar e banner animati, cornici, effetti, badge, e nickname, avatar e bio diversi per ogni server
- **Suoni e notifiche di Windows** per messaggi diretti e menzioni
- **Ricerca rapida** con Ctrl K
- **Ruoli e canali privati**, riordino, messaggi fissati, stato e bio
- **Non letti, ricerca, anteprime dei link e GIF**
- **Push-to-talk, scorciatoie globali e overlay** sopra i giochi (in finestra o senza bordi)
- **Temi**: colore di accento e intensità del vetro
- **Aggiornamenti automatici** da GitHub Releases

| Accesso | Ricerca rapida |
| --- | --- |
| <img src="docs/images/accesso.png" alt="Schermata di accesso"> | <img src="docs/images/ricerca.png" alt="Ricerca rapida"> |

## Installazione (Windows)

Scarica `Prism_x.y.z_x64-setup.exe` dall'ultima [release](../../releases/latest).
L'installer non è firmato con un certificato: se compare SmartScreen, "Ulteriori informazioni" → "Esegui comunque".

## Registrarsi

Chiunque può creare un account con nome, email e password, e conferma l'email. Ha un suo server, in cui può invitare altri.
Per entrare nel server di un amico serve il suo **codice invito** ("Invita amici"): si inserisce con **+** nella barra dei server.

I limiti, per proteggere la quota gratuita di Supabase: 100 account in totale, 3 server per account, 200 MB di allegati per account.

## Sviluppo

Servono Node.js, Rust e gli strumenti C++ di Visual Studio, più un progetto
[Supabase](https://supabase.com) e uno [LiveKit](https://livekit.io).

    npm install
    cp .env.example .env     # poi inserire i propri valori
    npm run tauri dev        # app in sviluppo
    npm run tauri build      # installer in src-tauri/target/release/bundle

Per preparare Supabase:

    npx supabase login
    npx supabase link --project-ref <ref>
    npx supabase db push
    npx supabase secrets set LIVEKIT_API_KEY=... LIVEKIT_API_SECRET=...
    npx supabase functions deploy livekit-token

Test:

    cargo test --manifest-path src-tauri/Cargo.toml
    node src/services/alerts.test.mjs
    node --env-file=.env supabase/tests/rls.test.mjs   # sicurezza e realtime sul progetto collegato

## Struttura

    src/components   interfaccia
    src/stores       stato (Zustand)
    src/services     Supabase, suoni, notifiche, impostazioni locali
    supabase         migrazioni, funzione livekit-token, test
    src-tauri/src    impostazioni locali in SQLite

Account, server e messaggi stanno su Supabase; le impostazioni in `%APPDATA%\app.prism.chat\prism.db`.

## Segreti

`.env` e la chiave di firma non vanno mai in Git. Nell'app finiscono solo le variabili `VITE_*`
(indirizzi e chiave `anon`, pubblici per natura: i dati sono protetti dalle policy RLS).
I segreti di LiveKit restano nella funzione Supabase.

## Pubblicare un aggiornamento

All'avvio l'app controlla se c'è una versione nuova e mostra "Aggiorna" nella barra del titolo.
Funziona solo con il repository **pubblico**: da privato GitHub non lascia scaricare le release.

1. Alzare la versione in `src-tauri/tauri.conf.json`, `Cargo.toml` e `package.json`.
2. In PowerShell:

       $env:TAURI_SIGNING_PRIVATE_KEY = "$HOME\.tauri\prism.key"
       $env:TAURI_SIGNING_PRIVATE_KEY_PASSWORD = ""
       npm run release

3. Creare la release con tag `v<versione>` allegando i due installer, e `latest.json`
   (da `src-tauri/target/release/bundle`).

La chiave `~/.tauri/prism.key` va conservata: senza, le app installate rifiutano gli aggiornamenti.

## Password dimenticata

L'app manda un codice via email. Richiede un server SMTP configurato su Supabase (il piano gratuito
non permette di personalizzare l'email con il provider predefinito). In alternativa, chi gestisce il progetto:

    node --env-file=.env scripts/reset-password.mjs email@esempio.it
