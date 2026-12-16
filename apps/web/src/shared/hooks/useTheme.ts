import { useContext } from 'react';
import { ThemeContext, type ResolvedTheme, type ThemePreference } from '../ui/theme-provider';

export type { ResolvedTheme, ThemePreference };

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) throw new Error('useTheme must be used inside ThemeProvider');
  return context;
}
