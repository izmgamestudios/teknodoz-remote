// deploy/remote-landing/worker.js
// Teknodoz Remote — remote.ortakofis.org (Cloudflare Worker "teknodoz-remote")
// Landing page, pre-configured downloads, update manifest, and the branded browser client shell.
// Contact details come from Worker variables (CONTACT_EMAIL, CONTACT_PHONE, CONTACT_WHATSAPP); unset ones are hidden.

import { handleShareApi, ShareRoom, ConsentLog } from "./share.js";
import { sharePageBody, watchPageBody, kvkkSharePageBody } from "./share-pages.js";

export { ShareRoom, ConsentLog };

const SERVER_HOST = "rustdesk.ortakofis.org";
const SERVER_KEY = "6jgk7PhaAyWNdKEGm6vKBNuqwUKQS5oHeVWshDt7gP8=";
const API_SERVER = "https://remote-api.ortakofis.org";
// Reverse-base64 of {"host","relay","api","key"} — RustDesk "Import server config" format
const CONFIG_STRING =
  "0nI9gDUndDdEh2cXZVZI9WNTF1SVdXc15kQLZnNtdURLRmTXlXQhhGU3s2ZqZjI6ISeltmIsIiI6ISawFmIsIyZy9mLzlmZvtWY0J3bus2clRGdzVnciojI5FGblJnIsIyZy9mLzlmZvtWY0J3bus2clRGdzVnciojI0N3boJye";
const GH_LATEST_PAGE = "https://github.com/rustdesk/rustdesk/releases/latest";
const TD_REPO = "izmgamestudios/teknodoz-remote";
// rophy/rustdesk-webclient on the Coolify host via Cloudflare Tunnel (/ -> :8088, /hbbs -> :21118, /hbbr -> :21119)
const WEB_ORIGIN = "https://remote-web.ortakofis.org";

const ASSET_MATCHERS = {
  windows: (n) => /-x86_64\.exe$/.test(n),
  android: (n) => /-aarch64(-signed)?\.apk$/.test(n) && !/unsigned/.test(n),
};

const SECURITY_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
};

const ICON_SVG = `<svg viewBox="0 0 1024 1024" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><circle cx="512" cy="372" r="146" fill="none" stroke="#2D89FA" stroke-width="56"/><polyline points="378,800 512,578 646,800" fill="none" stroke="#AF2DFA" stroke-width="56" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const FAVICON = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024"><rect width="1024" height="1024" rx="224" fill="#fff"/><circle cx="512" cy="372" r="146" fill="none" stroke="#2D89FA" stroke-width="56"/><polyline points="378,800 512,578 646,800" fill="none" stroke="#AF2DFA" stroke-width="56" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

function contactFrom(env) {
  const email = (env.CONTACT_EMAIL || "").trim();
  const phone = (env.CONTACT_PHONE || "").trim();
  const wa = (env.CONTACT_WHATSAPP || "").replace(/\D/g, "");
  return { email, phone, wa };
}

// ---------------------------------------------------------------- releases

async function getTeknodozRelease() {
  const ua = { "User-Agent": "teknodoz-remote-worker" };
  const feed = await fetch(`https://github.com/${TD_REPO}/releases.atom`, { headers: ua });
  if (!feed.ok) return null;
  const xml = await feed.text();
  const tags = [...xml.matchAll(/releases\/tag\/(td-(\d+))/g)].map((m) => ({ tag: m[1], build: +m[2] }));
  if (!tags.length) return null;
  tags.sort((a, b) => b.build - a.build);
  const seen = new Set();
  for (const cand of tags) {
    if (seen.has(cand.tag) || seen.size >= 3) continue;
    seen.add(cand.tag);
    const page = await fetch(`https://github.com/${TD_REPO}/releases/expanded_assets/${cand.tag}`, { headers: ua });
    if (!page.ok) continue;
    const html = await page.text();
    const names = [...html.matchAll(/releases\/download\/[^"/]+\/([^"]+)"/g)].map((m) => decodeURIComponent(m[1]));
    const assets = names.map((name) => ({
      name,
      url: `https://github.com/${TD_REPO}/releases/download/${cand.tag}/${encodeURIComponent(name)}`,
    }));
    if (assets.some((a) => ASSET_MATCHERS.windows(a.name) || ASSET_MATCHERS.android(a.name)))
      return { tag: cand.tag, build: cand.build, version: `1.0.${cand.build}`, assets, teknodoz: true };
  }
  return null;
}

async function getUpstreamRelease() {
  const res = await fetch(GH_LATEST_PAGE, { redirect: "manual", headers: { "User-Agent": "teknodoz-remote-worker" } });
  const tag = (res.headers.get("Location") || "").split("/tag/")[1];
  if (!tag) throw new Error(`Cannot resolve latest tag (status ${res.status})`);
  const base = `https://github.com/rustdesk/rustdesk/releases/download/${tag}`;
  return {
    tag,
    version: tag,
    assets: [
      { name: `rustdesk-${tag}-x86_64.exe`, url: `${base}/rustdesk-${tag}-x86_64.exe` },
      { name: `rustdesk-${tag}-aarch64-signed.apk`, url: `${base}/rustdesk-${tag}-aarch64-signed.apk` },
    ],
    teknodoz: false,
  };
}

async function getLatestRelease(ctx) {
  const cache = caches.default;
  const cacheKey = new Request("https://cache.internal/teknodoz-remote/release-v4");
  const hit = await cache.match(cacheKey);
  if (hit) return hit.json();
  let rel = null;
  try { rel = await getTeknodozRelease(); } catch (_) {}
  if (!rel) rel = await getUpstreamRelease();
  ctx.waitUntil(cache.put(cacheKey, new Response(JSON.stringify(rel), {
    headers: { "Content-Type": "application/json", "Cache-Control": `max-age=${rel.teknodoz ? 600 : 3600}` },
  })));
  return rel;
}

