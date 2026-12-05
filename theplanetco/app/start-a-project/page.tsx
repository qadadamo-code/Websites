import { Clock, Mail, ShieldCheck } from "lucide-react";
import { site } from "@/content/site";
import { buildMetadata } from "@/lib/seo";
import { PageHero } from "@/components/sections/page-hero";
import { ProjectForm } from "@/components/sections/project-form";
import { Reveal } from "@/components/animations/reveal";

export const metadata = buildMetadata({
  title: "Start a Project",
  description:
    "Tell Planet what you're building. A short brief is enough to start — we reply within two working days with a point of view, not a template.",
  path: "/start-a-project",
});

const assurances = [
  {
    icon: Clock,
    title: "Two working days",
    body: "A real reply from the person who would run your project — not an auto-responder.",
  },
  {
    icon: ShieldCheck,
    title: "Your details stay here",
    body: "We don't sell, share or add you to a list you didn't ask for.",
  },
  {
    icon: Mail,
    title: "Prefer email?",
    body: site.contact.email,
  },
];

export default function StartAProjectPage() {
  return (
    <>
      <PageHero
        eyebrow="Start a project"
        title={
          <>
            Tell us what you&rsquo;re{" "}
            <span className="t-gradient-word">building.</span>
          </>
        }
        personality="let's begin"
        description="Three short steps, and none of it commits you to anything. It simply means we already understand your situation when we first speak."
        crumbs={[
          { name: "Home", path: "/" },
          { name: "Start a Project", path: "/start-a-project" },
        ]}
      />

      <section className="surface-deep grain relative overflow-hidden py-16 sm:py-20">
        <div className="relative z-10 mx-auto grid max-w-[var(--container-wide)] gap-10 px-5 sm:px-8 lg:grid-cols-[1.4fr_0.6fr] lg:gap-14">
          <ProjectForm />

          <aside className="flex flex-col gap-4 lg:sticky lg:top-28 lg:self-start">
            {assurances.map((item, i) => (
              <Reveal key={item.title} delay={i * 70}>
                <div className="glass glass-sheen flex flex-col gap-2.5 p-6">
                  <span className="grid h-10 w-10 place-items-center rounded-full border border-[var(--line)] text-signal">
                    <item.icon size={17} strokeWidth={1.5} aria-hidden="true" />
                  </span>
                  <h2 className="t-h3 text-[0.9375rem] text-white">{item.title}</h2>
                  <p className="text-body-sm leading-relaxed text-text-dim">{item.body}</p>
                </div>
              </Reveal>
            ))}

            <Reveal delay={240}>
              <div className="rounded-[var(--radius-card)] border border-dashed border-[var(--line)] p-6">
                <p className="t-mono mb-2 text-signal">Not ready for a brief?</p>
                <p className="text-body-sm leading-relaxed text-text-dim">
                  Send a one-line question to{" "}
                  <a
                    href={`mailto:${site.contact.email}`}
                    className="text-white underline underline-offset-4"
                  >
                    {site.contact.email}
                  </a>
                  . We answer those too.
                </p>
              </div>
            </Reveal>
          </aside>
        </div>
      </section>
    </>
  );
}
