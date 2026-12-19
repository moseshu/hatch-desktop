import { ipcMain, Notification } from "electron";
import { showMainWindow } from "./window";

export interface NotifyPayload {
  title: string;
  body: string;
  sessionId?: string;
}

export function registerNotificationIpc(): void {
  ipcMain.handle("hatch:notify", (_event, payload: NotifyPayload) => {
    if (!Notification.isSupported()) return false;
    const n = new Notification({
      title: payload.title || "Hatch",
      body: payload.body || "",
    });
    n.on("click", () => {
      const win = showMainWindow();
      if (payload.sessionId) {
        win.webContents.send("hatch:focus-session", payload.sessionId);
      }
    });
    n.show();
    return true;
  });
}
