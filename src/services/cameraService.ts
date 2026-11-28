export type CameraFacingMode = 'user' | 'environment';

export interface CameraStreamResult {
  stream: MediaStream;
  facingMode: CameraFacingMode;
  canSwitchCamera: boolean;
}

export function isCameraSupported(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices?.getUserMedia)
  );
}

export async function hasMultipleCameras(): Promise<boolean> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) {
    return false;
  }
  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    const videoInputs = devices.filter((d) => d.kind === 'videoinput');
    return videoInputs.length > 1;
  } catch {
    return false;
  }
}

export async function requestCameraStream(
  facingMode: CameraFacingMode = 'user'
): Promise<CameraStreamResult> {
  if (!isCameraSupported()) {
    throw new Error('Camera access is not available in this browser.');
  }

  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: { ideal: facingMode },
        width: { ideal: 960, max: 1280 },
        height: { ideal: 720, max: 720 },
        frameRate: { ideal: 24, max: 30 },
      },
      audio: false,
    });
  } catch (err) {
    // Fallback to any available camera if facingMode constraint failed
    if (err instanceof DOMException && err.name === 'OverconstrainedError') {
      stream = await navigator.mediaDevices.getUserMedia({
        video: true,
        audio: false,
      });
    } else if (err instanceof DOMException && err.name === 'NotAllowedError') {
      throw new Error('Camera permission was denied. Please allow camera access to sign.');
    } else if (err instanceof DOMException && err.name === 'NotFoundError') {
      throw new Error('No camera device was detected on this device.');
    } else {
      throw new Error('Could not start the camera. Check permissions or try again.');
    }
  }

  const canSwitchCamera = await hasMultipleCameras();
  return { stream, facingMode, canSwitchCamera };
}

export function stopCameraStream(stream: MediaStream | null): void {
  if (!stream) return;
  for (const track of stream.getTracks()) {
    try {
      track.stop();
    } catch {
      // Ignore already ended track
    }
  }
}

/**
 * Captures a compact, high-clarity JPEG frame from a live <video> element
 * along with a tiny grayscale motion signature to skip completely static frames.
 */
export function captureSampledFrame(
  video: HTMLVideoElement,
  canvas: HTMLCanvasElement,
  targetWidth = 448,
  jpegQuality = 0.78
): { dataUrl: string; lumaSample: Uint8Array } | null {
  if (video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) {
    return null;
  }
  const aspect = video.videoHeight / video.videoWidth;
  const width = Math.min(targetWidth, video.videoWidth);
  const height = Math.max(1, Math.round(width * aspect));

  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }

  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;

  ctx.drawImage(video, 0, 0, width, height);
  const dataUrl = canvas.toDataURL('image/jpeg', jpegQuality);

  // Sample a 16x12 coarse brightness grid for fast motion comparison
  const imageData = ctx.getImageData(0, 0, width, height).data;
  const cols = 16;
  const rows = 12;
  const lumaSample = new Uint8Array(cols * rows);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const px = Math.floor(((c + 0.5) / cols) * width);
      const py = Math.floor(((r + 0.5) / rows) * height);
      const idx = (py * width + px) * 4;
      lumaSample[r * cols + c] = Math.round(
        0.299 * imageData[idx] + 0.587 * imageData[idx + 1] + 0.114 * imageData[idx + 2]
      );
    }
  }

  return { dataUrl, lumaSample };
}

/**
 * Computes mean absolute luma difference (0..255) between two frame samples.
 */
export function computeMotionDelta(a: Uint8Array | null, b: Uint8Array | null): number {
  if (!a || !b || a.length !== b.length || a.length === 0) return 255;
  let sum = 0;
  for (let i = 0; i < a.length; i++) {
    sum += Math.abs(a[i] - b[i]);
  }
  return sum / a.length;
}
