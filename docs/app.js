"use strict";

/* =========================================================================
   SILENT.CHANGES — feed controller
   ========================================================================= */

let ALL = [];                 // 정규화된 전체 엔트리 (최신순, seq 부여)
let activeFilter = "all";     // all | submarine | linked | stable | recurring
let activeSev = null;         // major | minor | trivial | null
let activeSort = "newest";    // newest | severity | changes
let activeType = "";          // 분류(태그) — 빈 값이면 전체
let onlyFresh = false;        // 지난 방문 이후 새 기록만
let query = "";
let terms = [];               // query 를 낱말(+별칭)로 가른 것 — Core.searchTerms
let expandedAll = false;
let shown = 30;               // 지금 그려 둔 카드 수("더 보기"로 늘린다)
let visit = { since: null, fresh: new Set() };
let feedAt = "";
const PAGE = 30;
const ROWS_SHOWN = 60;        // 바뀐 값 표에서 한 번에 그리는 줄 수
const VISIT_KEY = "silent-changes:visit";
const openIds = new Set();    // 펼친 카드 — 검색·필터로 다시 그려도 유지

const SEV_LABEL = { major: "큰 변화", minor: "보통", trivial: "사소함" };
const SEV_RANK = { major: 3, minor: 2, trivial: 1 };
// 파이프라인이 붙이는 상태 태그(pipeline.py HELD_TAG / SOURCE_ERROR_TAG)
const TAG_HELD = "해석대기";
const TAG_SOURCE_ERROR = "수집오류";
const KIND_BADGE = {
  sub: '<span class="badge badge-intel">🌊 잠수함</span>',
  linked: '<span class="badge badge-signal">🔗 공지 연결</span>',
  pending: '<span class="badge badge-lock">🔒 공개 대기</span>',
  held: '<span class="badge badge-lock">⏳ 해석 대기</span>',
  error: '<span class="badge badge-error">⚠️ 수집 오류</span>',
};
const KIND_WORD = { sub: "잠수함", linked: "공지 연결", pending: "공개 대기", held: "해석 대기", error: "수집 오류" };
const RAW_FEED_LIMIT = 20000; // pipeline.py RAW_TEXT_FEED_LIMIT — 이보다 길면 앞부분만 실린다
const MONTHS = {
  january: 0, february: 1, march: 2, april: 3, may: 4, june: 5,
  july: 6, august: 7, september: 8, october: 9, november: 10, december: 11,
};
// 원본 게시 시각 끝의 시간대 약어 → UTC 오프셋(시간)
const TZ = { EST: -5, EDT: -4, CST: -6, CDT: -5, MST: -7, MDT: -6, PST: -8, PDT: -7, UTC: 0, GMT: 0, MSK: 3, KST: 9 };
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const $ = (sel) => document.querySelector(sel);

/* ---------- 초기화 ---------- */
async function init() {
  reserveVisit();
  // 불러오는 동안의 자리 표시(히어로·통계·카드 스켈레톤)는 index.html 에 들어 있다 —
  // 스크립트가 오기 전 첫 그리기부터 자리를 잡아 두어, 데이터가 끼어들며 화면을 밀어내지 않게.
  let feed;
  try {
    // 캐시버스터를 쓰지 않는다 — 매 방문 전체 재다운로드를 유발했음.
    // 갱신 여부는 피드의 generated_at 으로 충분하고, Pages 는 max-age=600이라 최대 10분 지연.
    const res = await fetch("data.json");
    if (!res.ok) throw new Error("HTTP " + res.status);
    feed = await res.json();
  } catch (e) {
    showLoadError();
    return;
  }

  ALL = normalize(feed.entries || []);
  feedAt = feed.generated_at || "";
  $("#generated-at").textContent =
    "SYNC " + formatGenerated(feedAt) + " · " + ALL.length + " RECORDS";

  recordVisit();
  readUrl();
  renderHero();
  renderVisit();
  buildStats();
  buildSpark();
  buildTypes();
  wireControls();
  syncControls();
  render();
  trackBarHeight();
  handleHash();
  window.addEventListener("hashchange", handleHash);
  wireKeyboard();
  wireToTop();
  // 첫 화면의 카드 등장 연출은 한 번만 — 검색·필터로 다시 그릴 때마다 전체가 깜빡이지 않게
  setTimeout(() => $("#feed").classList.add("settled"), 900);
}

function showLoadError() {
  $("#generated-at").textContent = "SYNC 실패";
  const status = $("#feed-status");
  status.classList.add("offline");
  status.lastElementChild.textContent = "FEED OFFLINE";
  $("#hero").hidden = true;
  $("#visit").hidden = true;
  $(".readout").hidden = true;
  $(".controls-bar").hidden = true;
  $("#feed").innerHTML =
    '<div class="empty"><b>피드를 불러오지 못했습니다.</b><br>네트워크 상태를 확인한 뒤 다시 시도해 주세요.' +
    '<div class="empty-action"><button class="ghost-btn" type="button" id="retry">다시 불러오기</button></div></div>';
  $("#retry").addEventListener("click", () => location.reload());
}

/* ---------- 정규화 ---------- */
// 분석이 끝난 변경(sub/linked)과 그렇지 않은 기록(공개 대기·해석 대기·수집 오류)을 가른다.
function kindOf(e) {
  const tags = e.tags || [];
  // 수집 오류는 잠금 여부와 상관없이 게임 변경이 아니다(1223·1224 처럼 사람이 판정해 잠금이 풀린 뒤에도 같다)
  if (tags.includes(TAG_SOURCE_ERROR)) return "error";
  if (e.locked) return tags.includes(TAG_HELD) ? "held" : "pending";
  return e.is_submarine ? "sub" : "linked";
}

function normalize(entries) {
  const norm = entries.map((e) => {
    const ts = parsePostedAt(e.posted_at) || Date.parse(e.scraped_at) || 0;
    const fileTotal = (e.files_changed || []).reduce((s, f) => s + (Number(f.count) || 0), 0);
    const magnitude = fileTotal || (e.changes || []).length || 1;
    const kind = kindOf(e);
    const changes = (e.changes || []).map((c) =>
      [c.key_path, c.before_ko, c.after_ko, c.explanation_ko, c.impact_ko].filter(Boolean).join(" "));
    // 원문까지 넣어 아이템·보스 이름으로 찾는다(해석은 원문 중 일부만 다룬다). 수집 오류의 원문은 게임 변경이 아니라 뺀다.
    const hay = [e.summary_ko, (e.tags || []).join(" "), changes.join(" "), e.eft_version, e.entry_id,
      KIND_WORD[kind], kind === "error" ? "" : e.raw_text].join(" ").toLowerCase();
    return { ...e, _ts: ts, _mag: magnitude, _kind: kind, _ok: kind === "sub" || kind === "linked", _hay: hay };
  });
  // 최신순으로 정렬한 뒤 일련번호(파일 번호) 부여 — 가장 최근이 가장 큰 번호
  norm.sort((a, b) => b._ts - a._ts);
  const n = norm.length;
  norm.forEach((e, i) => { e._seq = n - i; });
  return norm;
}

