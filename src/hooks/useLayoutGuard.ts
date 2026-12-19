import { useCallback, useEffect, useState } from "react";

const SIDEBAR_WIDTH = 256;
const MIN_CENTER_WIDTH = 480;
const MIN_PANEL_WIDTH = 340;
const DEFAULT_PANEL_WIDTH = 460;

/**
 * Manages sidebar + resizable right canvas geometry with an anti-squeeze guard:
 * the center stage never shrinks below 480px; when horizontal space is tight,
 * opening the canvas automatically collapses the left sidebar.
 */
export function useLayoutGuard() {
  const [sidebarOpen, setSidebarOpen] = useState(() => window.innerWidth > 760);
  const [panelOpen, setPanelOpen] = useState(false);
  const [panelWidth, setPanelWidth] = useState(DEFAULT_PANEL_WIDTH);
  const [dragging, setDragging] = useState(false);

  const clampPanelWidth = useCallback((desired: number, isSidebarOpen: boolean) => {
    const sideW = isSidebarOpen ? SIDEBAR_WIDTH : 0;
    const maxW = Math.max(MIN_PANEL_WIDTH, window.innerWidth - sideW - MIN_CENTER_WIDTH);
    return Math.max(MIN_PANEL_WIDTH, Math.min(desired, maxW));
  }, []);

  const openPanel = useCallback(() => {
    setPanelOpen(true);
    if (window.innerWidth > 760) {
      const availableWithSidebar = window.innerWidth - SIDEBAR_WIDTH - MIN_CENTER_WIDTH;
      if (availableWithSidebar < MIN_PANEL_WIDTH && sidebarOpen) {
        setSidebarOpen(false);
        setPanelWidth((w) => clampPanelWidth(w, false));
      } else {
        setPanelWidth((w) => clampPanelWidth(w, sidebarOpen));
      }
    }
  }, [sidebarOpen, clampPanelWidth]);

  const togglePanel = useCallback(() => {
    if (panelOpen) setPanelOpen(false);
    else openPanel();
  }, [panelOpen, openPanel]);

  const toggleSidebar = useCallback(() => {
    setSidebarOpen((prev) => {
      const next = !prev;
      if (next && panelOpen && window.innerWidth > 760) {
        const available = window.innerWidth - SIDEBAR_WIDTH - MIN_CENTER_WIDTH;
        if (available < MIN_PANEL_WIDTH) {
          setPanelOpen(false);
        } else {
          setPanelWidth((w) => clampPanelWidth(w, true));
        }
      }
      return next;
    });
  }, [panelOpen, clampPanelWidth]);

  useEffect(() => {
    function onResize() {
      if (!panelOpen || window.innerWidth <= 760) return;
      const available = window.innerWidth - (sidebarOpen ? SIDEBAR_WIDTH : 0) - MIN_CENTER_WIDTH;
      if (available < MIN_PANEL_WIDTH && sidebarOpen) {
        setSidebarOpen(false);
        setPanelWidth((w) => clampPanelWidth(w, false));
      } else {
        setPanelWidth((w) => clampPanelWidth(w, sidebarOpen));
      }
    }
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [panelOpen, sidebarOpen, clampPanelWidth]);

  useEffect(() => {
    if (!dragging) return;
    function onMove(e: MouseEvent) {
      const desired = window.innerWidth - e.clientX;
      setPanelWidth(clampPanelWidth(desired, sidebarOpen));
    }
    function onUp() {
      setDragging(false);
      document.body.style.cursor = "";
    }
    document.body.style.cursor = "col-resize";
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    return () => {
      document.body.style.cursor = "";
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
  }, [dragging, sidebarOpen, clampPanelWidth]);

  const startResize = useCallback(() => setDragging(true), []);

  return {
    sidebarOpen,
    setSidebarOpen,
    toggleSidebar,
    panelOpen,
    setPanelOpen,
    openPanel,
    togglePanel,
    panelWidth,
    dragging,
    startResize,
  };
}
