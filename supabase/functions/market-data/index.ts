const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const intervals: Record<string, string> = {
  "1m": "1min",
  "5m": "5min",
  "15m": "15min",
  "30m": "30min",
  "1H": "1h",
  "4H": "4h",
  "1D": "1day",
  "1W": "1week",
  "1M": "1month",
};

const cryptoAssets = new Set([
  "BTC", "ETH", "SOL", "XRP", "BNB", "ADA", "DOGE", "LTC", "AVAX",
  "LINK", "DOT", "TRX", "BCH", "TON", "SHIB", "SUI", "XLM", "HBAR",
]);

const currencyCodes = new Set([
  "USD", "EUR", "GBP", "JPY", "CHF", "CAD", "AUD", "NZD", "ZAR", "MXN",
]);

function providerSymbol(symbol: string): string {
  if (/^[A-Z]{6}$/.test(symbol)) {
    const base = symbol.slice(0, 3);
    const quote = symbol.slice(3);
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
  const normalized = value.includes("T") ? value : value.replace(" ", "T");
  const milliseconds = Date.parse(normalized.endsWith("Z") ? normalized : normalized + "Z");
  if (!Number.isFinite(milliseconds)) throw new Error("The provider returned an invalid candle timestamp.");
  return Math.floor(milliseconds / 1000);
}

function normalizeQuote(payload: Record<string, unknown>, symbol: string) {
  return {
    symbol: payload.symbol || symbol, name: payload.name || null, exchange: payload.exchange || null,
    currency: payload.currency || null, datetime: payload.datetime || null,
    timestamp: parseNumber(payload.timestamp), open: parseNumber(payload.open), high: parseNumber(payload.high),
    low: parseNumber(payload.low), close: parseNumber(payload.close), previousClose: parseNumber(payload.previous_close),
    change: parseNumber(payload.change), percentChange: parseNumber(payload.percent_change),
    volume: parseNumber(payload.volume), isMarketOpen: payload.is_market_open === true || payload.is_market_open === "true",
  };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);

  const apiKey = Deno.env.get("TWELVE_DATA_API_KEY");
  if (!apiKey) {
    return json({
      code: "provider_not_configured",
      error: "The market-data provider key has not been configured in Supabase yet.",
    }, 503);
  }

  try {
    const body = await req.json();
    const action = body?.action;

    if (action === "quotes") {
      const requestedSymbols = Array.isArray(body?.symbols)
        ? [...new Set(body.symbols.filter((value: unknown): value is string => typeof value === "string").map((value: string) => value.trim().toUpperCase()))].slice(0, 10)
        : [];
      if (!requestedSymbols.length || requestedSymbols.some((value: string) => !/^[A-Z0-9.]{1,15}$/.test(value))) {
        return json({ error: "Provide between one and ten valid instrument symbols." }, 400);
      }
      const requests: Record<string, { url: string }> = {};
      requestedSymbols.forEach((requested: string, index: number) => {
        const mapped = providerSymbol(requested);
        const params = new URLSearchParams({ symbol: mapped, apikey: apiKey });
        requests["quote_" + index] = { url: "/quote?" + params.toString() };
      });
      const upstream = await fetch("https://api.twelvedata.com/batch", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(requests),
      });
      const payload = await upstream.json();
      if (!upstream.ok || payload?.status === "error") {
        return json({ code: "provider_error", error: payload?.message || "The market-data provider could not fulfil the quote request." }, upstream.status === 429 ? 429 : 502);
      }
      const quotes = requestedSymbols.map((requested: string, index: number) => {
        const item = payload?.data?.["quote_" + index];
        const response = item?.response;
        if (item?.status !== "success" || !response || response?.status === "error") return null;
        const quote = normalizeQuote(response, requested);
        return quote.close === null ? null : { requestedSymbol: requested, quote };
      }).filter(Boolean);
      return json({ source: "Twelve Data", quotes, receivedAt: new Date().toISOString() });
    }

    const rawSymbol = typeof body?.symbol === "string" ? body.symbol.trim().toUpperCase() : "";
    if (!/^[A-Z0-9.]{1,15}$/.test(rawSymbol)) return json({ error: "A valid instrument symbol is required." }, 400);
    const symbol = providerSymbol(rawSymbol);
    const endpoint = new URL(action === "quote" ? "https://api.twelvedata.com/quote" : "https://api.twelvedata.com/time_series");
    endpoint.searchParams.set("symbol", symbol);
    endpoint.searchParams.set("apikey", apiKey);

    if (action === "time_series") {
      const requestedInterval = typeof body?.interval === "string" ? body.interval : "1H";
      const interval = intervals[requestedInterval];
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
      const quote = normalizeQuote(payload, symbol);
      if (quote.close === null) return json({ code: "no_quote", error: "No current quote is available for this instrument." }, 404);
      return json({ source: "Twelve Data", quote, receivedAt: new Date().toISOString() });
    }

    if (!Array.isArray(payload?.values) || payload.values.length === 0) {
      return json({ code: "no_history", error: "No historical candles are available for this instrument and timeframe." }, 404);
    }

    const bars = payload.values.map((item: Record<string, unknown>) => ({
      time: parseTime(String(item.datetime)) ,
      open: parseNumber(item.open),
      high: parseNumber(item.high),
      low: parseNumber(item.low),
      close: parseNumber(item.close),
      volume: parseNumber(item.volume),
    })).filter((item: { time: number; open: number | null; high: number | null; low: number | null; close: number | null }) =>
      item.open !== null && item.high !== null && item.low !== null && item.close !== null
    ).sort((a: { time: number }, b: { time: number }) => a.time - b.time);

    return json({
      source: "Twelve Data",
      symbol: payload.meta?.symbol || symbol,
      exchange: payload.meta?.exchange || null,
      timezone: payload.meta?.exchange_timezone || "UTC",
      interval: payload.meta?.interval || null,
      bars,
      receivedAt: new Date().toISOString(),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unexpected market-data error.";
    return json({ code: "market_data_error", error: message }, 400);
  }
});
