const MAX_NAME = 22;

/** The workspace name, short enough to sit in front of an alert title. */
export function shortWorkspaceName(name: string | null | undefined): string {
  const full = (name ?? "").trim();
  if (full.length <= MAX_NAME) return full;
  const cut = full.slice(0, MAX_NAME);
  const space = cut.lastIndexOf(" ");
  return `${(space > 8 ? cut.slice(0, space) : cut).trimEnd()}…`;
}

/**
 * "Revibe · Callback overdue". Alerts reach the whole computer, so people
 * with two workspaces open must see which one is calling.
 */
export function workspaceTitle(name: string | null | undefined, title: string): string {
  const short = shortWorkspaceName(name);
  return short ? `${short} · ${title}` : title;
}