function parsePostedAt(s) {
  if (!s) return null;
  // 예: "Friday, 12 June 2026 - 12:06 PM EDT" — 끝의 시간대(EDT/EST)를 반영해 UTC 시각으로 바꾼다
  const m = String(s).match(
    /(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})(?:\s*-\s*(\d{1,2}):(\d{2})\s*(AM|PM)?\s*([A-Za-z]{2,4})?)?/i
  );
  if (!m) return null;
  const day = +m[1];
  const mon = MONTHS[m[2].toLowerCase()];
  if (mon === undefined) return null;
  const year = +m[3];
  let hour = m[4] ? +m[4] : 12;
  const min = m[5] ? +m[5] : 0;
  const ap = m[6] ? m[6].toUpperCase() : null;
  if (ap === "PM" && hour < 12) hour += 12;
  if (ap === "AM" && hour === 12) hour = 0;
  const off = m[7] ? TZ[m[7].toUpperCase()] || 0 : 0;
  return Date.UTC(year, mon, day, hour, min) - off * 3600000;
}

/* ---------- 히어로(최신 가로챈 전송) ---------- */
function renderHero() {
  const el = $("#hero");
  if (!ALL.length) { el.hidden = true; el.innerHTML = ""; return; }
  const e = ALL[0];
  const sev = e.severity || "minor";
  const kind = e._kind === "sub"
    ? '<span class="badge badge-intel">🌊 잠수함 패치</span>'
    : KIND_BADGE[e._kind];
  const headline = e.summary_ko || "(요약 없음)";

  el.innerHTML = `
    <article class="intercept">
      <span class="bracket tl" aria-hidden="true"></span>
      <span class="bracket br" aria-hidden="true"></span>
      <div class="hero-eyebrow">
        <span class="live">LATEST INTERCEPT</span>
        <span>${esc(timeAgo(e._ts))}</span>
        <span>· ${esc(e.eft_version || "버전 미상")}</span>
      </div>
      <h2 class="hero-h" id="hero-headline">${esc(headline)}</h2>
      <div class="hero-meta">
        ${kind}
        ${e._ok ? `<span class="sev ${esc(sev)}">${SEV_LABEL[sev] || esc(sev)}</span>` : ""}
        ${e._ok ? stabBadge(e.stability) : ""}
      </div>
      <div class="hero-foot">
        <button class="hero-cta" type="button" id="hero-cta">전체 해석 열기 ▾</button>
        <span class="hero-id">FILE №${String(e._seq).padStart(3, "0")} · ID ${esc(e.entry_id || "—")}</span>
      </div>
    </article>`;
  el.hidden = false;

  $("#hero-cta").addEventListener("click", () => openEntry(e.entry_id, true, true));

  if (!reduceMotion) scramble($("#hero-headline"), headline);
}

/* 헤드라인 디크립트(복호화) 연출 */
function scramble(node, finalText) {
  const glyphs = "█▓▒░#@%&$/\\<>=+*АБВГ01";
  const chars = [...finalText];
  let frame = 0;
  const total = 16;
  // 연출 중 낱자는 화면에만 보이고, 읽어 주는 이름은 처음부터 완성된 문장이다
  node.setAttribute("aria-label", finalText);
  const id = setInterval(() => {
    frame++;
    const reveal = Math.floor((frame / total) * chars.length);
    node.textContent = chars
      .map((c, i) => (i < reveal || c === " " ? c : glyphs[(i + frame) % glyphs.length]))
      .join("");
    if (frame >= total) { clearInterval(id); node.textContent = finalText; node.removeAttribute("aria-label"); }
  }, 34);
}

/* ---------- 지난 방문 이후 ---------- */
// 기기 안(localStorage)에만 남긴다. 저장이 막힌 브라우저에서는 이 줄이 안 보일 뿐 나머지는 그대로 돈다.
function recordVisit() {
  // 공개·해석 대기 기록은 '본 것'으로 치지 않는다 — 해석이 채워지면 그때 새 기록으로 알린다
  const ids = ALL.filter((e) => e._ok || e._kind === "error").map((e) => String(e.entry_id));
  let stored = null;
  try { stored = JSON.parse(localStorage.getItem(VISIT_KEY)); } catch (err) { /* 저장 막힘·깨진 값 */ }
  const v = Core.nextVisit(stored, Date.now(), ids);
  visit = { since: v.since, fresh: new Set(v.fresh) };
  saveVisit(v.state);
}

// 다시 온 사람이면 데이터가 오기 전에 한 줄 자리를 잡아 둔다(나중에 끼어들며 아래를 밀지 않게)
function reserveVisit() {
  let v = null;
  try { v = JSON.parse(localStorage.getItem(VISIT_KEY)); } catch (err) { /* 저장 막힘 */ }
  if (!v || !(v.prev || Date.now() - v.at >= Core.VISIT_GAP)) return;
  $("#visit").innerHTML = "<p>지난 방문 이후 기록을 확인하는 중</p>";
  $("#visit").hidden = false;
}

function saveVisit(state) {
  try { localStorage.setItem(VISIT_KEY, JSON.stringify(state)); } catch (err) { /* 저장 막힘 */ }
}

function renderVisit() {
  const el = $("#visit");
  if (visit.since === null) { el.hidden = true; return; }
  const n = visit.fresh.size;
  const when = esc(formatDay(visit.since));
  el.hidden = false;
  el.innerHTML = n
    ? `<p>지난 방문(${when}) 이후 <b>새 기록 ${n}건</b></p>
       <div class="visit-act">
         <button class="ghost-btn" type="button" id="visit-only" aria-pressed="${onlyFresh}">${onlyFresh ? "전체 보기" : "새 기록만 보기"}</button>
         <button class="ghost-btn" type="button" id="visit-done">모두 확인함</button>
       </div>`
    : `<p>지난 방문(${when}) 이후 새 기록이 없습니다.</p>`;
}

