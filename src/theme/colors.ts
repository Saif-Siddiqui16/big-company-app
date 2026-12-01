export const LightColors = {
  // Brand & Consumer Primary
  primary: '#10b981', // Emerald green from web app
  primaryDark: '#059669',
  primaryLight: '#ecfdf5',
  primaryLighter: '#d1fae5',

  // Accent & Secondary
  accent: '#f97316', // Orange from BIG Logo
  accentDark: '#ea580c',
  accentLight: '#ffedd5',

  // Wallet Gradients (Exact match from web app Screenshot 5)
  purpleGradientStart: '#667eea',
  purpleGradientEnd: '#764ba2',

  greenGradientStart: '#10b981',
  greenGradientEnd: '#059669',

  // Neutral Colors
  background: '#f8fafc',
  surface: '#ffffff',
  surfaceElevated: '#ffffff',
  card: '#ffffff',
  inputBg: '#ffffff',
  border: '#e2e8f0',
  borderLight: '#f1f5f9',

  // Typography
  textPrimary: '#0f172a',
  textSecondary: '#64748b',
  textMuted: '#94a3b8',
  textInverse: '#ffffff',

  // Status & Feedback
  success: '#10b981',
  successLight: '#dcfce7',
  warning: '#f59e0b',
  warningLight: '#fef3c7',
  danger: '#ef4444',
  dangerLight: '#fee2e2',
  info: '#3b82f6',
  infoLight: '#eff6ff',

  // USSD & Misc
  ussdBlue: '#e0f2fe',
  ussdBorder: '#bae6fd',
  ussdText: '#0369a1',

  // Shadows
  shadow: '#000000',
};

export const DarkColors: typeof LightColors = {
  // Brand & Consumer Primary
  primary: '#10b981',
  primaryDark: '#059669',
  primaryLight: '#064e3b',
  primaryLighter: '#065f46',

  // Accent & Secondary
  accent: '#f97316',
  accentDark: '#ea580c',
  accentLight: '#431407',

  // Wallet Gradients
  purpleGradientStart: '#667eea',
  purpleGradientEnd: '#764ba2',

  greenGradientStart: '#10b981',
  greenGradientEnd: '#059669',

  // Neutral Colors
  background: '#0b1120',
  surface: '#111827',
  surfaceElevated: '#1e293b',
  card: '#1e293b',
  inputBg: '#0f172a',
  border: '#334155',
  borderLight: '#1e293b',

  // Typography
  textPrimary: '#f8fafc',
  textSecondary: '#cbd5e1',
  textMuted: '#94a3b8',
  textInverse: '#ffffff',

  // Status & Feedback
  success: '#10b981',
  successLight: '#064e3b',
  warning: '#f59e0b',
  warningLight: '#451a03',
  danger: '#ef4444',
  dangerLight: '#450a0a',
  info: '#3b82f6',
  infoLight: '#172554',

  // USSD & Misc
  ussdBlue: '#0c2d48',
  ussdBorder: '#1e4e79',
  ussdText: '#7dd3fc',

  // Shadows
  shadow: '#000000',
};

// Backwards-compatible default export for static StyleSheets
export const Colors = LightColors;

export type ThemeColors = typeof LightColors;

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
};

export const BorderRadius = {
  sm: 6,
  md: 10,
  lg: 14,
  xl: 18,
  full: 9999,
};
