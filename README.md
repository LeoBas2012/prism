<div align="center">

<img src="assets/prism-icon.svg" width="96" alt="">

# Prism

**La chat desktop per il tuo gruppo di amici: gratis, open source, senza abbonamenti,customizabile.**

Amici, server, thread, forum, chiamate, vocale, webcam e condivisione schermo, in stile "Dark Liquid Glass",
con un aspetto che cambi come vuoi.

[**Scarica per Windows, Mac e Linux**](../../releases/latest) · [**Provalo nel browser**](https://leobas2012.github.io/prism/) · Tauri v2 · React · TypeScript · Supabase · LiveKit

<img src="docs/images/demo.gif" width="800" alt="Prism in azione: chat di un server, nuovo canale, aspetto e Gemini che risponde">

<img src="docs/images/chat.png" width="900" alt="Un canale testuale con ruoli, reazioni, codice, spoiler e menzioni">

</div>

## Novità della 0.9.0

La versione "rivale di Discord": moderazione, negozio, community, lingue, voce, Gemini, notifiche push e sicurezza. Android escluso (il telefono usa la versione web).

### Bot utili

- Oltre **30 bot** a comando, senza installare niente: giochi (`/quiz`, `/trivia`, `/impiccato`, `/indovina`, `/torneo`, `/classifica`), utilità (`/ricorda`, `/converti`, `/calcola`, `/fuso`, `/pomodoro`, `/traduci`, `/riassunto`), notizie (`/rss`, `/meteo`, `/prezzo`, `/github`, `/video`, `/oroscopo`, `/frase`), moderazione (`/benvenuto`, `/filtro`, `/log`, `/ruolo`, `/riepilogo`), media (`/coda`, `/preferiti`, `/film`, `/consigli`, `/ricetta`) e divertimento (`/battuta`, `/ricorrente`, `/compleanno`). `/bot` mostra l'elenco
- **Crea il tuo bot con Gemini**: scrivi `@gemini crea un bot`, dagli nome, compito e comando, e tutti i membri del server lo usano subito

### Sicurezza e sviluppatori

- Verifica in due passaggi con un'app di autenticazione: chi l'attiva non legge né scrive messaggi senza il codice, nemmeno con la password rubata (lo impone il database).
- Dispositivi: elenco e "esci da tutti gli altri".
- Messaggi privati cifrati (facoltativi, un lucchetto per conversazione), con chiave di backup da conservare.
- Chiavi API personali per bot e programmi tuoi: `POST /functions/v1/api` con `me`, `send`, `messages`; stessi permessi e limiti dell'utente.
- Scarica i tuoi dati in un file; nome GitHub (non verificato) sul profilo.
- Non fatti: Steam e Spotify (servono chiavi tue).

### Notifiche

- Notifiche push sul web e sul telefono (Impostazioni → Suoni e notifiche): menzioni e messaggi privati anche con l'app chiusa. Su iPhone serve l'app aggiunta alla Home.
- Ore di silenzio (nessuna push in quell'intervallo) e "Non disturbare" sempre rispettato.
- Silenzia un canale o una conversazione dalla campanella in alto: né suoni né notifiche.
- La chiave privata delle push sta solo sul server (segreto della funzione `push`).

### Gemini negli strumenti

- "Cosa mi sono perso": riassunto dei messaggi non letti del canale (icona a stella in alto).
- Ricerca per significato (spunta in Cerca, poi Invio): Gemini cerca tra gli ultimi 400 messaggi.
- Controllo IA per i moderatori: suggerisce i messaggi che sembrano contro le regole, decide una persona.
- Avatar disegnato da Gemini (in SVG, trasformato in PNG) dalle impostazioni del profilo.
- Usano la chiave Gemini sul server e gli stessi limiti (5 al minuto, 40 al giorno).

### Voce e video

- Canali palco: parlano solo gli speaker, gli altri ascoltano e alzano la mano; chi gestisce i canali li fa salire.
- Sfondo sfocato sulla webcam (resta nitido il centro dell'immagine, non riconosce la persona).
- Registrazione dell'audio della chiamata sul tuo computer, con avviso a tutti nella stanza.
- Sottotitoli in diretta (servono il servizio vocale del sistema e il consenso di chi parla: ognuno trascrive solo sé stesso).
- Già c'erano: webcam, videochiamate private, tasto per parlare, soppressione rumore, YouTube insieme.

### Community

- Elenco dei server pubblici: il proprietario pubblica il server con una descrizione, gli altri lo trovano dal + e ci entrano con un clic.
- Indirizzo d'invito scelto da te (come `prism-amici`).
- Eventi con data e canale, con "Partecipo", raggruppati per giorno.
- Canali annunci seguibili: i messaggi di un canale community di un server pubblico arrivano copiati nel canale di un altro server.
- Domande di benvenuto, con ruoli senza permessi dati in base alle risposte.
- Livelli e classifica (si attivano per server), modelli di server (canali e ruoli) da copiare con un codice.

### Chat e lingue

- Messaggi programmati, che si cancellano da soli dopo un tempo, bozze salvate per ogni canale.
- Cronologia delle modifiche, segnalibri, "segna come non letto", traduzione di un messaggio con Gemini.
- Ricerca con filtri: `da:nome in:canale ha:immagine prima:2026-12-31 dopo:2026-01-01`.
- Codice colorato nei blocchi con i tre apici.
- Prism in italiano, inglese, spagnolo, francese, tedesco e portoghese (Impostazioni → Interfaccia → Lingua). Messaggi e testi dei bot restano come sono scritti.
- Chi può gestire i canali può eliminarli (resta sempre almeno un canale).

### Moderazione

- **Permessi dei ruoli**: espellere, bannare, silenziare, eliminare i messaggi degli altri, vedere il registro. Solo il proprietario crea e assegna i ruoli; un moderatore non può colpire il proprietario né un altro moderatore
- **Ban** con motivo e riammissione, **silenzio (timeout)** da 10 minuti a 4 settimane, **modalità lenta** per canale (5 secondi – 1 ora)
- **Segnalazioni**: ogni membro segnala un messaggio, i moderatori lo eliminano o chiudono la segnalazione
- **Registro** delle azioni di moderazione (si cancella dopo 90 giorni) e **quarantena** per gli account nuovi (0–72 ore, con approvazione manuale)
- Nei canali community possono scrivere anche **interi ruoli**

### Negozio e profilo

- **Negozio gratuito** in Impostazioni: temi e cornici dell’avatar, con **Installa e usa** in un clic. Ce ne sono già 21 di Prism e puoi pubblicare i tuoi; la libreria è la stessa su ogni dispositivo. Un oggetto contiene solo colori e numeri, mai codice
- **Importa da BetterDiscord**: scegli un file `.theme.css` e Prism ne prende i colori (resta privato). Il resto del CSS parla di elementi di Discord che in Prism non esistono, quindi non viene usato
- **CSS personalizzato** per chi lo sa scrivere (senza `url(` né `@import`, solo sul tuo PC)
- **Profilo**: stato con scadenza (30 minuti, 1 ora, 4 ore, oggi) e distintivi che si guadagnano (Pioniere, Veterano, Costruttore, Chiacchierone, Creatore)

## Novità della 0.8.2

- **24 cornici** per l'avatar (anelli colorati, corona, aureola, orecchie da gatto e da coniglio, corna, cuori, stelle in orbita…) e **18 effetti** per la scheda (pioggia, neve, lucciole, neon, glitch, bolle, petali…)
- Due temi: **Prism** (gradiente viola con vetro, quello di partenza) e **Dark** (il vecchio aspetto), più "Il mio gradiente"
- Muovendo uno slider o un colore nelle impostazioni, la finestra diventa **semi-trasparente**: vedi subito l'effetto su Prism
- **Soundboard** con i suoni veri (air horn, quack, applauso, grilli da 3 secondi, sad trombone, ba dum tss): puoi premere più volte di seguito, si sovrappongono
- Impostazione **Volume della soundboard**, per abbassare i suoni degli altri

## Novità della 0.8.1

- L'importazione da Discord con il solo link d'invito porta anche il canale dell'invito e i **vocali** (se il server ha attivato il widget)
- **Community** si sceglie alla creazione del canale, con il **+**
- Il tema di partenza è il **gradiente viola** con vetro e tinta dei pannelli; il vecchio aspetto resta come tema "Dark"

## Novità della 0.8.0

- **Importa un server Discord**: basta il link d'invito per nome e immagine, il bot (facoltativo) porta anche i canali
- **Gemini** è un contatto, conosce la discussione e sa spiegare Prism
- **Finestra di aggiornamento** all'avvio, quando c'è una versione nuova
- **Suoni predefiniti** (air horn, quack, applausi, grilli, sad horn, ba dum tss) e icone vettoriali al posto delle emoji
- **Anteprime in chat** di lavagna, tris, scacchi e YouTube, vocali con forma d'onda, canali più grandi, avvio più leggero
- Bottoni di vetro liquido, bottoni "Scegli file" riconoscibili, interfaccia più pulita

## Novità della 0.7.2

- **Prism Official**: aggiornamenti, aiuto e feedback, per tutti gli account
- Canali **community**, dove scrivono solo le persone scelte
- **Immagine del server**, anche GIF
- In chiamata puoi **togliere** le funzionalità che hai aggiunto

## Novità della 0.7.0

- **Lavagna** dal vivo, **tris** e **scacchi**, con `/` o "Aggiungi funzionalità"
- **YouTube e musica insieme**, con coda e pausa uguali per tutti
- **`@gemini`**: fai una domanda all'intelligenza artificiale in chat
- **Sondaggi** a pulsanti, **durata** della chiamata, finestrella delle `@` e **gioco in corso**
- Prism anche [**sul telefono**](#sul-telefono-in-prova), in prova

## Perché Prism invece di Discord

Prism è un progetto piccolo, pensato per un gruppo di amici. Per quell'uso ha dei vantaggi concreti:

| | Prism | Discord |
| --- | --- | --- |
| Prezzo | Tutto gratis | Gratis, con funzioni riservate a Nitro (a pagamento) |
| Avatar animato e banner | ✅ Gratis | Nitro |
| Avatar e bio diversi per ogni server | ✅ Gratis | Nitro (gratis solo il nickname) |
| Cornici avatar ed effetti profilo | ✅ Gratis | Acquisti nello shop o Nitro |
| Temi a gradiente e sfondo con una tua immagine | ✅ Gratis | Temi colorati con Nitro |
| Carattere, angoli, disposizione e suoni a scelta | ✅ Nell'app | Scelta molto più limitata |
| Schermo a 1080p 60 fps | ✅ Gratis | Nitro |
| Emoji e sticker personalizzati ovunque | ✅ Gratis | Fuori dal loro server serve Nitro |
| Super reazioni e soundboard di tutti i server | ✅ Gratis | Nitro |
| Messaggi lunghi | 4.000 caratteri | 2.000 (4.000 con Nitro) |
| Pubblicità e contenuti sponsorizzati | Nessuno | Presenti |
| Codice sorgente | Aperto (licenza MIT) | Chiuso |
| I tuoi dati | Puoi usare un tuo progetto Supabase e LiveKit, [compilando l'app](#sviluppo) | Solo sui server di Discord |
| Installer | circa 5 MB | molto più grande |

Il confronto è aggiornato a dicembre 2026: piani e prezzi di Discord cambiano, fa fede la
[pagina ufficiale di Nitro](https://discord.com/nitro).

### Dove Discord resta migliore

Per scegliere bene serve sapere anche questo:

- Discord ha app complete per telefono, Mac e Linux; Prism ha l'app per **Windows**, **Mac** e **Linux** (le ultime due sono nuove e in prova), e su telefono c'è solo una [versione web in prova](#sul-telefono-in-prova).
- Discord ha migliaia di bot pronti da aggiungere; Prism ha webhook, oltre 30 bot a comando e bot che crei con Gemini.
- Con Nitro si caricano file molto più grandi: in Prism il limite è 25 MB a file.
- Il progetto pubblico di Prism ha dei [limiti](#registrarsi) (100 account in tutto).
- **Privacy:** la crittografia end-to-end c'è solo nei messaggi privati e solo se la attivi (il lucchetto); canali e server restano leggibili da chi gestisce il progetto Supabase:
  se è importante, usa un tuo progetto. Le chiamate passano dai server LiveKit.

## Tutte le funzionalità

### Amici

- Aggiungi chiunque con il suo **nome utente**, anche senza server in comune
- Chi sta in un tuo server ma non è tuo amico ti arriva come **richiesta**: accetti (o rispondi) e diventate amici, oppure la ignori senza che lo sappia
- Le **chiamate** si fanno solo tra amici

### Server, canali e ruoli

- Server con canali **testuali e vocali**; si entra con un **codice invito**, che il proprietario può rigenerare
- **Ruoli** colorati, con i permessi di fissare messaggi e gestire i canali
- **Canali privati**, visibili solo ai ruoli o alle persone scelte
- Riordino dei canali trascinandoli, ed espulsione dei membri
- **Immagine del server**, anche GIF animata
- **Importa da Discord** (con **+**): basta il link d'invito per prendere nome, immagine, canale dell'invito e vocali. Con un bot creato da te
  (facoltativo) si importano anche tutti i canali, vocali, forum e annunci; non i messaggi né i membri. Il token serve una volta e non viene salvato
- Canali **community** (si scelgono quando crei il canale): scrivono solo il proprietario e le persone scelte, gli altri leggono e reagiscono
- **Prism Official**: il server a cui ogni account è iscritto, con aggiornamenti, aiuto e feedback.
  Lì non si vede l'elenco degli altri iscritti; chi scrive nel feedback è visibile a tutti

### Thread, forum e bot

- **Thread**: da un messaggio si apre una discussione a parte
- Canali **forum**: ogni post è una discussione con il suo titolo
- **Comandi**: `/dado 2d20`, `/moneta`, `/sondaggio Domanda | sì | no`
- **Bot** a comando (giochi, promemoria, meteo, notizie, moderazione…): `/bot` ne mostra l'elenco. Con `@gemini crea un bot` ne crei uno tuo, valido per tutto il server
- **Webhook**: il proprietario crea un indirizzo segreto con cui GitHub, un server di gioco o uno script scrivono in un canale
  (formato compatibile con i webhook di Discord)

### Chat

- Messaggi in tempo reale con **grassetto, corsivo, blocchi di codice** e `||spoiler||`
- Risposte, reazioni, emoji, **menzioni** con `@nome`, messaggi fissati, modifica ed eliminazione
- **Messaggi vocali**; audio e video si ascoltano e guardano in chat
- Allegati e immagini fino a 25 MB, anteprime dei link e di YouTube
- **Browser di GIF e sticker** (Giphy e quelli dei tuoi server)
- **Emoji e sticker personalizzati**, anche animati: li aggiunge chi gestisce il server, li usi ovunque
- **Super reazioni** che esplodono e restano illuminate
- **Non letti** e menzioni segnalati, "sta scrivendo", **ricerca** nei messaggi con salto al punto giusto
- Scrivendo `@` compare la **finestrella dei membri**
- **Gemini**: cercalo tra gli amici (`gemini`) e scrivigli nei messaggi diretti, oppure scrivi `@gemini` e la domanda in un canale.
  Risponde l'intelligenza artificiale di Google. Conosce la discussione: se rispondi a un messaggio e scrivi
  "@gemini è vero?" sa cosa ha detto la persona. Conosce anche Prism, quindi puoi chiedergli come funziona l'app.
  A Google arrivano la domanda, il messaggio a cui rispondi e gli ultimi messaggi della conversazione (solo quelli che vedi tu);
  con il piano gratuito può usarli per migliorare i suoi modelli: niente dati personali né segreti nelle domande.
  Limite: 5 domande al minuto e 40 al giorno a testa
- **Sondaggi** con pulsanti e percentuali, a voto singolo, anche nei canali vocali
- **Ctrl K** per saltare a server, canali e persone

<img src="docs/images/ricerca.png" width="900" alt="Ricerca rapida con Ctrl K">

### Funzionalità da aggiungere (lavagna e giochi)

Con `/` o con il pulsante **Aggiungi funzionalità**, nelle chat e nei canali vocali:

- **Lavagna** dal vivo: disegno e testo; il creatore decide chi può scrivere ed è l'unico che cancella tutto
- **Tris** e **scacchi** tra due persone: chi preme "Gioco io" per primo sfida il creatore
- **YouTube e musica insieme**: incolli il link di un video, di un brano di YouTube Music o di una playlist;
  pausa, salti e coda valgono per tutti, il volume solo per te. Il lettore resta in un angolo mentre chatti
- **Sondaggio**

### Chiamate, vocale e schermo

- **Chiamate dirette** dai messaggi privati, con squillo e notifica di Windows
- Canali vocali con **webcam** e **condivisione schermo** a 720p, 1080p o 1080p 60 fps
- **Soundboard**: i suoni di tutti i tuoi server, sentiti da chi è in chiamata
- **Durata** della chiamata sempre in vista
- **Suoni già pronti** nella soundboard (air horn, quack, applauso, grilli, sad horn, ba dum tss), in ogni server: si può spammare, e il volume si regola nelle impostazioni
- Volume regolabile per ogni persona (fino al 200%), scelta di microfono e uscita
- Soppressione del rumore e cancellazione dell'eco
- **Push-to-talk**, scorciatoie globali a tua scelta (Ctrl+Shift+M per mutarsi, Ctrl+Shift+D per l'audio) e **overlay** sopra i giochi in finestra
  o senza bordi (Ctrl+Shift+O per spostarlo)

| Canale vocale | Chiamata in arrivo |
| --- | --- |
| <img src="docs/images/vocale.png" alt="Canale vocale con volume per persona"> | <img src="docs/images/chiamata.png" alt="Avviso di chiamata in arrivo"> |

### Profili

- **Avatar e banner**, anche GIF animate
- **Profilo diverso per ogni server**: nickname, avatar e bio
- 24 cornici attorno all'avatar, 18 effetti animati sulla scheda (costellazione, pioggia, neve, lucciole, neon, glitch…), **badge** ed etichetta accanto al nome
- Stato (online, assente, non disturbare, invisibile), messaggio di stato e bio
- **A cosa stai giocando**, se lo accendi nel profilo (app Windows, elenco di giochi noti)

| Scheda di un membro | Il tuo profilo |
| --- | --- |
| <img src="docs/images/profilo.png" alt="Scheda utente con banner, cornice ed etichetta"> | <img src="docs/images/impostazioni-profilo.png" alt="Impostazioni del profilo con anteprima"> |

<img src="docs/images/cornici.png" width="900" alt="Le 24 cornici dell'avatar">

<img src="docs/images/effetti.png" width="900" alt="I 18 effetti della scheda">

### Aspetto

- Sfondi a **gradiente** o una **tua immagine** per tutta la finestra
- **Colori tuoi**: accento, tinta dei pannelli, gradiente a due colori e intensità dell'effetto vetro
- **Interfaccia**: cinque caratteri, grandezza del testo, angoli, messaggi compatti, avatar squadrati,
  animazioni spente, larghezza della lista canali e **layout specchiato** (server e canali a destra)
- **Suoni**: volume, quattro stili, cosa deve suonare, suono dei messaggi e suoneria presi da un tuo file
- **Scorciatoie**: scegli i tasti per microfono, audio e overlay
- Un pulsante riporta tutto all'aspetto originale

<img src="docs/images/personalizzato.png" width="900" alt="Prism con colori, carattere, avatar e disposizione cambiati">

| Sfondo "Aurora" | Impostazioni dell'aspetto |
| --- | --- |
| <img src="docs/images/sfondo.png" alt="La chat con lo sfondo Aurora"> | <img src="docs/images/impostazioni-aspetto.png" alt="Scelta di colore, sfondo e vetro"> |

### Comodità

- Notifiche di Windows per messaggi diretti, menzioni e chiamate, con "Non disturbare" per il silenzio
- **Aggiornamenti automatici**: quando esce una versione nuova compare "Aggiorna"

<img src="docs/images/accesso.png" width="900" alt="Schermata di accesso">

## Installazione

Scarica il file giusto dall'ultima [release](../../releases/latest):

| Sistema | File | Note |
| --- | --- | --- |
| **Windows** | `Prism_x.y.z_x64-setup.exe` | L'installer non è firmato con un certificato: se compare SmartScreen, "Ulteriori informazioni" → "Esegui comunque" |
| **Mac** (M1, M2…) | `Prism_x.y.z_aarch64.dmg` | Non è firmata né "notarizzata" da Apple: al primo avvio clic destro su Prism → Apri. Se dice che è "danneggiata", da Terminale: `xattr -cr /Applications/Prism.app` |
| **Mac** (Intel) | `Prism_x.y.z_x64.dmg` | Come sopra |
| **Linux** | `Prism_x.y.z_amd64.AppImage` o `.deb` | AppImage: `chmod +x` e doppio clic. Gli aggiornamenti automatici funzionano con l'AppImage |

Il riconoscimento del gioco e l'overlay sopra i giochi funzionano solo su Windows. Le versioni per Mac e Linux sono nuove e poco provate: segnala i problemi nel canale feedback di Prism Official.

## Registrarsi

Chiunque può creare un account con nome, email e password: si entra subito. Ha un suo server, in cui può invitare altri.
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
    npx supabase functions deploy link-preview
    npx supabase functions deploy webhook --no-verify-jwt
    npx supabase functions deploy youtube-search
    npx supabase functions deploy gemini
    npx supabase functions deploy discord
    npx supabase secrets set GEMINI_API_KEY=...    # per @gemini (Google AI Studio)
    npx supabase secrets set YOUTUBE_API_KEY=...   # facoltativa: ricerca per nome (YouTube Data API v3)

Per il browser di GIF serve anche una chiave gratuita di Giphy in `.env` (`VITE_GIPHY_API_KEY`).

Test:

    cargo test --manifest-path src-tauri/Cargo.toml
    for t in src/services/*.test.mjs; do node $t; done
    node --env-file=.env supabase/tests/rls.test.mjs   # sicurezza e realtime sul progetto collegato

## Sul telefono (in prova)

Apri **<https://leobas2012.github.io/prism/>** e aggiungila alla schermata Home: in Chrome (Android) dal menu **⋮**,
in Safari (iPhone) dal pulsante **Condividi**. Si entra con lo stesso account del PC.

Per ora **non arrivano notifiche** ad app chiusa, e scorciatoie, overlay e push-to-talk restano solo su Windows.

Per aggiornare la pagina: `npm run build` e caricare il contenuto di `dist` sul ramo `gh-pages`.

## Struttura

    src/components   interfaccia
    src/stores       stato (Zustand)
    src/services     Supabase, suoni, notifiche, impostazioni locali
    supabase         migrazioni, funzioni (livekit-token, link-preview, webhook, youtube-search, gemini, discord), test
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
