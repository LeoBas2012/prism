/** Testo da pubblicare: formato di Discord (`content`), di Slack (`text`) o un evento di GitHub. */
export function format(body: any, githubEvent: string | null): string {
  if (githubEvent) return github(body, githubEvent);
  const text = body?.content ?? body?.text;
  return typeof text === "string" ? text.trim().slice(0, 4000) : "";
}

// I titoli arrivano da chiunque: senza a capo né parentesi non diventano altro Markdown.
const plain = (value: unknown) => String(value ?? "").split("\n")[0]!.replace(/[\[\]()`]/g, "").slice(0, 120);

function github(body: any, event: string): string {
  const repo = plain(body?.repository?.full_name);
  const who = plain(body?.sender?.login);
  if (event === "push" && body.commits?.length) {
    const lines = body.commits.slice(0, 5).map((c: any) => `- ${plain(c.message)}`);
    return `**${repo}**: ${who} ha caricato ${body.commits.length} commit\n${lines.join("\n")}`;
  }
  const item = body?.issue ?? body?.pull_request;
  if ((event === "issues" || event === "pull_request") && item)
    return `**${repo}**: ${who} · ${event === "issues" ? "segnalazione" : "pull request"} #${item.number} ${plain(body.action)}: ${plain(item.title)}\n${item.html_url}`;
  if (event === "release" && body.action === "published") return `**${repo}**: pubblicata ${plain(body.release?.tag_name)}\n${body.release?.html_url}`;
  return "";
}
