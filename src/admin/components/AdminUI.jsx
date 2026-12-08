import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Search, Check, X } from "lucide-react";

export const ADMIN_CARD_CLASS =
  "bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 rounded-lg";

export const ADMIN_PRIMARY_BTN_CLASS =
  "bg-[#7A1324] hover:bg-[#5E0E1B] text-white font-mono text-xs font-bold uppercase tracking-wider px-5 py-2.5 rounded inline-flex items-center justify-center gap-2 shrink-0 transition-colors disabled:opacity-50";

export const ADMIN_SECONDARY_BTN_CLASS =
  "bg-white dark:bg-[#18181B] hover:bg-neutral-50 dark:hover:bg-neutral-800 border border-[#E2E8F0] dark:border-neutral-800 text-[#1A1A1A] dark:text-neutral-200 font-mono text-xs font-bold uppercase tracking-wider px-4 py-2.5 rounded inline-flex items-center justify-center gap-2 shrink-0 transition-colors disabled:opacity-50";

export const ADMIN_TABLE_WRAPPER_CLASS =
  "bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 rounded-lg overflow-hidden";

export const ADMIN_TABLE_THEAD_CLASS =
  "bg-[#F1F5F9] dark:bg-[#141416] border-b border-[#E2E8F0] dark:border-neutral-800";

export const ADMIN_TABLE_TH_CLASS =
  "px-4 py-3 text-left font-mono text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-neutral-400";

export const ADMIN_TABLE_TD_CLASS =
  "px-4 py-3.5 text-sm text-slate-700 dark:text-neutral-200";

/**
 * Standardized top page header shared by all Admin Panel views.
 */
export function AdminPageHeader({
  section = "EDITORIAL",
  title,
  subtitle,
  actions,
  badge,
}) {
  return (
    <header className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 rounded-lg px-6 py-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#7A1324]">
            {section}
          </span>
          {badge && (
            <span className="font-mono text-[10px] font-bold uppercase tracking-wider tabular-nums px-2 py-0.5 rounded bg-[#F8FAFC] dark:bg-[#141416] border border-[#E2E8F0] dark:border-neutral-800 text-neutral-600 dark:text-neutral-300">
              {badge}
            </span>
          )}
        </div>
        <h1 className="font-serif text-2xl sm:text-3xl font-bold uppercase tracking-tight text-[#1A1A1A] dark:text-white mt-1 truncate">
          {title}
        </h1>
        {subtitle && (
          <p className="font-sans text-xs sm:text-sm text-neutral-500 dark:text-neutral-400 mt-1">
            {subtitle}
          </p>
        )}
      </div>

      {actions && (
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {actions}
        </div>
      )}
    </header>
  );
}

/**
 * Glassmorphic KPI card with count-up animation, staggered entrance, and click/filter support.
 */
