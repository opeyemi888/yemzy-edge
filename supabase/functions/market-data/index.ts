const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const twelveDataIntervals: Record<string, string> = {
  "1m": "1min", "5m": "5min", "15m": "15min", "30m": "30min",
  "1H": "1h", "4H": "4h", "1D": "1day", "1W": "1week", "1M": "1month",
};
const biquoteIntervals: Record<string, string> = {
  "1m": "1m", "5m": "5m", "15m": "15m", "30m": "30m",
  "1H": "1h", "4H": "4h", "1D": "1d",
};
const cryptoAssets = new Set([
  "BTC", "ETH", "SOL", "XRP", "BNB", "ADA", "DOGE", "LTC", "AVAX",
  "LINK", "DOT", "TRX", "BCH", "TON", "SHIB", "SUI", "XLM", "HBAR",
]);
const currencyCodes = new Set([
  "USD", "EUR", "GBP", "JPY", "CHF", "CAD", "AUD", "NZD", "ZAR", "MXN",
]);

function isForexSymbol(symbol: string): boolean {
  return /^[A-Z]{6}$/.test(symbol) &&
    currencyCodes.has(symbol.slice(0, 3)) &&
    currencyCodes.has(symbol.slice(3, 6));
}
function twelveDataSymbol(symbol: string): string {
  if (/^[A-Z]{6}$/.test(symbol)) {
    const base = symbol.slice(0, 3), quote = symbol.slice(3);
    if (currencyCodes.has(base) && currencyCodes.has(quote)) return base + "/" + quote;
    if (cryptoAssets.has(base) && quote === "USD") return base + "/USD";
  }
  if (symbol === "XAUUSD" || symbol === "XAGUSD") return symbol.slice(0, 3) + "/USD";
  if (/^[A-Z][A-Z0-9.]{0,9}$/.test(symbol)) return symbol;
  throw new Error("This instrument symbol is not supported by the current provider mapping.");
}
function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}
function parseNumber(value: unknown): number | null {
  if (value === undefined || value === null || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}
function parseTime(value: string): number {
  const milliseconds = Date.parse(value);
  if (!Number.isFinite(milliseconds)) throw new Error("The provider returned an invalid candle timestamp.");
  return Math.floor(milliseconds / 1000);
}

async function fetchBiQuote(url: URL, attempts = 3): Promise<Response> {
  let lastError: unknown;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      const response = await fetch(url, {
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(10000),
      });
      if (response.ok || (response.status < 500 && response.status !== 429) || attempt === attempts - 1) return response;
      lastError = new Error("BiQuote temporarily returned HTTP " + response.status + ".");
    } catch (error) {
      lastError = error;
      if (attempt === attempts - 1) break;
    }
    await new Promise((resolve) => setTimeout(resolve, 350 * (attempt + 1)));
  }
  throw lastError instanceof Error ? lastError : new Error("BiQuote could not be reached after retrying.");
}
function normalizeTwelveQuote(payload: Record<string, unknown>, symbol: string) {
  return {
    symbol: payload.symbol || symbol, name: payload.name || null, exchange: payload.exchange || null,
    currency: payload.currency || null, datetime: payload.datetime || null,
    timestamp: parseNumber(payload.timestamp), open: parseNumber(payload.open), high: parseNumber(payload.high),
    low: parseNumber(payload.low), close: parseNumber(payload.close), previousClose: parseNumber(payload.previous_close),
    change: parseNumber(payload.change), percentChange: parseNumber(payload.percent_change),
    volume: parseNumber(payload.volume), isMarketOpen: payload.is_market_open === true || payload.is_market_open === "true",
    provider: "Twelve Data", dataType: "Provider quote",
  };
}
function normalizeBiQuote(payload: Record<string, unknown>, symbol: string) {
  const marketState = typeof payload.marketState === "string" ? payload.marketState : "unknown";
  const timestamp = typeof payload.timestamp === "string" ? Date.parse(payload.timestamp) : Number.NaN;
  return {
    symbol, name: payload.description || symbol, exchange: "Forex",
    currency: "Indicative · BiQuote", datetime: typeof payload.timestamp === "string" ? payload.timestamp : null,
    timestamp: Number.isFinite(timestamp) ? Math.floor(timestamp / 1000) : null,
    open: null, high: parseNumber(payload.high), low: parseNumber(payload.low),
    close: parseNumber(payload.mid), previousClose: null, change: null,
    percentChange: marketState === "closed" ? null : parseNumber(payload.dayDiffPercent),
    volume: null, isMarketOpen: marketState !== "closed",
    bid: parseNumber(payload.bid), ask: parseNumber(payload.ask), spread: parseNumber(payload.spread),
    marketState, stale: payload.stale === true,
    quoteAgeSeconds: parseNumber(payload.quoteAgeSeconds),
    provider: "BiQuote", dataType: "Indicative live",
    upstreamSource: typeof payload.source === "string" ? payload.source : null,
  };
}
async function biquoteLatest(symbols: string[]): Promise<Record<string, Record<string, unknown>>> {
  const url = new URL("https://biquote.io/api/latest");
  for (const symbol of symbols) url.searchParams.append("symbols", symbol);
  const response = await fetchBiQuote(url);
  const payload = await response.json();
  if (!response.ok) {
    const message = typeof payload?.message === "string" ? payload.message : "BiQuote could not return Forex quotes.";
    throw new Error(message);
  }
  if (Array.isArray(payload)) {
    return Object.fromEntries(payload.map((item: Record<string, unknown>) => [String(item.symbol || item.name || ""), item]));
  }
  return payload && typeof payload === "object" ? payload as Record<string, Record<string, unknown>> : {};
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);

  try {
    const body = await req.json();
    const action = body?.action;
    const apiKey = Deno.env.get("TWELVE_DATA_API_KEY");

    if (action === "quotes") {
      const requestedSymbols = Array.isArray(body?.symbols)
        ? [...new Set(body.symbols.filter((value: unknown): value is string => typeof value === "string").map((value: string) => value.trim().toUpperCase()))].slice(0, 10)
        : [];
      if (!requestedSymbols.length || requestedSymbols.some((value: string) => !/^[A-Z0-9.]{1,15}$/.test(value))) {
        return json({ error: "Provide between one and ten valid instrument symbols." }, 400);
      }

      const forexSymbols = requestedSymbols.filter(isForexSymbol);
      const otherSymbols = requestedSymbols.filter((symbol: string) => !isForexSymbol(symbol));
      const quotes: Array<{ requestedSymbol: string; quote: Record<string, unknown> }> = [];
      const unavailable: string[] = [];

      if (forexSymbols.length) {
        try {
          const payload = await biquoteLatest(forexSymbols);
          for (const symbol of forexSymbols) {
            const item = payload[symbol];
            const quote = item ? normalizeBiQuote(item, symbol) : null;
            if (quote && quote.close !== null) quotes.push({ requestedSymbol: symbol, quote });
            else unavailable.push(symbol);
          }
        } catch {
          unavailable.push(...forexSymbols);
        }
      }

      if (otherSymbols.length && apiKey) {
        const requests: Record<string, { url: string }> = {};
        otherSymbols.forEach((requested: string, index: number) => {
          const mapped = twelveDataSymbol(requested);
          const params = new URLSearchParams({ symbol: mapped, apikey: apiKey });
          requests["quote_" + index] = { url: "/quote?" + params.toString() };
        });
        const upstream = await fetch("https://api.twelvedata.com/batch", {
          method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify(requests),
        });
        const payload = await upstream.json();
        if (upstream.ok && payload?.status !== "error") {
          otherSymbols.forEach((requested: string, index: number) => {
            const item = payload?.data?.["quote_" + index];
            const response = item?.response;
            if (item?.status === "success" && response && response?.status !== "error") {
              const quote = normalizeTwelveQuote(response, requested);
              if (quote.close !== null) quotes.push({ requestedSymbol: requested, quote });
              else unavailable.push(requested);
            } else unavailable.push(requested);
          });
        } else unavailable.push(...otherSymbols);
      } else if (otherSymbols.length) {
        unavailable.push(...otherSymbols);
      }

      return json({
        source: "BiQuote and Twelve Data",
        quotes,
        unavailable,
        receivedAt: new Date().toISOString(),
        note: "BiQuote Forex prices are indicative broker-feed prices, not guaranteed executable prices.",
      });
    }

    const rawSymbol = typeof body?.symbol === "string" ? body.symbol.trim().toUpperCase() : "";
    if (!/^[A-Z0-9.]{1,15}$/.test(rawSymbol)) return json({ error: "A valid instrument symbol is required." }, 400);

    if (isForexSymbol(rawSymbol)) {
      if (action === "quote") {
        const quoteEndpoint = new URL("https://biquote.io/api/" + rawSymbol);
        quoteEndpoint.searchParams.set("allowStale", "false");
        const upstream = await fetchBiQuote(quoteEndpoint);
        const payload = await upstream.json();
        if (!upstream.ok) {
          return json({ code: "biquote_unavailable", error: payload?.message || "No current BiQuote quote is available for this pair." }, upstream.status === 404 ? 404 : 502);
        }
        const quote = normalizeBiQuote(payload, rawSymbol);
        if (quote.close === null) return json({ code: "no_quote", error: "BiQuote returned no usable midpoint for this pair." }, 404);
        return json({ source: "BiQuote", quote, receivedAt: new Date().toISOString(), note: "Indicative broker-feed price." });
      }

      if (action === "time_series") {
        const requestedInterval = typeof body?.interval === "string" ? body.interval : "1H";
        const interval = biquoteIntervals[requestedInterval];
        if (!interval) return json({ code: "unsupported_interval", error: "BiQuote Forex candles support 1m, 5m, 15m, 30m, 1H, 4H and 1D. Weekly and monthly candles are not available from this provider." }, 422);
        const endpoint = new URL("https://biquote.io/api/" + rawSymbol + "/ohlc");
        endpoint.searchParams.set("interval", interval);
        endpoint.searchParams.set("limit", "200");
        const upstream = await fetchBiQuote(endpoint);
        const payload = await upstream.json();
        if (!upstream.ok || !Array.isArray(payload?.bars)) {
          return json({ code: "biquote_history_unavailable", error: payload?.message || "BiQuote returned no historical candles for this pair and timeframe." }, upstream.status === 404 ? 404 : 502);
        }
        const bars = payload.bars.map((item: Record<string, unknown>) => ({
          time: parseTime(String(item.openTime)),
          open: parseNumber(item.open), high: parseNumber(item.high),
          low: parseNumber(item.low), close: parseNumber(item.close), volume: null,
        })).filter((item: { time: number; open: number | null; high: number | null; low: number | null; close: number | null }) =>
          item.open !== null && item.high !== null && item.low !== null && item.close !== null
        ).sort((a: { time: number }, b: { time: number }) => a.time - b.time);
        return json({
          source: "BiQuote", dataType: "Indicative Forex candles", symbol: rawSymbol,
          interval, bars, receivedAt: new Date().toISOString(),
          note: "Candles are built from indicative mid prices. Forex volume is not exchange volume.",
        });
      }
      return json({ error: "Unsupported market-data action." }, 400);
    }

    if (!apiKey) {
      return json({
        code: "provider_not_configured",
        error: "This non-Forex market still requires a configured Twelve Data provider key. BiQuote Forex data does not require a key.",
      }, 503);
    }

    const symbol = twelveDataSymbol(rawSymbol);
    const endpoint = new URL(action === "quote" ? "https://api.twelvedata.com/quote" : "https://api.twelvedata.com/time_series");
    endpoint.searchParams.set("symbol", symbol);
    endpoint.searchParams.set("apikey", apiKey);

    if (action === "time_series") {
      const requestedInterval = typeof body?.interval === "string" ? body.interval : "1H";
      const interval = twelveDataIntervals[requestedInterval];
      if (!interval) return json({ error: "Unsupported chart timeframe." }, 400);
      endpoint.searchParams.set("interval", interval);
      endpoint.searchParams.set("outputsize", "200");
      endpoint.searchParams.set("order", "asc");
      endpoint.searchParams.set("timezone", "UTC");
    } else if (action !== "quote") {
      return json({ error: "Unsupported market-data action." }, 400);
    }

    const upstream = await fetch(endpoint.toString(), { headers: { Accept: "application/json" } });
    const payload = await upstream.json();
    if (!upstream.ok || payload?.status === "error" || payload?.code) {
      const providerMessage = typeof payload?.message === "string" ? payload.message : "The market-data provider could not fulfil this request.";
      const status = upstream.status === 429 ? 429 : upstream.status >= 500 ? 502 : 422;
      return json({ code: "provider_error", error: providerMessage }, status);
    }
    if (action === "quote") {
      const quote = normalizeTwelveQuote(payload, symbol);
      if (quote.close === null) return json({ code: "no_quote", error: "No current quote is available for this instrument." }, 404);
      return json({ source: "Twelve Data", quote, receivedAt: new Date().toISOString() });
    }
    if (!Array.isArray(payload?.values) || payload.values.length === 0) {
      return json({ code: "no_history", error: "No historical candles are available for this instrument and timeframe." }, 404);
    }
    const bars = payload.values.map((item: Record<string, unknown>) => ({
      time: parseTime(String(item.datetime)), open: parseNumber(item.open), high: parseNumber(item.high),
      low: parseNumber(item.low), close: parseNumber(item.close), volume: parseNumber(item.volume),
    })).filter((item: { time: number; open: number | null; high: number | null; low: number | null; close: number | null }) =>
      item.open !== null && item.high !== null && item.low !== null && item.close !== null
    ).sort((a: { time: number }, b: { time: number }) => a.time - b.time);
    return json({
      source: "Twelve Data", symbol: payload.meta?.symbol || symbol,
      exchange: payload.meta?.exchange || null, timezone: payload.meta?.exchange_timezone || "UTC",
      interval: payload.meta?.interval || null, bars, receivedAt: new Date().toISOString(),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unexpected market-data error.";
    const transportFailure = /fetch|connection|timeout|http2|network|biquote could not be reached/i.test(message);
    return json({
      code: transportFailure ? "upstream_unavailable" : "market_data_error",
      error: transportFailure
        ? "The market-data provider could not be reached after a few attempts. Please retry shortly."
        : message,
    }, transportFailure ? 502 : 400);
  }
});
