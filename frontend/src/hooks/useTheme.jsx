import { createContext, useCallback, useContext, useLayoutEffect, useMemo, useState } from "react";
import { useToast } from "@/components/ui/toast";
import { DEFAULT_THEME, isThemeId, THEME_STORAGE_KEY } from "@/lib/themes";

const ThemeContext = createContext(null);

function readTheme() {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    return isThemeId(saved) ? saved : DEFAULT_THEME;
  } catch {
    return DEFAULT_THEME;
  }
}

export function ThemeProvider({ children }) {
  const [theme, setThemeState] = useState(readTheme);
  const toast = useToast();

  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  const setTheme = useCallback((nextTheme) => {
    if (!isThemeId(nextTheme)) throw new RangeError(`Unknown theme: ${nextTheme}`);
    setThemeState(nextTheme);
    document.documentElement.dataset.theme = nextTheme;
    try {
      localStorage.setItem(THEME_STORAGE_KEY, nextTheme);
    } catch {
      toast.show({ message: "Theme changed for this visit, but couldn't be saved." });
    }
  }, [toast]);

  const value = useMemo(() => ({ theme, setTheme }), [theme, setTheme]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) throw new Error("useTheme must be used inside ThemeProvider");
  return context;
}
