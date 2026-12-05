/**
 * Imports the site's existing hardcoded content into the database.
 *
 *   npm run content:import
 *
 * Everything currently living in `content/*.ts` is read through the same
 * modules the site itself imports, so this cannot drift from what is on screen
 * today. After it runs, the public site reads from Postgres and looks
 * identical.
 *
 * Idempotent: every write is an upsert keyed on a natural identifier (slug,
 * name, storage key), so running it twice changes nothing. That matters because
 * it is the recovery path if an import is interrupted half way.
 *
 * It deliberately does NOT overwrite edits made in the admin. Re-running after
 * you have edited a project will reset that project to its original text, so
 * treat this as a one-time seed unless you mean to reset.
 */
// Must come first: sets DATABASE_URL before `lib/db` reads it.
import "./env";
import { db } from "../lib/db";
import { site, mainNav, legalNav } from "../content/site";
import { about, values, stats, processSteps, team, whyPlanet } from "../content/about";
import { services as disciplines, solutions } from "../content/services";
import { caseStudies } from "../content/work";
import { workImages } from "../content/work-images";
import { clients, testimonials } from "../content/clients";
import { articles } from "../content/blog";
import { vacancies, careers, benefits } from "../content/careers";
import { motionClips, videoClips } from "../content/showreel";

