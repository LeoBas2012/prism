interface Node {
  type: string;
  value?: string;
  children?: Node[];
  data?: object;
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** `@nome` di un utente conosciuto, non attaccato ad altre lettere (così le email non contano). */
export function mentionPattern(names: string[]): RegExp | null {
  if (names.length === 0) return null;
  const any = [...names].sort((a, b) => b.length - a.length).map(escape).join("|");
  return new RegExp(`(?<![\\p{L}\\p{N}_])(@(?:${any}))(?![\\p{L}\\p{N}_])`, "giu");
}

/** Plugin remark: avvolge le menzioni in uno span. Il codice non ha figli di testo, quindi resta intatto. */
export function remarkMentions(names: string[]) {
  const pattern = mentionPattern(names);
  const walk = (node: Node) => {
    node.children = node.children?.flatMap((child) => {
      if (child.type !== "text") {
        walk(child);
        return [child];
      }
      // Con un gruppo di cattura le menzioni finiscono agli indici dispari.
      return child.value!.split(pattern!).map((value, i) =>
        i % 2
          ? { type: "emphasis", data: { hName: "span", hProperties: { className: "mention" } }, children: [{ type: "text", value }] }
          : { type: "text", value },
      );
    });
  };
  return () => (tree: Node) => {
    if (pattern) walk(tree);
  };
}

/** La `@parola` che si sta scrivendo subito prima del cursore. */
export function mentionQuery(text: string, caret: number) {
  const match = /(?:^|\s)@([^\s@]{0,32})$/.exec(text.slice(0, caret));
  return match ? { start: caret - match[1]!.length - 1, query: match[1]!.toLowerCase() } : null;
}
