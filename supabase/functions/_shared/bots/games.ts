import { plain } from "./time.ts";

export const WORDS = ["computer", "chitarra", "montagna", "elefante", "pizzeria", "bicicletta", "tastiera", "astronave", "cioccolato", "giraffa", "biblioteca", "lampadario", "pinguino", "tramonto", "videogioco", "aeroporto", "formaggio", "ombrello", "orologio", "telefono", "scoiattolo", "arcobaleno", "cavaliere", "dinosauro", "frigorifero", "gelateria", "isola", "labirinto", "mappamondo", "naufragio", "ospedale", "pasticceria", "radiolina", "stazione", "tartaruga", "vulcano", "zainetto", "castello", "farfalla", "caramella", "microfono", "temporale", "università", "valigia", "finestra", "pianoforte", "lavagna", "squalo", "tesoro", "pirata"];

export interface Hang { word: string; guessed: string[]; wrong: number }
export const hangView = (h: Hang) => {
  const mask = [...h.word].map((c) => (h.guessed.includes(plain(c)) ? c : "＿")).join(" ");
  return `${mask}\nErrori: ${"❌".repeat(h.wrong)}${"▫️".repeat(6 - h.wrong)} · Lettere: ${h.guessed.filter((l) => !plain(h.word).includes(l)).join(" ") || "—"}`;
};
/** Un tentativo: una lettera o la parola intera. */
export function hangGuess(h: Hang, input: string): { state: Hang; status: "win" | "lose" | "go" | "again"; } {
  const g = plain(input.trim());
  const word = plain(h.word);
  const state: Hang = { ...h, guessed: [...h.guessed] };
  if (g.length > 1) {
    if (g === word) return { state: { ...state, guessed: [...new Set([...word])] }, status: "win" };
    state.wrong++;
  } else {
    if (state.guessed.includes(g)) return { state, status: "again" };
    state.guessed.push(g);
    if (!word.includes(g)) state.wrong++;
  }
  if ([...word].every((c) => state.guessed.includes(c))) return { state, status: "win" };
  return { state, status: state.wrong >= 6 ? "lose" : "go" };
}

export const hint = (secret: number, guess: number) => (guess === secret ? "ok" : guess < secret ? "più alto ⬆️" : "più basso ⬇️");
export const guessPoints = (tries: number) => Math.max(5, 30 - tries * 3);

export interface Question { q: string; o: [string, string, string, string]; a: number; pop?: boolean }
export const QUESTIONS: Question[] = [
  { q: "Qual è la capitale dell'Australia?", o: ["Sydney", "Canberra", "Melbourne", "Perth"], a: 1 },
  { q: "Quanti pianeti ha il Sistema solare?", o: ["7", "8", "9", "10"], a: 1 },
  { q: "Chi dipinse la Gioconda?", o: ["Michelangelo", "Raffaello", "Leonardo da Vinci", "Caravaggio"], a: 2 },
  { q: "Qual è l'oceano più grande?", o: ["Atlantico", "Indiano", "Artico", "Pacifico"], a: 3 },
  { q: "In che anno l'uomo è arrivato sulla Luna?", o: ["1965", "1969", "1972", "1975"], a: 1 },
  { q: "Qual è l'elemento chimico con simbolo O?", o: ["Oro", "Osmio", "Ossigeno", "Olio"], a: 2 },
  { q: "Quante corde ha una chitarra classica?", o: ["4", "5", "6", "7"], a: 2 },
  { q: "Qual è il fiume più lungo d'Italia?", o: ["Tevere", "Po", "Adige", "Arno"], a: 1 },
  { q: "Quanti giocatori ci sono in campo per squadra nel calcio?", o: ["9", "10", "11", "12"], a: 2 },
  { q: "Qual è il paese più grande del mondo per superficie?", o: ["Canada", "Cina", "Stati Uniti", "Russia"], a: 3 },
  { q: "Chi scrisse la Divina Commedia?", o: ["Petrarca", "Boccaccio", "Dante Alighieri", "Manzoni"], a: 2 },
  { q: "Quale animale è il più veloce sulla terraferma?", o: ["Leone", "Ghepardo", "Cavallo", "Antilope"], a: 1 },
  { q: "Chi è il protagonista della saga di The Legend of Zelda?", o: ["Zelda", "Link", "Ganon", "Epona"], a: 1, pop: true },
  { q: "Come si chiama l'idraulico baffuto di Nintendo?", o: ["Luigi", "Wario", "Mario", "Toad"], a: 2, pop: true },
  { q: "In Harry Potter, qual è la casa di Hogwarts di Harry?", o: ["Serpeverde", "Grifondoro", "Corvonero", "Tassorosso"], a: 1, pop: true },
  { q: "Chi è il padre di Luke Skywalker?", o: ["Obi-Wan Kenobi", "Han Solo", "Darth Vader", "Yoda"], a: 2, pop: true },
  { q: "Quale gruppo ha cantato \"Bohemian Rhapsody\"?", o: ["Beatles", "Queen", "Rolling Stones", "Pink Floyd"], a: 1, pop: true },
  { q: "Come si chiama il pirata di One Piece con il cappello di paglia?", o: ["Zoro", "Sanji", "Rufy", "Ace"], a: 2, pop: true },
  { q: "In Minecraft, quale materiale serve per creare un portale per il Nether?", o: ["Diamante", "Ossidiana", "Oro", "Ferro"], a: 1, pop: true },
  { q: "Quale serie TV ha come protagonista Walter White?", o: ["Dexter", "Breaking Bad", "House", "Lost"], a: 1, pop: true },
  { q: "Chi ha diretto il film \"Inception\"?", o: ["Steven Spielberg", "Christopher Nolan", "James Cameron", "Ridley Scott"], a: 1, pop: true },
  { q: "Come si chiama il drago di Eragon?", o: ["Smaug", "Saphira", "Drogon", "Toothless"], a: 1, pop: true },
  { q: "Quale Pokémon è il numero 25 del Pokédex?", o: ["Pikachu", "Charmander", "Eevee", "Squirtle"], a: 0, pop: true },
  { q: "In quale città vive Batman?", o: ["Metropolis", "Gotham City", "Central City", "Star City"], a: 1, pop: true },
  { q: "Come si chiama il robot protagonista del film Pixar del 2008?", o: ["R2-D2", "WALL-E", "Baymax", "Bender"], a: 1, pop: true },
  { q: "Quale videogioco ha come protagonista Kratos?", o: ["Halo", "God of War", "Devil May Cry", "Dark Souls"], a: 1, pop: true },
  { q: "Chi canta \"Shape of You\"?", o: ["Ed Sheeran", "Justin Bieber", "Bruno Mars", "Harry Styles"], a: 0, pop: true },
  { q: "Nel Signore degli Anelli, chi porta l'Anello fino al Monte Fato?", o: ["Gandalf", "Aragorn", "Frodo", "Legolas"], a: 2, pop: true },
];

