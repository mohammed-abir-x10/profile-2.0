// Admin panel: Overview, Users, Works, Comments. All text is inserted with textContent (XSS-safe).
const view = document.getElementById("adminView");
const tabs = document.getElementById("adminTabs");
const flashBox = document.getElementById("flash");

const fmt = (d) => new Date(d).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });

function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === "class") el.className = v;
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (v !== false && v !== null && v !== undefined) el.setAttribute(k, v === true ? "" : v);
  }
  kids.flat().forEach((c) => el.append(c instanceof Node ? c : document.createTextNode(c ?? "")));
  return el;
}

function flash(text, type = "ok") {
  flashBox.className = `flash ${type}`;
  flashBox.textContent = text;
  flashBox.hidden = false;
  window.scrollTo({ top: 0, behavior: "smooth" });
}

const post = (r, data) => api(`/api/admin?r=${r}`, { json: data });

function table(head, rows, emptyText) {
  const body = rows.length
    ? rows
    : [h("tr", {}, h("td", { colspan: head.length, class: "muted" }, emptyText))];
  return h("div", { class: "card table-wrap" },
    h("table", {}, h("thead", {}, h("tr", {}, head.map((t) => h("th", {}, t)))), h("tbody", {}, body)));
}

// ---------- Overview ----------
async function overview() {
  const { stats } = await api("/api/admin?r=stats");
  view.replaceChildren(
    h("div", { class: "stats" },
      Object.entries(stats).map(([label, n]) =>
        h("div", { class: "card stat" }, h("b", {}, String(n)), h("span", { class: "muted" }, label))))
  );
}

// ---------- Users ----------
async function users() {
  const { users: list, me } = await api("/api/admin?r=users");
  const rows = list.map((u) => {
    const isMe = u.id === me;
    const act = isMe
      ? h("span", { class: "muted" }, "you")
      : h("span", {},
          h("button", {
            class: "btn small ghost", type: "button",
            onclick: async () => {
              try { await post("users", { action: "role", id: u.id, role: u.role === "admin" ? "user" : "admin" }); flash("Role updated."); users(); }
              catch (e) { flash(e.message, "err"); }
            },
          }, u.role === "admin" ? "Make user" : "Make admin"),
          " ",
          h("button", {
            class: "btn small danger", type: "button",
            onclick: async () => {
              if (!confirm("Delete this user and all their comments?")) return;
              try { await post("users", { action: "delete", id: u.id }); flash("User deleted."); users(); }
              catch (e) { flash(e.message, "err"); }
            },
          }, "Delete"));
    return h("tr", {}, h("td", {}, u.username), h("td", {}, u.email), h("td", {}, u.role), h("td", {}, fmt(u.created_at)), h("td", {}, act));
  });
  view.replaceChildren(table(["User", "Email", "Role", "Joined", ""], rows, "No users."));
}

// ---------- Comments ----------
async function comments() {
  const { comments: list } = await api("/api/admin?r=comments");
  const rows = list.map((c) =>
    h("tr", {}, h("td", {}, c.username), h("td", {}, c.title), h("td", {}, c.body), h("td", {}, fmt(c.created_at)),
      h("td", {}, h("button", {
        class: "btn small danger", type: "button",
        onclick: async () => {
          if (!confirm("Delete this comment?")) return;
          try { await post("comments", { id: c.id }); flash("Comment deleted."); comments(); }
          catch (e) { flash(e.message, "err"); }
        },
      }, "Delete"))));
  view.replaceChildren(table(["User", "Work", "Comment", "Date", ""], rows, "No comments yet."));
}

