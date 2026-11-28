# Accessibility Copilot — Model & Pipeline Evaluation Report

> **Honesty & Transparency Statement:** This document describes the exact pretrained models, deterministic engines, and runtime pipelines actively wired into Accessibility Copilot. **No benchmark accuracy percentages are fabricated.** Where formal quantitative evaluation on an external ground-truth test set has not yet been executed inside this repository, this report states that clearly and documents the qualitative failure modes, latency profiling methods, and dataset licensing boundaries.

---

## 1. Active Models & Architectural Choices

Accessibility Copilot combines **on-device Computer Vision**, **multimodal Gemini reasoning**, **deterministic spatial geometry**, and a **verified skeletal 3D sign dictionary** so users get immediate local responsiveness alongside deep language understanding:

| Subsystem | Active Model / Engine | Execution Location | Why Chosen |
| :--- | :--- | :--- | :--- |
| **Real-Time Object Detection (`/vision`)** | TensorFlow.js (`@tensorflow/tfjs`) + **COCO-SSD** (`lite_mobilenet_v2` backbone) | Client browser (WebGL with automatic CPU fallback) | Runs 100% locally in the browser with zero network round-trip, small mobile-friendly download (~5 MB weights), and 80 common everyday object classes (person, chair, stairs/furniture proxies, bottle, door-adjacent objects, vehicles). |
| **Spatial Reasoning & Safety Prioritization** | Deterministic geometry engine (`src/vision/spatialAnalyzer.ts`) | Client browser | Computes relative horizontal zones (`far-left`, `left`, `front`, `right`, `far-right`), vertical zones (`above`, `middle`, `below`), and honest qualitative proximity (`near`, `medium`, `far`) from bounding-box area ratios. **Never invents exact metric distances in metres or feet.** |
| **Multimodal Scene Understanding, OCR & Universal Chat** | Google Gemini (`gemini-4-hydrogen`, `ThinkingLevel.LOW`) via `@google/genai` | Server-side Express API (`/api/describe`, `/api/chat`, `/api/ocr`, `/api/simplify`, `/api/summarize`, `/api/define`) | Keeps `GEMINI_API_KEY` strictly server-side; handles complex scene context, low-light caution, signage/medicine OCR, and unrestricted multi-turn multimodal Q&A in natural conversational Indian Hindi, Hinglish, and English. |
| **Free-Form Sign Translation (`/sign`, `/avatar`, `/two-way`)** | Gemini semantic gloss planner (`/api/sign/translate`) + verified 63-sign + A–Z skeletal dictionary (`src/sign/signEngine.ts`) | Hybrid (server semantic planning → client deterministic compiler & Three.js WebGL rig) | Removes predefined-phrase-only limitations while **never fabricating unverified random hand gestures**: maps semantic concepts to verified ASL/BSL/ISL glosses, falls back to verified A–Z fingerspelling for names/terms, and explicitly lists `unsupportedConcepts`. |
| **Camera Sign Recognition (`/two-way`)** | Motion-gated temporal frame sampler (up to 6 frames) + Gemini vision interpreter (`/api/sign/recognize`) | Client frame sampler → server Gemini API | Samples only frames with meaningful motion (`MIN_MOTION_DELTA = 3.2`) to avoid redundant uploads; rejects low-confidence or blurry frames honestly (`recognized: false` + retry guidance). |
| **Natural Indian Hindi / Hinglish Speech** | Browser Web Speech API + locale-aware Indian voice ranker (`src/services/speechService.ts`) | Client browser | Detects Devanagari script and Roman Hinglish markers, strictly prioritizes native `hi-IN` Indian voices first (then `en-IN` with transparent user notice), and never silently passes off `en-US` as native Hindi. |

---

## 2. Qualitative Scenario Analysis (Vision Pipeline)

Because COCO-SSD (`lite_mobilenet_v2`) is a general-purpose 80-class pretrained detector and Gemini provides semantic context on demand, performance varies meaningfully across physical environments:

### 2.1 Lighting Conditions
- **Well-lit indoor / outdoor daylight:** COCO-SSD detects large foreground objects (people, chairs, tables, vehicles, bottles, laptops) consistently; Gemini OCR reads printed signage and medicine labels reliably.
- **Dim / backlit / night scenes:** On-device brightness sampling (`measureFrameBrightness` in `src/services/visionCvService.ts`) detects average frame luminance below `42 / 255` and explicitly flags `isLowLight = true`. Both the local narrator and Gemini prompt warn the user that lighting is too dim for safe obstacle assurance rather than guessing.

