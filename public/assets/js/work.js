const id = new URLSearchParams(location.search).get("id");
const article = document.getElementById("work");
const list = document.getElementById("commentList");
const form = document.getElementById("commentForm");
const hint = document.getElementById("loginHint");
const msg = document.getElementById("commentMsg");

const fmt = (d) =>
  new Date(d).toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

function commentEl(c) {
  const div = document.createElement("div");
  div.className = "comment";
  const name = document.createElement("b");
  name.textContent = c.username;
  const time = document.createElement("small");
  time.textContent = fmt(c.created_at);
  const text = document.createElement("p");
  text.textContent = c.body;
  div.append(name, time, text);
  return div;
}

function showWork(w) {
  document.title = `${w.title} | MOHAMMED ABIR`;
  article.replaceChildren();
  const back = document.createElement("p");
  back.innerHTML = '<a href="/#works">&larr; All work</a>';
  article.appendChild(back);
  if (w.image) {
    const img = document.createElement("img");
    img.src = w.image;
    img.alt = w.title;
    article.appendChild(img);
  }
  const tag = document.createElement("span");
  tag.className = "tag";
  tag.textContent = w.type;
  const h1 = document.createElement("h1");
  h1.textContent = w.title;
  const desc = document.createElement("p");
  desc.className = "desc";
  desc.textContent = w.description;
  article.append(tag, h1, desc);
  if (w.link && /^https?:\/\//i.test(w.link)) {
    const p = document.createElement("p");
    const a = document.createElement("a");
    a.className = "btn";
    a.href = w.link;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    a.textContent = "Open project";
    p.appendChild(a);
    article.appendChild(p);
  }
}

async function init() {
  try {
    const data = await api(`/api/works?id=${encodeURIComponent(id)}`);
    showWork(data.work);
    if (!data.comments.length) {
      list.innerHTML = '<p class="muted" id="noComments">No comments yet.</p>';
    }
    data.comments.forEach((c) => list.appendChild(commentEl(c)));
  } catch (err) {
    article.innerHTML = '<p class="muted"></p><p><a class="btn small" href="/#works">Back to work</a></p>';
    article.firstChild.textContent = err.message;
    return;
  }
  const user = await window.me;
  (user ? form : hint).hidden = false;
}

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const btn = form.querySelector("button[type=submit]");
  btn.disabled = true;
  msg.textContent = "";
  try {
    const data = await api("/api/works", { json: { work_id: id, body: form.body.value } });
    document.getElementById("noComments")?.remove();
    list.prepend(commentEl(data.comment));
    form.body.value = "";
    window.showToast && showToast("Comment posted");
  } catch (err) {
    msg.textContent = err.message;
  } finally {
    btn.disabled = false;
  }
});

init();