function onVisitClick(ev) {
  if (ev.target.id === "visit-only") {
    const on = !onlyFresh;
    resetFilters();
    onlyFresh = on;
    refresh();
    renderVisit();
    // 목록은 화면 아래에 있어, 눌러도 아무 일 없어 보이지 않게 결과로 데려간다
    if (on) { keepListInView(true); $("#feed").focus({ preventScroll: true }); }
    else $("#visit-only").focus({ preventScroll: true });
  } else if (ev.target.id === "visit-done") {
    const ids = ALL.filter((e) => e._ok || e._kind === "error").map((e) => String(e.entry_id));
    const now = Date.now();
    saveVisit({ at: now, ids, prev: { at: now, ids } });
    visit = { since: now, fresh: new Set() };
    onlyFresh = false;
    const el = $("#visit");
    el.innerHTML = '<p tabindex="-1">모두 확인했습니다. 다음에 오면 그 뒤에 올라온 기록만 알려 드립니다.</p>';
    el.firstElementChild.focus({ preventScroll: true });
    refresh();
  }
}

/* ---------- 통계(카운트업) ---------- */
function buildStats() {
  const el = $("#stats");
  const n = (fn) => ALL.filter(fn).length;
  const defs = [
    { filter: "all", label: "전체 기록", value: ALL.length },
    // 보류(공개/해석 대기)·수집 오류는 분석된 변경이 아니다 — 분류 카운트에서 제외(matchesFilter 와 같은 기준)
    { filter: "submarine", label: "🌊 잠수함", value: n((e) => e._kind === "sub") },
    { filter: "stable", label: "📌 안정 유지", value: n((e) => e._ok && e.stability === "stable") },
    { filter: "recurring", label: "🔁 반복", value: n((e) => e._ok && e.stability === "recurring") },
  ];
  el.innerHTML = defs
    .map(
      (d) => `<button class="stat" type="button" data-filter="${d.filter}" aria-pressed="false" aria-label="${esc(d.label)} ${d.value}건">
        <span class="stat-num" data-to="${d.value}">0</span>
        <span class="stat-label">${d.label}</span>
      </button>`
    )
    .join("");
  el.querySelectorAll(".stat-num").forEach(countUp);
}

function countUp(node) {
  const to = +node.dataset.to || 0;
  if (reduceMotion || to === 0) { node.textContent = to; return; }
  const dur = 650; let start = null;
  const step = (t) => {
    if (start === null) start = t;
    const p = Math.min((t - start) / dur, 1);
    const eased = 1 - Math.pow(1 - p, 3);
    node.textContent = Math.round(to * eased);
    if (p < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

/* ---------- 활동 스파크라인 ---------- */
function buildSpark() {
  const el = $("#spark-bars");
  const items = [...ALL].sort((a, b) => a._ts - b._ts); // 시간 오름차순
  // 막대 수에 따라 CSS 가 간격을 줄인다(style.css .spark-bars) — 항목이 많아도 막대가 폭 0으로 사라지지 않게
  el.style.setProperty("--n", Math.max(1, items.length));
  el.style.setProperty("--gaps", Math.max(1, items.length - 1));
  // 변경량이 1건에서 8천 건까지 벌어져 그대로 그리면 막대 서너 개만 보인다 → 로그 눈금
  const scale = (n) => Math.log10(n + 1);
  const max = Math.max(scale(1), ...items.map((e) => scale(e._mag)));
  el.innerHTML = items
    .map((e) => {
      const h = Math.max(8, Math.round((scale(e._mag) / max) * 100));
      const sev = e._ok ? e.severity || "minor" : "trivial";
      const title = `${formatDay(e._ts)} · ${e._mag.toLocaleString("ko-KR")}곳 변경 · ${(e.summary_ko || "").slice(0, 40)}`;
      // 그래프는 장식(aria-hidden)이라 탭 순서에서 뺀다 — 막대 124개를 지나야 검색에 닿던 문제. 마우스 클릭은 그대로.
      return `<button class="spark-bar sev-${esc(sev)}" type="button" tabindex="-1" style="height:${h}%" data-id="${esc(e.entry_id)}" title="${esc(title)}"></button>`;
    })
    .join("");
  el.addEventListener("click", (ev) => {
    const b = ev.target.closest(".spark-bar");
    if (b) openEntry(b.dataset.id, true);
  });
}

/* ---------- 컨트롤 ---------- */
function wireControls() {
  let timer = null;
  $("#search").addEventListener("input", (ev) => {
    // 글자마다 목록을 다시 그리지 않도록 잠깐 모아서 한 번에
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (setQuery(ev.target.value)) refresh(true); // 그사이 Esc·초기화로 바뀌었을 수 있어 지금 값을 읽는다
    }, 120);
  });
  $("#sort").addEventListener("change", (ev) => { activeSort = ev.target.value; refresh(true); });
  $("#type").addEventListener("change", (ev) => { activeType = ev.target.value; refresh(true); });
  $("#expand-all").addEventListener("click", toggleExpandAll);
  $("#visit").addEventListener("click", onVisitClick);

  $("#filters").querySelectorAll(".chip").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (btn.dataset.sev) {
        activeSev = activeSev === btn.dataset.sev ? null : btn.dataset.sev;
      } else {
        activeFilter = btn.dataset.filter;
      }
      refresh(true);
    });
  });
  $("#stats").querySelectorAll(".stat").forEach((btn) => {
    btn.addEventListener("click", () => {
      activeFilter = btn.dataset.filter;
      refresh();
      keepListInView(true);
    });
  });
  $("#result-reset").addEventListener("click", () => {
    resetFilters();
    refresh(true);
    $("#search").focus({ preventScroll: true });
  });

  // 피드 안의 클릭은 한 번만 연결한다(다시 그릴 때마다 리스너 수백 개를 붙이지 않게)
  const feed = $("#feed");
  feed.addEventListener("click", onFeedClick);
  feed.addEventListener("toggle", onDetailsToggle, true); // toggle 은 버블되지 않아 캡처로 받는다
}

function buildTypes() {
  const count = new Map();
  ALL.filter((e) => e._ok).forEach((e) => new Set(e.tags || []).forEach((t) => count.set(t, (count.get(t) || 0) + 1)));
  const types = [...count].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "ko"));
  $("#type").innerHTML = '<option value="">전체 분류</option>' +
    types.map(([t, n]) => `<option value="${esc(t)}">${esc(t)} (${n})</option>`).join("");
  if (activeType && !count.has(activeType)) activeType = "";
}

