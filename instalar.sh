#!/usr/bin/env bash
set -e
pkill -f '[/]opt/WhatsApp/whatsapp-web-desktop' || true
sleep 1
sudo apt install -y /home/jeff/Documentos/whatsapp-desktop/dist/whatsapp-web-desktop_1.1.0_amd64.deb
sudo gtk-update-icon-cache -f -t /usr/share/icons/hicolor || true
sudo update-desktop-database /usr/share/applications || true
nohup /opt/WhatsApp/whatsapp-web-desktop >/dev/null 2>&1 < /dev/null &
echo "WhatsApp v1.1.0 instalado! Próximas atualizações são em 1 clique dentro do app."
