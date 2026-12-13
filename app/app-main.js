const {
  app,
  BrowserWindow,
  Tray,
  Menu,
  nativeImage,
  shell,
  session,
  dialog,
  Notification,
} = require('electron');
const fs = require('fs');
const path = require('path');

const WHATSAPP_URL = 'https://web.whatsapp.com';
const SOURCE_APP_DIR = path.join(
  app.getPath('home'),
  'Documentos',
  'whatsapp-desktop',
  'app'
);
const USER_APP_DIR = path.join(
  app.getPath('home'),
  '.local',
  'share',
  'whatsapp-web-desktop',
  'app'
);

function getIconPath(filename) {
  const candidates = [
    '/opt/WhatsApp/resources/app.asar.unpacked/assets/icons/' + filename,
    path.join(
      __dirname.replace('app.asar', 'app.asar.unpacked'),
      '..',
      'assets',
      'icons',
      filename
    ),
    path.join(
      app.getPath('home'),
      'Documentos',
      'whatsapp-desktop',
      'assets',
      'icons',
      filename
    ),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return candidates[0];
}

function readVersionInfo(dir) {
  try {
    const raw = fs.readFileSync(path.join(dir, 'version.json'), 'utf8');
    return JSON.parse(raw);
  } catch {
    return { version: '1.1.0', notes: '' };
  }
}

function copyDirSync(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDirSync(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

const CURRENT_INFO = readVersionInfo(__dirname);
const ICON_PATH = getIconPath('256x256.png');
const TRAY_ICON_PATH = getIconPath('32x32.png');

let mainWindow = null;
let tray = null;
let isQuitting = false;
let updateNotifiedVersion = null;

function checkAndApplyUpdate(interactive = false) {
  if (!fs.existsSync(path.join(SOURCE_APP_DIR, 'app-main.js'))) {
    if (interactive && mainWindow) {
      dialog.showMessageBox(mainWindow, {
        type: 'info',
        title: 'Atualizar WhatsApp',
        message: `Você está na versão ${CURRENT_INFO.version}.`,
        detail: 'Nenhuma fonte de atualização encontrada.',
      });
    }
    return;
  }

  const latest = readVersionInfo(SOURCE_APP_DIR);
  const hasNewVersion = latest.version !== CURRENT_INFO.version;

  if (!hasNewVersion) {
    if (interactive && mainWindow) {
      dialog.showMessageBox(mainWindow, {
        type: 'info',
        title: 'WhatsApp atualizado',
        message: `Você já está na versão mais recente (${CURRENT_INFO.version}).`,
        buttons: ['OK', 'Reaplicar mesmo assim'],
        defaultId: 0,
      }).then(({ response }) => {
        if (response === 1) {
          applyUpdateAndRelaunch();
        }
      });
    }
    return;
  }

  if (interactive) {
    applyUpdateAndRelaunch();
    return;
  }

  // Checagem silenciosa periódica: avisa 1 vez por versão nova
  if (updateNotifiedVersion === latest.version) return;
  updateNotifiedVersion = latest.version;

  if (Notification.isSupported()) {
    const n = new Notification({
      title: `Atualização v${latest.version} disponível`,
      body: latest.notes || 'Clique aqui para atualizar o WhatsApp agora.',
      icon: ICON_PATH,
    });
    n.on('click', () => applyUpdateAndRelaunch());
    n.show();
  }
}

function applyUpdateAndRelaunch() {
  try {
    copyDirSync(SOURCE_APP_DIR, USER_APP_DIR);
    isQuitting = true;
    app.relaunch();
    app.exit(0);
  } catch (err) {
    if (mainWindow) {
      dialog.showErrorBox(
        'Erro ao atualizar',
        `Não foi possível aplicar a atualização:\n${err.message}`
      );
    }
  }
}

function getChromeUserAgent() {
  const chromeVersion = process.versions.chrome || '134.0.0.0';
  return `Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${chromeVersion} Safari/537.36`;
}

function setupSession() {
  const ses = session.defaultSession;

  try {
    ses.setSpellCheckerLanguages(['pt-BR', 'en-US']);
  } catch (err) {
    console.warn('Não foi possível configurar idiomas do corretor:', err.message);
  }

  const allowedPermissions = new Set([
    'notifications',
    'media',
    'mediaKeySystem',
    'audioCapture',
    'videoCapture',
    'clipboard-read',
    'clipboard-sanitized-write',
    'fullscreen',
  ]);

  ses.setPermissionRequestHandler((webContents, permission, callback) => {
    const url = webContents.getURL() || '';
    if (url.startsWith(WHATSAPP_URL) && allowedPermissions.has(permission)) {
      callback(true);
    } else {
      callback(false);
    }
  });

  const ua = getChromeUserAgent();
  ses.webRequest.onBeforeSendHeaders((details, callback) => {
    details.requestHeaders['User-Agent'] = ua;
    callback({ cancel: false, requestHeaders: details.requestHeaders });
  });
}

function createWindow() {
  const ua = getChromeUserAgent();

  mainWindow = new BrowserWindow({
    width: 1240,
    height: 820,
    minWidth: 800,
    minHeight: 600,
    show: false,
    title: 'WhatsApp',
    icon: ICON_PATH,
    backgroundColor: '#111b21',
    autoHideMenuBar: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: true,
    },
  });

  mainWindow.once('ready-to-show', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.show();
    }
  });

  mainWindow.webContents.setUserAgent(ua);
  mainWindow.loadURL(WHATSAPP_URL, { userAgent: ua });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http://') || url.startsWith('https://')) {
      if (!url.startsWith(WHATSAPP_URL)) {
        shell.openExternal(url);
        return { action: 'deny' };
      }
    }
    return { action: 'allow' };
  });

  mainWindow.webContents.on('context-menu', (_event, params) => {
    const template = [];

    if (params.dictionarySuggestions && params.dictionarySuggestions.length > 0) {
      for (const suggestion of params.dictionarySuggestions.slice(0, 5)) {
        template.push({
          label: suggestion,
          click: () => mainWindow.webContents.replaceMisspelling(suggestion),
        });
      }
      template.push({ type: 'separator' });
    }

    if (params.misspelledWord) {
      template.push({
        label: 'Adicionar ao dicionário',
        click: () =>
          mainWindow.webContents.session.addWordToSpellCheckerDictionary(
            params.misspelledWord
          ),
      });
      template.push({ type: 'separator' });
    }

    if (params.isEditable) {
      template.push(
        { role: 'undo', label: 'Desfazer' },
        { role: 'redo', label: 'Refazer' },
        { type: 'separator' },
        { role: 'cut', label: 'Recortar' },
        { role: 'copy', label: 'Copiar' },
        { role: 'paste', label: 'Colar' },
        { role: 'selectAll', label: 'Selecionar tudo' }
      );
    } else if (params.selectionText) {
      template.push({ role: 'copy', label: 'Copiar' });
    }

    if (params.linkURL) {
      if (template.length > 0) template.push({ type: 'separator' });
      template.push({
        label: 'Abrir link no navegador',
        click: () => shell.openExternal(params.linkURL),
      });
    }

    if (template.length > 0) {
      Menu.buildFromTemplate(template).popup({ window: mainWindow });
    }
  });

  mainWindow.on('close', (event) => {
    if (!isQuitting) {
      event.preventDefault();
      mainWindow.hide();
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function createTray() {
  const icon = nativeImage.createFromPath(TRAY_ICON_PATH);
  tray = new Tray(icon);
  tray.setToolTip(`WhatsApp v${CURRENT_INFO.version}`);

  const contextMenu = Menu.buildFromTemplate([
    {
      label: 'Abrir WhatsApp',
      click: () => {
        if (mainWindow) {
          mainWindow.show();
          mainWindow.focus();
        }
      },
    },
    {
      label: 'Recarregar página',
      click: () => {
        if (mainWindow) mainWindow.webContents.reload();
      },
    },
    {
      label: `Atualizar app (v${CURRENT_INFO.version})`,
      click: () => checkAndApplyUpdate(true),
    },
    { type: 'separator' },
    {
      label: 'Sair',
      click: () => {
        isQuitting = true;
        app.quit();
      },
    },
  ]);

  tray.setContextMenu(contextMenu);
  tray.on('click', () => {
    if (!mainWindow) return;
    if (mainWindow.isVisible()) {
      mainWindow.hide();
    } else {
      mainWindow.show();
      mainWindow.focus();
    }
  });
}

function createAppMenu() {
  const menu = Menu.buildFromTemplate([
    {
      label: 'WhatsApp',
      submenu: [
        {
          label: 'Recarregar página',
          accelerator: 'CmdOrCtrl+R',
          click: () => mainWindow && mainWindow.webContents.reload(),
        },
        {
          label: 'Forçar recarregamento',
          accelerator: 'CmdOrCtrl+Shift+R',
          click: () => mainWindow && mainWindow.webContents.reloadIgnoringCache(),
        },
        { type: 'separator' },
        {
          label: `Atualizar app (v${CURRENT_INFO.version})`,
          accelerator: 'CmdOrCtrl+U',
          click: () => checkAndApplyUpdate(true),
        },
        { type: 'separator' },
        {
          label: 'Sair',
          accelerator: 'CmdOrCtrl+Q',
          click: () => {
            isQuitting = true;
            app.quit();
          },
        },
      ],
    },
    {
      label: 'Editar',
      submenu: [
        { role: 'undo', label: 'Desfazer' },
        { role: 'redo', label: 'Refazer' },
        { type: 'separator' },
        { role: 'cut', label: 'Recortar' },
        { role: 'copy', label: 'Copiar' },
        { role: 'paste', label: 'Colar' },
        { role: 'selectAll', label: 'Selecionar tudo' },
      ],
    },
    {
      label: 'Exibir',
      submenu: [
        { role: 'zoomIn', label: 'Aumentar zoom' },
        { role: 'zoomOut', label: 'Diminuir zoom' },
        { role: 'resetZoom', label: 'Zoom padrão' },
        { type: 'separator' },
        { role: 'togglefullscreen', label: 'Tela cheia' },
      ],
    },
    {
      label: 'Atualizar',
      click: () => checkAndApplyUpdate(true),
    },
  ]);
  Menu.setApplicationMenu(menu);
}

// Lock de instância única: só inicializa a janela se for a 1ª instância
const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    setupSession();
    createAppMenu();
    createWindow();
    createTray();

    // Checa se há atualização nova a cada 30s silenciosamente
    setInterval(() => checkAndApplyUpdate(false), 30000);
  });

  app.on('before-quit', () => {
    isQuitting = true;
  });

  app.on('activate', () => {
    if (mainWindow === null) {
      createWindow();
    } else {
      mainWindow.show();
    }
  });
}
