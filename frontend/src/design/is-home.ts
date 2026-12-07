/**
 * Whether `usePathname()` is pointing at the homepage. When the cached homepage is re-rendered on the
 * server in production, the pathname can come through as "/index" instead of "/", and React keeps the
 * server's class names, so the page would lose its homepage layout.
 */
export function isHomePath(pathname: string): boolean {
  return pathname === "/" || pathname === "/index";
}
