import { compile, type Dict, type Lang, type Matcher, translate } from "./i18n";

/** Cambia la lingua dell'interfaccia sostituendo i testi italiani (testo, placeholder, title, aria-label, alt) con quelli del dizionario.
 *  Non tocca i messaggi, il codice, i campi di testo né i nomi: solo ciò che coincide per intero con una voce del dizionario. */
const loaders: Record<Exclude<Lang, "it">, () => Promise<{ default: Dict }>> = {
  en: () => import("../i18n/en"),
  es: () => import("../i18n/es"),
  fr: () => import("../i18n/fr"),
  de: () => import("../i18n/de"),
  pt: () => import("../i18n/pt"),
};

const ATTRS = ["placeholder", "title", "aria-label", "alt"] as const;
// Contenuti degli utenti (messaggi, bio…) e codice non si traducono mai: una parola uguale a una voce del dizionario resterebbe com'è.
const SKIP = "[data-no-i18n], li[id^='msg-'], pre, code, textarea, script, style, [contenteditable='true']";

let matcher: Matcher | null = null;
// Il testo italiano originale di ogni nodo e quello che abbiamo scritto noi: se il nodo cambia da solo (React), il nuovo testo è il nuovo originale.
const textOriginal = new WeakMap<Node, string>();
const textShown = new WeakMap<Node, string>();
const attrOriginal = new WeakMap<Element, Record<string, string>>();
const attrShown = new WeakMap<Element, Record<string, string>>();

function fixText(node: Text) {
  if (node.parentElement?.closest(SKIP)) return;
  const current = node.nodeValue ?? "";
  const base = textShown.get(node) === current ? (textOriginal.get(node) ?? current) : current;
  textOriginal.set(node, base);
  const next = (matcher && translate(base, matcher)) ?? base;
  textShown.set(node, next);
  if (next !== current) node.nodeValue = next;
}

function fixAttrs(el: Element) {
  if (el.closest(SKIP)) return;
  const originals = attrOriginal.get(el) ?? {};
  const shown = attrShown.get(el) ?? {};
  for (const name of ATTRS) {
    const current = el.getAttribute(name);
    if (current === null) continue;
    const base = shown[name] === current ? (originals[name] ?? current) : current;
    originals[name] = base;
    const next = (matcher && translate(base, matcher)) ?? base;
    shown[name] = next;
    if (next !== current) el.setAttribute(name, next);
  }
  attrOriginal.set(el, originals);
  attrShown.set(el, shown);
}

function fixTree(root: Node) {
  if (root.nodeType === Node.TEXT_NODE) return fixText(root as Text);
  if (root.nodeType !== Node.ELEMENT_NODE) return;
  const el = root as Element;
  fixAttrs(el);
  el.querySelectorAll("[placeholder],[title],[aria-label],[alt]").forEach(fixAttrs);
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) fixText(n as Text);
}

let observer: MutationObserver | null = null;

function observe() {
  observer ??= new MutationObserver((records) => {
    for (const r of records) {
      if (r.type === "characterData") fixText(r.target as Text);
      else if (r.type === "attributes") fixAttrs(r.target as Element);
      else r.addedNodes.forEach(fixTree);
    }
  });
  observer.disconnect();
  observer.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: [...ATTRS] });
}

/** Applica la lingua a tutta la pagina e la tiene aggiornata. Con "it" ripristina i testi originali. */
export async function applyLanguage(lang: Lang) {
  const dict = lang === "it" ? null : (await loaders[lang]()).default;
  matcher = dict && compile(dict);
  document.documentElement.lang = lang;
  fixTree(document.body);
  observe();
}
