#!/usr/bin/env bash
# Установка на сервер Ubuntu/Debian: bash install.sh
# Чужие программы не трогает: если порты заняты, останавливается и ничего не запускает.
set -euo pipefail
cd "$(dirname "$0")"
say() { printf '\n== %s\n' "$*"; }
stop() { printf '\nСТОП: %s\nНичего не запущено. Пришлите снимок этого экрана.\n' "$*"; exit 1; }
busy() { [ -n "$(ss -Hltn "sport = :$1")" ]; }

[ "$(id -u)" = 0 ] || stop "нужен пользователь root"
for c in curl:curl openssl:openssl ss:iproute2; do
  command -v "${c%%:*}" >/dev/null || { apt-get update -q; apt-get install -y -q "${c##*:}"; }
done

say "Проверяю сервер"
ours=no
if command -v docker >/dev/null && [ -n "$(docker ps -q --filter label=com.docker.compose.project=giveaway-hunter)" ]; then ours=yes; fi
if [ $ours = no ]; then
  for p in 80 443; do
    if busy $p; then ss -ltnp "sport = :$p"; stop "порт $p уже занят другой программой"; fi
  done
  [ "$(awk '/MemAvailable/{print int($2/1024)}' /proc/meminfo)" -ge 900 ] || stop "свободно меньше 1 ГБ памяти"
  [ "$(df -Pm . | awk 'NR==2{print $4}')" -ge 5000 ] || stop "свободно меньше 5 ГБ на диске"
fi
curl -fsS -m 20 -o /dev/null https://t.me/s/telegram || stop "с сервера не открывается t.me"
echo "Всё в порядке"

if ! command -v docker >/dev/null; then
  say "Ставлю Docker"
  curl -fsSL https://get.docker.com -o /tmp/get-docker.sh
  sh /tmp/get-docker.sh
fi
docker compose version >/dev/null 2>&1 || stop "Docker есть, но нет docker compose"

if [ ! -f .env ]; then
  say "Создаю настройки"
  ip=$(curl -4 -fsS -m 20 https://ifconfig.me) || stop "не удалось узнать IP сервера"
  [[ $ip =~ ^[0-9]+(\.[0-9]+){3}$ ]] || stop "не удалось узнать IP сервера"
  site=${ip//./-}.sslip.io
  port=8000
  while busy $port; do port=$((port + 1)); done
  umask 077
  sed -e "s|^ADMIN_TOKEN=.*|ADMIN_TOKEN=$(openssl rand -hex 24)|" -e "s|^POSTGRES_PASSWORD=.*|POSTGRES_PASSWORD=$(openssl rand -hex 24)|" \
    -e "s|^DOMAIN=.*|DOMAIN=$site|" -e "s|^PUBLIC_URL=.*|PUBLIC_URL=https://$site|" .env.example > .env.new
  echo "PORT=$port" >> .env.new
  mv .env.new .env
fi

say "Собираю и запускаю, это несколько минут"
profiles=(--profile https)
if grep -q '^TELEGRAM_BOT_TOKEN=.' .env; then profiles+=(--profile bot); fi
docker compose "${profiles[@]}" up -d --build

say "Готово"
echo "Сайт:  $(sed -n 's/^PUBLIC_URL=//p' .env)"
echo "Токен: $(sed -n 's/^ADMIN_TOKEN=//p' .env)"
echo "Токен никому не показывайте. Если сайт не открылся сразу, подождите минуту."