async function handleDownload(platform, ctx) {
  let release = await getLatestRelease(ctx);
  let asset = release.assets.find((a) => ASSET_MATCHERS[platform](a.name));
  // A Teknodoz release may lack one platform (e.g. a failed Android signing step): fall back to upstream.
  if (!asset && release.teknodoz) {
    release = await getUpstreamRelease();
    asset = release.assets.find((a) => ASSET_MATCHERS[platform](a.name));
  }
  if (!asset) return new Response("Paket bulunamadı, lütfen biraz sonra tekrar deneyin.", { status: 502 });
  const upstream = await fetch(asset.url, { headers: { "User-Agent": "teknodoz-remote-worker" } });
  if (!upstream.ok || !upstream.body) return new Response("İndirme kaynağına ulaşılamadı.", { status: 502 });
  // Upstream builds read host/key from the Windows exe filename; Teknodoz builds have them built in.
  const filename = release.teknodoz
    ? platform === "windows" ? "Teknodoz Remote.exe" : "Teknodoz Remote.apk"
    : platform === "windows" ? `TeknodozRemote-host=${SERVER_HOST},key=${SERVER_KEY},.exe` : "Teknodoz Remote.apk";
  return new Response(upstream.body, {
    status: 200,
    headers: {
      "Content-Type": platform === "android" ? "application/vnd.android.package-archive" : "application/octet-stream",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
      "X-Teknodoz-Remote-Version": release.tag,
      ...SECURITY_HEADERS,
    },
  });
}

// ---------------------------------------------------------------- browser client

async function handleWebApp(request, url) {
  const isWs = url.pathname.startsWith("/hbbs") || url.pathname.startsWith("/hbbr");
  const upstreamPath = isWs ? url.pathname : url.pathname.replace(/^\/web\/app/, "") || "/";
  const upstreamUrl = WEB_ORIGIN + upstreamPath + url.search;
  if (isWs) return fetch(new Request(upstreamUrl, request));

  const upstream = await fetch(new Request(upstreamUrl, request));
  const headers = new Headers(upstream.headers);
  headers.set("X-Frame-Options", "SAMEORIGIN");
  headers.set("X-Content-Type-Options", "nosniff");
  if ((upstream.headers.get("Content-Type") || "").includes("text/html")) {
    let body = await upstream.text();
    body = body
      .replace(/<base href="[^"]*"\s*\/?>/i, '<base href="/web/app/">')
      .replace(/<title>[^<]*<\/title>/i, "<title>Teknodoz Remote · Tarayıcıdan bağlan</title>");
    headers.delete("Content-Length");
    headers.set("Cache-Control", "no-cache");
    return new Response(body, { status: upstream.status, headers });
  }
  return new Response(upstream.body, { status: upstream.status, headers });
}

// ---------------------------------------------------------------- shared layout

