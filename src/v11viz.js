/* AataKode v11 visual lab: call stack visualiser, memory boxes, data-structure playground.
   Presets come with recorded traces (work offline); "your own code" uses the Python engine's trace. Animations use
   transform and opacity only and are instant under reduced motion / Lite mode. */
(function () {
  "use strict";
  var C = window.AK_CORE, UI = window.AK_UI;
  if (!C || !UI) return;
  var $ = C.$, $$ = C.$$, esc = C.esc, DATA = C.DATA, VIEWS = C.VIEWS, root = document.documentElement;
  var Q = function (s, r) { return (r || document).querySelector(s); };
  function calm() { var s = C.state().settings || {}; return C.reducedMotion() || s.lite || root.classList.contains("zen"); }
  var timers = [];
  function later(fn, ms) { if (calm()) { fn(); return; } var t = setTimeout(fn, ms); timers.push(t); }
  function clearTimers() { timers.forEach(clearTimeout); timers = []; }
  window.addEventListener("hashchange", clearTimers);

  /* ------------------------------------------------------------ shared player */
  function player(v, cfg) {
    /* cfg: {title, lead, presets:[{id,title,note,code,steps,out}], toSteps(res)->{steps,out}, draw(step,prev,ctx)->html, own:true|false, mode} */
    var cur = cfg.presets[0], steps = cur.steps, out = cur.out || "", i = 0, timer = null, own = false;
    v.innerHTML = '<h2>' + cfg.title + '</h2><p class="muted">' + cfg.lead + '</p><div class="row vizpick" role="tablist" aria-label="Examples">' +
      cfg.presets.map(function (p) { return '<button class="btn small" role="tab" data-p="' + esc(p.id) + '">' + esc(p.title) + "</button>"; }).join("") + '<button class="btn small" role="tab" data-p="__own">✏️ Your own code</button></div>' +
      '<p class="muted" id="vzNote"></p><div id="vzOwn" hidden class="card"><textarea id="vzCode" class="cpcode mono" rows="8" spellcheck="false" aria-label="Your Python code"></textarea><div class="row" style="margin-top:.4rem"><button class="btn primary" id="vzRun">▶ Trace it</button><span class="muted" id="vzMsg"></span></div></div>' +
      '<div class="vizgrid"><div class="card"><div class="vizcode mono" id="vzSrc" aria-label="Code"></div><div class="row vizctl"><button class="btn small" id="vzPrev" aria-label="Previous step">◀</button><button class="btn small" id="vzPlay">▶ Play</button><button class="btn small" id="vzNext" aria-label="Next step">▶|</button><input type="range" id="vzRange" min="0" max="0" value="0" aria-label="Step"><span class="mono" id="vzLbl"></span></div><div class="out mono" id="vzOut" aria-label="Program output" style="min-height:2.2rem"></div></div>' +
      '<div class="card"><div id="vzPane" aria-live="polite"></div></div></div><p class="muted"><a href="#/gym">← Interview Gym</a></p>';
    function load(p) {
      cur = p; steps = p.steps; out = p.out || ""; i = 0; stop(); $("#vzNote").textContent = p.note || "";
      $("#vzSrc").innerHTML = p.code.replace(/\n$/, "").split("\n").map(function (l, k) { return '<div class="vl" data-l="' + (k + 1) + '"><span class="ln">' + (k + 1) + "</span>" + esc(l || " ") + "</div>"; }).join("");
      $("#vzRange").max = Math.max(0, steps.length - 1); draw(null);
    }
    function draw(prev) {
      var s = steps[i]; if (!s) { $("#vzPane").innerHTML = '<p class="muted">Nothing ran.</p>'; return; }
      $("#vzLbl").textContent = "step " + (i + 1) + "/" + steps.length; $("#vzRange").value = i;
      $$(".vl", v).forEach(function (d) { d.classList.toggle("cur", Number(d.dataset.l) === s.l); });
      var c = Q(".vl.cur", v); if (c && c.scrollIntoView) { try { c.scrollIntoView({ block: "nearest" }); } catch (e) { /* ignore */ } }
      $("#vzOut").textContent = (out || "").slice(0, s.o) || "(no output yet)";
      $("#vzPane").innerHTML = cfg.draw(s, prev, { i: i, steps: steps });
    }
    function go(n) { var p = steps[i]; i = Math.max(0, Math.min(steps.length - 1, n)); draw(p); }
    function stop() { if (timer) { clearInterval(timer); timer = null; var b = $("#vzPlay"); if (b) b.textContent = "▶ Play"; } }
    $("#vzPrev").onclick = function () { stop(); go(i - 1); };
    $("#vzNext").onclick = function () { stop(); go(i + 1); };
    $("#vzRange").oninput = function (e) { stop(); go(Number(e.target.value)); };
    $("#vzPlay").onclick = function () { if (timer) { stop(); return; } if (i >= steps.length - 1) i = 0; $("#vzPlay").textContent = "⏸ Pause"; timer = setInterval(function () { if (i >= steps.length - 1) { stop(); return; } go(i + 1); }, calm() ? 400 : 800); timers.push(timer); };
    $$(".vizpick [data-p]", v).forEach(function (b) {
      b.onclick = function () {
        $$(".vizpick [data-p]", v).forEach(function (x) { x.setAttribute("aria-selected", x === b ? "true" : "false"); });
        if (b.dataset.p === "__own") { own = true; $("#vzOwn").hidden = false; if (!$("#vzCode").value) $("#vzCode").value = cur.code; $("#vzNote").textContent = "Write a small program (it can call functions). The trace shows up to 500 steps."; return; }
        own = false; $("#vzOwn").hidden = true; load(cfg.presets.filter(function (p) { return p.id === b.dataset.p; })[0]);
      };
    });
    $("#vzRun").onclick = async function () {
      var msg = $("#vzMsg"); msg.textContent = "Running…"; var api; try { api = await C.ensurePy(); } catch (e) { msg.textContent = C.PY_OFFLINE; return; }
      var code = $("#vzCode").value, r = api.run(code, [], 2);
      if (r.err && !r.steps.length) { var f = AK.friendlyError(r.err); msg.textContent = f.title + (f.line ? " on line " + f.line : "") + ": " + f.hint; return; }
      var t = cfg.toSteps(r); msg.textContent = r.err ? "Stopped with " + r.err.type + " (steps up to there are shown)." : t.steps.length >= 500 ? "Showing the first 500 steps." : "";
      load({ id: "own", title: "own", note: "Your code", code: code, steps: t.steps, out: r.out });
    };
    $$(".vizpick [data-p]", v)[0].setAttribute("aria-selected", "true"); load(cur);
    return { load: load };
  }
  var AK = window.AK;
  function pick(arg, list) { var p = list.filter(function (x) { return x.id === arg; })[0]; return p ? [p].concat(list.filter(function (x) { return x !== p; })) : list; }

  /* ------------------------------------------------------------ call stack */
  function argText(f) { var ks = Object.keys(f.v || {}); return f.n + (f.n === "main" ? "" : "(" + ks.slice(0, 3).map(function (k) { return k + "=" + f.v[k]; }).join(", ") + (ks.length > 3 ? ", …" : "") + ")"); }
  function toStackSteps(r) { return { steps: (r.steps || []).map(function (s) { var o = { l: s.line, f: (s.frames || []).map(function (f) { return { n: f.name, l: f.line, v: f.vars }; }), o: s.out }; if (s.ret != null) o.r = s.ret; return o; }) }; }
  VIEWS.stack = function (v, arg) {
    clearTimers(); var pre = (DATA.viz && DATA.viz.stack) || [];
    if (!pre.length) { v.innerHTML = '<h2>Call stack</h2><p class="muted">Preset traces are missing from this build.</p>'; return; }
    var calls = 0, maxd = 0;
    player(v, {
      title: "📚 Call stack visualiser", lead: "Every function call puts a frame on the stack. A frame is the function's own notebook: its inputs and variables. Step through and watch frames pile up, then pop as functions return.",
      presets: pick(arg, pre), toSteps: toStackSteps,
      draw: function (s, prev, ctx) {
        var depth = s.f.length, pd = prev ? prev.f.length : 0, started = 0, k, steps = ctx.steps;
        calls = 0; maxd = 0; for (k = 0; k <= ctx.i; k++) { var d = steps[k].f.length; maxd = Math.max(maxd, d); if (k === 0 || d > steps[k - 1].f.length || (d === steps[k - 1].f.length && steps[k].f[d - 1] && steps[k - 1].f[d - 1] && steps[k].f[d - 1].n !== steps[k - 1].f[d - 1].n)) calls++; }
        void started; void pd;
        var frames = s.f.slice().reverse().map(function (f, idx) {
          var isTop = idx === 0, entered = !calm() && prev && (s.f.length > prev.f.length) && isTop, vars = Object.keys(f.v || {});
          return '<div class="frame' + (isTop ? " top" : "") + (entered ? " enter" : "") + (s.r != null && isTop ? " returning" : "") + '"><div class="fh"><b>' + esc(argText(f)) + '</b><span class="muted">line ' + f.l + "</span></div>" +
            (vars.length ? '<div class="fv mono">' + vars.map(function (k2) { return esc(k2) + " = " + esc(f.v[k2]); }).join("<br>") + "</div>" : '<div class="fv muted">no variables yet</div>') + (s.r != null && isTop ? '<div class="fret">returns ' + esc(s.r) + "</div>" : "") + "</div>";
        }).join("");
        var desc = "Step " + (ctx.i + 1) + ". Line " + s.l + ". Stack, bottom to top: " + s.f.map(function (f) { return f.n; }).join(", ") + (s.r != null ? ". Returning " + s.r : "") + ".";
        return '<div class="row spread"><b>The stack</b><span class="chip">depth ' + depth + '</span><span class="chip">calls so far ' + calls + '</span><span class="chip">deepest ' + maxd + '</span></div><div class="stackcol" role="list">' + (frames || '<p class="muted">(empty)</p>') + '</div><p class="sr">' + esc(desc) + '</p><p class="muted" style="font-size:.85rem">Newest frame on top. When a function returns, its frame is thrown away and the one below carries on.</p>';
      }
    });
  };

  /* ------------------------------------------------------------ memory boxes */
  function toMemSteps(r) {
    var ids = {}, n = function (i) { if (!ids[i]) ids[i] = Object.keys(ids).length + 1; return ids[i]; };
    return { steps: (r.steps || []).map(function (s) { var o = { l: s.line, o: s.out, f: (s.frames || []).map(function (f) { var rr = {}; Object.keys(f.refs || {}).forEach(function (k) { var x = f.refs[k]; rr[k] = { k: x.k, i: n(x.i), r: x.r }; }); return { n: f.name, l: f.line, r: rr }; }) }; if (s.ret != null) o.r = s.ret; return o; }) };
  }
  var MUT = { list: 1, dict: 1, set: 1, obj: 1 };
  VIEWS.memory = function (v, arg) {
    clearTimers(); var pre = (DATA.viz && DATA.viz.memory) || [];
    if (!pre.length) { v.innerHTML = '<h2>Memory boxes</h2><p class="muted">Preset traces are missing from this build.</p>'; return; }
    player(v, {
      title: "🧠 Memory boxes", lead: "A variable is a name tag. Numbers and text sit in the tag's box. Lists, dictionaries and sets live elsewhere, and the name just points to them. Two names with the same colour point at the same object.",
      presets: pick(arg, pre), toSteps: toMemSteps,
      draw: function (s, prev) {
        var objs = {}, order = [];
        var groups = s.f.map(function (f) {
          var rows = Object.keys(f.r || {}).map(function (name) {
            var x = f.r[name], mut = !!MUT[x.k];
            if (mut) { if (!objs[x.i]) { objs[x.i] = { id: x.i, k: x.k, r: x.r, names: [] }; order.push(x.i); } objs[x.i].names.push((f.n === "main" ? "" : f.n + ".") + name); }
            return '<li class="vbox"><span class="vname mono">' + esc(name) + '</span><span class="vval' + (mut ? " ptr c" + ((x.i - 1) % 6 + 1) : "") + ' mono">' + (mut ? "→ #" + x.i : esc(x.r) + ' <small class="muted">(' + esc(x.k) + ")</small>") + "</span></li>";
          }).join("");
          return '<div class="mgroup"><div class="mgh"><b>' + esc(f.n === "main" ? "main (top level)" : f.n + "()") + "</b></div><ul class=\"vlist\">" + (rows || '<li class="muted">no variables yet</li>') + "</ul></div>";
        }).join("");
        var prevR = {}; if (prev) prev.f.forEach(function (f) { Object.keys(f.r || {}).forEach(function (k) { var x = f.r[k]; prevR[x.i] = x.r; }); });
        var cards = order.map(function (id) {
          var o = objs[id], changed = prev && prevR[id] != null && prevR[id] !== o.r && !calm(), shared = o.names.length > 1;
          return '<div class="mobj c' + ((id - 1) % 6 + 1) + (shared ? " shared" : "") + (changed ? " flash" : "") + '"><div class="moh"><b>#' + id + "</b> " + esc(o.k) + (shared ? ' <span class="chip">' + o.names.length + " names, one object</span>" : "") + '</div><div class="mono mor">' + esc(o.r) + '</div><div class="muted" style="font-size:.82rem">pointed to by ' + esc(o.names.join(", ")) + "</div></div>";
        }).join("");
        return '<div class="memgrid"><div><b>Names (variables)</b>' + groups + '</div><div><b>Objects in memory</b>' + (cards || '<p class="muted">No lists, dictionaries or sets yet. Numbers and text sit inside their name tag.</p>') + "</div></div>" + '<p class="muted" style="font-size:.85rem">The # numbers are just labels for this lesson. Python does keep an identity for every object.</p>';
      }
    });
  };

  /* ------------------------------------------------------------ data structure playground */
  var TABS = [["stack", "🥞 Stack"], ["queue", "🚶 Queue"], ["linked", "🔗 Linked list"], ["hash", "🗂️ Hash map"], ["bst", "🌳 Search tree"]];
  VIEWS.ds = function (v, arg) {
    clearTimers(); var which = TABS.some(function (t) { return t[0] === arg; }) ? arg : "stack";
    v.innerHTML = '<h2>🧱 Data-structure playground</h2><p class="muted">Add, remove and search, and watch what happens inside. Each move tells you what it costs.</p><div class="row vizpick" role="tablist">' + TABS.map(function (t) { return '<a class="btn small" role="tab" aria-selected="' + (t[0] === which) + '" href="#/ds/' + t[0] + '">' + t[1] + "</a>"; }).join("") + '</div>' +
      '<div class="card dscard"><div class="row dsin"><label>Value <input id="dsVal" size="9" maxlength="8" autocomplete="off" aria-label="Value to use"></label><span id="dsBtns" class="row"></span></div><div id="dsStage" class="dsstage" aria-live="polite"></div><p id="dsCost" class="muted" role="status"></p><div class="dslog mono" id="dsLog" aria-label="What happened" aria-live="polite"></div></div><p class="muted"><a href="#/gym">← Interview Gym</a></p>';
    var log = [], val = function () { return ($("#dsVal").value || "").trim(); };
    function say(py, cost) { log.unshift(py); log = log.slice(0, 6); $("#dsLog").innerHTML = log.map(function (l) { return "<div>" + esc(l) + "</div>"; }).join(""); $("#dsCost").textContent = cost || ""; }
    function btns(list) { $("#dsBtns").innerHTML = list.map(function (b) { return '<button class="btn small' + (b[2] ? " " + b[2] : "") + '" data-a="' + b[0] + '">' + esc(b[1]) + "</button>"; }).join(""); return function (act) { $$("#dsBtns [data-a]").forEach(function (b) { b.onclick = function () { act(b.dataset.a); $("#dsVal").focus(); }; }); }; }
    var stage = $("#dsStage");
    function box(t, cls) { return '<div class="dsbox ' + (cls || "") + '">' + esc(t) + "</div>"; }

    if (which === "stack") {
      var st = ["Aata", "Kode"];
      var draw = function (fresh, ghost) { stage.innerHTML = '<div class="dscol">' + (ghost ? box(ghost, "top going") : "") + (st.length ? st.slice().reverse().map(function (x, k) { return box(x, (k === 0 && !ghost ? "top " : "") + (k === 0 && fresh ? "pop-in" : "")) + (k === 0 && !ghost ? '<span class="tag">top</span>' : ""); }).join("") : (ghost ? "" : '<p class="muted">(empty stack)</p>')) + "</div>"; };
      draw(); btns([["push", "Push", "primary"], ["pop", "Pop"], ["peek", "Peek"]])(function (a) {
        if (a === "push") { var x = val(); if (!x) { say("# type a value first", ""); return; } if (st.length >= 8) { say("# the stack is full for this demo", ""); return; } st.push(x); draw(true); say("stack.append(" + JSON.stringify(x) + ")", "Push is O(1): it only touches the top."); }
        else if (a === "pop") { if (!st.length) { say("stack.pop()  # IndexError: pop from empty list", "Popping an empty stack is an error. Check first."); return; } var t = st.pop(); draw(false, t); later(function () { draw(); }, 220); say("stack.pop()  # " + JSON.stringify(t), "Pop is O(1): last in, first out."); }
        else say(st.length ? "stack[-1]  # " + JSON.stringify(st[st.length - 1]) : "stack[-1]  # IndexError", "Peek looks at the top without removing it. O(1).");
      });
    }
    if (which === "queue") {
      var q = ["Chilaka", "Aata"];
      var drawQ = function (fresh) { stage.innerHTML = '<div class="dsrow">' + (q.length ? q.map(function (x, k) { return '<div class="qitem">' + box(x, (k === q.length - 1 && fresh ? "pop-in" : "")) + (k === 0 ? '<span class="tag">front</span>' : k === q.length - 1 ? '<span class="tag">back</span>' : "") + "</div>"; }).join('<span class="arrow" aria-hidden="true">→</span>') : '<p class="muted">(empty queue)</p>') + "</div>"; };
      drawQ(); btns([["enq", "Enqueue", "primary"], ["deq", "Dequeue"]])(function (a) {
        if (a === "enq") { var x = val(); if (!x) { say("# type a value first", ""); return; } if (q.length >= 7) { say("# the queue is full for this demo", ""); return; } q.push(x); drawQ(true); say("queue.append(" + JSON.stringify(x) + ")  # collections.deque", "Join at the back: O(1)."); }
        else { if (!q.length) { say("queue.popleft()  # IndexError: pop from an empty deque", "Nothing to serve."); return; } var f = q.shift(); drawQ(); say("queue.popleft()  # " + JSON.stringify(f), "Leave from the front: O(1) with a deque. With a plain list, pop(0) is O(n) because every item shifts."); }
      });
    }
    if (which === "linked") {
      var ll = ["3", "7", "9"];
      var drawL = function (hi, note) { stage.innerHTML = '<div class="dsrow">' + (ll.length ? ll.map(function (x, k) { return '<div class="lnode' + (hi === k ? " hot" : "") + '"><span class="lval">' + esc(x) + '</span><span class="lnext">' + (k === ll.length - 1 ? "None" : "●") + "</span>" + (k === 0 ? '<span class="tag">head</span>' : "") + "</div>"; }).join('<span class="arrow" aria-hidden="true">→</span>') : '<p class="muted">(empty list: head is None)</p>') + "</div>" + (note ? '<p class="muted">' + esc(note) + "</p>" : ""); };
      function walk(target, onDone) { var k = 0, steps = 0; (function tick() { drawL(k, "Visiting node " + (k + 1) + " of " + ll.length); steps = k + 1; if (ll[k] === target || k >= ll.length - 1) { later(function () { onDone(ll[k] === target ? k : -1, steps); }, 250); return; } k++; later(tick, 350); })(); }
      drawL(); btns([["head", "Add at head", "primary"], ["tail", "Add at tail"], ["find", "Find"], ["del", "Delete"]])(function (a) {
        var x = val(); if (!x) { say("# type a value first", ""); return; } if (ll.length >= 7 && (a === "head" || a === "tail")) { say("# the list is full for this demo", ""); return; }
        if (a === "head") { ll.unshift(x); drawL(0); say("head = Node(" + JSON.stringify(x) + ", head)", "Add at head is O(1): one new node, one pointer changed."); }
        else if (a === "tail") { if (!ll.length) { ll.push(x); drawL(0); say("head = Node(" + JSON.stringify(x) + ")", "Empty list: the new node is the head."); return; } walk(null, function (k, steps) { ll.push(x); drawL(ll.length - 1); say("walk to the last node, then last.next = Node(" + JSON.stringify(x) + ")", "Add at tail is O(n): you walked " + steps + " node(s) to find the end. (Keep a tail pointer to make it O(1).)"); }); }
        else if (a === "find") { if (!ll.length) { say("# the list is empty", ""); return; } walk(x, function (k, steps) { drawL(k >= 0 ? k : undefined, k >= 0 ? "Found at position " + k : "Not found"); say("node = head; while node and node.val != " + JSON.stringify(x) + ": node = node.next", "Find is O(n): " + steps + " node(s) visited."); }); }
        else { var at = ll.indexOf(x); if (at < 0) { say("# " + JSON.stringify(x) + " is not in the list", ""); return; } ll.splice(at, 1); drawL(); say("previous.next = node.next  # skip over the deleted node", "Deleting is O(1) once you hold the previous node. Finding it first was O(n)."); }
      });
    }
    if (which === "hash") {
      var B = 8, bk = []; for (var z = 0; z < B; z++) bk.push([]);
      var hash = function (s) { var h = 0; for (var k = 0; k < s.length; k++) h += s.charCodeAt(k); return h % B; };
      ["mango", "ghee"].forEach(function (w) { bk[hash(w)].push([w, 1]); });
      var drawH = function (hi) { var n = bk.reduce(function (a, b) { return a + b.length; }, 0); stage.innerHTML = '<div class="hbuckets">' + bk.map(function (b, k) { return '<div class="hb' + (hi === k ? " hot" : "") + '"><span class="hi mono">' + k + '</span><span class="hch">' + (b.length ? b.map(function (e) { return '<span class="hent">' + esc(e[0]) + ":" + e[1] + "</span>"; }).join("") : '<span class="muted">empty</span>') + "</span></div>"; }).join("") + '</div><p class="muted">items ' + n + " / buckets " + B + " · load factor " + (n / B).toFixed(2) + "</p>"; };
      drawH(); btns([["add", "Add / count", "primary"], ["get", "Look up"], ["del", "Remove"]])(function (a) {
        var x = val(); if (!x) { say("# type a word first", ""); return; } var h = hash(x), calc = "hash(" + JSON.stringify(x) + ") = sum of letter codes % " + B + " = " + h;
        var ent = bk[h].filter(function (e) { return e[0] === x; })[0];
        if (a === "add") { if (ent) ent[1]++; else { if (bk.reduce(function (s, b) { return s + b.length; }, 0) >= 14) { say("# table is full for this demo", ""); return; } bk[h].push([x, 1]); } drawH(h); say(calc + "\ncounts[" + JSON.stringify(x) + "] = counts.get(" + JSON.stringify(x) + ", 0) + 1", bk[h].length > 1 ? "Collision: another word is already in bucket " + h + ", so they share a chain. Long chains slow lookups." : "Average O(1): jump straight to bucket " + h + "."); }
        else if (a === "get") { drawH(h); say(calc + "\ncounts.get(" + JSON.stringify(x) + ")  # " + (ent ? ent[1] : "None"), ent ? "Found after checking " + (bk[h].indexOf(ent) + 1) + " item(s) in the bucket." : "Not found: only bucket " + h + " was checked, not the whole table."); }
        else { if (!ent) { say("# " + JSON.stringify(x) + " is not in the map", ""); return; } bk[h].splice(bk[h].indexOf(ent), 1); drawH(h); say(calc + "\ndel counts[" + JSON.stringify(x) + "]", "Average O(1)."); }
      });
      $("#dsLog").insertAdjacentHTML("beforebegin", "");
    }
    if (which === "bst") {
      var root0 = null, nodes = 0;
      function ins(n, x) { if (!n) { nodes++; return { v: x, l: null, r: null }; } if (x < n.v) n.l = ins(n.l, x); else if (x > n.v) n.r = ins(n.r, x); return n; }
      [50, 30, 70, 20, 40].forEach(function (x) { root0 = ins(root0, x); });
      function layout(n, d, acc) { if (!n) return; layout(n.l, d + 1, acc); n.x = acc.k++; n.y = d; acc.list.push(n); layout(n.r, d + 1, acc); }
      var drawT = function (path, note) {
        var acc = { k: 0, list: [] }; layout(root0, 0, acc); var maxd = acc.list.reduce(function (m, n) { return Math.max(m, n.y); }, 0), W = Math.max(1, acc.k) * 52 + 20, Hh = (maxd + 1) * 62 + 20, svg = "";
        acc.list.forEach(function (n) { [n.l, n.r].forEach(function (c) { if (c) svg += '<line x1="' + (n.x * 52 + 36) + '" y1="' + (n.y * 62 + 30) + '" x2="' + (c.x * 52 + 36) + '" y2="' + (c.y * 62 + 30) + '" stroke="var(--line)" stroke-width="2"/>'; }); });
        acc.list.forEach(function (n) { var on = path && path.indexOf(n.v) >= 0; svg += '<g><circle cx="' + (n.x * 52 + 36) + '" cy="' + (n.y * 62 + 30) + '" r="20" fill="' + (on ? "var(--gold)" : "var(--panel2)") + '" stroke="var(--line)" stroke-width="2"/><text x="' + (n.x * 52 + 36) + '" y="' + (n.y * 62 + 35) + '" text-anchor="middle" font-size="14" font-weight="700" fill="' + (on ? "var(--on-gold)" : "var(--ink)") + '">' + n.v + "</text></g>"; });
        stage.innerHTML = '<div class="treewrap"><svg viewBox="0 0 ' + W + " " + Hh + '" width="' + W + '" height="' + Hh + '" role="img" aria-label="Binary search tree with ' + acc.list.length + ' values">' + svg + "</svg></div>" + (note ? '<p class="muted">' + esc(note) + "</p>" : "");
      };
      var inorder = function (n, a) { if (n) { inorder(n.l, a); a.push(n.v); inorder(n.r, a); } return a; };
      drawT(); btns([["ins", "Insert", "primary"], ["find", "Search"], ["min", "Smallest"], ["max", "Largest"], ["ord", "In order"]])(function (a) {
        var x = Number(val()); if ((a === "ins" || a === "find") && (val() === "" || isNaN(x))) { say("# type a number first", ""); return; }
        if (a === "ins") { if (nodes >= 14) { say("# the tree is full for this demo", ""); return; } var before = nodes; root0 = ins(root0, x); var p = [], n = root0; while (n && n.v !== x) { p.push(n.v); n = x < n.v ? n.l : n.r; } p.push(x); drawT(p, nodes === before ? "Already in the tree: no duplicates." : "Walked " + (p.length - 1) + " step(s) down, then added the new leaf."); say("tree.insert(" + x + ")", "Insert is O(log n) in a balanced tree, but O(n) if values arrive already sorted (the tree becomes a line)."); }
        else if (a === "find") { var path = [], m = root0; while (m) { path.push(m.v); if (m.v === x) break; m = x < m.v ? m.l : m.r; } drawT(path, path[path.length - 1] === x ? "Found after " + path.length + " comparison(s)." : "Not found after " + path.length + " comparison(s)."); say("tree.search(" + x + ")", "Each comparison discards a whole side of the tree: O(log n) when balanced."); }
        else if (a === "min") { var p2 = [], mm = root0; while (mm) { p2.push(mm.v); mm = mm.l; } drawT(p2, "Keep going left: the smallest is " + p2[p2.length - 1] + "."); say("go left until there is no left child", "O(height)."); }
        else if (a === "max") { var p3 = [], m3 = root0; while (m3) { p3.push(m3.v); m3 = m3.r; } drawT(p3, "Keep going right: the largest is " + p3[p3.length - 1] + "."); say("go right until there is no right child", "O(height)."); }
        else { var o = inorder(root0, []); drawT(null, "In-order visit (left, node, right) gives sorted order: " + o.join(", ")); say("inorder(tree)  # " + JSON.stringify(o), "Visiting every node is O(n). A search tree gives you sorted output for free."); }
      });
    }
    say("# ready", "");
  };
})();
