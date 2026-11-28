import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type {
  AccessibilityProfile,
  AppSettings,
  ReadingPreferences,
  ThemeMode,
} from '../types/platform';
import { normalizeAppLanguage } from '../i18n/translations';

const STORAGE_KEY = 'accessibility_copilot_settings_v5';
const LEGACY_STORAGE_KEY = 'accessibility_copilot_settings_v4';

export const DEFAULT_READING_PREFS: ReadingPreferences = {
  fontFamily: 'lexend',
  fontSize: 20,
  letterSpacing: 0.03,
  wordSpacing: 0.1,
  lineHeight: 1.75,
  theme: 'warm-cream',
  readingRuler: false,
  lineFocus: false,
  paragraphFocus: false,
};

export const DEFAULT_SETTINGS: AppSettings = {
  appLanguage: 'hinglish',
  aiLanguage: 'hinglish',
  speechLanguage: 'hinglish',
  signLanguage: 'ISL',
  avatarAppearance: 'female',
  themeMode: 'light',
  voiceURI: '',
  speechRate: 0.95,
  speechVolume: 1.0,
  autoSpeak: true,
  voiceAssistantEnabled: true,
  highContrast: false,
  textSize: 'normal',
  fontPreference: 'default',
  lineSpacing: 'normal',
  reducedMotion: false,
  selectedProfile: null,
  selectedProfiles: [],
  onboardingCompleted: false,
  reading: DEFAULT_READING_PREFS,
};

function normalizeThemeMode(raw: unknown): ThemeMode {
  return raw === 'dark' ? 'dark' : 'light';
}

