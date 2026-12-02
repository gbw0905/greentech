import { createElement, useEffect, useRef } from "react";

export function TradingViewWidget({
  symbol,
  label,
  height,
  title,
  dailySeries = false,
  period,
}: {
  symbol: string;
  label: string;
  height: number;
  title: string;
  dailySeries?: boolean;
  period?: string;
}) {
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const node = host.current;
    // Strict Mode re-runs effects. Don't detach the vendor script while it loads.
    if (!node || node.dataset["symbol"] === symbol) return;
    node.dataset["symbol"] = symbol;
    const script = document.createElement("script");
    script.src = "https://s3.tradingview.com/external-embedding/embed-widget-symbol-overview.js";
    script.async = true;
    script.textContent = JSON.stringify({
      symbols: [[label, symbol + "|" + (period ?? "1M")]],
      chartOnly: dailySeries,
      hideDateRanges: period !== undefined,
      width: "100%",
      height: "100%",
      locale: "en",
      colorTheme: "light",
      isTransparent: true,
      autosize: true,
      showVolume: false,
      chartType: "area",
      changeMode: "price-and-percent",
      dateRanges: [
        ...(dailySeries ? [] : ["1d|1"]),
        dailySeries ? "1m|1D" : "1m|30",
        dailySeries ? "3m|1D" : "3m|60",
        "12m|1D",
        "60m|1W",
        "all|1M",
      ],
    });
    node.replaceChildren(script);
  }, [symbol, label, dailySeries, period]);

  return (
    <div className="tradingview-widget-container" aria-label={title}>
      <div ref={host} className="tradingview-widget-container__widget" style={{ height }} />
      <div className="tradingview-widget-copyright" style={{ fontSize: 12, marginTop: 6 }}>
        <a href="https://www.tradingview.com/" rel="noopener nofollow" target="_blank">
          <span className="blue-text">Track all markets on TradingView</span>
        </a>
      </div>
    </div>
  );
}

export function TradingViewTicker({ symbol, onSelect }: { symbol: string; onSelect: () => void }) {
  return createElement("tv-single-ticker", {
    symbol,
    theme: "light",
    "hide-market-status": "",
    "ontv-link-open": (event: Event) => {
      event.preventDefault();
      onSelect();
    },
  });
}
