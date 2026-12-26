/* Planet themes: one design system (v2), many looks. A theme changes the hero, palette,
   typography, background effect, buttons, corners, loader and motion; content never changes.
   Picked before paint by the boot script in app/(site)/[lang]/layout.tsx. */

export type HeroKind = "stack" | "film" | "wall" | "browser" | "mockup" | "type" | "reel" | "orbit" | "bento" | "marquee" | "zoom" | "systems" | "ui" | "steps" | "mascot" | "hud";
export type MgKind = "neon" | "editorial" | "mascot" | "hud";
export type Pal = { bg: string; bg2: string; bg3: string; fg: string; fg2: string; muted: string; mint: string; ink: string; glow: string; glow2: string; dark: boolean };

export type Skin = {
  id: string;
  ar: string;
  en: string;
  hero: HeroKind;
  hl?: "bl" | "center" | "panel" | "split"; // headline placement for media heroes
  img?: number; // NB2 mockup index (a/img/mNN)
  vid?: number; // Muse 2 video index (a/vid/vNN)
  night: Pal;
  day: Pal;
  mode: "night" | "day"; // default mode
  fl: string; // Latin display font
  fa: string; // Arabic display font
  fx: "grid" | "dots" | "noise" | "aurora" | "lines" | "none";
  btn: "pill" | "square" | "soft";
  r: number; // corner scale (1 = v2)
  loader: "curtain" | "count" | "draw" | "split" | "none";
  motion: "expo" | "soft" | "snap";
  case?: "upper" | "none";
  mg?: MgKind; // motion-graphics family (UI cards, keyword chips, diagrams), after the reference reels
};

const N = (bg: string, bg2: string, bg3: string, mint = "#92c5b4", glow = "rgba(146,197,180,.18)", glow2 = "rgba(57,134,211,.16)", fg = "#eef2f6", fg2 = "#c3cad6", muted = "#8a94a7"): Pal => ({ bg, bg2, bg3, fg, fg2, muted, mint, ink: mint, glow, glow2, dark: true });
const D = (bg: string, bg2: string, bg3: string, ink = "#2c7a63", mint = "#92c5b4", fg = "#0b1220", fg2 = "#2a3445", muted = "#5d6676", glow = "rgba(146,197,180,.35)", glow2 = "rgba(20,54,89,.1)"): Pal => ({ bg, bg2, bg3, fg, fg2, muted, mint, ink, glow, glow2, dark: false });

// Night palettes
const ink = N("#05070d", "#0a0e18", "#10162a");
const navy = N("#071526", "#0b1d33", "#112844", "#92c5b4", "rgba(146,197,180,.22)", "rgba(57,134,211,.25)", "#eef4fa", "#c4d3e3", "#8aa0b8");
const coal = N("#0b0b0c", "#141416", "#1c1c20", "#92c5b4", "rgba(146,197,180,.14)", "rgba(255,255,255,.05)", "#f2f2f0", "#cfcfca", "#8c8c88");
const ember = N("#0d0806", "#17100c", "#211812", "#a9d4c4", "rgba(255,138,76,.16)", "rgba(146,197,180,.12)", "#f6efe8", "#dccfc2", "#9c8f84");
const crimson = N("#0a0608", "#140b0e", "#1d1014", "#92c5b4", "rgba(220,38,38,.18)", "rgba(146,197,180,.12)", "#f5eef0", "#d8c8cc", "#9a878c");
const deep = N("#03100d", "#071a16", "#0c241f", "#9fe0c8", "rgba(146,197,180,.28)", "rgba(20,54,89,.35)", "#eaf6f1", "#c2dcd3", "#7fa397");
const slate = N("#0e1116", "#161a21", "#1e232c", "#92c5b4", "rgba(146,197,180,.15)", "rgba(120,140,170,.14)", "#eef1f5", "#c9cfd8", "#8a93a1");
const indigo = N("#0b0a1d", "#121030", "#1a1742", "#3ee6c4", "rgba(139,123,255,.22)", "rgba(62,230,196,.14)", "#f1f0fb", "#cbc8e6", "#8e8aae");
const violet = N("#0a0912", "#12101e", "#1a172b", "#92c5b4", "rgba(146,197,180,.18)", "rgba(124,92,255,.18)", "#f1f0f7", "#cdcadf", "#8f8aa6");
// Day palettes
const paper = D("#f4f5f0", "#eceee7", "#e2e6de");
const cream = D("#f6f1e8", "#efe7da", "#e6dccb", "#2c6b58", "#92c5b4", "#1b1712", "#3a332a", "#7a6f62");
const mintd = D("#e8f3ee", "#dcebe4", "#cfe2d9", "#1f6b55", "#2f8f73", "#0b1f19", "#22392f", "#5c7a6e");
const white = D("#ffffff", "#f4f6f8", "#e9edf1", "#143659", "#92c5b4", "#0b1220", "#2a3445", "#677286");
const sand = D("#efe9df", "#e6ddcf", "#dbcfbd", "#5a4a2f", "#92c5b4", "#221c12", "#43392a", "#7d7060");
const ice = D("#eef3f8", "#e3eaf2", "#d6e0eb", "#143659", "#5aa58c", "#0a1a2c", "#25384e", "#62758a");
const lilac = D("#f4f1fc", "#ece7fa", "#e1d9f6", "#5b3fd6", "#92c5b4", "#14112a", "#353052", "#6e6990", "rgba(139,123,255,.25)", "rgba(91,63,214,.1)");
const stone = D("#ecebe7", "#e2e0da", "#d6d3cb", "#2c7a63", "#92c5b4", "#141414", "#333330", "#6f6d66");

