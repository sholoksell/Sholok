#!/bin/bash
# Stores the free Gemini / Groq keys for Sholok Suggestion. Typed input is hidden and never printed.
# Use keys from projects WITHOUT billing enabled, so that no request can ever be charged.
set -euo pipefail
ENV="/root/Sholok/Sub Web/ecommerce_admin/server/.env"
cp -p "$ENV" "/root/deploy-backups/assistant-env-$(date +%Y%m%d-%H%M%S)"
put() {
  local name="$1" value
  read -rsp "$name (press Enter to skip): " value; echo
  [ -z "$value" ] && return 0
  [[ "$value" =~ ^[A-Za-z0-9_.-]{20,200}$ ]] || { echo "That does not look like an API key; nothing saved for $name."; return 0; }
  sed -i "/^$name=/d" "$ENV"
  [ -n "$(tail -c1 "$ENV")" ] && echo >> "$ENV"
  printf '%s=%s\n' "$name" "$value" >> "$ENV"
  echo "$name saved."
}
put GEMINI_API_KEY
put GROQ_API_KEY
chmod 600 "$ENV"
pm2 restart sholok-admin-api --update-env >/dev/null
sleep 4
curl -s http://127.0.0.1:5000/api/assistant/status; echo