const CSS = `
:root{--bg:#fff;--fg:#020617;--card:#fff;--primary:#0f172a;--primary-fg:#f8fafc;--muted:#f1f5f9;--muted-fg:#64748b;--border:#e2e8f0;--ring:#94a3b8;--blue:#2D89FA;--purple:#AF2DFA;--header-bg:rgba(255,255,255,.85)}
.dark{--bg:#020617;--fg:#f8fafc;--card:#0f172a;--primary:#e2e8f0;--primary-fg:#0f172a;--muted:#1e293b;--muted-fg:#94a3b8;--border:rgba(255,255,255,.1);--ring:#475569;--header-bg:rgba(2,6,23,.8)}
*{box-sizing:border-box}html{scroll-behavior:smooth}
body{margin:0;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"Helvetica Neue","Noto Sans",Arial,sans-serif;background:var(--bg);color:var(--fg);line-height:1.6;-webkit-font-smoothing:antialiased}
a{color:inherit;text-decoration:none}
.wrap{max-width:1180px;margin:0 auto;padding:0 24px}
header.site{position:sticky;top:0;z-index:40;background:var(--header-bg);backdrop-filter:blur(20px);-webkit-backdrop-filter:blur(20px);border-bottom:1px solid var(--border)}
.hdr{display:flex;align-items:center;gap:20px;height:64px}
.brand{display:flex;align-items:center;gap:10px;min-width:max-content}
.brand .ic{width:34px;height:34px;border-radius:9px;background:#fff;border:1px solid var(--border);display:grid;place-items:center}
.brand .ic svg{width:26px;height:26px}
.brand b{display:block;font-size:15px;font-weight:800;letter-spacing:-.01em;line-height:1.15}
.brand small{display:block;font-size:11px;color:var(--muted-fg);line-height:1.2}
nav.main{display:flex;gap:4px;align-items:center;flex:1}
nav.main>a,nav.main>.mm>button{font:inherit;font-size:14px;font-weight:500;color:var(--muted-fg);padding:7px 12px;border-radius:8px;border:0;background:none;cursor:pointer;display:inline-flex;align-items:center;gap:4px}
nav.main>a:hover,nav.main>.mm>button:hover,nav.main>a.active,.mm.open>button{background:var(--muted);color:var(--fg)}
.mm{position:relative}
.mm-panel{position:absolute;left:-12px;top:calc(100% + 10px);width:760px;max-width:92vw;background:var(--card);border:1px solid var(--border);border-radius:14px;box-shadow:0 24px 60px -20px rgba(2,6,23,.35);padding:18px;display:none;grid-template-columns:1.1fr 1fr 1fr;gap:10px}
.mm.open .mm-panel{display:grid}
.mm-col h6{margin:4px 10px 8px;font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:var(--muted-fg)}
.mm-item{display:flex;gap:12px;padding:10px;border-radius:10px}
.mm-item:hover{background:var(--muted)}
.mm-item .i{width:34px;height:34px;flex:none;border-radius:8px;display:grid;place-items:center;background:var(--muted);font-size:17px}
.mm-item b{display:block;font-size:14px;font-weight:600}
.mm-item>span:last-child>span{display:block;font-size:12.5px;color:var(--muted-fg);line-height:1.4}
.mm-item b{color:var(--fg)}
.mm-feature{border-radius:12px;padding:16px;background:linear-gradient(140deg,rgba(45,137,250,.12),rgba(175,45,250,.12));border:1px solid var(--border);display:flex;flex-direction:column;gap:8px}
.mm-feature b{font-size:15px}.mm-feature p{margin:0;font-size:13px;color:var(--muted-fg)}
.hdr-right{display:flex;align-items:center;gap:8px;margin-left:auto}
.icon-btn{width:36px;height:36px;border-radius:8px;border:1px solid transparent;background:none;color:var(--fg);cursor:pointer;display:grid;place-items:center;font-size:16px}
.icon-btn:hover{background:var(--muted)}
.btn{display:inline-flex;align-items:center;gap:8px;padding:10px 16px;border-radius:8px;font:inherit;font-size:14px;font-weight:600;border:1px solid var(--border);background:var(--card);color:var(--fg);cursor:pointer;white-space:nowrap}
.btn:hover{background:var(--muted)}
.btn.primary{background:var(--primary);color:var(--primary-fg);border-color:transparent}
.btn.primary:hover{opacity:.9}
.btn.lg{padding:13px 20px;font-size:15px}
.burger{display:none}
.hero{display:grid;grid-template-columns:1.15fr 1fr;gap:56px;align-items:center;padding-top:72px;padding-bottom:56px}
.pill{display:inline-flex;align-items:center;gap:8px;font-size:12.5px;font-weight:500;border:1px solid var(--border);border-radius:999px;padding:5px 12px;color:var(--muted-fg);background:var(--card)}
.pill i{width:8px;height:8px;border-radius:50%;background:#22c55e;box-shadow:0 0 0 3px rgba(34,197,94,.2)}
h1{font-size:clamp(38px,6vw,64px);line-height:1.02;font-weight:900;letter-spacing:-.035em;margin:18px 0 18px}
h1 .g{background:linear-gradient(90deg,var(--blue),var(--purple));-webkit-background-clip:text;background-clip:text;color:transparent}
.lead{font-size:18px;color:var(--muted-fg);max-width:560px;margin:0 0 28px}
.cta{display:flex;gap:12px;flex-wrap:wrap}
.stats{display:flex;gap:56px;margin-top:44px;padding-top:24px;border-top:1px solid var(--border)}
.stats b{display:block;font-size:26px;font-weight:900;letter-spacing:-.02em}
.stats span{font-size:12.5px;color:var(--muted-fg)}
.card{background:var(--card);border:1px solid var(--border);border-radius:16px;box-shadow:0 20px 50px -24px rgba(2,6,23,.25)}
.demo{padding:20px}
.demo-top{display:flex;justify-content:space-between;align-items:center;font-size:13px;font-weight:600}
.tag{font-size:11.5px;font-weight:600;padding:3px 9px;border-radius:999px;background:var(--muted);color:var(--muted-fg)}
.tag.ok{background:rgba(34,197,94,.12);color:#16a34a}
.device{display:flex;gap:14px;align-items:center;margin:18px 0;padding:14px;border:1px solid var(--border);border-radius:12px}
.device .scr{width:56px;height:40px;border-radius:6px;background:linear-gradient(135deg,var(--blue),var(--purple));position:relative}
.device .scr:after{content:"";position:absolute;left:22px;bottom:-7px;width:12px;height:5px;border-radius:2px;background:var(--ring)}
.device b{display:block;font-size:14px}.device span{font-size:12.5px;color:var(--muted-fg);font-family:ui-monospace,Menlo,monospace}
.bars{display:grid;gap:12px}
.bar{display:grid;grid-template-columns:110px 1fr 56px;gap:10px;align-items:center;font-size:12.5px}
.bar .t{height:7px;border-radius:9px;background:var(--muted);overflow:hidden}
.bar .t i{display:block;height:100%;background:var(--primary);border-radius:9px}
.bar em{font-style:normal;text-align:right;font-weight:600}
.demo-actions{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:18px}
.demo-actions span{font-size:12.5px;text-align:center;border:1px solid var(--border);border-radius:8px;padding:8px 4px;font-weight:500}
section.blk{padding:76px 0;border-top:1px solid var(--border)}
.eyebrow{font-size:12px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:var(--muted-fg);text-align:center}
h2{font-size:clamp(28px,4vw,40px);font-weight:900;letter-spacing:-.03em;line-height:1.1;margin:10px auto 14px;text-align:center;max-width:760px}
.sub{color:var(--muted-fg);text-align:center;max-width:620px;margin:0 auto 40px}
.grid3{display:grid;grid-template-columns:repeat(3,1fr);gap:16px}
.feat{padding:22px}
.feat .n{width:36px;height:36px;border-radius:9px;background:var(--primary);color:var(--primary-fg);display:grid;place-items:center;font-weight:800;margin-bottom:14px}
.feat h3{margin:0 0 6px;font-size:17px;letter-spacing:-.01em}
.feat p{margin:0;color:var(--muted-fg);font-size:14.5px}
.dl{padding:24px;display:flex;flex-direction:column;gap:12px}
.dl .top{display:flex;justify-content:space-between;align-items:center}
.dl .emoji{font-size:28px}
.dl h3{margin:0;font-size:19px}.dl p{margin:0;color:var(--muted-fg);font-size:14px;flex:1}
.dl .btn{justify-content:center}
.two{display:grid;grid-template-columns:1fr 1fr;gap:16px}
ol.steps{margin:0;padding:0;list-style:none;counter-reset:s;display:grid;gap:10px}
ol.steps li{counter-increment:s;position:relative;padding:12px 14px 12px 50px;border:1px solid var(--border);border-radius:12px;background:var(--card);font-size:14.5px}
ol.steps li:before{content:counter(s);position:absolute;left:12px;top:11px;width:26px;height:26px;border-radius:7px;background:var(--muted);display:grid;place-items:center;font-weight:800;font-size:13px}
.kv{display:grid;gap:8px}
.field{display:flex;gap:10px;align-items:center;border:1px solid var(--border);border-radius:10px;padding:8px 8px 8px 14px;background:var(--card)}
.field label{font-size:12px;color:var(--muted-fg);min-width:84px}
.field code{flex:1;overflow-wrap:anywhere;font-size:13px;font-family:ui-monospace,Menlo,monospace}
.copy{font:inherit;font-size:12.5px;font-weight:600;border:1px solid var(--border);background:var(--muted);color:var(--fg);border-radius:7px;padding:6px 10px;cursor:pointer}
.copy.ok{background:#16a34a;color:#fff;border-color:transparent}
details{border:1px solid var(--border);border-radius:12px;padding:14px 18px;background:var(--card)}
details+details{margin-top:10px}
summary{cursor:pointer;font-weight:600;list-style:none;display:flex;justify-content:space-between}
summary::-webkit-details-marker{display:none}
summary:after{content:"+";color:var(--muted-fg);font-weight:400;font-size:20px;line-height:1}
details[open] summary:after{content:"–"}
details p{color:var(--muted-fg);margin:10px 0 0;font-size:14.5px}
.note{font-size:13px;color:var(--muted-fg)}
footer.site{border-top:1px solid var(--border);padding:56px 0 28px;margin-top:20px}
.fgrid{display:grid;grid-template-columns:1.5fr 1fr 1fr 1.1fr;gap:32px}
footer h5{font-size:13px;margin:0 0 14px;font-weight:700}
footer ul{list-style:none;margin:0;padding:0;display:grid;gap:9px}
footer li a,footer p{font-size:14px;color:var(--muted-fg)}
footer li a:hover{color:var(--fg)}
.fbottom{display:flex;justify-content:space-between;gap:16px;flex-wrap:wrap;margin-top:44px;padding-top:20px;border-top:1px solid var(--border);font-size:13px;color:var(--muted-fg)}
.fab{position:fixed;right:22px;bottom:22px;width:52px;height:52px;border-radius:50%;background:var(--primary);color:var(--primary-fg);display:grid;place-items:center;box-shadow:0 12px 30px -8px rgba(2,6,23,.5);z-index:50;font-size:22px}
@media (max-width:960px){
  .hero{grid-template-columns:1fr;gap:36px;padding-top:40px}
  .stats{gap:28px}
  .grid3,.two,.fgrid{grid-template-columns:1fr}
  nav.main{display:none;position:absolute;top:64px;left:0;right:0;flex-direction:column;align-items:stretch;background:var(--card);border-bottom:1px solid var(--border);padding:12px 16px}
  nav.main.show{display:flex}
  .mm-panel{position:static;width:auto;grid-template-columns:1fr;box-shadow:none;margin-top:6px}
  .burger{display:grid}
  .hdr-right .btn{display:none}
  .stats{gap:28px}
}
`;

