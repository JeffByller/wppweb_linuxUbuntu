const fs = require('fs');
const path = require('path');
const { app } = require('electron');

// Mantém a mesma pasta de sessão/login (~/.config/WhatsApp) sempre
app.setPath('userData', path.join(app.getPath('appData'), 'WhatsApp'));

const userAppDir = path.join(
  app.getPath('home'),
  '.local',
  'share',
  'whatsapp-web-desktop',
  'app'
);
const userMain = path.join(userAppDir, 'app-main.js');
const bundledMain = path.join(__dirname, 'app', 'app-main.js');

let loaded = false;
if (fs.existsSync(userMain)) {
  try {
    require(userMain);
    loaded = true;
  } catch (err) {
    console.error('Falha ao carregar atualização local, usando versão embutida:', err);
  }
}

if (!loaded) {
  require(bundledMain);
}