/** Public-path images become MediaAsset rows so the library lists what exists. */
async function assetFor(publicPath: string | undefined, alt = "") {
  if (!publicPath) return null;
  const key = publicPath.replace(/^\//, "");
  const filename = key.split("/").pop() ?? key;
  const mimeType = filename.endsWith(".png")
    ? "image/png"
    : filename.endsWith(".mp4")
      ? "video/mp4"
      : filename.endsWith(".svg")
        ? "image/svg+xml"
        : "image/jpeg";

  return db.mediaAsset.upsert({
    where: { key },
    update: {},
    create: { key, url: publicPath, filename, mimeType, bytes: 0, alt },
  });
}

async function importSettings() {
  await db.siteSettings.upsert({
    where: { id: "singleton" },
    update: {},
    create: {
      id: "singleton",
      name: site.name,
      legalName: site.legalName,
      descriptor: site.descriptor,
      tagline: site.tagline,
      description: site.description,
      url: site.url,
      email: site.contact.email,
      phone: site.contact.phone,
      address: site.contact.address,
      city: site.base.city,
      country: site.base.country,
      stats: stats as object,
      hours: site.contact.hours as object,
      defaultMetaTitle: site.legalName,
      defaultMetaDescription: site.description,
      footerHeadline: "Let's get you noticed.",
      copyright: `© ${new Date().getFullYear()} ${site.legalName}. All rights reserved.`,
    },
  });

  for (const [i, social] of site.social.entries()) {
    const existing = await db.socialLink.findFirst({ where: { label: social.label } });
    if (existing) continue;
    await db.socialLink.create({
      data: { label: social.label, href: social.href, handle: social.handle, order: i },
    });
  }
  console.log("  settings + socials");
}

async function importNav() {
  const rows = [
    ...mainNav.map((l, i) => ({ group: "main", label: l.label, href: l.href, order: i, locked: true })),
    ...legalNav.map((l, i) => ({ group: "legal", label: l.label, href: l.href, order: i, locked: true })),
  ];
  for (const row of rows) {
    const existing = await db.navLink.findFirst({ where: { group: row.group, href: row.href } });
    if (existing) continue;
    await db.navLink.create({ data: row });
  }
  console.log(`  navigation (${rows.length} links)`);
}

async function importClients() {
  for (const [i, client] of clients.entries()) {
    const slug = client.logo.split("/").pop()!.replace(/\.[a-z]+$/i, "");
    const logo = await assetFor(client.logo, `${client.name} logo`);
    const cover = await assetFor(client.cover, `${client.name} brand cover`);
    await db.client.upsert({
      where: { slug },
      update: {},
      create: {
        slug,
        name: client.name,
        logoId: logo?.id,
        coverId: cover?.id,
        status: "PUBLISHED",
        order: i,
      },
    });
  }
  console.log(`  clients (${clients.length})`);
}

async function importServices() {
  const all = [
    ...disciplines.map((s) => ({ ...s, group: "discipline" })),
    ...solutions.map((s) => ({ ...s, group: "product" })),
  ];
  for (const [i, service] of all.entries()) {
    await db.service.upsert({
      where: { slug: service.slug },
      update: {},
      create: {
        slug: service.slug,
        title: service.title,
        tagline: service.tagline,
        description: service.description,
        icon: service.icon,
        group: service.group,
        deliverables: [...service.deliverables],
        benefits: [...service.benefits],
        status: "PUBLISHED",
        order: i,
        publishedAt: new Date(),
      },
    });
  }
  console.log(`  services (${all.length})`);
}

async function importProjects() {
  for (const [i, study] of caseStudies.entries()) {
    const clientSlug = study.logo.split("/").pop()!.replace(/\.[a-z]+$/i, "");
    const client = await db.client.findUnique({ where: { slug: clientSlug } });

    const project = await db.project.upsert({
      where: { slug: study.slug },
      update: {},
      create: {
        slug: study.slug,
        title: study.title,
        clientName: study.client,
        clientId: client?.id,
        industry: study.industry,
        year: study.year,
        summary: study.summary,
        challenge: study.challenge,
        approach: study.approach,
        concept: study.concept,
        execution: study.execution,
        featured: study.featured,
        accent: study.accent ?? "signal",
        status: "PUBLISHED",
        order: i,
        publishedAt: new Date(),
      },
    });

    // Results — the placeholder flag is preserved, so unverified figures keep
    // rendering their visible marker.
    if ((await db.projectResult.count({ where: { projectId: project.id } })) === 0) {
      await db.projectResult.createMany({
        data: study.results.map((r, n) => ({
          projectId: project.id,
          label: r.label,
          value: r.value,
          isPlaceholder: r.isPlaceholder ?? true,
          order: n,
        })),
      });
    }

    // Services delivered
    for (const slug of study.services) {
      const service = await db.service.findUnique({ where: { slug } });
      if (!service) continue;
      await db.projectService.upsert({
        where: { projectId_serviceId: { projectId: project.id, serviceId: service.id } },
        update: {},
        create: { projectId: project.id, serviceId: service.id },
      });
    }

    // Gallery, from the images already on disk for this client
    const gallery = workImages[clientSlug] ?? [];
    if (gallery.length && (await db.projectImage.count({ where: { projectId: project.id } })) === 0) {
      for (const [n, path] of gallery.entries()) {
        const asset = await assetFor(path, `${study.client} — campaign work by Planet`);
        if (!asset) continue;
        await db.projectImage.create({
          data: { projectId: project.id, assetId: asset.id, order: n },
        });
      }
    }

    if (study.testimonial) {
      const existing = await db.testimonial.findUnique({ where: { projectId: project.id } });
      if (!existing) {
        await db.testimonial.create({
          data: {
            quote: study.testimonial.quote,
            author: study.testimonial.author,
            role: study.testimonial.role,
            company: study.testimonial.company,
            isPlaceholder: study.testimonial.isPlaceholder ?? true,
            projectId: project.id,
          },
        });
      }
    }
  }
  console.log(`  projects (${caseStudies.length})`);
}

async function importTestimonials() {
  for (const [i, t] of testimonials.entries()) {
    const existing = await db.testimonial.findFirst({
      where: { quote: t.quote, projectId: null },
    });
    if (existing) continue;
    await db.testimonial.create({
      data: {
        quote: t.quote,
        author: t.author,
        role: t.role,
        company: t.company,
        isPlaceholder: t.isPlaceholder ?? true,
        order: i,
      },
    });
  }
  console.log(`  testimonials (${testimonials.length})`);
}

async function importPosts() {
  for (const article of articles) {
    // The existing blog stores body as structured blocks; flatten to the HTML
    // the rich-text editor will round-trip.
    const body = article.body
      .map((block) => {
        switch (block.type) {
          case "heading":
            return `<h2>${block.text}</h2>`;
          case "quote":
            return `<blockquote><p>${block.text}</p></blockquote>`;
          case "list":
            return `<ul>${block.items.map((item) => `<li>${item}</li>`).join("")}</ul>`;
          default:
            return `<p>${block.text}</p>`;
        }
      })
      .join("\n");

    await db.post.upsert({
      where: { slug: article.slug },
      update: {},
      create: {
        slug: article.slug,
        title: article.title,
        excerpt: article.excerpt,
        body,
        category: article.category,
        author: article.author ?? "Planet",
        readingTime: article.readingTime,
        status: "PUBLISHED",
        publishedAt: new Date(article.date),
      },
    });
  }
  console.log(`  posts (${articles.length})`);
}

async function importJobs() {
  for (const [i, job] of vacancies.entries()) {
    await db.job.upsert({
      where: { slug: job.slug },
      update: {},
      create: {
        slug: job.slug,
        title: job.title,
        department: job.discipline,
        location: job.location,
        employmentType: job.type,
        summary: job.summary,
        responsibilities: [...job.responsibilities],
        requirements: [...job.requirements],
        status: "PUBLISHED",
        order: i,
        publishedAt: new Date(),
      },
    });
  }
  console.log(`  jobs (${vacancies.length})`);
}

async function importTeam() {
  for (const [i, member] of team.entries()) {
    const existing = await db.teamMember.findFirst({ where: { name: member.name } });
    if (existing) continue;
    const photo = await assetFor(member.photo, `${member.name}, ${member.role}`);
    await db.teamMember.create({
      data: {
        name: member.name,
        role: member.role,
        department: member.department,
        photoId: photo?.id,
        order: i,
      },
    });
  }
  console.log(`  team (${team.length})`);
}

async function importShowreel() {
  const groups: Array<[string, typeof motionClips]> = [
    ["motion", motionClips],
    ["video", videoClips],
  ];
  let total = 0;
  for (const [group, clips] of groups) {
    for (const [i, clip] of clips.entries()) {
      const existing = await db.showreelClip.findFirst({ where: { videoUrl: clip.src } });
      if (existing) continue;
      const video = await assetFor(clip.src);
      const poster = await assetFor(clip.poster);
      await db.showreelClip.create({
        data: {
          group,
          videoId: video?.id,
          posterId: poster?.id,
          videoUrl: clip.src,
          posterUrl: clip.poster,
          clientName: clip.client,
          duration: clip.duration,
          order: i,
        },
      });
      total++;
    }
  }
  console.log(`  showreel (${total} new clips)`);
}

/**
 * Pages are stored as ordered sections. The `data` blob holds exactly the props
 * each existing component already takes, so the frontend keeps its current
 * shape and the editor renders fields against a matching zod schema.
 */
async function importPages() {
  const pages: Array<{
    slug: string;
    title: string;
    sections: Array<{ key: string; label: string; data: object }>;
  }> = [
    {
      slug: "home",
      title: "Home",
      sections: [
        {
          key: "hero",
          label: "Hero",
          data: {
            eyebrow: `${site.descriptor} — ${site.base.city}`,
            headingLine1: "Marketing that gets you noticed.",
            headingLine2: "And turns interest into customers.",
            primaryCtaLabel: "Start a project",
            primaryCtaHref: "/start-a-project",
            secondaryCtaLabel: "See our work",
            secondaryCtaHref: "/work",
            proofLabel: "Trusted by 370+ brands",
            astronautImage: "/astronaut.png",
          },
        },
        { key: "logoWall", label: "Client logo wall", data: { title: "Brands we work with" } },
        {
          key: "aboutSplit",
          label: "About strip",
          data: { eyebrow: "About us", heading: about.headline, body: about.story[1] },
        },
        {
          key: "servicesOverview",
          label: "Services overview",
          data: {
            eyebrow: "01 — Services",
            heading: "Eight services. One team.",
            description:
              "Planning, branding, social media, campaigns, video, websites, paid ads and marketing advice — all in one studio, working to one plan.",
          },
        },
        {
          key: "solutions",
          label: "Products",
          data: {
            eyebrow: "Products",
            heading: "Three products you can buy from us.",
            description:
              "Alongside our client work we build our own products: an online course platform, sales software, and the assistant running in the corner of this page.",
          },
        },
        { key: "featuredWork", label: "Featured work", data: {} },
        { key: "testimonials", label: "Testimonials", data: {} },
        {
          key: "ctaBand",
          label: "Closing band",
          data: {
            heading: "See what we have made.",
            body: "Campaigns, branding and websites for companies across Egypt and the region — eight services, one team.",
            ctaLabel: "See our work",
            ctaHref: "/work",
          },
        },
      ],
    },
    {
      slug: "about",
      title: "About",
      sections: [
        { key: "parallaxHeader", label: "Header scene", data: { background: "/about-header/background.jpg", word: "/about-header/planet-word.png", figure: "/about-header/astronaut.png" } },
        { key: "story", label: "Our story", data: { eyebrow: "01 — Our story", heading: "How Planet started.", paragraphs: [...about.story], mission: about.mission, vision: about.vision, philosophy: [...about.philosophy] } },
        { key: "stats", label: "Statistics", data: { items: stats } },
        { key: "values", label: "What we believe", data: { eyebrow: "02 — What we believe", heading: "Six things we hold ourselves to.", items: values } },
        { key: "process", label: "How we work", data: { steps: processSteps } },
        { key: "team", label: "The team", data: { eyebrow: "04 — The team", heading: "The people who do the work." } },
        { key: "whyPlanet", label: "Why Planet", data: { eyebrow: "05 — Why clients choose Planet", items: whyPlanet } },
      ],
    },
    {
      slug: "services",
      title: "Services",
      sections: [
        { key: "hero", label: "Header", data: { eyebrow: "Services — 8 in total", heading: "What we do.", description: "We do all of this ourselves, in one studio. That means one plan, one team, and nothing lost between the people who plan the work and the people who make it." } },
      ],
    },
    {
      slug: "work",
      title: "Work",
      sections: [
        { key: "hero", label: "Header", data: { eyebrow: "Our work", heading: "Projects and what they changed.", description: "Every project below started with a business problem, not a design request." } },
      ],
    },
    {
      slug: "blog",
      title: "Blog",
      sections: [
        { key: "hero", label: "Header", data: { eyebrow: "Blog", heading: "Things we have learned.", description: "Short, practical posts about marketing, design and running a brand in this region — written by the people doing the work." } },
      ],
    },
    {
      slug: "careers",
      title: "Careers",
      sections: [
        { key: "hero", label: "Header", data: { eyebrow: careers.eyebrow, heading: "Come and work with us.", intro: careers.intro } },
        { key: "culture", label: "How we work", data: { paragraphs: [...careers.culture] } },
        { key: "benefits", label: "Benefits", data: { items: benefits } },
      ],
    },
    {
      slug: "contact",
      title: "Contact",
      sections: [
        { key: "hero", label: "Header", data: { eyebrow: "Contact — New Cairo", heading: "Get in touch.", description: "A new project, a partnership, or just a question — this reaches the whole team, not an inbox nobody checks." } },
      ],
    },
  ];

  for (const page of pages) {
    const record = await db.page.upsert({
      where: { slug: page.slug },
      update: {},
      create: { slug: page.slug, title: page.title, status: "PUBLISHED" },
    });
    for (const [i, section] of page.sections.entries()) {
      await db.pageSection.upsert({
        where: { pageId_key: { pageId: record.id, key: section.key } },
        update: {},
        create: {
          pageId: record.id,
          key: section.key,
          label: section.label,
          data: section.data,
          order: i,
        },
      });
    }
  }
  console.log(`  pages (${pages.length})`);
}

async function main() {
  console.log("Importing existing site content…\n");
  await importSettings();
  await importNav();
  await importClients();
  await importServices();
  await importProjects();
  await importTestimonials();
  await importPosts();
  await importJobs();
  await importTeam();
  await importShowreel();
  await importPages();
  console.log("\n✔ Import complete. The public site now reads from the database.");
}

main()
  .catch((error) => {
    console.error(`\n✖ ${error instanceof Error ? error.message : error}`);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
