"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { getAdSenseClient } from "@/lib/adsense";

declare global {
  interface Window {
    adsbygoogle?: Array<Record<string, unknown>>;
  }
}

interface AdSlotProps {
  slotId?: string;
  variant: "leaderboard" | "in-article" | "sidebar";
}

const SIZE_CLASSES: Record<AdSlotProps["variant"], string> = {
  leaderboard: "min-h-[90px] w-full",
  "in-article": "min-h-[120px] w-full",
  sidebar: "min-h-[250px] w-full",
};

export function AdSlot({ slotId, variant }: AdSlotProps) {
  const pathname = usePathname();
  const client = getAdSenseClient();
  const resolvedSlot =
    slotId ||
    (variant === "leaderboard"
      ? process.env.NEXT_PUBLIC_ADSENSE_SLOT_TOP
      : variant === "in-article"
        ? process.env.NEXT_PUBLIC_ADSENSE_SLOT_MID
        : process.env.NEXT_PUBLIC_ADSENSE_SLOT_SIDEBAR);

  const insRef = useRef<HTMLModElement>(null);

  useEffect(() => {
    const ins = insRef.current;
    if (!client || !resolvedSlot || !ins) return;
    if (ins.getAttribute("data-adsbygoogle-status")) return;
    try {
      (window.adsbygoogle = window.adsbygoogle || []).push({});
    } catch {
      // Ignore AdSense block/adblocker errors
    }
  }, [client, resolvedSlot, pathname]);

  if (!client || !resolvedSlot) {
    return null;
  }

  return (
    <aside
      aria-label="Advertisement"
      className={`my-4 flex items-center justify-center overflow-hidden rounded-md border border-rule bg-subtle/40 ${SIZE_CLASSES[variant]}`}
    >
      <ins
        key={pathname}
        ref={insRef}
        className="adsbygoogle block w-full text-center"
        data-ad-client={client}
        data-ad-slot={resolvedSlot}
        data-ad-format="auto"
        data-full-width-responsive="true"
      />
    </aside>
  );
}
