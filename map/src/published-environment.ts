export type PublishedEnvironment = { time: "auto" | "day" | "night"; mountains: boolean };

/** The map's default look from world/content.json (NUDEL World Studio, Environment); null when none was published. */
export async function publishedEnvironment(): Promise<PublishedEnvironment | null> {
  try {
    const response = await fetch(`${import.meta.env.BASE_URL}world/content.json`, { cache: "no-cache" });
    // Without published content the site answers with its index page: not JSON, so null.
    const content = response.ok ? await response.json() as { format?: unknown; environment?: { time?: unknown; mountains?: unknown } } : null;
    if (content?.format !== 1 || !content.environment) return null;
    const { time, mountains } = content.environment;
    return { time: time === "day" || time === "night" ? time : "auto", mountains: mountains !== false };
  } catch { return null; }
}
