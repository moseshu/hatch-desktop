import { useEffect } from "react";

interface ShortcutHandlers {
  paletteOpen: boolean;
  onClosePalette: () => void;
  onTogglePalette: () => void;
  onNewChat: () => void;
  onToggleSidebar: () => void;
  onTogglePanel: () => void;
}

export function useShortcuts({
  paletteOpen,
  onClosePalette,
  onTogglePalette,
  onNewChat,
  onToggleSidebar,
  onTogglePanel,
}: ShortcutHandlers) {
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape" && paletteOpen) {
        onClosePalette();
        return;
      }
      if (!(e.metaKey || e.ctrlKey)) return;
      const k = e.key.toLowerCase();
      if (k === "k") {
        e.preventDefault();
        onTogglePalette();
      } else if (k === "n") {
        e.preventDefault();
        onNewChat();
      } else if (k === "\\") {
        e.preventDefault();
        onToggleSidebar();
      } else if (k === ".") {
        e.preventDefault();
        onTogglePanel();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [paletteOpen, onClosePalette, onTogglePalette, onNewChat, onToggleSidebar, onTogglePanel]);
}
