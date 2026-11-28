export type CameraFacingMode = 'user' | 'environment';

export interface CameraDeviceInfo {
  deviceId: string;
  label: string;
  isVirtual: boolean;
}

export interface CameraStreamResult {
  stream: MediaStream;
  facingMode: CameraFacingMode;
  activeDeviceId: string;
  activeLabel: string;
  isVirtualCamera: boolean;
  devices: CameraDeviceInfo[];
  canSwitchCamera: boolean;
}

const VIRTUAL_CAMERA_PATTERN =
  /\b(virtual|phone link|link to windows|windows virtual|cross device|obs\b|droidcam|iriun|camo\b|snap camera|manycam|epoccam|ivcam|vcam|xsplit|ndi|splitter|youcam|avatarify|mmhmm|dummy|placeholder)\b/i;

const DESKTOP_PHONE_BRIDGE_PATTERN =
  /\b(phone|mobile|android|iphone|galaxy|redmi|xiaomi|oneplus|realme|vivo|oppo|poco|pixel\s*\d|motorola|moto\s*g|moto\s*e|infinix|tecno|iqoo|honor|huawei|sm-[a-z0-9]+|rmx\d+|cph\d+)\b/i;

const PHYSICAL_WEBCAM_PATTERN =
  /\b(integrated|built-in|internal|facetime|webcam|uvc|usb\s*2\.?0|usb\s*video|usb\s*camera|truevision|wide\s*vision|easycamera|hd\s*user\s*facing|hd\s*camera|logitech|brio|c920|c922|chicony|bison|realtek|sunplus|lifecam|elgato|razer|anker)\b/i;

const REAR_CAMERA_PATTERN = /\b(back|rear|environment|world|main camera)\b/i;
const FRONT_CAMERA_PATTERN = /\b(front|user|facetime|integrated|hd webcam|selfie|internal|built-in|easycamera|truevision|wide vision)\b/i;

function isDesktopBrowser(): boolean {
  if (typeof navigator === 'undefined') return true;
  return !/Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '');
}

/**
 * Identifies software/virtual cameras and desktop phone-bridge cameras (such as
 * Windows Phone Link / Link to Windows placeholder feeds, which often appear under
 * the paired phone's brand/model name on Windows 11, OBS Virtual Camera, DroidCam, etc.).
 */
export function isLikelyVirtualCameraLabel(
  label: string,
  treatPhoneNamesAsVirtual: boolean = isDesktopBrowser()
): boolean {
  if (!label) return false;
  if (VIRTUAL_CAMERA_PATTERN.test(label)) return true;
  if (treatPhoneNamesAsVirtual && DESKTOP_PHONE_BRIDGE_PATTERN.test(label)) {
    return !PHYSICAL_WEBCAM_PATTERN.test(label);
  }
  return false;
}

export function isLikelyPhysicalWebcamLabel(label: string): boolean {
  if (!label) return false;
  return PHYSICAL_WEBCAM_PATTERN.test(label) && !VIRTUAL_CAMERA_PATTERN.test(label);
}

/**
 * Sorts known physical webcams first, standard cameras second, and virtual/phone-bridge
 * placeholder cameras last while preserving relative order within each group.
 */
export function sortCameraDevices(devices: CameraDeviceInfo[]): CameraDeviceInfo[] {
  const rank = (d: CameraDeviceInfo): number => {
    if (d.isVirtual) return 2;
    if (isLikelyPhysicalWebcamLabel(d.label)) return 0;
    return 1;
  };
  return [...devices].sort((a, b) => rank(a) - rank(b));
}

/**
 * Detects computer-generated monochrome black-and-white placeholder icons
 * (such as the Windows Phone Link disconnected white "(i)" smartphone icon on pure black)
 * from an RGBA pixel buffer. Returns false for normal colorful scenes and dark rooms.
 */
export function analyzeFrameForPlaceholder(rgba: Uint8ClampedArray): boolean {
  const totalPixels = Math.floor(rgba.length / 4);
  if (totalPixels < 64) return false;

  let nearBlack = 0;
  let nearWhite = 0;
  let chromatic = 0;

  for (let i = 0; i < totalPixels * 4; i += 4) {
    const r = rgba[i];
    const g = rgba[i + 1];
    const b = rgba[i + 2];
    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    if (maxC <= 18) {
      nearBlack += 1;
    } else if (minC >= 225) {
      nearWhite += 1;
    }
    if (maxC - minC >= 24) {
      chromatic += 1;
    }
  }

  const nearBlackRatio = nearBlack / totalPixels;
  const nearWhiteRatio = nearWhite / totalPixels;
  const chromaticRatio = chromatic / totalPixels;

  // Pure black background + crisp white icon strokes + virtually zero color
  return nearBlackRatio >= 0.62 && nearWhiteRatio >= 0.015 && chromaticRatio <= 0.02;
}

