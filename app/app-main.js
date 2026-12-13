const {
  app,
  BrowserWindow,
  WebContentsView,
  Tray,
  Menu,
  nativeImage,
  shell,
  session,
  dialog,
  Notification,
  ipcMain,
} = require('electron');
const fs = require('fs');
const path = require('path');

const SIDEBAR_WIDTH = 60;

const SERVICES = [
  {
    id: 'whatsapp',
    name: 'WhatsApp',
    url: 'https://web.whatsapp.com',
    partition: null, // usa defaultSession para preservar login/QR já conectado
    allowedHosts: ['whatsapp.com', 'whatsapp.net'],
    shortcut: 'CmdOrCtrl+1',
  },
  {
    id: 'telegram',
    name: 'Telegram',
    url: 'https://web.telegram.org/a/',
    partition: 'persist:telegram',
    allowedHosts: ['telegram.org', 't.me'],
    shortcut: 'CmdOrCtrl+2',
  },
  {
    id: 'facebook',
    name: 'Facebook',
    url: 'https://www.facebook.com',
    partition: 'persist:facebook',
    allowedHosts: ['facebook.com', 'messenger.com', 'fb.com', 'fbcdn.net', 'meta.com'],
    shortcut: 'CmdOrCtrl+3',
  },
  {
    id: 'linkedin',
    name: 'LinkedIn',
    url: 'https://www.linkedin.com',
    partition: 'persist:linkedin',
    allowedHosts: ['linkedin.com', 'licdn.com'],
    shortcut: 'CmdOrCtrl+4',
  },
];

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
    path.join(__dirname, 'icons', filename),
    path.join(
      app.getPath('home'),
      'Documentos',
      'whatsapp-desktop',
      'assets',
      'icons',
      filename
    ),
    '/opt/WhatsApp/resources/app.asar.unpacked/assets/icons/' + filename,
    path.join(
      __dirname.replace('app.asar', 'app.asar.unpacked'),
      '..',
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
    return { version: '1.2.0', notes: '' };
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

const AUTH_HOSTS = [
  'accounts.google.com',
  'appleid.apple.com',
  'login.microsoftonline.com',
  'login.live.com',
  'arkoselabs.com',
];

function getChromeMajorVersion() {
  const chromeVersion = process.versions.chrome || '134.0.0.0';
  return chromeVersion.split('.')[0] || '134';
}

function getChromeUserAgent() {
  const chromeVersion = process.versions.chrome || '134.0.0.0';
  return `Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${chromeVersion} Safari/537.36`;
}

app.userAgentFallback = getChromeUserAgent();

function isAllowedHost(urlStr, allowedHosts) {
  try {
    const host = new URL(urlStr).hostname.toLowerCase();
    return allowedHosts.some((d) => host === d || host.endsWith('.' + d));
  } catch {
    return false;
  }
}

function extractUnreadCount(title) {
  if (!title) return 0;
  const match = title.match(/^\((\d+)\)/);
  return match ? parseInt(match[1], 10) : 0;
}

const CURRENT_INFO = readVersionInfo(__dirname);
const ICON_PATH = getIconPath('256x256.png');
const TRAY_ICON_PATH = getIconPath('32x32.png');

let mainWindow = null;
let tray = null;
let isQuitting = false;
let activeServiceId = 'whatsapp';
let hasPendingUpdate = false;
let updateNotifiedVersion = null;

const views = new Map();
const badges = { whatsapp: 0, telegram: 0, facebook: 0, linkedin: 0 };
const configuredSessions = new WeakSet();

function configureSession(ses) {
  if (configuredSessions.has(ses)) return;
  configuredSessions.add(ses);

  try {
    ses.setSpellCheckerLanguages(['pt-BR', 'en-US']);
  } catch (err) {
    console.warn('Corretor ortográfico indisponível:', err.message);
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

  ses.setPermissionRequestHandler((_webContents, permission, callback) => {
    callback(allowedPermissions.has(permission));
  });

  const ua = getChromeUserAgent();
  const major = getChromeMajorVersion();
  ses.webRequest.onBeforeSendHeaders((details, callback) => {
    details.requestHeaders['User-Agent'] = ua;
    details.requestHeaders['Sec-CH-UA'] = `"Chromium";v="${major}", "Google Chrome";v="${major}", "Not:A-Brand";v="24"`;
    details.requestHeaders['Sec-CH-UA-Mobile'] = '?0';
    details.requestHeaders['Sec-CH-UA-Platform'] = '"Linux"';
    callback({ cancel: false, requestHeaders: details.requestHeaders });
  });
}

function sendShellState() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  mainWindow.webContents.send('hub:state', {
    activeId: activeServiceId,
    badges,
    hasUpdate: hasPendingUpdate,
    version: CURRENT_INFO.version,
  });
}

function updateActiveViewBounds() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const view = views.get(activeServiceId);
  if (!view) return;
  const { width, height } = mainWindow.getContentBounds();
  view.setBounds({
    x: SIDEBAR_WIDTH,
    y: 0,
    width: Math.max(0, width - SIDEBAR_WIDTH),
    height: Math.max(0, height),
  });
}

