"use strict";

/* =========================================================================
   SILENT CHANGES — 필드북 피드 렌더러
   data.json(파이프라인 산출물)을 읽어 월별로 묶은 기록 목록을 그린다.
   ========================================================================= */

let ALL = [];                 // 정규화된 전체 엔트리
let activeFilter = "all";     // all | submarine | linked | stable | recurring | hold
let activeSev = null;         // major | minor | trivial | null
let activeSort = "newest";    // newest | severity | changes
let query = "";
let expandedAll = false;
const openIds = new Set();    // 펼친 기록(재렌더 후에도 유지)

const SEV_LABEL = { major: "큰 변화", minor: "보통", trivial: "사소함" };
const SEV_RANK = { major: 3, minor: 2, trivial: 1 };
const STAB_LABEL = { stable: "안정 유지", recurring: "반복 이벤트", superseded: "이후 갱신됨" };
const KIND_LABEL = {
  sub: "잠수함", linked: "공지 연결",
  pending: "공개 대기", held: "해석 대기", error: "수집 오류",
};
// 파이프라인 태그(pipeline.py HELD_TAG / SOURCE_ERROR_TAG)
const TAG_HELD = "해석대기";
const TAG_SOURCE_ERROR = "수집오류";
const TAG_PENDING = "공개대기";
const STATE_TAGS = new Set([TAG_HELD, TAG_SOURCE_ERROR, TAG_PENDING]);
const RAW_FEED_LIMIT = 20000; // pipeline.py RAW_TEXT_FEED_LIMIT
const MONTHS = {
  january: 0, february: 1, march: 2, april: 3, may: 4, june: 5,
  july: 6, august: 7, september: 8, october: 9, november: 10, december: 11,
};
// 원본 게시 시각의 시간대 약어 → UTC 오프셋(시간)
const TZ = { EST: -5, EDT: -4, CST: -6, CDT: -5, MST: -7, MDT: -6, PST: -8, PDT: -7, UTC: 0, GMT: 0, MSK: 3, KST: 9 };
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const $ = (sel) => document.querySelector(sel);

const fmtDay = new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", month: "2-digit", day: "2-digit" });
const fmtWeek = new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", weekday: "short" });
const fmtTime = new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const fmtYM = new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit" });
const fmtFull = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul", year: "numeric", month: "long", day: "numeric",
  weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});

/* ---------- 초기화 ---------- */
async function init() {
  showSkeleton();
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
  $("#generated-at").textContent = formatGenerated(feed.generated_at);
  $("#record-count").textContent = ALL.length + "건";

  const legend = $("#legend");
  if (legend && window.matchMedia("(min-width: 1000px)").matches) legend.open = true;

  buildTabs();
  wireControls();
  render();
  handleHash();
  window.addEventListener("hashchange", handleHash);
  wireKeyboard();
  wireToTop();
}

function showLoadError() {
  $("#generated-at").textContent = "불러오지 못함";
  $("#result-count").textContent = "";
  $("#feed").innerHTML =
    '<div class="empty"><p><b>기록을 불러오지 못했습니다.</b></p>' +
    "<p>네트워크 상태를 확인한 뒤 다시 시도해 주세요. 처음 설치한 경우에는 파이프라인이 한 번 실행되어야 기록이 생깁니다.</p>" +
    '<button class="btn" type="button" id="retry">다시 불러오기</button></div>';
  $("#retry").addEventListener("click", () => location.reload());
}

/* ---------- 정규화 ---------- */
function kindOf(e) {
  const tags = e.tags || [];
  // 수집 오류는 잠금 여부와 상관없이 게임 변경이 아니다(1223·1224 처럼 잠금이 풀린 뒤에도 같은 표시)
  if (tags.includes(TAG_SOURCE_ERROR)) return "error";
  if (e.locked && tags.includes(TAG_HELD)) return "held";
  if (e.locked) return "pending";
  return e.is_submarine ? "sub" : "linked";
}

