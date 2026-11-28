import React from 'react';

interface IconProps {
  className?: string;
}

export function BrandMarkIcon({ className = 'w-9 h-9' }: IconProps) {
  return (
    <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
      <rect x="4" y="4" width="56" height="56" rx="14" fill="#151419" stroke="#FF2D75" strokeWidth="2.5" />
      <circle cx="24" cy="27" r="9" fill="#FF2D75" />
      <circle cx="24" cy="27" r="3.5" fill="#09090B" />
      <circle cx="40" cy="27" r="9" fill="#D946EF" />
      <circle cx="40" cy="27" r="3.5" fill="#F7F4F7" />
      <path d="M21 44C26 48 38 48 43 44" stroke="#F7F4F7" strokeWidth="4" strokeLinecap="round" />
    </svg>
  );
}

export function VisionModeIllustration({ className = 'w-14 h-14' }: IconProps) {
  return (
    <svg viewBox="0 0 80 80" fill="none" className={className} aria-hidden="true">
      <rect x="6" y="6" width="68" height="68" rx="16" fill="#201D24" stroke="#FF2D75" strokeWidth="2" strokeOpacity="0.45" />
      <path d="M16 40C23 27 32 22 40 22C48 22 57 27 64 40C57 53 48 58 40 58C32 58 23 53 16 40Z" fill="#09090B" stroke="#F7F4F7" strokeWidth="3" />
      <circle cx="40" cy="40" r="10.5" fill="#FF2D75" />
      <circle cx="40" cy="40" r="4.5" fill="#09090B" />
      <circle cx="43.5" cy="36.5" r="2" fill="#F7F4F7" />
      <path d="M56 18L63 14M60 25L68 23" stroke="#FF4D9D" strokeWidth="2.8" strokeLinecap="round" />
    </svg>
  );
}

export function DeafSignModeIllustration({ className = 'w-14 h-14' }: IconProps) {
  return (
    <svg viewBox="0 0 80 80" fill="none" className={className} aria-hidden="true">
      <rect x="6" y="6" width="68" height="68" rx="16" fill="#201D24" stroke="#D946EF" strokeWidth="2" strokeOpacity="0.45" />
      <rect x="16" y="18" width="38" height="24" rx="7" fill="#09090B" stroke="#F7F4F7" strokeWidth="2.8" />
      <path d="M23 27H47M23 34H39" stroke="#FF4D9D" strokeWidth="3" strokeLinecap="round" />
      <path d="M41 44V33C41 31.3 42.3 30 44 30C45.7 30 47 31.3 47 33V41M47 35C47 33.3 48.3 32 50 32C51.7 32 53 33.3 53 35V42M53 37C53 35.3 54.3 34 56 34C57.7 34 59 35.3 59 37V50C59 56.5 54 61 47.5 61H44.5C39 61 35 57 35 51.5V43C35 41.3 36.3 40 38 40C39.7 40 41 41.3 41 43V44Z" fill="#D946EF" stroke="#F7F4F7" strokeWidth="2.4" strokeLinejoin="round" />
    </svg>
  );
}

export function DyslexiaReadingIllustration({ className = 'w-14 h-14' }: IconProps) {
  return (
    <svg viewBox="0 0 80 80" fill="none" className={className} aria-hidden="true">
      <rect x="6" y="6" width="68" height="68" rx="16" fill="#201D24" stroke="#FF4D9D" strokeWidth="2" strokeOpacity="0.4" />
      <rect x="17" y="16" width="46" height="48" rx="8" fill="#09090B" stroke="#F7F4F7" strokeWidth="2.6" />
      <rect x="22" y="25" width="36" height="9" rx="3" fill="#FF2D75" fillOpacity="0.32" />
      <path d="M25 29.5H51M25 41H55M25 49H45" stroke="#F7F4F7" strokeWidth="3" strokeLinecap="round" />
      <circle cx="56" cy="54" r="9" fill="#FF2D75" />
      <path d="M52.5 54H59.5M56 50.5V57.5" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}

export function SpeechAssistIllustration({ className = 'w-14 h-14' }: IconProps) {
  return (
    <svg viewBox="0 0 80 80" fill="none" className={className} aria-hidden="true">
      <rect x="6" y="6" width="68" height="68" rx="16" fill="#201D24" stroke="#FF2D75" strokeWidth="2" strokeOpacity="0.45" />
      <path d="M18 24C18 19.6 21.6 16 26 16H49C53.4 16 57 19.6 57 24V42C57 46.4 53.4 50 49 50H33L22 59V50C19.6 49 18 45.9 18 42V24Z" fill="#09090B" stroke="#F7F4F7" strokeWidth="2.8" strokeLinejoin="round" />
      <path d="M28 33H46M28 26H39" stroke="#FF4D9D" strokeWidth="3" strokeLinecap="round" />
      <path d="M62 27C65.5 30.5 65.5 36.5 62 40M66 22C71.5 27.5 71.5 39.5 66 45" stroke="#D946EF" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

export function MultipleNeedsIllustration({ className = 'w-14 h-14' }: IconProps) {
  return (
    <svg viewBox="0 0 80 80" fill="none" className={className} aria-hidden="true">
      <rect x="6" y="6" width="68" height="68" rx="16" fill="#201D24" stroke="#D946EF" strokeWidth="2" strokeOpacity="0.5" />
      <rect x="17" y="17" width="20" height="20" rx="5" fill="#FF2D75" />
      <rect x="43" y="17" width="20" height="20" rx="5" fill="#09090B" stroke="#F7F4F7" strokeWidth="2.4" />
      <rect x="17" y="43" width="20" height="20" rx="5" fill="#09090B" stroke="#D946EF" strokeWidth="2.4" />
      <rect x="43" y="43" width="20" height="20" rx="5" fill="#D946EF" />
      <circle cx="40" cy="40" r="6" fill="#F7F4F7" />
    </svg>
  );
}

export function OtherAccessibilityIllustration({ className = 'w-14 h-14' }: IconProps) {
  return (
    <svg viewBox="0 0 80 80" fill="none" className={className} aria-hidden="true">
      <rect x="6" y="6" width="68" height="68" rx="16" fill="#201D24" stroke="#F7F4F7" strokeWidth="1.8" strokeOpacity="0.25" />
      <path d="M22 28H58M22 40H58M22 52H58" stroke="#A6A1AA" strokeWidth="3" strokeLinecap="round" />
      <circle cx="33" cy="28" r="5.5" fill="#FF2D75" stroke="#09090B" strokeWidth="2.2" />
      <circle cx="49" cy="40" r="5.5" fill="#D946EF" stroke="#09090B" strokeWidth="2.2" />
      <circle cx="36" cy="52" r="5.5" fill="#F7F4F7" stroke="#09090B" strokeWidth="2.2" />
    </svg>
  );
}
