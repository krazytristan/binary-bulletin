import React, { useEffect, useMemo } from "react";
import { Edit3, ExternalLink, Image as ImageIcon, X } from "lucide-react";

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
 * Splits HTML or plain-text body into clean paragraph/block units for 50/50 broadsheet flow.
 */
function splitBodyIntoBlocks(rawBody) {
  const text = (rawBody || "").trim();
  if (!text) return [];

  const isHtml = /<[a-z][\s\S]*>/i.test(text);
  if (isHtml && typeof DOMParser !== "undefined") {
    try {
      const doc = new DOMParser().parseFromString(text, "text/html");
      const nodes = Array.from(doc.body.children)
        .map((el) => ({
          isHtml: true,
          html: el.outerHTML,
          plain: (el.textContent || "").trim(),
        }))
        .filter((b) => b.plain.length > 0 || /<img|<iframe|<hr/i.test(b.html));
      if (nodes.length > 0) return nodes;
    } catch {
      // fall through to plain text split
    }
  }

  let parts = text
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length <= 1 && text.includes("\n")) {
    parts = text
      .split(/\n/)
      .map((p) => p.trim())
      .filter(Boolean);
  }
  return parts.map((p) => ({ isHtml: false, plain: p }));
}

function splitForSpread(items, hasVisual) {
  if (!items || items.length === 0) return { left: [], right: [] };
  if (hasVisual) {
    if (items.length >= 4) {
      return { left: items.slice(0, 2), right: items.slice(2) };
    }
    if (items.length >= 2) {
      return { left: items.slice(0, 1), right: items.slice(1) };
    }
    return { left: [], right: items };
  }
  const mid = Math.ceil(items.length / 2);
  return { left: items.slice(0, mid), right: items.slice(mid) };
}

