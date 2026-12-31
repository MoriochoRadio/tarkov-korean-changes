<img src=".github/readme/banner_en.png" width="100%" alt="tarkov-korean-changes — Tarkov's unannounced changes, read in Korean daily. Solo personal project, Jun – Dec 2026, built with an AI coding tool (Claude), unofficial fan project. 125 change records (116 silent · 7 linked · 2 source errors), 162 of 190 scheduled runs succeeded (2026-06-15 to 12-22), 36 judged recurring (values flipped back, automatic)">

<div align="center">

[![Daily run](https://github.com/MoriochoRadio/tarkov-korean-changes/actions/workflows/daily.yml/badge.svg)](https://github.com/MoriochoRadio/tarkov-korean-changes/actions/workflows/daily.yml) ![Python](https://img.shields.io/badge/Python-3.11-3776AB?logo=python&logoColor=white) ![Groq](https://img.shields.io/badge/Groq-LLM_API-F55036) ![GitHub Pages](https://img.shields.io/badge/GitHub_Pages-static_site-222222?logo=githubpages&logoColor=white) ![License](https://img.shields.io/badge/License-MIT-green)

**See it live → [moriochoradio.github.io/tarkov-korean-changes](https://moriochoradio.github.io/tarkov-korean-changes/)**

[한국어](README.md) | **English**

</div>

> [!IMPORTANT]
> An unofficial fan project for Escape from Tarkov, not affiliated with the developer Battlestate Games. The Korean interpretations are mostly written automatically by an LLM (an AI model that generates text) and can be wrong, so the site shows the original text next to them. The code was made with an AI coding tool (Claude); what I did and what AI did are listed [below](#work-split-with-ai).

## At a glance

<table>
<tr><th width="130" align="left">Intent</th><td>Read Tarkov's unannounced game setting changes in Korean every day, and also see whether each change still holds today</td></tr>
<tr><th align="left">Period · Team</th><td>Jun – Dec 2026 · solo · personal project built with an AI coding tool (scheduled once a day since 2026-06-15)</td></tr>
<tr><th align="left">Stack</th><td>Python 3.11 · requests · BeautifulSoup · Groq API (LLM) · GitHub Actions · GitHub Pages · vanilla JavaScript</td></tr>
<tr><th align="left">My role</th><td><b>Setting the topic and requirements, running and checking what AI produced before accepting it · registering the Groq API key and setting up GitHub Pages</b></td></tr>
<tr><th align="left">Key results</th><td><b>125 change records</b> published (as of 2026-12-22) · 116 silent (no matching notice found) · 7 linked to a notice · 2 source errors<br><b>162 of 190 scheduled runs succeeded</b> (GitHub Actions records, 2026-06-15 to 12-22), 36 in a row since Nov 16<br><b>36 records</b> automatically judged recurring events (values that returned to an earlier value) · for 6 of them, the experience multiplier records, the data shows the value going to 25x on a Friday and back to its earlier value on a Monday, three times</td></tr>
</table>

<p align="center">
<a href="#1-why-i-built-it">Why I built it</a> ·
<a href="#2-what-it-does">What it does</a> ·
<a href="#3-how-i-built-it">How I built it</a> ·
<a href="#4-results-and-limits">Results and limits</a> ·
<a href="#5-review">Review</a> ·
<a href="#code-and-running-it">Code and running it</a>
</p>

## 1. Why I built it

Escape from Tarkov sometimes changes game setting values without a notice; this project calls these "silent" changes (in Korean, "submarine patches"). [tarkov-changes.com](https://changes.tarkov-changes.com/list) publishes the raw changes, but they are comparisons of setting files (diffs) full of English key names and numbers, which are hard to read as they are.

| Problem | Today | This project |
|---|---|---|
| **Hard-to-read&nbsp;source** | Changes appear only as diffs of English key names and numbers | An LLM writes what changed and how, as Korean sentences with old → new values |
| **Announced&nbsp;or&nbsp;not** | You have to look up whether a change was in the official patch notes | Compares with patch notes from 2 days before and after the post date, and labels each record linked or silent (since the 2026-09-30 fix) |
| **Still&nbsp;valid?** | Weekend-only event values and lasting changes are mixed together | Compares the later history of the same value and labels it stable · superseded · recurring event |

## 2. What it does

Once a day it fetches new changes from the source site, stores them as records with a Korean interpretation, a notice check and a stability verdict, and lets you search and read them on one website. Below is the deployed site captured at phone width.

<img src=".github/readme/screens_en.png" width="100%" alt="Three screens of the deployed site (phone width, captured 2026-12-24; the site itself is in Korean). 1 First screen: the latest change, and counts of 125 records · 116 silent · 38 stable · 36 recurring. 2 List: search box, category and sort selectors, filters for silent · linked · stable, and two record cards. 3 One record opened: an experience multiplier increase with a silent-patch note, the automatic stability verdict (6 of 6 changed values have returned to an earlier value before), and old value 12x to new value 25x">

| User | What they can do |
|---|---|
| **Korean-speaking Tarkov&nbsp;players** | Read recent changes as Korean summaries, search by item · map · boss name (Korean aliases also match the English source), filter by kind · size · category, see what is new since the last visit |
| **People&nbsp;who&nbsp;want to check&nbsp;the&nbsp;values** | Open each record's verdict reasoning, old → new value table, raw diff and link to the source page |

## 3. How I built it

GitHub Actions runs a Python script once a day to collect → interpret → judge → store, commits the result file (`docs/data.json`), and GitHub Pages serves it as is. There is no separate server or database.

```mermaid
flowchart LR
    U[Topic · requirements<br/>key · deploy setup] --> A[Daily scheduled run<br/>GitHub Actions]
    A --> S[Collect new changes<br/>requests · BeautifulSoup]
    S --> L[Korean interpretation<br/>notice check · Groq LLM]
    W[Official patch notes<br/>EFT Wiki] --> L
    L --> T[Stability verdict<br/>value history]
    T --> D[Commit data.json<br/>GitHub Pages]
    D --> C[Check run results<br/>accept fixes]
    classDef mine fill:#FFFFFF,stroke:#C8322B,stroke-width:3px,color:#C8322B
    classDef plain fill:#FFFFFF,stroke:#9AA0A8,stroke-width:1px,color:#2B3038
    class U,C mine
    class A,S,W,L,T,D plain
```

<p align="center"><sub>Thick red border = parts I decided and checked · gray = automated steps built with an AI coding tool</sub></p>

### Work split with AI

| | Work |
|---|---|
| **AI&nbsp;coding&nbsp;tools** | Writing the collect · interpret · judge scripts, the site and the tests. Finding the cause of failures and fixing them (causes and fixes are recorded in commit messages). 29 of the 32 commits pushed from my account carry a Claude co-author line (as of 2026-12-23) |
| **Me** | Setting the topic and requirements, running and checking what AI produced before accepting it, registering the Groq API key and setting up GitHub Pages |

<img src=".github/readme/runs_en.png" width="100%" alt="Scheduled runs by month (GitHub Actions records, 2026-06-15 to 12-22, 162 of 190 succeeded). Success / total: Jun 15/16 (Jun 19: source site returned 502), Jul 30/31, Aug 19/31 (Jul 31 – Aug 13: GitHub Models, the free LLM in use, was being phased out; moved to Groq on Aug 14), Sep 30/30, Oct 31/31, Nov 15/29 (Nov 2 – 15: source page redesigned; parser fixed on Nov 16), Dec 22/22. Scheduled runs only, 7 manual runs excluded, by run start date (UTC), 36 in a row since Nov 16">

<p align="center"><sub>Both clusters of failures came when an outside service changed. The table below is the November case.</sub></p>

<table>
<tr><th width="90" align="left">Situation</th><td>Between 2026-10-28 and 30 the source site changed the layout of its change detail page, so the parser (the code that reads the page) could not find the body. The pipeline treated this as "not public yet", and 18 new changes piled up uninterpreted. When records stay held for more than 3 days, the pipeline marks the run as failed so that a person takes a look. As a result, 14 scheduled runs in a row (Nov 2 – 15) were marked failed, while collection and commits continued every day.</td></tr>
<tr><th align="left">Action</th><td>On 2026-11-16 the cause was found with the AI coding tool and the parser was fixed to read the new layout. Real post-redesign pages were saved as test data with <b>15 tests</b>, and a page with neither a lock notice nor a body is now reported the same day as a "suspected layout change".</td></tr>
<tr><th align="left">Result</th><td>Three manual runs that day cleared the held records, <b>18 → 10 → 2 → 0</b> (the first two were still marked failed while records remained held). Scheduled runs then <b>succeeded 36 times in a row</b> (2026-11-16 to 12-22).</td></tr>
</table>

## 4. Results and limits

| Item | Result |
|---|---|
| Published&nbsp;records | **125** (as of 2026-12-22, source posts dated 2026-03-05 to 12-17) · 116 silent · 7 linked to a notice · 2 source errors (the source site published a server error response as a change; not game changes). 47 of the 116 silent records were labeled before the 2026-09-30 fix that added the patch-note comparison · the interpretations of 7 past records were written in separately, not by the automatic run (`data/backfill_interp.json`) |
| Stability&nbsp;verdicts | Automatic rule-based verdicts on 123 game changes: 38 stable · 45 superseded · **36 recurring events** · 4 undetermined. The 6 records where the experience multiplier went up on Fridays (May 29 · Jun 12 · Jul 24) and back down on Mondays (Jun 1 · Jun 15 · Jul 27) are grouped as recurring events (by source post time, US Eastern) |
| Scheduled&nbsp;runs | **162 of 190 succeeded** (2026-06-15 to 12-22). 27 of the 28 failures fall in two periods (Jul 31 – Aug 13, Nov 2 – 15); between them, all 80 runs from Aug 14 to Nov 1 succeeded. Each of the two failure periods was fixed about two weeks in · runs start later than the scheduled time (median 8.6 hours over the latest 30 runs up to 2026-12-22) |
| Tests | 15 for collection and hold handling (Python unittest) · 8 for the site's calculations (Node.js) pass (run locally on 2026-12-24, Korean Windows · Python UTF-8 mode). They do not run automatically in the workflow |

> [!WARNING]
> **Limits** — How accurate the Korean interpretations are has not been measured (there is only an automatic check that flags numbers not found in the source, 6 records so far, and no record of a person comparing interpretations with the source). The stability verdicts are also automatic rule-based labels; apart from the 6 experience multiplier records, there is no record of checking whether the 36 recurring verdicts are real recurring events. "Silent" means no matching notice was found, not that no notice exists: only records interpreted after the 2026-09-30 fix were compared with the wiki patch notes from 2 days before and after the post date, and the 47 records before it were labeled silent with no patch-note list to compare against. A "successful" run means the workflow ran to the end, not that the day's interpretations were right.

## 5. Review

All three cases where scheduled runs failed (a source site error · the retirement of a free LLM service · a source page redesign) were changes outside this repository. The fixes added retries for brief errors (Jun 20), kept an LLM failure from stopping the whole run and **reported a failure only when a person needs to look** (Sep 30), and reported a suspected layout change the same day (Nov 16).

**If I did it again**, I would start by comparing a sample of interpretations with the source and recording how many were right.

## Code and running it

| Location | Contents |
|---|---|
| [`pipeline.py`](pipeline.py) | The daily run itself (collect → interpret → judge → store, retry of held records, alert decisions) |
| [`scripts/`](scripts/) | Collection `scrape.py` · patch notes `patchnotes.py` · LLM interpretation `interpret.py` · stability verdict `stability.py` |
| [`docs/`](docs/) | The site (`index.html` · `app.js` · `core.js`) and the record file it reads, `data.json`. The GitHub Pages folder |
| [`data/`](data/) | Accumulated records `entries.json` · past raw changes `history_raw.json` |
| [`tests/`](tests/) · [`daily.yml`](.github/workflows/daily.yml) | Collection and site calculation tests · daily run settings |

```bash
pip install -r requirements.txt
python -X utf8 -m unittest discover -s tests   # 15 collection and hold-handling tests
node --test tests/core.test.js                 # 8 site calculation tests
python -m http.server 8000 --directory docs    # preview the site → http://localhost:8000
```

The workflow uses Python 3.11; the commands above were checked on Korean Windows with Python 3.12 and Node.js 24. Without `-X utf8`, sending the output to a file or pipe makes 4 of the 15 tests fail with an output encoding (cp949) error. The daily run (`python pipeline.py`) reads the live source site and needs the repository secret `GROQ_API_KEY`; setup steps are in the [project notes](.github/readme/프로젝트_기록.md) (in Korean).

## More

| Document | Contents |
|---|---|
| [Full&nbsp;project&nbsp;notes](.github/readme/프로젝트_기록.md) | The entire previous README (technical choices Q&A · deploying to your own repository · changing settings · folder layout, in Korean) |
| [Stability&nbsp;verdict&nbsp;definitions](.github/readme/프로젝트_기록.md#-안정성-자동-판정) | The rules that separate stable · superseded · recurring event. The section the comment in `scripts/stability.py` points to (in Korean) |
| [tarkov-companion](https://github.com/MoriochoRadio/tarkov-companion) | A Korean companion web app repository for the same game |

<sub>Raw changes: [tarkov-changes.com](https://changes.tarkov-changes.com/list) · patch notes: [Escape from Tarkov Wiki](https://escapefromtarkov.fandom.com/wiki/Changelog) · Escape from Tarkov belongs to Battlestate Games · unofficial fan project · code under the [MIT License](LICENSE) · [third-party terms](THIRD_PARTY_NOTICES.md)</sub>
