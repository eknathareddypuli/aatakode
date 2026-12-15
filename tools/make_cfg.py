#!/usr/bin/env python3
"""Generates the JSON and YAML config missions (v15, type "cfg").
Grading is declarative (see src/cfg.js); tests/verify.mjs proves every solution passes and every starter fails.
Run: python3 tools/make_cfg.py   (rewrites missions/cfg-*/ and the cfg regions in regions.json)"""
import json, os, shutil
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
MISSIONS = os.path.join(ROOT, "missions")
OUT, REGIONS = {}, []
SOC = ["What does the parser expect to see next at the place it complains about?", "Is every key, string and bracket opened and closed the way the format requires?", "Which check failed, and which line does it point at?"]

def region(rid, title, blurb, icon, place, story):
    REGIONS.append(dict(id=rid, track="automation", title=title, blurb=blurb, icon=icon, place=place, story=story, extra=True)); OUT[rid] = []

def P(path, eq, hidden=False, label=None): return dict(kind="path", path=path, equals=eq, label=label or (path + " is " + json.dumps(eq)), **({"hidden": True} if hidden else {}))
def T(path, is_, hidden=False): return dict(kind="type", path=path, is_=is_, label=path + " is a " + is_) if False else dict(kind="type", path=path, **{"is": is_}, label=path + " is a " + is_, **({"hidden": True} if hidden else {}))
def H(path, keys, label=None): return dict(kind="has", path=path, keys=keys, label=label or ((path or "the document") + " has " + ", ".join(keys)))
def A(path, label=None): return dict(kind="absent", path=path, label=label or (path + " is not there"))
def LEN(path, **kw): return dict(kind="len", path=path, label=path + " has the right size", **kw)
def MATCH(path, rx, label=None): return dict(kind="match", path=path, regex=rx, label=label or (path + " looks right"))
def EACH(path, label, **kw): return dict(kind="each", path=path, label=label, **kw)
def OK(): return dict(kind="parses", label="The document parses")
def SRC(pat, label, absent=False): return dict(kind="source", pattern=pat, label=label, **({"absent": True} if absent else {}))

def add(rid, slug, title, story, goal, lang, starter, solution, tests, h1, h2, xp=25, requires=None, skills=None):
    OUT[rid].append(dict(id=slug, region=rid, order=len(OUT[rid]) + 1, title=title, story=story, goal=goal, type="cfg", lang=lang,
        starter=starter, tests=[OK()] + tests, hints=[h1, h2, solution], socratic=SOC,
        explain="In one sentence: which mistake would you spot fastest next time?", xp=xp, skills=(skills or []) + ["config", lang],
        requires=requires or [], solution=solution))

# ============================================================ JSON
region("cfg-json", "JSON, Strictly", "JSON looks easy and is strict. Fix it, write it, read it.", "🧾", "The Strict Registry", "Machines read JSON, and machines do not forgive a stray comma. Learn what they expect.")
R = "cfg-json"
add(R, "j-01-commas", "Commas and Quotes", "A teammate pasted a config from a JavaScript file.", "Make this valid JSON with name Asha and age 30. Keys and text need double quotes, and the last item has no comma.", "json",
    "{'name': 'Asha', \"age\": 30,}\n", "{\"name\": \"Asha\", \"age\": 30}\n", [P("name", "Asha"), P("age", 30), dict(kind="only", path="", keys=["name", "age"], label="exactly the keys name and age")],
    "JSON only allows double quotes, never single quotes.", "No comma is allowed after the last item.", 15)
add(R, "j-02-types", "Six Value Types", "Every value in JSON is one of six kinds.", "Write an object: name (text \"Ravi\"), age (number 28), student (true or false: false), address (null), scores (a list of numbers 90 and 85), contact (an object with email \"ravi@example.com\").", "json",
    "{}\n", "{\"name\": \"Ravi\", \"age\": 28, \"student\": false, \"address\": null, \"scores\": [90, 85], \"contact\": {\"email\": \"ravi@example.com\"}}\n",
    [T("name", "string"), T("age", "number"), T("student", "boolean"), T("address", "null"), T("scores", "array"), P("scores", [90, 85]), T("contact", "object"), P("contact.email", "ravi@example.com")],
    "true, false and null are written without quotes.", "A list uses [ ] and an object uses { }.", 20, [])
