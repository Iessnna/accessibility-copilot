# Accessibility Copilot

**Generative AI for a Better World — Technology That Understands You.**

Accessibility Copilot is a unified, multi-experience, installable Progressive Web App (PWA) crafted with a high-contrast **Liquid Retina dark interface** and tactile 3D geometric controls to assist users with vision, hearing, sign communication, reading/dyslexia, and speech needs.

---

## Core Experiences

1. **Audio-Enabled Multi-Select Onboarding (`/`)**
   - Natural conversational **Hinglish**, **Hindi (हिन्दी)**, and **English** support.
   - **6 accessible multi-select cards**: *Blind / Low Vision*, *Deaf / Hard of Hearing*, *Dyslexia / Reading Difficulties*, *Speech Assistance*, *Multiple Accessibility Needs*, and *Other Accessibility Needs*.
   - **User-initiated audio introductions**: clicking or keyboard-activating any card reads a clear Hindi/Hinglish/English description aloud (stopping any prior audio cleanly; never autoplaying unexpectedly on page load and never firing on hover alone), paired with **Replay Audio** and **Stop Audio** controls.
   - **Voice Intent Understanding** (`POST /api/speech/understand` with offline keyword fallback) and multi-profile **Continue** flow.

2. **Advanced Vision Assistant (`/vision`)**
   - **Hybrid Computer Vision + Gemini Reasoning**: on-device **TensorFlow.js + COCO-SSD (`lite_mobilenet_v2`)** object detection running locally in the browser (WebGL with CPU fallback) combined with multimodal Gemini scene understanding (`POST /api/describe`, `POST /api/ocr`, `POST /api/ask`).
   - **Spatial Position & Honest Proximity**: maps detected objects into `far-left`, `left`, `front`, `right`, `far-right` and `above`, `middle`, `below` with honest qualitative proximity (`near`, `medium`, `far` — never fabricating exact metric distances) and safety-first priority ranking.
   - **4 Vision Modes**: *Quick Describe*, *Explore Environment*, *Read Text (OCR)*, and *Safety Awareness*.
   - **Smart Continuous Assistance** (opt-in): local CV deduplication and scene-change detection prevents repetitive chatter and saves battery.
   - **Optional Visual Debug Boxes** toggle (off by default) and **Hindi / Hinglish / English voice commands** (*"Mere saamne kya hai?"*, *"Left side mein kya hai?"*, *"Is board par kya likha hai?"*, *"Dobara batao"*, *"Ruk jao"*, *"Camera band karo"*, plus open-ended questions).

3. **Universal Multimodal AI Chatbot (`/chat`)**
   - Unrestricted multi-turn Gemini AI assistant (`POST /api/chat`) supporting free-form text, voice input, image upload, and live camera capture.
   - **Accessibility-Profile Adaptation**: tailor responses for *General*, *Blind / Low Vision*, *Deaf / Sign-Ready*, *Dyslexia / Easy Read*, or *Speech Assist*.
   - **Cross-Module Accessibility Actions** on every assistant reply: **Listen Aloud**, **Show in Sign Language** (hands off directly to the 3D signing avatar), **Read Mode** (opens in Dyslexia Reading Assistant), **Copy**, **Regenerate**, and **Stop Generation**.
   - LocalStorage conversation history with New Chat and Clear History controls.

4. **Free-Form Sign Communication (`/sign`), Two-Way Sign Bridge (`/two-way`), & 3D Avatar Studio (`/avatar`)**
   - **Unrestricted Free-Form Sentence-to-Sign**: type, speak, paste, or forward any AI chatbot answer → Gemini semantic planning (`POST /api/sign/translate`) → verified **ASL / BSL / ISL** glosses + A–Z fingerspelling + honest `unsupportedConcepts` disclosure (never animating fabricated random gestures).
   - **Embedded Sign AI Chatbot** inside `/sign` alongside real-time **Live Captions** and **Visual Quick Replies**.
   - **Articulated 3D Humanoid Signer** (Three.js) with Male/Female toggle, Play / Pause / Resume / Replay / Stop, Prev/Next sign stepping, 0.5x–1.5x speed, timeline scrubber, hand close-up zoom, full-screen mode, and automatic **2D Visual Fallback** if WebGL is unavailable.
   - **Two-Way Face-to-Face Bridge (`/two-way`)**: Person A (Speech/Text → 3D Sign Avatar) ↔ Person B (Live Camera Motion-Gated Sign Recognition → Natural Text → Automatic Speech).

5. **Natural Indian Hindi & Hinglish Voice System (`src/services/speechService.ts`)**
   - Detects Devanagari Hindi and Roman Hinglish text automatically.
   - Strictly prioritizes genuine **`hi-IN`** Indian Hindi voices first, then **`en-IN`** with an honest user notice — never silently representing `en-US` as native Hindi.
   - Live browser voice diagnostics built into `/settings` and surfaced wherever Hindi speech is active.

6. **Reading Assistant (`/reading`)**
   - Accepts pasted text, `.txt` / `.md` uploads, camera/image OCR (`POST /api/ocr`), and direct handoffs from Universal AI Chat.
   - **Simplify (Easy / Medium)** (`POST /api/simplify`), **Summarize (5 Points)** (`POST /api/summarize`), **Click-to-Define Dictionary** (`POST /api/reading/define`), and **Read Aloud with Synchronized Word Highlighting** (`SpeechSynthesisUtterance.onboundary`).
   - Preserves **Warm Cream**, **Pale Blue**, and **Dark Mode** dyslexia reading canvas presets, Lexend / Wide Dyslexia fonts, typography sliders, Reading Ruler, and Line/Sentence Focus.