const THEME_BOOT = `<script>try{var t=localStorage.getItem('td-theme');if(t==='dark'||(!t&&matchMedia('(prefers-color-scheme: dark)').matches))document.documentElement.classList.add('dark')}catch(e){}</script>`;

const IT_PANEL_URL = "https://uzak.ortakofis.org";

function header(active) {
  const a = (k) => (active === k ? ' class="active"' : "");
  return `<header class="site"><div class="wrap hdr">
  <a class="brand" href="/"><span class="ic">${ICON_SVG}</span><span><b>Teknodoz Remote</b><small>Uzaktan masaüstü</small></span></a>
  <nav class="main" id="nav">
    <a href="/"${a("home")}>Ana Sayfa</a>
    <div class="mm" id="mm">
      <button type="button" aria-expanded="false" aria-controls="mm-panel">Ürün <span aria-hidden="true">▾</span></button>
      <div class="mm-panel" id="mm-panel">
        <div class="mm-col"><h6>İndir ve bağlan</h6>
          <a class="mm-item" href="/dl/windows"><span class="i">⊞</span><span><b>Windows 10 / 11</b><span>Kurulum dosyası, sunucu ayarları hazır</span></span></a>
          <a class="mm-item" href="/dl/android"><span class="i">🤖</span><span><b>Android</b><span>APK · telefona kur, PC'ye bağlan</span></span></a>
          <a class="mm-item" href="/web/"><span class="i">🌐</span><span><b>Tarayıcıdan bağlan</b><span>Kurulum yok, her cihazdan</span></span></a>
          <a class="mm-item" href="/web/paylas"><span class="i">📤</span><span><b>Ekranını paylaş</b><span>Kurulumsuz destek al, sadece izleme</span></span></a>
          <a class="mm-item" href="${IT_PANEL_URL}" rel="noopener"><span class="i">🏢</span><span><b>Kurumsal / IT paneli</b><span>Tüm ofis PC'lerini tek panelden yönet</span></span></a>
        </div>
        <div class="mm-col"><h6>Rehberler</h6>
          <a class="mm-item" href="/#nasil"><span class="i">⚡</span><span><b>Nasıl çalışır</b><span>3 adımda ilk bağlantı</span></span></a>
          <a class="mm-item" href="/#telefon"><span class="i">📱</span><span><b>Telefona bağlan</b><span>Telefonu PC'den yönet</span></span></a>
          <a class="mm-item" href="/#ayarlar"><span class="i">🧩</span><span><b>Sunucu ayarları</b><span>ID, relay, API ve key</span></span></a>
          <a class="mm-item" href="/#sss"><span class="i">❓</span><span><b>Sık sorulanlar</b><span>Güvenlik, hız, sınırlar</span></span></a>
        </div>
        <div class="mm-feature"><span class="tag ok" style="align-self:flex-start">Açık kaynak</span><b>Kendi sunucunda, aracısız</b><p>Bağlantılar Teknodoz sunucusundan geçer, uçtan uca şifrelenir. Kaynak kodu herkese açık.</p><a class="btn" href="https://github.com/${TD_REPO}" rel="noopener">GitHub'da incele →</a></div>
      </div>
    </div>
    <a href="/#indir"${a("indir")}>İndir</a>
    <a href="/web/"${a("web")}>Tarayıcıdan bağlan</a>
    <a href="/#kurumsal">Kurumsal</a>
    <a href="/#guvenlik">Güvenlik</a>
    <a href="/#sss">SSS</a>
  </nav>
  <div class="hdr-right">
    <button class="icon-btn" id="theme" type="button" aria-label="Tema değiştir"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg></button>
    <a class="btn primary" href="/web/">Hemen bağlan →</a>
    <button class="icon-btn burger" id="burger" type="button" aria-label="Menü">☰</button>
  </div>
</div></header>`;
}

