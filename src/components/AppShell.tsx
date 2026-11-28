import { useState, type ReactNode } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  BookOpen,
  Bot,
  Eye,
  Hand,
  Home,
  Menu,
  MessageSquare,
  Settings,
  UserRound,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { BrandMarkIcon } from './AccessibilityIllustrations';
import { OfflineIndicator, PWAInstallButton } from './PWAControls';
import { useSettings } from '../context/SettingsContext';
import { useSpeechSynthesis } from '../hooks/useSpeechSynthesis';
import type { SpokenLanguage } from '../types/platform';

const NAV_ITEMS = [
  { to: '/', label: 'Home', icon: Home, end: true },
  { to: '/vision', label: 'Vision', icon: Eye, end: false },
  { to: '/chat', label: 'AI Chat', icon: Bot, end: false },
  { to: '/sign', label: 'Sign', icon: Hand, end: false },
  { to: '/two-way', label: 'Two-Way', icon: MessageSquare, end: false },
  { to: '/avatar', label: '3D Avatar', icon: UserRound, end: false },
  { to: '/reading', label: 'Reading', icon: BookOpen, end: false },
  { to: '/speech', label: 'Speech', icon: Volume2, end: false },
  { to: '/settings', label: 'Settings', icon: Settings, end: false },
] as const;

const MOBILE_PRIMARY = [
  { to: '/', label: 'Home', icon: Home, end: true },
  { to: '/vision', label: 'Vision', icon: Eye, end: false },
  { to: '/chat', label: 'AI Chat', icon: Bot, end: false },
  { to: '/sign', label: 'Sign', icon: Hand, end: false },
] as const;

const MOBILE_MORE = [
  { to: '/two-way', label: 'Two-Way Sign Bridge', desc: 'Face-to-face sign & voice dialogue', icon: MessageSquare },
  { to: '/avatar', label: '3D Sign Avatar', desc: 'ASL, BSL & ISL 3D sign studio', icon: UserRound },
  { to: '/reading', label: 'Reading Assistant', desc: 'Simplify text & read aloud', icon: BookOpen },
  { to: '/speech', label: 'Speech Assistance', desc: 'Type or tap phrases to speak aloud', icon: Volume2 },
  { to: '/settings', label: 'Settings', desc: 'Hindi/English voice, display & diagnostics', icon: Settings },
] as const;

const SPOKEN_LABELS: Record<SpokenLanguage, string> = {
  hinglish: 'Hinglish',
  hindi: 'हिन्दी',
  english: 'EN',
};

