import Link from "next/link";

export default function NotFound() {
  return (
    <section className="relative grid min-h-[90svh] place-items-center overflow-hidden">
      <div className="grid-bg pointer-events-none absolute inset-0 opacity-60" />
      <div className="wrap relative text-center">
        <p className="mono text-[var(--muted)]">404</p>
        <h1 className="display d-xl mx-auto mt-6 max-w-[16ch]">This page drifted out of orbit.</h1>
        <p className="lead mx-auto mt-6 max-w-md" dir="rtl">الصفحة دي خرجت من المدار.</p>
        <div className="mt-10 flex justify-center gap-3">
          <Link href="/en/" className="btn btn-primary">Home</Link>
          <Link href="/ar/" className="btn btn-ghost">الرئيسية</Link>
        </div>
      </div>
    </section>
  );
}
