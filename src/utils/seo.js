import { PUBLICATION } from "./editorial";

function upsertMeta(selector, attrName, attrValue, content) {
  if (!content) return;
  let el = document.head.querySelector(selector);
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute(attrName, attrValue);
    document.head.appendChild(el);
  }
  el.setAttribute("content", content);
}

function upsertLink(rel, href) {
  if (!href) return;
  let el = document.head.querySelector(`link[rel="${rel}"]`);
  if (!el) {
    el = document.createElement("link");
    el.setAttribute("rel", rel);
    document.head.appendChild(el);
  }
  el.setAttribute("href", href);
}

/**
 * Update page title, meta description, canonical URL, Open Graph, Twitter Card,
 * and optional NewsArticle JSON-LD structured data for SEO & social sharing.
 */
export function applyPageSeo({
  title,
  description,
  canonicalUrl,
  image,
  type = "website",
  publishedTime,
  modifiedTime,
  authorName,
  section,
  tags = [],
}) {
  const fullTitle = title ? `${title} | ${PUBLICATION.name}` : `${PUBLICATION.name} | ${PUBLICATION.tagline}`;
  document.title = fullTitle;

  const desc =
    description ||
    "The official student publication of AMA Computer College Lipa Campus. Campus news, features, editorials, sports, photojournalism, and official announcements.";
  const url = canonicalUrl || window.location.href;
  const ogImage = image || `${window.location.origin}/binary-logo.png`;

  upsertMeta('meta[name="description"]', "name", "description", desc);
  upsertLink("canonical", url);

  // Open Graph
  upsertMeta('meta[property="og:title"]', "property", "og:title", fullTitle);
  upsertMeta('meta[property="og:description"]', "property", "og:description", desc);
  upsertMeta('meta[property="og:type"]', "property", "og:type", type);
  upsertMeta('meta[property="og:url"]', "property", "og:url", url);
  upsertMeta('meta[property="og:image"]', "property", "og:image", ogImage);
  upsertMeta('meta[property="og:site_name"]', "property", "og:site_name", PUBLICATION.name);

  // Twitter Card
  upsertMeta('meta[name="twitter:card"]', "name", "twitter:card", "summary_large_image");
  upsertMeta('meta[name="twitter:title"]', "name", "twitter:title", fullTitle);
  upsertMeta('meta[name="twitter:description"]', "name", "twitter:description", desc);
  upsertMeta('meta[name="twitter:image"]', "name", "twitter:image", ogImage);

  // Structured JSON-LD for articles
  const existingLd = document.getElementById("binary-bulletin-jsonld");
  if (existingLd) existingLd.remove();

  if (type === "article") {
    const script = document.createElement("script");
    script.id = "binary-bulletin-jsonld";
    script.type = "application/ld+json";
    script.text = JSON.stringify({
      "@context": "https://schema.org",
      "@type": "NewsArticle",
      headline: title,
      description: desc,
      image: [ogImage],
      datePublished: publishedTime || undefined,
      dateModified: modifiedTime || publishedTime || undefined,
      articleSection: section || "Campus News",
      keywords: Array.isArray(tags) ? tags.join(", ") : undefined,
      author: authorName
        ? {
            "@type": "Person",
            name: authorName,
          }
        : {
            "@type": "Organization",
            name: PUBLICATION.name,
          },
      publisher: {
        "@type": "Organization",
        name: PUBLICATION.name,
        logo: {
          "@type": "ImageObject",
          url: `${window.location.origin}/binary-logo.png`,
        },
      },
      mainEntityOfPage: {
        "@type": "WebPage",
        "@id": url,
      },
    });
    document.head.appendChild(script);
  }
}