export function AdminKpiCard({
  label,
  value,
  sub,
  hint,
  icon,
  to,
  onClick,
  active = false,
  highlight = false,
  loading = false,
  index = 0,
  actionLabel = "VIEW →",
}) {
  const numericTarget =
    typeof value === "number" && Number.isFinite(value)
      ? value
      : typeof value === "string" && /^\d+$/.test(value.replace(/,/g, ""))
        ? Number(value.replace(/,/g, ""))
        : null;

  const [displayCount, setDisplayCount] = useState(
    numericTarget !== null ? 0 : value
  );

  useEffect(() => {
    if (loading) return;
    if (numericTarget === null) {
      setDisplayCount(value);
      return;
    }
    if (numericTarget === 0) {
      setDisplayCount(0);
      return;
    }
    let frameId;
    const duration = 420;
    const start = performance.now();
    const tick = (now) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplayCount(Math.round(numericTarget * eased));
      if (progress < 1) {
        frameId = requestAnimationFrame(tick);
      }
    };
    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, [numericTarget, value, loading]);

  const isInteractive = Boolean(to || onClick);
  const subText = sub || hint;

  const cardClasses = `group relative overflow-hidden rounded-xl backdrop-blur-md bg-white/75 dark:bg-[#18181B]/70 border border-white/80 dark:border-white/10 shadow-[0_4px_20px_-4px_rgba(15,23,42,0.05)] dark:shadow-[0_4px_24px_-4px_rgba(0,0,0,0.4)] p-4 flex flex-col justify-between text-left w-full animate-fade-in-up ${
    isInteractive
      ? "cursor-pointer transition-all duration-300 ease-out hover:-translate-y-1 hover:border-[#7A1324]/40 hover:shadow-[0_12px_28px_-8px_rgba(122,19,36,0.16)] active:translate-y-0 active:scale-[0.98]"
      : "transition-all duration-300 ease-out"
  } ${
    active
      ? "ring-2 ring-[#7A1324] bg-[#7A1324]/[0.04] dark:bg-[#7A1324]/15"
      : highlight
        ? "border-[#7A1324]/50"
        : ""
  }`;

  const content = (
    <>
      {/* Ambient Maroon Flare */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -right-6 -top-6 h-24 w-24 rounded-full bg-[#7A1324]/[0.06] dark:bg-[#7A1324]/20 blur-2xl transition-all duration-500 group-hover:scale-150 group-hover:bg-[#7A1324]/[0.14]"
      />
      {/* Top 2px Hairline Shimmer */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-[#7A1324]/0 to-transparent group-hover:via-[#7A1324] transition-all duration-500"
      />

      <div className="relative z-10 flex items-start justify-between gap-2">
        <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 leading-tight">
          {label}
        </span>
        {icon && (
          <span
            className={`p-2 rounded-lg bg-[#F8FAFC]/90 dark:bg-white/5 border border-[#E2E8F0]/80 dark:border-white/10 transition-all duration-300 shrink-0 ${
              active
                ? "bg-[#7A1324] text-white border-[#7A1324]"
                : "text-neutral-500 dark:text-neutral-400 group-hover:bg-[#7A1324] group-hover:text-white group-hover:border-[#7A1324] group-hover:rotate-3"
            }`}
          >
            {icon}
          </span>
        )}
      </div>

      <div className="relative z-10 mt-3">
        {loading ? (
          <div className="space-y-2 animate-pulse">
            <div className="h-7 w-16 rounded bg-slate-200/80 dark:bg-neutral-700/70" />
            <div className="h-3 w-24 rounded bg-slate-200/60 dark:bg-neutral-800/70" />
          </div>
        ) : (
          <>
            <p className="font-mono text-2xl sm:text-3xl font-bold tabular-nums tracking-tight text-[#1A1A1A] dark:text-white group-hover:translate-x-0.5 transition-transform duration-300">
              {numericTarget !== null ? displayCount.toLocaleString() : displayCount}
            </p>
            <div className="mt-1.5 flex items-center justify-between gap-2">
              <span className="font-mono text-[10px] uppercase tracking-wider text-neutral-400 dark:text-neutral-500 truncate">
                {subText || "Live metric"}
              </span>
              {isInteractive && (
                <span className="opacity-0 -translate-x-2 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-300 text-[10px] font-mono font-bold uppercase tracking-wider text-[#7A1324] dark:text-[#E06C75] shrink-0">
                  {actionLabel}
                </span>
              )}
            </div>
          </>
        )}
      </div>
    </>
  );

  if (to) {
    return (
      <Link
        to={to}
        title={`${label} — ${actionLabel}`}
        style={{ animationDelay: `${index * 45}ms` }}
        className={cardClasses}
      >
        {content}
      </Link>
    );
  }

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        style={{ animationDelay: `${index * 45}ms` }}
        className={cardClasses}
      >
        {content}
      </button>
    );
  }

  return (
    <div style={{ animationDelay: `${index * 45}ms` }} className={cardClasses}>
      {content}
    </div>
  );
}

/**
 * Standardized KPI Stat Card alias.
 */
export function AdminStatCard(props) {
  return <AdminKpiCard {...props} />;
}

/**
 * Standardized KPI grid wrapper.
 */
export function AdminKpiGrid({
  items = [],
  columnsClass = "grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4",
  loading = false,
}) {
  return (
    <div className={`grid ${columnsClass}`}>
      {items.map((item, idx) => (
        <AdminKpiCard key={item.label} {...item} loading={loading} index={idx} />
      ))}
    </div>
  );
}

/**
 * Unified Filter & Search Toolbar shared across admin list & grid views.
 */
export function AdminFilterBar({
  filters = [],
  activeFilter,
  onFilterChange,
  searchValue = "",
  onSearchChange,
  searchPlaceholder = "Search...",
  selectAll,
  rightSlot,
}) {
  return (
    <div className="bg-white dark:bg-[#18181B] border border-[#E2E8F0] dark:border-neutral-800 rounded-lg p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
      {filters.length > 0 && (
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 lg:pb-0">
          {filters.map((f) => {
            const id = typeof f === "string" ? f : f.id;
            const label = typeof f === "string" ? f : f.label;
            const active = activeFilter === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onFilterChange?.(id)}
                className={`px-3 py-1.5 rounded-lg font-mono text-xs uppercase tracking-wider whitespace-nowrap border transition-colors ${
                  active
                    ? "bg-[#7A1324] text-white border-[#7A1324] font-bold"
                    : "bg-[#F8FAFC] dark:bg-[#141416] border-[#E2E8F0] dark:border-neutral-800 text-slate-600 dark:text-neutral-300 hover:border-[#7A1324]"
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2 ml-auto w-full lg:w-auto justify-end">
        {selectAll && (
          <button
            type="button"
            onClick={selectAll.onToggle}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border font-mono text-xs uppercase tracking-wider whitespace-nowrap transition-colors ${
              selectAll.checked
                ? "bg-[#7A1324] text-white border-[#7A1324] font-bold"
                : "bg-[#F8FAFC] dark:bg-[#141416] border-[#E2E8F0] dark:border-neutral-800 text-slate-700 dark:text-neutral-200 hover:border-[#7A1324]"
            }`}
          >
            <span
              className={`w-4 h-4 rounded flex items-center justify-center border ${
                selectAll.checked
                  ? "bg-white text-[#7A1324] border-white"
                  : "border-slate-400"
              }`}
            >
              {selectAll.checked && <Check className="w-3 h-3 stroke-[3]" />}
            </span>
            {selectAll.label || "Select All"}
          </button>
        )}

        {typeof onSearchChange === "function" && (
          <div className="relative flex-1 sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchValue}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={searchPlaceholder}
              className="w-full pl-9 pr-4 py-2 text-sm bg-[#F8FAFC] dark:bg-[#141416] border border-[#E2E8F0] dark:border-neutral-800 rounded-lg text-slate-900 dark:text-white placeholder:text-slate-400 outline-none focus:border-[#7A1324]"
            />
          </div>
        )}

        {rightSlot}
      </div>
    </div>
  );
}

/**
 * Uniform Space Mono status pill across all admin tables & cards.
 */
export function AdminStatusBadge({ status = "" }) {
  const normalized = String(status).toLowerCase();
  let tone =
    "bg-slate-100 text-slate-700 border-slate-200 dark:bg-neutral-800 dark:text-neutral-300 dark:border-neutral-700";

  if (
    /publish|approv|active|resolv|public|completed|verified/.test(normalized)
  ) {
    tone =
      "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800";
  } else if (/review|pending|upcoming|ongoing|schedul/.test(normalized)) {
    tone =
      "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800";
  } else if (/revision|urgent|reject|hold|flag|error|featured/.test(normalized)) {
    tone =
      "bg-[#7A1324]/10 text-[#7A1324] border-[#7A1324]/30 dark:bg-[#7A1324]/25 dark:text-[#E06C75] dark:border-[#7A1324]/50";
  }

  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded border font-mono text-[11px] font-bold uppercase tracking-wider tabular-nums whitespace-nowrap ${tone}`}
    >
      {status}
    </span>
  );
}

/**
 * Standardized aspect-[4/3] + object-contain media card.
 */
export function AdminMediaCard({
  imageUrl,
  alt = "",
  selected = false,
  anySelected = false,
  onToggleSelect,
  onClick,
  topRightBadge,
  bottomRightBadge,
  children,
}) {
  return (
    <div
      onClick={onClick}
      className={`bg-white dark:bg-[#18181B] border rounded-lg overflow-hidden group flex flex-col transition relative ${
        onClick ? "cursor-pointer" : ""
      } ${
        selected
          ? "ring-2 ring-[#7A1324] border-[#7A1324]"
          : "border-[#E2E8F0] dark:border-neutral-800 hover:border-[#7A1324]/70"
      }`}
    >
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#F3F1EC] dark:bg-[#141416] border-b border-[#E2E8F0] dark:border-neutral-800">
        {imageUrl ? (
          <img
            src={imageUrl}
            alt={alt}
            loading="lazy"
            className="w-full h-full object-contain p-2 transition-transform duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center font-mono text-xs uppercase tracking-wider text-slate-400">
            No Visual
          </div>
        )}

        {selected && (
          <div className="absolute inset-0 bg-[#7A1324]/15 pointer-events-none" />
        )}

        {onToggleSelect && (
          <button
            type="button"
            aria-label={selected ? "Deselect item" : "Select item"}
            onClick={(e) => {
              e.stopPropagation();
              onToggleSelect(e.shiftKey);
            }}
            className={`absolute top-2.5 left-2.5 z-10 w-5 h-5 rounded flex items-center justify-center border transition-opacity shadow-sm ${
              selected
                ? "opacity-100 bg-[#7A1324] border-[#7A1324] text-white"
                : anySelected
                  ? "opacity-100 bg-white/95 border-slate-400 text-transparent hover:border-[#7A1324]"
                  : "opacity-0 group-hover:opacity-100 bg-white/95 border-slate-400 text-transparent hover:border-[#7A1324]"
            }`}
          >
            <Check className="w-3.5 h-3.5 stroke-[3]" />
          </button>
        )}

        {topRightBadge && (
          <div className="absolute top-2.5 right-2.5 z-10">{topRightBadge}</div>
        )}
        {bottomRightBadge && (
          <div className="absolute bottom-2 right-2 z-10">
            {bottomRightBadge}
          </div>
        )}
      </div>

      {children}
    </div>
  );
}

/**
 * Reusable Space Mono pagination footer bar for Admin tables and grids.
 * Supports numeric pageSize or "ALL", ellipsis truncation, and range display.
 */
export function AdminPagination({
  currentPage = 1,
  totalItems = 0,
  pageSize = 15,
  pageSizeOptions = [10, 15, 25, 50],
  onPageChange,
  onPageSizeChange,
  itemLabel = "RECORDS",
  className = "",
}) {
  const isAll = pageSize === "ALL" || pageSize >= 999999;
  const effectiveSize = isAll ? Math.max(1, totalItems) : Math.max(1, Number(pageSize) || 15);
  const totalPages = totalItems === 0 ? 1 : isAll ? 1 : Math.ceil(totalItems / effectiveSize);
  const safePage = Math.min(Math.max(1, currentPage), totalPages);

  const startIdx = totalItems === 0 ? 0 : (safePage - 1) * effectiveSize + 1;
  const endIdx =
    totalItems === 0 ? 0 : isAll ? totalItems : Math.min(totalItems, safePage * effectiveSize);

  const buildPageNumbers = () => {
    if (totalPages <= 7) {
      return Array.from({ length: totalPages }, (_, i) => i + 1);
    }
    const pages = [1];
    if (safePage > 3) pages.push("ellipsis-left");
    const start = Math.max(2, safePage - 1);
    const end = Math.min(totalPages - 1, safePage + 1);
    for (let p = start; p <= end; p += 1) {
      pages.push(p);
    }
    if (safePage < totalPages - 2) pages.push("ellipsis-right");
    pages.push(totalPages);
    return pages;
  };

  const pageNumbers = buildPageNumbers();

  return (
    <div
      className={`px-4 py-3 border-t border-[#E2E8F0] dark:border-neutral-800 bg-slate-50/70 dark:bg-[#141416] flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${className}`}
    >
      {/* Left: Range Indicator + Page Size Selector */}
      <div className="flex flex-wrap items-center gap-3">
        <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 tabular-nums">
          SHOWING {startIdx}–{endIdx} OF {totalItems} {itemLabel}
        </span>

        {onPageSizeChange && pageSizeOptions?.length > 0 && (
          <div className="inline-flex items-center gap-1.5">
            <span className="font-mono text-[10px] uppercase tracking-wider text-neutral-400">
              PER PAGE:
            </span>
            <select
              value={isAll ? "ALL" : pageSize}
              onChange={(e) => {
                const val = e.target.value === "ALL" ? "ALL" : Number(e.target.value);
                onPageSizeChange(val);
              }}
              aria-label="Items per page"
              className="px-2 py-1 rounded border border-[#E2E8F0] dark:border-neutral-700 bg-white dark:bg-[#18181B] font-mono text-[10px] font-bold uppercase text-neutral-700 dark:text-neutral-200 focus:outline-none focus:border-[#7A1324]"
            >
              {pageSizeOptions.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Right: Page Controls */}
      <div className="flex flex-wrap items-center gap-1">
        <button
          type="button"
          disabled={safePage <= 1}
          onClick={() => onPageChange?.(safePage - 1)}
          className="px-2.5 py-1.5 rounded-lg font-mono text-[10px] font-bold uppercase tracking-wider border border-[#E2E8F0] dark:border-neutral-700 bg-white dark:bg-[#18181B] text-neutral-700 dark:text-neutral-200 hover:border-[#7A1324]/50 hover:text-[#7A1324] disabled:opacity-40 disabled:pointer-events-none transition-colors"
        >
          ← PREV
        </button>

        {pageNumbers.map((item) => {
          if (typeof item === "string") {
            return (
              <span
                key={item}
                className="px-1.5 font-mono text-[11px] text-neutral-400 select-none"
              >
                …
              </span>
            );
          }
          const active = item === safePage;
          return (
            <button
              key={item}
              type="button"
              onClick={() => onPageChange?.(item)}
              className={`min-w-[28px] h-7 px-2 rounded-lg font-mono text-[10px] font-bold tabular-nums transition-colors ${
                active
                  ? "bg-[#7A1324] text-white shadow-sm"
                  : "border border-[#E2E8F0] dark:border-neutral-700 bg-white dark:bg-[#18181B] text-neutral-600 dark:text-neutral-300 hover:border-[#7A1324]/50 hover:text-[#7A1324]"
              }`}
            >
              {item}
            </button>
          );
        })}

        <button
          type="button"
          disabled={safePage >= totalPages}
          onClick={() => onPageChange?.(safePage + 1)}
          className="px-2.5 py-1.5 rounded-lg font-mono text-[10px] font-bold uppercase tracking-wider border border-[#E2E8F0] dark:border-neutral-700 bg-white dark:bg-[#18181B] text-neutral-700 dark:text-neutral-200 hover:border-[#7A1324]/50 hover:text-[#7A1324] disabled:opacity-40 disabled:pointer-events-none transition-colors"
        >
          NEXT →
        </button>
      </div>
    </div>
  );
}

/**
 * Standardized centered Admin modal dialog with Escape-to-close, backdrop click,
 * sticky header, scrollable body, and optional sticky footer.
 */
export function AdminModal({
  isOpen,
  onClose,
  eyebrow,
  title,
  badge,
  maxWidth = "max-w-2xl",
  zIndex = "z-50",
  footer,
  children,
}) {
  useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className={`fixed inset-0 ${zIndex} flex items-center justify-center p-4 sm:p-6 bg-slate-950/55 backdrop-blur-md animate-in fade-in duration-200 overflow-y-auto`}
      onClick={() => onClose?.()}
    >
      <div
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
        className={`relative w-full ${maxWidth} max-h-[90vh] flex flex-col rounded-2xl backdrop-blur-xl bg-white/85 dark:bg-[#18181B]/85 border border-white/80 dark:border-white/10 shadow-[0_24px_60px_-15px_rgba(15,23,42,0.3)] overflow-hidden my-auto animate-in zoom-in-95 fade-in duration-200`}
      >
        <div className="pointer-events-none absolute -top-12 left-1/2 -translate-x-1/2 h-24 w-72 rounded-full bg-[#7A1324]/15 blur-2xl" />

        {/* Sticky Modal Header */}
        <div className="relative shrink-0 px-6 py-4 border-b border-[#E2E8F0]/70 dark:border-white/10 flex items-center justify-between gap-4 bg-white/60 dark:bg-[#18181B]/60 backdrop-blur-md">
          <div className="min-w-0">
            {(eyebrow || badge) && (
              <div className="flex flex-wrap items-center gap-2 mb-0.5">
                {eyebrow && (
                  <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#7A1324] dark:text-rose-400">
                    {eyebrow}
                  </p>
                )}
                {badge && (
                  <span className="px-2 py-0.5 rounded bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800/50 font-mono text-[9px] font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300">
                    {badge}
                  </span>
                )}
              </div>
            )}
            <h2 className="font-serif text-xl font-bold uppercase tracking-tight text-[#1A1A1A] dark:text-white truncate">
              {title}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onClose?.()}
            aria-label="Close modal"
            className="p-2 rounded-lg text-neutral-400 hover:text-neutral-700 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-neutral-800 transition-colors shrink-0"
          >
            <X size={18} />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="relative flex-1 overflow-y-auto p-6 space-y-5">{children}</div>

        {/* Sticky Footer */}
        {footer && (
          <div className="relative shrink-0 px-6 py-4 border-t border-[#E2E8F0]/70 dark:border-white/10 bg-[#F8FAFC]/80 dark:bg-[#141416]/80 backdrop-blur-md flex items-center justify-end gap-3">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
