import Link from "next/link";
import Image from "next/image";
import { ArrowUpRight } from "lucide-react";
import type { CaseStudy, Client } from "@/types";
import { getService } from "@/content/services";
import { clientHref } from "@/lib/client-links";
import { imagesForLogo } from "@/content/work-images";
import { cn } from "@/lib/utils";

/**
 * Client profile card.
 *
 * Follows the reference's profile-card anatomy: channel chips, a portrait
 * well, name, handle, short bio, then stat pills along the footer.
 *
 * The well shows the best real asset available, in order: the branded cover
 * Planet supplied, then a sample of the client's own campaign work, then their
 * logo on a light disc — light because several logo files carry opaque
 * backgrounds and would disappear on a dark one. Nothing is substituted or
 * generated when none of the three exists.
 *
 * Every card links: to a case study where one is published, otherwise to the
 * client's profile page. Cards without a case study still carry no invented
 * narrative — they say so and lead to the work itself.
 */
export function ClientCard({
  client,
  study,
}: {
  client: Client;
  /** Present only for clients with a published case study. */
  study?: CaseStudy;
}) {
  const linked = Boolean(study);
  // Best real asset available, in order. No fallback is generated.
  const sample = client.cover ? undefined : imagesForLogo(client.logo, 1)[0];

  const body = (
    <>
      {/* Channel chips */}
      <div className="flex items-center justify-center gap-2">
        {(study ? study.services.slice(0, 3) : ["—"]).map((entry, i) => (
          <span
            key={i}
            aria-hidden="true"
            className="grid h-7 w-7 place-items-center rounded-full border border-white/12 bg-white/5 font-mono text-[0.5625rem] text-text-dim"
          >
            {study ? String(i + 1).padStart(2, "0") : "·"}
          </span>
        ))}
      </div>

      {/* Portrait well.
          The supplied cover takes the slot where there is one. It is shown
          whole rather than cropped to the disc: these covers are logo-centred
          artwork, so a circular mask would cut the wordmark off. Clients whose
          cover has not arrived keep the logo disc. */}
      {client.cover ? (
        <span className="w-full max-w-[13rem] overflow-hidden rounded-[var(--radius-card)] border border-white/15 transition-transform duration-300 ease-[var(--ease-gravity)] group-hover:scale-[1.03]">
          <Image
            src={client.cover}
            alt={`${client.name} brand cover`}
            width={830}
            height={620}
            loading="lazy"
            sizes="(max-width: 640px) 60vw, 13rem"
            className="h-auto w-full object-cover"
          />
        </span>
      ) : sample ? (
        /* No cover yet — show a piece of the client's own campaign work.
           Cropped to the cover's 4:3 so every card's well is the same shape
           regardless of which asset filled it. */
        <span className="relative aspect-[830/620] w-full max-w-[13rem] overflow-hidden rounded-[var(--radius-card)] border border-white/15">
          <Image
            src={sample}
            alt={`${client.name} — campaign work by Planet`}
            fill
            loading="lazy"
            sizes="(max-width: 640px) 60vw, 13rem"
            className="object-cover transition-transform duration-500 ease-[var(--ease-gravity)] group-hover:scale-[1.04]"
          />
        </span>
      ) : (
        /* Neither a cover nor any supplied work — fall back to the mark.
           The disc sits inside a frame the same size as the image well above,
           so a card with no imagery still lines its name and body up with the
           cards beside it in the row. */
        <span className="grid aspect-[830/620] w-full max-w-[13rem] place-items-center">
          <span className="grid h-20 w-20 place-items-center rounded-full border border-white/15 bg-white/92 p-4 transition-transform duration-300 ease-[var(--ease-gravity)] group-hover:scale-[1.04]">
            <Image
              src={client.logo}
              alt={`${client.name} logo`}
              width={96}
              height={48}
              loading="lazy"
              style={{ width: "auto", height: "auto" }}
              className="max-h-9 max-w-full object-contain"
            />
          </span>
        </span>
      )}

      <div className="flex flex-col gap-1">
        <h3 className="text-body font-semibold text-white">{client.name}</h3>
        <p className="t-mono text-signal">
          {study ? study.industry : "Client"}
        </p>
      </div>

      <p className="min-h-[3.5rem] max-w-[32ch] text-body-sm leading-relaxed text-text-dim">
        {study ? study.summary : "Working relationship — case study not yet published."}
      </p>

      {/* Stat pills */}
      <div className="mt-auto flex w-full flex-wrap items-center justify-center gap-2 border-t border-white/8 pt-5">
        {study ? (
          <>
            {study.services.slice(0, 2).map((slug) => {
              const service = getService(slug);
              if (!service) return null;
              return (
                <span
                  key={slug}
                  className="rounded-full border border-white/12 bg-white/5 px-3 py-1.5 text-[0.6875rem] text-text-dim"
                >
                  {service.title}
                </span>
              );
            })}
            <span className="rounded-full border border-white/12 bg-white/5 px-3 py-1.5 text-[0.6875rem] text-text-dim">
              {study.year}
            </span>
          </>
        ) : (
          <span className="rounded-full border border-white/12 bg-white/5 px-3 py-1.5 text-[0.6875rem] text-text-dim">
            Client
          </span>
        )}
      </div>

      <span className="t-mono inline-flex items-center gap-1.5 text-signal transition-colors duration-200 group-hover:text-ionosphere">
        {linked ? "View case study" : "View profile"}
        <ArrowUpRight
          size={12}
          strokeWidth={2}
          aria-hidden="true"
          className="transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
        />
      </span>
    </>
  );

  const shared = cn(
    "group flex h-full flex-col items-center gap-4 rounded-[var(--radius-glass-sm)] border p-7 text-center transition-all duration-300 ease-[var(--ease-gravity)] sm:rounded-[var(--radius-glass)]",
    "backdrop-blur-xl hover:-translate-y-1 hover:border-signal/40 hover:bg-white/[0.08] hover:shadow-[0_30px_70px_-30px_rgba(0,0,0,.9)]",
    linked ? "border-white/12 bg-white/[0.05]" : "border-white/8 bg-white/[0.03]",
  );

  // Every client is reachable: a case study when one exists, otherwise the
  // client's own profile page.
  return (
    <Link href={clientHref(client.logo)} className={shared}>
      {body}
    </Link>
  );
}
