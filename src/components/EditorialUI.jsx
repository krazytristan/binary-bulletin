import { motion } from "framer-motion";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";

/**
 * Shared Modern Editorial Magazine UI primitives for public pages.
 * Palette: Warm Paper (#FAF9F6) / Obsidian (#121212), Deep Maroon (#7A1324),
 * Crisp 1px hairlines (#E5E2DC / #2A2A2A), and glassmorphic surfaces.
 */

export function EditorialReveal({
  children,
  delay = 0,
  className = "",
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.08 }}
      transition={{ duration: 0.4, delay, ease: [0.22, 1, 0.36, 1] }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function EditorialPageHeader({
  eyebrow,
  title,
  subtitle,
  rightSlot = null,
  className = "",
}) {
  return (
    <header
      className={`relative overflow-hidden rounded-2xl border border-[#E5E2DC] dark:border-[#2A2A2A] bg-white/85 dark:bg-[#18181B]/85 backdrop-blur-md px-6 py-7 sm:px-8 sm:py-9 mb-8 sm:mb-10 ${className}`}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-14 -top-14 h-48 w-48 rounded-full bg-[#7A1324]/[0.07] dark:bg-[#7A1324]/20 blur-3xl"
      />
      <div className="relative z-10 flex flex-col lg:flex-row lg:items-end lg:justify-between gap-6">
        <div className="max-w-3xl">
          {eyebrow && (
            <p className="font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-[#7A1324] dark:text-[#E06C75] mb-2.5">
              {eyebrow}
            </p>
          )}
          <h1 className="font-serif text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight leading-[1.12] text-[#1A1A1A] dark:text-[#EAEAEA]">
            {title}
          </h1>
          {subtitle && (
            <p className="font-sans text-sm sm:text-base text-[#55524C] dark:text-[#A3A3A3] leading-[1.7] mt-3 max-w-2xl">
              {subtitle}
            </p>
          )}
        </div>
        {rightSlot && <div className="shrink-0">{rightSlot}</div>}
      </div>
    </header>
  );
}

export function EditorialSectionHeader({
  eyebrow,
  title,
  actionLabel,
  actionTo,
  rightSlot = null,
  className = "",
}) {
  return (
    <div
      className={`flex flex-wrap items-end justify-between gap-4 pb-3.5 border-b border-[#E5E2DC] dark:border-[#2A2A2A] ${className}`}
    >
      <div>
        {eyebrow && (
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[#7A1324] dark:text-[#E06C75] mb-1">
            {eyebrow}
          </p>
        )}
        <h2 className="font-serif text-2xl sm:text-3xl font-bold tracking-tight text-[#1A1A1A] dark:text-[#EAEAEA]">
          {title}
        </h2>
      </div>
      {rightSlot ||
        (actionLabel && actionTo && (
          <Link
            to={actionTo}
            className="inline-flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase tracking-wider text-[#7A1324] dark:text-[#E06C75] hover:underline underline-offset-4"
          >
            {actionLabel} <ArrowRight size={13} />
          </Link>
        ))}
    </div>
  );
}

export function EditorialEmptyState({
  icon: Icon,
  title,
  description,
  actionLabel,
  onAction,
}) {
  return (
    <div className="rounded-2xl border border-[#E5E2DC] dark:border-[#2A2A2A] bg-white/80 dark:bg-[#18181B]/80 backdrop-blur-md p-12 text-center">
      {Icon && (
        <div className="mx-auto mb-3 w-11 h-11 rounded-full bg-[#FAF9F6] dark:bg-[#121212] border border-[#E5E2DC] dark:border-[#2A2A2A] flex items-center justify-center text-[#7A1324] dark:text-[#E06C75]">
          <Icon size={20} />
        </div>
      )}
      <h3 className="font-serif text-xl font-bold text-[#1A1A1A] dark:text-[#EAEAEA]">
        {title}
      </h3>
      {description && (
        <p className="font-sans text-sm text-[#76726B] dark:text-[#A3A3A3] mt-1.5 max-w-md mx-auto">
          {description}
        </p>
      )}
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-5 px-5 py-2.5 rounded-lg bg-[#7A1324] hover:bg-[#5E0E1B] text-white font-mono text-xs font-bold uppercase tracking-wider transition-colors"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}
