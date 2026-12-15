// stdin {"src","exprs":[...]} -> {"vals":[debug strings or "ERR: ..."]} using the in-browser Rust interpreter
const AK = require("../src/engine.js");
for (const f of ["term_extra.js", "git.js", "play.js", "more.js", "more2.js", "more3.js", "goeval.js", "rusteval.js", "rusteval2.js", "web.js", "awk.js", "shell.js", "cfg.js"]) require("../src/" + f);
let buf = ""; process.stdin.on("data", (d) => (buf += d)); process.stdin.on("end", () => {
  const j = JSON.parse(buf);
  const vals = j.exprs.map((e) => { const r = AK.rustGrade(j.src, [{ kind: "rust-call", label: "x", expr: e, expect: "\u0000" }])[0]; return r.got === undefined ? "ERR: " + (r.err || "?") : r.got; });
  process.stdout.write(JSON.stringify({ vals }));
});
