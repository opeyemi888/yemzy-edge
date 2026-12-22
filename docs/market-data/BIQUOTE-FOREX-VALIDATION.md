# BiQuote Forex provider validation

Status: integrated on the `development` branch for controlled testing. Not production-approved.

## Provider references

- API reference: https://api.biquote.io/docs/
- Terms of Use: https://api.biquote.io/terms.html
- Active symbols endpoint: https://biquote.io/api/active
- Symbol catalogue: https://biquote.io/api/symbols?type=Forex&quotedWithinDays=7
- EURUSD quote: https://biquote.io/api/EURUSD
- EURUSD hourly candles: https://biquote.io/api/EURUSD/ohlc?interval=1h&limit=20
- SignalR hub: https://biquote.io/hubs/tick

## Integration scope

- Forex quote and candle requests are routed to BiQuote by the authenticated `market-data` Supabase Edge Function.
- Forex quote cards use the provider midpoint, bid, ask, spread and timestamp where supplied.
- The chart requests real BiQuote OHLC bars. It does not create sample candles.
- The chart subscribes to the BiQuote SignalR `ReceiveTick` event and retains periodic quote refresh as a fallback.
- Forex chart intervals are limited to 1m, 5m, 15m, 30m, 1h, 4h and 1d.
- Non-Forex symbols continue to use the existing Twelve Data route and still require its server-side secret.
- The app must describe BiQuote values as indicative broker-feed prices, not guaranteed executable or official exchange prices.

## Known limitations and conditions

- BiQuote's Terms permit display and storage inside a product only to the extent BiQuote has rights to grant. Upstream broker redistribution rights remain unverified.
- Terms may change. Recheck and retain a dated copy of the applicable terms before public commercial launch.
- BiQuote provides no uptime SLA. Do not make it the only permanent provider.
- Do not expose a public raw-data API, bulk-download feed, or resell BiQuote's raw quotes/candles.
- The current app integration does not make BiQuote an execution venue or broker.
- The REST endpoints and SignalR connection could not be directly exercised from the build environment; live endpoint behaviour must be confirmed in the deployed app and during the reliability test.

## Manual validation plan

Run the following checks on the development preview and record date, device/network, result and any evidence.

| Check | Expected result | Status |
|---|---|---|
| EURUSD quote | Mid, bid, ask, spread and source are displayed when returned | Pending |
| GBPUSD quote | Real provider values; no fabricated fallback | Pending |
| USDJPY quote | Pair is present and precision is readable | Pending |
| USDCHF, USDCAD, NZDUSD, EURJPY, GBPJPY | Each symbol independently returns a valid quote or an explicit unavailable state | Pending |
| AUDUSD | Confirm actual availability; do not assume coverage | Pending |
| 1m / 5m / 15m / 30m / 1h / 4h / 1d candles | Valid OHLC bars and UTC timestamps | Pending |
| Unsupported weekly/monthly Forex intervals | Not offered in Forex chart controls | Pending |
| Live SignalR ticks | Quote changes without waiting for the fallback poll | Pending |
| SignalR reconnect | Subscription is restored after connection loss | Pending |
| Stale/closed market | Last quote is clearly identified as stale/closed; no false live claim | Pending |
| Offline / provider outage | No sample data; clear unavailable state | Pending |
| Android portrait and landscape | Chart and controls remain usable | Pending |

## 14-day reliability observation

For 14 consecutive days before a wider public launch, observe availability, quote age, stream disconnects/reconnects, missing candle windows, stale-market handling and Android background/foreground recovery. Compare indicative quotes with an independent reference, allowing for broker-feed differences. This is an observation plan, not a claim that monitoring has already occurred.

## Release gate

BiQuote is approved for technical development and controlled private-beta evaluation only. Reassess upstream rights, provider stability and a fallback provider before charging users for live Forex data or marketing it as a guaranteed live feed.