function footer(c) {
  const contact = [
    c.email && `<li><a href="mailto:${esc(c.email)}">${esc(c.email)}</a></li>`,
    c.phone && `<li><a href="tel:${esc(c.phone.replace(/\s/g, ""))}">${esc(c.phone)}</a></li>`,
    c.wa && `<li><a href="https://wa.me/${c.wa}" rel="noopener">WhatsApp</a></li>`,
    `<li><a href="https://ortakofis.org">Ortakofis</a></li>`,
  ].filter(Boolean).join("");
  return `<footer class="site"><div class="wrap">
  <div class="fgrid">
    <div><a class="brand" href="/"><span class="ic">${ICON_SVG}</span><span><b>Teknodoz Remote</b><small>Uzaktan masaüstü</small></span></a>
      <p style="margin-top:14px">IZM Game Studios, Teknodoz Remote ile bilgisayarına ve telefonuna her yerden, kendi sunucusu üzerinden güvenle bağlanmanı sağlar.</p>
      <p class="note">Bağlantılar uçtan uca şifrelidir; görüntü ve dosyalar sunucuda saklanmaz.</p></div>
    <div><h5>Sayfalar</h5><ul>
      <li><a href="/">Ana Sayfa</a></li><li><a href="/#indir">İndir</a></li><li><a href="/web/">Tarayıcıdan bağlan</a></li>
      <li><a href="/#nasil">Nasıl çalışır</a></li><li><a href="/#guvenlik">Güvenlik</a></li><li><a href="/#sss">SSS</a></li>
      <li><a href="/web/paylas">Ekranını paylaş</a></li><li><a href="/kvkk/ekran-paylasimi">KVKK Aydınlatma Metni</a></li></ul></div>
    <div><h5>Ürün</h5><ul>
      <li><a href="/dl/windows">Windows indir</a></li><li><a href="/dl/android">Android indir</a></li>
      <li><a href="/#telefon">Telefona bağlan</a></li><li><a href="/#ayarlar">Sunucu ayarları</a></li>
      <li><a href="${IT_PANEL_URL}" rel="noopener">Kurumsal / IT paneli</a></li>
      <li><a href="https://github.com/${TD_REPO}" rel="noopener">Kaynak kodu</a></li>
      <li><a href="https://teknodoz-dijital-analiz.ortakofis.org/">Dijital Analiz</a></li></ul></div>
    <div><h5>İletişim</h5><ul>${contact}</ul></div>
  </div>
  <div class="fbottom"><span>© ${new Date().getUTCFullYear()} IZM Game Studios · Tüm hakları saklıdır.</span>
    <span>Açık kaynak <a href="https://github.com/rustdesk/rustdesk" rel="noopener" style="text-decoration:underline">RustDesk</a> (AGPL-3.0) altyapısı üzerine kuruludur · <a href="#top" style="text-decoration:underline">Yukarı çık</a></span></div>
</div></footer>
${c.wa ? `<a class="fab" href="https://wa.me/${c.wa}" rel="noopener" aria-label="WhatsApp ile yaz">💬</a>` : ""}`;
}

const UI_SCRIPT = `<script>
(function(){
  var mm=document.getElementById('mm'),btn=mm.querySelector('button');
  btn.addEventListener('click',function(e){e.stopPropagation();var o=mm.classList.toggle('open');btn.setAttribute('aria-expanded',o)});
  if(matchMedia('(hover:hover)').matches){mm.addEventListener('mouseenter',function(){mm.classList.add('open')});mm.addEventListener('mouseleave',function(){mm.classList.remove('open')})}
  document.addEventListener('click',function(e){if(!mm.contains(e.target))mm.classList.remove('open')});
  document.addEventListener('keydown',function(e){if(e.key==='Escape')mm.classList.remove('open')});
  document.getElementById('burger').addEventListener('click',function(){document.getElementById('nav').classList.toggle('show')});
  document.getElementById('theme').addEventListener('click',function(){var d=document.documentElement.classList.toggle('dark');try{localStorage.setItem('td-theme',d?'dark':'light')}catch(e){}});
  var fs=document.getElementById('fs');if(fs)fs.addEventListener('click',function(){var f=document.getElementById('app');(f.requestFullscreen||f.webkitRequestFullscreen).call(f)});
  document.querySelectorAll('.copy').forEach(function(b){b.addEventListener('click',function(){
    var el=document.getElementById(b.dataset.copy),t=el.textContent.trim();
    var done=function(){b.textContent='Kopyalandı';b.classList.add('ok');setTimeout(function(){b.textContent='Kopyala';b.classList.remove('ok')},1600)};
    if(navigator.clipboard){navigator.clipboard.writeText(t).then(done,function(){})}else{var r=document.createRange();r.selectNodeContents(el);var s=getSelection();s.removeAllRanges();s.addRange(r);document.execCommand('copy');done()}
  })});
})();
</script>`;

