// ====== НАЛАШТУВАННЯ (змініть під себе) ======
// Ім’я користувача в Telegram БЕЗ @. Замовлення з форми відкриваються в чаті з вами.
const TELEGRAM_USERNAME = "sad1knof";
const PRODUCT = "Нічник-проектор «Космонавт»";
const PRICE = 499;              // грн за 1 шт.
// =============================================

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

  // зірки на фоні заставки
  const box = document.getElementById("introStars");
  for (let i = 0; i < 70; i++) {
    const s = document.createElement("i");
    s.className = "star";
    s.style.cssText = `left:${Math.random() * 100}%;top:${Math.random() * 100}%;` +
      `--d:${2 + Math.random() * 3}s;--l:${Math.random() * 2}s;--o:${0.4 + Math.random() * 0.6}`;
    box.appendChild(s);
  }

  // поява блоків при прокручуванні
  function setupReveal() {
    const items = document.querySelectorAll(".sec h2, .card, .gallery, .specs, .box, .order__info, .form, details");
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
    try { sessionStorage.setItem("introSeen", "1"); } catch (e) {}
    intro.classList.add("is-done");
    document.body.classList.remove("lock");
    root.classList.add("ready");
    setTimeout(() => intro.remove(), 1000);
  }

  setupReveal();
  if (reduce || root.classList.contains("no-intro")) {
    root.classList.add("ready");
    return;
  }
  document.body.classList.add("lock");
  intro.addEventListener("click", finish);          // можна пропустити кліком
  setTimeout(finish, 2900);
})();


// Нижня кнопка зникає, коли видно саму форму замовлення
(function () {
  const cta = document.getElementById("stickyCta");
  const order = document.getElementById("order");
  if (!cta || !order || !("IntersectionObserver" in window)) return;
  new IntersectionObserver(es => es.forEach(e => cta.classList.toggle("is-hidden", e.isIntersecting)),
    { threshold: 0.25 }).observe(order);
})();
