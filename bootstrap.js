const fs = require('fs');
const path = require('path');
const { app } = require('electron');

// Mantém a sessão persistente (preserva ~/.config/WhatsApp se já existir)
const legacyUserData = path.join(app.getPath('appData'), 'WhatsApp');
const defaultUserData = path.join(app.getPath('appData'), 'SocialHub');
app.setPath('userData', fs.existsSync(legacyUserData) ? legacyUserData : defaultUserData);

const userAppDir = path.join(
  app.getPath('home'),
  '.local',
  'share',
  'social-hub-desktop',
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
