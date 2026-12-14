/* RoadMate Admin v2 (Dec 2026). Every bit of data comes from admin_* database
   functions that refuse anyone who isn't on the admin list. No secret keys here. */
"use strict";
const SB_URL = "https://wyljntcvemegfogokwbi.supabase.co";
const SB_KEY = "sb_publishable_BCrY1y03auKd904Gxz9KdA_S2xg8pc4";
const TZ = "America/Halifax";
const HALIFAX = [-63.5752, 44.6488];
const OFM = "https://tiles.openfreemap.org/styles/";

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const money = (v) => (v == null ? "–" : "$" + Number(v).toLocaleString("en-CA", { minimumFractionDigits: Number(v) % 1 ? 2 : 0, maximumFractionDigits: 2 }));
const plural = (n, w) => n + " " + w + (n === 1 ? "" : "s");

/* ---------- icons ---------- */
const IC = {
  idcard: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2.5"/><circle cx="9" cy="11" r="2.2"/><path d="M5.8 16c.6-1.5 1.8-2.3 3.2-2.3s2.6.8 3.2 2.3M14.5 10h4M14.5 13.5h3"/></svg>',
  pulse: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12h4l3-7 4 14 3-7h4"/></svg>',
  list: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/></svg>',
  users: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.4 3.4-5 6.5-5s5.7 1.6 6.5 5"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18.5 15.3c1.6.7 2.6 2.3 3 4.7"/></svg>',
  shield: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M12 3l8 3v6c0 4.6-3.3 8-8 9-4.7-1-8-4.4-8-9V6z"/></svg>',
  chart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 20V10M10 20V4M16 20v-7M21 20H3"/></svg>',
  moon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>',
  out: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 16l-4-4 4-4M6 12h10"/></svg>',
  chat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M20 12a7.5 7.5 0 0 1-11 6.6L4 20l1.4-4.6A7.5 7.5 0 1 1 20 12z"/></svg>',
  x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
};
function paintIcons(root = document) { $$("[data-ic]", root).forEach((el) => { if (!el.innerHTML) el.innerHTML = IC[el.dataset.ic] || ""; }); }

/* ---------- time ---------- */
const fmtDT = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
const fmtD = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, month: "short", day: "numeric", year: "numeric" });
const fmtT = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, hour: "numeric", minute: "2-digit" });
function dt(v) { return v ? fmtDT.format(new Date(v)) : "–"; }
function day(v) { return v ? fmtD.format(new Date(v)) : "–"; }
function mins(a, b = Date.now()) { return Math.max(0, Math.round((new Date(b) - new Date(a)) / 60000)); }
function ago(v) {
  if (!v) return "never";
  const m = mins(v);
  if (m < 1) return "just now";
  if (m < 60) return m + " min ago";
  const h = Math.round(m / 60);
  if (h < 24) return h + " h ago";
  const d = Math.round(h / 24);
  return d < 30 ? plural(d, "day") + " ago" : day(v);
}
function dur(m) { return m < 60 ? m + " min" : Math.floor(m / 60) + " h " + (m % 60) + " min"; }

/* ---------- labels ---------- */
const REQ_LABEL = { open: "Waiting", accepted: "Matched", resolved: "Done", cancelled: "Cancelled" };
const ACC_LABEL = { active: "Active", warned: "Warned", paused: "Paused", banned: "Banned" };
const pillReq = (s) => `<span class="pill p-${esc(s)}">${esc(REQ_LABEL[s] || s)}</span>`;
const pillAcc = (s) => `<span class="pill p-${esc(s || "active")}">${esc(ACC_LABEL[s || "active"] || s)}</span>`;
const stars = (n) => n == null ? '<span class="faint">no rating</span>' : `<span class="stars" aria-label="${Number(n).toFixed(1)} stars">★</span> ${Number(n).toFixed(1)}`;
const initial = (n) => esc(String(n || "?").trim().charAt(0).toUpperCase() || "?");
const avatar = (name, photo, big) => photo && /^data:image\/|^https:\/\//.test(photo)
  ? `<img class="avatar${big ? " big" : ""}" src="${esc(photo)}" alt="">` : `<span class="avatar${big ? " big" : ""}">${initial(name)}</span>`;

/* ---------- small UI helpers ---------- */
let toastT;
function toast(msg, err) { const t = $("#toast"); t.textContent = msg; t.className = "toast" + (err ? " err" : ""); clearTimeout(toastT); toastT = setTimeout(() => t.classList.add("hidden"), 3200); }
function errMsg(e) { const m = (e && (e.message || e.error_description)) || String(e || ""); return m.replace(/^.*?P0001:\s*/, "") || "Something went wrong."; }
function confirmBox({ title, text, yes, danger, note, notePh }) {
  return new Promise((done) => {
    $("#m-title").textContent = title; $("#m-text").textContent = text || "";
    const n = $("#m-note"); n.value = ""; n.placeholder = notePh || "Note (optional)"; n.classList.toggle("hidden", !note);
    const y = $("#m-yes"); y.textContent = yes; y.className = "btn" + (danger ? " danger" : "");
    $("#modal").classList.remove("hidden"); (note ? n : y).focus();
    const close = (v) => { $("#modal").classList.add("hidden"); y.onclick = null; $("#m-no").onclick = null; done(v); };
    y.onclick = () => close({ ok: true, note: n.value.trim() });
    $("#m-no").onclick = () => close(null);
  });
}
function empty(msg) { return `<div class="empty">${esc(msg)}</div>`; }

/* ---------- Supabase ---------- */
let sb, me = null;
async function rpc(name, args) {
  const { data, error } = await sb.rpc(name, args || {});
  if (error) throw error;
  return data;
}

