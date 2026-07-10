/**
 * Allow-listed web fetch + a thin web search (DuckDuckGo HTML scrape).
 * Used by the Agent's `webSearch` and `fetchUrl` tools so it can read
 * up-to-date Capacitor/Android docs at runtime.
 */

const ALLOWED_HOSTS = [
  "developer.android.com",
  "capacitorjs.com",
  "capawesome.io",
  "github.com",
  "raw.githubusercontent.com",
  "kotlinlang.org",
  "gradle.org",
  "docs.gradle.org",
  "stackoverflow.com",
  "duckduckgo.com",
  "html.duckduckgo.com",
];

const MAX_BYTES = 256 * 1024;

function hostAllowed(url: string): boolean {
  try {
    const u = new URL(url);
    if (u.protocol !== "https:") return false;
    return ALLOWED_HOSTS.some((h) => u.hostname === h || u.hostname.endsWith("." + h));
  } catch {
    return false;
  }
}

function htmlToText(html: string): string {
  // Cheap HTML → text. Strips scripts/styles, then tags.
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

export async function fetchUrl(url: string): Promise<string> {
  if (!hostAllowed(url)) {
    return `Refused: ${url} is not on the allow-list. Allowed hosts: ${ALLOWED_HOSTS.join(", ")}`;
  }
  try {
    const resp = await fetch(url, {
      headers: { "User-Agent": "NativeBridge-Agent/1.0", Accept: "text/html,text/plain,application/json" },
    });
    if (!resp.ok) return `HTTP ${resp.status} fetching ${url}`;
    const buf = await resp.arrayBuffer();
    const slice = buf.byteLength > MAX_BYTES ? buf.slice(0, MAX_BYTES) : buf;
    const text = new TextDecoder().decode(slice);
    const ct = resp.headers.get("content-type") || "";
    if (ct.includes("application/json") || ct.includes("text/plain")) return text.slice(0, 16000);
    return htmlToText(text).slice(0, 16000);
  } catch (e: any) {
    return `Fetch error: ${e?.message || String(e)}`;
  }
}

export async function webSearch(query: string): Promise<string> {
  if (!query.trim()) return "Empty query";
  try {
    const resp = await fetch(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`, {
      headers: { "User-Agent": "Mozilla/5.0 NativeBridge-Agent" },
    });
    if (!resp.ok) return `Search failed (HTTP ${resp.status})`;
    const html = await resp.text();
    const results: { title: string; url: string; snippet: string }[] = [];
    const re = /<a[^>]+class="result__a"[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>[\s\S]*?<a[^>]+class="result__snippet"[^>]*>([\s\S]*?)<\/a>/gi;
    let m: RegExpExecArray | null;
    while ((m = re.exec(html)) && results.length < 8) {
      results.push({
        url: m[1],
        title: htmlToText(m[2]),
        snippet: htmlToText(m[3]).slice(0, 220),
      });
    }
    if (results.length === 0) return `No results for "${query}"`;
    return results.map((r, i) => `${i + 1}. ${r.title}\n   ${r.url}\n   ${r.snippet}`).join("\n\n");
  } catch (e: any) {
    return `Search error: ${e?.message || String(e)}`;
  }
}