7. **Speech Assistance (`/speech`) & Settings (`/settings`)**
   - Expressive TTS composer + 6-category Visual Quick Communication Board (*Basic Needs*, *Food & Water*, *Medical Assistance*, *Emotions*, *Emergency*, *Everyday Conversation*) + persistent custom phrases.
   - Full language, Indian Hindi voice diagnostics, High-Contrast, Reduced Motion, Text Size, Camera/Microphone live diagnostics, and PWA installation controls.

---

## Tech Stack

- **Frontend**: React 19, TypeScript, React Router DOM, Tailwind CSS v4, Three.js, TensorFlow.js (`@tensorflow/tfjs`), COCO-SSD (`@tensorflow-models/coco-ssd`), Lucide Icons, `vite-plugin-pwa`
- **Backend**: Express + TypeScript (`server.ts`) with Vite middleware in development and static asset serving in production
- **AI**: Google Gemini API (`@google/genai`) called strictly server-side from `server.ts`

---

## Setup & Running Locally

### 1. Prerequisites
- Node.js 20+
- A valid Google Gemini API key (`GEMINI_API_KEY`) for server-side multimodal AI endpoints.

### 2. Install Dependencies
```bash
npm install
```

### 3. Configure Environment Variables
Copy `.env.example` to `.env` and add your server-side Gemini API key:
```env
GEMINI_API_KEY="your-gemini-api-key-here"
APP_URL="http://localhost:3000"
```
> **Security Note**: `GEMINI_API_KEY` is read exclusively by `server.ts` and is never exposed to client-side bundles or browser storage.

### 4. Start Development Server
```bash
npm run dev
```
The Express + Vite server runs on **`http://localhost:3000`**.

### 5. Build & Run Production
```bash
npm run build
npm start
```

### 6. Run Verification & Unit Tests
```bash
# TypeScript type-check
npm run lint

# Unit tests (CV spatial analyzer, safety ranking, deduplication, Hindi/English commands, Hindi voice selector, sign engine)
npx tsx --test src/sign/signEngine.test.ts src/utils/platformLogic.test.ts
```

---

## Backend API Endpoints

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | Service health & Gemini configuration status |
| `POST` | `/api/chat` | Unrestricted multi-turn multimodal Gemini AI chat with accessibility profile adaptation |
| `POST` | `/api/describe` | Multimodal scene understanding across 4 Vision Modes with local CV spatial context & low-light awareness |
| `POST` | `/api/ask` | Answer spoken/typed questions about the live camera or uploaded scene |
| `POST` | `/api/ocr` | Extract visible text from camera frame or uploaded image |
| `POST` | `/api/simplify` | Rewrite text into `EASY` or `MEDIUM` plain language |
| `POST` | `/api/summarize` | Generate up to 5 concise bullet takeaways |
| `POST` | `/api/reading/define` | Plain-language dictionary definition for a selected word |
| `POST` | `/api/sign/translate` | Translate any sentence into ASL/BSL/ISL glosses, semantic summary & honest unsupported concepts |
| `POST` | `/api/sign/translate-text` | Alias for free-form sign translation |
| `POST` | `/api/sign/phrases` | Return curated ASL/BSL/ISL starter phrase library |
| `POST` | `/api/sign/avatar-sequence` | Compile verified 3D avatar keyframe sequence |
| `POST` | `/api/sign/recognize` | Analyze captured video frames for camera sign language recognition |
| `POST` | `/api/speech/transcribe` | Transcribe uploaded audio clips |
| `POST` | `/api/speech/understand` | Classify Hinglish/Hindi/English onboarding intent |

---

## Model & Pipeline Evaluation

See [`MODEL_EVALUATION.md`](./MODEL_EVALUATION.md) for an honest architectural and qualitative analysis of our on-device COCO-SSD object detector, spatial proximity rules, Gemini multimodal pipeline, verified 3D sign vocabulary, latency profiling, and dataset licensing.

---

## Known Limitations & External Dependencies

1. **Gemini API Key Required for Live AI Features**: Universal AI Chat, multimodal Vision description/OCR/Q&A, Reading simplification/summarization/dictionary, free-form sentence-to-sign translation, and camera sign recognition require a working server-side `GEMINI_API_KEY`. On-device COCO-SSD object detection, quick phrases, Reading Assistant display controls, and Speech Board work locally.
2. **Device OS Hindi Voice Pack Dependency**: Native Devanagari Hindi (`hi-IN`) speech synthesis depends on whether the user's browser/OS includes an Indian Hindi voice (e.g., Google Hindi on Android/Chrome, Lekha on macOS/iOS, Microsoft Swara/Hemant on Windows). When unavailable, Accessibility Copilot informs the user transparently instead of silently passing off a US English voice as Hindi.
3. **Starter Sign Language Vocabulary Scope**: The 3D avatar combines 63 verified lexical signs plus complete A–Z fingerspelling across ASL, BSL, and ISL. Concepts outside the verified vocabulary are fingerspelled or disclosed honestly in `unsupportedConcepts` rather than animated with invented gestures.
4. **Vision Safety Disclaimer**: Vision Assistant, on-device COCO-SSD detection, and Smart Continuous Assistance do **not** detect every hazard (such as stairs, curbs, wet floors, or glass doors) and must **never** replace white canes, guide dogs, or professional mobility training.
