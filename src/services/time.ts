/** Durata come 4:07 o 1:02:09. */
export function duration(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const two = (n: number) => String(n).padStart(2, "0");
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor(total / 60) % 60;
  return `${hours ? `${hours}:${two(minutes)}` : minutes}:${two(total % 60)}`;
}
