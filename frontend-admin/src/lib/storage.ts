// ── Local disk storage helpers ─────────────────────────────────────────────
// VITE_FILE_BASE_URL points directly at the Express server (no /api suffix).
// Public files are served as plain static files at /files/public/*.
// Private files are fetched via the authenticated API at /api/files/private/*.

// Without VITE_FILE_BASE_URL the files are on the API server: the API address without its /api suffix.
// Trailing slashes and an "/api" ending are removed from either setting: with them every image address
// got a doubled slash or landed under /api, which the server answers with 404 (a broken image).
const FILE_BASE_URL = (
  (import.meta.env.VITE_FILE_BASE_URL as string | undefined)?.trim() ||
  ((import.meta.env.VITE_API_URL as string | undefined) ?? "").trim()
)
  .replace(/\/+$/, "")
  .replace(/\/api$/, "");

// Storage path builders (no extension — the server appends .webp for images
// after sharp compression).
export const STORAGE_PATHS = {
  userAvatar: (userId: string) => `users/avatars/${userId}`,
};

// Build a direct URL for a public file (no auth required — served by express.static).
// A path that is already a full address (an image linked from another site) is used as it is.
export const getPublicUrl = (path: string): string =>
  /^https?:\/\//i.test(path)
    ? path
    : `${FILE_BASE_URL}/files/public/${path.replace(/^\/+/, "").replace(/^files\/public\//, "")}`;

// Build the API URL for a private file (requires Authorization header).
export const getPrivateUrl = (path: string): string =>
  `${FILE_BASE_URL}/api/files/private/${path.replace(/^\/+/, "")}`;
