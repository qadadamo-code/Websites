"use client";
import { BP as BASE } from "@/lib/asset";

/* Nano Banana 2 visualisations of real Planet client work placed in the world.
   The row starts from the active theme's own image, so each theme opens on a different one. */

import { useEffect, useState } from "react";
import type { Lang } from "@/content/v2/types";

const ITEMS: [string, string][] = [
  ["Westeros", "بيلبورد على الطريق"], ["Uber Energy", "محطة باص بالليل"], ["Harmony Station", "الموقع على اللابتوب"], ["Westeros", "منشور على الموبايل"],
  ["Wakeelak · Qidra · Al-Jamala", "شاشات في المول"], ["Planet", "علامتنا كمجسّم"], ["Naama Bay · Tadawa", "موقع وتطبيق على الطاولة"], ["8one", "يوم تصوير"],
  ["Mavi Realty", "بوستر في المترو"], ["Uber Energy", "حملة سوشيال كاملة"], ["Wakeelak", "شاشة لوبي"], ["Planet", "الاستوديو بالليل"],
  ["Wakeelak", "إعلان في المطار"], ["Al-Jamala", "واجهة المطعم"], ["Tadawa", "التطبيق في العيادة"], ["Uber Energy", "واجهة مبنى كاملة"],
  ["Westeros", "صفحة مجلة"], ["8one", "التغليف"], ["Naama Bay", "الموقع على الشاشة"], ["Planet", "الهوية المطبوعة"],
  ["Planet", "لوحة الأفكار"], ["Uber Energy", "غرفة المونتاج"], ["Mavi Realty", "معرض المبيعات"], ["Qidra", "تصوير الأكل"],
];
const EN = ["Roadside billboard", "Bus stop at night", "Website on a laptop", "Post on a phone", "Mall screens", "Our mark as a sculpture", "Site and app on the table", "Shoot day", "Metro poster", "Full social campaign", "Lobby screen", "The studio at night", "Airport lightbox", "Restaurant storefront", "The app at the clinic", "Building wrap", "Magazine spread", "Packaging", "The site on screen", "Printed identity", "Idea board", "Edit suite", "Sales gallery", "Food shoot"];

export function Imagined({ lang }: { lang: Lang }) {
  const [start, setStart] = useState(0);
  useEffect(() => {
    const s = (window as unknown as { __skin?: { img?: number } }).__skin;
    if (s && typeof s.img === "number") setStart((s.img + 1) % ITEMS.length);
  }, []);
  const order = ITEMS.map((_, i) => (i + start) % ITEMS.length);
  const ar = lang === "ar";
  return (
    <div className="mt-14 overflow-hidden" dir="ltr">
      <div className="hx-row flex w-max gap-5" style={{ animationDuration: "160s" }}>
        {[...order, ...order].map((i, k) => (
          <figure key={k} className="group relative w-[min(78vw,520px)] shrink-0 overflow-hidden rounded-[24px] border border-[var(--line)]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`${BASE}/v4/img/m${String(i).padStart(2, "0")}.webp`} alt={`${ITEMS[i][0]} — ${ar ? ITEMS[i][1] : EN[i]}`} loading="lazy" className="aspect-[16/9] w-full object-cover transition-transform duration-[1.6s] group-hover:scale-105" />
            <figcaption className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 bg-gradient-to-t from-black/75 to-transparent px-5 pb-4 pt-14 text-white" dir={ar ? "rtl" : "ltr"}>
              <span className="text-sm font-semibold">{ITEMS[i][0]}</span>
              <span className="text-xs opacity-80">{ar ? ITEMS[i][1] : EN[i]}</span>
            </figcaption>
          </figure>
        ))}
      </div>
    </div>
  );
}
