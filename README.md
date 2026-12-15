# AataKode (ఆటకోడ్)

Free, offline-first, gamified coding academy. **Aata** = "play" in Telugu. Live at https://aatakode.eknathalabs.com

No sign-up, no ads, no tracking. Progress lives in your browser; Python runs in your browser via Pyodide.

## What's in
- **247 missions in 5 tracks.** Python Quest: 12 regions, 137 missions from your first `print()` to real-world tools: First Steps, Decisions, Loops, Strings, Collections, Functions, Files and Errors, Modules and Debugging, Objects, Clean Code, Problem Solving, Real-World Python. Each region ends in a bug-fix boss, and most have a mini-project.
- **Eight mission types**: write code, fix the bug, predict the output, fill the blank, put lines in order, terminal, SQL, pair debugging.
- **Teaching loop**: predict, fix, explain, compare solutions. 3-level hints, free Socratic questions, step-through visualizer, block view, friendly error messages.
- **Gamification**: XP, 8 ranks (English + Telugu), 1 to 3 stars per mission (no hints, then a clean solution or first-try), streak with freezes, badges, Daily Quest "Pest Control", a story map where Aata-gram's places are restored as you clear regions, free parrot outfits and code colours, shareable region/graduate certificate cards (self-reported).
- **Teachers**: offline dashboard (paste student cards, class table, class goal, CSV). Self-reported, not for exams.
- Offline-first PWA, progress export/import, EN/Telugu interface, light/dark, reduced motion.

Not built yet (premium/P2): cloud sync, AI tutor, human review, leagues, verifiable certificates. See `docs/ROADMAP.md`.

- **Debug the Outage: 20 broken-server missions** in a simulated Linux terminal (permissions, services, logs, cron, DNS, OOM, 502s) plus **6 Mystery Cases** and a new *Outage of the Day*.
- **SQL Market (25 missions):** real SQLite in your browser. **Git Garden (18):** a built-in Git simulator with branches, merge conflicts, reflog and stash.
- **Career Boost:** Python for DevOps (14) and Interview Prep (11).
- **Arena:** Code Golf Shrine, Pair Parrot (diagnose, then fix), Speed Run, Predict Blitz, Endless Dungeon, and a placement quiz.
- **Feel:** parrot reactions and companions, test-by-test lighting, worked-example fading, sound (synthesised, can be silenced), phone haptics, a village you rebuild and decorate with Seeds, with day and night.

## v3
Learn-and-practice lessons, real multi-step projects (Log Analyzer, Key-Value Store, Link Shortener), shareable proof (cards, Markdown portfolio, Proof ID), Daily Quests with a chest, visual puzzles (Robot Maze, Pipeline Plumber), Security Hunt, a Go track (checked statically; answers verified with real `go`), an HTTP/API track with a simulated `curl` and `jq`, plus animation (parrot growth, star map, streak flame, weather, hearts, confetti tiers) and festival and place-name culture touches. Festival greetings in Telugu, Hindi, Kannada, Tamil and Malayalam are unreviewed by native speakers. Corrections welcome.

## v4
- **Bot Arena** (`#/bots`): write `play(state)` for the Seed Grab game and climb Wood, Bronze, Silver, Gold and Legend. Rules are always on screen, matches replay by seed with a step-through viewer, and there is a "vs my previous version" mode. Opponents are Python sources shipped in `missions/arena.json`; everything runs locally.
- **Clash of Code** (`#/clash`): 14 five-minute puzzles in fastest, shortest and reverse modes, recorded ghost times, and a friend link plus score code compared by paste (no backend).
- **Read-the-code missions** (`type: "read"`): predict the output, find the buggy line, or say what a function does. 20 missions in the Code Reading Hut.
- **Explain panel:** every Python mission carries a `learn` card id (68 cards in `missions/learn.json`). A failed check shows "5 of 6 pass" and a short "what went wrong"; a pass unlocks the example, the common mistake, a diff against the reference and an optional variation.
- **Core loop:** hints cost a seed (one free per day), never XP; an easier sibling after 3 fails and a skip-ahead after 3 clean solves; a side quest after each solve; the name is asked after the first win.
- **Motivation, fairly:** 12 story chapters, behavioural titles, a weekly goal ring, a golden mission, a mystery packet (1 to 5 seeds every 7th solve), roles, Chilaka's 20 second morning, weekend pass and a 3-mission comeback quest, a "you debugged it" moment, zen mode, and a Play fair page.
- **Feel:** sound packs, micro-sounds, an optional music layer that grows with the village, league and festival stingers, more outfits by track and companions.
- **Practical:** offline install guide with a "download Pyodide now" button, a local mission health dashboard (JSON and CSV export), printable worksheets, answer keys and certificates.