async function start() {
  paintIcons();
  if (!window.supabase || !window.supabase.createClient) { bootDone(); showGate("Couldn't load the sign-in library. Check your connection and refresh."); return; }
  sb = window.supabase.createClient(SB_URL, SB_KEY, { auth: { storageKey: "rm-admin-auth", persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
  sb.auth.onAuthStateChange((ev) => { if (ev === "SIGNED_OUT") { me = null; showGate(); } });
  const { data } = await sb.auth.getSession();
  if (data && data.session) await enter(); else showGate();
  bootDone();
}
function bootDone() { const b = $("#boot"); b.classList.add("out"); setTimeout(() => b.remove(), 300); }
function showGate(msg) {
  ["#shell", "#denied"].forEach((s) => $(s).classList.add("hidden"));
  $("#gate").classList.remove("hidden");
  const m = $("#g-msg"); m.textContent = msg || ""; m.classList.toggle("hidden", !msg);
}
async function enter() {
  try { me = await rpc("admin_me"); } catch (e) { showGate(errMsg(e)); return; }
  if (!me || !me.admin) {
    $("#gate").classList.add("hidden"); $("#shell").classList.add("hidden");
    $("#d-email").textContent = (me && me.email) || "this account"; $("#denied").classList.remove("hidden"); return;
  }
  $("#gate").classList.add("hidden"); $("#denied").classList.add("hidden"); $("#shell").classList.remove("hidden");
  $("#who").textContent = me.email || "";
  route();
  refreshBadges();
  setInterval(refreshBadges, 60000);
}

$("#g-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const b = $("#g-submit"); b.disabled = true;
  try {
    const { error } = await sb.auth.signInWithPassword({ email: $("#g-email").value.trim(), password: $("#g-pass").value });
    if (error) throw error;
    await enter();
  } catch (err) { showGate(/invalid/i.test(errMsg(err)) ? "That email and password don't match." : errMsg(err)); }
  finally { b.disabled = false; }
});
$("#g-google").onclick = async () => {
  const { error } = await sb.auth.signInWithOAuth({ provider: "google", options: { redirectTo: location.origin + location.pathname, queryParams: { prompt: "select_account" } } });
  if (error) showGate(errMsg(error));
};
const signOut = async () => { await sb.auth.signOut(); location.hash = ""; };
$("#d-out").onclick = signOut;
$("#btn-out").onclick = signOut;
$("#btn-theme").onclick = () => {
  const l = document.documentElement.classList.toggle("light");
  try { localStorage.setItem("rma-theme", l ? "light" : "dark"); } catch (e) {}
  if (map) { map.setStyle(OFM + (l ? "positron" : "dark")); }
};

/* ---------- routing ---------- */
const SECTIONS = ["live", "requests", "people", "safety", "mates", "support", "numbers"];
let current = null;
function route() {
  if (!me || !me.admin) return;
  const h = location.hash.replace(/^#/, "");
  const [sec, id] = h.split("/");
  if (sec === "request" && id) { if (!current) show("requests"); openRequest(id); return; }
  if (sec === "person" && id) { if (!current) show("people"); openPerson(id); return; }
  closeDrawer(true);
  show(SECTIONS.includes(sec) ? sec : "live");
}
window.addEventListener("hashchange", route);
function show(sec) {
  const changed = current !== sec; current = sec;
  SECTIONS.forEach((s) => $("#s-" + s).classList.toggle("hidden", s !== sec));
  $$("[data-sec]").forEach((a) => a.classList.toggle("on", a.dataset.sec === sec));
  clearInterval(liveTimer);
  if (sec === "live") { loadLive(); liveTimer = setInterval(loadLive, 15000); }
  else if (!changed) return;
  else if (sec === "requests") loadRequests(true);
  else if (sec === "people") loadPeople();
  else if (sec === "safety") loadSafety();
  else if (sec === "numbers") loadNumbers();
  else if (sec === "support") loadSupport();
  else if (sec === "mates") loadMates();
}
document.addEventListener("visibilitychange", () => { if (!document.hidden && current === "live") loadLive(); });

async function refreshBadges() {
  try {
    const ma = await rpc("admin_mate_applications", { p_all: false });
    const n = (ma || []).length;
    ["#b-mates", "#b-mates-m"].forEach((id) => { const b = $(id); b.textContent = n; b.classList.toggle("hidden", !n); });
  } catch (e) {}
  try {
    const su = await rpc("admin_support", { p_status: "open" });
    const n = (su || []).length;
    ["#b-support", "#b-support-m"].forEach((id) => { const b = $(id); b.textContent = n; b.classList.toggle("hidden", !n); });
  } catch (e) {}
  try {
    const s = await rpc("admin_safety");
    const n = (s.reports || []).filter((r) => !r.reviewed).length + (s.accounts || []).filter((a) => a.status === "paused").length;
    ["#b-safety", "#b-safety-m"].forEach((id) => { const b = $(id); b.textContent = n; b.classList.toggle("hidden", !n); });
  } catch (e) {}
}

/* ========== LIVE ========== */
let map = null, mapOK = false, liveTimer = null, markers = [], fitted = false, lastLive = null;
function ensureMap() {
  if (map || !window.maplibregl) { if (!window.maplibregl) $("#map-note").classList.remove("hidden"); return; }
  try {
    map = new maplibregl.Map({ container: "map", style: OFM + (document.documentElement.classList.contains("light") ? "positron" : "dark"),
      center: HALIFAX, zoom: 10.5, attributionControl: { compact: true }, dragRotate: false, pitchWithRotate: false });
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
    map.on("load", () => { mapOK = true; if (lastLive) drawMap(lastLive); });
    map.on("error", (e) => { if (!mapOK && /style|fetch|Failed/i.test(String((e.error && e.error.message) || ""))) $("#map-note").classList.remove("hidden"); });
  } catch (e) { map = null; $("#map-note").classList.remove("hidden"); }
}
function stuckReasons(j) {
  const out = [];
  const since = j.reopened_at || j.created_at;
  if (j.status === "open" && mins(since) >= 10) out.push(["red", `Waiting ${dur(mins(since))} with no helper`]);
  if (j.status === "accepted") {
    if (!j.arrived_at && j.accepted_at && mins(j.accepted_at) >= 45) out.push(["warn", `Helper hasn't arrived ${dur(mins(j.accepted_at))} after matching`]);
    const one = (j.done_req && !j.done_help) || (!j.done_req && j.done_help);
    const at = j.done_req || j.done_help;
    if (one && mins(at) >= 30) out.push(["warn", `Only the ${j.done_req ? "requester" : "helper"} tapped Done, ${dur(mins(at))} ago`]);
    if (j.accepted_at && mins(j.accepted_at) >= 180) out.push(["red", `Matched for ${dur(mins(j.accepted_at))} and still open`]);
  }
  if (j.price_change) out.push(["warn", `Price change waiting: ${money(j.price_change.from)} → ${money(j.price_change.to)}`]);
  return out;
}
async function loadLive() {
  ensureMap();
  try {
    const d = await rpc("admin_live");
    lastLive = d;
    const jobs = d.jobs || [], helpers = d.helpers || [];
    const open = jobs.filter((j) => j.status === "open"), active = jobs.filter((j) => j.status === "accepted");
    $("#k-open").textContent = open.length; $("#k-active").textContent = active.length; $("#k-helpers").textContent = helpers.length;
    const bl = $("#b-live"); bl.textContent = jobs.length; bl.classList.toggle("hidden", !jobs.length);
    $("#live-upd").textContent = "Updated " + fmtT.format(new Date()) + " · refreshes every 15 seconds";
    const alerts = jobs.flatMap((j) => stuckReasons(j).map(([k, t]) => ({ k, t, j })));
    $("#live-alerts").innerHTML = alerts.map((a) => `<button class="alert ${a.k === "warn" ? "warn" : ""}" data-req="${esc(a.j.id)}"><b>${esc(a.j.type)}</b>&nbsp;· ${esc(a.t)}</button>`).join("");
    $("#live-jobs").innerHTML = jobs.length ? jobs.map((j) => {
      const since = j.reopened_at || j.created_at;
      const who = j.helper ? `${esc(j.requester.name)} ← ${esc(j.helper.name)}` : esc(j.requester.name);
      const extra = [];
      if (j.status === "open") extra.push("waiting " + dur(mins(since)));
      if (j.counters) extra.push(plural(j.counters, "counter-offer"));
      if (j.arrived_at) extra.push("helper arrived");
      if (j.done_req || j.done_help) extra.push((j.done_req && j.done_help) ? "both tapped Done" : (j.done_req ? "requester" : "helper") + " tapped Done");
      if (j.status === "accepted" && j.accepted_at) extra.push("matched " + ago(j.accepted_at));
      return `<button class="item" data-req="${esc(j.id)}" data-fly="${j.lng},${j.lat}"><div class="body">
        <div class="top"><b>${esc(j.type)}</b>${pillReq(j.status)}<span class="faint small">${money(j.offer)}</span></div>
        <div class="meta">${who}</div><div class="meta faint">${esc(extra.join(" · "))}</div></div></button>`;
    }).join("") : empty("No open or active jobs right now.");
    $("#live-helpers").innerHTML = helpers.length ? helpers.map((h) => `<button class="item" data-person="${esc(h.id)}" ${h.lat ? `data-fly="${h.lng},${h.lat}"` : ""}>
        ${avatar(h.name)}<div class="body"><div class="top"><b>${esc(h.name)}</b>${h.busy ? '<span class="pill">On a job</span>' : '<span class="pill p-online">Available</span>'}${h.verified ? '<span class="pill p-verified">Verified</span>' : ""}</div>
        <div class="meta">${stars(h.rating)} · ${plural(h.helps || 0, "help")} · seen ${esc(ago(h.seen))}${h.radius_km ? " · " + Number(h.radius_km) + " km range" : ""}</div></div></button>`).join("")
      : empty("No helpers online right now.");
    if (mapOK) drawMap(d);
  } catch (e) { $("#live-upd").textContent = "Couldn't refresh: " + errMsg(e); }
}
function mkEl(cls, label, inner) {
  const el = document.createElement("div"); el.className = "mk";
  el.innerHTML = `<div class="${cls}">${inner || ""}</div>` + (label ? `<div class="mk-label">${esc(label)}</div>` : "");
  return el;
}
function drawMap(d) {
  markers.forEach((m) => m.remove()); markers = [];
  const pts = [];
  const add = (lng, lat, el, onClick) => {
    if (lat == null || lng == null) return;
    const m = new maplibregl.Marker({ element: el }).setLngLat([lng, lat]).addTo(map);
    if (onClick) el.addEventListener("click", (e) => { e.stopPropagation(); onClick(); });
    markers.push(m); pts.push([lng, lat]);
  };
  const tracked = new Set((d.jobs || []).filter((j) => j.helper && (j.positions || []).some((p) => p.who === "helper")).map((j) => j.helper.id));
  (d.helpers || []).filter((h) => !tracked.has(h.id)).forEach((h) => add(h.lng, h.lat, mkEl("mk-helper" + (h.busy ? " busy" : ""), h.name), () => (location.hash = "person/" + h.id)));
  (d.jobs || []).forEach((j) => {
    add(j.lng, j.lat, mkEl("mk-req " + j.status, j.status === "open" ? j.type + " · " + money(j.offer) : "", "<span>$</span>"), () => (location.hash = "request/" + j.id));
    (j.positions || []).forEach((p) => add(p.lng, p.lat, mkEl("mk-pos" + (p.who === "requester" ? " req" : ""),
      (p.who === "requester" ? j.requester.name : (j.helper && j.helper.name) || "Helper") + " · " + ago(p.at))));
  });
  if (!fitted && pts.length) {
    fitted = true;
    if (pts.length === 1) map.jumpTo({ center: pts[0], zoom: 13 });
    else { const b = new maplibregl.LngLatBounds(pts[0], pts[0]); pts.forEach((p) => b.extend(p)); map.fitBounds(b, { padding: 70, maxZoom: 14, duration: 0 }); }
  }
}
$("#live-refresh").onclick = loadLive;

/* clicks on any list item */
document.addEventListener("click", (e) => {
  const fly = e.target.closest("[data-fly]");
  if (fly && current === "live" && map && mapOK) { const [lng, lat] = fly.dataset.fly.split(",").map(Number); if (isFinite(lat) && isFinite(lng)) map.flyTo({ center: [lng, lat], zoom: 14 }); }
  const r = e.target.closest("[data-req]"); if (r && !e.target.closest("[data-act]")) { location.hash = "request/" + r.dataset.req; return; }
  const p = e.target.closest("[data-person]"); if (p && !e.target.closest("[data-act]")) { location.hash = "person/" + p.dataset.person; }
});

/* ========== REQUESTS ========== */
let rqOffset = 0, rqTimer;
async function loadRequests(reset) {
  if (reset) rqOffset = 0;
  const q = $("#rq-q").value.trim(), st = $("#rq-status .on").dataset.v;
  const box = $("#rq-list");
  if (reset) box.innerHTML = empty("Loading…");
  try {
    const rows = await rpc("admin_requests", { p_q: q || null, p_status: st || null, p_limit: 50, p_offset: rqOffset });
    const html = rows.map((r) => `<tr data-req="${esc(r.id)}">
      <td><b>${esc(r.type)}</b><div class="tiny faint">${esc(r.id.slice(0, 8))}</div></td>
      <td>${pillReq(r.status)}</td>
      <td>${esc(r.requester.name)}${r.helper ? ` <span class="faint">←</span> ${esc(r.helper.name)}` : ""}${r.status === "cancelled" && r.cancel_reason ? `<div class="tiny faint">${esc(r.cancel_reason)}${r.cancelled_by ? " · by " + esc(r.cancelled_by) : ""}</div>` : ""}</td>
      <td class="n">${money(r.offer)}</td><td class="n hide-s">${esc(dt(r.created_at))}</td></tr>`).join("");
    if (reset || !$("#rq-list tbody")) {
      box.innerHTML = rows.length ? `<table><thead><tr><th>Help</th><th>Status</th><th>People</th><th class="n">Price</th><th class="n hide-s">Posted</th></tr></thead><tbody>${html}</tbody></table>` : empty("No requests match.");
    } else $("#rq-list tbody").insertAdjacentHTML("beforeend", html);
    rqOffset += rows.length;
    $("#rq-more").classList.toggle("hidden", rows.length < 50);
  } catch (e) { box.innerHTML = empty("Couldn't load: " + errMsg(e)); }
}
$("#rq-q").addEventListener("input", () => { clearTimeout(rqTimer); rqTimer = setTimeout(() => loadRequests(true), 300); });
$("#rq-more").onclick = () => loadRequests(false);
segment("#rq-status", () => loadRequests(true));
function segment(sel, cb) { $$(sel + " button").forEach((b) => (b.onclick = () => { $$(sel + " button").forEach((x) => x.classList.toggle("on", x === b)); cb(b.dataset.v); })); }

/* ---------- drawer ---------- */
function openDrawer(title, html) {
  $("#dr-title").innerHTML = title; $("#dr-body").innerHTML = html;
  $("#drawer").classList.remove("hidden"); $("#scrim").classList.remove("hidden");
}
function closeDrawer(silent) {
  $("#drawer").classList.add("hidden"); $("#scrim").classList.add("hidden");
  if (!silent && /^#(request|person)\//.test(location.hash)) history.length > 1 ? history.back() : (location.hash = current || "live");
}
$("#dr-close").onclick = () => closeDrawer();
$("#scrim").onclick = () => closeDrawer();
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("#modal").classList.contains("hidden")) $("#m-no").click(); else if (e.key === "Escape" && !$("#drawer").classList.contains("hidden")) closeDrawer(); });

async function openRequest(id) {
  openDrawer("<h2>Request</h2>", empty("Loading…"));
  let d;
  try { d = await rpc("admin_request", { p_id: id }); } catch (e) { $("#dr-body").innerHTML = empty(errMsg(e)); return; }
  const r = d.request, q = d.requester, h = d.helper;
  const ev = [];
  const push = (at, cls, text, sub) => at && ev.push({ at, cls, text, sub });
  push(r.created_at, "amber", `${esc(q.name)} asked for help: ${esc(r.type)}`);
  (d.counters || []).forEach((c) => {
    push(c.at, "", `${esc(c.helper)} offered ${money(c.amount)}`, { pending: "Waiting for an answer", accepted: "Agreed", declined: "Declined", withdrawn: "Withdrawn by helper", expired: "Expired" }[c.status] || c.status);
  });
  (d.excluded || []).forEach((x) => push(x.at, "red", `${esc(x.helper)} was taken off this request`, x.reason));
  push(r.reopened_at, "amber", "Request reopened and sent out again");
  push(r.accepted_at, "blue", `${esc(h ? h.name : "A helper")} took the job`);
  push(r.arrived_at, "blue", "Helper arrived");
  (d.price_changes || []).forEach((p) => push(p.at, "", `${p.by === "helper" ? esc(h ? h.name : "Helper") : esc(q.name)} asked to change the price ${money(p.from)} → ${money(p.to)}`,
    { pending: "Waiting for an answer", accepted: "Agreed", declined: "Declined", withdrawn: "Withdrawn", expired: "Expired" }[p.status] || p.status));
  push(r.done_req, "green", `${esc(q.name)} tapped It's done`);
  push(r.done_help, "green", `${esc(h ? h.name : "Helper")} tapped It's done`);
  if (r.status === "resolved") push(r.closed_at, "green", "Job finished");
  if (r.status === "cancelled") push(r.closed_at, "red", "Cancelled" + (r.cancelled_by ? " by the " + esc(r.cancelled_by) : ""), r.cancel_reason);
  (d.ratings || []).forEach((g) => push(g.at, "amber", `${g.by === "requester" ? esc(q.name) : esc(h ? h.name : "Helper")} rated ${"★".repeat(g.stars)}${"☆".repeat(5 - g.stars)}`,
    [g.compliments && g.compliments.length ? g.compliments.join(", ") : "", g.reason, g.note ? "“" + g.note + "”" : ""].filter(Boolean).join(" · ")));
  ev.sort((a, b) => new Date(a.at) - new Date(b.at));
  const open = r.status === "open" || r.status === "accepted";
  const person = (p, role) => p ? `<button class="item" data-person="${esc(p.id)}">${avatar(p.name)}<div class="body"><div class="top"><b>${esc(p.name)}</b><span class="faint small">${role}</span>${p.status && p.status !== "active" ? pillAcc(p.status) : ""}</div>
      <div class="meta">${esc(p.email || "")} · ${stars(p.rating)}</div>${p.car ? `<div class="meta faint">${esc([p.car.colour, p.car.make].filter(Boolean).join(" "))} · ${esc(p.car.plate || "")}</div>` : ""}</div></button>` : "";
  openDrawer(`<h2>${esc(r.type)}</h2><div class="tiny faint">Ref ${esc(r.id.slice(0, 8))} · ${esc(dt(r.created_at))}</div>`, `
    <div class="card"><div class="top" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">${pillReq(r.status)}<b style="font-size:20px">${money(r.offer)}</b>
      ${r.lat ? `<a class="link-btn" style="margin-left:auto" target="_blank" rel="noopener" href="https://www.google.com/maps?q=${r.lat},${r.lng}">Open location in Maps</a>` : ""}</div>
      ${r.note ? `<p class="muted small" style="margin-top:10px">“${esc(r.note)}”</p>` : ""}
      <div id="dr-photo"></div>
      <div class="tiny faint" style="margin-top:10px">${plural(d.messages || 0, "chat message")} (text stays private) · ${d.trip_shares ? "trip shared with a contact" : "trip not shared"}</div></div>
    <div class="list" style="margin-bottom:12px">${person(q, "asked for help")}${person(h, "helper")}</div>
    <div class="card"><h3>What happened</h3><ul class="timeline">${ev.map((x) => `<li class="${x.cls}">${x.text}<small>${esc(dt(x.at))}${x.sub ? " · " + esc(x.sub) : ""}</small></li>`).join("")}</ul></div>
    ${d.reports.length ? `<div class="card"><h3>Reports on this job</h3><div class="list">${d.reports.map((x) => `<div class="item"><div class="body"><div class="top"><b>${esc(x.by)} reported ${esc(x.about)}</b>${x.reviewed ? '<span class="pill">Handled</span>' : '<span class="pill p-bad">New</span>'}</div><div class="meta">${esc(x.reason)}${x.note ? " · “" + esc(x.note) + "”" : ""}</div></div></div>`).join("")}</div></div>` : ""}
    ${open ? `<div class="card"><h3>Admin actions</h3><p class="muted small" style="margin-bottom:12px">Use these only for stuck jobs. Both people see the job close.</p><div class="actions">
      ${r.helper_id !== null && h ? `<button class="btn good slim" data-act="resolve">Mark as done</button>` : ""}
      <button class="btn danger slim" data-act="cancel">Cancel the job</button></div></div>` : ""}`);
  rpc("get_request_photo", { p_request: r.id }).then((ph) => {
    if (ph && /^data:image\//.test(ph) && $("#dr-photo")) $("#dr-photo").innerHTML = `<a href="${esc(ph)}" target="_blank" rel="noopener" class="req-photo"><img src="${esc(ph)}" alt="Photo from ${esc(q.name)}"><span>Photo from ${esc(q.name)}</span></a>`;
  }).catch(() => {});
  $$("#dr-body [data-act]").forEach((b) => (b.onclick = async () => {
    const resolve = b.dataset.act === "resolve";
    const ok = await confirmBox({ title: resolve ? "Mark this job as done?" : "Cancel this job?", yes: resolve ? "Mark as done" : "Cancel job", danger: !resolve,
      text: resolve ? `It closes as finished and counts as a help for ${h ? h.name : "the helper"}.` : "It closes for both people. They'll see “Closed by RoadMate”.",
      note: !resolve, notePh: "Reason, shown with the cancellation (optional)" });
    if (!ok) return;
    try { await rpc("admin_close_request", { p_id: r.id, p_action: resolve ? "resolve" : "cancel", p_note: ok.note || null }); toast(resolve ? "Marked as done." : "Job cancelled."); openRequest(r.id); if (current === "live") loadLive(); }
    catch (e) { toast(errMsg(e), true); }
  }));
}

/* ========== PEOPLE ========== */
let ppTimer;
async function loadPeople() {
  const box = $("#pp-list");
  box.innerHTML = empty("Loading…");
  try {
    const rows = await rpc("admin_people", { p_q: $("#pp-q").value.trim() || null, p_filter: $("#pp-filter .on").dataset.v || null, p_limit: 300, p_offset: 0 });
    box.innerHTML = rows.length ? `<table><thead><tr><th>Person</th><th>Status</th><th class="n">Rating</th><th class="n hide-s">Helps</th><th class="n hide-s">Asked</th><th class="n hide-s">Joined</th></tr></thead><tbody>
      ${rows.map((p) => `<tr data-person="${esc(p.id)}"><td><div class="namecell">${avatar(p.name)}<div><b>${esc(p.name || "No name")}</b>
        ${p.helper ? ' <span class="pill plain">Helper</span>' : ""}${p.verified ? ' <span class="pill p-verified plain">Verified</span>' : ""}<small>${esc(p.email || "")}</small></div></div></td>
        <td>${pillAcc(p.status)}${p.reports ? ` <span class="pill p-bad plain">${plural(p.reports, "report")}</span>` : ""}</td>
        <td class="n">${p.rating == null ? "–" : Number(p.rating).toFixed(1)}</td><td class="n hide-s">${p.helps || 0}</td><td class="n hide-s">${p.asked || 0}</td><td class="n hide-s">${esc(day(p.joined))}</td></tr>`).join("")}</tbody></table>`
      : empty("Nobody matches.");
  } catch (e) { box.innerHTML = empty("Couldn't load: " + errMsg(e)); }
}
$("#pp-q").addEventListener("input", () => { clearTimeout(ppTimer); ppTimer = setTimeout(loadPeople, 300); });
segment("#pp-filter", loadPeople);

async function openPerson(id) {
  openDrawer("<h2>Person</h2>", empty("Loading…"));
  let d;
  try { d = await rpc("admin_person", { p_id: id }); } catch (e) { $("#dr-body").innerHTML = empty(errMsg(e)); return; }
  const p = d.profile;
  const asked = d.jobs.filter((j) => j.role === "asked"), helped = d.jobs.filter((j) => j.role === "helped");
  const job = (j) => `<button class="item" data-req="${esc(j.id)}"><div class="body"><div class="top"><b>${esc(j.type)}</b>${pillReq(j.status)}<span class="faint small">${money(j.offer)}</span></div>
     <div class="meta">${j.role === "asked" ? (j.other ? "Helped by " + esc(j.other) : "No helper") : "For " + esc(j.other)} · ${esc(dt(j.at))}</div>${j.status === "cancelled" && j.cancel_reason ? `<div class="meta faint">${esc(j.cancel_reason)}</div>` : ""}</div></button>`;
  const st = p.status || "active";
  openDrawer(`<h2>${esc(p.name || "No name")}</h2>`, `
    <div class="card"><div class="hero">${avatar(p.name, p.photo, true)}<div><div class="chips">${pillAcc(st)}${d.online ? '<span class="pill p-online">Online now</span>' : ""}${p.helper ? '<span class="pill plain">Helper</span>' : ""}${p.verified ? '<span class="pill p-verified">Verified</span>' : ""}</div>
      <div class="muted small" style="margin-top:6px">${stars(p.rating)} · ${plural(p.helps || 0, "help")} given · ${plural(asked.length, "request")}</div></div></div>
      ${st !== "active" && p.status_reason ? `<div class="alert ${st === "warned" ? "warn" : ""}" style="margin:0 0 12px">${esc(ACC_LABEL[st])}: ${esc(p.status_reason)} · ${esc(dt(p.status_at))}</div>` : ""}
      <div class="rows">
        <div class="row"><span>Email</span><span>${esc(p.email || "–")}</span></div>
        ${p.phone ? `<div class="row"><span>Phone</span><span>${esc(p.phone)}</span></div>` : ""}
        <div class="row"><span>Signs in with</span><span>${esc(p.provider === "google" ? "Google" : p.provider === "email" ? "Email" : p.provider || "–")}</span></div>
        <div class="row"><span>Joined</span><span>${esc(day(p.joined))}</span></div>
        <div class="row"><span>Last sign-in</span><span>${esc(ago(p.last_seen))}</span></div>
        ${d.car ? `<div class="row"><span>Car</span><span>${esc([d.car.colour, d.car.make].filter(Boolean).join(" "))} · ${esc(d.car.plate || "")}</span></div>` : ""}
        ${p.helper ? `<div class="row"><span>Helps with</span><span>${esc((p.help_types || []).join(", ") || "–")}</span></div>
          <div class="row"><span>Gear</span><span>${esc((p.gear || []).join(", ") || "–")}</span></div>
          <div class="row"><span>Helps for free too</span><span>${p.free_help ? "Yes" : "No"}</span></div>` : ""}
        <div class="row"><span>Blocked by</span><span>${(d.blocked_by === 1 ? "1 person" : (d.blocked_by || 0) + " people")}</span></div>
      </div></div>
    <div class="card"><h3>Admin actions</h3><div class="actions">
      ${st !== "active" ? `<button class="btn good slim" data-set="active">${st === "banned" ? "Unban" : st === "paused" ? "Unpause" : "Clear warning"}</button>` : ""}
      ${st === "active" ? `<button class="btn ghost slim" data-set="warned">Warn</button>` : ""}
      ${st !== "paused" && st !== "banned" ? `<button class="btn ghost slim" data-set="paused">Pause</button>` : ""}
      ${st !== "banned" ? `<button class="btn danger slim" data-set="banned">Ban</button>` : ""}
      ${p.helper || p.verified ? `<button class="btn ghost slim" data-verify="${p.verified ? "0" : "1"}">${p.verified ? "Remove Mate access" : "Approve as Mate"}</button>` : ""}
    </div></div>
    ${d.reports_about.length ? `<div class="card"><h3>Reports about ${esc(p.name)}</h3><div class="list">${d.reports_about.map((x) => `<div class="item"><div class="body"><div class="top"><b>${esc(x.reason)}</b>${x.reviewed ? '<span class="pill">Handled</span>' : '<span class="pill p-bad">New</span>'}</div><div class="meta">From ${esc(x.by)} · ${esc(dt(x.at))}${x.note ? " · “" + esc(x.note) + "”" : ""}</div></div></div>`).join("")}</div></div>` : ""}
    <div class="card"><h3>Ratings received</h3>${d.ratings_got.length ? `<div class="list">${d.ratings_got.slice(0, 20).map((g) => `<div class="item click" data-req="${esc(g.request_id)}"><div class="body"><div class="top"><span class="stars">${"★".repeat(g.stars)}<span class="faint">${"★".repeat(5 - g.stars)}</span></span><span class="faint small">from ${esc(g.from)} · ${esc(day(g.at))}</span></div>
      ${[g.compliments && g.compliments.length ? g.compliments.join(", ") : "", g.reason, g.note ? "“" + g.note + "”" : ""].filter(Boolean).length ? `<div class="meta">${esc([g.compliments && g.compliments.length ? g.compliments.join(", ") : "", g.reason, g.note ? "“" + g.note + "”" : ""].filter(Boolean).join(" · "))}</div>` : ""}</div></div>`).join("")}</div>` : '<p class="faint small">No ratings yet.</p>'}</div>
    ${helped.length ? `<div class="card"><h3>Jobs they helped with</h3><div class="list">${helped.slice(0, 20).map(job).join("")}</div></div>` : ""}
    <div class="card"><h3>Help they asked for</h3>${asked.length ? `<div class="list">${asked.slice(0, 20).map(job).join("")}</div>` : '<p class="faint small">None yet.</p>'}</div>
    ${d.reports_made.length ? `<div class="card"><h3>Reports they made</h3><div class="rows">${d.reports_made.map((x) => `<div class="row"><span>${esc(x.reason)} · about ${esc(x.about)}</span><span class="faint">${esc(day(x.at))}</span></div>`).join("")}</div></div>` : ""}`);
  const WHAT = {
    active: ["Make this account active again?", "They can ask for and give help again. Open reports about them are marked handled.", "Make active", false],
    warned: ["Warn this person?", "Their account shows a warning. They can still use RoadMate.", "Warn", false],
    paused: ["Pause this account?", "They can't ask for or give help until you unpause them. They're taken off duty now.", "Pause", true],
    banned: ["Ban this person?", "They can't ask for or give help. They're taken off duty now. You can unban later.", "Ban", true],
  };
  $$("#dr-body [data-set]").forEach((b) => (b.onclick = async () => {
    const [title, text, yes, danger] = WHAT[b.dataset.set];
    const ok = await confirmBox({ title, text, yes, danger, note: b.dataset.set !== "active", notePh: "Reason (they may see it)" });
    if (!ok) return;
    try { await rpc("admin_set_account", { p_user: p.id, p_status: b.dataset.set, p_note: ok.note || null }); toast("Saved."); openPerson(p.id); refreshBadges(); if (current === "people") loadPeople(); if (current === "safety") loadSafety(); }
    catch (e) { toast(errMsg(e), true); }
  }));
  $$("#dr-body [data-verify]").forEach((b) => (b.onclick = async () => {
    const on = b.dataset.verify === "1";
    const ok = await confirmBox(on
      ? { title: "Approve as a Mate?", text: "Only do this once you've checked their licence, selfie and insurance. They can take jobs right away.", yes: "Approve" }
      : { title: "Remove Mate access?", text: "They can't take jobs or send counter-offers until they're approved again. They see your reason in the app.", yes: "Remove access", danger: true, note: true, notePh: "Reason they'll see" });
    if (!ok) return;
    try { await rpc("admin_set_mate", { p_user: p.id, p_status: on ? "approved" : "rejected", p_reason: on ? null : ok.note || null }); toast("Saved."); openPerson(p.id); }
    catch (e) { toast(errMsg(e), true); }
  }));
}

/* ========== SAFETY ========== */
async function loadSafety() {
  try {
    const s = await rpc("admin_safety");
    const unread = s.reports.filter((r) => !r.reviewed).length;
    $("#sf-rcount").textContent = unread ? `· ${unread} new` : "";
    $("#sf-reports").innerHTML = s.reports.length ? s.reports.map((r) => `<div class="item"><div class="body">
        <div class="top"><b>${esc(r.reason)}</b>${r.reviewed ? '<span class="pill">Handled</span>' : '<span class="pill p-bad">New</span>'}${r.about_status !== "active" ? pillAcc(r.about_status) : ""}</div>
        <div class="meta">${esc(r.by)} reported <a href="#person/${esc(r.about_id)}">${esc(r.about)}</a> · ${esc(dt(r.at))}</div>
        ${r.note ? `<div class="meta">“${esc(r.note)}”</div>` : ""}
        <div class="acts">${r.request_id ? `<button class="btn ghost slim" data-req="${esc(r.request_id)}">Open the job</button>` : ""}
          <button class="btn ghost slim" data-person="${esc(r.about_id)}">Open ${esc(r.about)}</button>
          <button class="btn slim ${r.reviewed ? "ghost" : ""}" data-act="rev" data-id="${esc(r.id)}" data-done="${r.reviewed ? 0 : 1}">${r.reviewed ? "Mark as new" : "Mark handled"}</button></div></div></div>`).join("")
      : empty("No reports. Nice.");
    $("#sf-accounts").innerHTML = s.accounts.length ? s.accounts.map((a) => `<button class="item" data-person="${esc(a.id)}">${avatar(a.name)}<div class="body"><div class="top"><b>${esc(a.name)}</b>${pillAcc(a.status)}</div>
        <div class="meta">${esc(a.reason || "No reason recorded")} · ${esc(dt(a.at))}</div></div></button>`).join("") : empty("No warned, paused or banned accounts.");
    $("#sf-low").innerHTML = s.low_ratings.length ? s.low_ratings.map((g) => `<button class="item" data-req="${esc(g.request_id)}"><div class="body">
        <div class="top"><span class="stars">${"★".repeat(g.stars)}<span class="faint">${"★".repeat(5 - g.stars)}</span></span><b>${esc(g.reason || "Low rating")}</b>${/unsafe/i.test(g.reason || "") ? '<span class="pill p-bad">Felt unsafe</span>' : ""}</div>
        <div class="meta">${esc(g.by)} rated ${esc(g.about)} · ${esc(dt(g.at))}${g.note ? " · “" + esc(g.note) + "”" : ""}</div></div></button>`).join("") : empty("No low ratings in the last 90 days.");
    $$("#sf-reports [data-act=rev]").forEach((b) => (b.onclick = async () => {
      try { await rpc("admin_review_report", { p_id: b.dataset.id, p_done: b.dataset.done === "1" }); loadSafety(); refreshBadges(); } catch (e) { toast(errMsg(e), true); }
    }));
  } catch (e) { $("#sf-reports").innerHTML = empty("Couldn't load: " + errMsg(e)); }
}
$("#sf-refresh").onclick = loadSafety;

/* ========== MATES: ID checks ========== */
const MT_ST = { pending: ["Waiting for you", "p-open"], approved: ["Approved", "p-resolved"], rejected: ["Needs changes", "p-bad"], withdrawn: ["Withdrawn", "p-cancelled"] };
const HELP_NAME = { battery: "Battery boost", tire: "Flat tire", fuel: "Out of fuel", lockout: "Locked out", tow: "Tow / stuck" };
const GEAR_NAME = { cables: "Booster cables", jumppack: "Jump pack", jack: "Jack & tire iron", compressor: "Air compressor", fuelcan: "Fuel can", strap: "Tow strap", lockout: "Lockout kit" };
segment("#mt-filter", () => loadMates());
async function loadMates() {
  const box = $("#mt-list");
  box.innerHTML = empty("Loading…");
  try {
    const rows = await rpc("admin_mate_applications", { p_all: $("#mt-filter .on").dataset.v === "all" });
    box.innerHTML = rows.length ? rows.map((a) => {
      const v = a.vehicle || {}, types = (a.help_types || []).map((x) => HELP_NAME[x] || x), gear = (a.gear || []).map((x) => GEAR_NAME[x] || x);
      return `<div class="item mt" data-app="${esc(a.id)}">${avatar(a.first_name || "?")}<div class="body">
        <div class="top"><b>${esc(a.first_name || "No name")}</b><span class="pill ${MT_ST[a.status][1]}">${MT_ST[a.status][0]}</span>${a.mate_status === "legacy" ? '<span class="pill">Was already helping</span>' : ""}<span class="faint small">${esc(ago(a.submitted_at))}</span></div>
        <div class="meta"><a href="#person/${esc(a.user_id)}">${esc(a.email || "")}</a> · joined ${esc(day(a.joined))}${a.helps_given ? " · helped " + a.helps_given + (a.rating ? " · ★ " + Number(a.rating).toFixed(1) : "") : ""}</div>
        <div class="meta">Helps with: ${esc(types.join(", ") || "–")}${gear.length ? " · Gear: " + esc(gear.join(", ")) : ""}</div>
        ${v.make || v.plate ? `<div class="meta">Car: ${esc([v.colour, v.make].filter(Boolean).join(" "))} ${esc(v.plate || "")}</div>` : ""}
        ${a.status === "pending" ? `<div class="mt-docs" data-docs="${esc(a.id)}"><button class="btn ghost slim" data-mt="show" data-id="${esc(a.id)}">Show ID photos</button></div>
          <div class="acts"><button class="btn slim" data-mt="ok" data-id="${esc(a.id)}" data-name="${esc(a.first_name || "")}">Approve</button><button class="btn ghost slim" data-mt="no" data-id="${esc(a.id)}" data-name="${esc(a.first_name || "")}">Ask for new photos</button></div>`
        : `<div class="meta">${a.status === "rejected" && a.reason ? "Told them: “" + esc(a.reason) + "” · " : ""}Reviewed ${esc(dt(a.reviewed_at))}. Photos deleted.</div>`}
      </div></div>`; }).join("") : empty($("#mt-filter .on").dataset.v === "all" ? "No applications yet." : "Nothing waiting. Nice.");
    $$("#mt-list [data-mt]").forEach((b) => (b.onclick = async () => {
      const id = b.dataset.id, kind = b.dataset.mt;
      if (kind === "show") {
        b.disabled = true; b.textContent = "Loading…";
        try { const d = await rpc("admin_mate_docs", { p_application: id }); const box = $(`[data-docs="${id}"]`);
          box.innerHTML = [["licence", "Licence"], ["selfie", "Selfie"], ["insurance", "Insurance"]].map(([k, l]) =>
            !d[k] ? `<div class="mt-ph none"><span>${l}: missing</span></div>`
            : /^data:application\/pdf/.test(d[k]) ? `<a class="mt-ph" href="#" data-pdf="${k}"><span class="mt-pdf">PDF</span><span>${l} · open PDF</span></a>`
            : `<a class="mt-ph" href="#" data-big="${k}"><img src="${esc(d[k])}" alt="${l}"><span>${l}</span></a>`).join("");
          /* a PDF opens in a new tab from a private blob link (it never leaves your browser) */
          $$("a[data-pdf]", box).forEach((x) => (x.onclick = async (e) => { e.preventDefault();
            const blob = await (await fetch(d[x.dataset.pdf])).blob(); const u = URL.createObjectURL(new Blob([blob], { type: "application/pdf" }));
            window.open(u, "_blank", "noopener"); setTimeout(() => URL.revokeObjectURL(u), 60000); }));
          $$("a[data-big]", box).forEach((x) => (x.onclick = (e) => { e.preventDefault(); const w = document.createElement("div"); w.className = "mt-view";
            w.innerHTML = `<img src="${esc(d[x.dataset.big])}" alt=""><button class="btn ghost slim">Close</button>`; w.onclick = () => w.remove(); document.body.appendChild(w); }));
        } catch (e) { toast(errMsg(e), true); b.disabled = false; b.textContent = "Show ID photos"; }
        return;
      }
      const ok = kind === "ok";
      const r = await confirmBox(ok
        ? { title: `Approve ${b.dataset.name || "this person"}?`, text: "They can take jobs right away and get the Verified badge. Their ID photos are deleted.", yes: "Approve" }
        : { title: "Ask for new photos?", text: "Tell them what to fix. They see this in the app and can send new photos. Their current photos are deleted.", yes: "Send", danger: true, note: true, notePh: "For example: the licence photo is blurry, so we can't read your name." });
      if (!r) return;
      if (!ok && (r.note || "").length < 4) { toast("Write what they need to fix.", true); return; }
      try { await rpc("admin_review_mate", { p_application: id, p_approve: ok, p_reason: ok ? null : r.note });
        toast(ok ? "Approved." : "Sent."); loadMates(); refreshBadges(); }
      catch (e) { toast(errMsg(e), true); }
    }));
  } catch (e) { box.innerHTML = empty("Couldn't load: " + errMsg(e)); }
}

/* ========== SUPPORT ========== */
const TOPIC = { account: "Account", job: "A job", payment: "Payment", safety: "Safety", app: "The app", other: "Something else" };
const SU_ST = { open: ["Waiting for you", "p-open"], answered: ["Replied", "p-resolved"], closed: ["Closed", "p-cancelled"] };
segment("#su-filter", () => loadSupport());
async function loadSupport() {
  const box = $("#su-list");
  box.innerHTML = empty("Loading…");
  try {
    const rows = await rpc("admin_support", { p_status: $("#su-filter .on").dataset.v || null });
    box.innerHTML = rows.length ? rows.map((tk) => `<div class="item su" data-ticket="${esc(tk.id)}"><div class="body">
      <div class="top"><b>${esc(TOPIC[tk.topic] || tk.topic)}</b><span class="pill ${SU_ST[tk.status][1]}">${SU_ST[tk.status][0]}</span><span class="faint small">${esc(ago(tk.updated_at))}</span></div>
      <div class="meta"><a href="#person/${esc(tk.user_id)}">${esc(tk.name || "No name")}</a> · ${esc(tk.email || "")}${tk.request_id ? ` · <a href="#request/${esc(tk.request_id)}">their job</a>` : ""}</div>
      <div class="su-thread">${tk.messages.map((m) => `<div class="su-msg${m.from_admin ? " us" : ""}"><span>${m.from_admin ? "RoadMate" : esc(tk.name || "Them")} · ${esc(dt(m.at))}</span><p>${esc(m.body)}</p>${m.job ? `<a class="su-job" href="#request/${esc(m.job.id)}">Job: ${esc(m.job.type)}, ${esc(day(m.job.at))}</a>` : ""}</div>`).join("")}</div>
      ${tk.status !== "closed" ? `<textarea class="input" rows="3" maxlength="4000" placeholder="Write a reply. They'll see it in Help." data-su-in="${esc(tk.id)}"></textarea>
      <div class="acts"><button class="btn slim" data-su="reply" data-id="${esc(tk.id)}">Send reply</button><button class="btn ghost slim" data-su="replyclose" data-id="${esc(tk.id)}">Send and close</button><button class="btn ghost slim" data-su="close" data-id="${esc(tk.id)}">Close without reply</button></div>`
      : `<div class="acts"><span class="faint small">Closed. If they write again it reopens.</span></div>`}
    </div></div>`).join("") : empty($("#su-filter .on").dataset.v === "open" ? "Nothing waiting. Nice." : "No messages here.");
    $$("#su-list [data-su]").forEach((b) => (b.onclick = async () => {
      const id = b.dataset.id, kind = b.dataset.su, body = ($(`[data-su-in="${id}"]`) || {}).value || "";
      if (kind !== "close" && body.trim().length < 2) { toast("Write a reply first.", true); return; }
      b.disabled = true;
      try { await rpc("admin_support_reply", { p_ticket: id, p_body: kind === "close" ? "" : body.trim(), p_close: kind !== "reply" });
        toast(kind === "close" ? "Closed." : "Reply sent."); loadSupport(); refreshBadges(); }
      catch (e) { toast(errMsg(e), true); b.disabled = false; }
    }));
  } catch (e) { box.innerHTML = empty("Couldn't load: " + errMsg(e)); }
}

/* ========== NUMBERS ========== */
let nmDays = 30, nmData = null;
segment("#nm-days", (v) => { nmDays = Number(v); loadNumbers(); });
async function loadNumbers() {
  try {
    const d = await rpc("admin_numbers", { p_days: nmDays });
    nmData = d;
    const t = d.totals, pp = d.people;
    $("#nm-range").textContent = `Since ${day(d.since)} · Halifax time`;
    const rate = t.requests ? Math.round((t.matched / t.requests) * 100) : null;
    const done = t.requests ? Math.round((t.resolved / t.requests) * 100) : null;
    $("#nm-kpis").innerHTML = [
      ["Requests", t.requests, `${t.open} open now`],
      ["Got a helper", rate == null ? "–" : rate + "%", `${t.matched} of ${t.requests}`],
      ["Finished", done == null ? "–" : done + "%", `${t.resolved} done · ${t.cancelled} cancelled`],
      ["Usual wait", t.median_wait_min == null ? "–" : t.median_wait_min + " min", "to get a helper (median)"],
      ["Money paid to helpers", money(t.money), t.avg_offer ? `about ${money(t.avg_offer)} a job` : "no finished jobs"],
      ["New people", pp.new, `${pp.total} in total`],
      ["Helpers", pp.helpers, `${pp.verified} verified`],
      ["Flagged accounts", pp.flagged, "warned, paused or banned"],
    ].map(([k, v, s]) => `<div class="kpi"><span>${esc(k)}</span><b>${esc(v)}</b><small>${esc(s)}</small></div>`).join("");
    drawDaily(d.daily);
    const maxT = Math.max(1, ...d.by_type.map((x) => x.n));
    $("#nm-types").innerHTML = d.by_type.length ? d.by_type.map((x) => `<div class="hbar"><span>${esc(x.type)}</span><div class="track"><div class="fill" style="width:${(x.n / maxT) * 100}%"></div></div>
      <span class="v" title="${x.resolved} finished · about ${money(x.avg_offer)}">${x.n}</span></div>`).join("") : '<p class="faint small">No requests in this period.</p>';
    const maxC = Math.max(1, ...d.cancels.map((x) => x.n));
    $("#nm-cancels").innerHTML = d.cancels.length ? d.cancels.map((x) => `<div class="hbar"><span>${esc(x.reason)}<span class="tiny faint" style="display:block">by ${esc(x.who)}</span></span><div class="track"><div class="fill" style="width:${(x.n / maxC) * 100}%"></div></div><span class="v">${x.n}</span></div>`).join("")
      : '<p class="faint small">No cancellations in this period.</p>';
    $("#nm-top").innerHTML = d.top_helpers.length ? `<div class="rows">${d.top_helpers.map((h, i) => `<div class="row click" data-person="${esc(h.id)}" style="cursor:pointer"><span>${i + 1}. ${esc(h.name)} <span class="faint">${stars(h.rating)}</span></span><span>${plural(h.helps, "help")} · ${money(h.earned)}</span></div>`).join("")}</div>`
      : '<p class="faint small">No finished jobs in this period.</p>';
    $("#nm-people").innerHTML = `<div class="rows">
      <div class="row"><span>Everyone</span><span>${pp.total}</span></div><div class="row"><span>Helpers</span><span>${pp.helpers}</span></div>
      <div class="row"><span>Verified helpers</span><span>${pp.verified}</span></div><div class="row"><span>Joined in this period</span><span>${pp.new}</span></div>
      <div class="row"><span>Warned, paused or banned</span><span>${pp.flagged}</span></div></div>`;
  } catch (e) { $("#nm-kpis").innerHTML = empty("Couldn't load: " + errMsg(e)); }
}
function drawDaily(rows) {
  const box = $("#nm-chart");
  const W = Math.max(320, box.clientWidth || 700), H = 220, L = 34, R = 8, T = 12, B = 26;
  const max = Math.max(1, ...rows.map((r) => r.requests));
  const step = max <= 5 ? 1 : max <= 10 ? 2 : Math.ceil(max / 5);
  const top = Math.ceil(max / step) * step;
  const pw = W - L - R, ph = H - T - B, n = rows.length, slot = pw / n, bw = Math.max(2, Math.min(28, slot - 2));
  const y = (v) => T + ph - (v / top) * ph;
  const lblEvery = Math.ceil(n / Math.max(2, Math.floor(pw / 64)));
  const fmtDay = new Intl.DateTimeFormat("en-CA", { month: "short", day: "numeric", timeZone: "UTC" });
  let g = `<g class="grid">`; for (let v = 0; v <= top; v += step) g += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/>`; g += `</g><g class="axis">`;
  for (let v = 0; v <= top; v += step) g += `<text x="${L - 8}" y="${y(v) + 4}" text-anchor="end">${v}</text>`;
  rows.forEach((r, i) => { if (i % lblEvery === 0) g += `<text x="${L + slot * i + slot / 2}" y="${H - 6}" text-anchor="middle">${fmtDay.format(new Date(r.day))}</text>`; });
  g += `</g>`;
  rows.forEach((r, i) => {
    const x = L + slot * i + (slot - bw) / 2, h = Math.max(0, (r.requests / top) * ph), yy = T + ph - h;
    const rad = Math.min(4, bw / 2, h);
    const path = h > 0 ? `M${x},${T + ph}V${yy + rad}Q${x},${yy} ${x + rad},${yy}H${x + bw - rad}Q${x + bw},${yy} ${x + bw},${yy + rad}V${T + ph}Z` : "";
    g += `<g class="col" data-i="${i}"><rect class="hit" x="${L + slot * i}" y="${T}" width="${slot}" height="${ph}"/>${path ? `<path class="bar" d="${path}"/>` : ""}</g>`;
  });
  box.innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Requests per day">${g}</svg><div class="tip hidden"></div>`;
  const tip = $(".tip", box);
  $$("g.col", box).forEach((c) => {
    c.addEventListener("mouseenter", () => {
      const r = rows[+c.dataset.i];
      tip.innerHTML = `<b>${fmtDay.format(new Date(r.day))}</b>${plural(r.requests, "request")} · ${r.resolved} done · ${r.cancelled} cancelled<br>${plural(r.signups, "new sign-up")}`;
      tip.classList.remove("hidden");
      const bx = box.getBoundingClientRect(), cb = c.getBoundingClientRect();
      tip.style.left = Math.min(bx.width - tip.offsetWidth - 4, Math.max(4, cb.left - bx.left + cb.width / 2 - tip.offsetWidth / 2)) + "px";
      tip.style.top = "0px";
    });
    c.addEventListener("mouseleave", () => tip.classList.add("hidden"));
  });
  $("#nm-table").innerHTML = `<div class="table" style="box-shadow:none"><table><thead><tr><th>Day</th><th class="n">Requests</th><th class="n">Done</th><th class="n">Cancelled</th><th class="n">Sign-ups</th></tr></thead><tbody>
    ${rows.slice().reverse().map((r) => `<tr><td>${fmtDay.format(new Date(r.day))}</td><td class="n">${r.requests}</td><td class="n">${r.resolved}</td><td class="n">${r.cancelled}</td><td class="n">${r.signups}</td></tr>`).join("")}</tbody></table></div>`;
}
$("#nm-table-btn").onclick = () => {
  const showT = $("#nm-table").classList.toggle("hidden") === false;
  $("#nm-chart").classList.toggle("hidden", showT);
  $("#nm-table-btn").textContent = showT ? "Show as chart" : "Show as table";
};
window.addEventListener("resize", () => { if (current === "numbers" && nmData) drawDaily(nmData.daily); });

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