function attachContextMenu(wc) {
  wc.on('context-menu', (_event, params) => {
    const template = [];

    if (params.dictionarySuggestions && params.dictionarySuggestions.length > 0) {
      for (const suggestion of params.dictionarySuggestions.slice(0, 5)) {
        template.push({
          label: suggestion,
          click: () => wc.replaceMisspelling(suggestion),
        });
      }
      template.push({ type: 'separator' });
    }

    if (params.misspelledWord) {
      template.push({
        label: 'Adicionar ao dicionário',
        click: () =>
          wc.session.addWordToSpellCheckerDictionary(params.misspelledWord),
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

    if (wc.navigationHistory.canGoBack() || wc.navigationHistory.canGoForward()) {
      if (template.length > 0) template.push({ type: 'separator' });
      if (wc.navigationHistory.canGoBack()) {
        template.push({
          label: 'Voltar',
          click: () => wc.navigationHistory.goBack(),
        });
      }
      if (wc.navigationHistory.canGoForward()) {
        template.push({
          label: 'Avançar',
          click: () => wc.navigationHistory.goForward(),
        });
      }
    }

    if (template.length > 0 && mainWindow) {
      Menu.buildFromTemplate(template).popup({ window: mainWindow });
    }
  });
}

function getOrCreateView(service) {
  if (views.has(service.id)) return views.get(service.id);

  const ses = service.partition
    ? session.fromPartition(service.partition)
    : session.defaultSession;
  configureSession(ses);

  const view = new WebContentsView({
    webPreferences: {
      session: ses,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: true,
    },
  });

  const ua = getChromeUserAgent();
  view.setBackgroundColor('#111b21');
  view.webContents.setUserAgent(ua);
  view.webContents.loadURL(service.url, { userAgent: ua });

  view.webContents.setWindowOpenHandler(({ url }) => {
    if (!url || url === 'about:blank') {
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          width: 540,
          height: 680,
          autoHideMenuBar: true,
          icon: ICON_PATH,
          webPreferences: {
            session: ses,
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true,
          },
        },
      };
    }

    if (url.startsWith('http://') || url.startsWith('https://')) {
      if (isAllowedHost(url, AUTH_HOSTS)) {
        return {
          action: 'allow',
          overrideBrowserWindowOptions: {
            width: 540,
            height: 680,
            autoHideMenuBar: true,
            icon: ICON_PATH,
            webPreferences: {
              session: ses,
              contextIsolation: true,
              nodeIntegration: false,
              sandbox: true,
            },
          },
        };
      }
      if (isAllowedHost(url, service.allowedHosts)) {
        view.webContents.loadURL(url, { userAgent: ua });
        return { action: 'deny' };
      }
      shell.openExternal(url);
      return { action: 'deny' };
    }
    return { action: 'deny' };
  });

  view.webContents.on('did-create-window', (childWin) => {
    childWin.webContents.setUserAgent(ua);
  });

  view.webContents.on('page-title-updated', (_event, title) => {
    badges[service.id] = extractUnreadCount(title);
    sendShellState();
    updateWindowTitle();
  });

  attachContextMenu(view.webContents);
  views.set(service.id, view);
  return view;
}

function updateWindowTitle() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const svc = SERVICES.find((s) => s.id === activeServiceId) || SERVICES[0];
  const totalUnread = Object.values(badges).reduce((a, b) => a + b, 0);
  const prefix = totalUnread > 0 ? `(${totalUnread}) ` : '';
  mainWindow.setTitle(`${prefix}${svc.name} — Social Hub`);
}

function selectService(id) {
  const service = SERVICES.find((s) => s.id === id);
  if (!service || !mainWindow || mainWindow.isDestroyed()) return;

  const currentView = views.get(activeServiceId);
  if (currentView && activeServiceId !== id) {
    try {
      mainWindow.contentView.removeChildView(currentView);
    } catch {}
  }

  activeServiceId = id;
  const nextView = getOrCreateView(service);
  try {
    mainWindow.contentView.addChildView(nextView);
  } catch {}

  updateActiveViewBounds();
  nextView.webContents.focus();
  updateWindowTitle();
  sendShellState();
}

function getActiveWebContents() {
  const view = views.get(activeServiceId);
  return view ? view.webContents : null;
}

