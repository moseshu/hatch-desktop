import { app, globalShortcut, Menu, nativeImage, Tray } from "electron";
import { markQuitting, showMainWindow, toggleQuickBar } from "./window";

let tray: Tray | null = null;

/**
 * Minimal 16x16 monochrome PNG (solid dot with crisp ring) so the menu-bar
 * tray works out-of-the-box without external asset files.
 */
function createTrayIcon() {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 18 18">
    <circle cx="9" cy="9" r="6.5" fill="none" stroke="#161922" stroke-width="2"/>
    <circle cx="9" cy="9" r="2.5" fill="#161922"/>
  </svg>`;
  const dataUrl = `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
  const img = nativeImage.createFromDataURL(dataUrl);
  if (process.platform === "darwin") img.setTemplateImage(true);
  return img;
}

export function setupTrayAndShortcuts(): void {
  const shortcutLabel = process.platform === "darwin" ? "⌥Space" : "Alt+Space";
  const accelerator = "Alt+Space";

  try {
    tray = new Tray(createTrayIcon());
    tray.setToolTip("Hatch");
    const menu = Menu.buildFromTemplate([
      { label: "打开 Hatch", click: () => showMainWindow() },
      { label: `随时呼出 (${shortcutLabel})`, click: () => toggleQuickBar() },
      { type: "separator" },
      {
        label: "退出 Hatch",
        click: () => {
          markQuitting();
          app.quit();
        },
      },
    ]);
    tray.setContextMenu(menu);
    tray.on("click", () => showMainWindow());
  } catch (err) {
    console.warn("[hatch-desktop] tray init skipped:", err);
  }

  try {
    globalShortcut.register(accelerator, () => toggleQuickBar());
  } catch (err) {
    console.warn("[hatch-desktop] global shortcut registration skipped:", err);
  }
}

export function cleanupTrayAndShortcuts(): void {
  globalShortcut.unregisterAll();
  if (tray) {
    tray.destroy();
    tray = null;
  }
}