/**
 * Inspects a live <video> element once to check whether it is outputting a static
 * monochrome placeholder icon (e.g. disconnected Windows Phone Link feed).
 */
export function detectPlaceholderVideoFeed(video: HTMLVideoElement): boolean {
  if (video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) {
    return false;
  }
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 36;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return false;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    return analyzeFrameForPlaceholder(data);
  } catch {
    return false;
  }
}

/**
 * Returns the next camera deviceId in the list for deterministic camera switching
 * across desktop laptops and mobile multi-camera devices.
 */
export function getNextCameraDeviceId(
  devices: CameraDeviceInfo[],
  currentDeviceId: string
): string | null {
  if (devices.length < 2) return null;
  const idx = devices.findIndex((d) => d.deviceId === currentDeviceId);
  const nextIdx = idx >= 0 ? (idx + 1) % devices.length : 0;
  return devices[nextIdx]?.deviceId ?? null;
}

export function isCameraSupported(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices?.getUserMedia)
  );
}

export async function listCameraDevices(): Promise<CameraDeviceInfo[]> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) {
    return [];
  }
  try {
    const raw = await navigator.mediaDevices.enumerateDevices();
    const mapped: CameraDeviceInfo[] = raw
      .filter((d) => d.kind === 'videoinput' && Boolean(d.deviceId))
      .map((d, index) => {
        const label = d.label?.trim() || `Camera ${index + 1}`;
        return {
          deviceId: d.deviceId,
          label,
          isVirtual: isLikelyVirtualCameraLabel(label),
        };
      });
    return sortCameraDevices(mapped);
  } catch {
    return [];
  }
}

export async function hasMultipleCameras(): Promise<boolean> {
  const devices = await listCameraDevices();
  return devices.length > 1;
}

function pickPreferredPhysicalDevice(
  devices: CameraDeviceInfo[],
  facingMode: CameraFacingMode
): CameraDeviceInfo | null {
  const sorted = sortCameraDevices(devices);
  const physical = sorted.filter((d) => !d.isVirtual);
  if (physical.length === 0) return null;

  if (facingMode === 'environment') {
    const rear = physical.find((d) => REAR_CAMERA_PATTERN.test(d.label));
    if (rear) return rear;
  } else {
    const front = physical.find((d) => FRONT_CAMERA_PATTERN.test(d.label));
    if (front) return front;
  }

  return physical[0];
}

async function openVideoStream(constraints: MediaTrackConstraints | boolean): Promise<MediaStream> {
  try {
    return await navigator.mediaDevices.getUserMedia({
      video: constraints,
      audio: false,
    });
  } catch (err) {
    if (
      err instanceof DOMException &&
      (err.name === 'OverconstrainedError' || err.name === 'NotReadableError')
    ) {
      // Retry with relaxed constraints if exact resolution/facingMode was unsupported
      if (typeof constraints === 'object' && constraints.deviceId) {
        const id =
          typeof constraints.deviceId === 'string'
            ? constraints.deviceId
            : 'exact' in constraints.deviceId
              ? constraints.deviceId.exact
              : 'ideal' in constraints.deviceId
                ? constraints.deviceId.ideal
                : undefined;
        if (typeof id === 'string') {
          return await navigator.mediaDevices.getUserMedia({
            video: { deviceId: { ideal: id } },
            audio: false,
          });
        }
      }
      return await navigator.mediaDevices.getUserMedia({
        video: true,
        audio: false,
      });
    }
    throw err;
  }
}

function formatCameraError(err: unknown): Error {
  if (err instanceof DOMException) {
    if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
      return new Error(
        'Camera permission was denied. Please allow camera access in your browser bar and try again.'
      );
    }
    if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
      return new Error('No camera device was detected on this device.');
    }
    if (err.name === 'NotReadableError' || err.name === 'TrackStartError') {
      return new Error(
        'Your camera is currently in use by another app. Close other video apps or switch cameras.'
      );
    }
  }
  return new Error('Could not start the camera. Check permissions or switch camera devices.');
}

