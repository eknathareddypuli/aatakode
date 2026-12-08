# Roadmap

## Phase 1: Prototype (weeks 1–3)
- [x] Single-page app shell: map, lesson view, editor, output panel
- [x] Mission loader (reads JSON from `missions/`)
- [x] In-browser grader (tests run client-side)
- [x] Simulated terminal for shell missions
- [x] XP and progress in localStorage, export/import
- [x] "Debug the Outage" region (20 missions) and 6 Mystery Cases

## Phase 2: Alpha (weeks 4–8)
- [x] Step-through visualizer (variables, loops, call stack)
- [x] Streaks with freeze days, badges, skill-tree map
- [ ] Verifiable certificates
- [x] v2: SQL and Git tracks, Career Boost, Arena (golf, pair, speed, dungeon), placement quiz, Seeds, village building, companions, sound, haptics, day and night
- [x] Mobile layout, accessibility pass (keyboard, contrast, reduced motion)
- [x] 12 Python regions (137 missions) built and verified
- [ ] Test with 10–20 real learners and tune difficulty

## Phase 3: Beta (months 3–4)
- [ ] Optional accounts and cloud sync
- [ ] Weekly opt-in leagues, co-op bug raids
- [ ] Pre-written hints plus metered AI hints
- [ ] Contribution flow for missions via pull request

## Phase 4: Launch (months 5–6)
- [ ] Premium tier (sync, AI tutor, mentor review, classrooms)
- [ ] First translation (Telugu), then Hindi and Tamil
- [ ] Public launch

## Guardrails
- No lesson is ever locked behind payment.
- Rewards track demonstrated skill, not time spent.
- Anything public (certificates, leaderboards) is verified server-side.

- Also built: Daily Quest, stars, story map, outfits, certificate cards, class goal.
- Built so far: 20 missions (Python Quest + 4 outages), teacher dashboard (offline), Outage of the Week, solution comparison, block view, Telugu UI.

## v4 (built)
Bot Arena, Clash of Code, read-the-code, Explain panel, fair motivation design, calm mode, install guide, health dashboard, printables.

## v5 (built)
Goal chooser, mastery map, Game Workshop and Micro-Jobs tracks, Maze Dash, story bosses, parrot growth, misconception detector.

## v6 (built)
Real Go execution, Web Basics, SQL windows and CTEs plus capstone, track-level Test out, placement in the goal chooser, status labels, learn-first cards, daily review, transfer code, dark-mode fix.

## After v6
- Placement questions for Go, SQL and Web; Go generics and goroutines in the interpreter; a QR transfer code; Web: a framework-free mini project per goal.

## After v4
- A friends leaderboard that needs no account (shared files), and more Arena games beyond Seed Grab.
- Native-speaker review of translations.

## After v3
- Native-speaker review of festival greetings and the new nav labels (they fall back to English).
- Real Go in the browser (WASM toolchain) to replace static grading.
- More projects and a Rust track.

## v7 (built)
- Shell Scripting track (23 missions, 4 regions, two bosses) with a bash-subset interpreter checked against real bash.
- Watch it run (Python and Go step-through), live "what changed" preview and click-to-source in Web missions.
- Worked → faded → solo scaffolding, a free "show me a similar example" hint, Teach Chilaka.
- Animation pack (domino tests, boss effects, bloom, honest flame states, level-up burst), all calm-mode and reduced-motion safe.
- Nine guided tours plus "What's new", a checklist, and an ask-the-guide `?` search (Telugu strings need native review).


## v8 built
- Village redesigned as a generic futuristic city (no real places): tech park, maglev, arena, market, cafe, park lake, waterfront, sky port.
- Each place is a skill group with a live progress ring (also shown as chips on phones). Sky port sits under fog until you spend 20 seeds.
- 16 companions drawn in the scene when adopted (7 new: pigeon, parrot, dog, pelican, horse, crab, dolphin); tap one to hear its line.
- Air taxis, drones, self-driving pods, maglev, hover-boat; Dawn/Day/Dusk/Night moods; calm mode and reduced motion stop all motion.
- 4 new city buildings for your plots (tower, air taxi pad, charging post, cafe).

