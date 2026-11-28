import { useState } from 'react';
import { CheckCircle2, Download, Share, WifiOff, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export function PWAInstallButton({ compact = false }: { compact?: boolean }) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    if (compact) return null;
    return (
      <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#D946EF]/35 bg-[#D946EF]/12 px-3 py-1.5 text-xs font-semibold text-[#F7F4F7]">
        <CheckCircle2 className="h-3.5 w-3.5 text-[#FF4D9D]" aria-hidden="true" />
        App Installed
      </span>
    );
  }

  if (!isInstallable && !isIOS) {
    return null;
  }

  return (
    <>
      <button
        type="button"
        onClick={async () => {
          if (isInstallable) {
            await install();
          } else if (isIOS) {
            setShowIOSGuide(true);
          }
        }}
        aria-label="Install Accessibility Copilot app"
        className={`btn-3d btn-3d-surface btn-3d-sm whitespace-nowrap ${
          compact ? 'px-3 text-xs' : 'px-4 text-sm'
        }`}
      >
        <Download className="h-4 w-4 shrink-0 text-[#FF4D9D]" aria-hidden="true" />
        <span>{compact ? 'Install' : 'Install App'}</span>
      </button>

      {showIOSGuide && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="ios-install-title"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-4"
        >
          <div className="liquid-surface w-full max-w-md rounded-2xl p-6 text-[#F7F4F7]">
            <div className="flex items-start justify-between gap-4">
              <h2 id="ios-install-title" className="font-display text-lg font-bold">
                Install on iPhone / iPad
              </h2>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                aria-label="Close install instructions"
                className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#201D24] text-[#F7F4F7]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <ol className="mt-4 space-y-2.5 text-sm text-[#A6A1AA] list-decimal pl-5">
              <li>
                Tap the <Share className="inline h-4 w-4 text-[#FF4D9D] mx-0.5" /> Share icon in Safari.
              </li>
              <li>Scroll down and tap <strong className="text-[#F7F4F7]">Add to Home Screen</strong>.</li>
              <li>Tap <strong className="text-[#F7F4F7]">Add</strong> to launch Accessibility Copilot offline-ready.</li>
            </ol>
          </div>
        </div>
      )}
    </>
  );
}

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-20 md:bottom-4 left-4 right-4 md:left-auto md:right-4 z-40 flex items-center gap-2.5 rounded-xl border border-[#FF2D75]/55 bg-[#151419] px-4 py-3 text-sm font-medium text-[#F7F4F7] shadow-2xl"
    >
      <WifiOff className="h-4 w-4 shrink-0 text-[#FF4D9D]" aria-hidden="true" />
      <span>Offline mode: Local CV, saved phrases, speech, and 3D avatar remain available; cloud AI requires internet.</span>
    </div>
  );
}