function setQuery(value) {
  const q = String(value || "").trim();
  if (q === query) return false;
  query = q;
  terms = Core.searchTerms(q);
  return true;
}

// 조건이 바뀐 뒤 공통 처리: 처음 묶음부터 다시 그리고, 버튼 상태와 주소를 맞춘다
function refresh(toList) {
  shown = PAGE;
  syncControls();
  render();
  writeUrl();
  if (toList) keepListInView();
}

/* ---------- 주소에 조건 남기기 ---------- */
// 새로고침하거나 링크를 보내도 같은 목록이 나오게 한다. 기록 하나를 가리키는 #e-번호 와 함께 쓸 수 있다.
const FILTERS = ["all", "submarine", "linked", "stable", "recurring"];
const SORTS = ["newest", "severity", "changes"];
function readUrl() {
  const p = new URLSearchParams(location.search);
  if (FILTERS.includes(p.get("filter"))) activeFilter = p.get("filter");
  if (SORTS.includes(p.get("sort"))) activeSort = p.get("sort");
  if (SEV_RANK[p.get("sev")]) activeSev = p.get("sev");
  activeType = p.get("type") || "";
  if (p.get("q")) { setQuery(p.get("q")); $("#search").value = query; }
}

function writeUrl() {
  const p = new URLSearchParams();
  if (query) p.set("q", query);
  if (activeFilter !== "all") p.set("filter", activeFilter);
  if (activeSev) p.set("sev", activeSev);
  if (activeType) p.set("type", activeType);
  if (activeSort !== "newest") p.set("sort", activeSort);
  const qs = p.toString();
  history.replaceState(null, "", location.pathname + (qs ? "?" + qs : ""));
}

function syncControls() {
  const mark = (b, on) => { b.classList.toggle("active", on); b.setAttribute("aria-pressed", String(on)); };
  document.querySelectorAll(".chip[data-filter]").forEach((b) => mark(b, b.dataset.filter === activeFilter));
  // 처음 화면에서 "전체 기록" 칸이 강조되지 않게 — 거르고 있을 때만 켠다
  document.querySelectorAll(".stat").forEach((b) => mark(b, activeFilter !== "all" && b.dataset.filter === activeFilter));
  document.querySelectorAll(".sev-chip").forEach((b) => mark(b, b.dataset.sev === activeSev));
  $("#sort").value = activeSort;
  $("#type").value = activeType;
  $("#type").classList.toggle("on", !!activeType);
}

function resetFilters() {
  activeFilter = "all"; activeSev = null; activeType = ""; onlyFresh = false; activeSort = "newest";
  setQuery("");
  $("#search").value = "";
}

function toggleExpandAll() {
  expandedAll = !expandedAll;
  const btn = $("#expand-all");
  btn.setAttribute("aria-pressed", String(expandedAll));
  btn.textContent = expandedAll ? "전체 접기" : "전체 펼치기";
  openIds.clear();
  if (expandedAll) ALL.forEach((e) => openIds.add(String(e.entry_id)));
  const cards = document.querySelectorAll(".card");
  if (expandedAll) cards.forEach(buildBody);
  cards.forEach((c) => markOpen(c, expandedAll));
}

/* ---------- 필터/정렬/렌더 ---------- */
function matchesFilter(e) {
  // 분석 전 보류·수집 오류는 분류도 심각도도 없다 — '전체'에서만 보인다
  if (onlyFresh && !visit.fresh.has(String(e.entry_id))) return false;
  if (!e._ok) return activeFilter === "all" && !activeSev && !activeType;
  if (activeType && !(e.tags || []).includes(activeType)) return false;
  if (activeFilter === "submarine" && e._kind !== "sub") return false;
  if (activeFilter === "linked" && e._kind !== "linked") return false;
  if (activeFilter === "stable" && e.stability !== "stable") return false;
  if (activeFilter === "recurring" && e.stability !== "recurring") return false;
  if (activeSev && (e.severity || "minor") !== activeSev) return false;
  return true;
}

function matchesQuery(e) {
  return !terms.length || Core.hits(e._hay, terms);
}

function sortItems(items) {
  const arr = [...items];
  if (activeSort === "severity") {
    const rank = (e) => (e._ok ? SEV_RANK[e.severity] || 0 : -1);
    arr.sort((a, b) => rank(b) - rank(a) || b._ts - a._ts);
  } else if (activeSort === "changes") {
    arr.sort((a, b) => b._mag - a._mag || b._ts - a._ts);
  } else {
    arr.sort((a, b) => b._ts - a._ts);
  }
  return arr;
}

function render() {
  const feed = $("#feed");
  const items = sortItems(ALL.filter((e) => matchesFilter(e) && matchesQuery(e)));
  current = items;

  const total = ALL.length;
  const narrowed = items.length !== total;
  $("#result-count").textContent = narrowed
    ? `${total}건 중 ${items.length}건${query ? ` · "${query}"` : ""}${onlyFresh ? " · 새 기록만" : ""}`
    : `${total}건`;
  $("#result-reset").hidden = !(narrowed || query || activeFilter !== "all" || activeSev || activeType);

  if (!total) {
    feed.innerHTML = '<div class="empty"><b>아직 올라온 기록이 없습니다.</b><br>매일 한 번 새 변경을 확인합니다.</div>';
    return;
  }
  if (!items.length) {
    feed.innerHTML =
      '<div class="empty"><b>조건에 맞는 기록이 없습니다.</b><br>' +
      (query ? "게임 안 이름은 영어로 적혀 있습니다. 영어 이름이나 더 짧은 낱말로 찾아보세요." : "필터를 줄이면 더 많은 기록이 보입니다.") +
      '<div class="empty-action"><button class="ghost-btn" type="button" data-action="reset">필터·검색 초기화</button></div></div>';
    return;
  }
  feed.innerHTML = cardsHtml(0, shown) + moreHtml();
}

let current = [];             // 지금 조건에 맞는 기록(정렬된 순서)

// 최신순일 때는 달이 바뀌는 자리에 "2026년 12월 · 5건" 을 넣는다
function cardsHtml(from, to) {
  const perMonth = new Map();
  const byMonth = activeSort === "newest";
  if (byMonth) current.forEach((e) => perMonth.set(monthOf(e), (perMonth.get(monthOf(e)) || 0) + 1));
  return current.slice(from, to).map((e, i) => {
    const m = monthOf(e), prev = current[from + i - 1];
    const label = byMonth && (!prev || monthOf(prev) !== m)
      ? `<p class="month">${esc(m)} <span>${perMonth.get(m)}건</span></p>` : "";
    return label + card(e);
  }).join("");
}