add(R, "j-03-nested", "Nested Objects", "An address belongs inside the user.", "Write {user: {name: \"Meena\", address: {city: \"Pune\", zip: \"411001\"}, roles: [\"admin\", \"dev\"]}}. The zip is text, not a number.", "json",
    "{\n  \"user\": {\n    \"name\": \"Meena\",\n    \"address\": \"Pune\"\n  }\n}\n",
    "{\"user\": {\"name\": \"Meena\", \"address\": {\"city\": \"Pune\", \"zip\": \"411001\"}, \"roles\": [\"admin\", \"dev\"]}}\n",
    [P("user.address.city", "Pune"), P("user.address.zip", "411001"), T("user.address.zip", "string"), P("user.roles", ["admin", "dev"]), P("user.name", "Meena", True)],
    "address must become an object, with its own braces.", "The zip needs double quotes so it stays text.", 20, ["j-02-types"])
add(R, "j-04-comments", "No Comments Allowed", "JSON has no comments and no unquoted keys.", "Make this valid JSON with the same data (port 8080, debug true, host localhost).", "json",
    "{\n  // server settings\n  port: 8080,\n  debug: true,\n  \"host\": \"localhost\"\n}\n", "{\"port\": 8080, \"debug\": true, \"host\": \"localhost\"}\n",
    [P("port", 8080), P("debug", True), P("host", "localhost"), SRC(r"//", "No comments left", True)],
    "Delete the comment line. JSON cannot hold one.", "Every key needs double quotes, including port and debug.", 20, ["j-01-commas"])
add(R, "j-05-escapes", "Escaping Text", "Quotes and backslashes inside text need escaping.", "Write {\"quote\": ..., \"path\": ...} where quote is He said \"hi\" and path is C:\\temp (one backslash in the real text).", "json",
    "{\n  \"quote\": \"He said hi\",\n  \"path\": \"C:temp\"\n}\n", "{\"quote\": \"He said \\\"hi\\\"\", \"path\": \"C:\\\\temp\"}\n",
    [P("quote", "He said \"hi\""), P("path", "C:\\temp")],
    "Put a backslash before an inner double quote: \\\"", "A real backslash is written as two: \\\\", 20, ["j-02-types"])
add(R, "j-06-missing-commas", "Find the Missing Commas", "A list of three users, with commas missing.", "Fix the document so it holds three users, each with id and name.", "json",
    "[\n  {\"id\": 1, \"name\": \"A\"}\n  {\"id\": 2 \"name\": \"B\"},\n  {\"id\": 3, \"name\": \"C\"}\n]\n", "[{\"id\": 1, \"name\": \"A\"}, {\"id\": 2, \"name\": \"B\"}, {\"id\": 3, \"name\": \"C\"}]\n",
    [LEN("", eq=3), EACH("", "every user has an id and a name", has=["id", "name"]), P("[1].name", "B", True)],
    "Items in a list are separated by commas, and so are pairs in an object.", "Two places need a comma: after the first object, and between id and name of the second.", 20, ["j-01-commas"])
add(R, "j-07-package", "A package.json", "A real file every JavaScript project has.", "Fix package.json: version must be text \"1.0.0\", private must be a real boolean true, scripts needs a test command, and dependencies must be an object.", "json",
    "{\n  \"name\": \"demo\",\n  \"version\": 1.0,\n  \"private\": \"true\",\n  \"scripts\": {},\n  \"dependencies\": []\n}\n",
    "{\"name\": \"demo\", \"version\": \"1.0.0\", \"private\": true, \"scripts\": {\"test\": \"node test.js\"}, \"dependencies\": {}}\n",
    [T("version", "string"), MATCH("version", r"^\d+\.\d+\.\d+$"), P("private", True), T("scripts.test", "string"), T("dependencies", "object")],
    "A version like 1.0.0 is text, so it needs quotes.", "[] is a list. A dependencies map must be {}.", 25, ["j-03-nested"])
add(R, "j-08-numbers", "Numbers Are Not Text", "A shop sends its prices as text, which breaks the math.", "Fix the order: price must be the number 9.99, quantity the integer 3, and paid the boolean true.", "json",
    "{\"item\": \"tea\", \"price\": \"9.99\", \"quantity\": \"3\", \"paid\": \"true\"}\n", "{\"item\": \"tea\", \"price\": 9.99, \"quantity\": 3, \"paid\": true}\n",
    [P("price", 9.99), T("quantity", "integer"), P("quantity", 3), P("paid", True), P("item", "tea")],
    "Remove the quotes around numbers and booleans.", "9.99 is a number, 3 is an integer, true is a boolean.", 20, ["j-02-types"])
