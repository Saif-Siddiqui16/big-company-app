import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import {
  Alert,
  AlertButton,
  Modal,
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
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

interface ThemedAlertState {
  visible: boolean;
  title: string;
  message?: string;
  buttons: AlertButton[];
}

const getAlertVisuals = (title: string, isDark: boolean) => {
  const t = title.toLowerCase();
  if (
    t.includes('error') ||
    t.includes('failed') ||
    t.includes('invalid') ||
    t.includes('required') ||
    t.includes('insufficient') ||
    t.includes('cannot') ||
    t.includes('denied') ||
    t.includes('rejected')
  ) {
    return {
      icon: 'alert-circle' as const,
      color: isDark ? '#f87171' : '#dc2626',
      bg: isDark ? '#450a0a' : '#fef2f2',
      btnBg: isDark ? '#991b1b' : '#dc2626',
    };
  }
  if (
    t.includes('success') ||
    t.includes('sent') ||
    t.includes('updated') ||
    t.includes('created') ||
    t.includes('copied') ||
    t.includes('confirmed') ||
    t.includes('placed') ||
    t.includes('completed')
  ) {
    return {
      icon: 'checkmark-circle' as const,
      color: isDark ? '#34d399' : '#059669',
      bg: isDark ? '#064e3b' : '#ecfdf5',
      btnBg: isDark ? '#047857' : '#059669',
    };
  }
  return {
    icon: 'information-circle' as const,
    color: isDark ? '#60a5fa' : '#2563eb',
    bg: isDark ? '#1e3a5f' : '#eff6ff',
    btnBg: isDark ? '#1d4ed8' : '#2563eb',
  };
};

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isDark, setIsDark] = useState<boolean>(false);
  const [alertState, setAlertState] = useState<ThemedAlertState>({
    visible: false,
    title: '',
    message: '',
    buttons: [],
  });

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

  // Route all Alert.alert(...) calls through the themed modal so error/success popups match Light & Dark themes
  useEffect(() => {
    const originalAlert = Alert.alert;
    Alert.alert = (title: string, message?: string, buttons?: AlertButton[]) => {
      setAlertState({
        visible: true,
        title: title || '',
        message: message || '',
        buttons: buttons && buttons.length > 0 ? buttons : [{ text: 'OK' }],
      });
    };
    return () => {
      Alert.alert = originalAlert;
    };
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
  const alertVisuals = getAlertVisuals(alertState.title, isDark);

  const handleAlertButtonPress = (btn: AlertButton) => {
    setAlertState((prev) => ({ ...prev, visible: false }));
    if (btn.onPress) {
      btn.onPress();
    }
  };

  return (
    <ThemeContext.Provider value={{ isDark, colors, toggleTheme, setDarkTheme }}>
      {children}

      <Modal
        visible={alertState.visible}
        transparent
        animationType="fade"
        onRequestClose={() => setAlertState((prev) => ({ ...prev, visible: false }))}
      >
        <View style={alertStyles.backdrop}>
          <View
            style={[
              alertStyles.card,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <View style={[alertStyles.iconWrap, { backgroundColor: alertVisuals.bg }]}>
              <Ionicons name={alertVisuals.icon} size={28} color={alertVisuals.color} />
            </View>

            {Boolean(alertState.title) && (
              <Text style={[alertStyles.title, { color: colors.textPrimary }]}>
                {alertState.title}
              </Text>
            )}

            {Boolean(alertState.message) && (
              <Text style={[alertStyles.message, { color: colors.textSecondary }]}>
                {alertState.message}
              </Text>
            )}

            <View style={alertStyles.btnRow}>
              {alertState.buttons.map((btn, idx) => {
                const isCancel = btn.style === 'cancel';
                const isDestructive = btn.style === 'destructive';
                return (
                  <TouchableOpacity
                    key={`${btn.text || 'btn'}-${idx}`}
                    activeOpacity={0.85}
                    onPress={() => handleAlertButtonPress(btn)}
                    style={[
                      alertStyles.btn,
                      isCancel
                        ? {
                            backgroundColor: isDark ? colors.inputBg : '#f1f5f9',
                            borderWidth: 1,
                            borderColor: colors.border,
                          }
                        : {
                            backgroundColor: isDestructive
                              ? isDark
                                ? '#991b1b'
                                : '#dc2626'
                              : alertVisuals.btnBg,
                          },
                    ]}
                  >
                    <Text
                      style={[
                        alertStyles.btnText,
                        { color: isCancel ? colors.textPrimary : '#ffffff' },
                      ]}
                    >
                      {btn.text || 'OK'}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        </View>
      </Modal>
    </ThemeContext.Provider>
  );
};

const alertStyles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 340,
    borderRadius: 18,
    padding: 22,
    borderWidth: 1,
    alignItems: 'center',
  },
  iconWrap: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  title: {
    fontSize: 17,
    fontWeight: '800',
    textAlign: 'center',
  },
  message: {
    fontSize: 13,
    textAlign: 'center',
    marginTop: 8,
    lineHeight: 19,
  },
  btnRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 18,
    width: '100%',
  },
  btn: {
    flex: 1,
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnText: {
    fontSize: 14,
    fontWeight: '700',
  },
});

export const useTheme = () => useContext(ThemeContext);
