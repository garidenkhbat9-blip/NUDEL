/**
 * Where the NUDEL map's own files (styles/*.json, data/*.geojson) are read from.
 * The Studio lives next to the map in the NUDEL repo (map/ and studio/): Vite serves map/public at
 * the site root in development and copies it into the build, so both show the very same city.
 * Set VITE_NUDEL_MAP_ORIGIN to read them from another deployment instead.
 */
export const NUDEL_MAP_PUBLIC_URL = "https://nudel-map.pages.dev";

export function nudelMapOrigin(env: Record<string, string | undefined> = import.meta.env): string {
  const configured = env.VITE_NUDEL_MAP_ORIGIN?.trim();
  return (configured || "").replace(/\/+$/, "");
}

export function nudelAsset(path: string, env?: Record<string, string | undefined>): string {
  return `${nudelMapOrigin(env)}/${path.replace(/^\/+/, "")}`;
}