function normalize(entries) {
  const norm = entries.map((e) => {
    const ts = parsePostedAt(e.posted_at) || Date.parse(e.scraped_at) || 0;
    const fileTotal = (e.files_changed || []).reduce((s, f) => s + (Number(f.count) || 0), 0);
    const magnitude = fileTotal || (e.changes || []).length || 1;
    const kind = kindOf(e);
    const analyzed = kind === "sub" || kind === "linked";
    const hay = [
      e.summary_ko,
      (e.tags || []).join(" "),
      (e.changes || []).map((c) => (c.key_path || "") + " " + (c.explanation_ko || "")).join(" "),
      e.eft_version,
      e.entry_id,
      KIND_LABEL[kind],
    ].join(" ").toLowerCase();
    return { ...e, _ts: ts, _mag: magnitude, _fileTotal: fileTotal, _kind: kind, _analyzed: analyzed, _hay: hay };
  });
  norm.sort((a, b) => b._ts - a._ts);
  return norm;
}

function parsePostedAt(s) {
  if (!s) return null;
  // 예: "Friday, 12 June 2026 - 12:06 PM EDT"
  const m = String(s).match(
    /(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})(?:\s*-\s*(\d{1,2}):(\d{2})\s*(AM|PM)?\s*([A-Z]{2,4})?)?/i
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
  const off = m[7] && TZ[m[7].toUpperCase()] !== undefined ? TZ[m[7].toUpperCase()] : 0;
  return Date.UTC(year, mon, day, hour, min) - off * 3600000;
}

/* ---------- 분류 탭 ---------- */
function tabDefs() {
  const n = (fn) => ALL.filter(fn).length;
  const defs = [
    { filter: "all", label: "전체", value: ALL.length },
    { filter: "submarine", label: "잠수함", value: n((e) => e._kind === "sub") },
    { filter: "linked", label: "공지 연결", value: n((e) => e._kind === "linked") },
    { filter: "stable", label: "안정 유지", value: n((e) => e._analyzed && e.stability === "stable") },
    { filter: "recurring", label: "반복 이벤트", value: n((e) => e._analyzed && e.stability === "recurring") },
  ];
  const hold = n((e) => !e._analyzed);
  if (hold) defs.push({ filter: "hold", label: "보류·오류", value: hold });
  return defs;
}

function buildTabs() {
  $("#filters").innerHTML = tabDefs()
    .map(
      (d) => `<button class="tab" type="button" data-filter="${d.filter}" aria-pressed="${d.filter === activeFilter}">
        <span class="tab-label">${esc(d.label)}</span><span class="tab-count">${d.value}</span>
      </button>`
    )
    .join("");
}

/* ---------- 컨트롤 ---------- */
function wireControls() {
  let t = null;
  $("#search").addEventListener("input", (ev) => {
    clearTimeout(t);
    const v = ev.target.value;
    t = setTimeout(() => { query = v.trim().toLowerCase(); render(); }, 120);
  });
  $("#sort").addEventListener("change", (ev) => { activeSort = ev.target.value; render(); });
  $("#expand-all").addEventListener("click", toggleExpandAll);

  $("#filters").addEventListener("click", (ev) => {
    const btn = ev.target.closest(".tab");
    if (!btn) return;
    activeFilter = btn.dataset.filter;
    syncControls();
    render();
    btn.scrollIntoView({ block: "nearest", inline: "nearest", behavior: reduceMotion ? "auto" : "smooth" });
  });
  $("#sev-filters").addEventListener("click", (ev) => {
    const btn = ev.target.closest(".sev-toggle");
    if (!btn) return;
    activeSev = activeSev === btn.dataset.sev ? null : btn.dataset.sev;
    syncControls();
    render();
  });

  // 피드 안의 클릭은 위임으로 한 번만 연결한다(재렌더마다 수백 개 리스너를 붙이지 않게)
  $("#feed").addEventListener("click", onFeedClick);
  $("#feed").addEventListener("toggle", onRawToggle, true);
  $("#month-index").addEventListener("click", onMonthClick);
}

function syncControls() {
  document.querySelectorAll("#filters .tab").forEach((b) =>
    b.setAttribute("aria-pressed", String(b.dataset.filter === activeFilter)));
  document.querySelectorAll(".sev-toggle").forEach((b) =>
    b.setAttribute("aria-pressed", String(b.dataset.sev === activeSev)));
  $("#sort").value = activeSort;
}

