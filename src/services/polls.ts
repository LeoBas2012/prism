import { NUMBERS } from "./commands.ts";

/** Riconosce il testo creato da `/sondaggio`, anche quelli già inviati. */
export function parsePoll(content: string) {
  const [head = "", ...lines] = content.split("\n");
  const question = /^📊 \*\*(.+)\*\*$/.exec(head)?.[1];
  if (!question || lines.length < 2 || lines.length > NUMBERS.length) return null;
  if (!lines.every((line, i) => line.startsWith(`${NUMBERS[i]} `))) return null;
  return { question, options: lines.map((line, i) => line.slice(NUMBERS[i]!.length + 1)) };
}

/** Chi ha votato cosa. L'autore con tutte le caselle ha solo preparato il sondaggio: non è un voto. */
export function tally(size: number, reactions: { userId: string; emoji: string }[], authorId: string) {
  const numbers = NUMBERS.slice(0, size);
  const seeded = numbers.every((n) => reactions.some((r) => r.userId === authorId && r.emoji === n));
  return numbers.map((n) => reactions.filter((r) => r.emoji === n && !(seeded && r.userId === authorId)).map((r) => r.userId));
}

/** Voto singolo: quali caselle mie togliere o mettere (ognuna si scambia). */
export function voteChanges(size: number, mine: string[], choice: number) {
  const numbers = NUMBERS.slice(0, size);
  const had = numbers.filter((n) => mine.includes(n));
  const target = numbers[choice]!;
  // Ritocco del proprio voto: si ritira.
  if (had.length === 1 && had[0] === target) return [target];
  return [...had.filter((n) => n !== target), ...(had.includes(target) ? [] : [target])];
}
