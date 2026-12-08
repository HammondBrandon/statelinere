import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/cn";

/**
 * Compact pager: Prev · 1 … 4 5 6 … 120 · Next (same windowing as Journey).
 * Server-rendered links, so every page is a real, shareable URL.
 */
export default function Pagination({
  page,
  totalPages,
  href,
}: {
  page: number;
  totalPages: number;
  href: (page: number) => string;
}) {
  if (totalPages <= 1) return null;

  const pages: (number | "gap")[] = [];
  if (totalPages <= 7) {
    for (let i = 1; i <= totalPages; i++) pages.push(i);
  } else {
    pages.push(1);
    if (page > 3) pages.push("gap");
    for (let i = Math.max(2, page - 1); i <= Math.min(totalPages - 1, page + 1); i++) pages.push(i);
    if (page < totalPages - 2) pages.push("gap");
    pages.push(totalPages);
  }

  const base = "flex h-11 min-w-11 items-center justify-center rounded-full px-3 text-sm font-semibold transition-colors";
  const idle = "bg-white text-ink ring-1 ring-line/70 hover:bg-sand";
  const off = "bg-white/60 text-ink-muted/60 ring-1 ring-line/40 pointer-events-none";

  const arrow = (target: number, label: string, icon: React.ReactNode, disabled: boolean) =>
    disabled ? (
      <span className={cn(base, off)} aria-hidden>
        {icon}
      </span>
    ) : (
      <Link href={href(target)} className={cn(base, idle)} aria-label={label} rel={label.startsWith("Next") ? "next" : "prev"}>
        {icon}
      </Link>
    );

  return (
    <nav aria-label="Pagination" className="mt-12 flex flex-col items-center gap-3">
      <div className="flex flex-wrap items-center justify-center gap-2">
        {arrow(page - 1, "Previous page", <ChevronLeft className="h-4 w-4" />, page <= 1)}
        {pages.map((p, i) =>
          p === "gap" ? (
            <span key={`gap-${i}`} className="flex h-11 w-8 items-center justify-center text-ink-muted" aria-hidden>
              …
            </span>
          ) : (
            <Link
              key={p}
              href={href(p)}
              aria-label={`Page ${p}`}
              aria-current={p === page ? "page" : undefined}
              className={cn(base, p === page ? "bg-teal text-white" : idle)}
            >
              {p}
            </Link>
          ),
        )}
        {arrow(page + 1, "Next page", <ChevronRight className="h-4 w-4" />, page >= totalPages)}
      </div>
      <p className="text-xs text-ink-muted">
        Page {page.toLocaleString()} of {totalPages.toLocaleString()}
      </p>
    </nav>
  );
}
