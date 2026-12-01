export const PUBLICATION = {
  name: "The Binary Bulletin",
  tagline: "Official Student Publication of AMA Computer College Lipa Campus",
  institution: "AMA Computer College Lipa Campus",
  shortInstitution: "AMA Lipa",
  location: "Lipa City, Batangas",
  motto: "Decoding ideas, connecting minds.",
  email: "binarybulletin@ama.edu.ph",
  facebookUrl: "https://web.facebook.com/profile.php?id=61581010768762",
};

export const BRAND_COLORS = {
  maroon: "#7A1424",
  accentRed: "#A52A36",
  charcoal: "#20232A",
  offWhite: "#F5F3EF",
  white: "#FFFFFF",
};

export const EDITORIAL_SECTIONS = [
  { name: "News", slug: "news", approach: "Accurate, timely, objective reporting", isOpinion: false },
  { name: "Campus News", slug: "campus-news", approach: "Institutional and student-related developments", isOpinion: false },
  { name: "Features", slug: "features", approach: "Human-interest and in-depth storytelling", isOpinion: false },
  { name: "Editorial", slug: "editorial", approach: "Official position of the publication", isOpinion: true },
  { name: "Opinion", slug: "opinion", approach: "Individual perspectives and commentary", isOpinion: true },
  { name: "Sports", slug: "sports", approach: "Campus sports coverage and achievements", isOpinion: false },
  { name: "Literary", slug: "literary", approach: "Campus poetry, prose, and creative writing", isOpinion: false },
  { name: "The Binar", slug: "the-binar", approach: "Student life, culture, and creative content", isOpinion: false },
  { name: "Photojournalism", slug: "photojournalism", approach: "Visual storytelling and documentation", isOpinion: false },
  { name: "Special Reports", slug: "special-reports", approach: "Investigative and in-depth reporting", isOpinion: false },
  { name: "Events", slug: "events", approach: "Verified event coverage and documentation", isOpinion: false },
];

export const EDITORIAL_BOARD_POSITIONS = [
  { title: "Editor-in-Chief", department: "Executive Board", order: 1 },
  { title: "Associate Editor", department: "Executive Board", order: 2 },
  { title: "Managing Editor", department: "Executive Board", order: 3 },
  { title: "News Editor", department: "Section Editors", order: 4 },
  { title: "Features Editor", department: "Section Editors", order: 5 },
  { title: "Sports Editor", department: "Section Editors", order: 6 },
  { title: "Opinion Editor", department: "Section Editors", order: 7 },
  { title: "Literary Editor", department: "Section Editors", order: 8 },
  { title: "Photojournalism Editor", department: "Section Editors", order: 9 },
  { title: "Staff Writers", department: "Editorial Staff", order: 10 },
  { title: "Photojournalists", department: "Visual & Multimedia", order: 11 },
  { title: "Layout Artists", department: "Visual & Multimedia", order: 12 },
  { title: "Publication Adviser", department: "Advisory", order: 13 },
];

export function isOpinionSection(category) {
  const lower = String(category || "").trim().toLowerCase();
  return lower === "editorial" || lower === "opinion";
}

/**
 * Normalize legacy category aliases without losing records.
 */
export function normalizeCategoryName(rawCategory) {
  const raw = String(rawCategory || "").trim();
  if (!raw) return "News";
  const lower = raw.toLowerCase();
  if (["literature", "literary arts", "creative writing", "poetry", "prose"].includes(lower)) {
    return "Literary";
  }
  return raw;
}

/**
 * Consistent public visibility check across Homepage, Archives, Search, and ArticleView.
 * Never exposes drafts, pending submissions, rejected, or archived articles.
 */
export function isPublishedPublicly(article, now = new Date()) {
  if (!article) return false;
  const status = String(article.status || "").trim().toLowerCase();
  if (!status || status === "published") return true;
  if (status === "scheduled" && article.scheduled_at) {
    return new Date(article.scheduled_at) <= now;
  }
  return false;
}

/**
 * Detect whether article content is HTML markup vs. Markdown/plain text.
 */
export function isHtmlContent(text) {
  if (!text) return false;
  return /<\/?(?:p|div|h[1-6]|blockquote|ul|ol|li|strong|em|br|figure|img|a)\b[^>]*>/i.test(text);
}

/**
 * Safely sanitize HTML article content while preserving legitimate editorial formatting.
 */