add(R, "j-09-products", "A Product List", "Build the data a shop page needs.", "Write a list of 3 products with different integer ids. Each has a text name and a list of text tags (at least one tag).", "json",
    "[]\n", "[{\"id\": 1, \"name\": \"Tea\", \"tags\": [\"hot\"]}, {\"id\": 2, \"name\": \"Mug\", \"tags\": [\"kitchen\", \"gift\"]}, {\"id\": 3, \"name\": \"Jar\", \"tags\": [\"kitchen\"]}]\n",
    [LEN("", eq=3), EACH("", "each product has id, name and tags", has=["id", "name", "tags"], types={"id": "integer", "name": "string", "tags": "array"}), dict(kind="unique", path="", by="id", label="ids are all different")],
    "A list of objects looks like [{...}, {...}, {...}].", "Give each object id, name and tags.", 25, ["j-06-missing-commas"])
add(R, "j-10-app-config", "A Safe App Config", "Config files get committed. Secrets must not be in them.", "Write app config with port 8080 (number), database {host, port 5432, name} and features {darkMode: true}. Do not include a password key, and give the database url as text starting with postgres://.", "json",
    "{\n  \"port\": \"8080\",\n  \"database\": {\"host\": \"db\", \"password\": \"hunter2\"}\n}\n",
    "{\"port\": 8080, \"database\": {\"host\": \"db\", \"port\": 5432, \"name\": \"app\", \"url\": \"postgres://db:5432/app\"}, \"features\": {\"darkMode\": true}}\n",
    [P("port", 8080), P("database.port", 5432), H("database", ["host", "name", "url"]), MATCH("database.url", r"^postgres://"), P("features.darkMode", True), A("database.password", "no password in the file")],
    "Passwords belong in environment variables, never in a committed file.", "port must be a number, and database needs port, name and url.", 30, ["j-07-package"])

# ============================================================ YAML
region("cfg-yaml", "YAML, Carefully", "Spaces matter, colons matter, quotes matter. Config files for real tools.", "📄", "The Indent Workshop", "YAML runs half the cloud: Docker, Kubernetes, CI. One wrong space changes the meaning.")
R = "cfg-yaml"
add(R, "y-01-keyvalue", "Key and Value", "The smallest YAML file.", "Write four lines: name is AataKode, version is 3 (a number), free is true, price is 0.", "yaml",
    "", "name: AataKode\nversion: 3\nfree: true\nprice: 0\n", [P("name", "AataKode"), P("version", 3), P("free", True), P("price", 0), dict(kind="only", path="", keys=["name", "version", "free", "price"], label="only those four keys")],
    "Each line is key, a colon, a space, then the value.", "true and numbers need no quotes.", 15, [])
add(R, "y-02-indent", "Indentation Is Structure", "The indentation of this database block is broken.", "Fix it: db holds host (localhost) and port (5432) as nested keys, and debug is a separate top-level key.", "yaml",
    "db:\n  host: localhost\n   port: 5432\ndebug: true\n", "db:\n  host: localhost\n  port: 5432\ndebug: true\n",
    [P("db.host", "localhost"), P("db.port", 5432), P("debug", True), A("db.debug", "debug is not inside db")],
    "Siblings must start in exactly the same column.", "Use 2 spaces per level, and never a tab.", 20, ["y-01-keyvalue"])
add(R, "y-03-lists", "Lists", "A list can be written two ways.", "Write fruits as a list of apple, banana, cherry using dashes, and colors as the inline list [red, green].", "yaml",
    "fruits:\ncolors:\n", "fruits:\n  - apple\n  - banana\n  - cherry\ncolors: [red, green]\n", [P("fruits", ["apple", "banana", "cherry"]), P("colors", ["red", "green"])],
    "Block lists put one dash per line, indented under the key.", "Inline lists use square brackets with commas.", 20, ["y-02-indent"])
add(R, "y-04-list-of-maps", "A List of Mappings", "Each server is a small object.", "Write servers: two items, web (port 80, tls false) and api (port 8443, tls true).", "yaml",
    "servers:\n  - name: web\n    port: 80\n  name: api\n    port: 8443\n", "servers:\n  - name: web\n    port: 80\n    tls: false\n  - name: api\n    port: 8443\n    tls: true\n",
    [LEN("servers", eq=2), EACH("servers", "each server has name, port and tls", has=["name", "port", "tls"], types={"name": "string", "port": "integer", "tls": "boolean"}), P("servers[1].port", 8443)],
    "Every item starts with its own dash.", "The keys of one item line up under the first key, after the dash.", 25, ["y-03-lists"])
