"use strict";

const ZONES = [
  { from: -Infinity, to: 0, label: "浮亏区", fill: "rgba(59,110,190,0.13)" },
  { from: 0, to: 0.25, label: "温和浮盈", fill: "rgba(20,140,90,0.12)" },
  { from: 0.25, to: 0.5, label: "浮盈较高", fill: "rgba(217,154,26,0.15)" },
  { from: 0.5, to: Infinity, label: "过热警戒", fill: "rgba(200,48,40,0.13)" },
];

const LINE_COLORS = {
  sh000001: "#0f766e",
  sz399006: "#2563eb",
  sh000688: "#9333ea",
};

const state = {
  data: null,
  code: "sh000001",
  rangeYears: 0,
  hoverIndex: -1,
  view: [], // points currently drawn
  geom: null,
};

const $ = (id) => document.getElementById(id);
const canvas = $("chart");
const tooltip = $("tooltip");
const chartBox = $("chart-box");

function fmtValue(v) {
  return (v >= 0 ? "+" : "") + v.toFixed(4);
}

function fmtNum(v) {
  return v.toLocaleString("zh-CN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function currentIndex() {
  return state.data.indices.find((i) => i.code === state.code);
}

function zoneOf(v) {
  if (v < 0) return "长期成本以下 · 浮亏区";
  if (v < 0.25) return "温和浮盈";
  if (v < 0.5) return "浮盈较高";
  return "过热警戒";
}

/* ---------------- cards & switches ---------------- */

function renderCards() {
  const box = $("cards");
  box.innerHTML = "";
  for (const idx of state.data.indices) {
    const latest = idx.latest;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "card";
    btn.dataset.code = idx.code;
    btn.setAttribute("aria-pressed", String(idx.code === state.code));
    btn.innerHTML =
      '<span class="card-name"><span></span><span class="card-code"></span></span>' +
      '<span class="card-value"></span>' +
      '<span class="card-meta"></span>' +
      '<span class="card-action"></span>';
    btn.querySelector(".card-name span").textContent = idx.name;
    btn.querySelector(".card-code").textContent = idx.code.toUpperCase();
    const val = btn.querySelector(".card-value");
    val.textContent = fmtValue(latest.value);
    val.classList.add(latest.value >= 0 ? "pos" : "neg");
    btn.querySelector(".card-meta").textContent =
      latest.date + " · 收盘 " + fmtNum(latest.close) + " · " + zoneOf(latest.value);
    btn.querySelector(".card-action").textContent =
      idx.code === state.code ? "✓ 图表正在显示" : "点按看图表 →";
    btn.addEventListener("click", () => selectIndex(idx.code));
    box.appendChild(btn);
  }
}

function renderIndexSwitch() {
  const box = $("index-switch");
  box.innerHTML = "";
  for (const idx of state.data.indices) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = idx.name;
    btn.dataset.code = idx.code;
    btn.setAttribute("aria-pressed", String(idx.code === state.code));
    btn.addEventListener("click", () => selectIndex(idx.code));
    box.appendChild(btn);
  }
}

function selectIndex(code) {
  state.code = code;
  state.hoverIndex = -1;
  hideTooltip();
  renderCards();
  renderIndexSwitch();
  renderCurrentLine();
  draw();
}

function renderCurrentLine() {
  const idx = currentIndex();
  const latest = idx.latest;
  $("chart-current").innerHTML =
    "<strong></strong> 最新 <strong></strong>（<span></span>，收盘 <span></span>）";
  const parts = $("chart-current").querySelectorAll("strong, span");
  parts[0].textContent = idx.name;
  parts[1].textContent = fmtValue(latest.value);
  parts[2].textContent = latest.date;
  parts[3].textContent = fmtNum(latest.close);
}

$("range-switch").addEventListener("click", (ev) => {
  const btn = ev.target.closest("button[data-range]");
  if (!btn) return;
  state.rangeYears = Number(btn.dataset.range);
  for (const b of $("range-switch").querySelectorAll("button")) {
    b.setAttribute("aria-pressed", String(b === btn));
  }
  state.hoverIndex = -1;
  hideTooltip();
  draw();
});

/* ---------------- chart ---------------- */

