import React from "react";
import { Search, Check } from "lucide-react";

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
 * Standardized KPI Stat Card matching Assignments.jsx.
 */
export function AdminStatCard({ label, value, icon, hint, highlight = false }) {
  return (
    <div
      className={`rounded-lg border p-4 transition-colors ${
        highlight
          ? "border-[#7A1324] bg-red-50/50 dark:bg-red-950/20"
          : "bg-white dark:bg-[#18181B] border-[#E2E8F0] dark:border-neutral-800"
      }`}
    >
      <div className="flex items-center justify-between text-neutral-500 dark:text-neutral-400">
        <span className="text-[10px] font-mono uppercase tracking-wider text-neutral-500 dark:text-neutral-400 truncate">
          {label}
        </span>
        {icon && (
          <span className={highlight ? "text-[#7A1324]" : "text-neutral-400 shrink-0"}>
            {icon}
          </span>
        )}
      </div>
      <p className="font-mono text-2xl font-bold tabular-nums text-[#1A1A1A] dark:text-white mt-2">
        {value}
      </p>
      {hint && (
        <p className="mt-1 font-mono text-[10px] uppercase tracking-wider text-neutral-400 truncate">
          {hint}
        </p>
      )}
    </div>
  );
}

/**
 * Standardized 4-column KPI / summary card strip.
 */
export function AdminKpiGrid({ items = [] }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {items.map((item) => (
        <AdminStatCard key={item.label} {...item} />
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
