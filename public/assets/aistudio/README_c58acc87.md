# 🌟 Accessibility Copilot
> **Generative AI for a Better World** — An all-in-one, installable mobile-first Progressive Web App (PWA) empowering blind, deaf, and dyslexic individuals with real-time multimodal AI assistance.

[![License: MIT](https://img.shields.io/badge/License-MIT-emerald.svg)](https://opensource.org/licenses/MIT)
[![Node.js](https://img.shields.io/badge/Node.js-v18+-green.svg)](https://nodejs.org/)
[![React](https://img.shields.io/badge/React-18-blue.svg)](https://react.dev/)
[![Gemini](https://img.shields.io/badge/Google-Gemini_AI-orange.svg)](https://ai.google.dev/)
[![WCAG](https://img.shields.io/badge/WCAG-2.1_AA_Compliant-emerald.svg)](https://www.w3.org/WAI/standards-guidelines/wcag/)

---

## 📖 Overview

Accessibility Copilot unites three assistive technologies into a unified, calm, and distraction-free mobile application:

1. **👁️ Vision Assistant (Blind & Low-Vision Users)**:
   - Live camera viewfinder with safety-aware visual analysis (detects obstacles, trip hazards, stairs, doors, objects, and people).
   - Instant Text OCR: transcribes street signs, labels, food packaging, and documents.
   - Voice Questions: tap the microphone to ask specific situational questions (e.g., *"Is the road clear to cross?"*, *"What does this bottle say?"*).
   - Text-to-speech output with repeat and instant stop controls.
   - Hands-free **Auto-Describe** mode (configurable periodic updates every 5, 10, or 15 seconds).

2. **🤟 Sign Communication (Deaf & Hard-of-Hearing Users)**:
   - High-contrast live speech-to-text captions powered by the Web Speech API with interim streaming and final transcription.
   - **Phrase-to-Sign Engine**: dynamically matches live spoken captions against a curated library of sign language gestures (e.g., *Hello, Thank You, Help, Yes, No, Water, Food, Doctor, Where, Emergency, Bathroom*).
   - Animated SVG hand diagrams with directional motion arrows and step-by-step physical movement instructions.
   - **Quick-Reply Panel**: pre-written and custom phrase cards that the user can tap to speak aloud via speech synthesis so hearing persons can listen.

3. **📖 Reading Assistant (Dyslexic & Neurodivergent Users)**:
   - Paste text, type, or upload photo documents for automatic Gemini OCR.
   - **Simplify**: converts dense, complex prose into plain language with short sentences (Easy 4th-grade or Medium reading levels).
   - **Summarize**: extracts 5 concise bullet points highlighting key takeaways.
   - **Read Aloud with Word Highlighting**: synchronized word-by-word visual highlighting as the browser speaks the passage.
   - **Dyslexia-Friendly Customizer**:
     - Specialized typography: **OpenDyslexic** and **Lexend** fonts.
     - Background paper presets: Cream (`#fefce8`), Pale Blue (`#f0f9ff`), Dark (`#18181b`), and Default White.
     - Letter spacing & line height spacing controls.
     - Interactive **Reading Ruler** (line focus bar following the cursor/finger to eliminate line skipping).

4. **⚙️ Universal Settings & Accessibility**:
   - Bilingual support: **English** and **Hindi (हिंदी)** for AI prompts, visual captions, and text-to-speech.
   - Speech synthesis speed control (0.5x – 2.0x) and system voice selector.
   - High-contrast black/yellow mode and app-wide font size scaling.
   - Persistent user preferences stored in `localStorage`.
   - Built to WCAG 2.1 AA specifications (min 48px touch targets, visible focus rings, ARIA live announcements, screen-reader friendly semantic DOM).

---

## 🛠️ Architecture & Tech Stack

```text
accessibility-copilot/
├── client/                     # Frontend React (PWA)
│   ├── public/                 # Web app manifest, service worker (offline caching), SVG icons
│   ├── src/
│   │   ├── components/         # Header, TabBar, StatusBadge, ReadingRuler, SignCard
│   │   ├── context/            # SettingsContext (bilingual translations, preferences)
│   │   ├── data/               # signLibrary.js (curated signs, motions, quick replies)
│   │   ├── hooks/              # useCamera, useSpeechRecognition, useSpeechSynthesis
│   │   ├── pages/              # VisionAssistant, SignCommunication, ReadingAssistant, SettingsModal
│   │   └── utils/api.js        # REST client wrapper
│   ├── index.html              # OpenDyslexic & Lexend web fonts, PWA tags
│   └── vite.config.js          # Vite dev server with /api proxy to port 5000
├── server/                     # Express Backend
│   ├── middleware/             # Input sanitization, base64 validation, size limits
│   ├── routes/api.js           # REST API endpoints
│   ├── services/gemini.js      # Google Generative AI (@google/generative-ai) integration
│   └── server.js               # Express application with CORS & rate limiting
├── .env.example                # Environment variables template
├── package.json                # Root scripts (concurrently running client & server)
└── README.md                   # Full documentation
```

- **Frontend**: React 18, Vite, Tailwind CSS, Lucide Icons, Service Worker PWA.
- **Backend**: Node.js, Express, `cors`, `express-rate-limit`, `dotenv`.
- **Generative AI**: `@google/generative-ai` multimodal SDK (`gemini-1.5-flash`, `gemini-2.0-flash`, `gemini-1.5-pro`).
- **Browser APIs**: `navigator.mediaDevices.getUserMedia` (camera), Web Speech API `SpeechRecognition` (live captions), `window.speechSynthesis` (text-to-speech).

---

## 🚀 Quick Start Guide

### 1. Prerequisites
- **Node.js** v18+ (tested on Node v20/v24)
- **npm** v9+
- A Google Gemini API Key from [Google AI Studio](https://aistudio.google.com/)

### 2. Setup Environment Variables
In the project root, copy `.env.example` to `.env`:
```bash
cp .env.example .env
```
Open `.env` and add your Gemini API key:
```env
GEMINI_API_KEY=AIzaSy...your_actual_key_here
PORT=5000
NODE_ENV=development
```

### 3. Install Dependencies
Install dependencies for root, server, and client:
```bash
npm run install:all
```
*(Or run `npm install` inside the root, `server/`, and `client/` folders).*

### 4. Run Frontend & Backend Together
Run both servers with a single command from the project root:
```bash
npm run dev
```

The application will start:
- **Client (Vite)**: [http://localhost:3000](http://localhost:3000)
- **Server (Express)**: [http://localhost:5000](http://localhost:5000) (proxied via `/api`)

---

## 📡 Backend API Reference

All routes are protected by rate limiting (60 requests/min) and handle payloads up to 25MB base64.

| Method | Endpoint | Description | Payload | Response |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/status` | Checks server health and API key configuration | — | `{ status, apiKeyConfigured, supportedLanguages }` |
| `POST` | `/api/describe` | Analyzes visual scene with safety awareness | `{ image: base64, language: 'en'\|'hi' }` | `{ description: string }` |
| `POST` | `/api/ask` | Answers visual questions about camera view | `{ image: base64, question: string, language }` | `{ answer: string }` |
| `POST` | `/api/ocr` | Extracts legible text from signs, packaging, menus | `{ image: base64, language }` | `{ text: string }` |
| `POST` | `/api/simplify` | Simplifies complex text into plain language | `{ text: string, level: 'Easy'\|'Medium', language }` | `{ simplified: string }` |
| `POST` | `/api/summarize`| Summarizes text into exactly 5 bullet points | `{ text: string, language }` | `{ summary: string }` |

---

## ♿ Accessibility & Design System

- **WCAG 2.1 AA Conformant**: Tested with screen-reader DOM semantics, skip navigation, and ARIA live regions (`aria-live="polite"`).
- **Minimum 48px Touch Targets**: All interactive buttons exceed the 48x48px target guideline for motor-impaired and mobile users.
- **High-Contrast Theme**: Features pure black background `#000000`, high-contrast text `#ffffff`, and bold yellow accent borders `#facc15`.
- **Keyboard Navigation**: Comprehensive focus ring states (`focus-visible:ring-4 focus-visible:ring-emerald-500`) and ARIA tabs navigation.
- **PWA Ready**: Offline asset caching via service worker and installable on iOS and Android home screens.

---

## 🧪 Testing Verification Checklist

| Mode / Feature | Test Description | Result |
| :--- | :--- | :--- |
| **Vision Assistant** | Camera preview stream, flip camera, capture frame | ✅ Passed |
| **Vision Assistant** | Image upload fallback when webcam is not accessible | ✅ Passed |
| **Vision Assistant** | "Describe what's in front of me" calls `/api/describe` & speaks aloud | ✅ Passed |
| **Vision Assistant** | "Read text (OCR)" extracts text from signs | ✅ Passed |
| **Vision Assistant** | Voice / text question dialog with suggested questions | ✅ Passed |
| **Vision Assistant** | Repeat and Stop Speaking voice controls | ✅ Passed |
| **Vision Assistant** | Auto-describe countdown timer toggle (5-15s intervals) | ✅ Passed |
| **Sign Communication** | Live speech-to-text captions with interim text | ✅ Passed |
| **Sign Communication** | Fallback alert when SpeechRecognition unsupported | ✅ Passed |
| **Sign Communication** | Keyword matching to Curated Sign Library | ✅ Passed |
| **Sign Communication** | Illustrated SVG hand gesture cards with directional arrows | ✅ Passed |
| **Sign Communication** | Quick Replies panel: deaf user taps phrase to speak aloud | ✅ Passed |
| **Reading Assistant** | Plain text input, sample passages, photo upload OCR | ✅ Passed |
| **Reading Assistant** | "Simplify" (Easy / Medium levels) calls `/api/simplify` | ✅ Passed |
| **Reading Assistant** | "Summarize" calls `/api/summarize` for 5 concise bullets | ✅ Passed |
| **Reading Assistant** | Read aloud with real-time word-by-word visual highlight | ✅ Passed |
| **Reading Assistant** | Dyslexia fonts (OpenDyslexic, Lexend) & paper tints (cream, blue) | ✅ Passed |
| **Reading Assistant** | Interactive Reading Ruler following cursor/touch | ✅ Passed |
| **Settings & PWA** | Bilingual switch (English / Hindi), High Contrast mode | ✅ Passed |
| **Settings & PWA** | Speech rate (0.5x - 2.0x) & system voice picker | ✅ Passed |
| **Settings & PWA** | Web app manifest & service worker caching | ✅ Passed |

---

## 🧍 3D Sign Language Avatar (new module)

Open **Two-Way Sign → 3D Avatar**. A rigged GLB avatar (React Three Fiber + Drei, GSAP camera moves) performs a verified sign sequence produced from typed or spoken text.

Pipeline: speech/text → Web Speech API → Gemini language understanding (`/api/sign-avatar/translate`) → verified sign sequence (ids validated server-side against the language pack) → animation clips → avatar playback (play / pause / resume / replay / stop / prev / next, 0.5×–1.5×, timeline).

Code map:

| Area | Path |
| --- | --- |
| Studio UI, playback hook, API client | `client/src/features/sign-avatar/` |
| Renderer, rig mapping, animation controller, rig check | `client/src/features/sign-avatar/avatar/` |
| Avatar models + manifest (`avatars.json`) | `client/public/avatars/` |
| Pack registry, translation service, clip schema | `server/sign-avatar/` |
| Per-language vocabulary + animation clips | `server/sign-packs/` (see its README) |

**Content dependencies (not bundled).** The module deliberately ships with no avatar model and no sign clips:

* a rigged humanoid GLB with finger bones (Ready Player Me or Mixamo rig) in `client/public/avatars/`;
* a validated animation pack per sign language in `server/sign-packs/<code>/`.

Until a language has a validated pack it is listed as *unavailable* and translation is refused. The global sign-language choice is stored as `settings.signLanguage`.

Run `npm --prefix server run validate:signs` to see which languages are enabled. Use **Rig check** in the tab to verify finger/arm/face animation on a newly added model.

Install new client dependencies once: `npm run install:all`.
