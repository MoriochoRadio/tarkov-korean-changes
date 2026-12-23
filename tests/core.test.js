// 화면 계산(docs/core.js) 테스트 — 설치할 것 없이 node 만 있으면 된다.
// 실행: node --test tests/core.test.js
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const Core = require(path.join(__dirname, "..", "docs", "core.js"));
const feed = require(path.join(__dirname, "..", "docs", "data.json"));

const RAW = `Files Changed:
client/items/response.json
(3 changes)
Dated: Friday, 27 November 2026 - 06:29 AM EST | Game Version 1.3.5.0.48914
client/items/response.json
['data']
    ['5.56x45mm M855A1']
        ['_props']
            ['CanSellOnRagfair']
-            (Old) 1
+            (New) 0 (-100.00%)
            ['Weight']
-            (Old) -2
+            (New) -1.5 (+25.00%)
+    (New) ['Survivor']: {
+          "id": "Survivor",
+          "index": 200
+        }
client/locations/response.json
['data']
    ['locations']
        ['Streets']
            ['SpawnMode']
-                (Removed) ['2']: pvp-season
← Back to all changes`;

test("원문 diff 를 값 단위로 읽는다", () => {
  const { rows, cut } = Core.parseDiff(RAW);
  assert.equal(cut, false);
  assert.deepEqual(rows.map((r) => [r.op, Core.crumbs(r.path).join(">")]), [
    ["mod", "5.56x45mm M855A1>CanSellOnRagfair"],
    ["mod", "5.56x45mm M855A1>Weight"],
    ["add", "Survivor"],
    ["del", "Streets>SpawnMode>2"],
  ]);
  assert.deepEqual([rows[1].old, rows[1].new, rows[1].pct], ["-2", "-1.5", 25]);
  assert.equal(Core.isBlock(rows[2].new), true);
  assert.equal(rows[3].old, "pvp-season"); // 꼬리말("← Back…")이 값에 붙지 않는다
  assert.equal(rows[3].file, "client/locations/response.json");
});

test("여러 줄 글은 한 값으로 이어 읽고, 잘린 원문은 잘렸다고 알린다", () => {
  const { rows, cut } = Core.parseDiff("client/locale/en/response.json\n['data']\n    ['Page/5']\n-    (Old) BATTLE PASS\n-\n-        Progress\n+    (New) BATTLE PASS\n+    Progress\n…(원문이 매우 커서 잘렸습니다 — 전체는 원본 링크에서 확인)");
  assert.equal(rows.length, 1);
  assert.match(rows[0].old, /^BATTLE PASS\n\n\s+Progress$/);
  assert.equal(cut, true);
});

test("실제 피드: 읽어 낸 값의 수가 원본이 적은 변경 수와 맞는다", () => {
  const off = [];
  for (const e of feed.entries) {
    const { rows, cut } = Core.parseDiff(e.raw_text);
    if (cut || !e.raw_text || e.raw_text.includes("New File Added")) continue;
    const said = (e.files_changed || []).reduce((s, f) => s + (Number(f.count) || 0), 0);
    if (said && said !== rows.length) off.push([e.entry_id, said, rows.length]);
  }
  // 원본 형식이 조금 달라져도 매일 도는 봇 데이터 때문에 테스트가 통째로 깨지지 않게 5%까지는 봐준다
  assert.ok(off.length <= feed.entries.length * 0.05, JSON.stringify(off));
});

test("값의 방향과 폭", () => {
  assert.deepEqual(Core.delta({ old: "10", new: "15", pct: 50 }), { up: true, pct: 50 });
  assert.deepEqual(Core.delta({ old: "0", new: "60" }), { up: true, pct: null });
  assert.deepEqual(Core.delta({ old: "-2", new: "-1" }), { up: true, pct: 50 });
  assert.equal(Core.delta({ old: "a", new: "b" }), null);
  assert.equal(Core.delta({ old: "1", new: "0", path: ["CanSellOnRagfair"] }), null); // 예/아니요 값에 -100% 를 붙이지 않는다
  assert.equal(Core.valueWord("CanSellOnRagfair", "0"), "불가");
  assert.equal(Core.formatPct(233.33), "233%");
  assert.equal(Core.formatPct(6.06), "6.1%");
  assert.equal(Core.formatPct(0.02), "0.1% 미만");
});

test("해석문 속 값에서 군말과 증감률을 떼어 낸다", () => {
  assert.deepEqual(Core.cleanPair("이전값 6", "새값 20 (+233.33%)"), { old: "6", new: "20", delta: { up: true, pct: 233.33 } });
  assert.deepEqual(Core.cleanPair("보스 스폰 확률 46", "보스 스폰 확률 54 (17.39% 증가)"),
    { old: "보스 스폰 확률 46", new: "보스 스폰 확률 54", delta: { up: true, pct: 17.39 } });
  assert.equal(Core.cleanPair("감염 확률 5", "감염 확률 20 (20%)").new, "감염 확률 20 (20%)"); // 방향이 없으면 증감률이 아니다
  assert.deepEqual(Core.cleanPair("10", "15").delta, { up: true, pct: 50 });
  assert.deepEqual(Core.cleanPair(null, null), { old: "", new: "", delta: null });
});

test("긴 글은 달라진 부분만 가른다", () => {
  const s = Core.splitCommon("Chiappa Rhino Red Fiber Optic front sight", "Chiappa Rhino Fiber Optic front sight");
  assert.equal(s.head + s.old + s.tail, "Chiappa Rhino Red Fiber Optic front sight");
  assert.equal(s.head + s.new + s.tail, "Chiappa Rhino Fiber Optic front sight");
  assert.equal(s.old.trim(), "Red");
  assert.equal(Core.splitCommon("완전히 다른 문장입니다 하나도", "같은 데가 없는 다른 글이다 정말"), null);
});

test("검색: 낱말은 모두, 별칭은 하나만", () => {
  const find = (q, text) => Core.hits(text.toLowerCase(), Core.searchTerms(q));
  assert.equal(find("콜론타이", "Kolontay BossChance"), true);
  assert.equal(find("kolontay 확률", "콜론타이 등장 확률"), true);
  assert.equal(find("그라운드 제로", "['Sandbox'] 5"), true);
  assert.equal(find("콜론타이 우즈", "Kolontay Streets"), false);
  assert.deepEqual(Core.searchTerms("  "), []);
  assert.deepEqual(Core.markRanges("AK와 ak", Core.searchTerms("ak")), [[0, 2], [4, 6]]);
});

test("지난 방문 비교", () => {
  const t0 = 1_000_000_000_000, gap = Core.VISIT_GAP;
  const first = Core.nextVisit(null, t0, ["1", "2"]);
  assert.equal(first.since, null); // 처음 온 사람에게는 전부 새 기록이라고 하지 않는다
  const again = Core.nextVisit(first.state, t0 + gap, ["1", "2", "3"]);
  assert.deepEqual([again.since, again.fresh], [t0, ["3"]]);
  const reload = Core.nextVisit(again.state, t0 + gap + 1000, ["1", "2", "3"]);
  assert.deepEqual([reload.since, reload.fresh], [t0, ["3"]]); // 새로고침해도 표시가 남는다
  const later = Core.nextVisit(reload.state, t0 + gap * 3, ["1", "2", "3"]);
  assert.deepEqual(later.fresh, []);
  assert.equal(Core.nextVisit({ at: "x" }, t0, ["1"]).since, null); // 깨진 저장값
  assert.equal(Core.nextVisit({ at: t0, ids: ["1"], prev: { at: 1 } }, t0 + 1, ["1"]).since, null);
});
