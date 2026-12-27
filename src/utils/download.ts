/**
 * Fetches a file from the same-origin API inside the authenticated browser session
 * and verifies Content-Type before saving so an HTML error/auth redirect page can
 * never be silently downloaded as a corrupt .zip file.
 */
export async function downloadApiFile(
  url: string,
  filename: string,
  expectedTypeSubstring: string,
  onToast?: (msg: string) => void,
): Promise<boolean> {
  try {
    onToast?.(`Preparing ${filename}…`);
    const res = await fetch(url, { credentials: 'same-origin', cache: 'no-store' });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    if (expectedTypeSubstring && !ct.includes(expectedTypeSubstring)) {
      throw new Error(`Unexpected response (${ct || 'unknown'}) instead of ${filename}.`);
    }
    const blob = await res.blob();
    if (blob.size === 0) {
      throw new Error('Downloaded file was empty.');
    }
    const blobUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(blobUrl), 4000);
    const sizeMb = blob.size >= 1024 * 1024 ? `${(blob.size / (1024 * 1024)).toFixed(2)} MB` : `${Math.round(blob.size / 1024)} KB`;
    onToast?.(`Downloaded ${filename} (${sizeMb}).`);
    return true;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    onToast?.(`Download failed: ${msg}`);
    return false;
  }
}
