/** True when a tab opened for one person now holds another person's login. */
export function isDifferentLogin(tabUserId: string | null, sessionUserId: string | null | undefined): boolean {
  return Boolean(tabUserId && sessionUserId && tabUserId !== sessionUserId);
}
