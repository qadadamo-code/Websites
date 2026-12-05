import { site } from "@/content/site";
import type { Article, CaseStudy } from "@/types";

/** Organization schema — rendered once in the root layout. */
export function organizationSchema() {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: site.legalName,
    alternateName: site.name,
    url: site.url,
    description: site.description,
    email: site.contact.email,
    address: {
      "@type": "PostalAddress",
      addressLocality: site.base.city,
      addressCountry: "EG",
    },
    geo: {
      "@type": "GeoCoordinates",
      latitude: site.base.lat,
      longitude: site.base.lng,
    },
    sameAs: site.social.map((s) => s.href),
  };
}

export function breadcrumbSchema(items: { name: string; path: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: item.name,
      item: `${site.url}${item.path === "/" ? "" : item.path}`,
    })),
  };
}

export function articleSchema(article: Article) {
  return {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: article.title,
    description: article.excerpt,
    datePublished: article.date,
    dateModified: article.date,
    author: { "@type": "Organization", name: site.name, url: site.url },
    publisher: {
      "@type": "Organization",
      name: site.legalName,
      url: site.url,
    },
    mainEntityOfPage: `${site.url}/blog/${article.slug}`,
    articleSection: article.category,
  };
}

export function caseStudySchema(study: CaseStudy) {
  return {
    "@context": "https://schema.org",
    "@type": "CreativeWork",
    name: study.title,
    description: study.summary,
    dateCreated: study.year,
    creator: { "@type": "Organization", name: site.legalName, url: site.url },
    about: study.industry,
    url: `${site.url}/work/${study.slug}`,
  };
}
