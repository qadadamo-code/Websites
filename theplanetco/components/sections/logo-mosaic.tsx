import Image from "next/image";
import Link from "next/link";
import { clients } from "@/content/clients";
import { cn } from "@/lib/utils";
import { clientHref } from "@/lib/client-links";

/**
 * Full-bleed staggered client mosaic.
 *
 * Takes the reference's offset multi-row image grid, but fills it with the real
 * client logos rather than stock photography — Planet has no shot library, and
 * introducing stock would misrepresent the work.
 *
 * Rows run edge to edge and counter-scroll, each offset so the tile seams never
 * line up vertically.
 *
 * Tiles are light rather than dark: several client files ship with opaque
 * backgrounds, so knocking the logos to white silhouettes turned those tiles
 * into blank rectangles. Lit panels against a dark ground also match the
 * reference's rhythm more closely.
 */
const rowConfig = [
  { anim: "anim-marquee", offset: "-translate-x-8", reverse: false },
  { anim: "anim-marquee-slow", offset: "translate-x-6", reverse: true },
  { anim: "anim-marquee", offset: "-translate-x-16", reverse: false },
];

export function LogoMosaic() {
  const perRow = Math.ceil(clients.length / 3);
  const rows = [
    clients.slice(0, perRow),
    clients.slice(perRow, perRow * 2),
    clients.slice(perRow * 2),
  ];

  return (
    <section
      className="surface-void relative overflow-hidden py-14 sm:py-20"
      aria-label="Selected clients"
    >
      <div className="marquee-mask flex flex-col gap-3 sm:gap-4">
        {rows.map((row, rowIndex) => {
          const cfg = rowConfig[rowIndex];
          return (
            <div key={rowIndex} className={cn("flex w-max", cfg.offset)}>
              {[0, 1].map((copy) => (
                <ul
                  key={copy}
                  aria-hidden={copy === 1 ? "true" : undefined}
                  className={cn("flex w-max shrink-0 items-center gap-3 pr-3 sm:gap-4 sm:pr-4", cfg.anim)}
                  style={cfg.reverse ? { animationDirection: "reverse" } : undefined}
                >
                  {row.map((client) => (
                    <li key={client.name} className="shrink-0">
                      {/* The duplicated marquee copy is hidden from assistive
                          tech and must not be reachable by keyboard either. */}
                      {client.cover ? (
                        /* Cover tiles take the artwork's own 4:3 width at the
                           row height, rather than being cropped into the 3:2
                           logo tile. See the note in `logo-wall`. */
                        <Link
                          href={clientHref(client.logo)}
                          tabIndex={copy === 1 ? -1 : undefined}
                          aria-label={`${client.name} — view profile`}
                          className="group block h-24 overflow-hidden rounded-[var(--radius-card)] border border-white/10 transition-all duration-300 hover:border-signal/40 sm:h-28"
                        >
                          <Image
                            src={client.cover}
                            alt={`${client.name} brand cover`}
                            width={830}
                            height={620}
                            loading="lazy"
                            className="h-full w-auto max-w-none object-cover opacity-75 grayscale transition-all duration-300 group-hover:opacity-100 group-hover:grayscale-0"
                          />
                        </Link>
                      ) : (
                        <Link
                          href={clientHref(client.logo)}
                          tabIndex={copy === 1 ? -1 : undefined}
                          aria-label={`${client.name} — view profile`}
                          className="group grid h-24 w-36 place-items-center rounded-[var(--radius-card)] border border-white/10 bg-white/90 px-5 transition-all duration-300 hover:border-signal/40 hover:bg-white sm:h-28 sm:w-44"
                        >
                          <Image
                            src={client.logo}
                            alt={`${client.name} logo`}
                            width={132}
                            height={44}
                            loading="lazy"
                            style={{ width: "auto", height: "auto" }}
                            className="max-h-10 max-w-full object-contain opacity-75 grayscale transition-all duration-300 group-hover:opacity-100 group-hover:grayscale-0"
                          />
                        </Link>
                      )}
                    </li>
                  ))}
                </ul>
              ))}
            </div>
          );
        })}
      </div>
    </section>
  );
}
