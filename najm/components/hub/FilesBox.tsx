'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { FileCode2, Plus, Save, Trash2, History, ExternalLink, Pencil, GitBranch, Eye, Upload, Download, X, GitCompare, FileUp } from 'lucide-react';
import { useUI } from '@/components/providers';
import { CodeEditor, langOf } from '@/components/CodeEditor';
import { ConsolePanel } from '@/components/ConsolePanel';
import { checkCode, formatCode, type Issue } from '@/lib/codeTools';
import { siteUrl } from '@/lib/env';
import { useLive } from '@/lib/useLive';
import './hub.css';

type F = { path: string; size: number; home?: boolean; updated_at?: string };
const PATH = /^[a-z0-9][a-z0-9_-]{0,60}(\/[a-z0-9][a-z0-9_-]{0,60}){0,3}\.(html|css|js|json|txt|svg|xml|md)$/;
const START: Record<string, string> = {
  html: '<!DOCTYPE html>\n<html lang="ar" dir="rtl">\n<head>\n  <meta charset="utf-8">\n  <meta name="viewport" content="width=device-width, initial-scale=1">\n  <title>صفحة جديدة</title>\n</head>\n<body>\n  <a href="index.html">الرئيسية</a>\n  <h1>صفحة جديدة</h1>\n</body>\n</html>\n',
  css: '/* styles */\n', js: '// script\n', json: '{}\n', md: '# \n', txt: '', svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"></svg>\n', xml: '<?xml version="1.0" encoding="UTF-8"?>\n',
};

