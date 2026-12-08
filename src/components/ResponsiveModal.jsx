import { useEffect } from "react";
import { X } from "lucide-react";

/**
 * Shared centered glassmorphic modal shell used across Admin Panel views.
 */
export default function ResponsiveModal({
  open,
  isOpen,
  onClose,
  title,
  subtitle,
  headerBadge,
  headerActions,
  footer,
  maxWidthClass = "max-w-2xl",
  zIndexClass = "z-50",
  bodyClassName = "p-6 space-y-5",
  children,
}) {
  const modalOpen = isOpen !== undefined ? Boolean(isOpen) : Boolean(open);

  useEffect(() => {
    if (!modalOpen) return undefined;
    const handleKey = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [modalOpen, onClose]);

  if (!modalOpen) return null;

  return (
    <div
      className={`fixed inset-0 ${zIndexClass} flex items-center justify-center p-4 sm:p-6 bg-slate-950/55 backdrop-blur-md overflow-y-auto animate-in fade-in duration-200`}
      onClick={() => onClose?.()}
      role="dialog"
      aria-modal="true"
    >
      <div
        className={`relative w-full ${maxWidthClass} max-h-[90vh] flex flex-col rounded-2xl backdrop-blur-xl bg-white/85 dark:bg-[#18181B]/85 border border-white/80 dark:border-white/10 shadow-[0_24px_60px_-15px_rgba(15,23,42,0.3)] overflow-hidden my-auto animate-in zoom-in-95 fade-in duration-200`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Subtle top maroon ambient glow */}
        <div className="pointer-events-none absolute -top-12 left-1/2 -translate-x-1/2 h-24 w-72 rounded-full bg-[#7A1324]/15 blur-2xl" />

        {(title || subtitle || headerBadge || headerActions || onClose) && (
          <div className="relative shrink-0 px-6 py-4 border-b border-[#E2E8F0]/70 dark:border-white/10 bg-white/60 dark:bg-[#18181B]/60 backdrop-blur-md flex items-center justify-between gap-4">
            <div className="min-w-0 flex-1">
              {(subtitle || headerBadge) && (
                <div className="flex flex-wrap items-center gap-2 mb-0.5">
                  {subtitle && (
                    <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#7A1324] dark:text-rose-400">
                      {subtitle}
                    </span>
                  )}
                  {headerBadge}
                </div>
              )}
              {title && (
                <h2 className="font-serif text-xl font-bold uppercase tracking-tight text-[#1A1A1A] dark:text-white truncate">
                  {title}
                </h2>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {headerActions}
              {onClose && (
                <button
                  type="button"
                  aria-label="Close dialog"
                  onClick={onClose}
                  className="p-2 rounded-lg text-neutral-400 hover:text-neutral-800 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-neutral-800 transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        )}

        <div className={`relative flex-1 overflow-y-auto custom-scrollbar ${bodyClassName}`}>
          {children}
        </div>

        {footer && (
          <div className="relative shrink-0 px-6 py-4 border-t border-[#E2E8F0]/70 dark:border-white/10 bg-[#F8FAFC]/80 dark:bg-[#141416]/80 backdrop-blur-md flex items-center justify-end gap-3">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