export function sanitizeArticleHtml(html) {
  if (!html || typeof window === "undefined") return "";
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, "text/html");
  const allowedTags = new Set([
    "P", "BR", "H1", "H2", "H3", "H4", "STRONG", "B", "EM", "I", "U",
    "BLOCKQUOTE", "UL", "OL", "LI", "A", "IMG", "FIGURE", "FIGCAPTION", "HR", "IFRAME",
  ]);

  const walk = (node) => {
    const children = Array.from(node.childNodes);
    for (const child of children) {
      if (child.nodeType === 1) {
        const tag = child.tagName.toUpperCase();
        if (!allowedTags.has(tag)) {
          if (tag === "SCRIPT" || tag === "STYLE") {
            child.remove();
          } else {
            // Unwrap disallowed tags while preserving inner text/children
            walk(child);
            const frag = doc.createDocumentFragment();
            while (child.firstChild) frag.appendChild(child.firstChild);
            child.replaceWith(frag);
          }
          continue;
        }
        // Strip unsafe attributes
        for (const attr of Array.from(child.attributes)) {
          const name = attr.name.toLowerCase();
          const val = attr.value || "";
          if (name.startsWith("on") || name === "style") {
            child.removeAttribute(attr.name);
            continue;
          }
          if (tag === "A" && !["href", "title", "target", "rel"].includes(name)) {
            child.removeAttribute(attr.name);
          } else if (tag === "IMG" && !["src", "alt", "title"].includes(name)) {
            child.removeAttribute(attr.name);
          } else if (tag === "IFRAME") {
            if (!["src", "title", "allowfullscreen"].includes(name)) {
              child.removeAttribute(attr.name);
            }
          } else if (!["A", "IMG", "IFRAME"].includes(tag)) {
            child.removeAttribute(attr.name);
          }
          if ((name === "href" || name === "src") && /^\s*javascript:/i.test(val)) {
            child.removeAttribute(attr.name);
          }
        }
        if (tag === "A") {
          child.setAttribute("rel", "noopener noreferrer");
          if (child.getAttribute("href")?.startsWith("http")) {
            child.setAttribute("target", "_blank");
          }
        }
        if (tag === "IFRAME") {
          const src = child.getAttribute("src") || "";
          if (!/^https:\/\/(www\.)?(youtube\.com\/embed\/|youtu\.be\/)/i.test(src)) {
            child.remove();
            continue;
          }
        }
        walk(child);
      }
    }
  };

  walk(doc.body);
  return doc.body.innerHTML;
}

/**
 * Safely format ISO timestamps or YYYY-MM-DD strings without local timezone day-shift.
 */
export function formatDate(dateInput, options = { month: "long", day: "numeric", year: "numeric" }) {
  if (!dateInput) return "";
  if (typeof dateInput === "string" && /^\d{4}-\d{2}-\d{2}$/.test(dateInput.trim())) {
    const [year, month, day] = dateInput.trim().split("-").map(Number);
    const localDate = new Date(year, month - 1, day);
    return localDate.toLocaleDateString("en-US", options);
  }
  const parsed = new Date(dateInput);
  if (Number.isNaN(parsed.getTime())) return "";
  return parsed.toLocaleDateString("en-US", options);
}

/**
 * Extract calendar badge parts safely for YYYY-MM-DD event dates.
 */
export function formatEventDateParts(dateInput) {
  if (!dateInput) return { monthShort: "TBA", day: "--", full: "Date TBA" };
  let dateObj;
  if (typeof dateInput === "string" && /^\d{4}-\d{2}-\d{2}$/.test(dateInput.trim())) {
    const [year, month, day] = dateInput.trim().split("-").map(Number);
    dateObj = new Date(year, month - 1, day);
  } else {
    dateObj = new Date(dateInput);
  }
  if (Number.isNaN(dateObj.getTime())) {
    return { monthShort: "TBA", day: "--", full: "Date TBA" };
  }
  return {
    monthShort: dateObj.toLocaleDateString("en-US", { month: "short" }),
    day: dateObj.getDate(),
    full: dateObj.toLocaleDateString("en-US", {
      weekday: "short",
      month: "long",
      day: "numeric",
      year: "numeric",
    }),
  };
}

/**
 * Estimate reading time in minutes for journalistic copy.
 */
export function estimateReadingTime(text) {
  if (!text) return "1 min read";
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  const minutes = Math.max(1, Math.round(words / 200));
  return `${minutes} min read`;
}

/**
 * Detect if an excerpt is actually just a raw "CATEGORY | Date" metadata tag.
 */
