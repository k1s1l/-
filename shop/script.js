// ====== НАЛАШТУВАННЯ ======
// Ім’я користувача в Telegram БЕЗ @. Замовлення з форми відкриваються в чаті з вами.
const TELEGRAM_USERNAME = "avtokomfort_ua";
const PRODUCT = "Портативний компресор ATJ-201";
const PRICE = 1399;             // грн за 1 шт.
// ==========================

document.getElementById("year").textContent = new Date().getFullYear();

// Галерея
const mainPhoto = document.getElementById("mainPhoto");
document.querySelectorAll(".thumb").forEach(btn => {
  btn.addEventListener("click", () => {
    mainPhoto.src = btn.dataset.src;
    document.querySelectorAll(".thumb").forEach(b => b.classList.remove("is-on"));
    btn.classList.add("is-on");
  });
});

// Форма
const form = document.getElementById("orderForm");
const msg = document.getElementById("formMsg");

form.addEventListener("submit", e => {
  e.preventDefault();
  const d = Object.fromEntries(new FormData(form));
  let ok = true;
  ["name", "phone", "address"].forEach(k => {
    const el = form.elements[k];
    const bad = !String(d[k] || "").trim();
    el.classList.toggle("bad", bad);
    if (bad) ok = false;
  });
  const digits = String(d.phone || "").replace(/\D/g, "");
  if (digits.length < 10) { form.elements.phone.classList.add("bad"); ok = false; }
  if (!ok) { msg.textContent = "Заповніть, будь ласка, усі поля коректно."; return; }

  const qty = Number(d.qty) || 1;
  const text =
    `Нове замовлення\n` +
    `Товар: ${PRODUCT} × ${qty}\n` +
    `Сума: ${PRICE * qty} грн\n` +
    `Ім'я: ${d.name.trim()}\n` +
    `Телефон: ${d.phone.trim()}\n` +
    `Нова пошта: ${d.address.trim()}`;

  if (!TELEGRAM_USERNAME) {
    msg.textContent = "Форма ще не підключена до Telegram: вкажіть TELEGRAM_USERNAME у файлі script.js.";
    return;
  }
  msg.textContent = "Відкриваємо Telegram, щоб надіслати замовлення…";
  window.open(`https://t.me/${TELEGRAM_USERNAME}?text=${encodeURIComponent(text)}`, "_blank", "noopener");
});

// ===== Анімація входу =====
(function () {
  const root = document.documentElement;
  const intro = document.getElementById("intro");
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function setupReveal() {
    const items = document.querySelectorAll(".sec h2, .card, .gallery, .specs, .box, .order__info, .form, details, .rounded");
    items.forEach((el, i) => { el.classList.add("reveal"); el.style.setProperty("--rd", ((i % 3) * 0.08) + "s"); });
    if (reduce || !("IntersectionObserver" in window)) { items.forEach(el => el.classList.add("in")); return; }
    const io = new IntersectionObserver(es => es.forEach(e => {
      if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); }
    }), { threshold: 0.12 });
    items.forEach(el => io.observe(el));
  }

  let finished = false;
  function finish() {
    if (finished) return; finished = true;
    try { sessionStorage.setItem("introSeen2", "1"); } catch (e) {}
    intro.classList.add("is-done");
    document.body.classList.remove("lock");
    root.classList.add("ready");
    setTimeout(() => intro.remove(), 900);
  }

  setupReveal();
  if (reduce || root.classList.contains("no-intro")) { root.classList.add("ready"); return; }

  // цифри манометра на заставці: 0.0 → 2.5 бар
  const num = document.getElementById("gaugeNum");
  const t0 = performance.now() + 400, dur = 2000;
  (function tick(t) {
    const k = Math.min(1, Math.max(0, (t - t0) / dur));
    num.textContent = (2.5 * (1 - Math.pow(1 - k, 3))).toFixed(1);
    if (k < 1 && !finished) requestAnimationFrame(tick);
  })(performance.now());

  document.body.classList.add("lock");
  intro.addEventListener("click", finish);
  setTimeout(finish, 3000);
})();

// Нижня кнопка зникає, коли видно форму замовлення
(function () {
  const cta = document.getElementById("stickyCta");
  const order = document.getElementById("order");
  if (!cta || !order || !("IntersectionObserver" in window)) return;
  new IntersectionObserver(es => es.forEach(e => cta.classList.toggle("is-hidden", e.isIntersecting)),
    { threshold: 0.25 }).observe(order);
})();
