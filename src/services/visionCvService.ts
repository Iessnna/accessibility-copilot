import type { RawDetectionBox } from '../types/platform';

interface CocoSsdModelLike {
  detect: (
    img: HTMLVideoElement | HTMLImageElement | HTMLCanvasElement,
    maxNumBoxes?: number,
    minScore?: number
  ) => Promise<Array<{ bbox: [number, number, number, number]; class: string; score: number }>>;
}

export type VisionCvStatus = 'idle' | 'loading' | 'ready' | 'error';

let cachedModelPromise: Promise<CocoSsdModelLike> | null = null;
let loadedBackendName = 'uninitialized';

export function getVisionCvBackendName(): string {
  return loadedBackendName;
}

/**
 * Lazily loads TensorFlow.js and the lightweight COCO-SSD (lite_mobilenet_v2)
 * pretrained object detector on demand so initial page load stays fast on low-end devices.
 */
export async function loadLocalObjectDetector(): Promise<CocoSsdModelLike> {
  if (cachedModelPromise) return cachedModelPromise;

  cachedModelPromise = (async () => {
    const tf = await import('@tensorflow/tfjs');
    try {
      await tf.setBackend('webgl');
      await tf.ready();
    } catch {
      await tf.setBackend('cpu');
      await tf.ready();
    }
    loadedBackendName = tf.getBackend() || 'cpu';

    const cocoSsd = await import('@tensorflow-models/coco-ssd');
    const model = await cocoSsd.load({ base: 'lite_mobilenet_v2' });
    return model as CocoSsdModelLike;
  })().catch((err) => {
    cachedModelPromise = null;
    throw err;
  });

  return cachedModelPromise;
}

export interface LocalDetectionRunResult {
  detections: RawDetectionBox[];
  latencyMs: number;
  backend: string;
}

export async function detectObjectsLocally(
  source: HTMLVideoElement | HTMLImageElement | HTMLCanvasElement,
  maxBoxes = 10,
  minScore = 0.4
): Promise<LocalDetectionRunResult> {
  const model = await loadLocalObjectDetector();
  const t0 = performance.now();
  const raw = await model.detect(source, maxBoxes, minScore);
  const latencyMs = Math.round(performance.now() - t0);

  return {
    detections: raw.map((item) => ({
      label: item.class,
      score: item.score,
      bbox: item.bbox,
    })),
    latencyMs,
    backend: loadedBackendName,
  };
}

/**
 * Estimates average frame luminance (0-255) on a tiny downsampled canvas
 * so Vision Assistant can honestly warn about low-light / dark conditions.
 */
export function estimateFrameBrightness(
  source: HTMLVideoElement | HTMLImageElement | HTMLCanvasElement
): { brightness: number; isLowLight: boolean } {
  try {
    const c = document.createElement('canvas');
    c.width = 32;
    c.height = 24;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    if (!ctx) return { brightness: 128, isLowLight: false };
    ctx.drawImage(source, 0, 0, 32, 24);
    const data = ctx.getImageData(0, 0, 32, 24).data;
    let sum = 0;
    const pixels = data.length / 4;
    for (let i = 0; i < data.length; i += 4) {
      sum += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    }
    const brightness = Math.round(sum / Math.max(1, pixels));
    return { brightness, isLowLight: brightness < 42 };
  } catch {
    return { brightness: 128, isLowLight: false };
  }
}