function moreHtml() {
  const left = current.length - shown;
  if (left <= 0) return "";
  return `<button class="ghost-btn more-btn" type="button" data-action="more">기록 ${Math.min(PAGE, left)}건 더 보기 <span>(남은 기록 ${left}건)</span></button>`;
}

function showMore() {
  const from = shown;
  shown += PAGE;
  const btn = $(".more-btn");
  btn.insertAdjacentHTML("beforebegin", cardsHtml(from, shown));
  btn.outerHTML = moreHtml();
  const first = document.getElementById("e-" + current[from].entry_id);
  if (first) first.querySelector(".card-toggle").focus({ preventScroll: true });
}

/* ---------- 카드 ---------- */
function card(e) {
  const id = esc(e.entry_id);
  const sev = e.severity || "minor";
  const open = openIds.has(String(e.entry_id));
  const back = e.backfilled ? '<span class="badge badge-backfill">📚 과거 기록</span>' : "";
  const fresh = visit.fresh.has(String(e.entry_id)) ? '<span class="badge badge-amber">새 기록</span>' : "";
  const tags = (e.tags || [])
    .map((t) => `<button class="tag" type="button" data-tag="${esc(t)}" aria-label="분류 ${esc(t)}만 보기">${esc(t)}</button>`).join("");
  const files = (e.files_changed || []).map((f) => `${esc(f.path)} (${f.count})`).join(", ");
  const when = e._ts && e.posted_at
    ? `<time datetime="${new Date(e._ts).toISOString()}" title="원본 표기: ${esc(e.posted_at)}">${esc(formatKst(e._ts))}</time>`
    : esc(e.posted_at || "날짜 미상");

  // 본문(해석·원문)은 펼칠 때 만든다 — 처음 그리기와 검색 때마다 124장 전체 본문을 만들지 않게
  return `
  <article class="card${open ? " open" : ""}" id="e-${id}" data-id="${id}" data-sev="${e._ok ? esc(sev) : ""}" data-stab="${e._ok ? esc(e.stability || "") : ""}">
    <div class="card-head">
      <div class="card-top">
        <span class="file-no">FILE №${String(e._seq).padStart(3, "0")}</span>
        <span class="card-top-spacer"></span>
        <span class="chev" aria-hidden="true">⌄</span>
      </div>
      <div class="badges">
        ${fresh}
        ${KIND_BADGE[e._kind]}
        ${e._ok ? stabBadge(e.stability) : ""}
        ${back}
        ${e._ok ? `<span class="sev ${esc(sev)}">${SEV_LABEL[sev] || esc(sev)}</span>` : ""}
        ${tags}
      </div>
      <h2><button class="card-toggle" type="button" aria-expanded="${open}" aria-controls="b-${id}">${marked(e.summary_ko || "(요약 없음)")}</button></h2>
      ${foundLine(e)}
      <div class="card-meta">
        <span>🗓 <b>${when}</b></span>
        <span>🎮 ${esc(e.eft_version || "버전 미상")}</span>
        ${files ? `<span>📄 ${files}</span>` : ""}
      </div>
    </div>
    <div class="card-body" id="b-${id}">
      <div class="card-body-inner"${open ? ' data-built="1"' : ""}>${open ? bodyHtml(e) : ""}</div>
    </div>
  </article>`;
}

function bodyHtml(e) {
  const source = e.source_url
    ? `<a class="share-btn" href="${esc(e.source_url)}" target="_blank" rel="noopener">원본 보기 ↗</a>`
    : "";
  return `
        ${holdBlock(e)}
        ${e._ok ? patchNoteBlock(e) : ""}
        ${e._ok ? stabilityBlock(e) : ""}
        ${valuesBlock(e)}
        ${(e.changes || []).map(changeBlock).join("")}
        ${rawBlock(e)}
        <div class="share-row">
          <button class="share-btn" type="button" data-id="${esc(e.entry_id)}">🔗 링크 복사</button>
          ${source}
        </div>`;
}

function buildBody(cardEl) {
  const inner = cardEl.querySelector(".card-body-inner");
  if (!inner || inner.dataset.built) return;
  const e = ALL.find((x) => String(x.entry_id) === cardEl.dataset.id);
  if (e) inner.innerHTML = bodyHtml(e);
  inner.dataset.built = "1";
}

function markOpen(cardEl, open) {
  cardEl.classList.toggle("open", open);
  const btn = cardEl.querySelector(".card-toggle");
  if (btn) btn.setAttribute("aria-expanded", String(open));
}

function setOpen(cardEl, open) {
  if (open) buildBody(cardEl);
  markOpen(cardEl, open);
  if (open) openIds.add(cardEl.dataset.id);
  else openIds.delete(cardEl.dataset.id);
}

function onFeedClick(ev) {
  const t = ev.target;
  const tag = t.closest(".tag");
  if (tag) {
    // 글자 검색이 아니라 분류로 거른다 — "AI" 를 누르면 Thailand 같은 글자까지 걸리던 문제
    activeType = tag.dataset.tag;
    refresh();
    keepListInView(true);
    $("#type").focus({ preventScroll: true });
    return;
  }
  const go = t.closest("[data-go]");
  if (go) { openEntry(go.dataset.go, true); return; }
  const share = t.closest("button.share-btn");
  if (share) { copyLink(share); return; }
  const act = t.closest("[data-action]");
  if (act) {
    if (act.dataset.action === "reset") { resetFilters(); refresh(); renderVisit(); $("#search").focus({ preventScroll: true }); }
    else if (act.dataset.action === "more") showMore();
    else if (act.dataset.action === "rows") fillValues(act.closest(".values"), true);
    return;
  }
  const head = t.closest(".card-head");
  if (head) { const c = head.closest(".card"); setOpen(c, !c.classList.contains("open")); }
}

// 필터·검색·정렬을 바꿨을 때 목록 한가운데(또는 끝)에 남지 않게 결과 첫 줄로 옮긴다.
// 아직 목록 위쪽에 있으면 건드리지 않는다. force 는 태그를 눌러 검색했을 때(항상 결과로 이동).
function keepListInView(force) {
  const bar = $(".controls-bar");
  const top = $(".result-line").getBoundingClientRect().top + window.scrollY - bar.offsetHeight - 6;
  if (force || window.scrollY > top) window.scrollTo({ top: Math.max(0, top), behavior: "auto" });
}

