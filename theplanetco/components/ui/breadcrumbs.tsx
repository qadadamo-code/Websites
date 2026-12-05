import Link from "next/link";
import { cn } from "@/lib/utils";

export interface Crumb {
  name: string;
  path: string;
}

export function Breadcrumbs({
  items,
  tone = "dark",
}: {
  items: Crumb[];
  tone?: "dark" | "light";
}) {
  return (
    <nav aria-label="Breadcrumb">
      <ol className="flex flex-wrap items-center gap-2">
        {items.map((item, i) => {
          const isLast = i === items.length - 1;
          return (
            <li key={item.path} className="flex items-center gap-2">
              {isLast ? (
                <span
                  aria-current="page"
                  className={cn("t-mono", tone === "dark" ? "text-text-dim" : "text-ink/65")}
                >
                  {item.name}
                </span>
              ) : (
                <Link
                  href={item.path}
                  className={cn(
                    "t-mono transition-colors duration-200",
                    tone === "dark"
                      ? "text-text-dim hover:text-white"
                      : "text-ink/65 hover:text-signal",
                  )}
                >
                  {item.name}
                </Link>
              )}
              {!isLast && (
                <span aria-hidden="true" className="text-[0.625rem] text-nebula">
                  /
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
