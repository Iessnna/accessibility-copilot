# Accessibility Copilot

**Generative AI for a Better World — Technology That Understands You.**

Accessibility Copilot is a unified, multi-experience, installable Progressive Web App (PWA) crafted with a clean **Green Accessibility Design System** (crisp white light cards, `#F2F8FC` soft light-blue canvas, `#292B31` dark charcoal focal stages, and `#24B32B` high-contrast green primary actions) to assist users with vision, hearing, sign communication, reading/dyslexia, and speech needs.

---

## Core Experiences

1. **Landing Hero & Audio-Enabled Multi-Select Onboarding (`/`)**
   - Clean light hero card featuring `"Accessibility Without Boundaries."`, direct **Get Started** and **Explore Features** CTAs, and the inclusive accessibility hero illustration (`/public/images/accessibility-hero.png`).
   - Dark Charcoal **Audio Guide** panel with one-tap Play, Pause, Resume, Stop, and Replay controls.
   - Natural conversational **Hinglish**, **Hindi (हिन्दी)**, and **English** support.
   - **6 accessible multi-select cards**: *Blind / Low Vision*, *Deaf / Hard of Hearing*, *Dyslexia / Reading Difficulties*, *Speech Assistance*, *Multiple Accessibility Needs*, and *Other Accessibility Needs*.
   - **User-initiated audio introductions**: clicking or keyboard-activating any card immediately speaks its Hindi/Hinglish/English introduction aloud (cancelling previous audio cleanly without overlap) with a live animated sound-wave indicator.
   - **Voice Intent Understanding** (`POST /api/speech/understand` with offline keyword fallback) and multi-profile **Continue** flow.

2. **Global Hybrid Text-to-Speech Architecture (`src/context/SpeechContext.tsx`, `POST /api/tts`)**
   - Single reusable global `useSpeechSynthesis()` hook (`speak`, `pause`, `resume`, `stop`, `repeat`, `setRate`, `setVoice`) with explicit state machine (`IDLE | SPEAKING | PAUSED | COMPLETED | ERROR`) and live `SpeechStatusBar`.
   - **Fixes common browser TTS failures**: prevents Chromium utterance garbage collection, removes double-`cancel()` race drops, unlocks `<audio>` synchronously inside the user click gesture, and adds a 900ms startup watchdog.
   - **Natural Hindi (`hi-IN`), Hinglish, and Indian English (`en-IN`)**: prioritizes native browser `hi-IN` / `en-IN` voices when available and falls back seamlessly to server-side **Gemini Neural TTS (`gemini-3.8-flash-lite-tts`)** via `POST /api/tts` whenever the browser lacks a Hindi voice or fails to emit audio.

3. **Advanced Vision Assistant (`/vision`)**
   - **Hybrid Computer Vision + Gemini Reasoning**: on-device **TensorFlow.js + COCO-SSD (`lite_mobilenet_v2`)** object detection combined with multimodal Gemini scene understanding (`POST /api/describe`, `POST /api/ocr`, `POST /api/ask`).
   - **Automatic Spoken Guidance**: auto-speaks descriptions via `useSpeechSynthesis()` with Speak / Repeat / Pause / Resume / Stop and speech speed controls.
   - **4 Vision Modes**: *Quick Describe*, *Explore Environment*, *Read Text (OCR)*, and *Safety Awareness*, plus opt-in **Smart Continuous Assistance** and Hindi/Hinglish/English voice commands.

4. **Universal Multimodal AI Chatbot with Live Web Search (`/chat`)**
   - Unrestricted multi-turn Gemini AI assistant (`POST /api/chat`) supporting text, voice input, image upload, and live camera capture.
   - **Live Web Search Grounding** (`tools: [{ googleSearch: {} }]`) with verified clickable source links.
   - **Working TTS & Cross-Module Actions** on every assistant reply: **Listen / Pause / Resume / Stop**, **Show in Sign Language**, **Read Mode**, **Copy**, and **Regenerate**.

5. **Free-Form Sign Communication (`/sign`), Two-Way Sign Bridge (`/two-way`), & 3D Avatar Studio (`/avatar`)**
   - **Expanded 10-Category Verified ISL Starter Phrases Library**: 100+ verified everyday phrases searchable in English, Hindi, and Hinglish with Favorites, Recently Used, Emergency Quick-Access strip, and direct Speak buttons.
   - **Unrestricted Free-Form Sentence-to-Sign**: English, Hindi, or Hinglish → Gemini semantic planning (`POST /api/sign/translate`) → verified **ISL / ASL / BSL** lexical signs + A–Z fingerspelling + Numbers 0–10.
   - **Distinct Male & Female 3D Humanoid Signers** (Three.js) in a high-contrast `#292B31` charcoal stage with flicker-free live swapping.
   - **Two-Way Face-to-Face Bridge (`/two-way`)**: Person A (Speech/Text → 3D Sign Avatar) ↔ Person B (Live Camera Sign Recognition → Natural Text → Automatic Speech).