const S = (id: string, ar: string, en: string, hero: HeroKind, o: Partial<Skin>): Skin => ({
  id, ar, en, hero, night: ink, day: paper, mode: "night", fl: "Armstrong", fa: "Alexandria", fx: "grid", btn: "pill", r: 1, loader: "curtain", motion: "expo", ...o,
});

export const SKINS: Skin[] = [
  S("orbit", "المدار", "Orbit", "stack", {}),
  S("billboard", "البيلبورد", "Billboard", "film", { img: 0, vid: 0, hl: "bl", fl: "Anton", fa: "Lalezar", fx: "noise", btn: "square", r: 0.3, loader: "count", case: "upper", night: coal }),
  S("dragon", "التنين", "Dragon", "film", { img: 1, vid: 1, hl: "split", fl: "Bebas Neue", fa: "Changa", fx: "noise", night: crimson, loader: "split", motion: "snap", case: "upper" }),
  S("atelier", "الأتيليه", "Atelier", "mockup", { img: 2, vid: 2, mode: "day", day: cream, night: ember, fl: "Syne", fa: "Readex Pro", fx: "none", btn: "soft", r: 1.3, loader: "draw", motion: "soft" }),
  S("feed", "الفيد", "Feed", "reel", { fl: "Space Grotesk", fa: "Cairo", fx: "dots", night: violet, loader: "count" }),
  S("atrium", "الأتريوم", "Atrium", "zoom", { img: 4, vid: 4, fl: "Sora", fa: "Noto Kufi Arabic", fx: "aurora", night: navy, loader: "curtain" }),
  S("glass", "الزجاج", "Glass", "orbit", { img: 5, vid: 5, fl: "Unbounded", fa: "Reem Kufi", fx: "aurora", night: navy, day: ice, loader: "draw", motion: "soft" }),
  S("boardroom", "الاجتماع", "Boardroom", "mockup", { img: 6, vid: 6, mode: "day", day: paper, fl: "Manrope", fa: "Tajawal", fx: "lines", btn: "soft", r: 1.2, loader: "split" }),
  S("onset", "التصوير", "On Set", "film", { img: 7, vid: 7, hl: "panel", night: ember, fl: "Big Shoulders Display", fa: "Changa", fx: "noise", btn: "square", r: 0.5, loader: "count", case: "upper" }),
  S("metro", "المترو", "Metro", "film", { img: 8, vid: 8, hl: "center", night: slate, fl: "Inter Tight", fa: "Rubik", fx: "none", loader: "split", motion: "snap" }),
  S("bento", "البينتو", "Bento", "bento", { img: 7, vid: 7, fl: "Space Grotesk", fa: "IBM Plex Sans Arabic", fx: "dots", r: 1.2, loader: "count" }),
  S("lobby", "اللوبي", "Lobby", "mockup", { img: 10, vid: 10, night: slate, fl: "Outfit", fa: "Almarai", fx: "lines", btn: "soft", loader: "curtain", motion: "soft" }),
  S("neon", "النيون", "Neon", "type", { img: 11, vid: 11, night: deep, fl: "Unbounded", fa: "Lalezar", fx: "grid", loader: "draw", case: "upper" }),
  S("wall", "الجدار", "Wall", "wall", { night: ink, fl: "Armstrong", fa: "Alexandria", fx: "none", loader: "count" }),
  S("browser", "المتصفح", "Browser", "browser", { mode: "day", day: white, fl: "Inter Tight", fa: "Readex Pro", fx: "grid", btn: "soft", loader: "split", motion: "soft" }),
  S("marquee", "الشريط", "Marquee", "marquee", { mode: "day", day: mintd, night: deep, fl: "Bricolage Grotesque", fa: "Kufam", fx: "none", loader: "curtain", case: "upper" }),
  S("systems", "الأنظمة", "Systems", "systems", { night: navy, fl: "Space Grotesk", fa: "Noto Kufi Arabic", fx: "grid", btn: "square", r: 0.6, loader: "count", motion: "snap" }),
  S("arrivals", "الوصول", "Arrivals", "zoom", { img: 12, night: slate, fl: "Sora", fa: "Cairo", fx: "none", loader: "split" }),
  S("street", "الشارع", "Street", "film", { img: 13, hl: "bl", night: ember, fl: "Anton", fa: "Lalezar", fx: "noise", btn: "square", r: 0.4, loader: "count", case: "upper" }),
  S("clinic", "العيادة", "Clinic", "mockup", { img: 14, mode: "day", day: ice, fl: "Manrope", fa: "Tajawal", fx: "none", btn: "soft", r: 1.4, loader: "draw", motion: "soft" }),
  S("downtown", "وسط البلد", "Downtown", "zoom", { img: 15, night: coal, fl: "Bebas Neue", fa: "Changa", fx: "noise", loader: "curtain", case: "upper" }),
  S("print", "المطبوعة", "Print", "mockup", { img: 16, mode: "day", day: stone, fl: "Syne", fa: "Rubik", fx: "lines", btn: "square", r: 0.4, loader: "split" }),
  S("package", "التغليف", "Packaging", "bento", { img: 17, mode: "day", day: sand, fl: "Bricolage Grotesque", fa: "Readex Pro", fx: "none", btn: "soft", r: 1.3, loader: "count" }),
  S("garden", "الحديقة", "Garden", "browser", { img: 18, mode: "day", day: mintd, fl: "Outfit", fa: "Almarai", fx: "dots", loader: "draw", motion: "soft" }),
  S("identity", "الهوية", "Identity", "mockup", { img: 19, mode: "day", day: paper, fl: "Unbounded", fa: "Reem Kufi", fx: "none", btn: "soft", r: 1.1, loader: "draw" }),
  S("pinboard", "اللوحة", "Pinboard", "wall", { img: 20, mode: "day", day: sand, fl: "Space Grotesk", fa: "Kufam", fx: "none", loader: "split" }),
  S("cut", "المونتاج", "The Cut", "type", { img: 21, vid: 9, night: crimson, fl: "Anton", fa: "Lalezar", fx: "noise", btn: "square", r: 0.3, loader: "count", case: "upper", motion: "snap" }),
  S("gallery", "المعرض", "Gallery", "zoom", { img: 22, night: ember, fl: "Syne", fa: "Readex Pro", fx: "none", btn: "soft", loader: "curtain", motion: "soft" }),
  S("kitchen", "المطبخ", "Kitchen", "film", { img: 23, hl: "panel", night: ember, fl: "Big Shoulders Display", fa: "Changa", fx: "noise", loader: "split" }),
  S("phones", "الشاشات", "Screens", "film", { img: 9, vid: 9, hl: "center", night: navy, fl: "Space Grotesk", fa: "Cairo", fx: "dots", loader: "count" }),
  S("cafe", "القهوة", "Café", "film", { img: 3, vid: 3, hl: "panel", night: ember, fl: "Sora", fa: "Tajawal", fx: "none", btn: "soft", r: 1.2, loader: "draw", motion: "soft" }),
  S("studio", "الاستوديو", "Studio", "film", { img: 11, vid: 11, hl: "bl", night: deep, fl: "Armstrong", fa: "Alexandria", fx: "grid", loader: "curtain" }),
  S("desk", "المكتب", "Desk", "film", { img: 2, vid: 2, hl: "split", night: coal, fl: "Inter Tight", fa: "Noto Kufi Arabic", fx: "none", loader: "split", motion: "soft" }),
  S("table", "الطاولة", "Table", "zoom", { img: 6, vid: 6, night: slate, fl: "Manrope", fa: "Rubik", fx: "lines", loader: "count" }),
  S("mall", "المول", "Mall", "film", { img: 4, vid: 4, hl: "center", night: violet, fl: "Unbounded", fa: "Lalezar", fx: "aurora", loader: "draw", case: "upper" }),
  S("sculpt", "المجسّم", "Sculpt", "film", { img: 5, vid: 5, hl: "split", night: navy, fl: "Syne", fa: "Reem Kufi", fx: "aurora", btn: "soft", loader: "curtain", motion: "soft" }),
  S("tower", "البرج", "Tower", "film", { img: 10, vid: 10, hl: "bl", night: coal, fl: "Outfit", fa: "Almarai", fx: "lines", btn: "square", r: 0.5, loader: "split" }),
  S("ticker", "التيكر", "Ticker", "marquee", { night: crimson, fl: "Anton", fa: "Lalezar", fx: "noise", btn: "square", r: 0.3, loader: "count", case: "upper", motion: "snap" }),
  S("stories", "الستوريز", "Stories", "reel", { mode: "day", day: cream, night: ember, fl: "Bricolage Grotesque", fa: "Changa", fx: "none", btn: "soft", r: 1.3, loader: "draw", motion: "soft" }),
  S("mosaic", "الفسيفساء", "Mosaic", "wall", { mode: "day", day: white, fl: "Inter Tight", fa: "Readex Pro", fx: "none", loader: "curtain" }),
  S("night-web", "الويب ليلاً", "Night Web", "browser", { night: violet, fl: "Space Grotesk", fa: "Noto Kufi Arabic", fx: "grid", loader: "count" }),
  S("planet", "الكوكب", "Planet", "orbit", { img: 5, vid: 5, mode: "day", day: paper, night: deep, fl: "Armstrong", fa: "Alexandria", fx: "dots", loader: "draw" }),
  // Motion-graphics families, after the reels Mohammed sent (2026-12-26): neon UI cards, numbered editorial steps, 3D mascot, game HUD.
  S("command", "غرفة التحكم", "Command", "ui", { mg: "neon", night: indigo, fx: "grid", loader: "count", motion: "snap" }),
  S("pipeline", "المخطط", "Pipeline", "ui", { mg: "neon", night: navy, fx: "dots", loader: "draw" }),
  S("lesson", "الدرس", "Lesson", "steps", { mg: "editorial", mode: "day", day: lilac, night: indigo, fx: "none", btn: "soft", r: 1.3, loader: "split", motion: "soft" }),
  S("checklist", "القائمة", "Checklist", "steps", { mg: "editorial", mode: "day", day: white, night: slate, fx: "dots", btn: "soft", r: 1.2, loader: "count" }),
  S("planeto", "بلانيتو", "Planeto", "mascot", { mg: "mascot", night: indigo, fx: "aurora", loader: "draw", motion: "soft" }),
  S("buddy", "الرفيق", "Buddy", "mascot", { mg: "mascot", mode: "day", day: lilac, night: navy, fx: "none", btn: "soft", r: 1.3, loader: "curtain", motion: "soft" }),
  S("race", "السباق", "Race", "hud", { mg: "hud", img: 1, vid: 1, night: coal, fx: "noise", btn: "square", r: 0.5, loader: "count", motion: "snap" }),
  S("arcade", "الأركيد", "Arcade", "hud", { mg: "hud", img: 9, vid: 9, night: violet, fx: "grid", btn: "square", r: 0.6, loader: "split", motion: "snap" }),
];

