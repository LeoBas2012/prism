export const TZ = "Europe/Rome";

/** Data e ora "a muro" in un fuso. */
export function parts(d: Date, tz = TZ) {
  const o: Record<string, string> = {};
  for (const p of new Intl.DateTimeFormat("en-GB", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", weekday: "short" }).formatToParts(d)) o[p.type] = p.value;
  return { y: +o.year!, mo: +o.month!, d: +o.day!, h: +o.hour!, mi: +o.minute!, wd: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(o.weekday!) };
}

/** Il momento in cui in `tz` l'orologio segna quella data e quell'ora. */
export function atZoned(y: number, mo: number, d: number, h: number, mi: number, tz = TZ): Date {
  const guess = Date.UTC(y, mo - 1, d, h, mi);
  let t = guess;
  for (let i = 0; i < 2; i++) {
    const p = parts(new Date(t), tz);
    t += guess - Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi);
  }
  return new Date(t);
}

/** La prossima volta (dopo `now`) che sono le `h:mi`, solo in un certo giorno della settimana (0 = domenica) se indicato. */
export function nextAt(now: Date, h: number, mi: number, weekday?: number, tz = TZ): Date {
  const p = parts(now, tz);
  for (let i = 0; i < 9; i++) {
    const day = new Date(Date.UTC(p.y, p.mo - 1, p.d + i, 12));
    const t = atZoned(day.getUTCFullYear(), day.getUTCMonth() + 1, day.getUTCDate(), h, mi, tz);
    if (t > now && (weekday === undefined || day.getUTCDay() === weekday)) return t;
  }
  throw new Error("giorno non trovato");
}

export const DAYS = ["domenica", "lunedi", "martedi", "mercoledi", "giovedi", "venerdi", "sabato"];
export const plain = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

const UNITS: Record<string, number> = { secondi: 1, secondo: 1, sec: 1, s: 1, minuti: 60, minuto: 60, min: 60, m: 60, ore: 3600, ora: 3600, h: 3600, giorni: 86400, giorno: 86400, g: 86400 };

/** "tra 10 minuti pasta", "18:00 chiamare Marco", "domani 9.30 dentista", "venerdì alle 20 cena". */
export function parseReminder(text: string, now: Date, tz = TZ): { at: Date; what: string } | { error: string } {
  const bad = { error: "Scrivi per esempio: /ricorda 18:00 chiamare Marco, oppure /ricorda tra 10 minuti pasta." };
  const t = text.trim();
  const rel = /^tra\s+(\d{1,4})\s*([a-zà-ù]+)\s+(.+)$/i.exec(t);
  if (rel) {
    const unit = UNITS[plain(rel[2]!)];
    const secs = unit ? Number(rel[1]) * unit : 0;
    if (!secs) return bad;
    if (secs > 30 * 86400) return { error: "Massimo 30 giorni." };
    return { at: new Date(now.getTime() + secs * 1000), what: rel[3]!.trim() };
  }
  const abs = /^(?:(oggi|domani|dopodomani|[a-zà-ù]{3,10})\s+)?(?:(\d{1,2})[:.](\d{2})|alle\s+(\d{1,2}))\s+(.+)$/i.exec(t);
  if (!abs) return bad;
  const [, dayWord, hh, mm, onlyH, what] = abs;
  const h = Number(hh ?? onlyH);
  const mi = Number(mm ?? 0);
  if (h > 23 || mi > 59) return { error: "Quell'ora non esiste." };
  const word = plain(dayWord ?? "");
  const wd = word && !["oggi", "domani", "dopodomani"].includes(word) ? DAYS.findIndex((d) => d.startsWith(word.slice(0, 3))) : -1;
  if (word && !["oggi", "domani", "dopodomani"].includes(word) && wd < 0) return bad;
  let at: Date;
  if (wd >= 0) at = nextAt(now, h, mi, wd, tz);
  else if (word === "domani" || word === "dopodomani") {
    const p = parts(new Date(now.getTime() + (word === "domani" ? 1 : 2) * 86400000), tz);
    at = atZoned(p.y, p.mo, p.d, h, mi, tz);
  } else at = nextAt(now, h, mi, undefined, tz);
  if (at.getTime() - now.getTime() > 30 * 86400000) return { error: "Massimo 30 giorni." };
  return { at, what: what!.trim() };
}

export const CITIES: Record<string, string> = {
  roma: TZ, milano: TZ, italia: TZ, londra: "Europe/London", parigi: "Europe/Paris", berlino: "Europe/Berlin", madrid: "Europe/Madrid", lisbona: "Europe/Lisbon",
  amsterdam: "Europe/Amsterdam", bruxelles: "Europe/Brussels", vienna: "Europe/Vienna", zurigo: "Europe/Zurich", atene: "Europe/Athens", stoccolma: "Europe/Stockholm",
  mosca: "Europe/Moscow", istanbul: "Europe/Istanbul", cairo: "Africa/Cairo", "il cairo": "Africa/Cairo", johannesburg: "Africa/Johannesburg", dubai: "Asia/Dubai",
  mumbai: "Asia/Kolkata", delhi: "Asia/Kolkata", bangkok: "Asia/Bangkok", singapore: "Asia/Singapore", "hong kong": "Asia/Hong_Kong", pechino: "Asia/Shanghai",
  shanghai: "Asia/Shanghai", seul: "Asia/Seoul", tokyo: "Asia/Tokyo", sydney: "Australia/Sydney", melbourne: "Australia/Melbourne", auckland: "Pacific/Auckland",
  "new york": "America/New_York", miami: "America/New_York", toronto: "America/Toronto", chicago: "America/Chicago", "los angeles": "America/Los_Angeles",
  "san francisco": "America/Los_Angeles", vancouver: "America/Vancouver", honolulu: "Pacific/Honolulu", "citta del messico": "America/Mexico_City",
  "san paolo": "America/Sao_Paulo", "buenos aires": "America/Argentina/Buenos_Aires", utc: "UTC",
};

/** Il nome di un fuso orario da una città o da un nome tipo Asia/Tokyo; `null` se non lo conosco. */
export function zoneOf(place: string): string | null {
  const key = plain(place.trim());
  if (CITIES[key]) return CITIES[key]!;
  if (!/^[a-z_]+\/[a-z_/]+$/i.test(place.trim())) return null;
  try {
    new Intl.DateTimeFormat("en", { timeZone: place.trim() });
    return place.trim();
  } catch {
    return null;
  }
}

export const clock = (d: Date, tz: string) => new Intl.DateTimeFormat("it-IT", { timeZone: tz, weekday: "short", hour: "2-digit", minute: "2-digit" }).format(d);

/** "/fuso 18:00 roma > tokyo" o "/fuso new york". */
export function parseZones(text: string, now: Date): string | { error: string } {
  const m = /^(?:(\d{1,2})[:.](\d{2})\s+)?(.+?)(?:\s*(?:>|->|→|\bin\b|\ba\b)\s*(.+))?$/i.exec(text.trim());
  const bad = { error: "Scrivi per esempio /fuso 18:00 roma > tokyo, oppure /fuso new york." };
  if (!m) return bad;
  const [, hh, mm, from, to] = m;
  const a = zoneOf(to ? from! : TZ) ?? null;
  const b = zoneOf(to ?? from!);
  if (!b || !a) return { error: "Non conosco quel posto: prova con una città grande (Tokyo, New York, Londra…) o con un nome come Asia/Tokyo." };
  let at = now;
  if (hh) {
    if (Number(hh) > 23 || Number(mm) > 59) return { error: "Quell'ora non esiste." };
    const p = parts(now, a);
    at = atZoned(p.y, p.mo, p.d, Number(hh), Number(mm), a);
  }
  return `🕒 ${hh ? `Alle ${hh.padStart(2, "0")}:${mm} (${to ? from!.trim() : "Roma"}) ` : ""}in **${(to ?? from)!.trim()}**: **${clock(at, b)}**`;
}
