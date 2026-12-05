import type { Metadata } from "next";
import { LoginForm } from "./login-form";

export const metadata: Metadata = {
  title: "Sign in — Planet admin",
  // The admin area must never be indexed.
  robots: { index: false, follow: false },
};

export default async function AdminLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const { next } = await searchParams;

  return (
    <main className="grid min-h-screen place-items-center bg-slate-950 px-4">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <p className="text-sm font-semibold tracking-[0.2em] text-slate-500">PLANET</p>
          <h1 className="mt-2 text-xl font-semibold text-white">Admin sign in</h1>
        </div>
        <LoginForm next={next} />
      </div>
    </main>
  );
}