function loadInitialSettings(): AppSettings {
  if (typeof window === 'undefined') return DEFAULT_SETTINGS;
  try {
    const currentRaw = window.localStorage.getItem(STORAGE_KEY);
    if (currentRaw) {
      const parsed = JSON.parse(currentRaw) as Partial<AppSettings>;
      return {
        ...DEFAULT_SETTINGS,
        ...parsed,
        appLanguage: normalizeAppLanguage(parsed.appLanguage),
        aiLanguage: normalizeAppLanguage(parsed.aiLanguage),
        speechLanguage: normalizeAppLanguage(parsed.speechLanguage),
        voiceAssistantEnabled: parsed.voiceAssistantEnabled !== false,
        themeMode: normalizeThemeMode(parsed.themeMode),
        selectedProfiles: Array.isArray(parsed.selectedProfiles)
          ? parsed.selectedProfiles
          : parsed.selectedProfile
            ? [parsed.selectedProfile]
            : [],
        reading: {
          ...DEFAULT_READING_PREFS,
          ...(parsed.reading ?? {}),
        },
      };
    }

    const legacyRaw = window.localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!legacyRaw) return DEFAULT_SETTINGS;
    const legacy = JSON.parse(legacyRaw) as Partial<AppSettings>;
    return {
      ...DEFAULT_SETTINGS,
      ...legacy,
      // Apply the new Hinglish default on migration while preserving theme, sign language & other prefs
      appLanguage: 'hinglish',
      aiLanguage: 'hinglish',
      speechLanguage: 'hinglish',
      voiceAssistantEnabled: legacy.voiceAssistantEnabled !== false,
      themeMode: normalizeThemeMode(legacy.themeMode),
      selectedProfiles: Array.isArray(legacy.selectedProfiles)
        ? legacy.selectedProfiles
        : legacy.selectedProfile
          ? [legacy.selectedProfile]
          : [],
      reading: {
        ...DEFAULT_READING_PREFS,
        ...(legacy.reading ?? {}),
      },
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

interface SettingsContextValue {
  settings: AppSettings;
  updateSettings: (patch: Partial<AppSettings>) => void;
  updateReading: (patch: Partial<ReadingPreferences>) => void;
  applyProfilePreset: (profile: AccessibilityProfile) => string;
  applyMultipleProfiles: (profiles: AccessibilityProfile[]) => string;
  resetSettings: () => void;
}

const SettingsContext = createContext<SettingsContextValue | null>(null);

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<AppSettings>(loadInitialSettings);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // Ignore storage quota errors
    }
  }, [settings]);

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-theme', settings.themeMode);
    root.classList.toggle('dark', settings.themeMode === 'dark');
    root.lang =
      settings.appLanguage === 'english'
        ? 'en'
        : settings.appLanguage === 'hindi'
          ? 'hi'
          : 'hi-Latn';
    root.setAttribute('data-high-contrast', String(settings.highContrast));
    root.setAttribute('data-reduced-motion', String(settings.reducedMotion));
    root.setAttribute('data-font-mode', settings.fontPreference);

    const fontPx =
      settings.textSize === 'xlarge'
        ? '19px'
        : settings.textSize === 'large'
          ? '17.5px'
          : '16px';
    root.style.setProperty('--app-font-scale', fontPx);

    const lh =
      settings.lineSpacing === 'loose'
        ? '1.9'
        : settings.lineSpacing === 'relaxed'
          ? '1.7'
          : '1.5';
    document.body.style.lineHeight = lh;
  }, [
    settings.themeMode,
    settings.appLanguage,
    settings.highContrast,
    settings.reducedMotion,
    settings.fontPreference,
    settings.textSize,
    settings.lineSpacing,
  ]);

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => ({
      ...prev,
      ...patch,
      ...(patch.appLanguage !== undefined
        ? { appLanguage: normalizeAppLanguage(patch.appLanguage) }
        : {}),
      ...(patch.aiLanguage !== undefined
        ? { aiLanguage: normalizeAppLanguage(patch.aiLanguage) }
        : {}),
      ...(patch.speechLanguage !== undefined
        ? { speechLanguage: normalizeAppLanguage(patch.speechLanguage) }
        : {}),
      ...(patch.themeMode !== undefined
        ? { themeMode: normalizeThemeMode(patch.themeMode) }
        : {}),
    }));
  }, []);

  const updateReading = useCallback((patch: Partial<ReadingPreferences>) => {
    setSettings((prev) => ({
      ...prev,
      reading: { ...prev.reading, ...patch },
    }));
  }, []);

  const applyMultipleProfiles = useCallback((profiles: AccessibilityProfile[]): string => {
    const unique = Array.from(new Set(profiles));
    const primary: AccessibilityProfile =
      unique.length > 1
        ? 'multiple'
        : unique[0] ?? 'other';

    setSettings((prev) => {
      const next: AppSettings = {
        ...prev,
        selectedProfile: primary,
        selectedProfiles: unique,
        onboardingCompleted: true,
        autoSpeak: true,
      };
      if (unique.includes('blind')) {
        next.textSize = prev.textSize === 'normal' ? 'large' : prev.textSize;
      }
      if (unique.includes('dyslexia')) {
        next.fontPreference = 'lexend';
        next.lineSpacing = 'relaxed';
        next.reading = {
          ...prev.reading,
          fontFamily: 'lexend',
          readingRuler: true,
        };
      }
      return next;
    });

    if (unique.length === 1) {
      switch (unique[0]) {
        case 'blind':
          return '/vision';
        case 'deaf':
          return '/sign';
        case 'dyslexia':
          return '/reading';
        case 'speech':
          return '/speech';
        case 'multiple':
          return '/chat';
        case 'other':
        default:
          return '/settings';
      }
    }

    if (unique.includes('blind')) return '/vision';
    if (unique.includes('deaf')) return '/sign';
    if (unique.includes('dyslexia')) return '/reading';
    if (unique.includes('speech')) return '/speech';
    return '/chat';
  }, []);

  const applyProfilePreset = useCallback(
    (profile: AccessibilityProfile): string => {
      return applyMultipleProfiles([profile]);
    },
    [applyMultipleProfiles]
  );

  const resetSettings = useCallback(() => {
    setSettings(DEFAULT_SETTINGS);
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore
    }
  }, []);

  const value = useMemo(
    () => ({
      settings,
      updateSettings,
      updateReading,
      applyProfilePreset,
      applyMultipleProfiles,
      resetSettings,
    }),
    [settings, updateSettings, updateReading, applyProfilePreset, applyMultipleProfiles, resetSettings]
  );

  return (
    <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>
  );
}

export function useSettings(): SettingsContextValue {
  const ctx = useContext(SettingsContext);
  if (!ctx) {
    throw new Error('useSettings must be used inside SettingsProvider');
  }
  return ctx;
}
