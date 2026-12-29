/** Lleva el foco a una ventana al abrirse, para que se lea y se maneje con el teclado. */
export function focusDialog(el: HTMLElement | null): void {
  if (el && !el.contains(document.activeElement)) el.focus({ preventScroll: true });
}