// ---------- Works ----------
async function works(editId = null) {
  const { works: list } = await api("/api/admin?r=works");
  const edit = list.find((w) => w.id === editId) || null;

  const f = {
    title: h("input", { id: "w-title", required: true, maxlength: 150, value: edit?.title || "" }),
    type: h("input", { id: "w-type", required: true, maxlength: 40, value: edit?.type || "" }),
    desc: h("textarea", { id: "w-desc", required: true }, edit?.description || ""),
    link: h("input", { id: "w-link", type: "url", maxlength: 255, value: edit?.link || "" }),
    image: h("input", { id: "w-image", type: "file", accept: "image/jpeg,image/png,image/webp,image/gif" }),
    remove: h("input", { type: "checkbox", style: "width:auto" }),
  };
  const field = (label, input, id) => h("div", { class: "field" }, h("label", { for: id }, label), input);
  const saveBtn = h("button", { class: "btn", type: "submit" }, edit ? "Save changes" : "Add work");

  const form = h("form", { class: "card ui-form" },
    h("h2", {}, edit ? "Edit work" : "Add work"),
    field("Title", f.title, "w-title"),
    field("Type (Coding, Esports, Design...)", f.type, "w-type"),
    field("Description", f.desc, "w-desc"),
    field("Link (optional)", f.link, "w-link"),
    field("Image (JPG/PNG/WEBP/GIF, max 3 MB)", f.image, "w-image"),
    edit?.image ? h("p", {}, h("img", { class: "thumb", src: edit.image, alt: "" }), " ", h("label", {}, f.remove, " Remove image")) : "",
    saveBtn,
    edit ? h("button", { class: "btn ghost", type: "button", onclick: () => works() }, "Cancel") : ""
  );

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    saveBtn.disabled = true;
    try {
      let imageUrl = null;
      const file = f.image.files[0];
      if (file) {
        if (file.size > 3 * 1024 * 1024) throw new Error("Image is too large (max 3 MB).");
        const up = await api("/api/upload", {
          method: "POST",
          headers: { "Content-Type": "application/octet-stream" },
          body: file,
        });
        imageUrl = up.url;
      }
      await post("works", {
        action: "save", id: edit?.id, title: f.title.value, type: f.type.value,
        description: f.desc.value, link: f.link.value, image: imageUrl, removeImage: f.remove.checked,
      });
      flash(edit ? "Work updated." : "Work added.");
      works();
    } catch (err) {
      flash(err.message, "err");
      saveBtn.disabled = false;
    }
  });

  const rows = list.map((w) =>
    h("tr", {},
      h("td", {}, w.image ? h("img", { class: "thumb", src: w.image, alt: "" }) : ""),
      h("td", {}, w.title), h("td", {}, w.type),
      h("td", {},
        h("button", { class: "btn small ghost", type: "button", onclick: () => works(w.id) }, "Edit"), " ",
        h("button", {
          class: "btn small danger", type: "button",
          onclick: async () => {
            if (!confirm("Delete this work and its comments?")) return;
            try { await post("works", { action: "delete", id: w.id }); flash("Work deleted."); works(); }
            catch (e) { flash(e.message, "err"); }
          },
        }, "Delete"))));

  view.replaceChildren(h("div", { class: "admin-grid two" }, form, table(["", "Title", "Type", ""], rows, "No work yet. Add your first one.")));
}

// ---------- tabs ----------
const TABS = { overview, users, works: () => works(), comments };

async function show(name) {
  tabs.querySelectorAll("a").forEach((a) => a.classList.toggle("on", a.dataset.tab === name));
  flashBox.hidden = true;
  view.textContent = "Loading...";
  try {
    await (TABS[name] || overview)();
  } catch (err) {
    view.textContent = err.message;
  }
}

tabs.addEventListener("click", (e) => {
  const a = e.target.closest("a");
  if (!a) return;
  e.preventDefault();
  history.replaceState(null, "", "#" + a.dataset.tab);
  show(a.dataset.tab);
});

(async () => {
  const user = await window.me;
  if (!user) { location.href = "/login?next=/admin"; return; }
  if (user.role !== "admin") { view.textContent = "403 - Admins only."; return; }
  show(location.hash.slice(1) in TABS ? location.hash.slice(1) : "overview");
})();