/** Una domanda a caso; `pop` = cultura pop, altrimenti cultura generale. */
export const pick = <T>(list: T[], random = Math.random) => list[Math.floor(random() * list.length)]!;
export const questionFor = (pop: boolean, random = Math.random) => pick(QUESTIONS.filter((q) => !!q.pop === pop), random);
export const quizPoints = (leftSeconds: number | null) => 10 + (leftSeconds === null ? 0 : Math.round(leftSeconds / 3));

export interface Cup { name: string; players: string[]; round: [string, string | null][]; won: string[]; open: boolean }
const shuffle = <T>(a: T[], random: () => number) => { const r = [...a]; for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [r[i], r[j]] = [r[j]!, r[i]!]; } return r; };
/** Accoppia i giocatori; se sono dispari uno passa il turno (null). */
export const pairs = (players: string[], random = Math.random): [string, string | null][] => {
  const p = shuffle(players, random);
  const out: [string, string | null][] = [];
  for (let i = 0; i < p.length; i += 2) out.push([p[i]!, p[i + 1] ?? null]);
  return out;
};
export function cupStart(c: Cup, random = Math.random): Cup | string {
  if (c.players.length < 3) return "Servono almeno 3 giocatori.";
  const round = pairs(c.players, random);
  return advance({ ...c, open: false, round, won: round.filter((m) => m[1] === null).map((m) => m[0]) });
}
/** Se tutte le sfide del turno sono decise, passa al turno dopo. */
export function advance(c: Cup, random = Math.random): Cup {
  if (c.round.some((m) => m[1] !== null && !c.won.includes(m[0]) && !c.won.includes(m[1]))) return c;
  if (c.won.length <= 1) return c;
  const round = pairs(c.won, random);
  return { ...c, round, won: round.filter((m) => m[1] === null).map((m) => m[0]) };
}
export function cupWin(c: Cup, name: string, random = Math.random): Cup | string {
  const key = plain(name);
  const winner = c.players.find((p) => plain(p) === key);
  const match = c.round.find((m) => m[1] !== null && (m[0] === winner || m[1] === winner));
  if (!winner || !match) return "Non c'è una sfida in corso con questo nome.";
  if (c.won.includes(match[0]) || c.won.includes(match[1]!)) return "Quella sfida è già decisa.";
  return advance({ ...c, won: [...c.won, winner] }, random);
}
export const cupView = (c: Cup) =>
  `🏆 **${c.name}**\n${c.round.map(([a, b]) => (b === null ? `• ${a} passa il turno` : `• ${c.won.includes(a) ? "✅ " : ""}${a} contro ${c.won.includes(b) ? "✅ " : ""}${b}`)).join("\n")}`;
export const cupWinner = (c: Cup) => (!c.open && c.round.length === 1 && c.round[0]![1] !== null && c.won.length === 1 ? c.won[0]! : null);
