interface Node {
  type: string;
  value?: string;
  children?: Node[];
  data?: object;
}

const MARK: Node = { type: "mark" };

/** Plugin remark per `||testo||`, anche se in mezzo c'è grassetto o corsivo. Il codice resta com'è. */
export function remarkSpoilers() {
  const walk = (node: Node) => {
    if (!node.children) return;
    node.children.forEach(walk);
    const parts = node.children.flatMap((child) =>
      child.type === "text" && child.value!.includes("||")
        ? child.value!.split("||").flatMap((value, i) => [...(i ? [MARK] : []), ...(value ? [{ type: "text", value }] : [])])
        : [child],
    );
    const out: Node[] = [];
    for (let i = 0; i < parts.length; i++) {
      if (parts[i] !== MARK) {
        out.push(parts[i]!);
        continue;
      }
      const end = parts.indexOf(MARK, i + 1);
      // Senza chiusura restano due stanghette normali.
      if (end <= i + 1) {
        out.push({ type: "text", value: "||" });
        continue;
      }
      out.push({ type: "emphasis", data: { hName: "span", hProperties: { className: "spoiler" } }, children: parts.slice(i + 1, end) });
      i = end;
    }
    node.children = out;
  };
  return (tree: Node) => walk(tree);
}
