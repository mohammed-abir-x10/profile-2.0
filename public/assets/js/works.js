const grid = document.getElementById("workGrid");
const filters = document.getElementById("filters");

function card(w) {
  const a = document.createElement("a");
  a.className = "work-card";
  a.href = `/work?id=${encodeURIComponent(w.id)}`;
  if (w.image) {
    const img = document.createElement("img");
    img.src = w.image;
    img.alt = "";
    img.loading = "lazy";
    a.appendChild(img);
  }
  const body = document.createElement("div");
  body.className = "work-body";
  const tag = document.createElement("span");
  tag.className = "tag";
  tag.textContent = w.type;
  const h3 = document.createElement("h3");
  h3.textContent = w.title;
  const p = document.createElement("p");
  p.textContent = w.description;
  body.append(tag, h3, p);
  a.appendChild(body);
  return a;
}

function render(works) {
  grid.replaceChildren();
  if (!works.length) {
    const p = document.createElement("p");
    p.className = "empty";
    p.textContent = "No work here yet.";
    grid.appendChild(p);
  }
  works.forEach((w) => grid.appendChild(card(w)));
}

async function load(type) {
  grid.style.transition = "opacity .2s ease";
  grid.style.opacity = ".5";
  try {
    const data = await api(`/api/works?type=${encodeURIComponent(type)}`);
    if (type === "") {
      // rebuild the filter chips from the types that exist
      filters.replaceChildren();
      ["", ...data.types].forEach((t) => {
        const b = document.createElement("button");
        b.className = "chip" + (t === "" ? " active" : "");
        b.dataset.type = t;
        b.textContent = t === "" ? "All" : t;
        filters.appendChild(b);
      });
    }
    render(data.works);
  } catch (err) {
    grid.innerHTML = '<div class="empty"><p></p><button class="btn small" type="button">Try again</button></div>';
    grid.querySelector("p").textContent = err.message || "Could not load work.";
    grid.querySelector("button").onclick = () => load(type);
  } finally {
    grid.style.opacity = "1";
    grid.setAttribute("aria-busy", "false");
  }
}

filters.addEventListener("click", (e) => {
  const chip = e.target.closest(".chip");
  if (!chip) return;
  filters.querySelectorAll(".chip").forEach((c) => c.classList.remove("active"));
  chip.classList.add("active");
  load(chip.dataset.type);
});

load("");