function shell({ title, description, active, body, contact }) {
  return `<!DOCTYPE html><html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title><meta name="description" content="${description}"><meta name="theme-color" content="#0f172a">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">${THEME_BOOT}<style>${CSS}</style></head>
<body id="top">${header(active)}${body}${active === "web" ? "" : footer(contact)}${UI_SCRIPT}</body></html>`;
}

// ---------------------------------------------------------------- pages

function homePage(rel, contact) {
  const ver = rel.teknodoz ? `v${rel.version}` : `motor ${esc(rel.version)}`;
  const body = `<main>
<div class="wrap hero">
  <div>
    <span class="pill"><i></i>Sunucu çevrimiçi · ${SERVER_HOST}</span>
    <h1>Bilgisayarın <span class="g">her yerde</span> seninle.</h1>
    <p class="lead">Android telefonundan Windows 11 bilgisayarına, PC'den telefona ya da sadece tarayıcıdan bağlan. Bağlantılar aracı şirketlerden değil, Teknodoz'un kendi sunucusundan geçer.</p>
    <div class="cta"><a class="btn primary lg" href="/#indir">Ücretsiz indir →</a><a class="btn lg" href="/web/">🌐 Tarayıcıdan bağlan</a></div>
    <div class="stats"><div><b>3</b><span>platform</span></div><div><b>0 ₺</b><span>lisans ücreti</span></div><div><b>E2E</b><span>uçtan uca şifreli</span></div></div>
  </div>
  <div class="card demo" aria-hidden="true">
    <div class="demo-top"><span>Bağlantı paneli</span><span class="tag ok">Bağlı</span></div>
    <div class="device"><span class="scr"></span><div><b>Ofis PC · Windows 11</b><span>123 456 789</span></div></div>
    <div class="bars">
      <div class="bar">Gecikme<span class="t"><i style="width:22%"></i></span><em>24 ms</em></div>
      <div class="bar">Görüntü kalitesi<span class="t"><i style="width:86%"></i></span><em>%86</em></div>
      <div class="bar">Bant genişliği<span class="t"><i style="width:64%"></i></span><em>18 Mb</em></div>
      <div class="bar">Bağlantı<span class="t"><i style="width:100%"></i></span><em>P2P</em></div>
    </div>
    <div class="demo-actions"><span>Dosya aktar</span><span>Sohbet</span><span>Ekranı paylaş</span></div>
  </div>
</div>

<section class="blk" id="nasil"><div class="wrap">
  <div class="eyebrow">Nasıl kullanılır</div><h2>Üç adımda ilk bağlantı</h2><p class="sub">Hesap açmadan, port açmadan, ayar yapmadan.</p>
  <div class="grid3">
    <div class="card feat"><div class="n">1</div><h3>Kur</h3><p>Bağlanılacak cihaza Teknodoz Remote'u kur. Sunucu ayarları uygulamanın içinde gelir.</p></div>
    <div class="card feat"><div class="n">2</div><h3>Kimliği not al</h3><p>Uygulamada görünen 9 haneli Kimlik numarasını ve belirlediğin kalıcı parolayı not al.</p></div>
    <div class="card feat"><div class="n">3</div><h3>Bağlan</h3><p>Diğer cihazdan ya da tarayıcıdan Kimliği yaz, parolayı gir. Bu kadar.</p></div>
  </div>
</div></section>

<section class="blk" id="indir"><div class="wrap">
  <div class="eyebrow">İndir</div><h2>Her cihaz için Teknodoz Remote</h2><p class="sub">Güncel sürüm: <b>${ver}</b> · Uygulama yeni sürümleri kendisi haber verir.</p>
  <div class="grid3">
    <div class="card dl"><div class="top"><span class="emoji">⊞</span><span class="tag">Windows 10 / 11</span></div><h3>Masaüstü</h3><p>PC'ni uzaktan yönet ya da başka cihazlara bağlan. Dosya, sohbet, çoklu ekran.</p><a class="btn primary" href="/dl/windows">Windows için indir</a></div>
    <div class="card dl"><div class="top"><span class="emoji">🤖</span><span class="tag">Android 8+</span></div><h3>Mobil</h3><p>Telefonundan PC'ne bağlan ya da telefonunun ekranını paylaşıp uzaktan yönettir.</p><a class="btn primary" href="/dl/android">Android için indir</a></div>
    <div class="card dl"><div class="top"><span class="emoji">🌐</span><span class="tag">Kurulum yok</span></div><h3>Tarayıcı</h3><p>Herhangi bir bilgisayar veya telefondan, sadece tarayıcıyla kontrol et.</p><a class="btn" href="/web/">Tarayıcıdan bağlan</a></div>
  </div>
  <p class="note" style="text-align:center;margin-top:18px">Windows ilk açılışta SmartScreen uyarısı gösterebilir: “Ek bilgi → Yine de çalıştır”. Android'de “bilinmeyen kaynaklara izin ver” gerekebilir.</p>
</div></section>

<section class="blk" id="telefon"><div class="wrap">
  <div class="eyebrow">Telefona bağlan</div><h2>Telefonunu PC'den yönet</h2><p class="sub">Android cihazlar hem bağlanan hem bağlanılan taraf olabilir.</p>
  <div class="two">
    <ol class="steps">
      <li>Telefonda Teknodoz Remote → <b>Ekranı paylaş</b> sekmesi → <b>Servisi başlat</b>.</li>
      <li>Ekran kaydı iznini ver; dokunarak kontrol için <b>Giriş kontrolü</b>'nü aç ve Erişilebilirlik'ten izin ver.</li>
      <li>⋮ menüsünden <b>kalıcı parola</b> belirle; Pil ayarlarında uygulamayı <b>Kısıtlanmamış</b> yap.</li>
      <li>PC'den, başka telefondan ya da <a href="/web/" style="text-decoration:underline">tarayıcıdan</a> telefonun Kimliğiyle bağlan.</li>
    </ol>
    <div class="card feat"><h3>Bilmen gerekenler</h3><p>Telefon yeniden başladığında Android güvenlik gereği servisi bir kez elle başlatmanı ister. Bazı bankacılık uygulamaları ekranı siyah gösterir; bu normaldir.</p></div>
  </div>
</div></section>

<section class="blk" id="kurumsal"><div class="wrap">
  <div class="eyebrow">Kurumsal</div><h2>Ofisin tüm bilgisayarları tek panelde</h2><p class="sub">Tek tek ID ve parola yerine: cihazlara bir kez ajan kur, hepsini tarayıcıdan yönet. IT ekipleri ve çok şubeli ofisler için.</p>
  <div class="grid3">
    <div class="card feat"><h3>🖥️ Cihaz filosu</h3><p>Gruplar, çevrimiçi durumu, tek tıkla uzak masaüstü. Kullanıcı onayı ve yetki seviyeleri.</p></div>
    <div class="card feat"><h3>⌨️ Terminal ve dosya</h3><p>Ekrana dokunmadan PowerShell, dosya aktarımı ve olay günlükleri. Kullanıcıyı rahatsız etmeden bakım.</p></div>
    <div class="card feat"><h3>🛡️ Zorunlu 2FA</h3><p>İki adımlı doğrulama zorunlu, deneme sınırı ve şifreli günlük yedekler. Panel kendi sunucumuzda.</p></div>
  </div>
  <p style="text-align:center;margin-top:26px"><a class="btn primary" href="${IT_PANEL_URL}" rel="noopener">IT paneline git →</a></p>
</div></section>

<section class="blk" id="guvenlik"><div class="wrap">
  <div class="eyebrow">Güvenlik</div><h2>Veri senin sunucunda kalır</h2><p class="sub">Teknodoz Remote, bağlantı bilgilerini Türkiye'deki kendi sunucumuzda tutar.</p>
  <div class="grid3">
    <div class="card feat"><h3>🏠 Kendi sunucu</h3><p>Kimlik ve relay sunucusu Teknodoz'a ait. Üçüncü taraf bağlantı sağlayıcısı yok.</p></div>
    <div class="card feat"><h3>🔒 Uçtan uca şifreleme</h3><p>Sunucu anahtarı istemcilere gömülü; sahte sunucuya bağlanılamaz, trafik okunamaz.</p></div>
    <div class="card feat"><h3>⚡ Doğrudan bağlantı</h3><p>Ağ izin verdiğinde cihazlar doğrudan bağlanır; görüntü sunucudan bile geçmez.</p></div>
  </div>
</div></section>

<section class="blk" id="ayarlar"><div class="wrap">
  <div class="eyebrow">Sunucu ayarları</div><h2>Başka bir istemci mi kullanıyorsun?</h2><p class="sub">Teknodoz Remote'ta bunlar hazır gelir. Resmi RustDesk istemcisi kullanıyorsan aşağıdaki değerleri gir.</p>
  <div class="kv" style="max-width:760px;margin:0 auto">
    <div class="field"><label>Ayar kodu</label><code id="cfg">${CONFIG_STRING}</code><button class="copy" data-copy="cfg">Kopyala</button></div>
    <div class="field"><label>ID Server</label><code id="host">${SERVER_HOST}</code><button class="copy" data-copy="host">Kopyala</button></div>
    <div class="field"><label>Relay</label><code id="relay">${SERVER_HOST}</code><button class="copy" data-copy="relay">Kopyala</button></div>
    <div class="field"><label>API</label><code id="api">${API_SERVER}</code><button class="copy" data-copy="api">Kopyala</button></div>
    <div class="field"><label>Key</label><code id="key">${SERVER_KEY}</code><button class="copy" data-copy="key">Kopyala</button></div>
  </div>
  <p class="note" style="text-align:center">Bu değerler gizli değildir; cihazlarına erişim, belirlediğin parola ile korunur.</p>
</div></section>

<section class="blk" id="sss"><div class="wrap" style="max-width:820px">
  <div class="eyebrow">SSS</div><h2>Sık sorulan sorular</h2><p class="sub">Aradığını bulamazsan bize yaz.</p>
  <details><summary>Ücretli mi?</summary><p>Hayır. Teknodoz Remote ücretsizdir ve açık kaynak RustDesk altyapısı üzerine kuruludur.</p></details>
  <details><summary>Bilgisayar başında kimse yokken bağlanabilir miyim?</summary><p>Evet. Windows'ta “Windows ile başlat” açık ve kalıcı parola belirlenmiş olsun; bilgisayar uyku modunda olmamalı.</p></details>
  <details><summary>Tarayıcıdan hangi cihazlara bağlanabilirim?</summary><p>Teknodoz Remote kurulu Windows PC'lere ve ekran paylaşımı açık Android telefonlara. Tarayıcı yalnızca kontrol eden taraftır.</p></details>
  <details><summary>Ev internetimde port açmam gerekir mi?</summary><p>Hayır. Doğrudan bağlantı kurulamazsa trafik otomatik olarak Teknodoz relay sunucusu üzerinden geçer.</p></details>
  <details><summary>Güncellemeleri nasıl alırım?</summary><p>Uygulama açılışta yeni sürümü kontrol eder ve “Güncelle” ile indirir. Masaüstünde Yardım → Güncellemeleri denetle ile de bakabilirsin.</p></details>
</div></section>
</main>`;
  return shell({
    title: "Teknodoz Remote — Bilgisayarına her yerden bağlan",
    description: "Teknodoz Remote: Android, Windows 11 ve tarayıcıdan, kendi sunucusu üzerinden güvenli uzaktan masaüstü.",
    active: "home",
    body,
    contact,
  });
}