export function isMetadataTagExcerpt(excerpt) {
  if (!excerpt) return false;
  return /^[A-Z\s]+\|\s*[A-Za-z]+\s+\d{1,2},\s+\d{4}$/.test(excerpt.trim());
}

/**
 * Strip zero-width characters, social hashtag footers, and redundant boilerplate sign-offs.
 */
export function cleanEditorialText(text, { stripSignOff = true, stripHashtags = true } = {}) {
  if (!text) return "";
  let cleaned = text
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .replace(/\r\n/g, "\n")
    .trim();

  if (stripSignOff) {
    // Remove trailing raw publication colophon blocks already displayed in the site UI
    cleaned = cleaned
      .replace(
        /\n*(?:AMA Computer College Lipa(?: Campus)?\n+)?THE BINARY BULLETIN(?:\n+Decoding ideas, connecting minds\.)?(?:\n+The official bulletin delivering the pulse of AMA Lipa in every byte\.)?\s*$/i,
        ""
      )
      .trim();
  }

  if (stripHashtags) {
    // Remove trailing lines composed entirely of hashtags
    cleaned = cleaned.replace(/\n+(?:#[\w\d_]+\s*)+$/i, "").trim();
  }

  return cleaned;
}

/**
 * Convert raw article body text into structured blocks (headings, list items, paragraphs)
 * so plain-text subheadings and Markdown headings both render with editorial hierarchy.
 */
export function parseArticleBlocks(rawContent, { category } = {}) {
  const cleaned = cleanEditorialText(rawContent, { stripSignOff: true, stripHashtags: true });
  if (!cleaned) return [];

  const isLiterary = category?.toLowerCase() === "literary";

  const lines = cleaned
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

  return lines.map((line, index) => {
    // Inline Markdown image ![alt](url)
    const imgMatch = line.match(/^!\[(.*?)\]\((https?:\/\/[^\s)]+|\/[^\s)]+)\)$/);
    if (imgMatch) {
      return { type: "image", alt: imgMatch[1] || "Editorial photograph", url: imgMatch[2] };
    }

    // Explicit Markdown heading
    if (/^#{1,3}\s+/.test(line)) {
      return { type: "heading", text: line.replace(/^#{1,3}\s+/, "") };
    }

    // Explicit blockquote
    if (/^>\s+/.test(line)) {
      return { type: "quote", text: line.replace(/^>\s+/, "") };
    }

    if (isLiterary) {
      return { type: "paragraph", text: line };
    }

    // Explicit bullet or numbered list line
    if (/^[-•✅📌🗓️📝📖🎓🏁📚]\s*/.test(line) || /^\d+\.\s+/.test(line)) {
      return {
        type: "bullet",
        text: line.replace(/^(?:[-•✅📌🗓️📝📖🎓🏁📚]\s*|\d+\.\s+)/, ""),
      };
    }

    // Heuristic for plain-text section subheadings in existing articles:
    // Short standalone line (<= 75 chars, >= 2 words), not ending in sentence punctuation,
    // and not the final line of an article.
    const wordCount = line.split(/\s+/).length;
    const endsWithPunctuation = /[.!?;:,"”'’]$/.test(line);
    const isAllCapsHeading = line === line.toUpperCase() && /[A-Z]/.test(line) && wordCount <= 8;
    const isShortTitleLine =
      wordCount >= 2 &&
      wordCount <= 10 &&
      line.length <= 75 &&
      !endsWithPunctuation &&
      index > 0 &&
      index < lines.length - 1;

    if (isAllCapsHeading || isShortTitleLine) {
      return { type: "heading", text: line };
    }

    return { type: "paragraph", text: line };
  });
}

/**
 * YouTube URL helpers shared across Home, The Binary Online, and Admin.
 */
export function isYouTubeUrl(url) {
  return Boolean(url && (url.includes("youtube.com") || url.includes("youtu.be")));
}

export function getYouTubeId(url) {
  if (!url) return null;
  const match = url.match(/^.*(youtu\.be\/|v\/|u\/\w\/|embed\/|watch\?v=|&v=)([^#&?]*).*/);
  return match && match[2] && match[2].length === 11 ? match[2] : null;
}

export function getYouTubeEmbedUrl(url, { autoplay = false } = {}) {
  const id = getYouTubeId(url);
  if (!id) return url || "";
  return `https://www.youtube.com/embed/${id}${autoplay ? "?autoplay=1" : ""}`;
}

export function getYouTubeThumbnailUrl(url) {
  const id = getYouTubeId(url);
  return id ? `https://img.youtube.com/vi/${id}/hqdefault.jpg` : "";
}
