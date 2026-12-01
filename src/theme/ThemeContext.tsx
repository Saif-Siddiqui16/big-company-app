import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { LightColors, DarkColors, ThemeColors } from './colors';

const THEME_STORAGE_KEY = '@bigcompany_dark_theme';

interface ThemeContextValue {
  isDark: boolean;
  colors: ThemeColors;
  toggleTheme: () => void;
  setDarkTheme: (value: boolean) => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  isDark: false,
  colors: LightColors,
  toggleTheme: () => {},
  setDarkTheme: () => {},
});

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isDark, setIsDark] = useState<boolean>(false);

  useEffect(() => {
    const loadTheme = async () => {
      try {
        const saved = await AsyncStorage.getItem(THEME_STORAGE_KEY);
        if (saved === 'true') {
          setIsDark(true);
        }
      } catch {
        // Default to light theme if storage fails
      }
    };
    loadTheme();
  }, []);

  const setDarkTheme = useCallback(async (value: boolean) => {
    setIsDark(value);
    try {
      await AsyncStorage.setItem(THEME_STORAGE_KEY, value ? 'true' : 'false');
    } catch {
      // Ignore storage write error
    }
  }, []);

  const toggleTheme = useCallback(() => {
    setDarkTheme(!isDark);
  }, [isDark, setDarkTheme]);

  const colors = isDark ? DarkColors : LightColors;

  return (
    <ThemeContext.Provider value={{ isDark, colors, toggleTheme, setDarkTheme }}>
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = () => useContext(ThemeContext);
