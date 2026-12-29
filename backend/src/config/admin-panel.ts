/** Origin of the staff admin panel, without a trailing slash; '' when ADMIN_PANEL_URL is missing in production. */
export function adminPanelOrigin(): string {
  const configured = (process.env.ADMIN_PANEL_URL ?? '').trim().replace(/\/+$/, '');
  if (configured) return configured;
  return process.env.NODE_ENV === 'production' ? '' : 'http://localhost:5173';
}

/** Absolute URL of an admin-panel page, or '' when the panel's address isn't configured. */
export function adminPanelLink(path: string): string {
  const origin = adminPanelOrigin();
  return origin ? `${origin}${path}` : '';
}
