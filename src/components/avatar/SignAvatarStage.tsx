import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import gsap from 'gsap';
import {
  applyPoseToHumanoid,
  buildSigningHumanoid,
  type HumanoidRig,
} from './humanoidBuilder';
import { getRestPose, sampleSequenceAtTime } from '../../sign/signEngine';
import type {
  CompiledSignSequence,
  PlaybackStatus,
} from '../../types/communication';

export type CameraPreset = 'standard' | 'hands' | 'wide';

interface SignAvatarStageProps {
  sequence: CompiledSignSequence | null;
  status: PlaybackStatus;
  playbackTime: number;
  playbackRunId?: number;
  speed: number;
  cameraPreset: CameraPreset;
  isFullScreen: boolean;
  appearance?: 'female' | 'male';
  onTimeUpdate: (time: number, activeGloss: string | null, activeIndex: number) => void;
  onPlaybackComplete: () => void;
}

function detectWebGLSupport(): { supported: boolean; isSoftwareGl: boolean } {
  if (typeof document === 'undefined') {
    return { supported: false, isSoftwareGl: true };
  }
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    if (!gl) {
      return { supported: false, isSoftwareGl: true };
    }
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    const isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    return { supported: true, isSoftwareGl };
  } catch {
    return { supported: false, isSoftwareGl: true };
  }
}

const CAMERA_PRESETS: Record<CameraPreset, { pos: [number, number, number]; target: [number, number, number] }> = {
  standard: { pos: [0, 1.12, 1.88], target: [0, 0.94, 0] },
  hands: { pos: [0, 1.1, 1.44], target: [0, 0.98, 0.05] },
  wide: { pos: [0, 1.1, 2.15], target: [0, 0.92, 0] },
};

/**
 * Lightweight 2D SVG Fallback if WebGL is unavailable on a low-end device.
 */
function Fallback2DSigner({
  activeGloss,
  activeLabel,
  description,
  expression,
  appearance,
}: {
  activeGloss: string | null;
  activeLabel: string | null;
  description: string | null;
  expression: string | null;
  appearance: 'female' | 'male';
}) {
  const topColor = appearance === 'male' ? '#243854' : '#168C24';
  return (
    <div className="flex h-full w-full flex-col items-center justify-center bg-[#292B31] p-6 text-center">
      <div className="mb-3 rounded-lg bg-white/10 px-3 py-1 font-mono text-[11px] text-white/75">
        2D Visual Fallback · {appearance === 'female' ? 'Female' : 'Male'} Signer · WebGL Unavailable
      </div>
      <svg
        viewBox="0 0 220 220"
        className="h-44 w-44"
        fill="none"
        aria-hidden="true"
      >
        <circle cx="110" cy="110" r="96" fill="#383B43" stroke="#24B32B" strokeOpacity="0.45" strokeWidth="1.5" />
        {appearance === 'female' ? (
          <path d="M74 62 C72 95 76 112 84 118 L136 118 C144 112 148 95 146 62 C144 38 128 32 110 32 C92 32 76 38 74 62 Z" fill="#2D1D18" />
        ) : (
          <path d="M80 56 C82 36 96 32 110 32 C124 32 138 36 140 56 Z" fill="#1F1A17" />
        )}
        <circle cx="110" cy="64" r="27" fill="#D9A17C" stroke="#292B31" strokeWidth="3" />
        <path
          d={appearance === 'male'
            ? 'M46 192 C46 136 72 112 110 112 C148 112 174 136 174 192'
            : 'M56 192 C56 140 76 112 110 112 C144 112 164 140 164 192'}
          fill={topColor}
          stroke="#FFFFFF"
          strokeOpacity="0.18"
          strokeWidth="2"
        />
        <circle cx="99" cy="60" r="3" fill="#292B31" />
        <circle cx="121" cy="60" r="3" fill="#292B31" />
        <path d="M98 73 Q110 82 122 73" stroke="#292B31" strokeWidth="3" strokeLinecap="round" />
        <path
          d="M62 152 Q78 118 96 126"
          stroke="#D9A17C"
          strokeWidth="12"
          strokeLinecap="round"
        />
        <path
          d="M158 152 Q142 118 124 126"
          stroke="#D9A17C"
          strokeWidth="12"
          strokeLinecap="round"
        />
      </svg>
      <p className="mt-3 font-display text-xl font-bold text-white">
        {activeLabel ?? activeGloss ?? 'Ready to sign'}
      </p>
      {activeGloss && (
        <p className="mt-1 font-mono text-xs font-medium tracking-wider text-[#24B32B]">
          Gloss: {activeGloss} {expression ? `· Expression: ${expression.replace('_', ' ')}` : ''}
        </p>
      )}
      {description && (
        <p className="mt-2 max-w-sm text-sm leading-relaxed text-white/75">{description}</p>
      )}
    </div>
  );
}

