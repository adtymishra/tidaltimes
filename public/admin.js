let csrfToken = "";
const $ = (s) => document.querySelector(s);
async function api(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: { ...(options.headers || {}), ...(csrfToken ? { "x-csrf-token": csrfToken } : {}) }
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Request failed.");
  return data;
}
async function refreshCsrf() {
  const data = await api("/api/admin/csrf");
  csrfToken = data.csrfToken;
}
function showDashboard() {
  $("#loginPanel").classList.add("hidden");
  $("#dashboard").classList.remove("hidden");
  loadAdminArticles();
}
async function checkSession() {
  try { await api("/api/admin/me"); showDashboard(); }
  catch { $("#loginPanel").classList.remove("hidden"); }
}
$("#loginForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  $("#loginMessage").textContent = "Signing in…";
  try {
    await refreshCsrf();
    const result = await api("/api/admin/login", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: form.get("email"), password: form.get("password") })
    });
    csrfToken = result.csrfToken;
    showDashboard();
  } catch (error) { $("#loginMessage").textContent = error.message; }
});
async function loadAdminArticles() {
  try {
    const data = await api("/api/admin/articles");
    $("#adminArticles").innerHTML = data.articles.map((article) => `
      <div class="admin-article"><div><strong>${escapeHtml(article.title)}</strong><small>${escapeHtml(article.category)} · ${escapeHtml(article.createdAt)}</small></div>
      <button class="delete-button" data-delete="${article.id}">Delete</button></div>`).join("") || "No stories yet.";
  } catch (error) { $("#adminArticles").textContent = error.message; }
}
function escapeHtml(value = "") {
  return String(value).replace(/[&<>"']/g, (c) => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
}
$("#articleForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  const payload = Object.fromEntries(form.entries());
  $("#articleMessage").textContent = "Publishing…";
  try {
    await api("/api/admin/articles", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
    $("#articleMessage").textContent = "Story published successfully.";
    event.currentTarget.reset();
    event.currentTarget.elements.author.value = "TidalTimes Desk";
    loadAdminArticles();
  } catch (error) { $("#articleMessage").textContent = error.message; }
});
$("#adminArticles").addEventListener("click", async (event) => {
  const button = event.target.closest("[data-delete]");
  if (!button || !confirm("Delete this story permanently?")) return;
  try { await api(`/api/admin/articles/${button.dataset.delete}`, { method: "DELETE" }); loadAdminArticles(); }
  catch (error) { alert(error.message); }
});
$("#logoutButton").addEventListener("click", async () => {
  try { await api("/api/admin/logout", { method: "POST" }); location.reload(); }
  catch (error) { alert(error.message); }
});
refreshCsrf().then(checkSession).catch(() => { $("#loginMessage").textContent = "Could not connect to the server."; });