### 2.2 Occlusion & Partial Visibility
- **Partial occlusion (e.g., chair behind table, person half-in-frame):** Bounding-box area ratios shrink when an object is clipped at the camera edge, which can cause proximity to read `medium` instead of `near`. The Vision Assistant therefore communicates relative position + qualitative proximity and never claims exact clearance.
- **Unlabeled hazards (wet floors, glass doors, thin cables, drop-offs, uneven curbs, stairs):** **Critical limitation:** COCO-SSD's 80 COCO classes do **not** include stairs, curbs, holes, glass doors, or wet floors. Safety Awareness mode forwards frames to Gemini multimodal reasoning to help spot structural hazards, but **Accessibility Copilot is an assistive aid and must never replace a white cane, guide dog, or human orientation & mobility support.**

### 2.3 Crowded Scenes & Repetition Control
- **Dense rooms / street scenes:** Raw object detectors can flood blind users with 15+ noisy boxes per second. `spatialAnalyzer.ts` enforces:
  1. Confidence thresholding (`minScore = 0.45`).
  2. Safety-priority ranking (vehicles, people, bicycles, animals, furniture/obstacles ahead first).
  3. Top-K summarization (maximum 5 concise objects per local pass).
  4. Scene signature deduplication (`buildSceneSignature` + `hasSceneSignificantlyChanged`) so continuous mode stays silent unless the scene materially changes.

### 2.4 Camera Angle & Motion Blur
- Handheld movement at walking speed introduces motion blur that degrades both COCO-SSD scores and OCR legibility. Continuous mode throttles scans and lets users pause, stop, or ask targeted questions (`"Mere saamne kya hai?"`, `"Left side mein kya hai?"`, `"Is board par kya likha hai?"`).

---

## 3. Latency & Resource Profiling Methodology

Runtime latency is instrumented directly in the browser (`visionCvService.ts` returns `latencyMs` via `performance.now()` on every detection cycle):
- **Initial COCO-SSD lazy load:** Loaded only when entering `/vision` (excluded from initial app bundle). First load fetches model weights and initializes the TF.js WebGL backend (or CPU fallback if WebGL is unavailable).
- **Per-frame local CV inference:** Typically tens of milliseconds on WebGL-enabled devices; higher on CPU-only fallback. Continuous assistance dynamically spaces scans to protect mobile battery and prevent overlapping speech.
- **Gemini multimodal requests (`/api/describe`, `/api/chat`, `/api/sign/translate`):** Network-bound server round-trip depending on payload size (downscaled JPEG frames capped at max 900px width) and Gemini API responsiveness.
- **3D Sign Avatar (`SignAvatarStage.tsx`):** Lazy-loaded via React `Suspense`, mounts WebGLRenderer once, throttles React timeline updates to `<= 12 Hz`, uses `gl.fenceSync` pacing on software WebGL, and renders a crisp 2D fallback card automatically if WebGL is unavailable.

---

## 4. Datasets, Pretrained Weights & Licensing Notes

- **COCO-SSD (`@tensorflow-models/coco-ssd`, `lite_mobilenet_v2`):** Pretrained on the Microsoft COCO dataset (80 everyday categories), distributed under Apache 2.0 via TensorFlow.js. No custom retraining weights were claimed or bundled.
- **Verified Sign Skeletal Dictionary (`src/sign/signDictionary.ts`):** Hand-authored procedural keyframe library containing **63 verified core signs** plus **26 A–Z fingerspelling handshapes** across ASL, BSL, and ISL grammar notes. It is a **starter assistive vocabulary**, not a comprehensive dictionary of every regional sign or idiom.
- **Google Gemini API (`@google/genai`):** Accessed exclusively through authenticated server-side routes in `server.ts`. No user camera frames or chat prompts are stored on disk by the server.

---

## 5. Automated Verification Scope in Repository

Unit tests (`npm test` / `tsx --test src/sign/signEngine.test.ts src/utils/platformLogic.test.ts`) deterministically verify:
- Spatial zone mapping (`far-left` to `far-right`, `above` to `below`), qualitative proximity tiers (`near`/`medium`/`far`), safety priority sorting, and scene-change deduplication.
- Hindi, Hinglish, and English voice command intent parsing.
- Indian Hindi (`hi-IN`) and Indian English (`en-IN`) voice scoring and honest fallback diagnostics (verifying `en-US` is never misrepresented as native Hindi).
- Sign sequence compilation, A–Z fingerspelling fallback, smooth skeletal interpolation, and unmapped token honesty.

Formal real-world accuracy benchmarks (e.g., mAP on custom mobility scenes, Word Error Rate on live ISL signers across lighting/skin tones) remain **future empirical evaluation work** requiring consented real-world test datasets.
