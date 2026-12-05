export interface TavilySearchResult {
  title: string
  url: string
  content: string
  favicon?: string
}

export interface TavilyResearchResponse {
  available: boolean
  answer?: string
  results: TavilySearchResult[]
  note?: string
}

const TAVILY_KEY = process.env.TAVILY_API_KEY || ''

/**
 * Queries Tavily for live web research & source extraction.
 * Returns available: false honestly when TAVILY_API_KEY is not configured
 * so Fytro never pretends to have searched the live web.
 */
export async function searchWithTavily(query: string): Promise<TavilyResearchResponse> {
  if (!TAVILY_KEY) {
    return {
      available: false,
      results: [],
      note: 'Live web search (TAVILY_API_KEY) is not configured on this server; relying on model knowledge and provided documents.',
    }
  }

  try {
    const res = await fetch('https://api.tavily.com/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        api_key: TAVILY_KEY,
        query: query.slice(0, 400),
        search_depth: 'advanced',
        include_answer: true,
        include_favicon: true,
        include_usage: true,
        max_results: 5,
      }),
      signal: AbortSignal.timeout(20000),
    })

    if (!res.ok) {
      return {
        available: false,
        results: [],
        note: `Web research request returned HTTP ${res.status}.`,
      }
    }

    const json = await res.json()
    const results: TavilySearchResult[] = Array.isArray(json?.results)
      ? json.results.map((r: any) => ({
          title: String(r?.title || 'Source'),
          url: String(r?.url || ''),
          content: String(r?.content || '').slice(0, 600),
          favicon: r?.favicon ? String(r.favicon) : undefined,
        }))
      : []

    return {
      available: true,
      answer: json?.answer ? String(json.answer) : undefined,
      results,
    }
  } catch (err: any) {
    return {
      available: false,
      results: [],
      note: err?.message || 'Live web research timed out.',
    }
  }
}

export function formatTavilyContext(res: TavilyResearchResponse): string {
  if (!res.available) {
    return res.note ? `\n[Web Research Status]\n${res.note}` : ''
  }
  const sources = res.results
    .map((r, i) => `${i + 1}. ${r.title} (${r.url})\n${r.content}`)
    .join('\n\n')
  return `\n[Live Web Research via Tavily]\n${res.answer ? `Summary: ${res.answer}\n\n` : ''}Sources:\n${sources}`
}
