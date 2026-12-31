"use client";

import { useEffect } from "react";
import { recordFrecencyVisit } from "@/lib/frecency";

export function RecordStockVisit({
  ticker,
  name,
}: {
  ticker: string;
  name: string;
}) {
  useEffect(() => {
    const cleanTicker = ticker.trim().toUpperCase();
    if (!cleanTicker) return;
    recordFrecencyVisit({
      kind: "stock",
      href: `/stock/${cleanTicker}`,
      label: name || cleanTicker,
      sublabel: cleanTicker,
    });
  }, [ticker, name]);

  return null;
}
