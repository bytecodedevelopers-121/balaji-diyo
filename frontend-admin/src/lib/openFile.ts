import { isAxiosError } from "axios";
import api from "@/lib/axios";

/** Files behind sign-in: an <a href> can't send the bearer token, so they are fetched as blobs. */
export async function getPrivateBlob(url: string, params?: object) {
  try {
    return await api.get<Blob>(url, { params, responseType: "blob" });
  } catch (error) {
    // With responseType "blob" the API's JSON error also arrives as a blob; unpack it so its message can be shown.
    if (isAxiosError(error) && error.response?.data instanceof Blob) {
      try { error.response.data = JSON.parse(await error.response.data.text()); } catch { /* not JSON: the caller's generic message is used */ }
    }
    throw error;
  }
}

/** Opens a private file in a new tab. */
export async function openPrivateFile(url: string): Promise<void> {
  const res = await getPrivateBlob(url);
  const objectUrl = URL.createObjectURL(res.data);
  window.open(objectUrl, "_blank", "noopener");
  setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
}

/** Saves a CSV endpoint to disk. `truncated` = the server hit its row limit. */
export async function downloadCsv(url: string, params: object | undefined, filename: string): Promise<{ truncated: boolean }> {
  const res = await getPrivateBlob(url, params);
  const objectUrl = URL.createObjectURL(res.data);
  const a = document.createElement("a");
  a.href = objectUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 10_000);
  return { truncated: res.headers["x-export-truncated"] === "true" };
}
