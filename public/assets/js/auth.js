// Handles login.html, register.html and setup.html (form has data-action="login|register|setup")
const form = document.getElementById("authForm");
const msg = document.getElementById("formMsg");

function safeNext() {
  const next = new URLSearchParams(location.search).get("next") || "/";
  return next.startsWith("/") && !next.startsWith("//") && !next.includes("\\") ? next : "/";
}

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const btn = form.querySelector("button[type=submit]");
  const data = Object.fromEntries(new FormData(form));
  const action = form.dataset.action;

  if (action === "register" && data.password !== data.password2) {
    msg.textContent = "Passwords do not match.";
    return;
  }
  btn.disabled = true;
  msg.textContent = "";
  try {
    if (action === "setup") {
      await api("/api/setup", { json: data });
      location.href = "/login";
    } else {
      await api(`/api/auth?action=${action}`, { json: data });
      location.href = action === "login" ? safeNext() : "/";
    }
  } catch (err) {
    msg.textContent = err.message;
    btn.disabled = false;
  }
});