export const FONT_URL: Record<string, string> = {
  Anton: "Anton", "Bebas Neue": "Bebas+Neue", Syne: "Syne:wght@600;700;800", "Space Grotesk": "Space+Grotesk:wght@500;600;700", Sora: "Sora:wght@500;600;700;800",
  Unbounded: "Unbounded:wght@500;600;700;800", Manrope: "Manrope:wght@500;600;700;800", "Big Shoulders Display": "Big+Shoulders+Display:wght@700;800;900", "Inter Tight": "Inter+Tight:wght@500;600;700;800",
  Outfit: "Outfit:wght@500;600;700;800", "Bricolage Grotesque": "Bricolage+Grotesque:opsz,wght@12..96,600;12..96,700;12..96,800",
  Lalezar: "Lalezar", Changa: "Changa:wght@500;600;700;800", "Readex Pro": "Readex+Pro:wght@500;600;700", Cairo: "Cairo:wght@600;700;800;900", "Noto Kufi Arabic": "Noto+Kufi+Arabic:wght@600;700;800",
  "Reem Kufi": "Reem+Kufi:wght@500;600;700", Tajawal: "Tajawal:wght@500;700;800", Rubik: "Rubik:wght@500;600;700;800", Almarai: "Almarai:wght@700;800", Kufam: "Kufam:wght@600;700;800",
};
