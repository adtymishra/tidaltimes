const $ = (selector) => document.querySelector(selector);
const escapeHtml = (value = "") => String(value).replace(/[&<>"']/g, (char) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
}[char]));

const fallbackImage = "https://images.unsplash.com/photo-1494412519320-aa613dfb7738?auto=format&fit=crop&w=1000&q=80";
let allArticles = [];

function articleCard(article) {
  return `<article class="article-card">
    <a href="/article.html?slug=${encodeURIComponent(article.slug)}" aria-label="Read ${escapeHtml(article.title)}">
      <img src="${escapeHtml(article.imageUrl || fallbackImage)}" alt="" loading="lazy" onerror="this.src='${fallbackImage}'">
    </a>
    <div class="article-copy">
      <span class="eyebrow">${escapeHtml(article.category)}</span>
      <h3><a href="/article.html?slug=${encodeURIComponent(article.slug)}">${escapeHtml(article.title)}</a></h3>
      <p>${escapeHtml(article.excerpt)}</p>
      <div class="article-meta">${escapeHtml(article.author)} · ${new Date(article.createdAt).toLocaleDateString()}</div>
      <p style="margin:12px 0 0"><a class="read-more" href="/article.html?slug=${encodeURIComponent(article.slug)}">READ STORY →</a></p>
    </div>
  </article>`;
}
function topStory(article) {
  return `<a class="top-story" href="/article.html?slug=${encodeURIComponent(article.slug)}">
    <img src="${escapeHtml(article.imageUrl || fallbackImage)}" alt="" loading="lazy">
    <div><span class="eyebrow">${escapeHtml(article.category)}</span><h3>${escapeHtml(article.title)}</h3></div>
  </a>`;
}
function renderArticles(items) {
  $("#articleGrid").innerHTML = items.length ? items.map(articleCard).join("") : '<p class="loading">No stories found in this category yet.</p>';
}
function filterCategory(category) {
  const filtered = allArticles.filter((article) => article.category.toLowerCase() === category.toLowerCase());
  $("#latestTitle").textContent = `${category} News`;
  $("#clearFilter").classList.remove("hidden");
  renderArticles(filtered);
  $("#latest").scrollIntoView({ behavior: "smooth" });
}
async function loadArticles() {
  try {
    const response = await fetch("/api/articles");
    if (!response.ok) throw new Error("Unable to load news");
    const data = await response.json();
    allArticles = data.articles || [];
    const hero = allArticles[0];
    if (hero) {
      $("#heroStory").innerHTML = `<div class="hero-image" style="background-image:url('${escapeHtml(hero.imageUrl || fallbackImage)}')"></div>
        <div class="hero-copy"><span class="eyebrow">TOP STORY · ${escapeHtml(hero.category)}</span>
        <h1>${escapeHtml(hero.title)}</h1><p>${escapeHtml(hero.excerpt)}</p>
        <p style="margin-top:17px"><a class="read-more" style="color:#75d4f4" href="/article.html?slug=${encodeURIComponent(hero.slug)}">READ THE FULL STORY →</a></p></div>`;
    }
    $("#topStories").innerHTML = allArticles.slice(1, 5).map(topStory).join("") || '<p class="loading">More headlines coming soon.</p>';
    renderArticles(allArticles);
  } catch (error) {
    $("#articleGrid").innerHTML = '<p class="loading">News could not be loaded. Please refresh the page.</p>';
  }
}

document.addEventListener("click", (event) => {
  const categoryLink = event.target.closest("[data-category]");
  if (categoryLink) {
    event.preventDefault();
    filterCategory(categoryLink.dataset.category);
    $("#mainNav").classList.remove("open");
    $("#menuToggle").setAttribute("aria-expanded", "false");
  }
});
$("#clearFilter").addEventListener("click", (event) => {
  event.preventDefault();
  $("#latestTitle").textContent = "Latest Maritime News";
  $("#clearFilter").classList.add("hidden");
  renderArticles(allArticles);
});
$("#menuToggle").addEventListener("click", () => {
  const open = $("#mainNav").classList.toggle("open");
  $("#menuToggle").setAttribute("aria-expanded", String(open));
});
$("#newsletterForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const message = $("#newsletterMessage");
  const button = event.currentTarget.querySelector("button");
  button.disabled = true;
  message.textContent = "Submitting…";
  try {
    const response = await fetch("/api/newsletter", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: $("#newsletterEmail").value })
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Subscription failed.");
    message.textContent = data.message;
    event.currentTarget.reset();
  } catch (error) {
    message.textContent = error.message;
  } finally { button.disabled = false; }
});
$("#today").textContent = new Intl.DateTimeFormat("en", { dateStyle: "long" }).format(new Date());
$("#year").textContent = new Date().getFullYear();
loadArticles();
