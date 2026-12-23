<div align="center">

# 🛠️ 타르코프 잠수함 패치 한글 해석

🇰🇷 한국어 · 🇬🇧 [English](README.en.md)

**에스케이프 프롬 타르코프의 *몰래 바뀐 게임 코드(사일런트 체인지)*를 매일 한글로 자동 번역·해석하는 정적 웹**

[![Live Demo](https://img.shields.io/badge/▶_Live_Demo-바로가기-c9a24b?style=for-the-badge)](https://moriochoradio.github.io/tarkov-korean-changes/)

[![GitHub Pages](https://img.shields.io/badge/Hosting-GitHub_Pages-222?logo=github)](https://moriochoradio.github.io/tarkov-korean-changes/)
[![Python](https://img.shields.io/badge/Python-3.11+-3776AB?logo=python&logoColor=white)](https://www.python.org/)
[![LLM](https://img.shields.io/badge/LLM-Groq_(무료·모델_자동_선택)-f55036)](https://console.groq.com/docs/models)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)
[![Data](https://img.shields.io/badge/원본-tarkov--changes.com-4aa3c9)](https://changes.tarkov-changes.com/)

<br/>

<img src="docs/assets/preview.png" alt="사이트 미리보기" width="820" />

</div>

---

원본 데이터는 [Tarkov Silent Changes](https://changes.tarkov-changes.com/)에서 가져오며,
공식 패치노트와 연결되면 링크를, 연결되지 않으면 **"잠수함 패치"**로 표시합니다.
나아가 전체 변경 이력을 대조해 각 변경이 **안정적으로 유지되는지 / 이후 갱신됐는지 / 반복되는 이벤트인지**까지 자동으로 판정합니다.

> ⚠️ 비공식 팬 프로젝트입니다. 해석은 LLM 자동 생성이라 오류가 있을 수 있습니다.

## ✨ 주요 기능

| | 기능 | 설명 |
|---|---|---|
| 🔎 | **사일런트 체인지 추적** | 매일 `changes.tarkov-changes.com` 의 최신 변경을 수집 |
| 🇰🇷 | **한글 자동 해석** | LLM 이 diff 를 풀어 "게임에서 무슨 의미인지" 설명 (before/after·영향 포함) |
| 🌊 | **잠수함 패치 판별** | 공식 패치노트와 매칭하고, 대응 공지가 없으면 잠수함 패치로 표시 |
| 📊 | **안정성 자동 판정** | 이력 대조로 `📌 안정 유지` / `♻️ 이후 갱신됨` / `🔁 반복 이벤트` 자동 분류 |
| 🔁 | **반복 이벤트 탐지** | 주말 경험치 부스트·에어드랍 이벤트처럼 *켰다 껐다* 하는 토글을 자동 인식 |
| 📚 | **과거 이력 백필** | `/list`·`/view/{id}` 로 과거 변경까지 수집·해석해 타임라인을 풍부하게 |
| 👀 | **지난 방문 이후** | 다시 오면 그사이 올라온 새 기록만 모아 보기(방문 기록은 브라우저 안에만 저장) |
| 🔢 | **바뀐 값 표** | 원문 diff 를 `항목 › 속성 · 이전 → 새 값 · ▲▼%` 로 풀고, 같은 값이 바뀐 다른 기록까지 연결 |
| 🎯 | **아이템·맵·보스 검색** | 원문까지 검색(한글 별칭 지원 — `콜론타이` = `Kolontay`), 분류 필터, 조건이 주소에 남아 공유 가능 |
| 🎨 | **반응형 다크 UI** | 글래스 카드·통계 필터·검색·부드러운 애니메이션의 정적 사이트(빌드리스) |

<div align="center">
<img src="docs/assets/preview-card.png" alt="변경 카드 상세" width="620" />
<br/><sub>변경 카드 — 잠수함 판별 · 안정성 자동 판정 · before/after · 원문 diff</sub>
</div>

## ⚙️ 동작 방식

```
매일 (GitHub Actions cron)
  └─ pipeline.py
       1) scrape      changes.tarkov-changes.com/list(최근 50건)에서 새 변경을 찾아 /view/{id} 로 수집
                      + 목록에 있는데 빠진 과거 변경을 실행마다 2건씩 자동 백필
       2) patchnotes  공식 패치노트 후보 목록 확보 (수동 + EFT 위키 체인지로그)
       3) interpret   LLM 으로 한글 해석 + 패치노트 매칭 → 잠수함 패치 판별
       4) stability   전체 이력과 대조해 안정성 자동 판정
       5) store       data/entries.json 에 신규 항목만 누적
       6) build       docs/data.json 생성 (사이트가 읽는 피드)
  └─ 변경분을 커밋 → GitHub Pages 가 docs/ 를 정적 호스팅
```

정적 사이트(`docs/`)는 별도 빌드 단계 없이 `data.json` 한 파일만 읽어 렌더링합니다.

## 📊 안정성 자동 판정

각 변경의 raw diff 를 `(파일, 키 경로, 이전값, 새값)` 단위로 파싱해, 전체 이력에서
같은 키가 이후에 어떻게 바뀌는지를 보고 자동으로 분류합니다(`scripts/stability.py`).

- 📌 **stable(안정 유지)** — 이 변경 이후 동일 키가 다시 바뀐 적 없음(현재까지 유지로 추정).
- ♻️ **superseded(이후 갱신됨)** — 이후 같은 키가 다시 바뀜(되돌이는 아님). 값이 더 갱신된 상태.
- 🔁 **recurring(반복 이벤트)** — 같은 키 값이 이전 상태로 되돌아오는 토글이 과반.
  주말 경험치 부스트·에어드랍 이벤트처럼 **켰다 껐다 반복되는 변경**을 자동으로 잡아냅니다.

> 💡 실제로 이 기능은, "영구 잠수함 패치"처럼 보이던 **경험치 배율 25 변경**이 사실은
> *금요일 ON · 월요일 OFF* 로 반복되는 **주말 부스트**임을 데이터로 드러냈습니다.

판정은 매일 파이프라인에서 자동 수행되며, 로직/이력이 바뀌면 다음으로 전체 재계산:

```bash
python scripts/recompute_stability.py
```

## 🧭 왜 이렇게 만들었나 — 기술 선택 Q&A

**Q. 왜 Python인가?**
A. 이 프로젝트의 핵심은 HTML 스크래핑(`requests` + `BeautifulSoup`), 정규식 기반 diff 파싱(`scripts/stability.py`), JSON 가공 — 전부 Python 이 가장 적은 코드로 해결되는 일입니다. 외부 의존성은 사실상 2개(requests, beautifulsoup4)뿐이라 GitHub Actions 러너에서 `pip install` 한 번으로 매일 재현 가능하게 돌아갑니다.

**Q. 데이터(게임 코드 diff)는 어디서 어떻게 얻나? 왜 그 방식인가?**
A. 공식 API 가 없어서, [tarkov-changes.com](https://changes.tarkov-changes.com/)이 비로그인으로 공개하는 `/list`(최근 50건의 id·버전·게시 시각)와 `/view/{id}`(개별 변경) 페이지를 파싱합니다(`/latest` 는 목록 수집이 실패할 때의 폴백). 예전에는 `/latest`(최신 1건)만 읽어 하루에 2건 이상 올라오면 앞의 것을 놓쳤고, 잠금 중엔 view id 없이 수집돼 같은 변경이 두 번 저장됐습니다 — 목록 기준으로 바꿔 항상 숫자 view id 로 저장하고, 놓친 과거분은 실행마다 소량씩 자동으로 채웁니다. 원본 사이트에 부담을 주지 않도록 **하루 1회만** 요청하고(백필도 요청 간 지연 삽입, 식별 가능한 User-Agent 명시), 502·530 같은 일시 장애는 지수 백오프로 넘기고, 목록이 최근 50건을 보여줘 하루 이틀 장애로는 유실되지 않으므로 **이틀 연속 실패 시에만** 런을 실패시켜 차단·구조 변경 가능성을 알립니다.

**Q. 왜 정적 웹(빌드리스)인가?**
A. 데이터가 하루 한 번만 바뀌므로 서버·DB·프레임워크가 전부 과잉입니다. 파이프라인이 `docs/data.json` 한 파일만 생성하면 바닐라 JS 가 그걸 읽어 렌더링하고, GitHub Pages 가 무료로 호스팅 — 운영 비용과 관리 포인트가 0에 수렴합니다.

**Q. "안정성 자동 판정"은 왜 필요했고 어떻게 구현했나?**
A. 잠수함 패치는 공지가 없어서 "이 변경이 지금도 유효한가?"를 알 수 없다는 게 진짜 문제였습니다. 그래서 diff 를 `(파일, 키 경로, 이전값, 새값)` 단위로 파싱해 전체 이력의 키별 타임라인 인덱스를 만들고, 같은 키가 이후 다시 바뀌는지 / 값이 이전 상태로 되돌아오는(토글) 키가 과반인지로 `stable / superseded / recurring` 을 자동 분류합니다(`scripts/stability.py`). 이 로직이 "영구 패치처럼 보이던 경험치 배율 변경"이 사실 주말마다 켰다 꺼지는 이벤트임을 데이터로 증명했습니다.

**Q. 왜 GitHub Actions 인가?**
A. 하루 1회 cron 배치에 상시 서버는 필요 없고, Actions 는 수집 → LLM 해석 → 결과 커밋 → Pages 배포까지 한 플랫폼에서 무료로 끝납니다. 커밋 권한은 자동 제공되는 `GITHUB_TOKEN`(`permissions: contents: write`)으로, LLM 호출은 `GROQ_API_KEY` 시크릿 하나로 해결합니다. 사람이 봐야 하는 상황(키 인증 실패, 쓸 수 있는 모델 없음, 수집 이틀 연속 실패, 보류 항목 3일 이상 정체)에서만 **커밋·배포를 마친 뒤** 마지막 단계가 실패해 GitHub 실패 메일로 알림을 받습니다. cron 을 정각이 아닌 14:23 UTC 로 잡은 것도 GitHub cron 혼잡 시간대의 1~2시간 지연을 실측 후 회피한 결과입니다.

**Q. LLM 은 왜 Groq 이고, 모델은 어떻게 고르나?**
A. 하루 1회 호출이라 Groq 무료 티어로 충분합니다. 다만 무료 모델은 수개월 단위로 사라져서(2026년 여름 GitHub Models 폐지, Groq llama-3.3-70b 종료) 그때마다 코드를 고쳐야 했기에 **모델 자동 선택**으로 바꿨습니다. 실행 때마다 Groq 활성 모델 목록을 조회해 선호 순서(`gpt-oss-120b` → `qwen3.8-27b` → `gpt-oss-20b` → 그 외 gpt-oss/qwen/kimi/llama 계열)로 시도하고, 폐지·미존재 오류면 다음 후보로, 모델이 거부하는 파라미터는 빼고 재시도합니다. 해석한 모델은 각 항목의 `interpreter` 필드에 남습니다. 429/5xx 같은 일시 오류는 재시도로 흡수하고, 그래도 실패하면 그날 항목을 "해석 대기"로 보류했다가 다음 실행에서 자동 재시도합니다 — 키 무효·쓸 수 있는 모델 없음처럼 **사람 조치가 필요할 때만** 실패 메일이 옵니다. `scripts/interpret.py` 는 provider 추상화라 환경변수 하나로 Anthropic/OpenAI 전환도 가능합니다.

## 📚 과거 이력 백필(선택)

일상 파이프라인이 `/list` 에 보이는 최근 50건 중 빠진 것을 실행마다 2건씩(`pipeline.py` 의 `BACKFILL_PER_RUN`) 자동으로 해석해 채웁니다. 그보다 오래된 이력은 아래처럼 `/view/{id}` 로 수집해 한글 해석을 채울 수 있습니다.

```bash
# 1) 과거 원본 수집(요청 간 지연으로 정중하게)
python scripts/backfill_harvest.py --start <최신id> --count 120 --delay 0.7
# 2) data/backfill_interp.json 에 한글 해석 작성 후 결합·반영
python scripts/backfill_apply.py
```

## 🗂️ 폴더 구조

```
.
├── pipeline.py                # 일일 파이프라인 오케스트레이터(+ 안정성 자동 판정)
├── scripts/
│   ├── scrape.py              # 사이트 파싱
│   ├── patchnotes.py          # 공식 패치노트 수집
│   ├── interpret.py           # LLM 해석 + 매칭
│   ├── stability.py           # diff 파싱 + 안정성 판정(토글/재변경 탐지)
│   ├── backfill_harvest.py    # 과거 /view/{id} 이력 수집(원본)
│   ├── backfill_apply.py      # 과거 해석(backfill_interp.json) 결합·반영
│   └── recompute_stability.py # 기존 전체 항목 안정성 재계산
├── data/
│   ├── entries.json           # 누적 해석 데이터(원본 저장소)
│   ├── history_raw.json       # 과거 이력 raw(안정성 재발 탐지 기반)
│   ├── backfill_interp.json   # 과거 항목 한글 해석(수기 큐레이션)
│   └── patchnotes_manual.json # 직접 추가하는 공식 패치노트(선택)
├── docs/                      # ← GitHub Pages 루트
│   ├── index.html / style.css / app.js
│   ├── core.js                # 원문 diff 읽기·검색·지난 방문 비교(화면과 무관한 계산)
│   ├── assets/                # README·OG 이미지
│   └── data.json              # 빌드 산출물(사이트 피드)
├── tests/
├── .github/workflows/daily.yml
└── requirements.txt
```

## 🚀 배포 (GitHub)

1. **이 폴더를 GitHub 저장소로 푸시**합니다.

2. **GitHub Pages 켜기** — `Settings → Pages → Build and deployment`
   - Source: **Deploy from a branch**
   - Branch: **main** / 폴더 **`/docs`** 선택 → Save
   - 잠시 후 `https://<사용자명>.github.io/<저장소명>/` 에서 확인.

3. **LLM 설정 — Groq 무료 티어, 모델 자동 선택** 🎉
   [Groq](https://console.groq.com/keys)에서 무료 API 키를 발급해
   `Settings → Secrets and variables → Actions → Secrets` 에 `GROQ_API_KEY` 로 등록하면 끝입니다.
   모델은 실행 때마다 활성 목록에서 자동으로 고르므로 **무료 모델이 폐지돼도 손댈 필요가 없습니다.**
   (하루 1회 호출이라 무료 한도로 충분) 키 인증 실패·쓸 수 있는 모델 없음처럼 사람 조치가
   필요한 상황에서만 워크플로가 커밋·배포 후 실패해 GitHub 실패 메일이 옵니다.

   - 선택 설정은 `Settings → Secrets and variables → Actions → Variables`:
     - `GROQ_MODEL` = 특정 모델 고정, 예) `openai/gpt-oss-120b` (목록에서 사라지면 자동 선택으로 복귀)
     - `PATCHNOTES_URL` = 추가로 링크를 긁을 패치노트 페이지 URL(기본은 비워 둠 — 공식 패치노트는 EFT 위키 체인지로그 API 로 자동 수집)
   - **유료 제공자로 전환**하고 싶을 때만(선택):
     - **Variables** → `LLM_PROVIDER` = `anthropic` 또는 `openai` (모델은 `LLM_MODEL`)
     - **Secrets** → `ANTHROPIC_API_KEY` 또는 `OPENAI_API_KEY` 등록

4. **워크플로 권한 확인** — `Settings → Actions → General → Workflow permissions` →
   **Read and write permissions** 켜기 (봇이 결과를 커밋하려면 필요).

5. **첫 실행** — `Actions` 탭 → "매일 타르코프 변경 해석" → **Run workflow** 로 수동 실행.
   이후 매일 자동 실행됩니다(`daily.yml` 의 cron 으로 조정).

## 💻 로컬에서 실행/테스트

```bash
pip install -r requirements.txt

# 1) Groq 로 자동 해석 (무료 티어, 모델 자동 선택)
export GROQ_API_KEY=gsk_...
python pipeline.py

# 1-b) 유료 제공자로 해석
LLM_PROVIDER=anthropic ANTHROPIC_API_KEY=sk-ant-... python pipeline.py

# 2) 키 없이 구조만 확인 (스텁 모드 — 원문 diff 만 표시)
LLM_PROVIDER=stub python pipeline.py

# 3) 테스트
python -m unittest discover -s tests
node --test tests/core.test.js

# 4) 사이트 미리보기
cd docs && python -m http.server 8000
#  → http://localhost:8000
```

## 🔧 커스터마이즈 포인트

- **해석 품질/말투**: `scripts/interpret.py` 의 `SYSTEM_PROMPT` 와 `USER_TEMPLATE` 수정.
- **패치노트 매칭 정확도**: `data/patchnotes_manual.json` 에 공식 공지를 직접 추가하면
  LLM 매칭 후보로 우선 사용됩니다(자동 수집이 막힐 때의 안전장치).
- **안정성 민감도**: `scripts/stability.py` 의 `RECURRING_RATIO`(기본 0.5).
- **노출 개수**: `pipeline.py` 의 `FEED_LIMIT`.
- **실행 시각**: `.github/workflows/daily.yml` 의 cron.
- **테마/디자인**: `docs/style.css` (색상 변수는 `:root` 상단).

## ⚠️ 한계와 주의

- 비로그인 `/list` 는 최근 50건만 보여줍니다. 일상 파이프라인은 이 목록 기준으로 새 변경을 받고 빠진 것을 자동 백필하며,
  그보다 오래된 이력은 `scripts/backfill_harvest.py`(`/view/{id}`)로 수동 백필합니다.
- 사이트 구조가 바뀌면 `scripts/scrape.py` 의 파싱을 조정해야 할 수 있습니다.
- 기본 제공자(Groq 무료 티어)는 무료입니다. 유료 제공자로 바꿀 때만 API 비용이 발생합니다.
- 원본 사이트와 BSG 의 약관·robots 정책을 존중하세요. 과도한 요청을 피하기 위해 하루 1회만 호출합니다.

## 📜 라이선스 / 면책

- 코드는 [MIT License](LICENSE) 로 배포합니다.
- *Escape from Tarkov* 및 관련 자산의 권리는 **Battlestate Games** 에 있습니다.
  이 프로젝트는 BSG 와 무관한 비공식 팬 제작물이며, 데이터 출처는
  [tarkov-changes.com](https://changes.tarkov-changes.com/) 입니다.

<div align="center"><sub>Made with 🛠️ for the Tarkov community</sub></div>
