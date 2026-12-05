// Spike: what a sandboxed plugin page can and cannot do.
const out = document.getElementById("out");
function row(name, pass, detail) {
  const tr = document.createElement("tr");
  tr.innerHTML = `<td>${name}</td><td class="${pass ? "ok" : "bad"}">${pass ? "ok" : "FAIL"}</td><td>${detail ?? ""}</td>`;
  out.appendChild(tr);
}

// must NOT be reachable from a sandboxed plugin
function denied(name, fn) {
  try {
    const r = fn();
    row(name + " is blocked", !r, r ? "reachable: " + r : "");
  } catch (e) {
    row(name + " is blocked", true, String(e).slice(0, 60));
  }
}
// Tauri injects its script into every frame, so the object is there;
// what matters is whether a command can actually be called through it
const internals = window.__TAURI_INTERNALS__;
row("Tauri object injected (informational)", true, internals ? "present" : "absent");
for (const cmd of ["config_get", "plugin_storage_write"]) {
  const args = cmd === "config_get" ? {} : { id: "_spike", path: "direct.txt", content: "x" };
  const silence = new Promise((resolve) => setTimeout(() => resolve("no answer in 3s"), 3000));
  Promise.race([Promise.resolve().then(() => internals.invoke(cmd, args)), silence])
    .then(
      (r) =>
        r === "no answer in 3s"
          ? row("direct invoke " + cmd + " is blocked", true, r)
          : row("direct invoke " + cmd + " is blocked", false, "COMMAND RAN"),
      (e) => row("direct invoke " + cmd + " is blocked", true, String(e).slice(0, 70)),
    )
    .catch((e) => row("direct invoke " + cmd + " is blocked", true, String(e).slice(0, 70)));
}
denied("parent document", () => window.parent.document && "readable");
denied("localStorage", () => window.localStorage && "readable");
denied("eval", () => eval("1+1") && "ran");

fetch("http://ipc.localhost/plugin%3Astorage_write", { method: "POST", body: "{}" })
  .then(() => row("raw IPC fetch is blocked", false, "request went through"))
  .catch(() => row("raw IPC fetch is blocked", true));

fetch("https://example.com/", { mode: "no-cors" })
  .then(() => row("network is blocked", false, "request went through"))
  .catch(() => row("network is blocked", true));

// the one door: postMessage to the host
const pending = new Map();
let seq = 0;
window.addEventListener("message", (e) => {
  const m = e.data;
  if (!m || m.channel !== "hypomnema-plugin" || !pending.has(m.id)) return;
  pending.get(m.id)(m);
  pending.delete(m.id);
});
function call(method, args) {
  return new Promise((resolve) => {
    const id = ++seq;
    pending.set(id, resolve);
    parent.postMessage({ channel: "hypomnema-plugin", id, method, args }, "*");
  });
}
call("storage.write", { path: "probe.txt", content: "spike " + new Date().toISOString() }).then(
  (r) => row("storage.write via postMessage", r.ok, r.error ?? "plugins-data/_spike/probe.txt"),
);
call("storage.write", { path: "../escape.txt", content: "x" }).then((r) =>
  row("path escape is refused", !r.ok, r.error ?? "WROTE OUTSIDE"),
);