/**
 * Requests a live camera stream while automatically avoiding disconnected virtual
 * cameras (such as Windows Phone Link / Link to Windows placeholder feeds) whenever
 * a real physical webcam is available.
 */
export async function requestCameraStream(
  facingMode: CameraFacingMode = 'user',
  preferredDeviceId?: string
): Promise<CameraStreamResult> {
  if (!isCameraSupported()) {
    throw new Error('Camera access is not available in this browser.');
  }

  let stream: MediaStream;
  try {
    if (preferredDeviceId) {
      stream = await openVideoStream({
        deviceId: { exact: preferredDeviceId },
        width: { ideal: 960, max: 1280 },
        height: { ideal: 720, max: 720 },
        frameRate: { ideal: 24, max: 30 },
      });
    } else {
      // Pre-check enumerated devices if permission was already granted earlier
      const preDevices = await listCameraDevices();
      const hasLabeledDevices = preDevices.some((d) => !/^Camera \d+$/.test(d.label));
      const prePhysical = hasLabeledDevices
        ? pickPreferredPhysicalDevice(preDevices, facingMode)
        : null;

      if (
        prePhysical &&
        (preDevices.some((d) => d.isVirtual) || isLikelyPhysicalWebcamLabel(prePhysical.label))
      ) {
        stream = await openVideoStream({
          deviceId: { exact: prePhysical.deviceId },
          width: { ideal: 960, max: 1280 },
          height: { ideal: 720, max: 720 },
          frameRate: { ideal: 24, max: 30 },
        });
      } else {
        stream = await openVideoStream({
          facingMode: { ideal: facingMode },
          width: { ideal: 960, max: 1280 },
          height: { ideal: 720, max: 720 },
          frameRate: { ideal: 24, max: 30 },
        });
      }
    }
  } catch (err) {
    throw formatCameraError(err);
  }

  // Re-enumerate now that permission is guaranteed and real device labels are visible
  let devices = await listCameraDevices();
  let track = stream.getVideoTracks()[0];
  let activeSettings = track?.getSettings?.() ?? {};
  let activeDeviceId = activeSettings.deviceId ?? preferredDeviceId ?? '';
  let activeLabel = track?.label?.trim() || 'Active Camera';

  // Auto-switch off disconnected virtual/placeholder cameras (e.g. Phone Link "(i)" screen)
  // or unrecognized non-webcam devices when user did not pick a specific deviceId and a
  // real physical webcam exists.
  const otherDevices = devices.filter((d) => d.deviceId !== activeDeviceId);
  const hasKnownPhysicalAlternative = otherDevices.some((d) =>
    isLikelyPhysicalWebcamLabel(d.label)
  );
  const shouldAutoSwitch =
    !preferredDeviceId &&
    (isLikelyVirtualCameraLabel(activeLabel) ||
      (!isLikelyPhysicalWebcamLabel(activeLabel) && hasKnownPhysicalAlternative));

  if (shouldAutoSwitch) {
    const physicalFallback = pickPreferredPhysicalDevice(otherDevices, facingMode);
    if (physicalFallback) {
      try {
        const physicalStream = await openVideoStream({
          deviceId: { exact: physicalFallback.deviceId },
          width: { ideal: 960, max: 1280 },
          height: { ideal: 720, max: 720 },
          frameRate: { ideal: 24, max: 30 },
        });
        stopCameraStream(stream);
        stream = physicalStream;
        track = stream.getVideoTracks()[0];
        activeSettings = track?.getSettings?.() ?? {};
        activeDeviceId = activeSettings.deviceId ?? physicalFallback.deviceId;
        activeLabel = track?.label?.trim() || physicalFallback.label;
        devices = await listCameraDevices();
      } catch {
        // Keep original stream if opening the physical device failed
      }
    }
  }

  const resolvedFacing: CameraFacingMode =
    activeSettings.facingMode === 'environment'
      ? 'environment'
      : activeSettings.facingMode === 'user'
        ? 'user'
        : facingMode;

  return {
    stream,
    facingMode: resolvedFacing,
    activeDeviceId,
    activeLabel,
    isVirtualCamera: isLikelyVirtualCameraLabel(activeLabel),
    devices,
    canSwitchCamera: devices.length > 1,
  };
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
