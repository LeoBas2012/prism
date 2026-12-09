/** Livello dall'esperienza: 100 punti per il livello 1, poi cresce col quadrato (400 per il 2, 900 per il 3…). */
export const levelOf = (xp: number) => Math.floor(Math.sqrt(Math.max(0, xp) / 100));
/** Quanta strada ha fatto verso il livello dopo, da 0 a 1. */
export const levelProgress = (xp: number) => {
  const l = levelOf(xp);
  return (xp - 100 * l * l) / (100 * (l + 1) ** 2 - 100 * l * l);
};
