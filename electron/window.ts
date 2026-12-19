import { app, BrowserWindow, screen, shell } from "electron";
import * as path from "node:path";

const isDev = !app.isPackaged;
const DEV_URL = "http://localhost:5173";

let mainWin: BrowserWindow | null = null;
let quickWin: BrowserWindow | null = null;
let isQuitting = false;

export function markQuitting(): void {
  isQuitting = true;
}

export function getMainWindow(): BrowserWindow | null {
  return mainWin;
}

function preloadPath(): string {
  return path.join(__dirname, "preload.js");
}

function loadRoute(win: BrowserWindow, query = ""): void {
  if (isDev) {
    void win.loadURL(`${DEV_URL}${query}`);
  } else {
    const file = path.join(__dirname, "../dist/index.html");
    void win.loadFile(file, query ? { search: query } : undefined);
  }
}

export function createMainWindow(): BrowserWindow {
  if (mainWin && !mainWin.isDestroyed()) {
    showMainWindow();
    return mainWin;
  }

  const win = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 860,
    minHeight: 560,
    backgroundColor: "#f7f8fb",
    title: "Hatch",
    ...(process.platform === "darwin"
      ? { titleBarStyle: "hiddenInset" as const, trafficLightPosition: { x: 16, y: 16 } }
      : process.platform === "win32"
        ? {
            titleBarStyle: "hidden" as const,
            titleBarOverlay: { color: "#f7f8fb", symbolColor: "#161922", height: 46 },
          }
        : {}),
    webPreferences: {
      preload: preloadPath(),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  loadRoute(win);

  win.webContents.setWindowOpenHandler(({ url }) => {
    void shell.openExternal(url);
    return { action: "deny" };
  });

  // Keep running quietly in tray when user closes the window unless explicitly quitting
  win.on("close", (e) => {
    if (!isQuitting && process.platform === "darwin") {
      e.preventDefault();
      win.hide();
    }
  });

  win.on("closed", () => {
    if (mainWin === win) mainWin = null;
  });

  mainWin = win;
  return win;
}

export function showMainWindow(): BrowserWindow {
  const win = mainWin && !mainWin.isDestroyed() ? mainWin : createMainWindow();
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
  return win;
}

export function toggleQuickBar(): void {
  if (quickWin && !quickWin.isDestroyed() && quickWin.isVisible()) {
    quickWin.hide();
    return;
  }

  const cursor = screen.getCursorScreenPoint();
  const display = screen.getDisplayNearestPoint(cursor);
  const width = 580;
  const height = 120;
  const x = Math.round(display.workArea.x + (display.workArea.width - width) / 2);
  const y = Math.round(display.workArea.y + display.workArea.height * 0.22);

  if (!quickWin || quickWin.isDestroyed()) {
    quickWin = new BrowserWindow({
      width,
      height,
      x,
      y,
      frame: false,
      transparent: true,
      resizable: false,
      movable: true,
      alwaysOnTop: true,
      skipTaskbar: true,
      show: false,
      hasShadow: false,
      webPreferences: {
        preload: preloadPath(),
        contextIsolation: true,
        nodeIntegration: false,
      },
    });

    loadRoute(quickWin, "?quick=1");

    quickWin.once("ready-to-show", () => {
      quickWin?.show();
      quickWin?.focus();
    });

    quickWin.on("blur", () => {
      quickWin?.hide();
    });

    quickWin.on("closed", () => {
      quickWin = null;
    });
    return;
  }

  quickWin.setPosition(x, y);
  quickWin.show();
  quickWin.focus();
}

export function hideQuickBar(): void {
  if (quickWin && !quickWin.isDestroyed()) {
    quickWin.hide();
  }
}