function webPage(contact) {
  const body = `<main style="height:calc(100vh - 65px);display:flex;flex-direction:column">
  <div class="wrap" style="width:100%;display:flex;gap:12px;align-items:center;justify-content:space-between;padding-top:10px;padding-bottom:10px;border-bottom:1px solid var(--border);flex-wrap:wrap">
    <div style="display:flex;gap:10px;align-items:center;font-size:13.5px"><span class="tag ok">Tarayıcı istemcisi</span><span class="note">Bağlanmak istediğin cihazın <b>Kimlik</b> numarasını yaz, parolayı gir. Tarayıcı yalnızca bağlanan taraf olabilir; destek almak için <b>Ekranımı paylaş</b>.</span></div>
    <div style="display:flex;gap:8px;flex-wrap:wrap"><a class="btn" href="/web/paylas" title="Kurulum gerekmez, karşı taraf sadece izler">📤 Ekranımı paylaş</a><a class="btn" href="/web/izle">👀 Paylaşılan ekranı izle</a><a class="btn" href="/#indir">Uygulamayı indir</a><button class="btn" id="fs" type="button">⛶ Tam ekran</button></div>
  </div>
  <iframe id="app" src="/web/app/" title="Teknodoz Remote tarayıcı istemcisi" style="flex:1;width:100%;border:0;background:#0b1220" allow="clipboard-read; clipboard-write; fullscreen; autoplay" allowfullscreen></iframe>
</main>`;
  return shell({
    title: "Tarayıcıdan bağlan · Teknodoz Remote",
    description: "Kurulum yapmadan, tarayıcıdan Teknodoz Remote cihazlarına bağlan.",
    active: "web",
    body,
    contact,
  });
}

