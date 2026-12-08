function extractHtmlSummary(html: string): string {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const h1Match = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
  const raw = (titleMatch?.[1] || h1Match?.[1] || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120);
  return raw;
}

export async function safeFetchJson<T = Record<string, unknown>>(
  input: RequestInfo | URL,
  init?: RequestInit
): Promise<{ res: Response; data: T }> {
  const res = await fetch(input, {
    credentials: 'same-origin',
    ...init,
  });

  const rawText = await res.text();
  const trimmed = rawText.trimStart();

  if (!trimmed) {
    if (!res.ok) {
      throw new Error(`Request failed (HTTP ${res.status}). Please try again.`);
    }
    return { res, data: {} as T };
  }

  if (trimmed.startsWith('<')) {
    const summary = extractHtmlSummary(rawText);
    const detail = summary ? ` (${summary})` : '';
    throw new Error(
      res.status >= 500
        ? `Server is temporarily restarting or unavailable (HTTP ${res.status}${detail}). Please wait a moment and try again.`
        : `Proxy or session returned an HTML page (HTTP ${res.status}${detail}). Try reloading this page or opening the app in a new browser tab.`
    );
  }

  let parsed: T;
  try {
    parsed = JSON.parse(rawText) as T;
  } catch {
    throw new Error(`Unexpected response format from server (HTTP ${res.status}). Please reload and try again.`);
  }

  return { res, data: parsed };
}