function checkAndApplyUpdate(interactive = false) {
  if (!fs.existsSync(path.join(SOURCE_APP_DIR, 'app-main.js'))) {
    if (interactive && mainWindow) {
      dialog.showMessageBox(mainWindow, {
        type: 'info',
        title: 'Atualizar app',
        message: `Você está na versão ${CURRENT_INFO.version}.`,
        detail: 'Nenhuma fonte de atualização encontrada.',
      });
    }
    return;
  }

  const latest = readVersionInfo(SOURCE_APP_DIR);
  const hasNewVersion = latest.version !== CURRENT_INFO.version;
  hasPendingUpdate = hasNewVersion;
  sendShellState();

  if (!hasNewVersion) {
    if (interactive && mainWindow) {
      dialog.showMessageBox(mainWindow, {
        type: 'info',
        title: 'App atualizado',
        message: `Você já está na versão mais recente (${CURRENT_INFO.version}).`,
        buttons: ['OK', 'Reaplicar mesmo assim'],
        defaultId: 0,
      }).then(({ response }) => {
        if (response === 1) applyUpdateAndRelaunch();
      });
    }
    return;
  }

  if (interactive) {
    applyUpdateAndRelaunch();
    return;
  }

  if (updateNotifiedVersion === latest.version) return;
  updateNotifiedVersion = latest.version;

  if (Notification.isSupported()) {
    const n = new Notification({
      title: `Atualização v${latest.version} disponível`,
      body: latest.notes || 'Clique aqui para atualizar agora.',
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

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1320,
    height: 860,
    minWidth: 860,
    minHeight: 600,
    show: false,
    title: 'WhatsApp — Social Hub',
    icon: ICON_PATH,
    backgroundColor: '#111b21',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.loadFile(path.join(__dirname, 'shell.html'));

  mainWindow.webContents.once('did-finish-load', () => {
    selectService('whatsapp');
    sendShellState();
  });

  mainWindow.once('ready-to-show', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.show();
    }
  });

  mainWindow.on('resize', updateActiveViewBounds);
  mainWindow.on('maximize', updateActiveViewBounds);
  mainWindow.on('unmaximize', updateActiveViewBounds);
  mainWindow.on('enter-full-screen', updateActiveViewBounds);
  mainWindow.on('leave-full-screen', updateActiveViewBounds);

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
  tray.setToolTip(`Social Hub v${CURRENT_INFO.version}`);

  const serviceItems = SERVICES.map((svc) => ({
    label: svc.name,
    click: () => {
      if (mainWindow) {
        mainWindow.show();
        mainWindow.focus();
      }
      selectService(svc.id);
    },
  }));

  const contextMenu = Menu.buildFromTemplate([
    ...serviceItems,
    { type: 'separator' },
    {
      label: 'Recarregar aba atual',
      click: () => {
        const wc = getActiveWebContents();
        if (wc) wc.reload();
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
      label: 'Redes',
      submenu: SERVICES.map((svc) => ({
        label: svc.name,
        accelerator: svc.shortcut,
        click: () => selectService(svc.id),
      })),
    },
    {
      label: 'Navegação',
      submenu: [
        {
          label: 'Voltar',
          accelerator: 'Alt+Left',
          click: () => {
            const wc = getActiveWebContents();
            if (wc && wc.navigationHistory.canGoBack()) {
              wc.navigationHistory.goBack();
            }
          },
        },
        {
          label: 'Avançar',
          accelerator: 'Alt+Right',
          click: () => {
            const wc = getActiveWebContents();
            if (wc && wc.navigationHistory.canGoForward()) {
              wc.navigationHistory.goForward();
            }
          },
        },
        { type: 'separator' },
        {
          label: 'Recarregar aba atual',
          accelerator: 'CmdOrCtrl+R',
          click: () => {
            const wc = getActiveWebContents();
            if (wc) wc.reload();
          },
        },
        {
          label: 'Forçar recarregamento',
          accelerator: 'CmdOrCtrl+Shift+R',
          click: () => {
            const wc = getActiveWebContents();
            if (wc) wc.reloadIgnoringCache();
          },
        },
        {
          label: 'Limpar cache e cookies desta aba',
          click: async () => {
            const wc = getActiveWebContents();
            if (!wc) return;
            await wc.session.clearStorageData();
            await wc.session.clearCache();
            wc.reloadIgnoringCache();
          },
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
        {
          label: 'Aumentar zoom',
          accelerator: 'CmdOrCtrl+Plus',
          click: () => {
            const wc = getActiveWebContents();
            if (wc) wc.setZoomFactor(Math.min(2.0, wc.getZoomFactor() + 0.1));
          },
        },
        {
          label: 'Diminuir zoom',
          accelerator: 'CmdOrCtrl+-',
          click: () => {
            const wc = getActiveWebContents();
            if (wc) wc.setZoomFactor(Math.max(0.5, wc.getZoomFactor() - 0.1));
          },
        },
        {
          label: 'Zoom padrão',
          accelerator: 'CmdOrCtrl+0',
          click: () => {
            const wc = getActiveWebContents();
            if (wc) wc.setZoomFactor(1.0);
          },
        },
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

// IPC da barra lateral
ipcMain.on('hub:select', (_event, id) => selectService(id));
ipcMain.on('hub:reload', () => {
  const wc = getActiveWebContents();
  if (wc) wc.reload();
});
ipcMain.on('hub:update', () => checkAndApplyUpdate(true));

// Lock de instância única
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
    createAppMenu();
    createWindow();
    createTray();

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