/**
 * Shared centered glassmorphic 50/50 Broadsheet Spread Preview modal
 * used across all Admin Panel modules.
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
  leftBrief = null,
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

  const { leftNodes, rightNodes } = useMemo(() => {
    if (children) {
      const childArr = React.Children.toArray(children);
      const { left, right } = splitForSpread(childArr, hasVisual);
      return { leftNodes: left, rightNodes: right };
    }
    const blocks = splitBodyIntoBlocks(resolvedBody);
    const { left, right } = splitForSpread(blocks, hasVisual);
    return {
      leftNodes: left.map((b, idx) =>
        b.isHtml ? (
          <div
            key={`l-${idx}`}
            className="prose prose-sm max-w-none [&>p]:mb-0 [&>blockquote]:border-l-4 [&>blockquote]:border-[#7A1324] [&>blockquote]:pl-4 [&>blockquote]:italic"
            dangerouslySetInnerHTML={{ __html: b.html }}
          />
        ) : (
          <p key={`l-${idx}`}>{b.plain}</p>
        )
      ),
      rightNodes: right.map((b, idx) =>
        b.isHtml ? (
          <div
            key={`r-${idx}`}
            className="prose prose-sm max-w-none [&>p]:mb-0 [&>blockquote]:border-l-4 [&>blockquote]:border-[#7A1324] [&>blockquote]:pl-4 [&>blockquote]:italic"
            dangerouslySetInnerHTML={{ __html: b.html }}
          />
        ) : (
          <p key={`r-${idx}`}>{b.plain}</p>
        )
      ),
    };
  }, [children, resolvedBody, hasVisual]);

  if (!isOpen) return null;

  const headerContextLabel =
    previewLabel ||
    `${String(resolvedCategory).split("•")[0].trim().toUpperCase()} PREVIEW`;

  const fallbackLead =
    leftBrief?.paragraph ||
    resolvedSubtitle ||
    `Editorial preview for ${resolvedCategory.toLowerCase()} prepared for publication on The Binary Bulletin.`;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-4 sm:p-6 bg-slate-950/55 backdrop-blur-md overflow-y-auto animate-in fade-in duration-200"
      onClick={() => onClose?.()}
      role="dialog"
      aria-modal="true"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-5xl max-h-[90vh] flex flex-col rounded-2xl backdrop-blur-xl bg-white/85 dark:bg-[#18181B]/85 border border-white/80 dark:border-white/10 shadow-[0_24px_60px_-15px_rgba(15,23,42,0.3)] overflow-hidden my-auto animate-in zoom-in-95 fade-in duration-200"
      >
        {/* Subtle top maroon ambient glow */}
        <div className="pointer-events-none absolute -top-12 left-1/2 -translate-x-1/2 h-24 w-72 rounded-full bg-[#7A1324]/15 blur-2xl" />

        {/* Clean Sticky Top Preview Header (No Truncated Headlines) */}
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

        {/* Exact 50/50 Broadsheet Spread (lg:col-span-6 + lg:col-span-6) */}
        <div className="relative flex-1 overflow-y-auto p-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:items-stretch">
            {/* Left Column (lg:col-span-6): Poster/Image + Opening Paragraphs + Metadata Strip */}
            <div className="lg:col-span-6 flex flex-col gap-5">
              {/* Auto-Fit Poster / Image Matte Frame */}
              {hasVisual && (
                <div className="space-y-2 shrink-0">
                  <div className="aspect-[4/3] w-full bg-[#F3F1EC] dark:bg-[#141416] border border-[#E5E2DC] dark:border-white/10 rounded-xl overflow-hidden flex items-center justify-center p-2">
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

                  {(imageCaption || imageCredit) && (
                    <p className="font-mono text-[10px] uppercase tracking-wider text-[#76726B] dark:text-neutral-400 break-words">
                      {imageCaption}{" "}
                      {imageCredit && (
                        <strong className="text-[#1A1A1A] dark:text-neutral-200">
                          ({imageCredit})
                        </strong>
                      )}
                    </p>
                  )}
                </div>
              )}

              {!hasVisual && (
                <div className="aspect-[4/3] w-full bg-[#F3F1EC] dark:bg-[#141416] border border-[#E5E2DC] dark:border-white/10 rounded-xl overflow-hidden flex items-center justify-center p-4 shrink-0">
                  <div className="text-center space-y-1.5 text-neutral-400">
                    <ImageIcon className="w-7 h-7 mx-auto" strokeWidth={1.5} />
                    <span className="block font-mono text-[10px] uppercase tracking-wider">
                      Text-Only Broadsheet View
                    </span>
                  </div>
                </div>
              )}

              {/* Middle (Opening Story Paragraphs 1–2) */}
              <div className="bg-[#FAF9F6]/90 dark:bg-[#141416]/90 border border-[#E5E2DC] dark:border-white/10 rounded-xl p-5 space-y-4">
                <div className="font-sans text-[16px] leading-[1.8] text-[#1A1A1A] dark:text-neutral-200 space-y-4">
                  {leftNodes.length > 0 ? (
                    leftNodes
                  ) : (
                    <p className="font-serif italic text-neutral-600 dark:text-neutral-300">
                      {fallbackLead}
                    </p>
                  )}
                </div>
              </div>

              {/* Bottom: Compact Space Mono Metadata & Logistics Strip */}
              {metadata && metadata.length > 0 && (
                <div className="flex-1 flex flex-col justify-between rounded-xl bg-slate-50/90 dark:bg-neutral-900/70 border border-[#E2E8F0] dark:border-white/10 p-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 font-mono text-[10px] uppercase tracking-wider">
                    {metadata.map((m, idx) => {
                      const valStr = String(m.value || "—");
                      const spanFull = m.fullWidth || valStr.length > 20;
                      return (
                        <div
                          key={idx}
                          className={spanFull ? "sm:col-span-2" : ""}
                        >
                          <span className="block text-neutral-400 mb-0.5">
                            {m.label}
                          </span>
                          <span
                            className={`font-bold break-words whitespace-normal block leading-relaxed ${
                              m.highlight
                                ? "text-[#7A1324] dark:text-rose-400"
                                : "text-neutral-800 dark:text-neutral-200"
                            }`}
                          >
                            {valStr}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Right Column (lg:col-span-6): Headline + Remaining Story Paragraphs */}
            <div className="lg:col-span-6 flex flex-col">
              <div className="flex-1 bg-[#FAF9F6] dark:bg-[#141416] border border-[#E5E2DC] dark:border-white/10 rounded-xl p-6 sm:p-8 space-y-5 flex flex-col justify-between">
                <div className="space-y-4">
                  {/* Editorial Header */}
                  <div className="space-y-2.5">
                    <span className="block font-mono text-[11px] font-bold uppercase tracking-widest text-[#7A1324] dark:text-rose-400">
                      {resolvedCategory}
                    </span>
                    <h1 className="font-serif text-2xl sm:text-3xl font-bold leading-tight text-[#1A1A1A] dark:text-white break-words">
                      {resolvedTitle}
                    </h1>
                    {resolvedSubtitle && (
                      <p className="font-serif italic text-base text-[#4A4742] dark:text-neutral-400 leading-relaxed">
                        {resolvedSubtitle}
                      </p>
                    )}
                  </div>

                  {/* Space Mono Dateline / Byline Strip */}
                  <div className="border-y border-[#E5E2DC] dark:border-white/10 py-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[11px] uppercase tracking-wider text-[#76726B] dark:text-neutral-400">
                    <span>
                      BY{" "}
                      <strong className="text-[#1A1A1A] dark:text-white">
                        {resolvedAuthor}
                      </strong>
                    </span>
                    <span>&bull;</span>
                    <span>{resolvedDate}</span>
                  </div>

                  {/* Remaining Body Paragraphs (Paragraphs 3+) */}
                  <div className="font-sans text-[16px] leading-[1.8] text-[#1A1A1A] dark:text-neutral-200 space-y-4">
                    {rightNodes.length > 0 ? (
                      rightNodes
                    ) : leftNodes.length === 0 ? (
                      <p className="italic text-neutral-400">
                        No body content provided yet.
                      </p>
                    ) : (
                      <p className="font-serif italic text-sm text-neutral-500 dark:text-neutral-400">
                        Full notice text appears in the opening column alongside the attached visual.
                      </p>
                    )}
                  </div>
                </div>

                {actionFooter && (
                  <div className="pt-4 border-t border-[#E5E2DC] dark:border-white/10">
                    {actionFooter}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
