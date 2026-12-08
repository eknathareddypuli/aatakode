/* AataKode v10: runnable Rust missions, the error library, learning-quality helpers (relight quizzes, adaptive bridge,
   "show me a similar solved example", rewrite-from-memory), code review mode, city stories, capstone landmarks and the backup nudge.
   Plugs into AK_CORE and AK_UI like v9.js. Every addition is wrapped so a failure never breaks play. */
(function () {
  "use strict";
  var C = window.AK_CORE, AK = window.AK, FX = window.AK_FX, UI = window.AK_UI;
  if (!C || !UI) return;
  var $ = C.$, $$ = C.$$, esc = C.esc, DATA = C.DATA, VIEWS = C.VIEWS, H = UI.hooks;
  var S = function () { return C.state(); };
  var Q = function (s, r) { return (r || document).querySelector(s); };
  var sfx = function (n, a) { if (FX) FX.sound(n, a); };
  var X5 = UI.x5 || {};
  function chain(name, fn) { var prev = H[name]; H[name] = function () { var a = arguments, r; try { fn.apply(null, a); } catch (e) { /* ignore */ } return prev ? prev.apply(null, a) : r; }; }
  var today = function () { return new Date().toISOString().slice(0, 10); };
  var dayDiff = function (a, b) { return Math.round((new Date(b) - new Date(a)) / 864e5); };

  /* ---------------------------------------------------------------- v10 state */
  AK.v10 = function (st) {
    var v = st.v10 || (st.v10 = {});
    if (!v.fails) v.fails = {}; if (!v.bridged) v.bridged = {}; if (!v.relit) v.relit = {}; if (!v.rewrite) v.rewrite = {}; if (!v.review) v.review = {}; if (!v.cityLog) v.cityLog = [];
    if (!v.backup) v.backup = { last: "", solvesAt: 0, snooze: "" }; if (!v.errSeen) v.errSeen = {};
    return v;
  };
  var baseMerge = AK.mergeState;
  AK.mergeState = function (cur, inc) {
    var out = baseMerge(cur, inc), a = AK.v10({ v10: cur.v10 }), b = AK.v10({ v10: inc.v10 }), o = AK.v10(out);
    ["relit", "rewrite", "review", "errSeen", "bridged"].forEach(function (k) { o[k] = Object.assign({}, b[k], a[k]); });
    o.cityLog = (a.cityLog.length >= b.cityLog.length ? a.cityLog : b.cityLog).slice(-40);
    o.backup = (a.backup.last || "") >= (b.backup.last || "") ? a.backup : b.backup;
    return out;
  };

  /* ---------------------------------------------------------------- runnable Rust missions */
  var btnRow = X5.btnRow, judge = X5.judge, solvedNote = X5.solvedNote;
  UI.mission.rustcode = function (v, m, w) {
    v.innerHTML = C.missionFrame(m, {
      tabs: C.tabBtn("out", "Output", true) + C.tabBtn("compare", "Compare"),
      panels: '<div id="tab-out"><div class="out mono" id="outbox" aria-live="polite">Press Run to check and run your program.</div><div id="errbox"></div><p class="muted" style="font-size:.82rem;margin:.4rem 0 0">🦀 This runs in your browser with a small Rust interpreter. It checks the most common rustc errors, but it is not the real compiler. <a href="#/errors">Error library</a></p></div>'
    });
    C.bindHints(m); var show = C.bindTabs(m); C.setHeadStatus(m); C.refreshCompare(m); C.bindExplain(m);
    var ed = C.buildCodeEditor(m, $("#midpane"), function () {}), ta = $("#code");
    ta.setAttribute("aria-label", "Rust editor. Press Escape then Tab to leave the editor.");
    $("#midpane").insertAdjacentHTML("beforeend", btnRow());
    function run() {
      show("out"); var r = AK.rustRun(ta.value, { stdin: m.stdin || [] });
      $("#outbox").textContent = r.out || (r.err ? "" : "(the program printed nothing)");
      $("#errbox").innerHTML = r.err ? '<div class="err" role="alert"><b>' + (r.compile ? "Compile error" : r.code ? "Program stopped" : "Error") + '</b><pre class="mono" style="white-space:pre-wrap;margin:.3rem 0">' + esc(r.err) + "</pre>" + coachHtml(r) + "</div>" : "";
      if (r.err) { noteErr(r); bindCoach(); }
      return r;
    }
    $("#runBtn").onclick = run;
    $("#resetBtn").onclick = function () { ed.reset(); $("#outbox").textContent = "Press Run to check and run your program."; $("#errbox").innerHTML = ""; };
    $("#submitBtn").onclick = function () { run(); judge(m, w, AK.rustGrade(ta.value, m.tests), ta.value); };
    solvedNote(m);
  };
  function errCode(r) { var mm = /error\[(E\d+)\]/.exec(r && r.err || ""); return mm ? mm[1] : (r && r.panic ? "panic" : ""); }
  function coachHtml(r) {
    var c = errCode(r), ex = AK.RUST_EXPLAIN && AK.RUST_EXPLAIN[c]; if (!ex) { if (c === "panic") return '<p class="muted" style="margin:.2rem 0"><b>Why did it fail?</b> The program started but hit a rule at run time (for example an index past the end or a divide by zero). Read the line number in the message.</p>'; return ""; }
    return '<p style="margin:.3rem 0"><b>Why did it fail?</b> ' + esc(ex[0]) + '</p><p style="margin:.2rem 0"><b>How to fix:</b> ' + esc(ex[1]) + ' <a href="#/errors/' + esc(c) + '">More on ' + esc(c) + "</a></p>";
  }
  function bindCoach() { /* links are plain hashes; nothing to bind */ }
  function noteErr(r) { try { var c = errCode(r); if (c) { var v = AK.v10(S()); v.errSeen[c] = (v.errSeen[c] || 0) + 1; C.save(); } } catch (e) { /* ignore */ } }

  /* ---------------------------------------------------------------- code review mode */
  UI.mission.review = function (v, m, w) {
    var lines = m.code.split("\n"), picked = {}, done = !!S().solved[m.id];
    v.innerHTML = C.missionFrame(m, { tabs: C.tabBtn("out", "Review", true) + C.tabBtn("compare", "Compare"), panels: '<div id="tab-out"><p class="muted">🧐 Click the line that worries you (click again to unflag). Then pick the comment you would leave on the pull request.</p><div id="rvOut" aria-live="polite"></div></div>' });
    C.bindHints(m); C.bindTabs(m); C.setHeadStatus(m); C.bindExplain(m);
    var mid = $("#midpane");
    mid.innerHTML = '<div class="card"><b>Pull request · ' + esc(({ python: "Python", go: "Go", rust: "Rust", sh: "Shell", sql: "SQL" })[m.lang] || m.lang) + '</b><div id="rvCode" class="rvcode mono" role="group" aria-label="Code lines. Press a line to flag it."></div>' +
      '<fieldset class="predict" style="margin-top:.7rem"><legend><b>Your review comment</b></legend>' + m.options.map(function (o, i) { return '<label class="opt" style="display:block;margin:.3rem 0"><input type="radio" name="rvc" value="' + i + '"> ' + esc(o) + "</label>"; }).join("") + '</fieldset><div class="row" style="margin-top:.6rem"><button class="btn good" id="rvSubmit">✔ Send review</button></div></div>';
    var box = $("#rvCode");
    box.innerHTML = lines.map(function (l, i) { return '<button type="button" class="rvline" data-ln="' + (i + 1) + '" aria-pressed="false"><span class="ln">' + (i + 1) + "</span><code>" + esc(l || " ") + "</code></button>"; }).join("");
    $$(".rvline", box).forEach(function (b) {
      b.onclick = function () { var n = Number(b.dataset.ln); if (picked[n]) delete picked[n]; else picked[n] = 1; b.setAttribute("aria-pressed", picked[n] ? "true" : "false"); b.classList.toggle("on", !!picked[n]); };
    });
    function lineOk() { var ks = Object.keys(picked).map(Number).sort(); return ks.length === m.flag.length && ks.every(function (k, i) { return k === m.flag.slice().sort()[i]; }); }
    $("#rvSubmit").onclick = function () {
      var sel = Q('input[name="rvc"]:checked', mid), fl = lineOk(), cm = !!sel && Number(sel.value) === m.answer;
      var res = [{ label: m.tests[0].label, ok: fl, got: Object.keys(picked).join(", ") || "none flagged", expect: "line " + m.flag.join(", ") }, { label: m.tests[1].label, ok: cm, got: sel ? m.options[Number(sel.value)] : "nothing chosen", expect: m.options[m.answer] }];
      var msg = fl && cm ? '<div class="reward"><b>Good catch.</b> ' + esc(m.why) + "</div>" : '<div class="err" role="alert"><b>Not yet.</b> ' + (!fl ? "The line you flagged is not the riskiest one. Read each line as if it handled real user data. " : "") + (!cm ? "A useful comment names the problem and the fix. " : "") + "</div>";
      $("#rvOut").innerHTML = msg;
      if (!(fl && cm)) { try { C.tries[m.id] = (C.tries[m.id] || 0) + 1; AK.noteFail(S(), m); } catch (e) { /* ignore */ } }
      judge(m, w, res, m.flag.join(",") + ":" + m.answer);
    };
    if (done) { $$(".rvline", box).forEach(function (b) { if (m.flag.indexOf(Number(b.dataset.ln)) >= 0) { b.classList.add("on"); picked[b.dataset.ln] = 1; } }); var r = Q('input[name="rvc"][value="' + m.answer + '"]', mid); if (r) r.checked = true; $("#rvOut").innerHTML = '<div class="reward"><b>Solved.</b> ' + esc(m.why) + "</div>"; solvedNote(m); }
  };

  /* ---------------------------------------------------------------- error library */
  var ERRS = [
    { id: "NameError", lang: "python", t: "NameError", m: "NameError", plain: "Python met a name it has never seen, usually a typo or a variable used before it was made.", bad: "print(totl)", fix: "Check the spelling. Make the variable with = before you use it." },
    { id: "TypeError", lang: "python", t: "TypeError", m: "TypeError", plain: "A value of the wrong kind was used, such as adding a number to text.", bad: "'age: ' + 5", fix: "Convert it first: 'age: ' + str(5), or use an f-string." },
    { id: "IndexError", lang: "python", t: "IndexError", m: "IndexError", plain: "You asked for a position that is not in the list. The last index is len(list) - 1.", bad: "[1, 2, 3][3]", fix: "Use an index from 0 to len - 1, or loop over the list." },
    { id: "KeyError", lang: "python", t: "KeyError", m: "KeyError", plain: "A dictionary has no entry for that key.", bad: "{'a': 1}['b']", fix: "Use d.get('b', default) or check 'b' in d first." },
    { id: "ZeroDivisionError", lang: "python", t: "ZeroDivisionError", m: "ZeroDivisionError", plain: "You divided by zero.", bad: "10 / 0", fix: "Check that the divisor is not 0 before dividing." },
    { id: "IndentationError", lang: "python", t: "IndentationError", m: "Indentation", plain: "Python uses indentation to group lines, and the spaces did not line up.", bad: "if x:\nprint(x)", fix: "Indent the body by 4 spaces and keep every line in the block the same." },
    { id: "SyntaxError", lang: "python", t: "SyntaxError", m: "SyntaxError", plain: "The code is not valid Python. Look for a missing colon, bracket or quote on or just above the line shown.", bad: "if x > 1\n    print(x)", fix: "Add the colon: if x > 1:" },
    { id: "ValueError", lang: "python", t: "ValueError", m: "ValueError", plain: "The value has the right type but cannot be used, such as int('abc').", bad: "int('abc')", fix: "Check the text before converting, or wrap it in try/except ValueError." },
    { id: "AttributeError", lang: "python", t: "AttributeError", m: "AttributeError", plain: "The object has no such method or field. Often the value is None or a different type than you expected.", bad: "'abc'.push('d')", fix: "Check the type and the method name. Strings have no push." },
    { id: "go-unused-var", lang: "go", t: "declared and not used", m: "declared and not used", plain: "Go refuses to compile if a variable is made but never used.", bad: "x := 5", fix: "Use the variable, or write _ = x, or delete it." },
    { id: "go-unused-import", lang: "go", t: "imported and not used", m: "imported and not used", plain: "An import line names a package that the code never uses.", bad: 'import "os"', fix: "Remove the import, or use the package." },
    { id: "go-undefined", lang: "go", t: "undefined: name", m: "undefined", plain: "Go does not know that name. It may be a typo, a missing import or a variable from another scope.", bad: "fmt.Println(totl)", fix: "Check the spelling and where the variable was declared." },
    { id: "go-mismatch", lang: "go", t: "mismatched types", m: "mismatched types|cannot use", plain: "Go never mixes types silently. An int and a float64 must be converted by hand.", bad: "var f float64 = 1.5\nvar n int = 2\nf * n", fix: "Convert one side: f * float64(n)." },
    { id: "go-missing-return", lang: "go", t: "missing return", m: "missing return", plain: "A function that promises a value must return on every path.", bad: "func f(n int) int {\n\tif n > 0 { return 1 }\n}", fix: "Add a return at the end, or an else branch." },
    { id: "E0384", lang: "rust", t: "E0384 assign twice to an immutable variable", m: "E0384", bad: "let x = 5;\nx = 6;", fix: "let mut x = 5;" },
    { id: "E0596", lang: "rust", t: "E0596 borrow as mutable", m: "E0596", bad: "let v = Vec::new();\nv.push(1);", fix: "let mut v = Vec::new();" },
    { id: "E0382", lang: "rust", t: "E0382 use of moved value", m: "E0382", bad: "let a = String::from(\"hi\");\nlet b = a;\nprintln!(\"{}\", a);", fix: "let b = a.clone();  // or borrow with &a" },
    { id: "E0308", lang: "rust", t: "E0308 mismatched types", m: "E0308", bad: "fn f() -> i32 {\n    5;\n}", fix: "fn f() -> i32 {\n    5\n}" },
    { id: "E0004", lang: "rust", t: "E0004 match is not exhaustive", m: "E0004", bad: "match c {\n    Coin::Penny => 1,\n}", fix: "Add an arm for every variant, or a final _ => ... arm." },
    { id: "E0425", lang: "rust", t: "E0425 cannot find value", m: "E0425", bad: "println!(\"{}\", y);", fix: "Declare y with let before you use it." },
    { id: "sh-notfound", lang: "sh", t: "command not found", m: "command not found", plain: "The shell could not find a program with that name. Often a typo, or spaces around = in an assignment.", bad: "name = 'Eka'", fix: "name='Eka'" },
    { id: "sh-perm", lang: "sh", t: "Permission denied", m: "Permission denied", plain: "The file exists but you may not run or read it.", bad: "./script.sh", fix: "chmod +x script.sh, then run it again." },
    { id: "sh-nofile", lang: "sh", t: "No such file or directory", m: "No such file", plain: "The path is wrong or you are in a different folder.", bad: "cat notes.txt", fix: "Check pwd and ls, then use the right path." },
    { id: "git-nothing", lang: "git", t: "nothing to commit", m: "nothing to commit", plain: "Nothing is staged, so git has nothing to save.", bad: "git commit -m \"x\"", fix: "git add <file> first, then commit." },
    { id: "git-notrepo", lang: "git", t: "not a git repository", m: "not a git repository", plain: "You are in a folder that git is not tracking.", bad: "git status", fix: "cd into the project, or run git init." }
  ];
  var LANGLAB = { python: "Python", go: "Go", rust: "Rust", sh: "Shell", git: "Git" };
  ERRS.forEach(function (e) { if (e.lang === "rust" && AK.RUST_EXPLAIN && AK.RUST_EXPLAIN[e.id]) { e.plain = AK.RUST_EXPLAIN[e.id][0]; e.fix = AK.RUST_EXPLAIN[e.id][1] + "  " + e.fix; } });
  VIEWS.errors = function (v, arg) {
    var seen = AK.v10(S()).errSeen, cur = arg || "";
    function card(e) {
      return '<article class="card" id="err-' + esc(e.id) + '"><b>' + esc(e.t) + '</b> <span class="tag">' + esc(LANGLAB[e.lang]) + "</span>" + (seen[e.id] ? ' <span class="muted">· you have met this ' + seen[e.id] + "×</span>" : "") +
        "<p>" + esc(e.plain || "") + '</p><div class="row" style="gap:1rem;align-items:flex-start"><div style="flex:1;min-width:12rem"><div class="muted">Broken</div><pre class="codepeek mono" style="white-space:pre-wrap;margin:.2rem 0">' + esc(e.bad) + '</pre></div><div style="flex:1;min-width:12rem"><div class="muted">Fix</div><pre class="codepeek mono" style="white-space:pre-wrap;margin:.2rem 0">' + esc(e.fix) + "</pre></div></div></article>";
    }
    v.innerHTML = '<h2>📚 Error library</h2><p class="muted">Every error message is a clue. Find yours, read what it means in plain words, and see the fix.</p><div class="row" style="gap:.5rem;flex-wrap:wrap"><label class="muted" for="errQ">Search</label><input id="errQ" type="search" placeholder="type part of the message" style="flex:1;min-width:12rem"><select id="errL" aria-label="Language"><option value="">All languages</option>' + Object.keys(LANGLAB).map(function (k) { return '<option value="' + k + '">' + LANGLAB[k] + "</option>"; }).join("") + '</select></div><div id="errList" style="margin-top:.7rem"></div>';
    function draw() {
      var q = ($("#errQ").value || "").toLowerCase(), l = $("#errL").value;
      var rows = ERRS.filter(function (e) { return (!l || e.lang === l) && (!q || (e.t + " " + e.plain + " " + e.m + " " + e.id).toLowerCase().indexOf(q) >= 0); });
      $("#errList").innerHTML = rows.length ? rows.map(card).join("") : '<p class="muted">Nothing matches. Try a shorter word.</p>';
    }
    $("#errQ").oninput = draw; $("#errL").onchange = draw; draw();
    if (cur) { var el = $("#err-" + cur); if (el) { el.scrollIntoView(); el.style.outline = "2px solid #f2b531"; } }
  };
  function coachFor(lang, text) {
    for (var i = 0; i < ERRS.length; i++) { var e = ERRS[i]; if (e.lang === lang && e.plain && new RegExp(e.m, "i").test(text)) return e; }
    return null;
  }
  function watchErrors(m, lang) {
    var box = $("#errbox"); if (!box || !window.MutationObserver) return;
    var busy = false;
    new MutationObserver(function () {
      if (busy) return; var txt = box.textContent || ""; if (!txt || box.querySelector(".coach")) return;
      var e = coachFor(lang, txt); if (!e) return; busy = true;
      var host = box.querySelector(".err") || box; host.insertAdjacentHTML("beforeend", '<p class="coach" style="margin:.3rem 0"><b>Why did it fail?</b> ' + esc(e.plain) + " <b>Fix:</b> " + esc(e.fix.split("\n")[0]) + ' <a href="#/errors/' + esc(e.id) + '">More</a></p>'); busy = false;
    }).observe(box, { childList: true, subtree: true });
  }
  ["gocode", "shell"].forEach(function (t) {
    var base = UI.mission[t]; if (!base) return;
    UI.mission[t] = function (v, m, w) { base(v, m, w); try { watchErrors(m, t === "gocode" ? "go" : "sh"); } catch (e) { /* ignore */ } };
  });

  /* ---------------------------------------------------------------- similar solved example and the adaptive bridge */
  var HELP_TYPES = ["write-code", "fix-the-bug", "fill", "order", "gocode", "rustcode", "shell", "web", "pair", "sql"];
  function similar(m) {
    var st = S(), all = AK.regionMissions(DATA, m.region).filter(function (x) { return x.id !== m.id && st.solved[x.id] && typeof x.solution === "string" && x.type !== "lesson" && x.type !== "read"; });
    var sk = m.skills || [], best = null, score = -1;
    all.forEach(function (x) { var sc = (x.skills || []).filter(function (k) { return sk.indexOf(k) >= 0; }).length * 10 - Math.abs((x.order || 0) - (m.order || 0)); if (sc > score) { score = sc; best = x; } });
    if (!best) { var cross = DATA.missions.filter(function (x) { return x.id !== m.id && st.solved[x.id] && x.type === m.type && typeof x.solution === "string" && (x.skills || []).some(function (k) { return sk.indexOf(k) >= 0 && k !== "write" && k !== "project"; }); }); best = cross[0] || null; }
    return best;
  }
  function easier(m) {
    var all = AK.regionMissions(DATA, m.region).filter(function (x) { return (x.order || 0) < (m.order || 0) && x.type !== "lesson"; });
    return all.length ? all[all.length - 1] : null;
  }
  function helpers(m) {
    var host = $("#leftpane"); if (!host || $("#v10help")) return;
    var sim = similar(m), eas = easier(m), fails = AK.v10(S()).fails[m.id] || 0;
    var box = document.createElement("div"); box.id = "v10help"; box.className = "v10help";
    var parts = [];
    if (sim) parts.push('<details id="simBox"><summary>🔎 Show me a similar solved example</summary><p class="muted" style="margin:.3rem 0">From your own work: <b>' + esc(sim.title) + "</b>. Look at how it is built, then adapt the idea.</p><pre class=\"codepeek mono\" style=\"white-space:pre-wrap;margin:.2rem 0\">" + esc(sim.solution) + "</pre></details>");
    if (fails >= 2) parts.push('<div class="bridge" role="status"><b>Stuck for a bit? That is normal.</b> Try one of these:<ul style="margin:.3rem 0 0 1.1rem">' + (eas ? '<li><a href="#/mission/' + esc(eas.id) + '">Go back one step: ' + esc(eas.title) + "</a></li>" : "") + (sim ? '<li>Open the similar solved example above.</li>' : "") + '<li>Read the first hint, then the Socratic questions.</li><li><a href="#/errors">Look up the error in the library</a></li></ul></div>');
    if (!parts.length) return; box.innerHTML = parts.join(""); host.appendChild(box);
  }
  HELP_TYPES.forEach(function (t) {
    var base = UI.mission[t]; if (!base) return;
    UI.mission[t] = function (v, m, w) { base(v, m, w); try { helpers(m); } catch (e) { /* ignore */ } };
  });
  chain("failed", function (m) {
    var v = AK.v10(S()); v.fails[m.id] = (v.fails[m.id] || 0) + 1; C.save();
    if (v.fails[m.id] >= 2) { var old = $("#v10help"); if (old) old.remove(); helpers(m); if (!v.bridged[m.id]) { v.bridged[m.id] = 1; C.toast("Stuck? A step-back link is in the left panel."); } }
  });

  /* ---------------------------------------------------------------- rewrite from memory (next day) */
  var REW_TYPES = { "write-code": 1, gocode: 1, rustcode: 1 };
  var addDays = function (n) { var d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
  chain("solved", function (m) {
    if (!m || !REW_TYPES[m.type] || m.project_step || m.boss || typeof m.solution !== "string") return;
    var v = AK.v10(S()); if (!v.rewrite[m.id]) { v.rewrite[m.id] = { due: addDays(1), done: "" }; C.save(); }
  });
  function dueRewrites() { var v = AK.v10(S()), t = today(); return Object.keys(v.rewrite).filter(function (id) { var r = v.rewrite[id]; return !r.done && r.due <= t && C.byId[id]; }); }
  function gradeAny(m, code, cb) {
    if (m.type === "gocode") return cb(AK.goGrade(code, m.tests));
    if (m.type === "rustcode") return cb(AK.rustGrade(code, m.tests));
    C.ensurePy().then(function (api) { cb(api.grade(code, m.tests)); }, function () { cb(null); });
  }
  VIEWS.rewrite = function (v, id) {
    var m = C.byId[id], rs = AK.v10(S()).rewrite[id];
    if (!m || !rs) { var due = dueRewrites(); v.innerHTML = '<h2>✍️ Rewrite from memory</h2>' + (due.length ? '<p>Pick one:</p><ul>' + due.map(function (i) { return '<li><a href="#/rewrite/' + esc(i) + '">' + esc(C.byId[i].title) + "</a></li>"; }).join("") + "</ul>" : '<p class="muted">Nothing is due. Solve a coding mission and it will come back tomorrow for you to write again from memory.</p>') + '<a class="btn" href="#/home">Back</a>'; return; }
    v.innerHTML = '<h2>✍️ Rewrite from memory</h2><div class="card"><b>' + esc(m.title) + '</b><p>' + esc(m.goal) + '</p><p class="muted">Yesterday you solved this. Without looking, write it again. The editor is empty on purpose.</p><textarea id="rwCode" class="mono" rows="12" style="width:100%" spellcheck="false" aria-label="Your code"></textarea><div class="row" style="margin-top:.5rem"><button class="btn good" id="rwGo">✔ Check</button><button class="btn" id="rwPeek">👀 Show my solved version</button><a class="btn" href="#/home">Later</a></div><div id="rwOut" aria-live="polite"></div></div>';
    $("#rwGo").onclick = function () {
      gradeAny(m, $("#rwCode").value, function (res) {
        if (!res) { $("#rwOut").textContent = "The checker could not load. Connect once so it can be cached."; return; }
        var ok = res.every(function (r) { return r.ok; });
        $("#rwOut").innerHTML = ok ? '<div class="reward"><b>Remembered.</b> +2 🌱 That one is yours now.</div>' : '<div class="err" role="alert"><b>Not quite.</b> ' + res.filter(function (r) { return !r.ok; }).map(function (r) { return esc(r.label); }).join("; ") + "</div>";
        if (ok) { var st = S(); AK.v10(st).rewrite[id].done = today(); try { AK.earnSeeds(st, 2); } catch (e) { /* ignore */ } sfx("solved"); C.save(); }
      });
    };
    $("#rwPeek").onclick = function () { var c = (S().solved[id] || {}).code || m.solution; $("#rwOut").innerHTML = '<pre class="codepeek mono" style="white-space:pre-wrap">' + esc(c) + "</pre>"; };
  };

  /* ---------------------------------------------------------------- relight quizzes */
  function staleRegions() {
    var st = S(), t = today(), out = [];
    DATA.regions.forEach(function (r) {
      var ms = AK.regionMissions(DATA, r.id).filter(function (m) { return st.solved[m.id]; }); if (ms.length < 3) return;
      var last = ms.map(function (m) { return st.solved[m.id].at || ""; }).sort().pop(); if (!last || dayDiff(last, t) < 7) return;
      var lit = AK.v10(st).relit[r.id]; if (lit && dayDiff(lit, t) < 7) return; out.push({ r: r, days: dayDiff(last, t) });
    });
    return out.sort(function (a, b) { return b.days - a.days; });
  }
  VIEWS.relight = function (v, rid) {
    var reg = C.regionById[rid], st = S();
    if (!reg) { var sr = staleRegions(); v.innerHTML = '<h2>🔁 Relight a district</h2>' + (sr.length ? '<ul>' + sr.map(function (x) { return '<li><a href="#/relight/' + esc(x.r.id) + '">' + esc(x.r.icon + " " + x.r.title) + "</a> · " + x.days + " days ago</li>"; }).join("") + "</ul>" : '<p class="muted">Every district you have visited is fresh. Come back after a week.</p>') + '<a class="btn" href="#/home">Back</a>'; return; }
    var pool = AK.regionMissions(DATA, rid).filter(function (m) { return st.solved[m.id] && m.type !== "lesson"; });
    var choice = pool.filter(function (m) { return Array.isArray(m.options) && Number.isInteger(m.answer); }), rest = pool.filter(function (m) { return choice.indexOf(m) < 0; });
    function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
    var items = shuffle(choice).slice(0, 5); if (items.length < 3) items = items.concat(shuffle(rest).slice(0, 5 - items.length));
    var idx = 0, good = 0;
    function draw() {
      if (idx >= items.length) {
        AK.v10(st).relit[rid] = today(); try { AK.earnSeeds(st, good); } catch (e) { /* ignore */ } C.save(); sfx("star");
        v.innerHTML = '<h2>🔁 ' + esc(reg.title) + ' is lit again</h2><p>You got <b>' + good + " of " + items.length + "</b>. +" + good + ' 🌱</p><a class="btn primary" href="#/village">See the city</a> <a class="btn" href="#/home">Home</a>'; if (FX && FX.cityPlay) { try { FX.cityPlay("region", "it"); } catch (e) { /* ignore */ } } return;
      }
      var m = items[idx], isC = Array.isArray(m.options) && Number.isInteger(m.answer);
      var head = '<h2>🔁 Relight: ' + esc(reg.title) + '</h2><div class="muted">Question ' + (idx + 1) + " of " + items.length + "</div>";
      if (isC) {
        v.innerHTML = head + '<div class="card"><b>' + esc(m.title) + "</b><p>" + esc(m.goal) + "</p>" + (m.code ? '<pre class="codepeek mono" style="white-space:pre-wrap">' + esc(m.code) + "</pre>" : "") + '<div id="rlOpts">' + m.options.map(function (o, i) { return '<button class="btn" data-i="' + i + '" style="display:block;margin:.3rem 0;text-align:left;white-space:pre-wrap">' + esc(o) + "</button>"; }).join("") + '</div><div id="rlFb" aria-live="polite"></div></div>';
        $$("#rlOpts button", v).forEach(function (b) { b.onclick = function () { var ok = Number(b.dataset.i) === m.answer; if (ok) good++; $$("#rlOpts button", v).forEach(function (x) { x.disabled = true; }); $("#rlFb").innerHTML = (ok ? "<b>Yes.</b> " : "<b>Not this time.</b> The answer was <code>" + esc(m.options[m.answer]) + "</code>. ") + esc(m.why || "") + '<div><button class="btn primary" id="rlNext">Next</button></div>'; $("#rlNext").onclick = function () { idx++; draw(); }; }; });
      } else {
        v.innerHTML = head + '<div class="card"><b>' + esc(m.title) + "</b><p>" + esc(m.goal) + '</p><p class="muted">Say how you would solve it, then check.</p><button class="btn" id="rlShow">Show my solution</button><div id="rlSol"></div></div>';
        $("#rlShow").onclick = function () { var c = (st.solved[m.id] || {}).code || m.solution || ""; $("#rlSol").innerHTML = '<pre class="codepeek mono" style="white-space:pre-wrap">' + esc(c) + '</pre><div class="row"><button class="btn good" id="rlYes">I remembered it</button><button class="btn" id="rlNo">Not yet</button></div>'; $("#rlYes").onclick = function () { good++; idx++; draw(); }; $("#rlNo").onclick = function () { idx++; draw(); }; };
      }
    }
    if (!items.length) { v.innerHTML = '<h2>🔁 Relight</h2><p class="muted">Solve a few missions here first.</p><a class="btn" href="#/map">Map</a>'; return; }
    draw();
  };

  /* ---------------------------------------------------------------- city stories, the city log and capstone landmarks */
  var STORY = {
    jam: ["🚗", "Traffic is flowing", "Your merge sent both lanes through the tunnel in order."], power: ["💡", "Power is back", "Your load total told the engineers it was safe to restart."],
    bridge: ["🌉", "The bridge is open", "Your gate stopped the heavy trucks and let the rest cross."], water: ["💧", "Leak found", "Your estimate showed how much water was lost, and the crew fixed the pipe."],
    signal: ["🚦", "Signals cycling", "Your controller now knows which colour comes next."], garden: ["🌷", "The garden blooms", "Your list told the volunteers which plants were thirsty."]
  };
  var calm = function () { return (C.reducedMotion && C.reducedMotion()) || document.body.classList.contains("lite"); };
  function sv(tag, attrs, parent) { var e = document.createElementNS("http://www.w3.org/2000/svg", tag); for (var k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.appendChild(e); return e; }
  function fly(el, frames, opt) { try { return el.animate(frames, Object.assign({ fill: "forwards" }, opt)); } catch (e) { return null; } }
  function playStory(id) {
    var svg = $(".vscene") || $(".ctown"); if (!svg || !STORY[id] || calm()) return false;
    var g = sv("g", { class: "v10story" }, svg), i, info = STORY[id];
    var banner = sv("text", { x: 350, y: 60, "text-anchor": "middle", "font-size": 22, "font-weight": 700, fill: "#fde047", stroke: "#1f2937", "stroke-width": 0.8 }, g); banner.textContent = info[1].toUpperCase();
    fly(banner, [{ opacity: 0, transform: "translateY(-14px)" }, { opacity: 1, transform: "translateY(0)" }], { duration: 600 });
    if (id === "jam") { for (i = 0; i < 7; i++) { var c = sv("text", { x: 0, y: 392 + (i % 2) * 20, "font-size": 24 }, g); c.textContent = "🚗"; fly(c, [{ transform: "translateX(-40px)" }, { transform: "translateX(760px)" }], { duration: 3600, delay: i * 420, easing: "ease-in" }); } }
    else if (id === "power") { for (i = 0; i < 9; i++) { var b = sv("text", { x: 50 + i * 72, y: 300, "font-size": 26, "text-anchor": "middle" }, g); b.textContent = "💡"; fly(b, [{ opacity: 0.1 }, { opacity: 1, offset: .3 }, { opacity: .2, offset: .45 }, { opacity: 1 }], { duration: 1800, delay: i * 260 }); } }
    else if (id === "bridge") { var br = sv("text", { x: 350, y: 380, "font-size": 70, "text-anchor": "middle" }, g); br.textContent = "🌉"; fly(br, [{ transform: "scale(0.1)", transformOrigin: "350px 380px", opacity: 0 }, { transform: "scale(1)", transformOrigin: "350px 380px", opacity: 1 }], { duration: 1400, easing: "ease-out" }); var tk = sv("text", { x: 0, y: 372, "font-size": 26 }, g); tk.textContent = "🚚"; fly(tk, [{ transform: "translateX(-40px)" }, { transform: "translateX(760px)" }], { duration: 3200, delay: 1500, easing: "linear" }); }
    else if (id === "water") { for (i = 0; i < 8; i++) { var d = sv("text", { x: 300 + (i % 4) * 30, y: 330, "font-size": 18 }, g); d.textContent = "💧"; fly(d, [{ transform: "translateY(0)", opacity: 1 }, { transform: "translateY(70px)", opacity: 0 }], { duration: 1100, delay: i * 250, iterations: 2 }); } var wr = sv("text", { x: 350, y: 330, "font-size": 34, "text-anchor": "middle" }, g); wr.textContent = "🔧"; fly(wr, [{ opacity: 0, transform: "rotate(-40deg)", transformOrigin: "350px 320px" }, { opacity: 1, transform: "rotate(0deg)", transformOrigin: "350px 320px" }], { duration: 700, delay: 2200 }); }
    else if (id === "signal") { var cols = ["#ef4444", "#facc15", "#22c55e"], cs = cols.map(function (cc, k) { return sv("circle", { cx: 350, cy: 300 + k * 30, r: 11, fill: cc, opacity: 0.15 }, g); }); cs.forEach(function (c2, k) { fly(c2, [{ opacity: 0.15 }, { opacity: 1 }, { opacity: 0.15 }], { duration: 900, delay: k * 900, fill: k === 2 ? "forwards" : "none" }); }); var sc = sv("text", { x: 350, y: 410, "font-size": 24, "text-anchor": "middle" }, g); sc.textContent = "🚗"; fly(sc, [{ transform: "translateX(-300px)" }, { transform: "translateX(400px)" }], { duration: 2200, delay: 2600 }); }
    else if (id === "garden") { for (i = 0; i < 7; i++) { var f = sv("text", { x: 80 + i * 90, y: 240, "font-size": 26, "text-anchor": "middle" }, g); f.textContent = "🌱"; setTimeout((function (el) { return function () { el.textContent = "🌷"; fly(el, [{ transform: "scale(.5)" }, { transform: "scale(1.25)" }, { transform: "scale(1)" }], { duration: 500 }); }; })(f), 900 + i * 300); } }
    sfx("star"); setTimeout(function () { g.remove(); }, 7500); return true;
  }
  chain("solved", function (m) {
    if (!m || !m.city || !STORY[m.city]) return; var v = AK.v10(S());
    if (!v.cityLog.some(function (e) { return e.mid === m.id; })) { v.cityLog.push({ mid: m.id, id: m.city, title: STORY[m.city][1], text: STORY[m.city][2], at: today() }); v.cityLog = v.cityLog.slice(-40); v.pending = m.city; C.save(); }
    C.toast("🏙 " + STORY[m.city][1] + ". See it on the city map.");
  });
  var LANDMARK = { "cap-cli": ["🗼", "Toolsmith Tower"], "cap-api": ["⛲", "Router Roundabout"], "cap-web": ["🏛️", "Page Press"], "cap-data": ["📈", "Report Room"], "proj-kv": ["🗄️", "Storehouse"], "city-fix": ["🏙️", "Control Room"] };
  function landmarkStrip() {
    var st = S(), have = Object.keys(LANDMARK).filter(function (r) { return C.regionById[r] && AK.regionComplete(st, DATA, r); }), v10 = AK.v10(st);
    var log = v10.cityLog.slice(-4).reverse();
    return '<section class="card" id="v10city" style="margin-top:.8rem"><b>🏛 Landmarks you built</b> ' + (have.length ? '<div class="row" style="gap:.6rem;flex-wrap:wrap;margin:.3rem 0">' + have.map(function (r) { return '<span class="tag" title="' + esc(LANDMARK[r][1]) + '">' + LANDMARK[r][0] + " " + esc(LANDMARK[r][1]) + "</span>"; }).join("") + "</div>" : '<span class="muted">Finish a capstone project to raise your first one.</span>') +
      '<div style="margin-top:.4rem"><b>City log</b>' + (log.length ? '<ul style="margin:.2rem 0 0 1.1rem">' + log.map(function (e) { return "<li>" + esc(STORY[e.id] ? STORY[e.id][0] : "🏙") + " " + esc(e.title) + ' <span class="muted">· ' + esc(e.text) + "</span></li>"; }).join("") + "</ul>" : ' <span class="muted">Solve a City Fixers mission and the story appears here.</span>') + "</div></section>";
  }
  var baseVillage = VIEWS.village;
  VIEWS.village = function (v, arg) {
    baseVillage(v, arg);
    try {
      v.insertAdjacentHTML("beforeend", landmarkStrip());
      var st = AK.v10(S()); if (st.pending) { var id = st.pending; st.pending = ""; C.save(); setTimeout(function () { if (!playStory(id) && STORY[id]) C.toast(STORY[id][1] + ". " + STORY[id][2]); }, 900); }
    } catch (e) { /* ignore */ }
  };
  chain("celebrate", function (m) { /* capstone finish gets a city fanfare */ try { if (m && m.project && FX && FX.cityPlay) { /* played when the village opens */ } } catch (e) { /* ignore */ } });

  /* ---------------------------------------------------------------- backup nudge and today boosts on Home */
  function exportNow() {
    var st = S(), a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(st, null, 1)], { type: "application/json" })); a.download = "aatakode-progress-" + today() + ".json";
    document.body.appendChild(a); a.click(); a.remove(); var b = AK.v10(st).backup; b.last = today(); b.solvesAt = Object.keys(st.solved).length; C.save();
  }
  function backupDue() {
    var st = S(), b = AK.v10(st).backup, n = Object.keys(st.solved).length; if (n < 8) return false; if (b.snooze && b.snooze >= today()) return false;
    if (!b.last) return n >= 8; return dayDiff(b.last, today()) >= 7 || n - (b.solvesAt || 0) >= 15;
  }
  document.addEventListener("click", function (e) { var t = e.target; if (t && t.id === "exp") { var b = AK.v10(S()).backup; b.last = today(); b.solvesAt = Object.keys(S().solved).length; C.save(); } });
  function boostCard() {
    var rows = [], due = dueRewrites(), sr = staleRegions();
    if (due.length) rows.push('<li>✍️ <a href="#/rewrite/' + esc(due[0]) + '">Rewrite from memory</a> · ' + due.length + " due (" + esc(C.byId[due[0]].title) + ")</li>");
    if (sr.length) rows.push('<li>🔁 <a href="#/relight/' + esc(sr[0].r.id) + '">Relight ' + esc(sr[0].r.title) + "</a> · not visited for " + sr[0].days + " days</li>");
    var b = backupDue() ? '<div class="reward" id="bkNudge" role="status" style="margin-top:.5rem"><b>💾 Back up your progress.</b> Your progress lives only in this browser. Save a copy so a cleared cache cannot take it. <button class="btn small primary" id="bkNow">Export now</button> <button class="btn small" id="bkLater">Remind me in 3 days</button></div>' : "";
    return '<section class="card" id="v10boost" style="margin-top:.8rem"><b>🌱 Today’s boosts</b>' + (rows.length ? '<ul style="margin:.3rem 0 0 1.1rem">' + rows.join("") + "</ul>" : "") + b + '<p class="muted" style="margin:.4rem 0 0"><a href="#/errors">📚 Error library</a> · <a href="#/rewrite">✍️ Rewrite from memory</a> · <a href="#/relight">🔁 Relight a district</a></p></section>';
  }
  var baseHome = VIEWS.home;
  VIEWS.home = function (v, arg) {
    baseHome(v, arg);
    try {
      if (Q("#v10boost", v)) Q("#v10boost", v).remove();
      var h = boostCard(); if (!h) return;
      var anchor = Q("#view .card", v) || v.firstElementChild; if (anchor && anchor.insertAdjacentHTML) anchor.insertAdjacentHTML("afterend", h); else v.insertAdjacentHTML("beforeend", h);
      var nb = $("#bkNow"), lb = $("#bkLater");
      if (nb) nb.onclick = function () { exportNow(); var n = $("#bkNudge"); if (n) n.innerHTML = "<b>✔ Saved.</b> Keep that file somewhere safe."; };
      if (lb) lb.onclick = function () { var d = new Date(); d.setDate(d.getDate() + 3); AK.v10(S()).backup.snooze = d.toISOString().slice(0, 10); C.save(); var n = $("#bkNudge"); if (n) n.remove(); };
    } catch (e) { /* ignore */ }
  };
  window.AK_V10 = { errCode: errCode, coachHtml: coachHtml, noteErr: noteErr, v10: AK.v10, playStory: playStory, staleRegions: staleRegions, dueRewrites: dueRewrites, backupDue: backupDue, ERRS: ERRS };
})();
