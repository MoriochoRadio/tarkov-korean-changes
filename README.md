<img src=".github/readme/banner.png" width="100%" alt="tarkov-korean-changes — 타르코프의 공지 없는 변경을 매일 한글로 해석. 1인 개인 프로젝트, 2026.06 ~ 12, AI 코딩 도구(Claude)로 제작, 비공식 팬 프로젝트. 변경 기록 125건(잠수함 116 · 공지 연결 7 · 수집 오류 2), 예약 실행 190회 중 162회 성공(2026-06-15 ~ 12-22), 반복 판정 36건(값이 되돌아온 기록, 자동 판정)">

<div align="center">

[![매일 실행](https://github.com/MoriochoRadio/tarkov-korean-changes/actions/workflows/daily.yml/badge.svg)](https://github.com/MoriochoRadio/tarkov-korean-changes/actions/workflows/daily.yml) ![Python](https://img.shields.io/badge/Python-3.11-3776AB?logo=python&logoColor=white) ![Groq](https://img.shields.io/badge/Groq-LLM_API-F55036) ![GitHub Pages](https://img.shields.io/badge/GitHub_Pages-static_site-222222?logo=githubpages&logoColor=white) ![License](https://img.shields.io/badge/License-MIT-green)

**바로 보기 → [moriochoradio.github.io/tarkov-korean-changes](https://moriochoradio.github.io/tarkov-korean-changes/)**

**한국어** | [English](README.en.md)

</div>

> [!IMPORTANT]
> 에스케이프 프롬 타르코프(Escape from Tarkov)의 비공식 팬 프로젝트이며, 개발사 Battlestate Games와 관계가 없습니다. 한글 해석은 대부분 LLM(글을 만들어 내는 AI 모델)이 자동으로 쓴 것이라 틀릴 수 있어, 사이트에 원문을 함께 싣습니다. 코드는 AI 코딩 도구(Claude)로 만들었고, 내가 한 일과 AI가 한 일은 [아래](#ai와-나눈-일)에 나눠 적었습니다.

## 한눈에 보기

<table>
<tr><th width="110" align="left">기획 의도</th><td>공지 없이 바뀐 타르코프 게임 설정을 매일 한글로 읽고, 그 변경이 지금도 유효한지까지 알 수 있게 하자</td></tr>
<tr><th align="left">기간 · 인원</th><td>2026.06 ~ 12 · 1인 · AI 코딩 도구로 만든 개인 프로젝트 (2026-06-15부터 하루 한 번 예약 실행)</td></tr>
<tr><th align="left">기술</th><td>Python 3.11 · requests · BeautifulSoup · Groq API (LLM) · GitHub Actions · GitHub Pages · 바닐라 JavaScript</td></tr>
<tr><th align="left">내 역할</th><td><b>주제와 요구사항을 정하고, AI가 만든 결과를 실행해 확인한 뒤 반영 · Groq API 키 등록과 GitHub Pages 배포 설정</b></td></tr>
<tr><th align="left">주요 결과</th><td>변경 기록 <b>125건</b> 공개 (2026-12-22 기준) · 잠수함(대응 공지를 찾지 못한 변경) 116 · 공지 연결 7 · 수집 오류 2<br>예약 실행 <b>190회 중 162회 성공</b> (GitHub Actions 기록, 2026-06-15 ~ 12-22), 11-16부터 36회 연속 성공<br>기록 <b>36건</b>을 반복 이벤트(값이 예전 값으로 되돌아온 변경)로 자동 판정 · 이 중 경험치 배율 6건은 값이 금요일 25배 ↔ 월요일 원래 값으로 세 번 오간 것이 기록에 남아 있음</td></tr>
</table>

<p align="center">
<a href="#1-왜-만들었나">왜 만들었나</a> ·
<a href="#2-무엇을-하나">무엇을 하나</a> ·
<a href="#3-어떻게-만들었나">어떻게 만들었나</a> ·
<a href="#4-결과와-한계">결과와 한계</a> ·
<a href="#5-리뷰">리뷰</a> ·
<a href="#코드와-실행">코드와 실행</a>
</p>

## 1. 왜 만들었나

에스케이프 프롬 타르코프는 공지 없이 게임 설정 값이 바뀌는 일이 있고, 이 프로젝트에서는 이를 "잠수함 패치"라고 부릅니다. 바뀐 내용은 [tarkov-changes.com](https://changes.tarkov-changes.com/list)이 원문으로 공개하지만, 영어 키 이름과 숫자가 나열된 설정 파일 비교(diff)라서 그대로 읽기 어렵습니다.

| 문제 | 지금은 | 이 프로젝트는 |
|---|---|---|
| **읽기&nbsp;어려운&nbsp;원문** | 변경 내용이 영어 키 이름과 숫자로 된 diff로만 올라옴 | LLM이 무엇이 어떻게 바뀌었는지를 한글 문장과 이전 → 새 값으로 풀어 줌 |
| **공지&nbsp;여부** | 공식 패치노트에 나온 변경인지 따로 찾아봐야 함 | 게시일 앞뒤 2일의 패치노트와 대조해 공지 연결 · 잠수함으로 나눔(2026-09-30 수정부터) |
| **지금도&nbsp;유효한가** | 주말에만 올리는 이벤트 값과 계속 남는 변경이 섞여 있음 | 같은 값의 이후 이력을 대조해 안정 유지 · 이후 갱신 · 반복 이벤트로 표시 |

## 2. 무엇을 하나

하루 한 번 원본 사이트의 새 변경을 가져와 한글 해석 · 공지 대조 · 안정성 판정을 붙인 기록으로 쌓고, 웹사이트 한 곳에서 검색해 읽게 합니다. 아래는 배포된 사이트를 휴대폰 폭으로 찍은 화면입니다.

<img src=".github/readme/screens.png" width="100%" alt="배포된 사이트 화면 세 장(휴대폰 폭, 2026-12-24 캡처). 1 첫 화면: 가장 최근 변경과 전체 기록 125 · 잠수함 116 · 안정 유지 38 · 반복 36. 2 목록: 검색창, 분류 · 정렬 선택, 잠수함 · 공지 연결 · 안정 유지 필터, 기록 카드 두 장. 3 기록 하나를 펼친 화면: 경험치 배율 상향 기록에 잠수함 패치 안내, 안정성 자동 판정(바뀐 값 6개 중 6개가 예전 값으로 되돌아온 적이 있음), 이전 값 12배에서 새 값 25배">

| 쓰는 사람 | 할 수 있는 일 |
|---|---|
| **타르코프를&nbsp;하는 한국어&nbsp;이용자** | 최근 변경을 한글 요약으로 읽기, 아이템 · 맵 · 보스 이름 검색(한글 별칭으로 영어 원문까지 찾음), 종류 · 크기 · 분류 필터, 지난 방문 이후 새 기록 확인 |
| **값을&nbsp;직접 확인하려는&nbsp;사람** | 기록마다 판정 근거 문장, 이전 → 새 값 표, 원문 diff, 원본 페이지 링크를 펼쳐 봄 |

## 3. 어떻게 만들었나

GitHub Actions가 하루 한 번 Python 스크립트를 돌려 수집 → 해석 → 판정 → 저장을 하고, 결과 파일(`docs/data.json`)을 커밋하면 GitHub Pages가 그대로 보여 줍니다. 따로 돌리는 서버와 데이터베이스는 없습니다.

```mermaid
flowchart LR
    U[주제 · 요구사항<br/>키 · 배포 설정] --> A[매일 예약 실행<br/>GitHub Actions]
    A --> S[새 변경 수집<br/>requests · BeautifulSoup]
    S --> L[한글 해석 · 공지 대조<br/>Groq LLM]
    W[공식 패치노트<br/>EFT 위키] --> L
    L --> T[안정성 판정<br/>값 이력 대조]
    T --> D[data.json 커밋<br/>GitHub Pages]
    D --> C[실행 결과 확인<br/>수정 반영]
    classDef mine fill:#FFFFFF,stroke:#C8322B,stroke-width:3px,color:#C8322B
    classDef plain fill:#FFFFFF,stroke:#9AA0A8,stroke-width:1px,color:#2B3038
    class U,C mine
    class A,S,W,L,T,D plain
```

<p align="center"><sub>빨간 굵은 테두리 = 내가 정하고 확인한 부분 · 회색 = AI 코딩 도구로 만든 자동 단계</sub></p>

### AI와 나눈 일

| | 맡은 일 |
|---|---|
| **AI&nbsp;코딩&nbsp;도구** | 수집 · 해석 · 판정 스크립트와 사이트 화면, 테스트 작성. 실패 원인 분석과 수정(원인과 고친 내용은 커밋 메시지에 남김). 내 계정으로 올린 커밋 32개 중 29개에 Claude 공동 작성 표시가 있음(2026-12-23 기준) |
| **나** | 주제와 요구사항을 정함, AI가 만든 결과를 실행해 확인한 뒤 반영, Groq API 키 등록과 GitHub Pages 배포 설정 |

<img src=".github/readme/runs.png" width="100%" alt="월별 예약 실행 결과(GitHub Actions 기록, 2026-06-15 ~ 12-22, 190회 중 162회 성공). 성공/전체: 6월 15/16(6-19 원본 사이트 502 오류), 7월 30/31, 8월 19/31(7-31 ~ 8-13 무료 LLM인 GitHub Models 폐기 단계, 8-14 Groq로 옮김), 9월 30/30, 10월 31/31, 11월 15/29(11-02 ~ 11-15 원본 페이지 개편, 11-16 파서 수정), 12월 22/22. 예약 실행만 셈, 수동 실행 7회 제외, 실행 시작일(UTC) 기준, 11-16부터 36회 연속 성공">

<p align="center"><sub>실패가 몰린 두 시기는 모두 바깥 서비스가 바뀐 때였습니다. 아래 표는 11월의 경우입니다.</sub></p>

<table>
<tr><th width="70" align="left">상황</th><td>2026-10-28 ~ 30에 원본 사이트의 변경 상세 페이지 구조가 바뀌어 페이지를 읽는 코드(파서)가 본문을 찾지 못했고, 이를 "아직 공개 전"으로 처리해 새 변경 18건이 해석되지 않은 채 쌓였습니다. 보류가 3일을 넘으면 사람이 보도록 실행을 실패로 표시하게 해 둔 터라, 11-02 ~ 11-15 예약 실행 14회가 연달아 실패로 표시됐습니다(그동안에도 수집과 커밋은 매일 이어짐).</td></tr>
<tr><th align="left">한 일</th><td>2026-11-16에 AI 코딩 도구로 원인을 찾아 새 구조를 읽도록 파서를 고쳤습니다. 개편 뒤의 실제 페이지를 테스트 자료로 저장해 <b>테스트 15개</b>를 붙였고, 잠금 안내도 본문도 없는 페이지를 만나면 "구조 변경 의심"으로 그날 바로 알리게 했습니다.</td></tr>
<tr><th align="left">결과</th><td>같은 날 수동 실행 3번에 걸쳐 보류가 <b>18 → 10 → 2 → 0건</b>으로 풀렸습니다(보류가 남아 있던 앞의 두 번은 실패로 표시됨). 이후 예약 실행은 <b>36회 연속 성공</b>했습니다(2026-11-16 ~ 12-22).</td></tr>
</table>

## 4. 결과와 한계

| 항목 | 결과 |
|---|---|
| 공개한&nbsp;기록 | **125건** (2026-12-22 기준, 원본 게시일 2026-03-05 ~ 12-17) · 잠수함 116 · 공지 연결 7 · 수집 오류 2(원본 사이트가 서버 오류 응답을 변경 내용으로 실은 기록, 게임 변경이 아님). 잠수함 116 가운데 47건은 패치노트 대조를 넣은 2026-09-30 수정 전에 분류된 것 · 과거 기록 7건의 해석은 자동 해석이 아니라 따로 써 넣은 것(`data/backfill_interp.json`) |
| 안정성&nbsp;판정 | 게임 변경 123건에 규칙으로 붙인 자동 판정: 안정 유지 38 · 이후 갱신 45 · **반복 이벤트 36** · 판정 불가 4. 경험치 배율이 금요일(05-29 · 06-12 · 07-24)에 오르고 월요일(06-01 · 06-15 · 07-27)에 내려간 기록 6건이 반복 이벤트로 묶임(원본 게시 시각, 미 동부 기준) |
| 예약&nbsp;실행 | **190회 중 162회 성공** (2026-06-15 ~ 12-22). 실패 28회 중 27회가 두 시기(07-31 ~ 08-13, 11-02 ~ 11-15)에 몰렸고, 그 사이 08-14 ~ 11-01은 80회 모두 성공. 실패가 몰린 두 시기는 각각 2주 뒤에 고침 · 시작은 예약 시각보다 늦음(2026-12-22까지 최근 30회 중앙값 8.6시간) |
| 테스트 | 수집 · 보류 처리 15개(Python unittest) · 화면 계산 8개(Node.js) 통과 (2026-12-24 로컬 실행, 한국어 Windows · Python UTF-8 모드). 워크플로에서는 자동으로 돌지 않음 |

> [!WARNING]
> **한계** — 한글 해석이 얼마나 맞는지는 재지 않았습니다(해석에 원문에 없는 숫자가 들어가면 표시하는 자동 검사만 있고 지금까지 6건 표시, 사람이 원문과 대조한 기록은 없음). 안정성 판정도 규칙에 따른 자동 분류이고, 반복 이벤트 36건 가운데 경험치 배율 6건 말고는 실제 반복 이벤트인지 대조한 기록이 없습니다. "잠수함"은 대응 공지를 찾지 못했다는 뜻이지 공지가 없었다는 확인이 아니며, 게시일 앞뒤 2일의 위키 패치노트와 대조한 것은 2026-09-30 수정 뒤에 해석한 기록뿐이고 그전의 47건은 대조할 패치노트 목록 없이 잠수함으로 분류된 채 남아 있습니다. 실행 "성공"은 워크플로가 끝까지 돌았다는 뜻이지, 그날의 해석이 맞았다는 뜻이 아닙니다.

## 5. 리뷰

예약 실행이 실패한 세 경우(원본 사이트 오류 · 무료 LLM 서비스 폐기 · 원본 페이지 개편)는 모두 이 저장소 바깥에서 생긴 변화였습니다. 06-20에는 잠깐의 오류를 다시 시도하게, 09-30에는 LLM 실패가 실행 전체를 멈추지 않고 **사람이 봐야 할 때만 실패로 알리게**, 11-16에는 페이지 구조가 바뀐 것 같으면 그날 바로 알리게 고쳤습니다.

**다시 한다면** 해석 표본을 원문과 대조해 맞은 비율을 기록하는 일부터 하겠습니다.

## 코드와 실행

| 위치 | 내용 |
|---|---|
| [`pipeline.py`](pipeline.py) | 매일 실행의 본체 (수집 → 해석 → 판정 → 저장, 보류 재처리, 알림 판단) |
| [`scripts/`](scripts/) | 수집 `scrape.py` · 패치노트 `patchnotes.py` · LLM 해석 `interpret.py` · 안정성 판정 `stability.py` |
| [`docs/`](docs/) | 사이트(`index.html` · `app.js` · `core.js`)와 사이트가 읽는 기록 파일 `data.json`. GitHub Pages 배포 폴더 |
| [`data/`](data/) | 누적 기록 `entries.json` · 과거 원문 `history_raw.json` |
| [`tests/`](tests/) · [`daily.yml`](.github/workflows/daily.yml) | 수집 · 화면 계산 테스트 · 매일 실행 설정 |

```bash
pip install -r requirements.txt
python -X utf8 -m unittest discover -s tests   # 수집 · 보류 처리 테스트 15개
node --test tests/core.test.js                 # 화면 계산 테스트 8개
python -m http.server 8000 --directory docs    # 사이트 미리보기 → http://localhost:8000
```

워크플로는 Python 3.11을 쓰고, 위 명령은 한국어 Windows의 Python 3.12 · Node.js 24에서 확인했습니다. `-X utf8`을 빼고 출력을 파일이나 파이프로 돌리면 한글 출력 인코딩(cp949) 오류로 15개 중 4개가 실패합니다. 매일 실행(`python pipeline.py`)은 원본 사이트를 실제로 읽고 저장소 비밀값 `GROQ_API_KEY`가 있어야 하며, 설정 방법은 [프로젝트 기록](.github/readme/프로젝트_기록.md)에 있습니다.

## 더 보기

| 문서 | 내용 |
|---|---|
| [프로젝트&nbsp;기록&nbsp;전체](.github/readme/프로젝트_기록.md) | 이전 README 전체 (기술 선택 Q&A · 내 저장소로 배포하는 방법 · 설정 바꾸기 · 폴더 구조) |
| [안정성&nbsp;판정&nbsp;정의](.github/readme/프로젝트_기록.md#-안정성-자동-판정) | 안정 유지 · 이후 갱신 · 반복 이벤트를 나누는 기준. `scripts/stability.py` 주석이 가리키는 절 |
| [tarkov-companion](https://github.com/MoriochoRadio/tarkov-companion) | 같은 게임을 다루는 한국어 컴패니언 웹 저장소 |

<sub>변경 원문: [tarkov-changes.com](https://changes.tarkov-changes.com/list) · 패치노트: [Escape from Tarkov Wiki](https://escapefromtarkov.fandom.com/wiki/Changelog) · Escape from Tarkov의 권리는 Battlestate Games에 있습니다 · 비공식 팬 프로젝트 · 코드 [MIT License](LICENSE) · [가져온 자료의 조건](THIRD_PARTY_NOTICES.md)</sub>
