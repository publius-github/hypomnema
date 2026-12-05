const note = document.getElementById("note");
const status = document.getElementById("status");
let timer = null;

hypomnema.storage.read("note.md").then((text) => {
  note.value = text ?? "";
});

note.addEventListener("input", () => {
  status.textContent = "...";
  clearTimeout(timer);
  timer = setTimeout(() => {
    hypomnema.storage.write("note.md", note.value).then(
      () => (status.textContent = "Saved"),
      (e) => (status.textContent = e.message),
    );
  }, 600);
});
