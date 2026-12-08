import React, { useEffect } from "react";
import { Edit3, ExternalLink, X } from "lucide-react";

/**
 * Resolves any common image field name across admin records & unsaved form state.
 */
export function resolvePreviewImage(item, explicitUrl) {
  if (explicitUrl) return explicitUrl;
  if (!item) return "";
  return (
    item.cover_image ||
    item.image_url ||
    item.poster_url ||
    item.thumbnail_url ||
    item.avatar_url ||
    item.photo_url ||
    item.file_url ||
    item.url ||
    (Array.isArray(item.images) && item.images.length > 0 ? item.images[0] : "") ||
    ""
  );
}

/**
 * Shared centered glassmorphic Broadsheet Newspaper & Editorial Magazine Preview modal.
 * Adapts automatically across 1-col, 2-col, and 3-col CSS multi-column broadsheet spreads.
 */
export default function AdminPreviewModal({
  isOpen,
  onClose,
  item = null,
  previewLabel,
  title,
  subtitle,
  category,
  author,
  dateLabel,
  body,
  imageUrl,
  imageAlt,
  imageCaption,
  imageCredit,
  videoEmbed,
  metadata = [],
  actionFooter = null,
  isUnsaved = false,
  publicUrl,
  onEdit,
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

  const resolvedTitle =
    title || item?.title || item?.name || item?.full_name || "Untitled Preview";
  const resolvedSubtitle =
    subtitle ??
    item?.subheadline ??
    item?.subtitle ??
    item?.summary ??
    item?.excerpt ??
    "";
  const resolvedCategory =
    category || item?.category || item?.section || item?.priority || "EDITORIAL";
  const resolvedAuthor =
    author ||
    item?.author_name ||
    item?.organizer ||
    item?.issuing_office ||
    "Editorial Staff";
  const resolvedDate =
    dateLabel ||
    item?.event_date ||
    item?.effective_date ||
    (item?.published_at || item?.created_at
      ? new Date(item.published_at || item.created_at).toLocaleDateString(
          "en-US",
          { month: "short", day: "numeric", year: "numeric" }
        )
      : new Date().toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
          year: "numeric",
        }));
  const resolvedBody =
    body ??
    item?.content ??
    item?.description ??
    item?.message ??
    item?.bio ??
    "";
  const resolvedImg = resolvePreviewImage(item, imageUrl);
  const hasVisual = Boolean(videoEmbed || resolvedImg);
  const hasHtml = /<[a-z][\s\S]*>/i.test(resolvedBody || "");

  const plainTextForCount = (resolvedBody || "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const wordCount = plainTextForCount
    ? plainTextForCount.split(" ").filter(Boolean).length
    : 0;

  const plainParagraphs = !hasHtml
    ? (resolvedBody || "")
        .split(/\n\s*\n/)
        .map((p) => p.trim())
        .filter(Boolean)
    : [];

  const headerContextLabel =
    previewLabel ||
    `${String(resolvedCategory).split("•")[0].trim().toUpperCase()} PREVIEW`;

  const isEventPreview = headerContextLabel.includes("EVENT");

  // Adaptive broadsheet column classes based on word count
  const isShortCopy = wordCount < 120;
  const isLongCopy = wordCount > 300;
  const multiColumnClass = isLongCopy
    ? "columns-1 md:columns-2 lg:columns-3 gap-8 [column-rule:1px_solid_rgba(26,26,26,0.12)] dark:[column-rule:1px_solid_rgba(255,255,255,0.1)]"
    : "columns-1 md:columns-2 gap-8 [column-rule:1px_solid_rgba(26,26,26,0.12)] dark:[column-rule:1px_solid_rgba(255,255,255,0.1)]";

  const statusMeta = metadata.find(
    (m) => String(m.label || "").toUpperCase() === "STATUS"
  );
  const logisticsItems = metadata.filter(
    (m) => String(m.label || "").toUpperCase() !== "STATUS"
  );

  const renderFigureCard = () =>
    hasVisual ? (
      <figure className="break-inside-avoid bg-[#F3F1EC] dark:bg-[#18181B] border border-[#E5E2DC] dark:border-white/10 rounded-lg p-2.5 mb-5">
        <div className="aspect-[4/3] w-full overflow-hidden rounded flex items-center justify-center">
          {videoEmbed ? (
            videoEmbed
          ) : (
            <img
              src={resolvedImg}
              alt={imageAlt || resolvedTitle}
              className="w-full h-full object-contain"
            />
          )}
        </div>
        <figcaption className="font-mono text-[10px] uppercase tracking-wider text-[#76726B] dark:text-neutral-400 mt-2 px-1 break-words">
          FIG. 01 &bull;{" "}
          {imageCaption ||
            (isEventPreview ? "OFFICIAL POSTER" : "FEATURED MEDIA")}
          {imageCredit ? ` • ${imageCredit}` : ""}
        </figcaption>
      </figure>
    ) : null;

  const renderBodyCopy = () => {
    const proseBase =
      "font-sans text-[15.5px] leading-[1.78] text-justify hyphens-auto text-[#1A1A1A] dark:text-neutral-200 space-y-4 [&>p]:mb-4 [&>h1]:break-after-avoid [&>h2]:break-after-avoid [&>h3]:break-after-avoid [&>blockquote]:break-inside-avoid [&>blockquote]:border-l-4 [&>blockquote]:border-[#7A1324] [&>blockquote]:pl-4 [&>blockquote]:italic [&>blockquote]:font-serif [&>ul]:list-disc [&>ul]:pl-5 [&>ol]:list-decimal [&>ol]:pl-5";

    if (children) {
      return <div className={proseBase}>{children}</div>;
    }

    if (hasHtml) {
      return (
        <div
          className={`${proseBase} [&>p:first-of-type]:first-letter:float-left [&>p:first-of-type]:first-letter:font-serif [&>p:first-of-type]:first-letter:text-5xl [&>p:first-of-type]:first-letter:font-bold [&>p:first-of-type]:first-letter:text-[#7A1324] [&>p:first-of-type]:first-letter:mr-3 [&>p:first-of-type]:first-letter:leading-[0.85]`}
          dangerouslySetInnerHTML={{ __html: resolvedBody }}
        />
      );
    }

    if (plainParagraphs.length > 0) {
      return (
        <div className={proseBase}>
          {plainParagraphs.map((para, idx) => (
            <p
              key={idx}
              className={
                idx === 0
                  ? "first-letter:float-left first-letter:font-serif first-letter:text-5xl first-letter:font-bold first-letter:text-[#7A1324] first-letter:mr-3 first-letter:leading-[0.85]"
                  : ""
              }
            >
              {para}
            </p>
          ))}
        </div>
      );
    }

    return (
      <p className="font-sans text-[15.5px] italic text-neutral-400">
        No body content provided yet.
      </p>
    );
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-4 sm:p-6 bg-slate-950/55 backdrop-blur-md overflow-y-auto animate-in fade-in duration-200"
      onClick={() => onClose?.()}
      role="dialog"
      aria-modal="true"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-6xl max-h-[90vh] flex flex-col rounded-2xl backdrop-blur-xl bg-white/85 dark:bg-[#18181B]/85 border border-white/80 dark:border-white/10 shadow-[0_24px_60px_-15px_rgba(15,23,42,0.3)] overflow-hidden my-auto animate-in zoom-in-95 fade-in duration-200"
      >
        {/* Subtle top maroon ambient glow */}
        <div className="pointer-events-none absolute -top-12 left-1/2 -translate-x-1/2 h-24 w-72 rounded-full bg-[#7A1324]/15 blur-2xl" />

        {/* Sticky Space Mono Top Bar (No Truncated Headlines) */}
        <div className="relative shrink-0 px-6 py-3.5 border-b border-[#E2E8F0]/70 dark:border-white/10 bg-white/60 dark:bg-[#18181B]/60 backdrop-blur-md flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 min-w-0">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#7A1324] text-white font-mono text-[10px] font-bold uppercase tracking-wider shrink-0">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-300 animate-pulse" />
              {isUnsaved
                ? "LIVE EDITORIAL PREVIEW • UNSAVED DRAFT"
                : "LIVE EDITORIAL PREVIEW • PUBLIC BROADSHEET VIEW"}
            </span>
            <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-neutral-700 dark:text-neutral-200">
              {headerContextLabel}
            </span>
            {wordCount > 0 && (
              <span className="font-mono text-[10px] uppercase tracking-wider text-neutral-400">
                • {wordCount} WORDS
              </span>
            )}
            {publicUrl && (
              <a
                href={publicUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-mono text-[10px] font-bold uppercase tracking-wider text-[#7A1324] dark:text-rose-400 hover:underline shrink-0"
              >
                PUBLIC LINK <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onEdit && (
              <button
                type="button"
                onClick={onEdit}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg font-mono text-[10px] font-bold uppercase tracking-wider bg-[#7A1324] hover:bg-[#5E0E1B] text-white transition-colors"
              >
                <Edit3 className="w-3.5 h-3.5" />
                EDIT ITEM
              </button>
            )}
            <button
              type="button"
              onClick={() => onClose?.()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg font-mono text-[10px] font-bold uppercase tracking-wider border border-[#E2E8F0] dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-700 dark:text-neutral-200 hover:border-[#7A1324]/50 hover:text-[#7A1324] transition-colors"
            >
              <X className="w-3.5 h-3.5" />
              CLOSE PREVIEW (ESC)
            </button>
          </div>
        </div>

        {/* Broadsheet Newspaper & Editorial Magazine Canvas */}
        <div className="relative flex-1 overflow-y-auto bg-[#FAF9F6] dark:bg-[#141416] text-[#1A1A1A] dark:text-neutral-100 p-6 sm:p-10">
          {/* 1. Broadsheet Masthead & Headline Header (Full-Width Top Spread) */}
          <header className="space-y-3">
            <span className="block font-mono text-[11px] font-bold uppercase tracking-widest text-[#7A1324] dark:text-rose-400">
              {resolvedCategory}
            </span>

            <h1 className="font-serif text-3xl sm:text-4xl lg:text-[42px] font-bold leading-[1.12] tracking-tight text-[#1A1A1A] dark:text-white break-words">
              {resolvedTitle}
            </h1>

            {resolvedSubtitle && (
              <p className="font-serif italic text-lg text-neutral-600 dark:text-neutral-400 leading-relaxed">
                {resolvedSubtitle}
              </p>
            )}

            {/* Newspaper Dateline & Logistics Rule */}
            <div className="border-y border-[#1A1A1A]/15 dark:border-white/15 py-3 my-5 flex flex-wrap items-center justify-between gap-4 font-mono text-[11px] uppercase tracking-wider text-[#524E48] dark:text-neutral-300">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                <span>
                  BY{" "}
                  <strong className="text-[#1A1A1A] dark:text-white">
                    {resolvedAuthor}
                  </strong>
                </span>
                <span>&bull;</span>
                <span>{resolvedDate}</span>
                {logisticsItems.map((m, idx) => (
                  <React.Fragment key={idx}>
                    <span>&bull;</span>
                    <span>
                      <span className="text-neutral-400">{m.label}:</span>{" "}
                      <strong className="text-[#1A1A1A] dark:text-white">
                        {m.value}
                      </strong>
                    </span>
                  </React.Fragment>
                ))}
              </div>

              {statusMeta && (
                <span className="px-2.5 py-0.5 rounded bg-[#7A1324] text-white font-mono text-[10px] font-bold uppercase tracking-wider shrink-0">
                  {statusMeta.value}
                </span>
              )}
            </div>
          </header>

          {/* 2. Adaptive Broadsheet Spread */}
          {isShortCopy ? (
            hasVisual ? (
              <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
                <div className="md:col-span-5">{renderFigureCard()}</div>
                <div className="md:col-span-7">{renderBodyCopy()}</div>
              </div>
            ) : (
              <div className="max-w-3xl">{renderBodyCopy()}</div>
            )
          ) : (
            <div className={multiColumnClass}>
              {renderFigureCard()}
              {renderBodyCopy()}
            </div>
          )}

          {actionFooter && (
            <div className="mt-8 pt-5 border-t border-[#1A1A1A]/15 dark:border-white/15 flex items-center justify-between gap-4">
              {actionFooter}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