/** The project's files: the home page plus more pages, style sheets, scripts and data, each with its own code editor and earlier copies. */
export function FilesBox({ projectId }: { projectId: string }) {
  const { t } = useUI();
  const [stale, setStale] = useState('');
  const [files, setFiles] = useState<F[] | null>(null); const [state, setState] = useState<'ok' | 'off' | 'plan'>('ok');
  const [slug, setSlug] = useState<string | null>(null); const [pub, setPub] = useState(false);
  const [cur, setCur] = useState(''); const [code, setCode] = useState(''); const [orig, setOrig] = useState('');
  const [issues, setIssues] = useState<Issue[] | null>(null);
  const curRef = useRef(''); curRef.current = cur;
  // open tabs: each keeps its own text and saved copy, so switching files never loses an unsaved edit
  const [tabs, setTabs] = useState<string[]>([]);
  const bufs = useRef<Record<string, { code: string; orig: string }>>({});
  const [diff, setDiff] = useState(false);
  const [run, setRun] = useState(0);
  const upRef = useRef<HTMLInputElement>(null);
  const dirRef = useRef<HTMLInputElement>(null);
  const [upDir, setUpDir] = useState('');
  const dirtyOthers = () => Object.entries(bufs.current).some(([p, b]) => p !== cur && b.code !== b.orig);
  const [hist, setHist] = useState<{ id: number; saved_at: string }[] | null>(null);
  const [newName, setNewName] = useState(''); const [rename, setRename] = useState<string | null>(null);
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState(''); const [err, setErr] = useState(''); const [ask, setAsk] = useState('');
  const say = (m: string, e = '') => { setMsg(m); setErr(e); };
  const [gh, setGh] = useState<{ prov: 'github' | 'gitlab' | 'bitbucket'; repo: string; branch: string }[]>([]); const [ghMsg, setGhMsg] = useState(''); const [ghBusy, setGhBusy] = useState('');
  // GitHub: review what a push changes, write or keep the automatic message, push or send as a pull request; and the branch history
  const [ghRev, setGhRev] = useState<{ added: string[]; changed: string[]; removed: string[]; auto: string } | null>(null); const [ghText, setGhText] = useState('');
  const [ghLog, setGhLog] = useState<{ sha: string; msg: string; by: string; at: string; url: string }[] | null>(null);
  // a look at any branch of the repository, without bringing it into the project
  const [ghBr, setGhBr] = useState<{ list: string[]; pick: string } | null>(null);
  const [ghPeek, setGhPeek] = useState<{ branch: string; html: string; missing: string[] } | null>(null);

  const load = useCallback(async () => {
    const r = await fetch('/api/files?project=' + projectId, { cache: 'no-store' });
    if (r.status === 402) return setState('plan');
    if (r.status === 503) return setState('off');
    const j = await r.json().catch(() => ({}));
    setFiles(j.files || []); setSlug(j.slug || null); setPub(!!j.published);
    const c = await fetch('/api/connections?project=' + projectId, { cache: 'no-store' }).then((x) => (x.ok ? x.json() : null)).catch(() => null);
    const gs = ((c?.connections || []) as { kind: string; info: { repo?: string; branch?: string } }[]).filter((x) => x.kind === 'github' || x.kind === 'gitlab' || x.kind === 'bitbucket');
    setGh(gs.map((g) => ({ prov: g.kind as 'github' | 'gitlab' | 'bitbucket', repo: String(g.info.repo || ''), branch: String(g.info.branch || 'main') })));
  }, [projectId]);
  const GE: Record<string, [string, string]> = {
    GH_TOKEN: ['رمز GitHub لم يعد يعمل. أعد ربطه من تبويب «الربط».', 'The GitHub token no longer works. Reconnect it in Integrations.'],
    GH_PUSH: ['الرمز لا يملك صلاحية الكتابة في المستودع.', 'The token cannot write to the repository.'],
    GH_CONFLICT: ['تغيّر الفرع على GitHub أثناء الرفع. أرسل التعديلات كطلب دمج، فتراجعها وتحلّ أي تعارض على GitHub.', 'The branch changed on GitHub meanwhile. Send the changes as a pull request and resolve any clash on GitHub.'],
    GH_BRANCH: ['تعذّر إنشاء فرع جديد لطلب الدمج. حاول بعد دقيقة.', 'Could not create a branch for the pull request. Try again in a minute.'],
    GH_NOCHANGE: ['لا فرق بين ملفات المشروع والفرع، فلا حاجة لطلب دمج.', 'The project matches the branch, so there is nothing to send.'],
    GH_EMPTY: ['الفرع غير موجود أو المستودع فارغ.', 'The branch does not exist or the repository is empty.'],
    GH_NOHOME: ['هذا الفرع ليس فيه صفحة رئيسية باسم index.html لأعرضها.', 'This branch has no index.html home page to show.'],
    LIMIT: ['المستودع فيه أكثر من 60 ملفاً يناسب نجم.', 'The repository has more than 60 files Najm can hold.'],
    RATE: ['محاولات كثيرة. انتظر عشر دقائق.', 'Too many tries. Wait ten minutes.'],
    BB_TOKEN: ['رمز Bitbucket لم يعد يعمل. أعد ربطه من تبويب «الربط».', 'The Bitbucket token no longer works. Reconnect it in Integrations.'],
    BB_PUSH: ['الرمز لا يملك صلاحية الكتابة في مستودع Bitbucket.', 'The token cannot write to the Bitbucket repository.'],
    BB_EMPTY: ['الفرع غير موجود أو المستودع فارغ على Bitbucket.', 'The branch does not exist or the Bitbucket repository is empty.'],
    GL_TOKEN: ['رمز GitLab لم يعد يعمل. أعد ربطه من تبويب «الربط».', 'The GitLab token no longer works. Reconnect it in Integrations.'],
    GL_PUSH: ['الرمز لا يملك صلاحية الكتابة في مستودع GitLab.', 'The token cannot write to the GitLab repository.'],
    GL_CONFLICT: ['رفض GitLab الالتزام. تأكد أن الفرع غير محمي ثم حاول مرة أخرى.', 'GitLab refused the commit. Check the branch is not protected and try again.'],
    GL_EMPTY: ['الفرع غير موجود أو المستودع فارغ على GitLab.', 'The branch does not exist or the GitLab repository is empty.'],
  };
  async function ghRun(action: 'push' | 'pull', prov: 'github' | 'gitlab' | 'bitbucket' = 'github') {
    const name = prov === 'bitbucket' ? 'Bitbucket' : prov === 'gitlab' ? 'GitLab' : 'GitHub';
    if (action === 'pull' && !window.confirm(t(`سحب الملفات من ${name} يستبدل ملفات المشروع التي تحمل الأسماء نفسها، وتبقى نسخها السابقة في السجل. نتابع؟`, 'Pulling replaces project files with the same names; their earlier copies stay in history. Continue?'))) return;
    if ((code !== orig || dirtyOthers()) && !window.confirm(t('لديك تعديلات غير محفوظة لن تدخل. نتابع؟', 'Unsaved edits will not be included. Continue?'))) return;
    setGhBusy(action); setGhMsg(''); say('');
    const r = await fetch('/api/github', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ projectId, action, provider: prov, message: action === 'push' ? 'Update from Najm' : undefined }) });
    const j = await r.json().catch(() => ({})); setGhBusy('');
    if (!r.ok) { const e = GE[j.error] || [`تعذّر الاتصال بـ ${name}.`, `Could not reach ${name}.`]; return say('', t(e[0], e[1])); }
    if (action === 'push') setGhMsg(t(`رُفعت ${j.files} ملفات في التزام واحد.`, `${j.files} files pushed in one commit.`) + (/^https:\/\/(github\.com|gitlab\.com|bitbucket\.org)\//.test(j.url || '') ? ' ' + j.url : ''));
    else { setGhMsg(t(`سُحب ${j.files} ملفاً${j.home ? ' والصفحة الرئيسية' : ''}.${j.skipped ? ` تُرك ${j.skipped} ملفاً لا يناسب نجم (صور أو أنواع أخرى).` : ''}${j.blocked?.length ? ' لم تُستبدل الصفحة الرئيسية لأن فيها مشكلة تمنع نشرها.' : ''}`, `${j.files} files pulled${j.home ? ' and the home page' : ''}.`)); bufs.current = {}; setTabs([]); setCur(''); setCode(''); setOrig(''); load(); }
  }
  async function ghCall(action: 'changes' | 'history' | 'pr' | 'push' | 'branches' | 'peek', message?: string, branch?: string) {
    const r = await fetch('/api/github', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ projectId, action, provider: 'github', message, branch }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { const e = GE[j.error] || ['تعذّر الاتصال بـ GitHub.', 'Could not reach GitHub.']; say('', t(e[0], e[1])); return null; }
    return j;
  }
  async function ghBranches() {
    if (ghBr) { setGhBr(null); setGhPeek(null); return; }
    setGhBusy('branches'); say('');
    const j = await ghCall('branches'); setGhBusy('');
    if (j) { const list: string[] = Array.isArray(j.branches) ? j.branches : []; setGhBr({ list, pick: list.find((x) => x !== j.current) || list[0] || '' }); }
  }
  async function ghLook() {
    if (!ghBr?.pick) return;
    setGhBusy('peek'); setGhPeek(null); say('');
    const j = await ghCall('peek', undefined, ghBr.pick); setGhBusy('');
    if (j) setGhPeek({ branch: ghBr.pick, html: String(j.html || ''), missing: Array.isArray(j.missing) ? j.missing : [] });
  }
  async function ghReview() {
    if ((code !== orig || dirtyOthers()) && !window.confirm(t('لديك تعديلات غير محفوظة لن تدخل. نتابع؟', 'Unsaved edits will not be included. Continue?'))) return;
    setGhBusy('review'); setGhMsg(''); setGhLog(null); say('');
    const j = await ghCall('changes'); setGhBusy('');
    if (j) { setGhRev({ added: j.added || [], changed: j.changed || [], removed: j.removed || [], auto: String(j.message || '') }); setGhText(''); }
  }
  async function ghSend(kind: 'push' | 'pr') {
    setGhBusy(kind); say('');
    const j = await ghCall(kind, ghText.trim() || undefined); setGhBusy('');
    if (!j) return;
    setGhRev(null);
    const link = /^https:\/\/github\.com\//.test(j.url || '') ? ' ' + j.url : '';
    setGhMsg(kind === 'pr' ? t(`أُرسل طلب دمج فيه ${j.files} ملفات. راجعه وادمجه على GitHub.`, `Pull request sent with ${j.files} files. Review and merge it on GitHub.`) + link : t(`رُفعت ${j.files} ملفات في التزام واحد.`, `${j.files} files pushed in one commit.`) + link);
  }
  async function ghHistory() {
    if (ghLog) { setGhLog(null); return; }
    setGhBusy('log'); setGhRev(null); say('');
    const j = await ghCall('history'); setGhBusy('');
    if (j) setGhLog(j.commits || []);
  }
  useEffect(() => { load(); }, [load]);

  // someone else saved the file that is open here: say so, so their change is not overwritten by mistake
  const live = useLive(projectId, 'files', (c) => { if (c.what === 'file' && c.path && c.path === curRef.current) setStale(c.by); });
  async function open(path: string, fresh = false) {
    if (cur) bufs.current[cur] = { code, orig };
    say(''); setHist(null); setRename(null); setDiff(false);
    const kept = bufs.current[path];
    if (kept && !fresh) { setCur(path); setCode(kept.code); setOrig(kept.orig); setStale(''); setTabs((x) => (x.includes(path) ? x : [...x, path].slice(-8))); return; }
    const r = await fetch(`/api/files?project=${projectId}&path=${encodeURIComponent(path)}`, { cache: 'no-store' });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return say('', t('تعذّر فتح الملف.', 'Could not open the file.'));
    bufs.current[path] = { code: j.content || '', orig: j.content || '' };
    setCur(path); setCode(j.content || ''); setOrig(j.content || ''); setStale(''); setTabs((x) => (x.includes(path) ? x : [...x, path].slice(-8)));
  }
  function closeTab(path: string) {
    const b = path === cur ? { code, orig } : bufs.current[path];
    if (b && b.code !== b.orig && !window.confirm(t(`في ${path} تعديلات غير محفوظة. تغلقه؟`, `${path} has unsaved changes. Close it?`))) return;
    delete bufs.current[path];
    const rest = tabs.filter((x) => x !== path); setTabs(rest);
    if (path === cur) { const nx = rest[rest.length - 1]; if (nx) { const k = bufs.current[nx]; setCur(nx); setCode(k?.code || ''); setOrig(k?.orig || ''); } else { setCur(''); setCode(''); setOrig(''); } setDiff(false); }
  }
  function download() {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([code], { type: 'text/plain;charset=utf-8' }));
    a.download = cur.split('/').pop() || 'file.txt'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  /** A whole folder at once: text files keep their sub-folders (the top folder's own name is dropped); others are skipped. */
  async function uploadDir(list: FileList | null) {
    if (!list || !list.length || upDir) return;
    const pick: { path: string; f: File }[] = []; const skipped: string[] = [];
    for (const f of Array.from(list)) {
      const rel = ((f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name).split('/').slice(1).join('/') || f.name;
      const path = rel.trim().toLowerCase().replace(/\s+/g, '-');
      if (/(^|\/)\./.test(rel) || /(^|\/)(node_modules|\.git)\//.test(rel)) continue;
      if (!PATH.test(path) || path === 'index.html' || f.size > 400 * 1024) { skipped.push(rel); continue; }
      pick.push({ path, f });
    }
    if (!pick.length) return say('', t('لم أجد في المجلد ملفات نصية يمكن رفعها (html وcss وjs وjson وtxt وsvg وxml وmd، حتى 400 كيلوبايت للملف).', 'The folder has no text files that can be uploaded (html, css, js, json, txt, svg, xml, md, up to 400 KB each).'));
    if (pick.length > 60) return say('', t(`في المجلد ${pick.length} ملفاً، والحد 60 في المرة الواحدة. ارفعه على أجزاء.`, `The folder has ${pick.length} files; the limit is 60 at a time. Upload it in parts.`));
    const clash = pick.filter((x) => files?.some((y) => y.path === x.path)).length;
    if (!window.confirm(t(`سأرفع ${pick.length} ملفاً${clash ? `، منها ${clash} تستبدل ملفات موجودة (تبقى نسخها الحالية في السجل)` : ''}${skipped.length ? `، وأتجاوز ${skipped.length} لا يمكن رفعها` : ''}. أتابع؟`, `Upload ${pick.length} files${clash ? `, ${clash} replacing existing files (their current copies stay in history)` : ''}${skipped.length ? `, skipping ${skipped.length} that cannot be uploaded` : ''}?`))) return;
    let ok = 0; const failed: string[] = [];
    for (let i = 0; i < pick.length; i++) {
      setUpDir(`${i + 1}/${pick.length}`);
      const x = pick[i];
      const r = await fetch('/api/files', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ projectId, path: x.path, content: await x.f.text() }) }).catch(() => null);
      if (r && r.ok) { ok++; delete bufs.current[x.path]; } else failed.push(x.path);
    }
    setUpDir(''); await load();
    say(t(`رُفع ${ok} ملفاً.`, `${ok} files uploaded.`) + (failed.length ? ' ' + t(`تعذّر رفع: ${failed.slice(0, 5).join('، ')}${failed.length > 5 ? '…' : ''}`, `Failed: ${failed.slice(0, 5).join(', ')}${failed.length > 5 ? '…' : ''}`) : '') + (skipped.length ? ' ' + t(`تجاوزت ${skipped.length} ملفاً ليس نصياً أو أكبر من الحد.`, `Skipped ${skipped.length} files that are not text or are too large.`) : ''));
  }
  async function upload(f: File | undefined) {
    if (!f) return;
    const name = f.name.trim().toLowerCase().replace(/\s+/g, '-');
    if (!PATH.test(name) || name === 'index.html') return say('', t(...E.PATH));
    if (f.size > 400 * 1024) return say('', t(...E.TOO_LARGE));
    const text = await f.text();
    if (files?.some((x) => x.path === name) && !window.confirm(t(`يوجد ملف باسم ${name}. تستبدله بالملف المرفوع؟ تبقى نسخته الحالية في السجل.`, `${name} exists. Replace it with the uploaded file? Its current copy stays in history.`))) return;
    const r = await fetch('/api/files', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ projectId, path: name, content: text }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { const e = E[j.error] || ['تعذّر رفع الملف.', 'Could not upload the file.']; return say('', t(e[0], e[1])); }
    delete bufs.current[name]; await load(); await open(name, true); say(t(`رُفع ${name}.`, `${name} uploaded.`));
  }
  /** Line differences between the saved copy and the editor: kept, removed (-) and added (+) lines. */
  function lineDiff(a: string, b: string): { k: ' ' | '-' | '+'; t: string }[] {
    const A = a.split('\n'), B = b.split('\n');
    if (A.length * B.length > 4_000_000) return [{ k: ' ', t: t('الملف كبير جداً للمقارنة سطراً بسطر.', 'The file is too large to compare line by line.') }];
    const L = Array.from({ length: A.length + 1 }, () => new Uint32Array(B.length + 1));
    for (let i = A.length - 1; i >= 0; i--) for (let j = B.length - 1; j >= 0; j--) L[i][j] = A[i] === B[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
    const out: { k: ' ' | '-' | '+'; t: string }[] = []; let i = 0, j = 0;
    while (i < A.length && j < B.length) { if (A[i] === B[j]) { out.push({ k: ' ', t: A[i] }); i++; j++; } else if (L[i + 1][j] >= L[i][j + 1]) out.push({ k: '-', t: A[i++] }); else out.push({ k: '+', t: B[j++] }); }
    while (i < A.length) out.push({ k: '-', t: A[i++] }); while (j < B.length) out.push({ k: '+', t: B[j++] });
    return out;
  }
  const E: Record<string, [string, string]> = {
    PATH: ['اسم الملف بحروف إنجليزية صغيرة وأرقام وشرطة، وينتهي بامتداد مثل .html أو .css أو .js.', 'Use lowercase Latin letters, digits and dashes, ending in .html, .css, .js and so on.'],
    EXISTS: ['يوجد ملف بهذا الاسم.', 'A file with this name exists.'], LIMIT: ['وصلت إلى 60 ملفاً في المشروع.', 'You reached 60 files in this project.'],
    SIZE: ['حجم ملفات المشروع تجاوز 3 ميجابايت.', 'The project files passed 3 MB.'], TOO_LARGE: ['الملف أكبر من 400 كيلوبايت.', 'The file is over 400 KB.'],
    JSON: ['ملف JSON غير صالح.', 'This JSON is not valid.'], NOT_HTML: ['صفحة HTML يجب أن تحتوي على <html> و</html>.', 'An HTML page needs <html> and </html>.'],
    PLAN_REQUIRED: ['تعديل الكود متاح في باقتي Pro وBusiness.', 'Code editing is on Pro and Business.'], BUSY: ['نجم يبني الصفحة الآن. انتظر حتى ينتهي.', 'Najm is building the page now. Wait until it finishes.'],
  };
  async function save() {
    if (!cur || busy || code === orig) return;
    setBusy(true); say('');
    const r = cur === 'index.html'
      ? await fetch('/api/code', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ projectId, html: code }) })
      : await fetch('/api/files', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ projectId, path: cur, content: code }) });
    const j = await r.json().catch(() => ({})); setBusy(false);
    if (!r.ok) {
      if (j.error === 'CRITICAL') return say('', t('موقعك منشور، وهذا الكود فيه مشكلة تمنع نشره: ', 'Your site is live and this code has a problem that blocks it: ') + ((j.items || []) as { ar: string; en: string }[]).map((i) => t(i.ar, i.en)).join('، '));
      const e = E[j.error] || ['لم يُحفظ الملف.', 'Not saved.']; return say('', t(e[0], e[1]));
    }
    setOrig(code); bufs.current[cur] = { code, orig: code }; setStale(''); live.changed('file', cur); say(pub ? t('حُفظ، وصار على الموقع المنشور.', 'Saved, and live on the published site.') : t('حُفظ.', 'Saved.')); load();
  }
  async function create() {
    const name = newName.trim().toLowerCase();
    if (!PATH.test(name) || name === 'index.html') return say('', t(...E.PATH));
    if (files?.some((f) => f.path === name)) return say('', t(...E.EXISTS));
    const ext = name.slice(name.lastIndexOf('.') + 1);
    const r = await fetch('/api/files', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ projectId, path: name, content: START[ext] ?? '' }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { const e = E[j.error] || ['تعذّر إنشاء الملف.', 'Could not create the file.']; return say('', t(e[0], e[1])); }
    if (cur) bufs.current[cur] = { code, orig };
    setNewName(''); await load(); bufs.current[name] = { code: START[ext] ?? '', orig: START[ext] ?? '' }; setTabs((x) => [...x.filter((p) => p !== name), name].slice(-8));
    setCur(name); setCode(START[ext] ?? ''); setOrig(START[ext] ?? ''); setHist(null);
    say(ext === 'html' ? t(`أُنشئت الصفحة. اربطها من أي صفحة بـ href="${name}".`, `Page created. Link to it with href="${name}".`) : ext === 'css' ? t(`أُنشئ الملف. أضفه في <head> بـ <link rel="stylesheet" href="${name}">.`, `Created. Add <link rel="stylesheet" href="${name}"> in <head>.`) : ext === 'js' ? t(`أُنشئ الملف. أضفه بـ <script src="${name}" defer></script>.`, `Created. Add <script src="${name}" defer></script>.`) : t('أُنشئ الملف.', 'File created.'));
  }
  async function remove(path: string) {
    if (ask !== path) { setAsk(path); return; }
    setAsk(''); await fetch(`/api/files?project=${projectId}&path=${encodeURIComponent(path)}`, { method: 'DELETE' });
    delete bufs.current[path]; setTabs((x) => x.filter((p) => p !== path));
    if (cur === path) { setCur(''); setCode(''); setOrig(''); }
    say(t('حُذف الملف، وتبقى منه نسخة في السجل.', 'File removed; a copy stays in its history.')); load();
  }
  async function doRename() {
    const to = (rename || '').trim().toLowerCase();
    const r = await fetch('/api/files', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ projectId, action: 'rename', path: cur, to }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { const e = E[j.error] || ['تعذّرت إعادة التسمية.', 'Could not rename.']; return say('', t(e[0], e[1])); }
    bufs.current[to] = { code, orig }; delete bufs.current[cur]; setTabs((x) => x.map((p) => (p === cur ? to : p)));
    setRename(null); setCur(to); say(t('أُعيدت التسمية. حدّث الروابط التي تشير إلى الاسم القديم.', 'Renamed. Update links that use the old name.')); load();
  }
  async function showHistory() {
    const r = await fetch(`/api/files?project=${projectId}&path=${encodeURIComponent(cur)}&history=1`, { cache: 'no-store' });
    setHist(((await r.json().catch(() => ({}))).history) || []);
  }
  async function loadOld(hid: number) {
    const r = await fetch(`/api/files?project=${projectId}&path=${encodeURIComponent(cur)}&history=1&hid=${hid}`, { cache: 'no-store' });
    const j = await r.json().catch(() => ({}));
    if (r.ok) { setCode(j.content || ''); setHist(null); say(t('فُتحت النسخة السابقة في المحرر. اضغط حفظ لاستعادتها.', 'The earlier copy is in the editor. Press Save to restore it.')); }
  }

  if (state === 'off') return null;
  if (state === 'plan') return <div className="card db"><h3><FileCode2 size={18} /> {t('الملفات والكود', 'Files and code')}</h3><p className="muted">{t('المشاريع متعددة الصفحات ومحرر الكود متاحة في باقتي Pro وBusiness.', 'Multi-page projects and the code editor are on Pro and Business.')}</p></div>;
  const liveUrl = (p: string) => (slug ? siteUrl(slug, p === 'index.html' ? '' : '/' + p) : '');
  return (
    <div className="card db fx">
      <div className="db-top"><h3><FileCode2 size={18} /> {t('الملفات والكود', 'Files and code')}</h3></div>
      <p className="muted sm">{t('أضف صفحات وملفات CSS وJavaScript إلى مشروعك، وعدّلها هنا. اربط بينها بأسمائها، مثل href="about.html"، ونجم يحوّل الروابط لتعمل على الموقع المنشور. يُحفظ قبل كل تعديل نسخة يمكنك الرجوع إليها.', 'Add pages, CSS and JavaScript to your project and edit them here. Link them by name, like href="about.html", and Najm makes the links work on the published site. Every save keeps the earlier copy.')}</p>
      {msg && <div className="ok">{msg}</div>}{err && <div className="err">{err}</div>}
      <div className="fx-gh">
        <GitBranch size={15} />
        {gh.length ? gh.map((g) => { const nm = g.prov === 'bitbucket' ? 'Bitbucket' : g.prov === 'gitlab' ? 'GitLab' : 'GitHub'; return <span key={g.prov} style={{ display: 'inline-flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}><span dir="ltr">{nm}: {g.repo} · {g.branch}</span>{g.prov === 'github' ? (<><button className="btn btn-ghost sm" disabled={!!ghBusy} onClick={ghReview}><Upload size={13} />{ghBusy === 'review' ? '…' : t('راجع وارفع', 'Review and push')}</button><button className="btn btn-ghost sm" disabled={!!ghBusy && ghBusy !== 'log'} onClick={ghHistory}><History size={13} />{ghBusy === 'log' ? '…' : ghLog ? t('أخفِ السجل', 'Hide history') : t('سجل التعديلات', 'Commit history')}</button><button className="btn btn-ghost sm" disabled={!!ghBusy && ghBusy !== 'branches'} onClick={ghBranches}><Eye size={13} />{ghBusy === 'branches' ? '…' : ghBr ? t('أخفِ المعاينة', 'Hide preview') : t('عاين فرعاً', 'Preview a branch')}</button></>) : <button className="btn btn-ghost sm" disabled={!!ghBusy} onClick={() => ghRun('push', g.prov)}><Upload size={13} />{ghBusy === 'push' ? '…' : t('ارفع إلى ' + nm, 'Push to ' + nm)}</button>}<button className="btn btn-ghost sm" disabled={!!ghBusy} onClick={() => ghRun('pull', g.prov)}><Download size={13} />{ghBusy === 'pull' ? '…' : t('اسحب من ' + nm, 'Pull from ' + nm)}</button></span>; })
          : <span className="muted sm">{t('اربط مستودعك على GitHub أو GitLab أو Bitbucket من تبويب «الربط» لترفع الملفات إليه أو تسحبها منه.', 'Connect your GitHub, GitLab or Bitbucket repository in Integrations to push and pull these files.')}</span>}
      </div>
      {ghMsg && <div className="ok" dir="auto">{ghMsg}</div>}
      {ghRev && (
        <div className="fx-rev">
          <b>{t('ما سيتغير على GitHub', 'What changes on GitHub')}</b>
          {!ghRev.added.length && !ghRev.changed.length ? <p className="muted sm">{t('ملفات المشروع مطابقة للفرع، لا شيء جديد للرفع.', 'The project matches the branch; nothing new to push.')}</p> : (
            <ul dir="ltr">
              {ghRev.added.map((f) => <li key={'a' + f}><em className="add">+</em>{f}</li>)}
              {ghRev.changed.map((f) => <li key={'c' + f}><em className="chg">~</em>{f}</li>)}
            </ul>)}
          {ghRev.removed.length > 0 && <p className="muted sm" dir="auto">{t(`على الفرع ${ghRev.removed.length} ملفات ليست في المشروع، وتبقى كما هي: `, `${ghRev.removed.length} files on the branch are not in the project and stay as they are: `)}<span dir="ltr">{ghRev.removed.slice(0, 6).join(', ')}{ghRev.removed.length > 6 ? '…' : ''}</span></p>}
          <input className="input" dir="auto" maxLength={200} value={ghText} onChange={(e) => setGhText(e.target.value)} placeholder={ghRev.auto} aria-label={t('رسالة الالتزام', 'Commit message')} />
          <small className="muted">{t('اتركها فارغة لتُكتب الرسالة تلقائياً من آخر طلب لك.', 'Leave it empty to use the message written from your latest request.')}</small>
          <div className="fx-rev-act">
            <button className="btn btn-dark sm" disabled={!!ghBusy || (!ghRev.added.length && !ghRev.changed.length)} onClick={() => ghSend('push')}>{ghBusy === 'push' ? '…' : t('ارفع إلى الفرع', 'Push to the branch')}</button>
            <button className="btn btn-ghost sm" disabled={!!ghBusy || (!ghRev.added.length && !ghRev.changed.length)} onClick={() => ghSend('pr')}>{ghBusy === 'pr' ? '…' : t('أرسل كطلب دمج', 'Send as pull request')}</button>
            <button className="btn btn-ghost sm" disabled={!!ghBusy} onClick={() => setGhRev(null)}>{t('إلغاء', 'Cancel')}</button>
          </div>
        </div>)}
      {ghBr && (
        <div className="fx-rev">
          <b>{t('عاين فرعاً من المستودع', 'Preview a branch of the repository')}</b>
          <small className="muted">{t('معاينة فقط: لا يتغير مشروعك ولا موقعك المنشور.', 'Preview only: your project and your live site do not change.')}</small>
          {ghBr.list.length === 0 ? <p className="muted sm">{t('لم أجد فروعاً في المستودع.', 'No branches found in the repository.')}</p> : (
            <div className="fx-rev-act">
              <select className="input" dir="ltr" value={ghBr.pick} onChange={(e) => setGhBr({ ...ghBr, pick: e.target.value })} aria-label={t('الفرع', 'Branch')}>{ghBr.list.map((x) => <option key={x} value={x}>{x}</option>)}</select>
              <button className="btn btn-dark sm" disabled={!!ghBusy} onClick={ghLook}>{ghBusy === 'peek' ? '…' : t('عاين', 'Preview')}</button>
              <button className="btn btn-ghost sm" onClick={() => { setGhBr(null); setGhPeek(null); }}>{t('إغلاق', 'Close')}</button>
            </div>)}
          {ghPeek && (<>
            <small className="muted" dir="auto">{t('الصفحة الرئيسية على الفرع ', 'Home page on branch ')}<span dir="ltr">{ghPeek.branch}</span>{ghPeek.missing.length ? t(`. لم أجد ${ghPeek.missing.length} ملفاً تطلبه الصفحة، فقد يختلف شكلها.`, `. ${ghPeek.missing.length} file(s) the page asks for were not found, so it may look different.`) : ''}</small>
            <iframe title={t('معاينة الفرع', 'Branch preview')} sandbox="allow-scripts" srcDoc={ghPeek.html} style={{ width: '100%', height: 560, border: '1px solid var(--line-2)', borderRadius: 12, background: '#fff' }} />
          </>)}
        </div>)}
      {ghLog && (
        <div className="fx-rev">
          <b>{t('آخر التعديلات على الفرع', 'Latest commits on the branch')}</b>
          {ghLog.length === 0 ? <p className="muted sm">{t('لا توجد تعديلات بعد.', 'No commits yet.')}</p> : (
            <ul className="fx-log">{ghLog.map((c) => <li key={c.sha}><a href={/^https:\/\/github\.com\//.test(c.url) ? c.url : undefined} target="_blank" rel="noopener" dir="ltr">{c.sha}</a><span dir="auto">{c.msg}</span><small className="muted" dir="auto">{c.by}{c.at ? ' · ' + new Date(c.at).toLocaleString(t('ar-EG', 'en-GB'), { dateStyle: 'medium', timeStyle: 'short' }) : ''}</small></li>)}</ul>)}
        </div>)}
      <div className="fx-g">
        <div className="fx-l">
          {(files || []).map((f) => (
            <div key={f.path} className={'fx-f' + (cur === f.path ? ' on' : '')}>
              <button className="fx-n" onClick={() => open(f.path)} dir="ltr">{f.path}{f.home ? ' ★' : ''}</button>
              <small className="muted" dir="ltr">{f.size >= 1024 ? Math.round(f.size / 1024) + ' KB' : f.size + ' B'}</small>
              {!f.home && <button className="btn btn-ghost sm db-del" onClick={() => remove(f.path)} title={t('حذف', 'Delete')}><Trash2 size={12} />{ask === f.path ? t('مجدداً', 'Again') : ''}</button>}
            </div>
          ))}
          <div className="fx-new"><input className="input" dir="ltr" placeholder="about.html / css/site.css" value={newName} onChange={(e) => setNewName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && create()} /><button className="btn btn-ghost sm" onClick={create} aria-label={t('أنشئ ملفاً جديداً', 'Create a new file')} title={t('أنشئ ملفاً جديداً', 'Create a new file')}><Plus size={14} /></button></div>
          <button className="btn btn-ghost sm fx-up" onClick={() => upRef.current?.click()}><FileUp size={14} />{t('ارفع ملفاً من جهازك', 'Upload a file')}</button>
          <input ref={upRef} type="file" hidden accept=".html,.css,.js,.json,.txt,.svg,.xml,.md" onChange={(e) => { upload(e.target.files?.[0]); e.target.value = ''; }} />
          <button className="btn btn-ghost sm fx-up" disabled={!!upDir} onClick={() => dirRef.current?.click()}><Upload size={14} />{upDir ? t(`جارٍ الرفع ${upDir}`, `Uploading ${upDir}`) : t('ارفع مجلداً كاملاً', 'Upload a folder')}</button>
          <input ref={dirRef} type="file" hidden multiple {...({ webkitdirectory: '', directory: '' } as Record<string, string>)} onChange={(e) => { uploadDir(e.target.files); e.target.value = ''; }} />
        </div>
        <div className="fx-e">
          {tabs.length > 1 && (
            <div className="fx-tabs" role="tablist" dir="ltr">{tabs.map((p) => { const b = p === cur ? { code, orig } : bufs.current[p]; const dirty = !!b && b.code !== b.orig; return (
              <span key={p} className={'fx-tab' + (p === cur ? ' on' : '')} role="tab" aria-selected={p === cur}>
                <button onClick={() => p !== cur && open(p)}>{p.split('/').pop()}{dirty ? ' •' : ''}</button>
                <button className="x" onClick={() => closeTab(p)} aria-label={t('أغلق', 'Close')}><X size={11} /></button>
              </span>); })}</div>)}
          {!cur ? <p className="muted db-empty">{t('اختر ملفاً لتعديله، أو أنشئ ملفاً جديداً.', 'Pick a file to edit, or create a new one.')}</p> : <>
            <div className="db-tools">
              {rename === null ? <b dir="ltr">{cur}</b> : <><input className="input" dir="ltr" value={rename} onChange={(e) => setRename(e.target.value)} /><button className="btn btn-ghost sm" onClick={doRename}>{t('حفظ الاسم', 'Save name')}</button><button className="btn btn-ghost sm" onClick={() => setRename(null)}>{t('إلغاء', 'Cancel')}</button></>}
              {cur !== 'index.html' && rename === null && <button className="btn btn-ghost sm" onClick={() => setRename(cur)} title={t('إعادة تسمية', 'Rename')}><Pencil size={13} /></button>}
              <span style={{ flex: 1 }} />
              {cur !== 'index.html' && <button className="btn btn-ghost sm" onClick={showHistory}><History size={14} />{t('النسخ السابقة', 'Earlier copies')}</button>}
              {pub && slug && /\.(html|css|js|json|txt|svg|xml|md)$/.test(cur) && <a className="btn btn-ghost sm" href={liveUrl(cur)} target="_blank" rel="noreferrer"><ExternalLink size={14} />{t('افتح', 'Open')}</a>}
              <button className="btn btn-primary sm" onClick={save} disabled={busy || code === orig}><Save size={14} />{busy ? t('جارٍ الحفظ…', 'Saving…') : t('حفظ', 'Save')}</button>
            </div>
            {hist && <div className="fx-h">{hist.length ? hist.map((h) => <button key={h.id} className="btn btn-ghost sm" onClick={() => loadOld(h.id)}>{new Date(h.saved_at).toLocaleString()}</button>) : <span className="muted sm">{t('لا نسخ سابقة بعد.', 'No earlier copies yet.')}</span>}</div>}
            {stale && <div className="err" role="alert">{t(`${stale} حفظ نسخة أحدث من هذا الملف للتو. افتحها قبل أن تحفظ حتى لا تكتب فوق تغييره.`, `${stale} just saved a newer copy of this file. Open it before you save so you do not overwrite their change.`)} <button className="btn btn-ghost sm" onClick={() => { delete bufs.current[cur]; open(cur, true); }}>{t('افتح الأحدث', 'Open the newer copy')}</button></div>}
            {live.others.length > 0 && <small className="muted">{t('يعمل معك الآن: ', 'Working with you now: ')}{live.others.map((p) => p.name).join('، ')}</small>}
            <div className="fx-tools">
              <button className="btn btn-ghost sm" onClick={() => { try { setCode(formatCode(code, langOf(cur))); setIssues(null); } catch { setIssues([{ line: 1, level: 'error', ar: 'تعذّر التنسيق: في الكود خطأ يمنع قراءته.', en: 'Could not format: the code has an error.' }]); } }}>{t('تنسيق الكود', 'Format code')}</button>
              <button className="btn btn-ghost sm" onClick={() => setIssues(checkCode(code, langOf(cur)))}>{t('افحص الكود', 'Check code')}</button>
              <button className="btn btn-ghost sm" disabled={code === orig && !diff} onClick={() => setDiff(!diff)}><GitCompare size={13} />{diff ? t('أخفِ المقارنة', 'Hide changes') : t('قارن بالمحفوظ', 'Compare with saved')}</button>
              {/\.html$/.test(cur) && <button className="btn btn-ghost sm" onClick={() => setRun((n) => n + 1)}>{t('شغّل وافحص الأخطاء', 'Run and check errors')}</button>}
              <button className="btn btn-ghost sm" onClick={download}><Download size={13} />{t('نزّل الملف', 'Download file')}</button>
              <small className="muted">{t('بحث واستبدال: Ctrl/⌘+F و Ctrl/⌘+H', 'Find and replace: Ctrl/⌘+F, Ctrl/⌘+H')}</small>
            </div>
            {diff && (code === orig ? <div className="ok">{t('لا فرق بين المحرر والنسخة المحفوظة.', 'No difference from the saved copy.')}</div> : (
              <pre className="fx-diff" dir="ltr">{lineDiff(orig, code).map((l, k) => l.k === ' ' ? null : <div key={k} className={l.k === '+' ? 'add' : 'del'}>{l.k} {l.t}</div>)}</pre>))}
            {issues && (issues.length === 0 ? <div className="ok">{t('لم أجد مشاكل في هذا الملف.', 'No problems found in this file.')}</div>
              : <ul className="fx-issues">{issues.map((x, k) => <li key={k} className={x.level}><b dir="ltr">{t('سطر', 'Line')} {x.line}</b> <span dir="auto">{t(x.ar, x.en)}</span></li>)}</ul>)}
            {run > 0 && /\.html$/.test(cur) && <ConsolePanel key={cur + run} html={code} onClose={() => setRun(0)} />}
            <CodeEditor value={code} onChange={setCode} onSave={save} path={cur} height={520} assist={projectId} />
            <small className="muted" dir="ltr">{Math.round(code.length / 1024)} KB{code !== orig ? ' · ' + t('غير محفوظ', 'unsaved') : ''} · Ctrl/⌘+S</small>
          </>}
        </div>
      </div>
    </div>
  );
}
