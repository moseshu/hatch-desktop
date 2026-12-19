import { app, BrowserWindow, ipcMain } from "electron";
import { getApiBase, startDaemon, stopDaemon } from "./daemon";
import { registerNotificationIpc } from "./notifications";
import { cleanupTrayAndShortcuts, setupTrayAndShortcuts } from "./tray";
import {
  createMainWindow,
  hideQuickBar,
  markQuitting,
  showMainWindow,
  toggleQuickBar,
} from "./window";

ipcMain.handle("hatch:api-base", () => getApiBase());
ipcMain.handle("hatch:locale", () => app.getLocale());
ipcMain.handle("hatch:quick-close", () => hideQuickBar());
ipcMain.handle("hatch:quick-toggle", () => toggleQuickBar());
ipcMain.handle("hatch:quick-submit", (_event, text: string) => {
  hideQuickBar();
  const trimmed = String(text ?? "").trim();
  if (!trimmed) return;
  const win = showMainWindow();
  win.webContents.send("hatch:quick-prompt", trimmed);
});

registerNotificationIpc();

app.whenReady().then(() => {
  startDaemon();
  createMainWindow();
  setupTrayAndShortcuts();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createMainWindow();
    else showMainWindow();
  });
});

app.on("before-quit", () => {
  markQuitting();
});

app.on("will-quit", () => {
  cleanupTrayAndShortcuts();
  stopDaemon();
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    stopDaemon();
    app.quit();
  }
});
