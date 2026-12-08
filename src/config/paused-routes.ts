/**
 * Marketing sections that are switched off for now. Each one (and everything under it) redirects to
 * the landing page and is left out of the header, footer and sitemap. The page files are kept, so
 * removing an entry here brings that section back.
 */
export const PAUSED_ROUTES = [
  "/about",
  "/blog",
  "/compare",
  "/platform",
  "/platforms",
  "/pricing",
  "/product",
  "/tools",
];

/** Takes a path or href such as "/blog/some-post" or "/pricing?plan=agency". */
export function isPausedRoute(href: string): boolean {
  const path = href.split(/[?#]/)[0];
  return PAUSED_ROUTES.some((route) => path === route || path.startsWith(`${route}/`));
}
