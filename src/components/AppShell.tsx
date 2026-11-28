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
import { stopSpeaking } from '../services/speechService';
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
  { to: '/two-way', label: 'Two-Way Sign Bridge', desc: 'Deaf & hearing live face-to-face dialogue', icon: MessageSquare },
  { to: '/avatar', label: '3D Sign Language Studio', desc: 'Articulated ASL/BSL/ISL 3D interpreter', icon: UserRound },
  { to: '/reading', label: 'Reading Assistant', desc: 'Dyslexia-friendly Lexend, simplify & read aloud', icon: BookOpen },
  { to: '/speech', label: 'Speech Assistance', desc: 'Type or tap visual board to speak naturally', icon: Volume2 },
  { to: '/settings', label: 'Settings & Accessibility', desc: 'Hindi/English voice, contrast, diagnostics & PWA', icon: Settings },
] as const;

const SPOKEN_LABELS: Record<SpokenLanguage, string> = {
  hinglish: 'Hinglish',
  hindi: 'हिन्दी',
  english: 'EN',
};

export default function AppShell({ children }: { children: ReactNode }) {
  const { settings, updateSettings } = useSettings();
  const [moreOpen, setMoreOpen] = useState(false);
  const location = useLocation();

  const isMoreActive = MOBILE_MORE.some((item) => location.pathname === item.to);

  return (
    <div className="min-h-screen bg-[#09090B] text-[#F7F4F7] pb-20 md:pb-8">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-[#FF2D75] focus:px-4 focus:py-2 focus:text-sm focus:font-bold focus:text-white"
      >
        Skip to main content
      </a>

      {/* Liquid Retina Top Header */}
      <header className="sticky top-0 z-30 border-b border-[#F7F4F7]/10 bg-[#09090B]/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-3 px-3 sm:px-5 py-2.5">
          {/* Brand Wordmark */}
          <NavLink
            to="/"
            className="flex items-center gap-2.5 shrink-0 rounded-lg"
          >
            <BrandMarkIcon className="h-8 w-8 shrink-0" />
            <span className="font-display text-base sm:text-lg font-extrabold tracking-tight text-[#F7F4F7] whitespace-nowrap">
              Accessibility Copilot
            </span>
          </NavLink>

          {/* Desktop Navigation */}
          <nav
            aria-label="Primary modules"
            className="hidden xl:flex items-center gap-1 rounded-xl border border-[#F7F4F7]/10 bg-[#151419]/90 p-1"
          >
            {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  `flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'bg-[#FF2D75] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.35),0_2px_10px_-2px_rgba(255,45,117,0.65)]'
                      : 'text-[#A6A1AA] hover:bg-[#201D24] hover:text-[#F7F4F7]'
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
              className="hidden sm:flex items-center rounded-lg border border-[#F7F4F7]/10 bg-[#151419] p-0.5"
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
                    className={`rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[#201D24] text-[#FF4D9D] shadow-[inset_0_1px_0_rgba(255,255,255,0.1)]'
                        : 'text-[#A6A1AA] hover:text-[#F7F4F7]'
                    }`}
                  >
                    {SPOKEN_LABELS[lang]}
                  </button>
                );
              })}
            </div>

            <PWAInstallButton compact />

            {/* Global Voice Toggle (TTS available across ALL accessibility modes) */}
            <button
              type="button"
              onClick={() => {
                if (settings.autoSpeak) stopSpeaking();
                updateSettings({ autoSpeak: !settings.autoSpeak });
              }}
              aria-pressed={settings.autoSpeak}
              aria-label={settings.autoSpeak ? 'Mute automatic speech' : 'Enable automatic speech'}
              className={`btn-3d btn-3d-sm px-3 text-xs whitespace-nowrap ${
                settings.autoSpeak ? 'btn-3d-secondary' : 'btn-3d-surface'
              }`}
            >
              {settings.autoSpeak ? (
                <Volume2 className="h-3.5 w-3.5 text-[#FF4D9D]" aria-hidden="true" />
              ) : (
                <VolumeX className="h-3.5 w-3.5 text-[#A6A1AA]" aria-hidden="true" />
              )}
              <span className="hidden sm:inline">{settings.autoSpeak ? 'Voice On' : 'Muted'}</span>
            </button>
          </div>
        </div>

        {/* Tablet & Small-Laptop Secondary Nav Strip (md to xl) */}
        <nav
          aria-label="Secondary navigation"
          className="hidden md:flex xl:hidden items-center justify-center gap-1 border-t border-[#F7F4F7]/8 bg-[#151419]/90 px-3 py-1.5 overflow-x-auto"
        >
          {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'bg-[#FF2D75] text-white'
                    : 'text-[#A6A1AA] hover:bg-[#201D24] hover:text-[#F7F4F7]'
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
      <main id="main-content" className="mx-auto max-w-[1440px] px-3 sm:px-5 py-5 sm:py-7">
        {children}
      </main>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-[#F7F4F7]/12 bg-[#09090B]/95 backdrop-blur-xl md:hidden"
      >
        <div className="grid grid-cols-5 px-1.5 py-1.5 gap-1">
          {MOBILE_PRIMARY.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              onClick={() => setMoreOpen(false)}
              className={({ isActive }) =>
                `flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[11px] font-semibold transition-colors ${
                  isActive
                    ? 'bg-[#FF2D75] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.3)]'
                    : 'text-[#A6A1AA] hover:bg-[#151419] hover:text-[#F7F4F7]'
                }`
              }
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              <span>{label}</span>
            </NavLink>
          ))}

          <button
            type="button"
            onClick={() => setMoreOpen((v) => !v)}
            aria-expanded={moreOpen}
            aria-label="Open more accessibility tools"
            className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[11px] font-semibold transition-colors ${
              moreOpen || isMoreActive
                ? 'bg-[#D946EF] text-white'
                : 'text-[#A6A1AA] hover:bg-[#151419] hover:text-[#F7F4F7]'
            }`}
          >
            {moreOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            <span>More</span>
          </button>
        </div>
      </nav>

      {/* Mobile Overflow Menu Drawer */}
      {moreOpen && (
        <div
          className="fixed inset-0 z-40 flex items-end bg-black/70 backdrop-blur-sm md:hidden"
          onClick={() => setMoreOpen(false)}
        >
          <div
            role="dialog"
            aria-label="More accessibility features"
            className="liquid-surface w-full rounded-t-2xl p-4 pb-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <span className="font-display text-base font-bold text-[#F7F4F7]">
                More Accessibility Tools
              </span>
              <button
                type="button"
                onClick={() => setMoreOpen(false)}
                aria-label="Close menu"
                className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#201D24] text-[#F7F4F7]"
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
                        ? 'border-[#FF2D75] bg-[#FF2D75]/18 text-[#F7F4F7]'
                        : 'border-[#F7F4F7]/10 bg-[#151419] text-[#F7F4F7]'
                    }`
                  }
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#201D24] text-[#FF4D9D]">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span className="min-w-0">
                    <span className="block font-display text-sm font-bold">{label}</span>
                    <span className="block text-xs text-[#A6A1AA]">{desc}</span>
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
