"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { Field } from "@/lib/cms/schema";
import { UploadButton } from "./upload-button";
import type { AssetSummary } from "./media-types";

type L = { en: string; ar: string };
type Data = Record<string, unknown>;

const inputCls = "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20";

function asL(v: unknown): L {
  if (v && typeof v === "object" && "en" in (v as object)) return { en: String((v as L).en ?? ""), ar: String((v as L).ar ?? "") };
  return { en: typeof v === "string" ? v : "", ar: "" };
}

function Library({ onPick, onClose }: { onPick: (url: string) => void; onClose: () => void }) {
  const [assets, setAssets] = useState<AssetSummary[] | null>(null);
  if (assets === null) {
    fetch("/api/admin/media/list")
      .then((r) => r.json())
      .then((j) => setAssets(j.assets ?? []))
      .catch(() => setAssets([]));
  }
  return (
    <div className="mt-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-xs font-medium text-slate-500">Media library</span>
        <button type="button" onClick={onClose} className="text-xs text-slate-500 hover:text-slate-900">
          Close
        </button>
      </div>
      {assets === null ? (
        <p className="text-xs text-slate-400">Loading…</p>
      ) : assets.length === 0 ? (
        <p className="text-xs text-slate-400">No uploads yet.</p>
      ) : (
        <div className="grid max-h-64 grid-cols-6 gap-2 overflow-auto">
          {assets.map((a) => (
            <button key={a.id} type="button" onClick={() => onPick(a.url)} className="aspect-square overflow-hidden rounded-md border border-slate-200 bg-white hover:ring-2 hover:ring-teal-500">
              {a.mimeType.startsWith("video/") ? <video src={a.url} className="h-full w-full object-cover" muted /> : <img src={a.url} alt="" className="h-full w-full object-cover" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function ImageInput({ value, onChange, dark }: { value: string; onChange: (v: string) => void; dark?: boolean }) {
  const [lib, setLib] = useState(false);
  return (
    <div>
      <div className="flex items-start gap-3">
        <div className={`grid h-20 w-28 shrink-0 place-items-center overflow-hidden rounded-lg border border-slate-200 ${dark ? "bg-slate-900" : "bg-slate-100"}`}>
          {value ? /\.mp4|\.webm/i.test(value) ? <video src={value} className="h-full w-full object-cover" muted /> : <img src={value} alt="" className="h-full w-full object-contain" /> : <span className="text-[10px] text-slate-400">None</span>}
        </div>
        <div className="flex-1 space-y-2">
          <input className={inputCls} dir="ltr" value={value} onChange={(e) => onChange(e.target.value)} placeholder="/media/… or https://…" />
          <div className="flex flex-wrap gap-2">
            <UploadButton label="Upload" onUploaded={(a) => onChange(a.url)} />
            <button type="button" onClick={() => setLib((x) => !x)} className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50">
              From library
            </button>
            {value && (
              <button type="button" onClick={() => onChange("")} className="px-2 text-xs text-slate-500 hover:text-red-600">
                Remove
              </button>
            )}
          </div>
        </div>
      </div>
      {lib && (
        <Library
          onPick={(u) => {
            onChange(u);
            setLib(false);
          }}
          onClose={() => setLib(false)}
        />
      )}
    </div>
  );
}

function ImagesInput({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const [lib, setLib] = useState(false);
  const move = (i: number, d: number) => {
    const a = [...value];
    const j = i + d;
    if (j < 0 || j >= a.length) return;
    [a[i], a[j]] = [a[j], a[i]];
    onChange(a);
  };
  return (
    <div>
      <div className="grid grid-cols-4 gap-2 sm:grid-cols-6 lg:grid-cols-8">
        {value.map((src, i) => (
          <div key={src + i} className="group relative aspect-[4/5] overflow-hidden rounded-lg border border-slate-200 bg-slate-100">
            <img src={src} alt="" className="h-full w-full object-cover" />
            <div className="absolute inset-x-0 bottom-0 flex justify-between bg-black/60 p-1 opacity-0 transition-opacity group-hover:opacity-100">
              <button type="button" onClick={() => move(i, -1)} className="px-1 text-xs text-white">←</button>
              <button type="button" onClick={() => onChange(value.filter((_, k) => k !== i))} className="px-1 text-xs text-red-300">✕</button>
              <button type="button" onClick={() => move(i, 1)} className="px-1 text-xs text-white">→</button>
            </div>
          </div>
        ))}
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        <UploadButton label="Upload images" onUploaded={(a) => onChange([...value, a.url])} />
        <button type="button" onClick={() => setLib((x) => !x)} className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50">
          From library
        </button>
        <span className="self-center text-xs text-slate-400">{value.length} images · hover to reorder or remove</span>
      </div>
      {lib && <Library onPick={(u) => onChange([...value, u])} onClose={() => setLib(false)} />}
    </div>
  );
}

export function FieldInput({ f, value, onChange }: { f: Field; value: unknown; onChange: (v: unknown) => void }) {
  switch (f.type) {
    case "i18n":
    case "i18nText":
    case "i18nLines": {
      const v = asL(value);
      const area = f.type !== "i18n";
      const rows = f.type === "i18nLines" ? 6 : 4;
      return (
        <div className="grid gap-3 md:grid-cols-2">
          <div>
            <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-400">English</span>
            {area ? <textarea rows={rows} className={inputCls} dir="ltr" value={v.en} onChange={(e) => onChange({ ...v, en: e.target.value })} /> : <input className={inputCls} dir="ltr" value={v.en} onChange={(e) => onChange({ ...v, en: e.target.value })} />}
          </div>
          <div>
            <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-400">العربية</span>
            {area ? <textarea rows={rows} className={inputCls} dir="rtl" value={v.ar} onChange={(e) => onChange({ ...v, ar: e.target.value })} /> : <input className={inputCls} dir="rtl" value={v.ar} onChange={(e) => onChange({ ...v, ar: e.target.value })} />}
          </div>
        </div>
      );
    }
    case "image":
      return <ImageInput value={String(value ?? "")} onChange={onChange} dark={f.key === "logo"} />;
    case "images":
      return <ImagesInput value={Array.isArray(value) ? (value as string[]) : []} onChange={onChange} />;
    case "bool":
      return (
        <label className="inline-flex cursor-pointer items-center gap-2 text-sm">
          <input type="checkbox" checked={!!value} onChange={(e) => onChange(e.target.checked)} className="h-4 w-4 accent-teal-600" /> Yes
        </label>
      );
    case "number":
      return <input type="number" className={inputCls} value={Number(value ?? 0)} onChange={(e) => onChange(Number(e.target.value))} />;
    case "color":
      return (
        <div className="flex items-center gap-2">
          <input type="color" value={String(value || "#92c5b4")} onChange={(e) => onChange(e.target.value)} className="h-9 w-12 rounded border border-slate-300" />
          <input className={inputCls + " max-w-[10rem]"} dir="ltr" value={String(value ?? "")} onChange={(e) => onChange(e.target.value)} />
        </div>
      );
    case "tags":
      return <input className={inputCls} dir="ltr" value={Array.isArray(value) ? (value as string[]).join(", ") : String(value ?? "")} onChange={(e) => onChange(e.target.value.split(",").map((s) => s.trim()).filter(Boolean))} />;
    case "select":
      return (
        <select className={inputCls} value={String(value ?? "")} onChange={(e) => onChange(e.target.value)}>
          <option value="">—</option>
          {f.options?.map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
        </select>
      );
    default:
      return <input className={inputCls} dir={f.type === "url" ? "ltr" : undefined} value={String(value ?? "")} onChange={(e) => onChange(e.target.value)} />;
  }
}

export function CmsForm({
  fields,
  initial,
  save,
  status,
  backHref,
  previewHref,
  onDelete,
}: {
  fields: Field[];
  initial: Data;
  save: (payload: string) => Promise<{ error?: string; id?: string }>;
  status?: "PUBLISHED" | "DRAFT";
  backHref?: string;
  previewHref?: string;
  onDelete?: React.ReactNode;
}) {
  const router = useRouter();
  const [data, setData] = useState<Data>(initial);
  const [st, setSt] = useState(status);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const [raw, setRaw] = useState(false);

  const submit = () =>
    start(async () => {
      setMsg(null);
      const r = await save(JSON.stringify({ ...data, __status: st }));
      if (r.error) setMsg({ ok: false, text: r.error });
      else {
        setMsg({ ok: true, text: "Saved. The live site updates within a minute." });
        if (r.id && backHref && location.pathname.endsWith("/new")) router.replace(`${backHref}/${r.id}`);
        router.refresh();
      }
    });

  return (
    <div className="space-y-6">
      <div className="sticky top-0 z-20 -mx-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-100/90 px-4 py-3 backdrop-blur lg:-mx-6 lg:px-6">
        <div className="flex items-center gap-3">
          {backHref && (
            <a href={backHref} className="text-sm text-slate-500 hover:text-slate-900">
              ← Back
            </a>
          )}
          {st && (
            <select value={st} onChange={(e) => setSt(e.target.value as "PUBLISHED" | "DRAFT")} className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm">
              <option value="PUBLISHED">Published</option>
              <option value="DRAFT">Hidden (draft)</option>
            </select>
          )}
          {msg && <span className={`text-sm ${msg.ok ? "text-teal-700" : "text-red-600"}`}>{msg.text}</span>}
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => setRaw((x) => !x)} className="rounded-lg px-3 py-2 text-xs text-slate-500 hover:text-slate-900">
            {raw ? "Form" : "JSON"}
          </button>
          {previewHref && (
            <a href={previewHref} target="_blank" className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
              View on site ↗
            </a>
          )}
          <button type="button" onClick={submit} disabled={pending} className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white shadow hover:bg-teal-800 disabled:opacity-50">
            {pending ? "Saving…" : "Save"}
          </button>
        </div>
      </div>

      {raw ? (
        <textarea
          className={inputCls + " font-mono text-xs"}
          rows={30}
          dir="ltr"
          defaultValue={JSON.stringify(data, null, 2)}
          onBlur={(e) => {
            try {
              setData(JSON.parse(e.target.value));
              setMsg(null);
            } catch {
              setMsg({ ok: false, text: "JSON is not valid." });
            }
          }}
        />
      ) : (
        <div className="space-y-5">
          {fields.map((f) => (
            <div key={f.key} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="mb-2 flex items-baseline justify-between gap-3">
                <span className="text-sm font-semibold text-slate-800">{f.label}</span>
                {f.help && <span className="text-xs text-slate-400">{f.help}</span>}
              </div>
              <FieldInput f={f} value={data[f.key]} onChange={(v) => setData((d) => ({ ...d, [f.key]: v }))} />
            </div>
          ))}
        </div>
      )}
      {onDelete && <div className="border-t border-slate-200 pt-6">{onDelete}</div>}
    </div>
  );
}