function sharePage(contact) {
  return shell({ title: "Ekranını paylaş · Teknodoz Remote", description: "Kurulum yapmadan ekranını paylaş, destek veren kişi yalnızca izlesin.", active: "share", body: sharePageBody(), contact });
}

function watchPage(contact) {
  return shell({ title: "Paylaşılan ekranı izle · Teknodoz Remote", description: "Kod ve PIN ile paylaşılan ekranı tarayıcıdan izle.", active: "share", body: watchPageBody(), contact });
}

function kvkkSharePage(contact) {
  return shell({ title: "Ekran Paylaşımı Aydınlatma Metni · Teknodoz Remote", description: "KVKK md. 10 kapsamında ekran paylaşımı aydınlatma metni.", active: "kvkk", body: kvkkSharePageBody(contact), contact });
}

function htmlResponse(html) {
  return new Response(html, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "public, max-age=300",
      "Content-Security-Policy":
        "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data: 'self'; frame-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
      "X-Frame-Options": "DENY",
      ...SECURITY_HEADERS,
    },
  });
}

// ---------------------------------------------------------------- router

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const p = url.pathname;
    const contact = contactFrom(env || {});
    try {
      if (p === "/favicon.svg" || p === "/favicon.ico")
        return new Response(FAVICON, { headers: { "Content-Type": "image/svg+xml", "Cache-Control": "public, max-age=86400" } });
      if (p === "/web") return Response.redirect(`${url.origin}/web/`, 301);
      if (p === "/web/" || p === "/web/index.html") return htmlResponse(webPage(contact));
      if (p === "/web/app") return Response.redirect(`${url.origin}/web/app/`, 301);
      if (p.startsWith("/web/app/") || p.startsWith("/hbbs") || p.startsWith("/hbbr")) return await handleWebApp(request, url);
      if (p === "/web/paylas") return htmlResponse(sharePage(contact));
      if (p === "/web/izle") return htmlResponse(watchPage(contact));
      if (p === "/kvkk/ekran-paylasimi") return htmlResponse(kvkkSharePage(contact));
      if (p.startsWith("/api/share/")) return await handleShareApi(request, env || {}, url);
      if (p.startsWith("/web/")) return Response.redirect(`${url.origin}/web/`, 302);
      if (p === "/dl/windows") return await handleDownload("windows", ctx);
      if (p === "/dl/android") return await handleDownload("android", ctx);
      if (p === "/api/update") {
        const r = await getLatestRelease(ctx);
        const has = (k) => r.assets.some((a) => ASSET_MATCHERS[k](a.name));
        const downloads = {};
        if (r.teknodoz && has("windows")) downloads.windows = `${url.origin}/dl/windows`;
        if (r.teknodoz && has("android")) downloads.android = `${url.origin}/dl/android`;
        return Response.json(
          { build: r.teknodoz ? r.build : 0, version: r.teknodoz ? r.version : "", engine: r.teknodoz ? undefined : r.tag, downloads, notes: "" },
          { headers: { "Cache-Control": "no-store", ...SECURITY_HEADERS } }
        );
      }
      if (p === "/api/version") {
        const r = await getLatestRelease(ctx);
        return Response.json({ version: r.tag, teknodoz: r.teknodoz, server: SERVER_HOST });
      }
      if (p === "/" || p === "/index.html") {
        let rel = { version: "güncel", teknodoz: false, assets: [] };
        try { rel = await getLatestRelease(ctx); } catch (_) {}
        return htmlResponse(homePage(rel, contact));
      }
      return new Response("Bulunamadı", { status: 404, headers: SECURITY_HEADERS });
    } catch (err) {
      return new Response("Geçici bir sorun oluştu, lütfen tekrar deneyin.", { status: 502, headers: SECURITY_HEADERS });
    }
  },
};
