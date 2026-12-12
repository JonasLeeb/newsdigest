"use strict";
/* AI tab — public list of what AI has achieved, from site/data/ai.json (newsdigest/aiprogress.py). */

const AI = { data: null, field: "all", major: false };
const ST = {
  claimed: ["Claimed", "Announced, not yet checked by others"],
  "peer-reviewed": ["Peer-reviewed", "Published in a reviewed venue"],
  verified: ["Verified", "Independently checked"],
  deployed: ["In use", "Deployed in the real world"],
  disputed: ["Disputed", "Serious published doubts"],
  refuted: ["Refuted", "Shown to be wrong"],
};
try { Object.assign(AI, JSON.parse(localStorage.getItem("ai_f") || "{}"), { data: null }); } catch (e) { /* ignore */ }

async function aiLoad() {
  if (AI.data && Date.now() - AI.loaded < 30 * 60000) return;
  const r = await fetch("data/ai.json", { cache: "no-cache" });
  if (!r.ok) throw new Error(`data/ai.json: ${r.status}`);
  AI.data = await r.json();
  AI.loaded = Date.now();
}

const fmtDay = (d) => new Date(d + "T12:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
const stChip = (s) => `<span class="chip st-${esc(s)}" title="${esc((ST[s] || [])[1] || "")}">${esc((ST[s] || [s])[0])}</span>`;

function aiCards() {
  return AI.data.cards.filter((c) => (AI.field === "all" || c.field === AI.field) && (!AI.major || c.importance >= 4));
}

function aiCard(c) {
  return `<a class="card ai-card imp${c.importance}" href="#aicard/${encodeURIComponent(c.key)}">
    <div class="meta"><span>${fmtDay(c.date)}</span>${stChip(c.status)}<span class="chip">${esc(c.field)}</span>
      <span>· ${c.sources.length} ${c.sources.length === 1 ? "source" : "sources"}</span></div>
    <h3>${esc(c.headline)}</h3>
    ${c.what ? `<p class="sum">${esc(c.what)}</p>` : ""}
    ${c.who ? `<p class="who">${esc(c.who)}</p>` : ""}
  </a>`;
}

function viewAI() {
  if (!AI.data) return `<div class="head"><h1>AI progress</h1></div><p class="loading">Loading…</p>`;
  const all = AI.data.cards;
  const used = AI.data.fields.filter((f) => all.some((c) => c.field === f));
  const shown = aiCards();
  const groups = [["Last 7 days", 7], ["Last 30 days", 30], ["Earlier", Infinity]];
  let prev = 0, body = "";
  for (const [label, days] of groups) {
    const g = shown.filter((c) => { const age = (Date.now() - new Date(c.date + "T12:00:00")) / 864e5; return age >= prev && age < days; });
    if (g.length) body += `<section><h2>${label}</h2>${g.map(aiCard).join("")}</section>`;
    prev = days;
  }
  return `<div class="head"><h1>AI progress</h1>
      <select class="iconbtn" id="aifield" aria-label="Field"><option value="all">All fields</option>${
        used.map((f) => `<option ${f === AI.field ? "selected" : ""}>${esc(f)}</option>`).join("")}</select></div>
    <p class="sub">Updated ${clock(AI.data.generated)} · ${all.length} achievements, checked by Claude against the news</p>
    <section><div class="seg"><button data-aimajor="0" class="${AI.major ? "" : "on"}">Everything</button>
      <button data-aimajor="1" class="${AI.major ? "on" : ""}">Major only</button></div></section>
    ${body || `<p class="empty">${all.length ? "Nothing in this filter." : "The list fills on the next runs."}</p>`}
    <p class="foot">Status follows the newest report: <b>claimed</b> means announced but not yet checked by others.
      Headlines and summaries are written by Claude from the linked articles, so open the sources before relying on one.</p>`;
}

function aiSheet(key) {
  const c = AI.data && AI.data.cards.find((x) => x.key === key);
  if (!c) return `<p class="empty">Not found.</p>`;
  const src = [...c.sources].sort((a, b) => b.published.localeCompare(a.published)).map((s) => `
    <a class="art" href="${esc(s.link)}" target="_blank" rel="noopener">
      <small><b>${esc(s.outlet)}</b>${stChip(s.status)}<span>${fmtDay(s.published.slice(0, 10))}</span></small>${esc(s.title)}</a>`).join("");
  const hist = (c.history || []).map((h) => `<li>${fmtDay(h.date)}: ${stChip(h.status)} <span>${esc(h.outlet)}</span></li>`).join("");
  return `<div class="detail">
    <div class="meta">${stChip(c.status)}<span class="chip">${esc(c.field)}</span><span>${fmtDay(c.date)}</span></div>
    <h2>${esc(c.headline)}</h2>
    ${c.what ? `<p class="sum">${esc(c.what)}</p>` : ""}
    ${c.why ? `<div class="box"><h4>Why it matters</h4><p>${esc(c.why)}</p></div>` : ""}
    <div class="box facts"><div><b>${esc(c.who || "—")}</b>who</div><div><b>${esc((ST[c.status] || [c.status])[0])}</b>${esc((ST[c.status] || [])[1] || "status")}</div></div>
    ${hist ? `<div class="box"><h4>Status changes</h4><ul class="hist-list">${hist}</ul></div>` : ""}
    <div class="box"><h4>Sources</h4>${src}</div>
  </div>`;
}

function aiAfter() {
  if (AI.data) return;
  aiLoad().then(() => { if (S.tab === "ai" && !S.sheetOpen) route(); })
    .catch((e) => { $("#view").innerHTML = `<div class="head"><h1>AI progress</h1></div><p class="empty">Could not load (${esc(e.message)}).</p>`; });
}
const aiSave = () => { try { localStorage.setItem("ai_f", JSON.stringify({ field: AI.field, major: AI.major })); } catch (e) { /* ignore */ } };

document.addEventListener("change", (e) => {
  if (e.target.id === "aifield") { AI.field = e.target.value; aiSave(); route(); }
});
document.addEventListener("click", (e) => {
  const b = e.target.closest("button[data-aimajor]");
  if (b) { AI.major = b.dataset.aimajor === "1"; aiSave(); route(); }
});

window.RadarRoutes = Object.assign(window.RadarRoutes || {}, {
  ai: { kind: "tab", render: viewAI, after: aiAfter },
  aicard: { kind: "sheet", title: () => "Achievement", render: (k) => aiSheet(decodeURIComponent(k || "")),
    guard: () => { if (!AI.data) aiLoad().then(() => route()).catch(() => {}); return true; } },
});
// Opened straight on #ai or #aicard (app.js routed before this file loaded): route again.
if (/^#ai/.test(location.hash) && S.data) route();
