import { afterEach, describe, expect, it, vi } from "vitest";

async function load(env: { file?: string; api?: string }) {
  vi.resetModules();
  vi.stubEnv("VITE_FILE_BASE_URL", env.file ?? "");
  vi.stubEnv("VITE_API_URL", env.api ?? "");
  return import("./storage");
}

describe("getPublicUrl", () => {
  afterEach(() => vi.unstubAllEnvs());

  it.each([
    [{ file: "https://api.example.com" }],
    [{ file: "https://api.example.com/" }],
    [{ file: "https://api.example.com/api" }],
    [{ file: "https://api.example.com/api/" }],
    [{ api: "https://api.example.com/api" }],
    [{ api: "https://api.example.com/api/" }],
  ])("builds one clean address from %o", async (env) => {
    const { getPublicUrl } = await load(env);
    expect(getPublicUrl("gallery/a.webp")).toBe("https://api.example.com/files/public/gallery/a.webp");
    expect(getPublicUrl("/gallery/a.webp")).toBe("https://api.example.com/files/public/gallery/a.webp");
  });

  it("keeps full addresses as they are", async () => {
    const { getPublicUrl } = await load({ file: "https://api.example.com" });
    expect(getPublicUrl("https://upload.example.org/x.jpg")).toBe("https://upload.example.org/x.jpg");
  });
});
