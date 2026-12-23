"use strict";

/* =========================================================================
   화면과 상관없는 계산 — 원문 diff 읽기 · 검색 · 지난 방문 비교
   브라우저에서는 전역 Core, 테스트(tests/core.test.js)에서는 require 로 쓴다.
   ========================================================================= */
const Core = (() => {
  /* ---------- 원문 diff → 바뀐 값 목록 ---------- */
  const FILE_RE = /^([\w./-]+\.json)\s*$/;
  const PATH_RE = /^([ \t]*)\['(.*?)'\]\s*$/;
  const VALUE_RE = /^[+-]([ \t]*)\((Old|New|Removed)\) ?(.*)$/;
  const KEYED_RE = /^\['(.*?)'\](?::\s?([\s\S]*))?$/;
  const PCT_RE = /\s*\(([+-][\d.,]+)%\)\s*$/;
  const CUT_MARK = "…(원문이 매우 커서";

  // 반환: { rows: [{ file, path: [...], op: "mod" | "add" | "del", old, new, pct }], cut }
  function parseDiff(raw) {
    const rows = [];
    let cut = false, file = "", stack = [], last = null;
    const append = (line) => {
      if (last) last.row[last.side] += "\n" + line.replace(/^[+-]/, "");
    };
    for (const line of String(raw || "").split(/\r?\n/)) {
      if (line.startsWith(CUT_MARK)) { cut = true; break; }
      if (line.startsWith("← Back to all changes")) { last = null; continue; }
      let m;
      if ((m = FILE_RE.exec(line)) && line.includes("/")) { file = m[1]; stack = []; last = null; continue; }
      if ((m = PATH_RE.exec(line))) {
        const indent = m[1].length;
        while (stack.length && stack[stack.length - 1].indent >= indent) stack.pop();
        stack.push({ indent, key: m[2] });
        last = null;
        continue;
      }
      if ((m = VALUE_RE.exec(line)) && file) {
        const indent = m[1].length, kind = m[2], keyed = KEYED_RE.exec(m[3]);
        const isKeyed = keyed && kind !== "Old";
        // 키가 붙은 줄은 새 자식이고, 값만 있는 줄은 바로 위 키의 값이다
        while (stack.length && (isKeyed ? stack[stack.length - 1].indent >= indent : stack[stack.length - 1].indent > indent)) stack.pop();
        const path = stack.map((s) => s.key);
        if (isKeyed) {
          const row = { file, path: [...path, keyed[1]], op: kind === "New" ? "add" : "del", old: null, new: null, pct: null };
          const side = kind === "New" ? "new" : "old";
          row[side] = keyed[2] || "";
          rows.push(row);
          last = { row, side };
        } else if (kind === "New") {
          const prev = rows[rows.length - 1];
          const pair = prev && prev.op === "mod" && prev.new === null && prev.file === file && samePath(prev.path, path);
          const row = pair ? prev : { file, path, op: "mod", old: null, new: null, pct: null };
          row.new = m[3];
          if (!pair) rows.push(row);
          last = { row, side: "new" };
        } else {
          const row = { file, path, op: "mod", old: m[3], new: null, pct: null };
          rows.push(row);
          last = { row, side: "old" };
        }
        continue;
      }
      append(line);
    }
    for (const r of rows) {
      if (r.new !== null) {
        const p = PCT_RE.exec(r.new);
        if (p) { r.pct = Number(p[1].replace(/,/g, "")); r.new = r.new.slice(0, p.index); }
      }
      r.old = tidy(r.old);
      r.new = tidy(r.new);
      if (r.op === "mod" && r.new === null) r.op = "del";
      if (r.op === "mod" && r.old === null) r.op = "add";
    }
    return { rows, cut };
  }

  const samePath = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

  function tidy(v) {
    if (v === null || v === undefined) return null;
    return String(v).split("\n").map((l) => l.replace(/\s+$/, "")).join("\n").trim();
  }

  const isBlock = (v) => /^[[{]/.test(v || "") && v.includes("\n");

  /* ---------- 경로를 사람이 읽는 이름으로 ---------- */
  // 앞에 늘 붙는 껍데기 키 — 뜻이 없어 화면에서 뺀다
  const SHELL = new Set(["data", "locations", "elements", "config", "_props"]);
  const crumbs = (path) => {
    const kept = path.filter((k, i) => !(SHELL.has(k) && i < path.length - 1));
    return kept.length ? kept : path.slice(-1);
  };

  // 뜻이 분명한 것만 옮긴다. 모르는 키는 원문 그대로 둔다.
  const GLOSS = {
    CanSellOnRagfair: "플리마켓 판매", BossLocationSpawn: "보스 등장", BossChance: "등장 확률",
    RestrictionsInRaid: "레이드 반입 제한", MaxInRaid: "레이드 최대 개수", maxItemCountInLocation: "맵 내 최대 개수",
    LocationInfection: "맵별 감염도", AirdropParameters: "에어드랍", PlaneAirdropChance: "에어드랍 확률",
    PlaneAirdropMax: "에어드랍 최대 횟수", MinPlayersCountToSpawnAirdrop: "에어드랍 최소 인원",
    PlaneAirdropStartMin: "에어드랍 시작(최소)", PlaneAirdropStartMax: "에어드랍 시작(최대)",
    PlaneAirdropCooldownMin: "에어드랍 간격(최소)", PlaneAirdropCooldownMax: "에어드랍 간격(최대)",
    Ergonomics: "인체공학", Recoil: "반동", Weight: "무게", RepairCost: "수리 비용", LootExperience: "획득 경험치",
    PenetrationPower: "관통력", ArmorDamage: "방어구 피해", Damage: "피해량", RarityPvE: "PvE 희귀도",
    ammoRec: "탄약 반동", ammoAccr: "탄약 정확도", mousePenalty: "마우스 감도 페널티",
    speedPenaltyPercent: "이동 속도 페널티", weaponErgonomicPenalty: "인체공학 페널티",
    BlindnessProtection: "섬광 방지", VisibleDistance: "시야 거리", VisibleAngle: "시야각",
    MinPlayers: "최소 인원", MaxPlayers: "최대 인원", SavagePlayCooldown: "스캐브 대기 시간",
    SpawnPointParams: "스폰 지점", Position: "좌표",
    bigmap: "Customs", RezervBase: "Reserve", TarkovStreets: "Streets", Sandbox: "Ground Zero",
  };
  const gloss = (key) => (Object.prototype.hasOwnProperty.call(GLOSS, key) ? GLOSS[key] : "");

  // 0/1 로 적히는 예/아니요 값
  function valueWord(key, v) {
    if (key === "CanSellOnRagfair" && (v === "0" || v === "1")) return v === "1" ? "가능" : "불가";
    return "";
  }

  /* ---------- 값의 방향 ---------- */
  const num = (v) => (/^[+-]?\d+(\.\d+)?$/.test(String(v == null ? "" : v).trim()) ? Number(v) : null);

  // 반환: { up: true|false, pct: 숫자|null } — 숫자끼리 바뀐 게 아니면 null
  function delta(row) {
    const a = num(row.old), b = num(row.new);
    if (a === null || b === null || a === b) return null;
    if (row.path && valueWord(row.path[row.path.length - 1], row.new)) return null;
    const pct = row.pct !== null && row.pct !== undefined ? Math.abs(row.pct) : a !== 0 ? Math.abs((b - a) / a) * 100 : null;
    return { up: b > a, pct };
  }

  // 해석문 속 값("이전값 6" → "새값 20 (+233.33%)")에서 군말과 증감률을 떼어 낸다
  function cleanPair(before, after) {
    const strip = (s) => String(s == null ? "" : s).trim().replace(/^(이전\s?값|새\s?값|기존\s?값|변경\s?값)\s*:?\s+(?=\S)/, "");
    const old = strip(before);
    let next = strip(after), d = null;
    const m = /\s*\(([+-]?)([\d.,]+)%\s*(증가|상승|감소|하락)?\)$/.exec(next);
    if (m && (m[1] || m[3]) && m.index > 0) {
      const pct = Number(m[2].replace(/,/g, ""));
      const up = m[3] ? m[3] === "증가" || m[3] === "상승" : m[1] === "+";
      if (Number.isFinite(pct)) { d = { up, pct }; next = next.slice(0, m.index); }
    }
    return { old, new: next, delta: d || delta({ old, new: next }) };
  }

  function formatPct(p) {
    if (p === null || p === undefined) return "";
    const r = p >= 100 ? Math.round(p) : Math.round(p * 10) / 10;
    return (r === 0 ? "0.1% 미만" : r.toLocaleString("ko-KR") + "%");
  }

  // 긴 글이 조금만 바뀐 경우 앞뒤 같은 부분을 갈라 준다. 거의 다 다르면 null
  function splitCommon(a, b) {
    if (!a || !b || a === b || Math.max(a.length, b.length) < 16) return null;
    const x = a.split(/(\s+|\/)/), y = b.split(/(\s+|\/)/);
    let i = 0;
    while (i < x.length && i < y.length && x[i] === y[i]) i++;
    let j = 0;
    while (j < x.length - i && j < y.length - i && x[x.length - 1 - j] === y[y.length - 1 - j]) j++;
    const head = x.slice(0, i).join(""), tail = j ? x.slice(-j).join("") : "";
    if (head.length + tail.length < Math.max(a.length, b.length) * 0.4) return null;
    return { head, tail, old: x.slice(i, x.length - j).join(""), new: y.slice(i, y.length - j).join("") };
  }

  /* ---------- 검색 ---------- */
  // 같은 것을 부르는 말 — 한글로 찾아도 영어로 적힌 원문이 걸리게
  const ALIASES = [
    ["커스텀", "커스텀즈", "세관", "customs", "bigmap"], ["우즈", "삼림", "woods"], ["쇼어라인", "해안선", "shoreline"],
    ["인터체인지", "interchange"], ["리저브", "reserve", "rezervbase"], ["라이트하우스", "등대", "lighthouse"],
    ["스트리트", "streets", "tarkovstreets"], ["팩토리", "공장", "factory"], ["그라운드 제로", "그라운드제로", "ground zero", "sandbox"],
    ["연구소", "laboratory"], ["라비린스", "미궁", "labyrinth"], ["아이스브레이커", "쇄빙선", "icebreaker"],
    ["레샬라", "reshala"], ["킬라", "killa"], ["글루하르", "glukhar"], ["슈트루만", "shturman"], ["타길라", "tagilla"],
    ["카반", "kaban"], ["콜론타이", "콜론테이", "kolontay"], ["파르티잔", "파티잔", "partisan"], ["사니타", "sanitar"],
    ["즈랴치", "zryachiy"], ["컬티스트", "cultist"],
    ["프라포", "프라퍼", "prapor"], ["테라피스트", "therapist"], ["펜스", "fence"], ["스키어", "skier"],
    ["피스키퍼", "peacekeeper"], ["메카닉", "mechanic"], ["라그맨", "래그맨", "ragman"], ["예거", "jaeger"],
    ["라이트키퍼", "lightkeeper"],
    ["플리마켓", "라그페어", "ragfair"], ["에어드랍", "airdrop"],
  ];
  const squash = (s) => String(s || "").toLowerCase().replace(/\s+/g, " ").trim();

  // "콜론타이 확률" → [["콜론타이", …, "kolontay"], ["확률"]] : 낱말은 모두 들어 있어야 하고, 별칭은 하나만 맞으면 된다
  function searchTerms(query) {
    let q = squash(query);
    const terms = [];
    for (const set of ALIASES) {
      for (const a of set) {
        if (a.includes(" ") && q.includes(a)) { terms.push(set); q = squash(q.replace(a, " ")); }
      }
    }
    for (const w of q.split(" ")) {
      if (!w) continue;
      const set = ALIASES.find((s) => s.includes(w));
      terms.push(set || [w]);
    }
    return terms;
  }
  const hits = (text, terms) => terms.every((set) => set.some((w) => text.includes(w)));

  // 글 속에서 찾은 말의 위치 → [[시작, 끝], …] (겹치면 합친다)
  function markRanges(text, terms) {
    const low = String(text || "").toLowerCase(), found = [];
    if (low.length !== String(text || "").length) return [];
    for (const w of terms.flat()) {
      for (let i = low.indexOf(w); i !== -1; i = low.indexOf(w, i + w.length)) found.push([i, i + w.length]);
    }
    found.sort((a, b) => a[0] - b[0] || b[1] - a[1]);
    const out = [];
    for (const r of found) {
      const p = out[out.length - 1];
      if (p && r[0] <= p[1]) p[1] = Math.max(p[1], r[1]);
      else out.push([...r]);
    }
    return out;
  }

  /* ---------- 지난 방문 ---------- */
  const VISIT_GAP = 30 * 60 * 1000; // 이만큼 지나 다시 오면 새 방문으로 본다

  // stored: { at, ids, prev: { at, ids } | null } | null
  // 같은 방문 안에서 새로고침하면 비교 기준(prev)이 그대로라 '새 기록' 표시가 사라지지 않는다.
  function nextVisit(stored, now, ids) {
    const ok = stored && Number.isFinite(stored.at) && Array.isArray(stored.ids);
    let prev = null;
    if (ok) prev = now - stored.at >= VISIT_GAP ? { at: stored.at, ids: stored.ids } : stored.prev || null;
    const seen = prev && Array.isArray(prev.ids) ? new Set(prev.ids) : null;
    return { state: { at: now, ids, prev: seen ? prev : null }, since: seen ? prev.at : null, fresh: seen ? ids.filter((id) => !seen.has(id)) : [] };
  }

  return { parseDiff, isBlock, crumbs, gloss, valueWord, delta, cleanPair, formatPct, splitCommon, searchTerms, hits, markRanges, nextVisit, VISIT_GAP };
})();

if (typeof module !== "undefined") module.exports = Core;