export default function SignAvatarStage({
  sequence,
  status,
  playbackTime,
  playbackRunId = 0,
  speed,
  cameraPreset,
  isFullScreen,
  appearance = 'female',
  onTimeUpdate,
  onPlaybackComplete,
}: SignAvatarStageProps) {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const [webglUnavailable, setWebglUnavailable] = useState(false);
  const [avatarLoadError, setAvatarLoadError] = useState<string | null>(null);

  // Store mutable playback state in refs so WebGLRenderer mounts ONCE and never resets
  const stateRef = useRef({
    sequence,
    status,
    playbackTime,
    playbackRunId,
    speed,
    appearance,
    onTimeUpdate,
    onPlaybackComplete,
  });

  stateRef.current = {
    sequence,
    status,
    playbackTime,
    playbackRunId,
    speed,
    appearance,
    onTimeUpdate,
    onPlaybackComplete,
  };

  const requestRenderRef = useRef<(() => void) | null>(null);
  const localTimeRef = useRef<number>(playbackTime);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const humanoidRef = useRef<HumanoidRig | null>(null);
  const currentAppearanceRef = useRef<'female' | 'male' | null>(null);
  const maxAnisotropyRef = useRef<number>(4);
  const isSoftwareGlRef = useRef<boolean>(false);
  const lookTargetRef = useRef(new THREE.Vector3(0, 0.94, 0));

  // Sync camera framing smoothly via GSAP when cameraPreset or full-screen changes
  useEffect(() => {
    const cam = cameraRef.current;
    if (!cam) return;
    const preset = CAMERA_PRESETS[cameraPreset];
    const zAdjust = isFullScreen ? -0.08 : 0;
    const targetPos = {
      x: preset.pos[0],
      y: preset.pos[1],
      z: preset.pos[2] + zAdjust,
    };
    const targetLook = {
      x: preset.target[0],
      y: preset.target[1],
      z: preset.target[2],
    };

    const tween1 = gsap.to(cam.position, {
      ...targetPos,
      duration: 0.55,
      ease: 'power2.out',
      onUpdate: () => {
        cam.lookAt(lookTargetRef.current);
        requestRenderRef.current?.();
      },
    });
    const tween2 = gsap.to(lookTargetRef.current, {
      ...targetLook,
      duration: 0.55,
      ease: 'power2.out',
      onUpdate: () => {
        cam.lookAt(lookTargetRef.current);
        requestRenderRef.current?.();
      },
    });

    return () => {
      tween1.kill();
      tween2.kill();
    };
  }, [cameraPreset, isFullScreen]);

  // Trigger a redraw whenever external playback props or replay/new-task run ID update
  useEffect(() => {
    requestRenderRef.current?.();
  }, [sequence, status, playbackTime, speed, playbackRunId]);

  // Swap ONLY the humanoid mesh rig inside the persistent Three.js scene when appearance changes
  useEffect(() => {
    const scene = sceneRef.current;
    const renderer = rendererRef.current;
    const camera = cameraRef.current;
    if (!scene || !renderer || !camera) return;
    if (currentAppearanceRef.current === appearance && humanoidRef.current) return;

    try {
      const nextRig = buildSigningHumanoid(maxAnisotropyRef.current, appearance);
      const prevRig = humanoidRef.current;
      if (prevRig) {
        scene.remove(prevRig.root);
        prevRig.dispose();
      }
      humanoidRef.current = nextRig;
      currentAppearanceRef.current = appearance;
      scene.add(nextRig.root);

      const st = stateRef.current;
      const pose =
        st.status === 'idle' && localTimeRef.current <= 0.001
          ? getRestPose()
          : sampleSequenceAtTime(st.sequence, localTimeRef.current);
      applyPoseToHumanoid(nextRig, pose, performance.now() / 1000);
      if (!isSoftwareGlRef.current) {
        renderer.compile(scene, camera);
      }
      renderer.render(scene, camera);
      setAvatarLoadError(null);
      requestRenderRef.current?.();
    } catch (err) {
      console.error(`Failed to build ${appearance} 3D avatar rig:`, err);
      setAvatarLoadError(
        `Could not load the ${appearance} 3D signing avatar. Please retry switching appearance.`
      );
    }
  }, [appearance]);

  // Mount Three.js scene ONCE
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const { supported, isSoftwareGl } = detectWebGLSupport();
    if (!supported) {
      setWebglUnavailable(true);
      return;
    }

    let disposed = false;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
        alpha: false,
        preserveDrawingBuffer: isSoftwareGl,
      });
    } catch {
      setWebglUnavailable(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
    );
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x292b31);
    scene.fog = new THREE.Fog(0x292b31, 3.0, 6.5);

    // Procedural studio environment map on hardware GPUs (skip expensive PMREM pass on software WebGL)
    let envTarget: THREE.WebGLRenderTarget | null = null;
    if (!isSoftwareGl) {
      const pmremGenerator = new THREE.PMREMGenerator(renderer);
      const roomEnv = new RoomEnvironment();
      envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
      scene.environment = envTarget.texture;
      roomEnv.dispose();
      pmremGenerator.dispose();
    }

    const initialWidth = Math.max(mount.clientWidth, 320);
    const initialHeight = Math.max(mount.clientHeight, 240);

    const camera = new THREE.PerspectiveCamera(34, initialWidth / initialHeight, 0.1, 20);
    camera.position.set(0, 1.12, 1.88);
    lookTargetRef.current.set(0, 0.94, 0);
    camera.lookAt(lookTargetRef.current);
    cameraRef.current = camera;

    renderer.setSize(initialWidth, initialHeight, false);

    // 3-point Liquid Retina studio lighting rig so skin, hands, and finger articulation stay crisp
    const keyLight = new THREE.DirectionalLight(0xfff4ea, 2.05);
    keyLight.position.set(1.3, 2.1, 1.85);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 0.4;
    keyLight.shadow.camera.far = 5.5;
    const d = 1.1;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const hemiLight = new THREE.HemisphereLight(0xf1f3fa, 0x262b38, 1.15);
    scene.add(hemiLight);

    const rimLight = new THREE.DirectionalLight(0xb8e6bc, 0.72);
    rimLight.position.set(-1.5, 1.6, -1.2);
    scene.add(rimLight);

    // Subtle charcoal studio backdrop arc & grounded contact disc
    const backdropGeo = new THREE.CylinderGeometry(2.4, 2.4, 3.2, 32, 1, true, Math.PI * 0.65, Math.PI * 0.7);
    const backdropMat = new THREE.MeshStandardMaterial({
      color: 0x343842,
      roughness: 0.92,
      metalness: 0.04,
      side: THREE.BackSide,
    });
    const backdropMesh = new THREE.Mesh(backdropGeo, backdropMat);
    backdropMesh.position.set(0, 1.1, -0.35);
    scene.add(backdropMesh);

    const shadowDiscGeo = new THREE.CircleGeometry(0.45, 32);
    const shadowDiscMat = new THREE.MeshBasicMaterial({
      color: 0x0d0f14,
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
    });
    const shadowDisc = new THREE.Mesh(shadowDiscGeo, shadowDiscMat);
    shadowDisc.rotation.x = -Math.PI / 2;
    shadowDisc.position.set(0, 0.56, 0);
    scene.add(shadowDisc);

    // Build initial sculpted articulated 3D signing humanoid for the selected appearance
    sceneRef.current = scene;
    rendererRef.current = renderer;
    maxAnisotropyRef.current = renderer.capabilities.getMaxAnisotropy();
    isSoftwareGlRef.current = isSoftwareGl;

    const initialAppearance = stateRef.current.appearance;
    try {
      const initialHumanoid: HumanoidRig = buildSigningHumanoid(
        maxAnisotropyRef.current,
        initialAppearance
      );
      humanoidRef.current = initialHumanoid;
      currentAppearanceRef.current = initialAppearance;
      scene.add(initialHumanoid.root);
      setAvatarLoadError(null);
    } catch (err) {
      console.error(`Failed to build ${initialAppearance} 3D avatar rig:`, err);
      setAvatarLoadError(
        `Could not load the ${initialAppearance} 3D signing avatar.`
      );
    }

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Handle WebGL context loss gracefully
    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglUnavailable(true);
    };
    const onContextRestored = () => {
      setWebglUnavailable(false);
      requestRender();
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    // ResizeObserver for clean container responsiveness (desktop, mobile, fullscreen)
    const resizeObserver = new ResizeObserver((entries) => {
      if (disposed) return;
      for (const entry of entries) {
        const w = Math.max(Math.floor(entry.contentRect.width), 100);
        const h = Math.max(Math.floor(entry.contentRect.height), 100);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
        // Immediately repaint after setSize() clears the WebGL drawing buffer
        renderer.render(scene, camera);
        requestRender();
      }
    });
    resizeObserver.observe(mount);

    // Software-WebGL-safe frame pacing using gl.fenceSync + afterDraw()
    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let lastTimestamp = performance.now();
    let lastReportedUiMs = 0;
    let lastRunId = stateRef.current.playbackRunId;
    let lastSequence = stateRef.current.sequence;
    let lastReportedTime = stateRef.current.playbackTime;
    let wasPlaying = false;
    localTimeRef.current = stateRef.current.playbackTime;

    function afterDraw(cb: () => void) {
      if (disposed) return;
      const gl = renderer.getContext() as WebGL2RenderingContext | null;
      if (gl && typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          const statusFlag = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
          if (statusFlag === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 65);
          }
        };
        frameId = window.setTimeout(poll, 5);
      } else {
        frameId = window.setTimeout(cb, 65);
      }
    }

    function renderFrame(nowMs: number) {
      if (disposed) return;
      const activeHumanoid = humanoidRef.current;
      if (!activeHumanoid) return;
      const st = stateRef.current;

      // Detect fresh sequence load or explicit Replay / Restart token
      const isNewRun = st.playbackRunId !== lastRunId || st.sequence !== lastSequence;
      if (isNewRun) {
        lastRunId = st.playbackRunId;
        lastSequence = st.sequence;
        localTimeRef.current = st.playbackTime;
        lastReportedTime = st.playbackTime;
        lastTimestamp = nowMs;
        lastReportedUiMs = 0;
      }

      if (st.status === 'playing' && st.sequence && st.sequence.totalDuration > 0) {
        // On transition from idle/paused -> playing, reset clock delta so we never skip frames
        if (!wasPlaying) {
          lastTimestamp = nowMs;
          // Sync if user scrubbed/jumped while paused
          if (!isNewRun && Math.abs(st.playbackTime - localTimeRef.current) > 0.02) {
            localTimeRef.current = st.playbackTime;
            lastReportedTime = st.playbackTime;
          }
        } else if (!isNewRun && Math.abs(st.playbackTime - lastReportedTime) > 0.05) {
          // User explicitly scrubbed slider or clicked a gloss chip while playing
          localTimeRef.current = st.playbackTime;
          lastReportedTime = st.playbackTime;
          lastTimestamp = nowMs;
        }
        wasPlaying = true;

        const rawDt = Math.min(Math.max((nowMs - lastTimestamp) / 1000, 0), 0.12);
        lastTimestamp = nowMs;
        localTimeRef.current += rawDt * st.speed;

        if (localTimeRef.current >= st.sequence.totalDuration) {
          // Complete sequence: explicitly return ALL limbs, fingers, head & face to neutral idle pose
          localTimeRef.current = 0;
          lastReportedTime = 0;
          wasPlaying = false;
          const restPose = getRestPose();
          applyPoseToHumanoid(activeHumanoid, restPose, nowMs / 1000);
          renderer.render(scene, camera);
          st.onTimeUpdate(0, null, -1);
          st.onPlaybackComplete();
          return;
        }

        const pose = sampleSequenceAtTime(st.sequence, localTimeRef.current);
        applyPoseToHumanoid(activeHumanoid, pose, nowMs / 1000);
        renderer.render(scene, camera);

        // Throttle React UI state updates to <= 12Hz so React never causes frame jitter
        if (nowMs - lastReportedUiMs >= 80 || isNewRun) {
          lastReportedUiMs = nowMs;
          lastReportedTime = localTimeRef.current;
          st.onTimeUpdate(localTimeRef.current, pose.activeGloss, pose.activeIndex);
        }
      } else {
        wasPlaying = false;
        lastTimestamp = nowMs;
        localTimeRef.current = st.status === 'idle' && st.playbackTime <= 0.001 ? 0 : st.playbackTime;
        lastReportedTime = localTimeRef.current;

        const pose =
          st.status === 'idle' && localTimeRef.current <= 0.001
            ? getRestPose()
            : sampleSequenceAtTime(st.sequence, localTimeRef.current);
        applyPoseToHumanoid(activeHumanoid, pose, nowMs / 1000);
        renderer.render(scene, camera);
      }
    }

    function requestRender() {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = window.requestAnimationFrame((nowMs) => {
        if (disposed) return;
        renderDirty = false;
        renderFrame(nowMs);

        const done = () => {
          if (disposed) return;
          renderBusy = false;
          // Continue animating smoothly only while actively playing (or if another redraw was requested)
          if (stateRef.current.status === 'playing' || renderDirty) {
            requestRender();
          }
        };

        if (isSoftwareGl) {
          afterDraw(done);
        } else {
          done();
        }
      });
    }

    requestRenderRef.current = requestRender;
    // Render immediate first frame cleanly so avatar is visible on first paint
    renderFrame(performance.now());
    requestRender();

    return () => {
      disposed = true;
      requestRenderRef.current = null;
      cameraRef.current = null;
      sceneRef.current = null;
      rendererRef.current = null;
      currentAppearanceRef.current = null;
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      humanoidRef.current?.dispose();
      humanoidRef.current = null;
      backdropGeo.dispose();
      backdropMat.dispose();
      shadowDiscGeo.dispose();
      shadowDiscMat.dispose();
      envTarget?.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === mount) {
        mount.removeChild(renderer.domElement);
      }
    };
  }, []);

  // Derive active sign info for fallback display if WebGL is unavailable
  const fallbackPose = webglUnavailable
    ? sampleSequenceAtTime(sequence, playbackTime)
    : null;
  const fallbackEntry =
    fallbackPose && fallbackPose.activeIndex >= 0 && sequence
      ? sequence.items[fallbackPose.activeIndex]?.entry ?? null
      : null;

  return (
    <div
      className="relative h-full w-full overflow-hidden bg-[#292B31]"
      data-testid="sign-avatar-stage"
      data-playback-status={status}
      data-avatar-gender={appearance}
    >
      {avatarLoadError ? (
        <div
          role="alert"
          className="flex h-full w-full flex-col items-center justify-center bg-[#292B31] p-6 text-center"
        >
          <p className="font-display text-lg font-bold text-white">Avatar Load Error</p>
          <p className="mt-2 max-w-md text-sm text-white/75">{avatarLoadError}</p>
        </div>
      ) : webglUnavailable ? (
        <Fallback2DSigner
          activeGloss={fallbackPose?.activeGloss ?? null}
          activeLabel={fallbackPose?.activeLabel ?? null}
          description={fallbackEntry?.description ?? null}
          expression={fallbackEntry?.expression ?? null}
          appearance={appearance}
        />
      ) : (
        <div
          ref={canvasMountRef}
          className="h-full w-full"
          aria-label={`3D ${appearance} sign language interpreter avatar`}
        />
      )}
    </div>
  );
}