6. **Reading Assistant (`/reading`)**
   - Accepts pasted text, `.txt` / `.md` uploads, camera/image OCR (`POST /api/ocr`), and direct handoffs from AI Chat.
   - **Simplify (Easy / Medium)**, **Summarize (5 Points)**, **Click-to-Define Dictionary**, and **Read Aloud / Pause / Resume / Stop / Repeat** with real `onBoundary` synchronized word highlighting.
   - Includes **Warm Cream**, **Pale Blue**, and **Charcoal Dark** reading canvas presets, Lexend / Wide Dyslexia fonts, typography sliders, Reading Ruler, and Line/Sentence Focus.

7. **Speech Assistance (`/speech`) & Settings (`/settings`)**
   - Immediate Speak Aloud for custom Hindi, Hinglish, and English text + 6-category Visual Quick Communication Board + persistent custom phrases.
   - Voice testing (active language + dedicated Hindi `hi-IN` test), High-Contrast mode, Reduced Motion, Text Size, Camera/Microphone diagnostics, and PWA installation controls.

---

## Tech Stack

- **Frontend**: React 19, TypeScript, React Router DOM, Tailwind CSS v4, Three.js, TensorFlow.js (`@tensorflow/tfjs`), COCO-SSD (`@tensorflow-models/coco-ssd`), Lucide Icons, `vite-plugin-pwa`
- **Backend**: Express + TypeScript (`server.ts`) with Vite middleware in development and static asset serving in production
- **AI & Neural Voice**: Google Gemini API (`@google/genai`) called strictly server-side from `server.ts` (including `gemini-3.8-flash-lite-tts` for `POST /api/tts`)

---

## Setup & Running Locally

### 1. Prerequisites
- Node.js 20+
- A valid Google Gemini API key (`GEMINI_API_KEY`) for server-side multimodal AI and Neural TTS endpoints.

### 2. Install & Configure
```bash
npm install
```
Copy `.env.example` to `.env` and set `GEMINI_API_KEY`:
```env
GEMINI_API_KEY="your-gemini-api-key-here"
APP_URL="http://localhost:3000"
```
> **Security Note**: `GEMINI_API_KEY` is read exclusively on the server and is never exposed to browser code.

### 3. Run Development & Production
```bash
# Start Express + Vite dev server on http://localhost:3000
npm run dev

# Build and start production server
npm run build
npm start
```

### 4. Verification & Unit Tests
```bash
# TypeScript type-check
npm run lint

# Unit tests (speech strategy, Hindi voice selector, CV spatial analyzer, sign engine)
npx tsx --test src/sign/signEngine.test.ts src/utils/platformLogic.test.ts
```

---

## Backend API Endpoints

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | Service health & Gemini configuration status |
| `POST` | `/api/tts` | Server-side Gemini Neural TTS (`gemini-3.8-flash-lite-tts`, WAV base64) for natural Hindi, Hinglish & English audio |
| `POST` | `/api/chat` | Unrestricted multi-turn multimodal Gemini AI chat with Live Web Search grounding |
| `POST` | `/api/describe` | Multimodal scene understanding across 4 Vision Modes with local CV spatial context |
| `POST` | `/api/ask` | Answer spoken/typed questions about the live camera or uploaded scene |
| `POST` | `/api/ocr` | Extract visible text from camera frame or uploaded image |
| `POST` | `/api/simplify` | Rewrite text into `EASY` or `MEDIUM` plain language |
| `POST` | `/api/summarize` | Generate up to 5 concise bullet takeaways |
| `POST` | `/api/reading/define` | Plain-language dictionary definition for a selected word |
| `POST` | `/api/sign/translate` | Translate any sentence into ASL/BSL/ISL glosses & grammar notes |
| `POST` | `/api/sign/recognize` | Analyze captured video frames for camera sign language recognition |
| `POST` | `/api/speech/transcribe` | Transcribe uploaded audio clips |
| `POST` | `/api/speech/understand` | Classify Hinglish/Hindi/English onboarding intent |

---

## Known Limitations

1. **Gemini API Key Required for Live AI & Neural TTS Fallback**: Multimodal Vision, AI Chat, Reading simplification, free-form sign translation, camera sign recognition, and server-side `/api/tts` neural voice fallback require a valid server-side `GEMINI_API_KEY`.
2. **Vision Safety Disclaimer**: Vision Assistant and on-device COCO-SSD detection do **not** detect every hazard (such as stairs, curbs, wet floors, or glass doors) and must **never** replace white canes, guide dogs, or professional mobility training.
