const { app, BrowserWindow, Menu, dialog, ipcMain, shell } = require("electron");
const fs = require("node:fs");
const path = require("node:path");

const APP_NAME = "PTC Akola ERP";
const isMac = process.platform === "darwin";

let mainWindow = null;
let setupWindow = null;

function settingsFile() {
  return path.join(app.getPath("userData"), "settings.json");
}

function readSettings() {
  try {
    return JSON.parse(fs.readFileSync(settingsFile(), "utf8"));
  } catch {
    return {};
  }
}

function writeSettings(next) {
  fs.mkdirSync(path.dirname(settingsFile()), { recursive: true });
  fs.writeFileSync(settingsFile(), JSON.stringify(next, null, 2), { mode: 0o600 });
}

function normaliseServerUrl(value) {
  try {
    const url = new URL(String(value || "").trim());
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url.toString().replace(/\/+$/, "");
  } catch {
    return null;
  }
}

/**
 * The server address is the centre's shared ERP. Every desktop client opens that
 * same address, which is why every device always sees the same data. It is kept
 * in the OS app-data folder so it survives app updates.
 */
function serverUrl() {
  const fromEnv = normaliseServerUrl(process.env.PTC_SERVER_URL);
  if (fromEnv) return fromEnv;
  return normaliseServerUrl(readSettings().serverUrl);
}

function openExternal(target) {
  if (/^https?:/i.test(target)) shell.openExternal(target);
}

function createMainWindow(url) {
  if (mainWindow) {
    mainWindow.loadURL(url);
    mainWindow.focus();
    return mainWindow;
  }

  mainWindow = new BrowserWindow({
    width: 1360,
    height: 900,
    minWidth: 960,
    minHeight: 640,
    title: APP_NAME,
    backgroundColor: "#0f2440",
    show: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
    },
  });

  mainWindow.once("ready-to-show", () => mainWindow?.show());
  mainWindow.on("closed", () => {
    mainWindow = null;
  });

  // Links to other sites open in the real browser; the window stays on the ERP.
  const origin = new URL(url).origin;
  mainWindow.webContents.setWindowOpenHandler(({ url: target }) => {
    openExternal(target);
    return { action: "deny" };
  });
  mainWindow.webContents.on("will-navigate", (event, target) => {
    try {
      if (new URL(target).origin === origin) return;
    } catch {
      /* fall through */
    }
    event.preventDefault();
    openExternal(target);
  });
  mainWindow.webContents.on("before-input-event", (event, input) => {
    // A quick reload without a menu on Windows/Linux.
    if (input.type === "keyDown" && (input.control || input.meta) && input.key.toLowerCase() === "r") {
      mainWindow?.webContents.reload();
      event.preventDefault();
    }
  });
  // Do not let a failed load leave a blank window with no way forward.
  mainWindow.webContents.on("did-fail-load", (_event, code, description, validatedUrl, isMainFrame) => {
    if (!isMainFrame || code === -3) return;
    dialog.showMessageBox(mainWindow, {
      type: "warning",
      title: "Cannot reach the ERP server",
      message: `The app could not open ${validatedUrl || url}.`,
      detail: `${description}\n\nCheck that the centre server is running and that this computer can reach it, then use "Change server address" if it has moved.`,
      buttons: ["Try again", "Change server address", "Quit"],
      defaultId: 0,
      cancelId: 2,
    }).then((choice) => {
      if (choice.response === 0) mainWindow?.webContents.reload();
      else if (choice.response === 1) createSetupWindow();
      else app.quit();
    });
  });

  mainWindow.loadURL(url);
  return mainWindow;
}

function createSetupWindow() {
  if (setupWindow) {
    setupWindow.focus();
    return setupWindow;
  }

  setupWindow = new BrowserWindow({
    width: 620,
    height: 560,
    resizable: false,
    minimizable: false,
    maximizable: false,
    title: `${APP_NAME} — Server address`,
    backgroundColor: "#0f2440",
    show: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  setupWindow.setMenuBarVisibility(false);
  setupWindow.once("ready-to-show", () => setupWindow?.show());
  setupWindow.on("closed", () => {
    setupWindow = null;
  });
  setupWindow.loadFile(path.join(__dirname, "setup.html"));
  return setupWindow;
}

function showAbout() {
  const url = serverUrl();
  dialog.showMessageBox({
    type: "info",
    title: `About ${APP_NAME}`,
    message: APP_NAME,
    detail: `Desktop client version ${app.getVersion()}\nServer: ${url ?? "not configured"}\n\nAll data is stored on the centre server, so every device and the web app stay in step.`,
    buttons: ["OK"],
  });
}

function buildMenu() {
  const template = [
    ...(isMac
      ? [
          {
            label: APP_NAME,
            submenu: [
              { role: "about" },
              { type: "separator" },
              { label: "Change server address…", click: () => createSetupWindow() },
              { type: "separator" },
              { role: "hide" },
              { role: "hideOthers" },
              { role: "unhide" },
              { type: "separator" },
              { role: "quit" },
            ],
          },
        ]
      : []),
    { role: "editMenu" },
    {
      label: "View",
      submenu: [
        { role: "reload" },
        { role: "forceReload" },
        { type: "separator" },
        { role: "resetZoom" },
        { role: "zoomIn" },
        { role: "zoomOut" },
        { type: "separator" },
        { role: "togglefullscreen" },
        ...(isMac
          ? []
          : [
              { type: "separator" },
              { label: "Change server address…", click: () => createSetupWindow() },
              { type: "separator" },
              { role: "quit" },
            ]),
      ],
    },
    {
      label: "Help",
      submenu: [
        {
          label: "Open in browser",
          click: () => {
            const url = serverUrl();
            if (url) openExternal(url);
          },
        },
        { label: "About", click: () => showAbout() },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

ipcMain.handle("ptc:save-server", (_event, value) => {
  const url = normaliseServerUrl(value);
  if (!url) {
    return { ok: false, error: "Enter the full address, starting with http:// or https://." };
  }
  writeSettings({ ...readSettings(), serverUrl: url });
  createMainWindow(url);
  if (setupWindow) setupWindow.close();
  return { ok: true, url };
});

ipcMain.handle("ptc:current-server", () => serverUrl());
ipcMain.handle("ptc:quit", () => app.quit());

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    const window = mainWindow || setupWindow;
    if (!window) return;
    if (window.isMinimized()) window.restore();
    window.focus();
  });

  app.whenReady().then(() => {
    app.setName(APP_NAME);
    buildMenu();
    const url = serverUrl();
    if (url) createMainWindow(url);
    else createSetupWindow();

    app.on("activate", () => {
      if (mainWindow || setupWindow) return;
      const current = serverUrl();
      if (current) createMainWindow(current);
      else createSetupWindow();
    });
  });

  app.on("window-all-closed", () => {
    if (!isMac) app.quit();
  });
}