function resetFilters() {
  activeFilter = "all"; activeSev = null; query = ""; activeSort = "newest";
  $("#search").value = "";
  syncControls();
}

function toggleExpandAll() {
  expandedAll = !expandedAll;
  const btn = $("#expand-all");
  btn.setAttribute("aria-pressed", String(expandedAll));
  btn.textContent = expandedAll ? "전체 접기" : "전체 펼치기";
  if (!expandedAll) openIds.clear();
  document.querySelectorAll(".entry").forEach((c) => setOpen(c, expandedAll, false));
}

/* ---------- 필터/정렬/렌더 ---------- */
function matchesFilter(e) {
  if (activeFilter === "hold") return !e._analyzed;
  if (!e._analyzed) {
    // 분석 전 보류·수집 오류는 '전체'와 '보류·오류'에서만, 심각도 필터와는 맞지 않는다
    return activeFilter === "all" && !activeSev;
  }
  if (activeFilter === "submarine" && e._kind !== "sub") return false;
  if (activeFilter === "linked" && e._kind !== "linked") return false;
  if (activeFilter === "stable" && e.stability !== "stable") return false;
  if (activeFilter === "recurring" && e.stability !== "recurring") return false;
  if (activeSev && (e.severity || "minor") !== activeSev) return false;
  return true;
}

function matchesQuery(e) {
  return !query || e._hay.includes(query);
}

function sortItems(items) {
  const arr = [...items];
  if (activeSort === "severity") {
    const rank = (e) => (e._analyzed ? SEV_RANK[e.severity] || 0 : -1);
    arr.sort((a, b) => rank(b) - rank(a) || b._ts - a._ts);
  } else if (activeSort === "changes") {
    arr.sort((a, b) => b._mag - a._mag || b._ts - a._ts);
  } else {
    arr.sort((a, b) => b._ts - a._ts);
  }
  return arr;
}

function monthKey(ts) {
  if (!ts) return "unknown";
  const parts = fmtYM.formatToParts(new Date(ts));
  const y = parts.find((p) => p.type === "year").value.replace(/\D/g, "");
  const m = parts.find((p) => p.type === "month").value.replace(/\D/g, "").padStart(2, "0");
  return `${y}-${m}`;
}

function monthLabel(key) {
  if (key === "unknown") return "날짜 미상";
  const [y, m] = key.split("-");
  return `${y}년 ${+m}월`;
}

function render() {
  const feed = $("#feed");
  const items = sortItems(ALL.filter((e) => matchesFilter(e) && matchesQuery(e)));
  const total = ALL.length;
  const filtered = items.length !== total;
  $("#result-count").textContent = filtered
    ? `${total}건 중 ${items.length}건${query ? ` · 검색어 “${query}”` : ""}`
    : `전체 ${total}건 · ${activeSort === "newest" ? "최신순" : activeSort === "severity" ? "심각도순" : "변경량순"}`;

  renderMonthIndex(items);

  if (!items.length) {
    feed.innerHTML =
      '<div class="empty"><p><b>조건에 맞는 기록이 없습니다.</b></p>' +
      "<p>필터를 풀거나 다른 낱말로 검색해 보세요. 태그(예: 맵, 아이템)나 키 경로 일부로도 찾을 수 있습니다.</p>" +
      '<button class="btn" type="button" data-action="reset">필터·검색 초기화</button></div>';
    return;
  }

  let html = "";
  if (activeSort === "newest") {
    let cur = null;
    for (const e of items) {
      const k = monthKey(e._ts);
      if (k !== cur) {
        if (cur !== null) html += "</div></section>";
        const count = items.filter((x) => monthKey(x._ts) === k).length;
        html += `<section class="month" aria-labelledby="m-${k}">
          <h2 class="month-h" id="m-${k}">${monthLabel(k)}<span class="month-n">${count}건</span></h2><div class="month-list">`;
        cur = k;
      }
      html += entryHtml(e);
    }
    html += "</div></section>";
  } else {
    html = `<div class="month-list flat">${items.map(entryHtml).join("")}</div>`;
  }
  feed.innerHTML = html;

  feed.querySelectorAll(".entry").forEach((c) => {
    if (expandedAll || openIds.has(c.dataset.id)) setOpen(c, true, false);
  });
}

