/**
 * Address of a file in public/. The offline zip runs from file://, where browsers refuse to load models
 * and recordings, so scripts/pack-offline.mjs puts them into assets/files.js (base64) and this turns them back
 * into something loadable. Online and in the desktop apps it is simply the normal address.
 */
export function assetUrl(path: string): string {
  const packed = (globalThis as { __MICHI_FILES?: Record<string, string> }).__MICHI_FILES?.[path];
  if (!packed) return `${import.meta.env.BASE_URL}${path}`;
  const raw = atob(packed);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return URL.createObjectURL(new Blob([bytes]));
}
