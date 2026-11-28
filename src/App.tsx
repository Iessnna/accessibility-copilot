import React, { Component, Suspense, lazy, useEffect, type ErrorInfo, type ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { SettingsProvider } from './context/SettingsContext';
import { SpeechProvider, useSpeechSynthesis } from './context/SpeechContext';
import AppShell from './components/AppShell';
import LandingOnboardingPage from './features/onboarding/LandingOnboardingPage';

const VisionAssistantPage = lazy(() => import('./features/vision/VisionAssistantPage'));
const UniversalChatPage = lazy(() => import('./features/chat/UniversalChatPage'));
const SignCommunicationPage = lazy(() => import('./features/sign/SignCommunicationPage'));
const TwoWaySignPage = lazy(() => import('./features/two-way-conversation/TwoWaySignPage'));
const SignAvatarPage = lazy(() => import('./features/sign-avatar/SignAvatarPage'));
const ReadingAssistantPage = lazy(() => import('./features/reading/ReadingAssistantPage'));
const SpeechAssistancePage = lazy(() => import('./features/speech/SpeechAssistancePage'));
const SettingsPage = lazy(() => import('./features/settings/SettingsPage'));

function RouteScrollAndSpeechReset() {
  const { pathname } = useLocation();
  const { stop } = useSpeechSynthesis();

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0 });
    stop();
  }, [pathname, stop]);

  return null;
}

function PageLoader() {
  return (
    <div
      className="flex min-h-[60vh] flex-col items-center justify-center gap-4 px-6 py-16 text-center"
      role="status"
      aria-live="polite"
    >
      <div className="h-11 w-11 animate-spin rounded-full border-4 border-[#E2E8EC] border-t-[#24B32B]" />
      <p className="font-display text-base font-bold text-[#24262B]">
        Loading Accessibility Copilot...
      </p>
    </div>
  );
}

interface ErrorBoundaryProps {
  children: ReactNode;
  onResetPath: () => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class RouteErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected interface error occurred.',
    };
  }

  componentDidCatch(_error: Error, _info: ErrorInfo) {
    // Handled gracefully via accessible fallback UI.
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="mx-auto max-w-xl px-6 py-16">
          <div className="surface-card rounded-2xl p-8 text-center">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-xl bg-[#E8F6E8] text-[#168C24]">
              <AlertTriangle className="h-7 w-7" aria-hidden="true" />
            </div>
            <h1 className="font-display text-2xl font-extrabold text-[#24262B]">
              This module ran into an issue
            </h1>
            <p className="mt-2 text-sm text-[#777D87]">
              {this.state.message}
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => {
                  this.setState({ hasError: false, message: '' });
                  this.props.onResetPath();
                }}
                className="btn-ac btn-ac-primary px-5 py-3 text-sm"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                <span>Return to Home</span>
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

function AppRoutes() {
  const navigate = useNavigate();

  return (
    <AppShell>
      <RouteScrollAndSpeechReset />
      <RouteErrorBoundary onResetPath={() => navigate('/')}>
        <Suspense fallback={<PageLoader />}>
          <Routes>
            <Route path="/" element={<LandingOnboardingPage />} />
            <Route path="/vision" element={<VisionAssistantPage />} />
            <Route path="/chat" element={<UniversalChatPage />} />
            <Route path="/sign" element={<SignCommunicationPage />} />
            <Route path="/two-way" element={<TwoWaySignPage />} />
            <Route path="/avatar" element={<SignAvatarPage />} />
            <Route path="/reading" element={<ReadingAssistantPage />} />
            <Route path="/speech" element={<SpeechAssistancePage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </RouteErrorBoundary>
    </AppShell>
  );
}

export default function App() {
  return (
    <SettingsProvider>
      <SpeechProvider>
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
      </SpeechProvider>
    </SettingsProvider>
  );
}
