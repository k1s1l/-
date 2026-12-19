// ====== НАЛАШТУВАННЯ (змініть під себе) ======
// Ім’я користувача в Telegram БЕЗ @. Замовлення з форми відкриваються в чаті з вами.
const TELEGRAM_USERNAME = "";   // напр.: "my_shop"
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