function renderMonthIndex(items) {
  const counts = new Map();
  for (const e of [...items].sort((a, b) => b._ts - a._ts)) {
    const k = monthKey(e._ts);
    const c = counts.get(k) || { n: 0, major: 0 };
    c.n++;
    if (e._analyzed && e.severity === "major") c.major++;
    counts.set(k, c);
  }
  const max = Math.max(1, ...[...counts.values()].map((c) => c.n));
  $("#month-index").innerHTML = [...counts.entries()]
    .map(([k, c]) => `<li><a href="#m-${k}" data-month="${k}">
      <span class="mi-label">${monthLabel(k)}</span>
      <span class="mi-n">${c.n}</span>
      <span class="mi-bar" aria-hidden="true"><span style="width:${Math.round((c.n / max) * 100)}%"><span class="mi-major" style="width:${Math.round((c.major / c.n) * 100)}%"></span></span></span>
      ${c.major ? `<span class="sr-only">, 큰 변화 ${c.major}건</span>` : ""}
    </a></li>`)
    .join("") || '<li class="mi-empty">표시할 기록 없음</li>';
}

function onMonthClick(ev) {
  const a = ev.target.closest("a[data-month]");
  if (!a) return;
  ev.preventDefault();
  if (activeSort !== "newest") {
    activeSort = "newest";
    syncControls();
    render();
  }
  const h = document.getElementById("m-" + a.dataset.month);
  if (h) {
    h.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
    h.setAttribute("tabindex", "-1");
    h.focus({ preventScroll: true });
  }
}

/* ---------- 기록 한 줄 ---------- */
function cleanSummary(s) {
  // 파이프라인 요약 앞의 이모지(🔒 ⏳ ⚠️ ↩️ 등)는 상태 표시가 대신하므로 떼어 낸다
  return String(s || "").replace(/^(?:\p{Extended_Pictographic}|️|‍|\s)+/u, "");
}

function kindLabel(kind) {
  return `<span class="kind kind-${kind}">${KIND_LABEL[kind]}</span>`;
}

function sevLabel(sev) {
  return `<span class="sev sev-${sev}"><span class="sev-bars" aria-hidden="true"><i></i><i></i><i></i></span>${SEV_LABEL[sev] || esc(sev)}</span>`;
}

function stabLabel(stab) {
  return STAB_LABEL[stab] ? `<span class="stab stab-${stab}">${STAB_LABEL[stab]}</span>` : "";
}

function entryHtml(e) {
  const id = esc(e.entry_id);
  const sev = e.severity || "minor";
  const d = e._ts ? new Date(e._ts) : null;
  const iso = d ? d.toISOString() : "";
  const timeHtml = d
    ? `<time datetime="${iso}" title="원본 게시 시각: ${esc(e.posted_at || "")}">
        <span class="t-day">${esc(fmtDay.format(d).replace(/\s/g, "").replace(/\.$/, ""))}</span>
        <span class="t-rest">${esc(fmtWeek.format(d))} ${esc(fmtTime.format(d))}</span>
      </time>`
    : '<span class="t-day">날짜 미상</span>';
  const vol = e._fileTotal ? `변경 ${e._fileTotal.toLocaleString("ko-KR")}건` : "";
  const tags = (e.tags || []).filter((t) => !STATE_TAGS.has(t))
    .map((t) => `<button class="tag" type="button" data-tag="${esc(t)}" aria-label="태그 ${esc(t)}로 검색">#${esc(t)}</button>`)
    .join("");
  const labels = e._analyzed
    ? `${kindLabel(e._kind)}${sevLabel(sev)}${stabLabel(e.stability)}${e.backfilled ? '<span class="stab stab-back">과거 기록 보충</span>' : ""}`
    : kindLabel(e._kind);
  const summary = cleanSummary(e.summary_ko) || "(요약 없음)";

  return `
  <article class="entry k-${e._kind}${e._analyzed ? " is-" + esc(sev) : ""}" id="e-${id}" data-id="${id}">
    <div class="entry-margin">
      ${timeHtml}
      <span class="m-id">#${id}</span>
      ${e.eft_version ? `<span class="m-ver">v${esc(e.eft_version)}</span>` : ""}
      ${vol ? `<span class="m-vol">${vol}</span>` : ""}
    </div>
    <div class="entry-main">
      <div class="labels">${labels}</div>
      <h3 class="entry-h">
        <button class="entry-toggle" type="button" aria-expanded="false" aria-controls="b-${id}">
          <span class="entry-sum">${esc(summary)}</span>
          <svg class="ico chev" aria-hidden="true"><use href="#i-chev"/></svg>
        </button>
      </h3>
      ${tags ? `<div class="tags">${tags}</div>` : ""}
      <div class="entry-body" id="b-${id}" hidden></div>
    </div>
  </article>`;
}

