import Image from "next/image";
import { ctas, site } from "@/content/site";
import { clients } from "@/content/clients";
import { brandCount } from "@/content/about";
import { Button } from "@/components/ui/button";
import { Reveal } from "@/components/animations/reveal";
import { GlassPanel } from "@/components/ui/glass-panel";
import { HeroGallery, type GalleryItem } from "@/components/sections/hero-gallery";
import { imagesForLogo } from "@/content/work-images";
import { clientHref } from "@/lib/client-links";
import { getSection, getAssetSize } from "@/lib/content/pages";
import { AccentedLine } from "@/components/ui/accented-line";

/**
 * Homepage header — daylight.
 *
 * The astronaut rises from behind the panel: his upper body reads sharp
 * against the pale ground, his legs diffuse through the frosted glass. That
 * single figure crossing the panel edge is what makes the glass legible as
 * glass, so the overlap is deliberate rather than decorative.
 *
 * Text is kept to five elements — eyebrow, two headline lines, two actions,
 * one proof row. All six, and the figure itself, are editable from the admin;
 * the values below are what the page shows until someone changes them.
 */
export async function Hero() {
  const copy = await getSection("home", "hero", {
    eyebrow: `Full-service marketing partner — Cairo · MENA`,
    headingLine1: "Your full-service marketing partner.",
    headingLine2: "Strategy, creative and tech under one roof.",
    astronautImage: "/astronaut.png",
    primaryCtaLabel: ctas.primary.label,
    primaryCtaHref: ctas.primary.href,
    secondaryCtaLabel: ctas.work.label,
    secondaryCtaHref: ctas.work.href,
    proofLabel: `Trusted by ${brandCount} brands`,
  });

  /* The figure can be replaced with a picture of any shape, so its real size
     comes from the upload record. The fallback is the original artwork's. */
  const figure = (await getAssetSize(copy.astronautImage)) ?? { width: 477, height: 901 };

  /* Five avatars, drawn from the clients whose branded cover has arrived so the
     row reads as one set rather than a mix of covers and logo chips. This strip
     is a sample beside "Trusted by 370+ brands", not a ranking, so which five
     appear carries no meaning. Clients without a cover top the row up only if
     fewer than five exist, and keep their logo chip when they do. */
  const withCover = clients.filter((client) => client.cover);
  const proof = [...withCover, ...clients.filter((client) => !client.cover)].slice(0, 5);

  /* One creative per client for the orbiting gallery, so the ring reads as a
     spread of the roster rather than one account repeated. Clients with no
     supplied imagery are skipped rather than padded. */
  const gallery: GalleryItem[] = clients
    .map((client) => {
      const image = imagesForLogo(client.logo, 1)[0];
      return image
        ? { src: image, href: clientHref(client.logo), client: client.name }
        : null;
    })
    .filter((item): item is GalleryItem => item !== null)
    .slice(0, 16);

  return (
    <section className="surface-daylight relative overflow-hidden pb-16 pt-[calc(var(--nav-h)+1rem)] sm:pb-20">
      {/* Work orbiting the figure, at the same depth so the panel stays clickable. */}
      <HeroGallery items={gallery} />

      {/* Subject. Sits behind the panel and above the ground. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-[calc(var(--nav-h)-0.5rem)] z-0 -translate-x-1/2"
      >
        <Image
          src={copy.astronautImage}
          alt=""
          width={figure.width}
          height={figure.height}
          priority
          sizes="(max-width: 640px) 16rem, (max-width: 1024px) 20rem, 26rem"
          className="anim-float h-[clamp(19rem,46vw,34rem)] w-auto object-contain drop-shadow-[0_30px_60px_rgba(18,21,58,.18)]"
        />
      </div>

      <div className="relative z-10 mx-auto max-w-[var(--container-wide)] px-4 sm:px-8">
        <GlassPanel
          animate
          className="mt-[clamp(9rem,22vw,16rem)] p-7 [--panel-radius:var(--radius-glass-sm)] glass-panel-daylight sm:p-12 sm:[--panel-radius:var(--radius-glass)] lg:p-16"
        >
          <div className="flex flex-col gap-7">
            <Reveal trigger="load">
              <span className="chip chip-light">
                <span
                  aria-hidden="true"
                  className="h-1.5 w-1.5 rounded-full bg-signal-ink"
                />
                {copy.eyebrow}
              </span>
            </Reveal>

            {/* Both lines share one voice; the closing word of each carries the
                accent. The line says plainly what Planet does — a visitor who
                reads nothing else should still know what is being offered. */}
            <Reveal trigger="load" delay={80}>
              <h1 className="t-hero text-ink">
                <AccentedLine text={copy.headingLine1} />
                <AccentedLine text={copy.headingLine2} />
              </h1>
            </Reveal>

            <Reveal trigger="load" delay={190}>
              <div className="flex flex-wrap items-center gap-3">
                <Button href={copy.primaryCtaHref} size="lg" withArrow>
                  {copy.primaryCtaLabel}
                </Button>
                <Button href={copy.secondaryCtaHref} variant="outline-light" size="lg">
                  {copy.secondaryCtaLabel}
                </Button>
              </div>
            </Reveal>

            {/* Proof row — real client marks, overlapped so they read as a group */}
            <Reveal trigger="load" delay={260}>
              <div className="mt-2 flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-ink/10 pt-6">
                <ul className="flex items-center">
                  {proof.map((client, i) => (
                    <li
                      key={client.logo}
                      className={`relative grid h-11 w-11 place-items-center overflow-hidden rounded-full border border-white/80 shadow-[0_4px_14px_-6px_rgba(18,21,58,.3)] ${
                        client.cover ? "" : "bg-white p-2"
                      }`}
                      style={{ marginLeft: i === 0 ? 0 : "-0.7rem", zIndex: 5 - i }}
                      title={client.name}
                    >
                      {client.cover ? (
                        <Image
                          src={client.cover}
                          alt={`${client.name} brand cover`}
                          fill
                          sizes="44px"
                          className="object-cover"
                        />
                      ) : (
                        <Image
                          src={client.logo}
                          alt={`${client.name} logo`}
                          width={56}
                          height={28}
                          style={{ width: "auto", height: "auto" }}
                          className="max-h-5 max-w-full object-contain"
                        />
                      )}
                    </li>
                  ))}
                </ul>
                <span className="t-mono whitespace-nowrap text-ink/65">
                  {copy.proofLabel}
                </span>
              </div>
            </Reveal>
          </div>
        </GlassPanel>
      </div>
    </section>
  );
}
