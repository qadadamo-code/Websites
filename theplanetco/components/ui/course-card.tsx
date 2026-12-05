import Image from "next/image";
import { Clock, SignalHigh } from "lucide-react";
import type { Course } from "@/content/courses";
import { cn } from "@/lib/utils";

const statusLabel: Record<Course["status"], string> = {
  "coming-soon": "Coming soon",
  "in-development": "In development",
  open: "Open for enrolment",
};

/**
 * Course card.
 *
 * Every card carries its status badge, because the platform is not live: a
 * course card that looks purchasable when nothing can be bought is the one
 * mistake this section cannot make.
 *
 * Not a link — there is no course page to open yet. The section's interest
 * form is the only action, which keeps the promise honest.
 */
export function CourseCard({ course }: { course: Course }) {
  return (
    <article className="group flex h-full flex-col overflow-hidden rounded-[var(--radius-glass-sm)] border border-white/10 bg-white/[0.04] backdrop-blur-xl transition-all duration-300 ease-[var(--ease-gravity)] hover:-translate-y-1 hover:border-signal/40 hover:bg-white/[0.07] sm:rounded-[var(--radius-glass)]">
      <div className="relative aspect-[16/10] overflow-hidden bg-deep-space">
        {course.image && (
          <Image
            src={course.image}
            alt=""
            fill
            sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
            loading="lazy"
            className="object-cover opacity-70 transition-transform duration-500 ease-[var(--ease-gravity)] group-hover:scale-[1.04]"
          />
        )}
        <span
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-void via-void/45 to-transparent"
        />

        <span className="absolute left-4 top-4 rounded-full border border-white/20 bg-void/70 px-3 py-1 font-mono text-[0.625rem] uppercase tracking-[0.14em] text-ionosphere backdrop-blur">
          {course.category}
        </span>

        <span
          className={cn(
            "absolute right-4 top-4 rounded-full border px-3 py-1 font-mono text-[0.625rem] uppercase tracking-[0.14em] backdrop-blur",
            "border-solar/50 bg-solar/10 text-solar",
          )}
        >
          {statusLabel[course.status]}
        </span>
      </div>

      <div className="flex flex-1 flex-col gap-3 p-6">
        <h3 className="t-h3 text-[1.0625rem] text-white">{course.title}</h3>

        <p className="flex-1 text-body-sm leading-relaxed text-text-dim">
          {course.description}
        </p>

        <dl className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-white/8 pt-4">
          <div className="flex items-center gap-2">
            <dt className="sr-only">Level</dt>
            <SignalHigh size={13} strokeWidth={1.5} aria-hidden="true" className="text-signal" />
            <dd className="t-mono text-text-dim">{course.level}</dd>
          </div>
          <div className="flex items-center gap-2">
            <dt className="sr-only">Expected duration</dt>
            <Clock size={13} strokeWidth={1.5} aria-hidden="true" className="text-signal" />
            <dd className="t-mono text-text-dim">{course.duration}</dd>
          </div>
        </dl>
      </div>
    </article>
  );
}