function holdBlock(e) {
  if (e._ok) return "";
  const files = esc((e.files_changed || []).map((f) => f.path + " (" + f.count + ")").join(", ") || "변경 감지됨");
  const reason = e.patch_note && e.patch_note.reason_ko ? esc(e.patch_note.reason_ko) : "";
  if (e._kind === "error") {
    return `<div class="panel-block locked-block hold-error">
    ⚠️ <b>수집 오류 기록</b> — 실제 게임 변경이 아닙니다. 게임 서버의 오류 응답(Cloudflare 502 등)이
    원본 사이트에 변경처럼 기록됐거나, 그 오류가 풀리며 값이 원래대로 돌아온 기록입니다.
    그래서 해석하지 않았고 분류·안정성 판정에서도 뺐습니다.
    ${reason ? `<div class="reason">${reason}</div>` : ""}
  </div>`;
  }
  if (e._kind === "held") {
    return `<div class="panel-block locked-block">
    ⏳ <b>해석 대기 중</b> — 변경 내용은 받아 두었지만 자동 해석이 일시적으로 실패했습니다.
    다음 자동 갱신 때 다시 해석해 채웁니다.
    <div class="reason">원본에서 확인: ${files}</div>
  </div>`;
  }
  return `<div class="panel-block locked-block">
    🔒 <b>공개 대기 중</b> — 원본(tarkov-changes)이 게시 후 12시간 동안 비공개라
    아직 변경 내용을 받지 못했습니다. 실제 변경은 존재하며, 잠금이 풀리면 다음 자동 갱신 때
    한글 해석이 채워집니다.
    <div class="reason">원본에서 확인: ${files}</div>
  </div>`;
}

function stabBadge(stab) {
  const M = {
    recurring: '<span class="badge badge-recurring">🔁 반복 이벤트</span>',
    stable: '<span class="badge badge-signal">📌 안정 유지</span>',
    superseded: '<span class="badge badge-super">♻️ 이후 갱신됨</span>',
  };
  return M[stab] || "";
}

function stabilityBlock(e) {
  if (!e.stability || !e.stability_detail_ko) return "";
  const ICON = { recurring: "🔁", stable: "📌", superseded: "♻️" };
  return `<div class="panel-block stability ${esc(e.stability)}">
    ${ICON[e.stability] || "📊"} <b>안정성 자동 판정</b>
    <div class="reason">${esc(stabilityText(e))}</div>
  </div>`;
}

// 판정 근거를 숫자(stability_stats)로 풀어 쓴다. 숫자가 없으면 파이프라인이 적은 문장 그대로.
function stabilityText(e) {
  const s = e.stability_stats;
  if (!s) return e.stability_detail_ko;
  if (e.stability === "stable") return "이 뒤로 같은 값이 다시 바뀐 적이 없습니다.";
  if (e.stability === "recurring") {
    return `바뀐 값 ${s.changed_keys}개 중 ${s.recurring_keys}개가 예전 값으로 되돌아온 적이 있습니다. 켰다 껐다 하는 이벤트성 변경으로 봅니다.`;
  }
  if (e.stability === "superseded") return `이 뒤로 같은 값이 ${s.later_changes}번 더 바뀌었습니다. 지금 값은 여기 적힌 것과 다를 수 있습니다.`;
  return e.stability_detail_ko;
}

function patchNoteBlock(e) {
  const pn = e.patch_note || {};
  if (e.is_submarine) {
    return `<div class="panel-block patchnote submarine">
      🌊 <b>잠수함 패치</b> — 공식 패치노트에서 대응 공지를 찾지 못했습니다.
      <div class="reason">${esc(pn.reason_ko || "")}</div>
    </div>`;
  }
  const link = pn.url
    ? `<a href="${esc(pn.url)}" target="_blank" rel="noopener">${esc(pn.title || "공식 패치노트")} ↗</a>`
    : esc(pn.title || "");
  return `<div class="panel-block patchnote linked">
    🔗 <b>관련 공지</b>: ${link}
    <div class="reason">${esc(pn.reason_ko || "")}</div>
  </div>`;
}

function changeBlock(c) {
  const v = Core.cleanPair(c.before_ko, c.after_ko);
  const ba = v.old || v.new ? `<div class="ba">${pairHtml(v.old, v.new, v.delta)}</div>` : "";
  return `<div class="change">
    ${c.key_path ? `<div class="keypath">${marked(c.key_path)}</div>` : ""}
    ${ba}
    ${c.explanation_ko ? `<div class="explain">${marked(c.explanation_ko)}</div>` : ""}
    ${c.impact_ko ? `<div class="impact">${esc(c.impact_ko)}</div>` : ""}
  </div>`;
}

// 이전 → 새 값. 긴 글이 조금만 바뀌었으면 달라진 부분만 밑줄로 짚는다
function pairHtml(before, after, d, word) {
  const w = word || (() => "");
  const s = Core.splitCommon(before, after);
  const text = (side) => {
    const raw = side === "old" ? before : after;
    if (s) return esc(s.head) + (s[side] ? `<u>${esc(s[side])}</u>` : "") + esc(s.tail);
    return w(raw) ? `${esc(w(raw))} (${esc(raw)})` : esc(raw || "—");
  };
  return `<span class="before"><span class="sr">이전 </span>${text("old")}</span><span class="arrow" aria-hidden="true">→</span>` +
    `<span class="after"><span class="sr">새 값 </span>${text("new")}</span>${deltaHtml(d)}`;
}

function deltaHtml(d) {
  if (!d) return "";
  const pct = Core.formatPct(d.pct);
  return `<span class="delta"><span aria-hidden="true">${d.up ? "▲" : "▼"}</span><span class="sr">${d.up ? "증가" : "감소"}</span>${pct ? " " + pct : ""}</span>`;
}

/* ---------- 바뀐 값 표(원문 diff 를 읽어 만든다) ---------- */
function parsed(e) {
  if (!e._diff) e._diff = e._kind === "error" ? { rows: [], cut: false } : Core.parseDiff(e.raw_text);
  return e._diff;
}

