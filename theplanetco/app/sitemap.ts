import type { MetadataRoute } from "next";
import { site } from "@/content/site";
import { caseStudies } from "@/content/work";
import { allServices } from "@/content/services";
import { clients } from "@/content/clients";
import { caseStudyForLogo, clientSlug } from "@/lib/client-links";
import { articles } from "@/content/blog";
import { legalDocuments } from "@/content/legal";

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();

  const staticRoutes: MetadataRoute.Sitemap = [
    { url: site.url, lastModified: now, changeFrequency: "monthly", priority: 1 },
    { url: `${site.url}/about`, lastModified: now, changeFrequency: "monthly", priority: 0.8 },
    { url: `${site.url}/services`, lastModified: now, changeFrequency: "monthly", priority: 0.9 },
    { url: `${site.url}/work`, lastModified: now, changeFrequency: "weekly", priority: 0.9 },
    { url: `${site.url}/blog`, lastModified: now, changeFrequency: "weekly", priority: 0.8 },
    { url: `${site.url}/careers`, lastModified: now, changeFrequency: "weekly", priority: 0.7 },
    { url: `${site.url}/contact`, lastModified: now, changeFrequency: "monthly", priority: 0.7 },
    {
      url: `${site.url}/start-a-project`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.9,
    },
  ];

  const work: MetadataRoute.Sitemap = caseStudies.map((study) => ({
    url: `${site.url}/work/${study.slug}`,
    lastModified: now,
    changeFrequency: "yearly",
    priority: 0.7,
  }));

  const insights: MetadataRoute.Sitemap = articles.map((article) => ({
    url: `${site.url}/blog/${article.slug}`,
    lastModified: new Date(article.date),
    changeFrequency: "yearly",
    priority: 0.6,
  }));

  /* Every service detail page, disciplines and products alike. These are
     primary landing pages — the products especially, since they are the only
     route to the courses register and the CRM demo request. */
  const servicePages: MetadataRoute.Sitemap = allServices.map((service) => ({
    url: `${site.url}/services/${service.slug}`,
    lastModified: now,
    changeFrequency: "monthly",
    priority: 0.8,
  }));

  /* Client profiles, excluding those that redirect to a case study — the case
     study URL is already listed above and duplicating it would split signals. */
  const clientPages: MetadataRoute.Sitemap = clients
    .filter((client) => !caseStudyForLogo(client.logo))
    .map((client) => ({
      url: `${site.url}/clients/${clientSlug(client.logo)}`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.5,
    }));

  const legal: MetadataRoute.Sitemap = legalDocuments.map((doc) => ({
    url: `${site.url}/${doc.slug}`,
    lastModified: new Date(doc.updated),
    changeFrequency: "yearly",
    priority: 0.3,
  }));

  return [
    ...staticRoutes,
    ...servicePages,
    ...work,
    ...clientPages,
    ...insights,
    ...legal,
  ];
}