add(R, "y-05-quotes", "When to Quote", "YAML guesses types. Sometimes it guesses wrong.", "Make version the text \"3.10\" (not the number 3.1), zip the text \"01234\", and note the text Warning: disk full.", "yaml",
    "version: 3.10\nzip: 01234\nnote: Warning: disk full\n", "version: \"3.10\"\nzip: \"01234\"\nnote: \"Warning: disk full\"\n",
    [P("version", "3.10"), P("zip", "01234"), P("note", "Warning: disk full")],
    "Unquoted 3.10 is read as the number 3.1. Quotes keep it as text.", "A value that contains a colon and a space must be quoted too.", 25, ["y-02-indent"])
add(R, "y-06-multiline", "Multi-line Text", "Scripts and descriptions run over several lines.", "Make script a literal block that keeps its line breaks (two lines: echo one, echo two), and summary a folded block that joins its lines with spaces.", "yaml",
    "script: echo one; echo two\nsummary: a long\n  description\n", "script: |\n  echo one\n  echo two\nsummary: >\n  a long\n  description\n",
    [P("script", "echo one\necho two\n"), P("summary", "a long description\n")],
    "A | after the key keeps every line break.", "A > after the key folds the lines into one line.", 25, ["y-05-quotes"])
add(R, "y-07-duplicate", "Duplicate Keys", "The second port silently wins in many tools, and this editor refuses it.", "Remove the duplicate so the file has host localhost, port 9000, and keep the comment.", "yaml",
    "host: localhost\nport: 8000\nport: 9000 # the real one\n", "host: localhost\n# port: 8000 was a leftover\nport: 9000 # the real one\n",
    [P("host", "localhost"), P("port", 9000), SRC(r"# the real one", "The comment is kept")],
    "Each key may appear only once in one mapping.", "Delete the old port line, or turn it into a comment with #.", 20, ["y-02-indent"])
add(R, "y-08-compose", "A Docker Compose File", "The web service needs its port and settings.", "Fix this compose file: web uses image nginx:1.25 and publishes the text \"8080:80\"; db uses image postgres:16 with the environment variable POSTGRES_PASSWORD set to the text \"example\".", "yaml",
    "services:\n  web:\n    image: nginx:1.25\n    ports:\n    - 8080:80\n  db:\n  image: postgres:16\n  environment:\n    POSTGRES_PASSWORD: example\n",
    "services:\n  web:\n    image: nginx:1.25\n    ports:\n      - \"8080:80\"\n  db:\n    image: postgres:16\n    environment:\n      POSTGRES_PASSWORD: example\n",
    [P("services.web.image", "nginx:1.25"), P("services.web.ports", ["8080:80"]), P("services.db.image", "postgres:16"), P("services.db.environment.POSTGRES_PASSWORD", "example")],
    "image and environment belong inside db, so they must be indented deeper than db.", "Keep the ports value in quotes so it stays text.", 30, ["y-04-list-of-maps", "y-05-quotes"])
add(R, "y-09-k8s", "A Kubernetes Deployment", "Kubernetes reads YAML like this every second.", "Write a Deployment named web with 3 replicas, selector app=web, and one container named web with image nginx:1.25 and containerPort 80.", "yaml",
    "apiVersion: apps/v1\nkind: Deployment\n", "apiVersion: apps/v1\nkind: Deployment\nmetadata:\n  name: web\nspec:\n  replicas: 3\n  selector:\n    matchLabels:\n      app: web\n  template:\n    metadata:\n      labels:\n        app: web\n    spec:\n      containers:\n        - name: web\n          image: nginx:1.25\n          ports:\n            - containerPort: 80\n",
    [P("kind", "Deployment"), P("metadata.name", "web"), P("spec.replicas", 3), P("spec.selector.matchLabels.app", "web"), P("spec.template.metadata.labels.app", "web", True, "pod labels match the selector"), P("spec.template.spec.containers[0].image", "nginx:1.25"), P("spec.template.spec.containers[0].ports[0].containerPort", 80)],
    "The shape is metadata, then spec, then template, then spec again, then containers (a list).", "The pod template labels must match the selector's matchLabels.", 40, ["y-08-compose"])
add(R, "y-10-actions", "A CI Workflow", "GitHub Actions workflow with a wrong indent.", "Fix the workflow: job build runs on ubuntu-latest, with steps that use actions/checkout@v4 and then run npm test.", "yaml",
    "name: ci\non: push\njobs:\n  build:\n    runs-on: ubuntu-latest\n    steps:\n    - uses: actions/checkout@v4\n   - run: npm test\n",
    "name: ci\non: push\njobs:\n  build:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v4\n      - run: npm test\n",
    [P("jobs.build.runs-on", "ubuntu-latest"), P("jobs.build.steps[0].uses", "actions/checkout@v4"), P("jobs.build.steps[1].run", "npm test"), LEN("jobs.build.steps", eq=2)],
    "Both dashes must be at the same indent.", "Indent the step list by two spaces under steps.", 30, ["y-08-compose"])