const rowKey = (r) => r.file + "|" + r.path.join("|");
let historyIndex = null;      // 같은 값(파일+경로)이 바뀐 기록 모음 — 표를 처음 열 때 만든다
function historyOf(r) {
  if (!historyIndex) {
    historyIndex = new Map();
    ALL.forEach((e) => parsed(e).rows.forEach((x) => {
      if (x.op !== "mod" || Core.isBlock(x.old) || Core.isBlock(x.new)) return;
      const k = rowKey(x);
      if (!historyIndex.has(k)) historyIndex.set(k, []);
      historyIndex.get(k).push({ e, row: x });
    }));
  }
  return historyIndex.get(rowKey(r)) || [];
}

function valuesBlock(e) {
  const d = parsed(e);
  if (!d.rows.length) return "";
  const n = d.rows.length.toLocaleString("ko-KR");
  // 검색으로 찾아온 기록이면 표를 펼쳐 둔다 — 찾은 값이 바로 보이게
  const open = terms.length && d.rows.some((r) => rowHit(r)) ? " open" : "";
  return `<details class="raw-toggle values" data-id="${esc(e.entry_id)}"${open}>
    <summary>${d.cut ? `바뀐 값 보기 · 앞부분 ${n}곳` : `바뀐 값 모두 보기 · ${n}곳`}</summary>
    <div class="values-body"></div>
  </details>`;
}

const rowText = (r) => (r.path.join(" ") + " " + r.path.map(Core.gloss).join(" ") + " " + (r.old || "") + " " + (r.new || "")).toLowerCase();
const rowHit = (r) => Core.hits(rowText(r), terms);

function fillValues(box, all) {
  const e = ALL.find((x) => String(x.entry_id) === box.dataset.id);
  const body = box.querySelector(".values-body");
  if (!e || (body.dataset.filled && !all)) return;
  body.dataset.filled = "1";
  const d = parsed(e);
  let rows = d.rows;
  if (terms.length) rows = [...rows.filter(rowHit), ...rows.filter((r) => !rowHit(r))]; // 찾은 값을 맨 위로
  const list = all ? rows : rows.slice(0, ROWS_SHOWN);

  let html = "", group = null;
  list.forEach((r, i) => {
    const names = Core.crumbs(r.path);
    const parent = names.slice(0, -1);
    const id = r.file + "|" + parent.join("|");
    const next = list[i + 1] && Core.crumbs(list[i + 1].path);
    const nextSame = next && list[i + 1].file + "|" + next.slice(0, -1).join("|") === id;
    if (parent.length && id !== group && nextSame) { html += `<div class="row-group">${crumbHtml(parent)}</div>`; group = id; }
    else if (id !== group) group = null;
    html += rowHtml(e, r, group === id && parent.length ? names.slice(-1) : names, group === id && parent.length);
  });
  if (list.length < rows.length) {
    html += `<button class="ghost-btn" type="button" data-action="rows">나머지 ${(rows.length - list.length).toLocaleString("ko-KR")}곳 더 보기</button>`;
  }
  if (d.cut) {
    html += `<p class="values-note">원문이 길어 앞부분만 실었습니다. 전체 ${e._mag.toLocaleString("ko-KR")}곳은 ${
      e.source_url ? `<a href="${esc(e.source_url)}" target="_blank" rel="noopener">원본 사이트 ↗</a>` : "원본 사이트"}에서 볼 수 있습니다.</p>`;
  }
  body.innerHTML = html;
}

function crumbHtml(names) {
  return names.map((k) => {
    const g = Core.gloss(k);
    const label = k === "data" ? "전체 내용" : k;
    return `<span class="crumb">${marked(label)}${g ? ` <em>${marked(g)}</em>` : ""}</span>`;
  }).join('<span class="crumb-sep" aria-hidden="true">›</span>');
}

function rowHtml(e, r, names, grouped) {
  const key = r.path[r.path.length - 1];
  const block = Core.isBlock(r.old) || Core.isBlock(r.new);
  let value;
  if (block) {
    const lines = Math.max(...[r.old, r.new].map((v) => (v ? v.split("\n").length : 0)));
    value = `<span class="row-op ${r.op}">${{ add: "새로 추가", del: "삭제", mod: "통째로 교체" }[r.op]}</span><span class="row-more">묶음 값 ${lines}줄 · 아래 원문에서 확인</span>`;
  } else if (r.op === "mod") {
    value = pairHtml(r.old, r.new, Core.delta(r), (v) => Core.valueWord(key, v));
  } else {
    const v = r.op === "add" ? r.new : r.old;
    value = `<span class="row-op ${r.op}">${r.op === "add" ? "새로 추가" : "삭제"}</span>` +
      (v ? `<span class="${r.op === "add" ? "after" : "before"}">${esc(v)}</span>` : "");
  }
  const others = r.op === "mod" && !block ? historyOf(r).filter((h) => h.e !== e) : [];
  const hist = others.length ? `<details class="hist">
      <summary>이 값이 바뀐 다른 기록 ${others.length}건</summary>
      <ul>${others.map((h) => `<li><button type="button" data-go="${esc(h.e.entry_id)}">${esc(formatDay(h.e._ts, true))}</button>
        <span>${esc(h.row.old)} → ${esc(h.row.new)}</span></li>`).join("")}</ul>
    </details>` : "";
  return `<div class="row${grouped ? " grouped" : ""}">
    <div class="row-name">${crumbHtml(names)}</div>
    <div class="ba">${value}</div>${hist}
  </div>`;
}

/* ---------- 검색 결과 짚어 주기 ---------- */
function marked(text) {
  const t = String(text == null ? "" : text);
  if (!terms.length) return esc(t);
  let out = "", at = 0;
  for (const [a, b] of Core.markRanges(t, terms)) { out += esc(t.slice(at, a)) + `<mark>${esc(t.slice(a, b))}</mark>`; at = b; }
  return out + esc(t.slice(at));
}

// 요약에 안 보이는 말이 원문에서 걸렸으면, 어디서 찾았는지 한 줄로 알려 준다
function foundLine(e) {
  if (!terms.length || Core.hits(String(e.summary_ko || "").toLowerCase(), terms)) return "";
  const rows = parsed(e).rows.filter(rowHit);
  if (!rows.length) return "";
  const r = rows[0];
  const simple = r.op === "mod" && !Core.isBlock(r.old) && !Core.isBlock(r.new) && (r.old + r.new).length < 40;
  return `<p class="found">원문에서 찾음: ${crumbHtml(Core.crumbs(r.path))}${
    simple ? ` <b>${esc(r.old)} → ${esc(r.new)}</b>` : ""}${rows.length > 1 ? ` 외 ${rows.length - 1}곳` : ""}</p>`;
}

