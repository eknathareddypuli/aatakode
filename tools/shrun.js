// Runs one shell script in the in-browser shell simulator. stdin: {"script","files","args"}  stdout: {"out","err","code"}
const AK = require("../src/engine.js");
for (const f of ["term_extra.js", "git.js", "play.js", "more.js", "more2.js", "more3.js", "goeval.js", "rusteval.js", "rusteval2.js", "web.js", "awk.js", "shell.js", "cfg.js"]) require("../src/" + f);
let buf = ""; process.stdin.on("data", (d) => (buf += d)); process.stdin.on("end", () => {
  const j = JSON.parse(buf), r = AK.shRun(j.script, { files: j.files || {}, args: j.args || [], stdin: j.stdin || "" });
  process.stdout.write(JSON.stringify({ out: r.out, err: r.err, code: r.code }));
});
