import type { ReactNode } from 'react';
import { NavLink } from 'react-router-dom';
import {
  BookOpen,
  Eye,
  MessageSquare,
  Settings,
  UserRound,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { BrandMarkIcon } from './AccessibilityIllustrations';
import LiveVoiceAssistantBar from './LiveVoiceAssistantBar';
import { OfflineIndicator, PWAInstallButton } from './PWAControls';
import { useSettings } from '../context/SettingsContext';
import { useSpeechSynthesis } from '../hooks/useSpeechSynthesis';
import { getUiStrings, normalizeAppLanguage, type AppUiLanguage } from '../i18n/translations';

const LANGUAGE_OPTIONS: Array<{ code: AppUiLanguage; label: string }> = [
  { code: 'hinglish', label: 'Hinglish' },
  { code: 'hindi', label: 'हिन्दी' },
  { code: 'english', label: 'EN' },
];

export default function AppShell({ children }: { children: ReactNode }) {
  const { settings, updateSettings } = useSettings();
  const speech = useSpeechSynthesis();
  const activeLang = normalizeAppLanguage(settings.appLanguage);
  const t = getUiStrings(activeLang);

  const navItems = [
    { to: '/vision', label: t.nav.vision, icon: Eye },
    { to: '/two-way', label: t.nav.twoWay, icon: MessageSquare },
    { to: '/avatar', label: t.nav.avatar, icon: UserRound },
    { to: '/reading', label: t.nav.reading, icon: BookOpen },
    { to: '/speech', label: t.nav.speech, icon: Volume2 },
  ] as const;

  return (
    <div className="app-shell-canvas min-h-screen bg-[#F2F8FC] text-[#24262B] pb-20 md:pb-10">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-xl focus:bg-[#24B32B] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
      >
        {t.skipToContent}
      </a>

      {/* Clean Top Navigation Bar with Bright Green Active Tabs & Subtle Top-Right Settings Gear */}
      <header className="sticky top-0 z-30 border-b border-[#E2E8EC] bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-6 py-3">
          {/* Brand Wordmark (navigates to landing) */}
          <NavLink
            to="/"
            className="flex items-center gap-2.5 shrink-0 rounded-lg"
          >
            <BrandMarkIcon className="h-8 w-8 shrink-0" />
            <span className="font-display text-base sm:text-lg font-bold tracking-tight text-[#24262B] whitespace-nowrap">
              {t.brandName}
            </span>
          </NavLink>

          {/* Desktop Navigation — Vision, Two-Way, 3D Avatar, Reading, Speech */}
          <nav
            aria-label="Primary modules"
            className="hidden lg:flex items-center gap-1"
          >
            {navItems.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) =>
                  `flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'bg-[#24B32B] text-white shadow-xs'
                      : 'text-[#777D87] hover:bg-[#E8F6E8] hover:text-[#168C24]'
                  }`
                }
              >
                <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{label}</span>
              </NavLink>
            ))}
          </nav>

          {/* Right Global Utility Controls + Small Subtle Top-Right Settings Gear Icon */}
          <div className="flex items-center gap-2 shrink-0">
            <div
              role="group"
              aria-label={t.nav.languageGroupAria}
              className="flex items-center rounded-xl border border-[#E2E8EC] bg-[#F2F8FC] p-0.5"
            >
              {LANGUAGE_OPTIONS.map((lang) => {
                const active = activeLang === lang.code;
                return (
                  <button
                    key={lang.code}
                    type="button"
                    data-testid={`header-lang-${lang.code}`}
                    onClick={() =>
                      updateSettings({
                        appLanguage: lang.code,
                        aiLanguage: lang.code,
                        speechLanguage: lang.code,
                      })
                    }
                    aria-pressed={active}
                    className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-[#24B32B] text-white'
                        : 'text-[#777D87] hover:text-[#24262B]'
                    }`}
                  >
                    {lang.label}
                  </button>
                );
              })}
            </div>

            <PWAInstallButton compact />

            {/* Global Voice Toggle */}
            <button
              type="button"
              onClick={() => {
                if (settings.autoSpeak) speech.stop();
                updateSettings({ autoSpeak: !settings.autoSpeak });
              }}
              aria-pressed={settings.autoSpeak}
              aria-label={settings.autoSpeak ? t.nav.muteSpeechAria : t.nav.enableSpeechAria}
              className={`btn-ac btn-ac-sm px-3 text-xs whitespace-nowrap ${
                settings.autoSpeak ? 'btn-ac-secondary' : 'btn-ac-surface'
              }`}
            >
              {settings.autoSpeak ? (
                <Volume2 className="h-3.5 w-3.5 text-[#168C24]" aria-hidden="true" />
              ) : (
                <VolumeX className="h-3.5 w-3.5 text-[#777D87]" aria-hidden="true" />
              )}
              <span className="hidden sm:inline">
                {settings.autoSpeak ? t.nav.voiceOn : t.nav.muted}
              </span>
            </button>

            {/* Small, subtle Settings Gear Icon in the top-right corner */}
            <NavLink
              to="/settings"
              data-testid="top-settings-btn"
              aria-label={t.nav.openSettingsAria}
              title={t.nav.settings}
              className={({ isActive }) =>
                `flex h-9 w-9 items-center justify-center rounded-xl transition-colors shrink-0 ${
                  isActive
                    ? 'bg-[#24B32B] text-white'
                    : 'text-[#777D87] hover:bg-[#E8F6E8] hover:text-[#168C24]'
                }`
              }
            >
              <Settings className="h-4.5 w-4.5" aria-hidden="true" />
            </NavLink>
          </div>
        </div>

        {/* Tablet Secondary Nav Strip (md to lg) */}
        <nav
          aria-label="Secondary navigation"
          className="hidden md:flex lg:hidden items-center justify-center gap-1 border-t border-[#E2E8EC] bg-[#F2F8FC]/90 px-4 py-1.5 overflow-x-auto"
        >
          {navItems.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                `flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  isActive
                    ? 'bg-[#24B32B] text-white'
                    : 'text-[#777D87] hover:bg-[#E8F6E8] hover:text-[#168C24]'
                }`
              }
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>
      </header>

      {/* Main Content */}
      <main id="main-content" className="mx-auto max-w-[1440px] px-4 sm:px-6 py-6 sm:py-8">
        {children}
      </main>

      {/* Mobile Bottom Navigation Bar — 5 Clean Core Modules */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-[#E2E8EC] bg-white shadow-[0_-6px_20px_-10px_rgba(36,38,43,0.12)] md:hidden"
      >
        <div className="grid grid-cols-5 px-1.5">
          {navItems.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                `flex min-h-[58px] flex-col items-center justify-center gap-1 rounded-t-xl px-1 text-[11px] font-semibold transition-colors ${
                  isActive
                    ? 'bg-[#24B32B] text-white'
                    : 'text-[#777D87] hover:text-[#24262B]'
                }`
              }
            >
              <Icon className="h-4.5 w-4.5" aria-hidden="true" />
              <span className="truncate max-w-full">{label}</span>
            </NavLink>
          ))}
        </div>
      </nav>

      <LiveVoiceAssistantBar />
      <OfflineIndicator />
    </div>
  );
}
