/* The personal column on the home page: one approved line at random, and a small
   form to leave one. A line stays hidden until the owner sets shown to true in the
   Firebase console. The database code loads only when the column is close to the
   screen and the envelope is open, so the opening stays smooth. */
(() => {
  const $ = (id) => document.getElementById(id);
  const column = $("column");
  if (!column) return;
  const [show, form, thanks] = [$("column-show"), $("column-form"), $("column-thanks")];
  const toField = $("line-to");
  const textField = $("line-text");
  const status = $("line-status");
  const sendBtn = $("line-send");
  const another = $("line-another");

  const MESSAGES = {
    offline: "You’re offline. Your line is still here, so try again when you’re back.",
    timeout: "That took too long. Your line is still here. Try again?",
    other: "That didn’t go through. Your line is still here. Try again?",
  };
  const PRIVATE = /(?:\d[\s().+-]*){6}|https?:|www\.|\S@\S|\b[\w-]+\.(?:com|net|org|in|co|io|me|app)\b/i;

  const store = () => import("./letter-store.js");
  const seen = new Set();
  let waiting = [];
  let current = "";
  let busy = false;

  /* ---------- reading ---------- */

  function print(to, text) {
    $("line-to-shown").textContent = to;
    $("line-shown").textContent = text;
    show.classList.remove("is-new");
    void show.offsetWidth; // start the fade again
    show.classList.add("is-new");
  }

  async function next() {
    if (busy) return;
    busy = true;
    another.disabled = true;
    try {
      if (!waiting.length) {
        const found = (await (await store()).readLines()).filter((l) => l.id !== current);
        waiting = found.filter((l) => !seen.has(l.id));
        if (!waiting.length) {
          seen.clear(); // everything has been read once: start over
          waiting = found;
        }
      }
      const line = waiting.shift();
      if (line) {
        current = line.id;
        seen.add(line.id);
        print(`To ${line.to}`, line.text);
        another.textContent = "Read another";
        another.classList.remove("hidden");
      } else if (current) {
        another.classList.add("hidden"); // it is the only one
      } else {
        print("", "Nothing here yet. Yours could be the first.");
        another.classList.add("hidden");
      }
    } catch (err) {
      console.warn("DigiLetters: the column did not load", err);
      if (!current) print("", "The column didn’t load just now.");
      another.textContent = "Try again";
      another.classList.remove("hidden");
    } finally {
      busy = false;
      another.disabled = false;
    }
  }
  another.addEventListener("click", next);

  function start() {
    if (!("IntersectionObserver" in window)) return void next();
    const near = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      near.disconnect();
      next();
    }, { rootMargin: "300px" });
    near.observe(column);
  }
  if (document.documentElement.classList.contains("sealed")) {
    document.addEventListener("cover-open", start, { once: true });
  } else start();

  /* ---------- leaving one ---------- */

  function turnTo(part, focus) {
    [show, form, thanks].forEach((el) => el.classList.toggle("hidden", el !== part));
    focus?.focus();
  }

  const count = () => {
    $("line-left").textContent = `${textField.maxLength - textField.value.length} left`;
  };
  textField.addEventListener("input", count);
  form.addEventListener("input", () => (status.textContent = ""));
  // it is one line, so Enter does not start another
  textField.addEventListener("keydown", (e) => { if (e.key === "Enter") e.preventDefault(); });

  $("line-open").addEventListener("click", () => { count(); turnTo(form, toField); });
  $("line-cancel").addEventListener("click", () => turnTo(show, $("line-open")));
  $("line-back").addEventListener("click", () => turnTo(show, $("line-open")));

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (sendBtn.disabled) return;
    const say = (words, field) => { status.textContent = words; field?.focus(); };
    if (!toField.value.trim()) return say("Who is it for? “My old teacher” is enough.", toField);
    if (!textField.value.trim()) return say("Your line is still empty.", textField);
    if (PRIVATE.test(toField.value)) return say("Please leave out numbers, emails and links. Anyone can read this.", toField);
    if (PRIVATE.test(textField.value)) return say("Please leave out numbers, emails and links. Anyone can read this.", textField);
    sendBtn.disabled = true;
    sendBtn.textContent = "Leaving it";
    say("");
    try {
      await (await store()).leaveLine(toField.value, textField.value);
      form.reset();
      turnTo(thanks, thanks);
    } catch (err) {
      console.warn("DigiLetters: the line was not left", err);
      say(navigator.onLine ? MESSAGES[err?.code] || MESSAGES.other : MESSAGES.offline);
    } finally {
      sendBtn.disabled = false;
      sendBtn.textContent = "Leave it here";
    }
  });
})();
