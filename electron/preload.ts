import { contextBridge, ipcRenderer } from "electron";

contextBridge.exposeInMainWorld("hatch", {
  apiBase: (): Promise<string> => ipcRenderer.invoke("hatch:api-base"),
  platform: process.platform,
  locale: (): Promise<string> => ipcRenderer.invoke("hatch:locale"),
  notify: (payload: { title: string; body: string; sessionId?: string }): Promise<boolean> =>
    ipcRenderer.invoke("hatch:notify", payload),
  submitQuickPrompt: (text: string): Promise<void> =>
    ipcRenderer.invoke("hatch:quick-submit", text),
  closeQuickBar: (): Promise<void> => ipcRenderer.invoke("hatch:quick-close"),
  toggleQuickBar: (): Promise<void> => ipcRenderer.invoke("hatch:quick-toggle"),
  onQuickPrompt: (cb: (text: string) => void): (() => void) => {
    const handler = (_e: Electron.IpcRendererEvent, text: string) => cb(text);
    ipcRenderer.on("hatch:quick-prompt", handler);
    return () => ipcRenderer.removeListener("hatch:quick-prompt", handler);
  },
  onFocusSession: (cb: (sessionId: string) => void): (() => void) => {
    const handler = (_e: Electron.IpcRendererEvent, sessionId: string) => cb(sessionId);
    ipcRenderer.on("hatch:focus-session", handler);
    return () => ipcRenderer.removeListener("hatch:focus-session", handler);
  },
});
