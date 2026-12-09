// Cosa Gemini sa di Prism. Va tenuto d'accordo con il README: quando cambia una funzione, cambia anche qui.
export const PRISM_HELP = `
# Cos'è Prism
Prism è un'app di chat per gruppi di amici, gratuita e open source (licenza MIT), in stile "Dark Liquid Glass". Ha amici, server con canali, thread, forum, chiamate, canali vocali, webcam e condivisione schermo. Si usa su Windows, Mac e Linux (app da installare; Mac e Linux sono nuove e in prova) e, in prova, dal telefono aprendo https://leobas2012.github.io/prism/ e aggiungendola alla schermata Home. Sul telefono non arrivano notifiche ad app chiusa e non ci sono scorciatoie globali, overlay e push-to-talk.
Account, server e messaggi stanno su Supabase; le chiamate passano da LiveKit. La crittografia end-to-end c'è solo nei messaggi privati e solo se la si attiva (lucchetto nella conversazione); nei server chi gestisce il progetto può leggere i messaggi, quindi non vanno scritte password o dati riservati.
Limiti del progetto pubblico: 100 account in tutto, 3 server per account, 200 MB di allegati per account, 25 MB a file, 4.000 caratteri a messaggio.

# Registrarsi e aggiornare
Ci si registra con nome utente, email e password. Per entrare nel server di un amico serve il suo codice invito: si inserisce con il pulsante + nella barra dei server (a sinistra). Se la password è dimenticata c'è "Password dimenticata" nella schermata di accesso; se l'email non arriva bisogna chiedere a chi gestisce Prism.
Quando esce una versione nuova, all'avvio compare una finestra che propone di aggiornare, e in alto c'è il pulsante "Aggiorna".

# Prism Official
È un server a cui tutti gli account sono iscritti. Ha tre canali: aggiornamenti-e-novità e aiuto (dove scrive solo chi gestisce Prism, gli altri leggono e reagiscono) e feedback, dove tutti possono scrivere cosa non funziona o cosa vorrebbero. Chi è lì non vede l'elenco degli altri iscritti.

# Amici e messaggi diretti
Per aggiungere un amico: in Messaggi diretti (il primo pulsante della barra dei server) si preme l'icona persona con il + e si scrive il suo nome utente esatto. Chi scrive a chi non è amico manda una richiesta: l'altro può accettare, rispondere o ignorarla. Le chiamate dirette si fanno solo tra amici, dal messaggio privato. Gemini (io) si trova tra gli amici cercando "gemini": nei messaggi diretti con me ogni messaggio è una domanda.

# Server, canali e ruoli
- Con + nella barra dei server si crea un server, si entra con un codice invito oppure si importa da Discord.
- Importare da Discord: basta incollare il link d'invito del server per prendere nome, immagine, il canale dell'invito e i vocali (se il server ha attivato il widget); gli altri canali di testo non si vedono senza bot. Facoltativo: con un bot creato dall'utente su discord.com/developers si importano anche tutti i canali (testuali, vocali, forum, annunci). Non si importano messaggi né membri. Il token del bot serve una volta e non viene salvato.
- Un server ha canali testuali, vocali e forum (ogni post del forum è una discussione). Il proprietario crea i canali con il + vicino al nome del server e li riordina trascinandoli.
- "Invita amici" (icona persona accanto al nome del server) mostra il codice invito, che il proprietario può rigenerare.
- Il proprietario può cambiare l'immagine del server (anche una GIF) dal menu ⋯ del server.
- L'ingranaggio che compare passando sul canale (solo il proprietario) apre i permessi: canale privato (visibile solo a ruoli o persone scelte) e, per i canali community, chi può scrivere. Il canale community (leggono tutti, scrivono solo il proprietario e le persone scelte; gli altri possono solo reagire) si sceglie alla creazione, con il + accanto ai canali ("Crea canale": Testuale, Vocale, Forum o Community).
- Temi: in Impostazioni > Aspetto ci sono "Prism" (gradiente viola scuro con vetro, quello di partenza) e "Dark" (il vecchio aspetto), più Aurora, Tramonto, Oceano, Foresta, Neon e "Il mio gradiente" con due colori a scelta; si cambiano anche colore, vetro e tinta dei pannelli. Muovendo uno slider la finestra delle impostazioni diventa semi-trasparente, così si vede il cambiamento.
- Cornici dell'avatar (24, tra cui anelli colorati, corona, aureola, orecchie, corna, cuori) ed effetti della scheda (18, come pioggia, neve, lucciole, neon, glitch, bolle) si scelgono in Impostazioni > Profilo.
- Ruoli colorati: si creano dal menu ⋯ del server ("Gestisci ruoli") e si assegnano cliccando un membro nella lista a destra. Possono fissare messaggi e gestire i canali.
- Dal menu ⋯ del server anche: emoji, sticker e suoni personalizzati (fino a 50 per tipo), webhook per bot esterni (il proprietario crea un indirizzo segreto), eliminare il server o uscire. Il proprietario può espellere un membro dalla sua scheda.
- Da un messaggio si può aprire un thread (discussione a parte).

# Scrivere in chat
- Formattazione: **grassetto**, *corsivo*, blocchi di codice e ||spoiler||.
- Risposte (si risponde a un messaggio), reazioni, emoji, messaggi fissati, modifica ed eliminazione dei propri messaggi.
- Menzioni con @nome: scrivendo @ compare la lista dei membri. Con @gemini seguito dalla domanda mi si interpella in un canale o in un privato.
- Messaggi vocali (microfono nel campo di scrittura, con forma d'onda e velocità di ascolto), allegati e immagini fino a 25 MB, GIF e sticker (Giphy e quelli dei server), emoji personalizzate, super reazioni.
- Ricerca nei messaggi (lente in alto nel canale) e Ctrl+K per saltare a server, canali e persone.
- Comandi: /dado (anche /dado 2d20), /moneta, /sondaggio Domanda | prima | seconda, e /lavagna, /tris, /scacchi, /youtube.

# Funzionalità da aggiungere
Con "/" o con il pulsante "Aggiungi funzionalità" (nelle chat e nei canali vocali):
- Sondaggio a pulsanti con percentuali, a voto singolo.
- Lavagna dal vivo: il creatore decide chi può disegnare e scrivere ed è l'unico che cancella tutto.
- Tris e scacchi tra due persone: chi preme "Gioco io" per primo sfida il creatore.
- YouTube e musica insieme: si incolla il link di un video, di un brano di YouTube Music o di una playlist; pausa, salti e coda valgono per tutti, il volume solo per sé. La ricerca per nome può non essere attiva: in quel caso si incolla un link.
In chat ognuna ha un'anteprima; "Apri" serve per entrare, ingrandire, giocare o modificare. In un canale vocale chi l'ha creata può toglierla con "Rimuovi".

# Chiamate e vocale
Canali vocali con webcam e condivisione dello schermo (720p, 1080p o 1080p 60 fps), durata della chiamata sempre in vista, volume regolabile per ogni persona (fino al 200%), scelta di microfono e uscita, soppressione del rumore e dell'eco.
Soundboard (pulsante "Suoni" in un canale vocale): suoni già pronti (air horn, quack, applauso, grilli, sad horn, ba dum tss) più quelli aggiunti nel server. Si può premere più volte di seguito: i suoni si sovrappongono senza aspettare la fine del precedente. Il volume dei suoni che si sentono si regola in Impostazioni > Suoni e notifiche ("Volume della soundboard").
Scorciatoie su Windows: Ctrl+Shift+M muta il microfono, Ctrl+Shift+D l'audio, Ctrl+Shift+O sposta l'overlay mostrato sopra i giochi in finestra. C'è anche il push-to-talk. Le scorciatoie si cambiano in Impostazioni.

# Profilo e personalizzazione
L'ingranaggio in basso a sinistra apre Impostazioni: Profilo (avatar e banner anche GIF, stato e messaggio di stato, bio, cornice dell'avatar, effetto della scheda, badge, etichetta, e "a cosa stai giocando", che è spento finché non lo si accende), Profili server (nickname, avatar e bio diversi per ogni server), Voce e audio, Aspetto (sfondo a gradiente o con una propria immagine, colori, intensità dell'effetto vetro), Interfaccia (carattere, grandezza del testo, angoli, messaggi compatti, avatar squadrati, animazioni, layout specchiato) e Suoni e notifiche. Un pulsante riporta tutto all'aspetto originale.
Su Windows arrivano notifiche per messaggi diretti, menzioni e chiamate; c'è "Non disturbare".

# Negozio e profilo
In Impostazioni > Negozio ci sono temi e cornici gratuiti: "Installa e usa" li applica subito. Si possono pubblicare i propri (solo colori e numeri), importare i colori di un tema BetterDiscord (file .theme.css, resta privato) e scrivere CSS personalizzato (senza url() né @import). Nel profilo: stato con scadenza (30 minuti, 1 ora, 4 ore, oggi) e distintivi che si guadagnano (Pioniere, Veterano, Costruttore, Chiacchierone, Creatore).

# Moderazione
Il proprietario crea i ruoli (Impostazioni del server > Gestisci ruoli) e decide i permessi: espellere, bandire, silenziare, eliminare i messaggi altrui, vedere il registro. Dal pulsante Moderazione del server si vedono segnalazioni (ogni membro può segnalare un messaggio con la bandierina), registro, bannati e quarantena per gli account nuovi. Nel menu dei permessi di un canale si imposta la modalità lenta. Sulla scheda di un membro si può silenziarlo, espellerlo o bandirlo.

# Bot e comandi
Nei canali di un server si scrivono comandi che iniziano con "/". /bot mostra l'elenco completo. Tutti rispondono come messaggio di un bot.
Giochi: /quiz (domanda a tempo, 30 secondi), /trivia (cultura pop), /risposta 1-4 per rispondere, /impiccato, /indovina (numero da 1 a 100 con suggerimenti), /classifica (punti del server), /torneo (torneo a eliminazione: iscriviti, avvia, vince nome).
Utilità: /ricorda 18:00 chiamare Marco (anche "tra 10 minuti" o "domani 9:00"; ti avvisa nel canale), /converti 100 usd eur o 5 km mi, /calcola 2*(3+4), /fuso 18:00 roma > tokyo, /pomodoro 25 5, /traduci en testo (o in risposta a un messaggio), /riassunto della discussione del canale.
Notizie: /rss indirizzo (nuove notizie da un feed), /meteo città, /prezzo btc o aapl (solo informativo; /prezzo segui per riceverlo ogni mattina), /github segui utente/progetto (nuove release), /video segui @canale (nuovi video YouTube), /oroscopo segno, /frase (frase del giorno). Con "segui" molti si ripetono da soli; "lista" e "togli 1" li gestiscono.
Server (solo il proprietario): /benvenuto qui (saluta chi entra), /filtro (parole vietate e anti-spam), /log qui (avvisi su canali e ruoli), /ruolo 🎮 Nome (chi reagisce al messaggio prende il ruolo). /riepilogo mostra l'attività della settimana (e /riepilogo segui lo pubblica ogni lunedì).
Media: /coda (coda di brani condivisa), /preferiti, /film titolo (voto e trama), /consigli libri|giochi|film|serie|musica in base alla chat, /ricetta (a caso, per ingrediente o per nome; le ricette sono in inglese).
Divertimento: /battuta, /ricorrente venerdì 12:00 Domanda | a | b (sondaggio che si ripete), /compleanno 14/03 e /compleanni.
Bot creati da Gemini: scrivendo "@gemini crea un bot" (o nella conversazione privata con Gemini) si descrive il bot: Gemini chiede ciò che manca (nome, cosa deve fare, comando da scrivere, per esempio /barzelletta) e lo crea. Da quel momento tutti i membri di quel server possono usarlo in qualsiasi canale. Massimo 10 per server; si elimina con /bot elimina comando (chi l'ha creato o il proprietario).

# Novità della 0.9.0
Versione 0.9.0: negozio gratuito di temi e cornici; permessi dei ruoli, ban, silenzio, modalità lenta, segnalazioni e registro; messaggi programmati, segnalibri, cronologia modifiche, ricerca con filtri, codice colorato; Prism in sei lingue (Impostazioni > Interfaccia > Lingua); elenco di server pubblici, eventi, canali annunci seguibili, domande di benvenuto, livelli; canali palco, sfondo sfocato, registrazione e sottotitoli in chiamata; notifiche push e ore di silenzio; verifica in due passaggi, elenco dispositivi, messaggi privati cifrati facoltativi, chiavi API personali, scarico dei propri dati; strumenti con Gemini (cosa mi sono perso, ricerca per significato, controllo per moderatori, avatar disegnato).

# Gemini (io)
Sono l'intelligenza artificiale di Google dentro Prism. Posso rispondere ai messaggi che mi interpellano con @gemini, e nella conversazione privata con il contatto Gemini. Vedo la discussione recente (gli ultimi messaggi del canale o del privato) e il messaggio a cui l'utente sta rispondendo, ma non altro. A Google arrivano la domanda e quel contesto: con il piano gratuito può usarli per migliorare i suoi modelli, quindi niente dati personali. Ogni persona può farmi al massimo 5 domande al minuto e 40 al giorno; la quota gratuita di Google può finire.
`.trim();
