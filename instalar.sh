#!/usr/bin/env bash
set -euo pipefail

REPO="JeffByller/wppweb_linuxUbuntu"
DEB_URL="https://github.com/${REPO}/releases/latest/download/social-hub-desktop_amd64.deb"
TMP_DEB="$(mktemp /tmp/social-hub-desktop-XXXXXX.deb)"

cleanup() {
  rm -f "$TMP_DEB"
}
trap cleanup EXIT

echo "Baixando Social Hub Desktop (.deb) da última release..."
if command -v wget >/dev/null 2>&1; then
  wget -q --show-progress -O "$TMP_DEB" "$DEB_URL"
elif command -v curl >/dev/null 2>&1; then
  curl -fL --progress-bar -o "$TMP_DEB" "$DEB_URL"
else
  echo "Erro: instale 'wget' ou 'curl' para continuar." >&2
  exit 1
fi

pkill -f '[/]opt/Social Hub/social-hub-desktop' 2>/dev/null || true
pkill -f '[/]opt/WhatsApp/whatsapp-web-desktop' 2>/dev/null || true
sleep 1

echo "Instalando pacote .deb (pode solicitar sua senha sudo)..."
sudo apt-get update -qq
sudo apt-get install -y "$TMP_DEB"
sudo gtk-update-icon-cache -f -t /usr/share/icons/hicolor 2>/dev/null || true
sudo update-desktop-database /usr/share/applications 2>/dev/null || true

if [ -n "${DISPLAY:-}" ] || [ -n "${WAYLAND_DISPLAY:-}" ]; then
  nohup social-hub-desktop >/dev/null 2>&1 < /dev/null &
  echo "Social Hub instalado e iniciado!"
else
  echo "Social Hub instalado! Abra pelo menu de aplicativos ou execute: social-hub-desktop"
fi
