"use client";

import { useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { X } from "lucide-react";

interface RouteTransitionNoticeProps {
  title: string;
  body: string;
  dismissLabel: string;
}

export function RouteTransitionNotice({
  title,
  body,
  dismissLabel,
}: RouteTransitionNoticeProps) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const noticeType = searchParams.get("notice");
  const [dismissedFor, setDismissedFor] = useState<string | null>(null);

  if (noticeType !== "screen-consolidated" || dismissedFor === noticeType) {
    return null;
  }

  function handleDismiss() {
    setDismissedFor(noticeType);
    const next = new URLSearchParams(searchParams.toString());
    next.delete("notice");
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }

  return (
    <div
      role="status"
      className="mb-6 flex items-start justify-between gap-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-4 py-3 text-sm"
    >
      <div className="space-y-0.5">
        <p className="font-medium text-[var(--text-primary)]">{title}</p>
        <p className="text-xs text-[var(--text-muted)]">{body}</p>
      </div>
      <button
        type="button"
        onClick={handleDismiss}
        aria-label={dismissLabel}
        className="shrink-0 rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)] cursor-pointer"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}