## v5
- "What do you want to learn?" goal chooser (9 goals) on first visit, a path bar on Home, and a Switch path page (`#/path`). Nothing is locked; a goal only orders the next missions. Optional "show only my path" map filter.
- Mastery map per concept (`#/mastery`): first-try solves count fully, retries and hints count less, shaky ones get a gentle revisit link. No penalties.
- Build-a-game track (Game Workshop, plus the Adventure capstone) and Real-world Micro-Jobs track, each ending in a boss.
- Maze Dash: a second Arena game (`#/dash`) with 4 leagues, local and offline.
- Story boss battles: a skippable intro, a choice (scout, bold, patient) with perks that never penalise, an HP bar driven by passing checks.
- Parrot growth with choices (path, trait, crest), always changeable from Profile.
- Misconception detector: 22 rules show a "common mix-up" card after a failed run.
- Telugu strings for the new tracks need native review.

## v6
- **Real Go execution**: a Go interpreter (`src/goeval.js`) runs your program in the page, with real-looking compile errors and panics. Two new regions, Write Real Go (12 missions) and Go Projects (3 steps). Verified against real `go run`. Limits: no goroutines, channels, generics or `time`; type errors show at run time.
- **Web Basics track** (36 missions): HTML, CSS, JavaScript and a four-step Quiz Page project. Your page runs in a sandboxed iframe (no network) with a live preview and a Console tab; checks run inside the sandbox.
- **SQL**: Subqueries, CTEs and Windows (10 missions) and a four-step SQL Capstone, with expected rows computed in SQLite.
- **Track-level Test out** (`#/testout`): beat a short gauntlet of boss missions and the whole track opens for good. A placement quiz link sits in the goal chooser and on the Path page.
- Track status labels (Complete, Core, Preview, Play) with mission count and rough hours; a learn-first card on each region's first mission; a daily review queue of 3 replays; a copy-paste progress transfer code on Profile (the file export stays).
- Dark mode: the goal chooser text is readable (the buttons used an undefined colour variable).
- Telugu titles for the new tracks need native review.

## Develop
```
python3 build.py                      # writes index.html + sw.js from src/ and missions/
cd tests && npm ci && node verify.mjs # runs every solution, starter and predicted output in real Python
python3 tests/e2e_play_all.py         # optional: plays every mission through the real UI (needs Playwright + Chrome)
python3 -m http.server                # open http://localhost:8000
```
`index.html` and `sw.js` are generated and committed so GitHub Pages can serve the repo root.

## Add a mission
Drop a JSON file in `missions/<region>/`. See `docs/MISSION_FORMAT.md` and `CONTRIBUTING.md`. CI fails if a solution doesn't pass or the starter already does.

MIT licensed.

## v7
Shell Scripting track, Watch it run step-through visualizer, live web preview with click-to-source, worked→faded→solo scaffolding, Teach Chilaka, animation pack, and guided tours with an ask-the-guide `?`. Tests: `node tests/shell_diff.mjs` compares the shell interpreter with real bash.


### v8
The Village is now a futuristic city with air taxis, maglev and pods. Places show real progress, animals are adopted with seeds, and the sky port opens when you clear the fog. Source: `src/city.js`.

**v8.1** adds the living city: learning-triggered animations, daily city events, skins, pet care, place panels and accessibility.

**v9** adds a language picker with a parrot flight, a Rust read-and-debug track, read/debug/explain missions in five languages, a code visualiser page, a shareable city card, Lite mode, ambience and Parcel Run.

**v10** makes Rust runnable in the browser (a Rust-subset interpreter checked against real rustc), adds an error library, relight quizzes, rewrite-from-memory, a similar-solved-example helper, four capstone projects with city landmarks, six city-story missions, code review mode, more read-and-debug missions for Git, Python, Go and Shell, and a backup nudge.

## v10.1: install it as an app
Open the site, then use your browser's Install / Add to Home Screen (iOS: Share → Add to Home Screen). Profile → App has the install button, offline pack, text size and daily reminder. Run `python3 tools/make_assets.py` to rebuild icons and splash screens, `python3 build.py` to rebuild, `python3 tests/e2e_v101.py` for the PWA checks.

## v11: Interview Gym and visual lab
`#/gym` has 32 original interview problems as brute-force-to-optimal ladders with a step budget and a complexity coach. Also: `#/spot` (pattern spotting), `#/quick` (two-minute lessons), `#/stack`, `#/memory`, `#/ds` (visualisers), new Python data/automation, SQL, Git and shell regions, and Profile → Reading comfort (dyslexia-friendly font, high contrast). Checks: `node tests/verify.mjs`, `python3 tests/e2e_v11.py`, `python3 tests/a11y_contrast.py`. The step budget counts only your own lines, not work hidden inside built-ins.