add(R, "y-11-json-to-yaml", "From JSON to YAML", "YAML is a superset of what JSON can say. Rewrite it the YAML way.", "Rewrite {\"app\": {\"name\": \"shop\", \"replicas\": 2, \"env\": [\"dev\", \"prod\"]}} as block-style YAML (no braces, no JSON quotes needed).", "yaml",
    "{\"app\": {\"name\": \"shop\", \"replicas\": 2, \"env\": [\"dev\", \"prod\"]}}\n", "app:\n  name: shop\n  replicas: 2\n  env:\n    - dev\n    - prod\n",
    [P("app.name", "shop"), P("app.replicas", 2), P("app.env", ["dev", "prod"]), SRC(r"[{}]", "No braces left", True)],
    "Each nested object becomes an indented block.", "Lists become lines starting with a dash.", 25, ["y-03-lists"])
add(R, "y-12-yaml-to-json", "From YAML to JSON", "Now the other direction, as strict JSON.", "Rewrite this YAML as JSON: `name: api`, `ports: [80, 443]`, `debug: false`, and `limits:` with `cpu: \"500m\"`.", "json",
    "name: api\n", "{\"name\": \"api\", \"ports\": [80, 443], \"debug\": false, \"limits\": {\"cpu\": \"500m\"}}\n",
    [P("name", "api"), P("ports", [80, 443]), P("debug", False), P("limits.cpu", "500m")],
    "Braces and double quotes everywhere.", "false and numbers stay unquoted, and 500m is quoted text.", 25, ["y-11-json-to-yaml", "j-04-comments"])
add(R, "y-13-alert", "A Prometheus Alert", "Alerting rules are YAML too.", "Write one group named web with one rule: alert HighErrors, expr `rate(errors_total[5m]) > 0.1` (text), for 5m (text), and labels severity page.", "yaml",
    "groups:\n  - name: web\n    rules: []\n", "groups:\n  - name: web\n    rules:\n      - alert: HighErrors\n        expr: \"rate(errors_total[5m]) > 0.1\"\n        for: 5m\n        labels:\n          severity: page\n",
    [P("groups[0].name", "web"), P("groups[0].rules[0].alert", "HighErrors"), P("groups[0].rules[0].expr", "rate(errors_total[5m]) > 0.1"), P("groups[0].rules[0].for", "5m"), P("groups[0].rules[0].labels.severity", "page")],
    "The expression contains brackets, so put the whole thing in quotes.", "rules is a list, so the rule starts with a dash.", 35, ["y-10-actions"])
add(R, "y-14-helm", "Helm Values", "Values files decide how a chart is installed.", "Write values: replicaCount 2 (number), image.repository nginx, image.tag \"1.25\" (text), ingress.enabled false, resources.limits with cpu \"500m\" and memory \"256Mi\" (text).", "yaml",
    "replicaCount: two\nimage:\n  repository: nginx\n  tag: 1.25\n", "replicaCount: 2\nimage:\n  repository: nginx\n  tag: \"1.25\"\ningress:\n  enabled: false\nresources:\n  limits:\n    cpu: \"500m\"\n    memory: \"256Mi\"\n",
    [P("replicaCount", 2), P("image.repository", "nginx"), P("image.tag", "1.25"), P("ingress.enabled", False), P("resources.limits.cpu", "500m"), P("resources.limits.memory", "256Mi")],
    "replicaCount must be a number, not the word two.", "Quote the tag so 1.25 stays text, and add the two missing blocks.", 35, ["y-14-helm"] if False else ["y-09-k8s"])

def main():
    for rid, ms in OUT.items():
        d = os.path.join(MISSIONS, rid)
        if os.path.isdir(d): shutil.rmtree(d)
        os.makedirs(d)
        for m in ms:
            for t in m["tests"]:
                if "is_" in t: t["is"] = t.pop("is_")
            with open(os.path.join(d, m["id"] + ".json"), "w") as f: json.dump(m, f, indent=2, ensure_ascii=False); f.write("\n")
    rp = os.path.join(MISSIONS, "regions.json"); data = json.load(open(rp))
    data["regions"] = [r for r in data["regions"] if not r["id"].startswith("cfg-")] + REGIONS
    with open(rp, "w") as f: json.dump(data, f, indent=2, ensure_ascii=False); f.write("\n")
    print("wrote", sum(len(v) for v in OUT.values()), "missions")
if __name__ == "__main__": main()
