import { Injectable } from '@nestjs/common'

export interface TavilyResult {
  title: string
  url: string
  content: string
}

@Injectable()
export class ResearchService {
  private readonly tavilyKey = process.env.TAVILY_API_KEY || ''

  async search(query: string): Promise<{ available: boolean; answer?: string; results: TavilyResult[]; note?: string }> {
    if (!this.tavilyKey) {
      return {
        available: false,
        results: [],
        note: 'Live web search (TAVILY_API_KEY) is not configured.',
      }
    }

    try {
      const res = await fetch('https://api.tavily.com/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          api_key: this.tavilyKey,
          query: query.slice(0, 400),
          search_depth: 'advanced',
          include_answer: true,
          max_results: 5,
        }),
        signal: AbortSignal.timeout(20000),
      })
      if (!res.ok) {
        return { available: false, results: [], note: `Tavily HTTP ${res.status}` }
      }
      const json: any = await res.json()
      const results: TavilyResult[] = Array.isArray(json?.results)
        ? json.results.map((r: any) => ({
            title: String(r?.title || 'Source'),
            url: String(r?.url || ''),
            content: String(r?.content || '').slice(0, 600),
          }))
        : []
      return {
        available: true,
        answer: json?.answer ? String(json.answer) : undefined,
        results,
      }
    } catch (err: any) {
      return { available: false, results: [], note: err?.message || 'Tavily request failed' }
    }
  }
}
