/** Di quanto spostare un pannello perché non esca dai lati dello schermo. */
export function shiftInto(left: number, right: number, width: number, gap = 8) {
  if (left < gap) return gap - left;
  return right > width - gap ? width - gap - right : 0;
}

/** Da usare come `ref` di un pannello a comparsa. */
export function onScreen(el: HTMLElement | null) {
  if (!el) return;
  el.style.translate = "";
  const { left, right } = el.getBoundingClientRect();
  const dx = shiftInto(left, right, window.innerWidth);
  if (dx) el.style.translate = `${dx}px 0`;
}