export default function AppShell({ children }: { children: ReactNode }) {
  const { settings, updateSettings } = useSettings();
  const speech = useSpeechSynthesis();
  const [moreOpen, setMoreOpen] = useState(false);
  const location = useLocation();

  const isMoreActive = MOBILE_MORE.some((item) => location.pathname === item.to);

  return (
    <div className="min-h-screen bg-[#F2F8FC] text-[#24262B] pb-20 md:pb-10">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-xl focus:bg-[#24B32B] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
      >
        Skip to main content
      </a>

      {/* Clean White Top Navigation Bar with Bright Green Active Tabs */}
      <header className="sticky top-0 z-30 border-b border-[#E2E8EC] bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-6 py-3">
          {/* Brand Wordmark */}
          <NavLink
            to="/"
            className="flex items-center gap-2.5 shrink-0 rounded-lg"
          >
            <BrandMarkIcon className="h-8 w-8 shrink-0" />
            <span className="font-display text-base sm:text-lg font-bold tracking-tight text-[#24262B] whitespace-nowrap">
              Accessibility Copilot
            </span>
          </NavLink>

          {/* Desktop Navigation — Green Active Block matching Reference */}
          <nav
            aria-label="Primary modules"
            className="hidden min-[1340px]:flex items-center gap-1"
          >
            {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  `flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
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

          {/* Right Global Utility Controls */}
          <div className="flex items-center gap-2 shrink-0">
            <div
              role="group"
              aria-label="Spoken & AI language"
              className="hidden sm:flex items-center rounded-xl border border-[#E2E8EC] bg-[#F2F8FC] p-0.5"
            >
              {(['hinglish', 'hindi', 'english'] as SpokenLanguage[]).map((lang) => {
                const active = settings.appLanguage === lang;
                return (
                  <button
                    key={lang}
                    type="button"
                    onClick={() =>
                      updateSettings({
                        appLanguage: lang,
                        aiLanguage: lang,
                        speechLanguage: lang,
                      })
                    }
                    aria-pressed={active}
                    className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[#24B32B] text-white'
                        : 'text-[#777D87] hover:text-[#24262B]'
                    }`}
                  >
                    {SPOKEN_LABELS[lang]}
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
              aria-label={settings.autoSpeak ? 'Mute automatic speech' : 'Enable automatic speech'}
              className={`btn-ac btn-ac-sm px-3 text-xs whitespace-nowrap ${
                settings.autoSpeak ? 'btn-ac-secondary' : 'btn-ac-surface'
              }`}
            >
              {settings.autoSpeak ? (
                <Volume2 className="h-3.5 w-3.5 text-[#168C24]" aria-hidden="true" />
              ) : (
                <VolumeX className="h-3.5 w-3.5 text-[#777D87]" aria-hidden="true" />
              )}
              <span className="hidden sm:inline">{settings.autoSpeak ? 'Voice On' : 'Muted'}</span>
            </button>
          </div>
        </div>

        {/* Tablet & Standard-Laptop Secondary Nav Strip (md to 1339px) */}
        <nav
          aria-label="Secondary navigation"
          className="hidden md:max-[1339px]:flex items-center justify-center gap-1 border-t border-[#E2E8EC] bg-[#F2F8FC]/90 px-4 py-1.5 overflow-x-auto"
        >
          {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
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

      {/* Mobile Bottom Navigation Bar — Exact Green Active Tab Block matching Reference Image */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-[#E2E8EC] bg-white shadow-[0_-6px_20px_-10px_rgba(36,38,43,0.12)] md:hidden"
      >
        <div className="grid grid-cols-5 px-1.5">
          {MOBILE_PRIMARY.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              onClick={() => setMoreOpen(false)}
              className={({ isActive }) =>
                `flex min-h-[58px] flex-col items-center justify-center gap-1 rounded-t-xl px-1 text-[11px] font-semibold transition-colors ${
                  isActive
                    ? 'bg-[#24B32B] text-white'
                    : 'text-[#777D87] hover:text-[#24262B]'
                }`
              }
            >
              <Icon className="h-4.5 w-4.5" aria-hidden="true" />
              <span>{label}</span>
            </NavLink>
          ))}

          <button
            type="button"
            onClick={() => setMoreOpen((v) => !v)}
            aria-expanded={moreOpen}
            aria-label="Open more accessibility tools"
            className={`flex min-h-[58px] flex-col items-center justify-center gap-1 rounded-t-xl px-1 text-[11px] font-semibold transition-colors ${
              moreOpen || isMoreActive
                ? 'bg-[#24B32B] text-white'
                : 'text-[#777D87] hover:text-[#24262B]'
            }`}
          >
            {moreOpen ? <X className="h-4.5 w-4.5" /> : <Menu className="h-4.5 w-4.5" />}
            <span>More</span>
          </button>
        </div>
      </nav>

      {/* Mobile Overflow Menu Drawer */}
      {moreOpen && (
        <div
          className="fixed inset-0 z-40 flex items-end bg-[#292B31]/55 backdrop-blur-xs md:hidden"
          onClick={() => setMoreOpen(false)}
        >
          <div
            role="dialog"
            aria-label="More accessibility features"
            className="w-full rounded-t-3xl bg-white p-5 pb-7 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <span className="font-display text-base font-bold text-[#24262B]">
                More Accessibility Tools
              </span>
              <button
                type="button"
                onClick={() => setMoreOpen(false)}
                aria-label="Close menu"
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#E2E8EC] bg-[#F2F8FC] text-[#24262B]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-2">
              {MOBILE_MORE.map(({ to, label, desc, icon: Icon }) => (
                <NavLink
                  key={to}
                  to={to}
                  onClick={() => setMoreOpen(false)}
                  className={({ isActive }) =>
                    `flex items-center gap-3 rounded-xl border p-3.5 transition-colors ${
                      isActive
                        ? 'border-[#24B32B] bg-[#E8F6E8] text-[#24262B]'
                        : 'border-[#E2E8EC] bg-white hover:bg-[#F2F8FC] text-[#24262B]'
                    }`
                  }
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E8F6E8] text-[#168C24]">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span className="min-w-0">
                    <span className="block font-display text-sm font-bold">{label}</span>
                    <span className="block text-xs text-[#777D87]">{desc}</span>
                  </span>
                </NavLink>
              ))}
            </div>
          </div>
        </div>
      )}

      <OfflineIndicator />
    </div>
  );
}