## v8.1 — the living city
- Shop buildings renamed to city items (ids kept); festival decor moved off the lake; scene pauses when hidden or off-screen.
- Learning events in the city: seed-crate pod, FIRST TRY banner, bug-fixed drone, region lights + maglev stop, boss fireworks, streak-risk dimming, freeze ice.
- City life: maglev every ~40s with optional whoosh, rain and puddles, lake glints, morning steam, parallax, pinch/ctrl-scroll zoom, followers, buildings grow with rank.
- Deeper play: daily city event with a mission, citizens with skill stories, district decor by progress, vehicle skins, pet care (+1 seed).
- Learning links: place panel (next mission, skills, code snippet), stale-place dimming, next-step arrow, parrot story chapters, screen-reader description, high-contrast mode.
- Animals are ink-outlined stylised vector art with a sketch filter, not artist hand-drawn.

## v9 — choose your language
- **Language picker** on first run (Python, Go, Rust, SQL, Shell, Web, Git, plus "something else" wish list). Picking sets the learning path, then a pod delivers a seed crate and the parrot flies to that district. "Change language" lives on Home, the village and Profile; `#/lang` is the page.
- **Rust Reef** track: 24 missions (lessons, predict, debug, purpose, explain). Honest limit: there is no Rust compiler in the browser, so Rust is a read-and-debug course, not a typing course.
- **Read and debug** hub (`#/reading`): 54 + 34 new missions across Python, Rust, Go, SQL and Shell; every non-Python answer was checked by really compiling or running it (rustc, go, bash, sqlite) in the content generator.
- **Explain-the-code** mode: pick what one line does, then see the whole program line by line.
- **Code visualiser** (`#/viz`): live step-through for Python and Go, hand-made traces for Rust, SQL and Shell, and "edit and watch" for your own Python or Go.
- **Shareable city card**: a 1200x900 PNG made on-device with rank, streak, district progress and a watermark. Nothing is uploaded.
- **Lite mode** (Profile): no heavy effects or city animation, Python never preloads, ink filter off. A toast offers it on slow or low-memory devices.
- **City**: real-clock sun and moon arc, set-piece animations per district when you solve, optional ambience (hum and birds), and **Parcel Run**, a travelling-salesman route puzzle (+2 seeds a day for 2 or 3 stars).

## v10 — runnable Rust, learning quality, capstones
- **Rust runs in the browser.** `src/rusteval.js` (lexer, parser, static checker) and `src/rusteval2.js` (interpreter) run a Rust subset: functions, structs, enums, traits, closures, iterators, Vec, String, HashMap/HashSet, Option/Result, match, `println!` with width, precision and `{:?}`. Compile errors use real rustc codes (E0384, E0596, E0594, E0308, E0004, E0425, E0061, E0277, E0599) and moves are caught at run time (E0382). A corpus of 60 programs is compared byte for byte with the real `rustc`. New `rustcode` mission type and **Write Real Rust** (10 missions).
- **Limits (honest):** no lifetimes checking, no two-reference conflict errors (E0499, E0502), no threads, no unsafe, no integer overflow checks, integers are exact only up to about 9 quadrillion. It is a teaching interpreter, not a compiler.
- **Learning quality:** "Show me a similar solved example" and an adaptive step-back card after two failures, a "Why did it fail?" coach for Rust, Go and Shell, an **Error library** (`#/errors`, 25 entries), **Relight** quizzes for districts you have not visited for a week (`#/relight`), and **Rewrite from memory** the day after you solve a coding mission (`#/rewrite`). Due items appear in "Today's boosts" on Home.
- **Capstones:** four 3-step projects (command-line tool, mini API router, tiny web page maker, data report), each raising a landmark that appears under the city.
- **City stories:** six Python "City Fixers" missions; solving one plays a bespoke city scene (traffic clears, lights return, bridge opens...) and writes a line in the city log.
- **More read-and-debug missions:** Git (6, checked with real git), Python (10), Go (5, checked with real go), Shell (4, checked with bash).
- **Code review mode** (`review` mission type, 10 missions): flag the risky line, then choose the most useful review comment.
- **Backup nudge:** after 8 solves, and then weekly or every 15 solves, Home offers to export your progress.