function rawBlock(e) {
  if (!e.raw_text) return "";
  // 원문(최대 2만 자)은 '원문 diff 보기'를 열 때 채운다(onDetailsToggle)
  return `<details class="raw-toggle" data-id="${esc(e.entry_id)}">
    <summary>원문 diff 보기</summary>
    <pre tabindex="0" aria-label="원문 diff"></pre>
  </details>`;
}

function onDetailsToggle(ev) {
  const d = ev.target;
  if (!(d instanceof HTMLDetailsElement) || !d.classList.contains("raw-toggle") || !d.open) return;
  if (d.classList.contains("values")) { fillValues(d); return; }
  const pre = d.querySelector("pre");
  if (pre && !pre.dataset.filled) {
    const e = ALL.find((x) => String(x.entry_id) === d.dataset.id);
    pre.textContent = e ? e.raw_text : "";
    pre.dataset.filled = "1";
  }
}

/* ---------- 딥링크 / 공유 ---------- */
function openEntry(id, scrollTo, reset) {
  const same = (e) => String(e.entry_id) === String(id);
  if (!ALL.some(same)) return;
  if (reset || !current.some(same)) {
    // 필터·검색에 가려진 기록이면 조건을 풀고 다시 그린다(그래프 막대·딥링크를 눌러도 아무 일 없던 문제)
    resetFilters();
    refresh();
    renderVisit();
  }
  let card = document.getElementById("e-" + id);
  if (!card) {
    // 아직 '더 보기' 아래에 있는 기록 — 그 기록까지 그린다
    shown = Math.ceil((current.findIndex(same) + 1) / PAGE) * PAGE;
    render();
    card = document.getElementById("e-" + id);
  }
  if (!card) return;
  setOpen(card, true);
  if (scrollTo) {
    // 카드 머리가 고정 바 바로 아래에 오게(scroll-margin-top) — 긴 카드는 가운데 정렬하면 머리가 화면 밖으로 나간다
    card.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
    card.classList.remove("flash");
    void card.offsetWidth; // 리플로우로 애니메이션 재시작
    card.classList.add("flash");
  }
}

function handleHash() {
  let id = location.hash.replace(/^#e-?/, "");
  try { id = decodeURIComponent(id); } catch (err) { /* 잘못된 % 표기는 그대로 둔다 */ }
  if (id && id[0] !== "#") openEntry(id, true);
}

function copyLink(btn) {
  const id = btn.dataset.id;
  const url = location.origin + location.pathname + "#e-" + id;
  const orig = "🔗 링크 복사";
  const show = (text, ok) => {
    btn.textContent = text;
    btn.classList.toggle("copied", ok);
    setTimeout(() => { btn.textContent = orig; btn.classList.remove("copied"); }, 1800);
  };
  // 복사가 막힌 환경에서는 '복사됨'이라고 하지 않고, 주소창에 링크를 띄워 직접 복사할 수 있게 한다
  const fallback = () => { history.replaceState(null, "", "#e-" + id); show("주소창에 링크 표시됨", false); };
  if (navigator.clipboard && window.isSecureContext) {
    navigator.clipboard.writeText(url).then(() => show("✓ 복사됨", true), fallback);
  } else {
    fallback();
  }
}

/* ---------- 키보드 ---------- */
function wireKeyboard() {
  document.addEventListener("keydown", (ev) => {
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return; // Ctrl+E 같은 브라우저 단축키와 겹치지 않게
    const tag = (ev.target.tagName || "").toLowerCase();
    const typing = tag === "input" || tag === "textarea" || tag === "select";
    if (ev.key === "/" && !typing) { ev.preventDefault(); $("#search").focus(); }
    else if (ev.key === "Escape" && ev.target.id === "search") {
      ev.target.value = "";
      if (setQuery("")) refresh(true);
      ev.target.blur();
    } else if (ev.key.toLowerCase() === "e" && !typing) {
      toggleExpandAll();
    }
  });
}

/* ---------- 맨 위로 ---------- */
function wireToTop() {
  const btn = $("#to-top");
  window.addEventListener("scroll", () => { btn.hidden = window.scrollY < 600; }, { passive: true });
  btn.addEventListener("click", () =>
    window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" }));
}

// 고정 검색 바 높이를 CSS 변수로 알려 준다 — 딥링크로 간 카드가 바에 가려지지 않게(.card scroll-margin-top)
function trackBarHeight() {
  const bar = $(".controls-bar");
  const set = () => document.documentElement.style.setProperty("--bar-h", bar.offsetHeight + "px");
  set();
  window.addEventListener("resize", set, { passive: true });
}

/* ---------- 유틸 ---------- */
function timeAgo(ts) {
  if (!ts) return "시점 미상";
  const diff = Date.now() - ts;
  const min = Math.round(diff / 60000);
  if (min < 1) return "방금 전";
  if (min < 60) return min + "분 전";
  const hr = Math.round(min / 60);
  if (hr < 24) return hr + "시간 전";
  const day = Math.round(hr / 24);
  if (day < 30) return day + "일 전";
  const mon = Math.round(day / 30);
  if (mon < 12) return mon + "개월 전";
  return Math.round(mon / 12) + "년 전";
}

// 게시 시각을 한국 시간으로: "2026-11-28 (토) 03:56 KST"
const KST_PARTS = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit",
  weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});
function formatKst(ts) {
  const p = {};
  KST_PARTS.formatToParts(new Date(ts)).forEach((x) => { p[x.type] = x.value; });
  return `${p.year}-${p.month}-${p.day} (${p.weekday}) ${p.hour}:${p.minute} KST`;
}

// "12월 17일" — 올해가 아니거나 full 이면 연도까지
function formatDay(ts, full) {
  if (!ts) return "날짜 미상";
  const p = {};
  KST_PARTS.formatToParts(new Date(ts)).forEach((x) => { p[x.type] = x.value; });
  const thisYear = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Seoul" }).slice(0, 4);
  return `${full || p.year !== thisYear ? p.year + "년 " : ""}${+p.month}월 ${+p.day}일`;
}

function monthOf(e) {
  return e._ts ? formatDay(e._ts, true).replace(/ \d+일$/, "") : "날짜 미상";
}

function formatGenerated(iso) {
  if (!iso) return "—";
  try {
    // 보는 사람의 기기 시간대와 상관없이 한국 시간으로
    return new Date(iso).toLocaleString("ko-KR", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Seoul" }) + " KST";
  } catch { return iso; }
}

function esc(s) {
  return String(s == null ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

init();