function viewPoints() {
  const pts = currentIndex().points;
  if (!state.rangeYears) return pts;
  const last = pts[pts.length - 1].date;
  const cutoff = new Date(last + "T00:00:00");
  cutoff.setFullYear(cutoff.getFullYear() - state.rangeYears);
  const cut = cutoff.toISOString().slice(0, 10);
  const start = pts.findIndex((p) => p.date >= cut);
  return start > 0 ? pts.slice(start) : pts;
}

function cssVar(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

function draw() {
  if (!state.data) return;
  const pts = viewPoints();
  state.view = pts;

  const rect = canvas.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  const W = Math.max(280, Math.round(rect.width));
  const H = Math.max(240, Math.round(rect.height));
  if (canvas.width !== W * dpr || canvas.height !== H * dpr) {
    canvas.width = W * dpr;
    canvas.height = H * dpr;
  }
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);

  const padL = 54, padR = 16, padT = 16, padB = 36;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  let min = Infinity, max = -Infinity;
  for (const p of pts) {
    if (p.value < min) min = p.value;
    if (p.value > max) max = p.value;
  }
  min = Math.min(min, -0.1);
  max = Math.max(max, 0.3);
  const spanPad = (max - min) * 0.08;
  min = Math.floor((min - spanPad) * 10) / 10;
  max = Math.ceil((max + spanPad) * 10) / 10;

  const t0 = Date.parse(pts[0].date + "T00:00:00");
  const t1 = Date.parse(pts[pts.length - 1].date + "T00:00:00");
  const x = (date) => padL + ((Date.parse(date + "T00:00:00") - t0) / (t1 - t0)) * plotW;
  const y = (v) => padT + ((max - v) / (max - min)) * plotH;
  state.geom = { padL, padR, padT, padB, plotW, plotH, W, H, min, max, t0, t1 };

  const textColor = cssVar("--muted") || "#5b6a63";
  const borderColor = cssVar("--border") || "#d7dfda";
  ctx.font = "12px -apple-system, 'PingFang SC', 'Microsoft YaHei', sans-serif";

  // zone bands
  for (const zone of ZONES) {
    const top = y(Math.min(zone.to, max));
    const bottom = y(Math.max(zone.from, min));
    if (bottom <= top) continue;
    ctx.fillStyle = zone.fill;
    ctx.fillRect(padL, top, plotW, bottom - top);
    if (bottom - top >= 22) {
      ctx.fillStyle = textColor;
      ctx.textAlign = "right";
      ctx.textBaseline = "middle";
      ctx.fillText(zone.label, padL + plotW - 8, (top + bottom) / 2);
    }
  }

  // y grid + labels
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  const step = max - min > 1.2 ? 0.25 : 0.1;
  for (let v = Math.ceil(min / step) * step; v <= max + 1e-9; v += step) {
    const yy = y(v);
    ctx.strokeStyle = borderColor;
    ctx.globalAlpha = Math.abs(v) < 1e-9 ? 0 : 0.55;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padL, yy);
    ctx.lineTo(padL + plotW, yy);
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.fillStyle = textColor;
    ctx.fillText(v.toFixed(2), padL - 8, yy);
  }

  // zero line, emphasised
  if (min < 0 && max > 0) {
    ctx.strokeStyle = textColor;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(padL, y(0));
    ctx.lineTo(padL + plotW, y(0));
    ctx.stroke();
  }

  // x year ticks
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.fillStyle = textColor;
  const firstYear = new Date(t0).getFullYear();
  const lastYear = new Date(t1).getFullYear();
  const years = lastYear - firstYear;
  const yearStep = years > 14 ? 4 : years > 8 ? 2 : 1;
  for (let yr = Math.ceil(firstYear / yearStep) * yearStep; yr <= lastYear; yr += yearStep) {
    const xx = x(yr + "-01-01");
    if (xx < padL + 14 || xx > padL + plotW - 14) continue;
    ctx.fillText(String(yr), xx, padT + plotH + 10);
    ctx.strokeStyle = borderColor;
    ctx.globalAlpha = 0.4;
    ctx.beginPath();
    ctx.moveTo(xx, padT);
    ctx.lineTo(xx, padT + plotH);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  // value line
  ctx.strokeStyle = LINE_COLORS[state.code] || "#0f766e";
  ctx.lineWidth = 2;
  ctx.lineJoin = "round";
  ctx.beginPath();
  pts.forEach((p, i) => {
    const xx = x(p.date), yy = y(p.value);
    if (i === 0) ctx.moveTo(xx, yy);
    else ctx.lineTo(xx, yy);
  });
  ctx.stroke();

  // latest point marker
  const lastPt = pts[pts.length - 1];
  ctx.fillStyle = LINE_COLORS[state.code] || "#0f766e";
  ctx.beginPath();
  ctx.arc(x(lastPt.date), y(lastPt.value), 4, 0, Math.PI * 2);
  ctx.fill();

  // hover crosshair
  if (state.hoverIndex >= 0 && state.hoverIndex < pts.length) {
    const p = pts[state.hoverIndex];
    const xx = x(p.date), yy = y(p.value);
    ctx.strokeStyle = textColor;
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(xx, padT);
    ctx.lineTo(xx, padT + plotH);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = LINE_COLORS[state.code] || "#0f766e";
    ctx.strokeStyle = cssVar("--surface") || "#fff";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(xx, yy, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
}

/* ---------------- tooltip ---------------- */

function hideTooltip() {
  tooltip.hidden = true;
}

function onPointer(ev) {
  if (!state.data || !state.geom || !state.view.length) return;
  const rect = canvas.getBoundingClientRect();
  const px = ev.clientX - rect.left;
  const { padL, plotW, t0, t1 } = state.geom;
  const ratio = Math.min(1, Math.max(0, (px - padL) / plotW));
  const target = t0 + ratio * (t1 - t0);

  // nearest point by date (binary search)
  const pts = state.view;
  let lo = 0, hi = pts.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (Date.parse(pts[mid].date + "T00:00:00") < target) lo = mid + 1;
    else hi = mid;
  }
  let best = lo;
  if (lo > 0) {
    const dPrev = Math.abs(Date.parse(pts[lo - 1].date + "T00:00:00") - target);
    const dCur = Math.abs(Date.parse(pts[lo].date + "T00:00:00") - target);
    if (dPrev < dCur) best = lo - 1;
  }
  state.hoverIndex = best;
  draw();

  const p = pts[best];
  const idx = currentIndex();
  tooltip.innerHTML =
    '<div class="tt-date"></div>' +
    '<div class="tt-value"></div>' +
    '<div class="tt-row tt-close"></div>' +
    '<div class="tt-row tt-cost"></div>' +
    '<div class="tt-row tt-zone"></div>';
  tooltip.querySelector(".tt-date").textContent = idx.name + " · " + p.date;
  tooltip.querySelector(".tt-value").textContent = fmtValue(p.value);
  tooltip.querySelector(".tt-close").textContent = "收盘 " + fmtNum(p.close);
  tooltip.querySelector(".tt-cost").textContent = "长期成本 " + fmtNum(p.cost);
  tooltip.querySelector(".tt-zone").textContent = zoneOf(p.value);
  tooltip.hidden = false;

  const boxRect = chartBox.getBoundingClientRect();
  const xPx = padL + ((Date.parse(p.date + "T00:00:00") - t0) / (t1 - t0)) * plotW;
  const ttW = tooltip.offsetWidth;
  let left = xPx + 14;
  if (left + ttW > boxRect.width - 4) left = xPx - ttW - 14;
  tooltip.style.left = Math.max(4, left) + "px";
  tooltip.style.top = "12px";
}

canvas.addEventListener("pointermove", onPointer);
canvas.addEventListener("pointerdown", onPointer);
canvas.addEventListener("pointerleave", () => {
  state.hoverIndex = -1;
  hideTooltip();
  draw();
});

let resizeTimer = null;
window.addEventListener("resize", () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(draw, 120);
});
if (window.matchMedia) {
  const mq = window.matchMedia("(prefers-color-scheme: dark)");
  if (mq.addEventListener) mq.addEventListener("change", draw);
}

/* ---------------- load ---------------- */

async function load() {
  try {
    const res = await fetch("data/a-share.json", { cache: "no-cache" });
    if (!res.ok) throw new Error("HTTP " + res.status);
    state.data = await res.json();
    const meta = state.data.meta || {};
    $("updated-line").innerHTML =
      "最新数据日期 <strong></strong> · A股交易日收盘后更新";
    $("updated-line").querySelector("strong").textContent = meta.latestDate || "—";
    renderCards();
    renderIndexSwitch();
    renderCurrentLine();
    $("chart-status").hidden = true;
    draw();
  } catch (err) {
    $("updated-line").textContent = "数据加载失败，请稍后刷新页面。";
    $("chart-status").textContent = "数据加载失败，请稍后刷新页面。";
  }
}

load();
