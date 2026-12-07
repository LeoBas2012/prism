import type { Channel, Message, Server, User } from "../types";

export const ME = "me";
export const HOME = "home";

export const users: Record<string, User> = Object.fromEntries(
  (
    [
      [ME, "Leo", "online", "Fondatore", "#8b5cf6", "Costruisco Prism."],
      ["giulia", "Giulia Neri", "online", "Fondatore", "#38bdf8", "Design e luce."],
      ["marco", "Marco Bianchi", "idle", "Moderatori", "#f472b6", "Rust di notte, caffè di giorno."],
      ["sara", "Sara Conti", "dnd", "Moderatori", "#34d399", "Non disturbare: compilo."],
      ["luca", "Luca Ferri", "online", "Membri", "#fbbf24", "Giochi, sintetizzatori, pizza."],
      ["elena", "Elena Russo", "online", "Membri", "#a78bfa", "Illustratrice."],
      ["davide", "Davide Greco", "offline", "Membri", "#fb7185", "Torno presto."],
      ["chiara", "Chiara Villa", "offline", "Membri", "#2dd4bf", "In viaggio."],
    ] as const
  ).map(([id, name, status, role, color, bio]) => [id, { id, name, status, role, color, bio }]),
);

const text = (id: string, name: string, topic?: string): Channel => ({ id, name, kind: "text", topic });
const voice = (id: string, name: string): Channel => ({ id, name, kind: "voice" });
const dm = (userId: string): Channel => ({ id: `dm-${userId}`, name: users[userId]!.name, kind: "dm" });

export const servers: Server[] = [
  {
    id: HOME,
    name: "Messaggi diretti",
    color: "#8b5cf6",
    categories: [{ name: "Conversazioni", channels: [dm("giulia"), dm("marco"), dm("elena")] }],
    memberIds: [],
  },
  {
    id: "studio",
    name: "Prism Studio",
    color: "#6366f1",
    categories: [
      {
        name: "Canali testuali",
        channels: [
          text("studio-generale", "generale", "Tutto quello che passa per lo studio"),
          text("studio-design", "design", "Vetro, luce e pixel"),
          text("studio-dev", "sviluppo", "Tauri, Rust e React"),
        ],
      },
      { name: "Canali vocali", channels: [voice("studio-lounge", "Lounge"), voice("studio-focus", "Focus")] },
    ],
    memberIds: [ME, "giulia", "marco", "sara", "luca", "elena", "davide", "chiara"],
  },
  {
    id: "arcade",
    name: "Notte Arcade",
    color: "#ec4899",
    categories: [
      { name: "Ritrovo", channels: [text("arcade-chat", "chiacchiere"), text("arcade-lfg", "cerco-squadra")] },
      { name: "Vocali", channels: [voice("arcade-party", "Party")] },
    ],
    memberIds: [ME, "luca", "sara", "davide"],
  },
  {
    id: "synth",
    name: "Synth Club",
    color: "#0ea5e9",
    categories: [
      { name: "Suoni", channels: [text("synth-patch", "patch"), text("synth-ascolti", "ascolti")] },
      { name: "Sala prove", channels: [voice("synth-jam", "Jam")] },
    ],
    memberIds: [ME, "luca", "elena", "chiara"],
  },
];

export const voiceParticipants: Record<string, string[]> = {
  "studio-lounge": ["giulia", "marco", "elena"],
  "arcade-party": ["luca", "sara"],
};

export function seedMessages(now = Date.now()): Message[] {
  const rows: [string, string, number, string][] = [
    ["studio-generale", "giulia", 190, "Benvenuti in **Prism** ✨"],
    ["studio-generale", "giulia", 189, "Qui il vetro è scuro e la luce è viola."],
    ["studio-generale", "marco", 150, "Il backend salva già tutto in SQLite:\n```rust\nconn.execute(\"INSERT INTO messages ...\")?;\n```"],
    ["studio-generale", "elena", 40, "Il logo mi piace *tantissimo*."],
    ["studio-generale", "luca", 12, "Provate `Ctrl+K`, si salta ovunque."],
    ["studio-design", "elena", 300, "Palette:\n- antracite `#09090b`\n- indaco `#6366f1`\n- viola `#8b5cf6`"],
    ["studio-dev", "sara", 95, "TypeScript in strict, niente `any`."],
    ["arcade-chat", "luca", 60, "Stasera torneo alle 21?"],
    ["synth-patch", "chiara", 500, "Ho trovato un pad che sembra vetro liquido."],
    ["dm-giulia", "giulia", 25, "Ehi! Hai visto la nuova titlebar?"],
    ["dm-marco", "marco", 800, "Quando hai tempo guardiamo i WebSocket."],
  ];
  return rows.map(([channelId, authorId, minutesAgo, content], i) => ({
    id: `seed-${i}`,
    channelId,
    authorId,
    content,
    createdAt: now - minutesAgo * 60_000,
    editedAt: null,
  }));
}
