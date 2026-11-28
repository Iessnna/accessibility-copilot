import type { SVGProps } from 'react';

type IconProps = SVGProps<SVGSVGElement>;

/** Visual icon: Speech wave turning into signing hands (Person A -> Person B) */
export function SpeakToSignIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 36 36" fill="none" aria-hidden="true" {...props}>
      <circle cx="11" cy="14" r="5" stroke="currentColor" strokeWidth="2.2" />
      <path
        d="M5.5 26C5.5 22.4 7.9 20 11 20C14.1 20 16.5 22.4 16.5 26"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <path
        d="M19.5 11.5C21.2 13 21.2 15.6 19.5 17.1"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <path
        d="M23.5 9.5V21.5M27 8V20M30.5 10.5V22"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <path
        d="M23.5 21.5C23.5 24.5 25.5 26.5 28 26.5C30 26.5 31 24.8 31 22"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Visual icon: Camera lens & signing hands turning into spoken audio (Person B -> Person A) */
export function SignToVoiceIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 36 36" fill="none" aria-hidden="true" {...props}>
      <rect
        x="4"
        y="9.5"
        width="17"
        height="14"
        rx="3.5"
        stroke="currentColor"
        strokeWidth="2.2"
      />
      <circle cx="12.5" cy="16.5" r="3.6" stroke="currentColor" strokeWidth="2.2" />
      <path
        d="M21 14L26 11V22L21 19"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <path
        d="M29.5 12.5C31.5 14.7 31.5 18.3 29.5 20.5"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <path
        d="M32.5 9.5C35.2 13 35.2 20 32.5 23.5"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Visual quick-phrase icons so non-literate users immediately understand each concept */
export function QuickPhraseIcon({
  iconKey,
  className = 'h-6 w-6',
}: {
  iconKey: 'hello' | 'thank_you' | 'help' | 'water' | 'bathroom' | 'doctor' | 'yes' | 'no';
  className?: string;
}) {
  switch (iconKey) {
    case 'hello':
      return (
        <svg viewBox="0 0 28 28" fill="none" className={className} aria-hidden="true">
          <path
            d="M9 13V6.5a1.5 1.5 0 0 1 3 0V12m0-6.5a1.5 1.5 0 0 1 3 0V12m0-5a1.5 1.5 0 0 1 3 0v7m0-4.5a1.5 1.5 0 0 1 3 0V16a7 7 0 0 1-7 7h-1a7 7 0 0 1-6.5-4.4L5.8 14.5a1.6 1.6 0 0 1 2.8-1.4L9 14"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'thank_you':
      return (
        <svg viewBox="0 0 28 28" fill="none" className={className} aria-hidden="true">
          <path
            d="M14 23S5.5 17.6 5.5 11.2A4.7 4.7 0 0 1 14 8.4a4.7 4.7 0 0 1 8.5 2.8C22.5 17.6 14 23 14 23Z"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'help':
      return (
        <svg viewBox="0 0 28 28" fill="none" className={className} aria-hidden="true">
          <circle cx="14" cy="14" r="10" stroke="currentColor" strokeWidth="2" />
          <path
            d="M14 9v10M9 14h10"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
        </svg>
      );
    case 'water':
      return (
        <svg viewBox="0 0 28 28" fill="none" className={className} aria-hidden="true">
          <path
            d="M14 4.5C14 4.5 7 12.2 7 17a7 7 0 0 0 14 0c0-4.8-7-12.5-7-12.5Z"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path
            d="M11 18.2a3.2 3.2 0 0 0 3.2 2.3"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
      );
    case 'bathroom':
      return (
        <svg viewBox="0 0 28 28" fill="none" className={className} aria-hidden="true">
          <circle cx="14" cy="6.5" r="2.5" stroke="currentColor" strokeWidth="2" />
          <path
            d="M10.5 12h7l-1 6h-1.2v5h-2.6v-5h-1.2l-1-6Z"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'doctor':
      return (
        <svg viewBox="0 0 28 28" fill="none" className={className} aria-hidden="true">
          <rect x="4.5" y="7.5" width="19" height="15" rx="3" stroke="currentColor" strokeWidth="2" />
          <path d="M10.5 7.5V5.5h7v2M14 11.5v7M10.5 15h7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'yes':
      return (
        <svg viewBox="0 0 28 28" fill="none" className={className} aria-hidden="true">
          <circle cx="14" cy="14" r="10" stroke="currentColor" strokeWidth="2" />
          <path
            d="M9.5 14.3 12.6 17.4 18.8 11"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'no':
      return (
        <svg viewBox="0 0 28 28" fill="none" className={className} aria-hidden="true">
          <circle cx="14" cy="14" r="10" stroke="currentColor" strokeWidth="2" />
          <path
            d="M10.5 10.5l7 7m0-7-7 7"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
        </svg>
      );
  }
}