function setOpen(card, open, remember = true) {
  const btn = card.querySelector(".entry-toggle");
  const body = card.querySelector(".entry-body");
  if (!btn || !body) return;
  if (open && !body.dataset.built) {
    const e = ALL.find((x) => String(x.entry_id) === card.dataset.id);
    if (e) body.innerHTML = bodyHtml(e);
    body.dataset.built = "1";
  }
  body.hidden = !open;
  btn.setAttribute("aria-expanded", String(open));
  card.classList.toggle("open", open);
  if (remember) {
    if (open) openIds.add(card.dataset.id);
    else openIds.delete(card.dataset.id);
  }
}

/* ---------- 펼친 본문(처음 펼칠 때만 만든다) ---------- */
function bodyHtml(e) {
  const files = (e.files_changed || [])
    .map((f) => `<li><code>${esc(f.path)}</code> <span>${(Number(f.count) || 0).toLocaleString("ko-KR")}건</span></li>`).join("");
  const filesBlock = files ? `<div class="files"><h4>바뀐 파일</h4><ul>${files}</ul></div>` : "";
  const blocks = [];

  if (!e._analyzed) {
    blocks.push(holdNotice(e));
  } else {
    blocks.push(patchNoteBlock(e));
    blocks.push(stabilityBlock(e));
    if (e.severity_note_ko) {
      blocks.push(`<p class="note-line"><span class="note-k">심각도</span><span class="note-v"><b>${esc(SEV_LABEL[e.severity] || e.severity)}</b> — ${esc(e.severity_note_ko)}</span></p>`);
    }
    const changes = e.changes || [];
    if (changes.length) {
      blocks.push(`<h4 class="changes-h">바뀐 항목 ${changes.length}개</h4><ol class="changes">${changes.map(changeBlock).join("")}</ol>`);
    }
  }
  blocks.push(filesBlock);
  blocks.push(rawBlock(e));

  const model = e.interpreter
    ? String(e.interpreter).startsWith("manual:")
      ? "사람이 직접 판정"
      : "자동 해석: " + String(e.interpreter).replace(/^[^:]+:/, "").replace(/^[^/]+\//, "")
    : "";
  const source = e.source_url
    ? `<a class="btn btn-ghost" href="${esc(e.source_url)}" target="_blank" rel="noopener">원본 페이지<svg class="ico" aria-hidden="true"><use href="#i-out"/></svg><span class="sr-only">(새 창)</span></a>`
    : "";
  blocks.push(`<div class="actions">
    <button class="btn btn-ghost share-btn" type="button" data-id="${esc(e.entry_id)}"><svg class="ico" aria-hidden="true"><use href="#i-link"/></svg><span>링크 복사</span></button>
    ${source}
    ${model ? `<span class="model">${esc(model)}</span>` : ""}
  </div>`);
  return blocks.filter(Boolean).join("");
}

function holdNotice(e) {
  const reason = e.patch_note && e.patch_note.reason_ko ? `<p class="hold-reason">${esc(e.patch_note.reason_ko)}</p>` : "";
  if (e._kind === "error") {
    return `<div class="hold hold-error">
      <p><b>이 기록은 게임 변경이 아닙니다.</b> 원본 사이트가 게임 서버에서 데이터를 받을 때 서버 오류(Cloudflare 502 등)가 돌아왔고,
      그 오류 화면이 변경으로 기록되었습니다. 그래서 해석하지 않았고 분류·안정성 판정에서도 뺐습니다.</p>${reason}
    </div>`;
  }
  if (e._kind === "held") {
    return `<div class="hold hold-held">
      <p><b>해석 대기 중입니다.</b> 원본 변경 내용은 받아 두었지만 자동 해석(LLM)이 일시적으로 실패했습니다.
      다음 자동 갱신 때 저장된 원문으로 다시 해석합니다.</p>${reason}
    </div>`;
  }
  return `<div class="hold hold-pending">
    <p><b>공개 대기 중입니다.</b> 원본(tarkov-changes)은 게시 후 12시간 동안 변경 내용을 비공개로 둡니다.
    변경이 있었다는 사실과 파일 목록만 확인됐고, 잠금이 풀리면 다음 자동 갱신 때 한글 해석이 채워집니다.</p>${reason}
  </div>`;
}

function stabilityBlock(e) {
  if (!e.stability_detail_ko) return "";
  const label = STAB_LABEL[e.stability] || "판정 보류";
  return `<p class="note-line"><span class="note-k">안정성</span><span class="note-v"><b>${esc(label)}</b> — ${esc(e.stability_detail_ko)}</span></p>`;
}

function patchNoteBlock(e) {
  const pn = e.patch_note || {};
  if (e._kind === "sub") {
    return `<p class="note-line"><span class="note-k">공지</span><span class="note-v"><b>잠수함 패치</b> — 공식 패치노트에서 대응 공지를 찾지 못했습니다.${pn.reason_ko ? `<span class="note-sub">${esc(pn.reason_ko)}</span>` : ""}</span></p>`;
  }
  const link = pn.url
    ? `<a href="${esc(pn.url)}" target="_blank" rel="noopener">${esc(pn.title || "공식 패치노트")}<svg class="ico" aria-hidden="true"><use href="#i-out"/></svg><span class="sr-only">(새 창)</span></a>`
    : `<b>${esc(pn.title || "공식 패치노트")}</b>`;
  return `<p class="note-line"><span class="note-k">공지</span><span class="note-v">${link}${pn.reason_ko ? `<span class="note-sub">${esc(pn.reason_ko)}</span>` : ""}</span></p>`;
}

function changeBlock(c) {
  const ba = (c.before_ko || c.after_ko)
    ? `<div class="ba">
        <div class="ba-cell ba-before"><span class="ba-k">이전</span>${esc(c.before_ko || "—")}</div>
        <div class="ba-cell ba-after"><span class="ba-k">이후</span>${esc(c.after_ko || "—")}</div>
      </div>`
    : "";
  return `<li class="change">
    ${c.key_path ? `<code class="keypath">${esc(c.key_path).replace(/([.[])/g, "<wbr>$1")}</code>` : ""}
    ${ba}
    ${c.explanation_ko ? `<p class="explain">${esc(c.explanation_ko)}</p>` : ""}
    ${c.impact_ko ? `<p class="impact"><span class="note-k">영향</span><span>${esc(c.impact_ko)}</span></p>` : ""}
  </li>`;
}

function rawBlock(e) {
  if (!e.raw_text) return "";
  const len = e.raw_text.length;
  const clipped = len >= RAW_FEED_LIMIT - 200;
  // 원문은 최대 2만 자 — 펼칠 때만 <pre>를 채워 처음 그리기와 DOM 크기를 가볍게 유지
  return `<details class="raw" data-id="${esc(e.entry_id)}">
    <summary>원문 diff 보기 <span class="raw-len">${len.toLocaleString("ko-KR")}자${clipped ? " · 앞부분만" : ""}</span></summary>
    ${clipped ? '<p class="raw-note">사이트에는 원문 앞부분만 싣습니다. 전체 내용은 원본 페이지에서 볼 수 있습니다.</p>' : ""}
    <pre tabindex="0" aria-label="원문 diff"></pre>
  </details>`;
}

function onRawToggle(ev) {
  const d = ev.target;
  if (!(d instanceof HTMLDetailsElement) || !d.classList.contains("raw") || !d.open) return;
  const pre = d.querySelector("pre");
  if (pre && !pre.dataset.filled) {
    const e = ALL.find((x) => String(x.entry_id) === d.dataset.id);
    pre.textContent = e ? e.raw_text : "";
    pre.dataset.filled = "1";
  }
}

function onFeedClick(ev) {
  const toggle = ev.target.closest(".entry-toggle");
  if (toggle) {
    const card = toggle.closest(".entry");
    setOpen(card, !card.classList.contains("open"));
    return;
  }
  const tag = ev.target.closest(".tag");
  if (tag) {
    $("#search").value = tag.dataset.tag;
    query = tag.dataset.tag.toLowerCase();
    render();
    $(".controls").scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
    return;
  }
  const share = ev.target.closest(".share-btn");
  if (share) { copyLink(share); return; }
  if (ev.target.closest('[data-action="reset"]')) { resetFilters(); render(); }
}

/* ---------- 딥링크 / 공유 ---------- */
function openEntry(id, scrollTo) {
  let card = document.getElementById("e-" + id);
  if (!card && ALL.some((e) => String(e.entry_id) === String(id))) {
    // 필터·검색에 가려진 기록이면 조건을 풀고 다시 그린다
    resetFilters();
    render();
    card = document.getElementById("e-" + id);
  }
  if (!card) return;
  setOpen(card, true);
  if (scrollTo) {
    card.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
    card.classList.remove("flash");
    void card.offsetWidth; // 리플로우로 애니메이션 재시작
    card.classList.add("flash");
  }
}

function handleHash() {
  const id = decodeURIComponent(location.hash.replace(/^#e-?/, ""));
  if (id && !id.startsWith("m-")) openEntry(id, true);
}

function copyLink(btn) {
  const id = btn.dataset.id;
  const url = location.origin + location.pathname + "#e-" + id;
  const label = btn.querySelector("span");
  const show = (text) => {
    const orig = "링크 복사";
    label.textContent = text;
    btn.classList.add("copied");
    setTimeout(() => { label.textContent = orig; btn.classList.remove("copied"); }, 1800);
  };
  const fallback = () => {
    history.replaceState(null, "", "#e-" + id);
    show("주소창에 링크 표시됨");
  };
  if (navigator.clipboard && window.isSecureContext) {
    navigator.clipboard.writeText(url).then(() => show("복사됨"), fallback);
  } else {
    fallback();
  }
}

/* ---------- 키보드 ---------- */
function wireKeyboard() {
  document.addEventListener("keydown", (ev) => {
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
    const tag = (ev.target.tagName || "").toLowerCase();
    const typing = tag === "input" || tag === "textarea" || tag === "select";
    if (ev.key === "/" && !typing) { ev.preventDefault(); $("#search").focus(); }
    else if (ev.key === "Escape" && ev.target.id === "search") {
      ev.target.value = ""; query = ""; render(); ev.target.blur();
    } else if (ev.key.toLowerCase() === "e" && !typing) {
      toggleExpandAll();
    }
  });
}

/* ---------- 맨 위로 ---------- */
function wireToTop() {
  const btn = $("#to-top");
  let ticking = false;
  window.addEventListener("scroll", () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => { btn.hidden = window.scrollY < 900; ticking = false; });
  }, { passive: true });
  btn.addEventListener("click", () => {
    window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
    $("#search").focus({ preventScroll: true });
  });
}

/* ---------- 유틸 ---------- */
function showSkeleton() {
  $("#feed").innerHTML = '<div class="skeleton" aria-hidden="true">' +
    Array.from({ length: 5 }, () => '<div class="sk-row"><span></span><span></span></div>').join("") + "</div>";
  $("#result-count").textContent = "기록을 불러오는 중…";
}

function timeAgo(ts) {
  if (!ts) return "";
  const min = Math.round((Date.now() - ts) / 60000);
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

function formatGenerated(iso) {
  if (!iso) return "—";
  const t = Date.parse(iso);
  if (!t) return iso;
  return `${fmtFull.format(new Date(t))} (${timeAgo(t)})`;
}

function esc(s) {
  return String(s == null ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

init();