## v12
Replay failed checks (`Why did that fail?`), mock interview (`#/mock`), region test-out (`#/skip`), the Fix a Real Bug pack, region reveals, sound ladder, parrot poses, phone polish, manifest screenshots and shortcuts. Hints never lower base XP; XP is paced after 10 first-solves a day. Checks: `python3 tests/e2e_v12.py`; rebuild screenshots with `python3 tools/make_screens.py`.

## v13: Mini Projects
34 small, finished tools in 8 regions (`mini-*`): Python (bill splitter, log digest, password checker, streaks, to-do, text adventure, tic-tac-toe), SRE and DevOps (uptime, error budget, incident timeline, config linter, retry with backoff, token-bucket rate limiter, cron reader), data and automation (CSV cleaner, invoice, grade book, base-62 link core), games (Wordle scorer, Game of Life, maze solver, hangman), build-it-yourself (LRU cache, trie, key-value store with expiry, event scheduler), three SQL reports, three Git scenarios and two shell scripts. Open `#/minis`. Missions are generated by `python3 tools/make_mini.py`, which runs every reference and alternative solution to compute the expected values. Checks: `python3 tests/e2e_v13.py`. Git simulator fixes: `git switch -c NAME START` now checks out START, `git revert` removes files an undone commit added, and starter branches may start from `main~1`.

## v14: Learning engine
- **Echo review** (`#/echo`): things you missed come back at 1, 3, 7 and 21 days. A card is queued when you solve a write-code mission with hints or 3+ tries, when you miss a snippet or a diff, or when you peek at the real output. A right answer moves the card on, a wrong one sends it back a step and to tomorrow. +2 XP per right card, at most 10 a day. Due cards also show on the app badge.
- **Two-minute plan** (`#/plan`, Home card): warm up with the Daily Quest, learn one new mission, review up to 3 echo cards. Finishing all three gives +5 XP once and keeps the streak.
- **Practice Lab** (`#/lab`, 42 missions in `lab-*` regions, outside course paths and badges): *Type the Output* (12, you type exactly what 3 snippets print), *Write the Test* (10, write `TESTS` that pass the correct function and kill 3–4 hidden buggy copies, a small mutation-testing engine in `runner.py`), *Review the Diff* (10, flag the bad lines of a pull request; harmless lines are traps), *Refactor Clinic* (10, working code that must meet a style rule such as no `elif` or 2 lines).
- Generated by `python3 tools/make_lab.py`, which asserts that every snippet output is computed by running it, every mutant is killed by the reference tests, every buggy diff fails its probes and every fixed one passes, and every refactor starter passes behaviour but breaks the rule.
- Checks: `node tests/verify.mjs` (714 missions) and `python3 tests/e2e_v14.py`.

## v15

- **First five minutes:** new learners see a three-step strip and one big Start button; the extra cards appear after three wins. A first-win card after the first solve. Python warms up in the background after the first win (not on Save-Data, lite mode or offline).
- **JSON and YAML (`#/configs`):** 24 `cfg` missions (11 JSON, 13 YAML) with a live "parsed as" panel and line-numbered errors. The YAML parser covers the common subset (block maps and lists, flow collections, quoted scalars, `|` and `>` blocks, comments). It rejects anchors, tags and multi-document files, and uses YAML 1.2 booleans.
- **Capstones (`#/capstones`):** 12 capstones outside the course paths (python, career, games, jobs, security, http, projects, automation, ops, shell, sql, git). Gym links to the rounds. No capstone yet for arena, visual, go, rust, web.
- **Timed rounds (`#/rounds`):** six formats, a countdown banner, 100-point score (70 for solving, up to 30 for speed), history of the last 30. The 45-minute `#/mock` stays.
- **Speed and errors (`#/status`):** performance budget (first paint, ready, size, Python, long tasks), a local error log (last 20), copy report. Everything stays on the device. `verify.mjs` enforces a 3.8 MB size budget. (`#/health` is still the learner dashboard.)
- **Practice Playground (`#/play[/lang[/code]]`):** Python, JavaScript (sandboxed worker, 3 s limit, no network), Go, Rust, Shell, SQL, JSON, YAML; stdin, examples, same-task-in-other-languages, saved snippets, share links.
- **Languages:** shell `awk` and `find`, 21 advanced Python missions (generators, decorators, types, testing), 12 new Rust missions. Not done: Go goroutines and channels (the in-browser Go runner still rejects them), Python `asyncio` (cannot be graded synchronously).
- Tests: `node tests/verify.mjs`, `tests/e2e_v15.py` (needs the local server on port 8765).
