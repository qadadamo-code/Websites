/**
 * Cookie names, in a module of their own.
 *
 * The public navbar needs `SESSION_HINT_COOKIE` in the browser. Importing it
 * from `session.ts` dragged `next/headers` into the client bundle and broke
 * every page, so the names live here where nothing server-only can follow them.
 */

/** The signed session. http-only: never readable from JavaScript. */
export const SESSION_COOKIE = "planet_admin_session";

/**
 * A hint for the browser, not a credential.
 *
 * The session cookie is http-only, so the public navbar cannot tell whether the
 * owner is signed in — and reading the session on the server in the root layout
 * would opt every page of the site out of static rendering, slowing the site
 * down for every visitor in order to change one menu item.
 *
 * This cookie therefore carries no authority whatsoever: it decides only
 * whether the dropdown says "Owner login" or "Admin dashboard". Forging it in a
 * browser's dev tools changes the wording of a link and nothing else — the link
 * still lands on `/admin`, where the middleware and every server action check
 * the real signed session.
 */
export const SESSION_HINT_COOKIE = "planet_admin_hint";
