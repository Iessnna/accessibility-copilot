import * as THREE from 'three';
import type {
  ArmPose,
  FingerPose,
  HandShape,
  ResolvedAvatarPose,
} from '../../types/communication';

export interface FingerRig {
  mcp: THREE.Group;
  pip: THREE.Group;
  dip: THREE.Group;
}

export interface ThumbRig {
  cmc: THREE.Group;
  mcp: THREE.Group;
  ip: THREE.Group;
}

export interface HandRig {
  wrist: THREE.Group;
  thumb: ThumbRig;
  index: FingerRig;
  middle: FingerRig;
  ring: FingerRig;
  pinky: FingerRig;
}

export interface ArmRig {
  shoulder: THREE.Group;
  elbow: THREE.Group;
  forearmTwist: THREE.Group;
  hand: HandRig;
}

export interface FaceRig {
  leftBrow: THREE.Group;
  rightBrow: THREE.Group;
  leftEyelid: THREE.Mesh;
  rightEyelid: THREE.Mesh;
  mouthGroup: THREE.Group;
  upperLip: THREE.Mesh;
  lowerLip: THREE.Mesh;
  mouthInterior: THREE.Mesh;
}

export interface HumanoidRig {
  root: THREE.Group;
  torso: THREE.Group;
  neck: THREE.Group;
  head: THREE.Group;
  face: FaceRig;
  rightArm: ArmRig;
  leftArm: ArmRig;
  dispose: () => void;
}

function createMicroBumpTexture(
  kind: 'skin' | 'knit',
  maxAnisotropy: number
): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, size, size);
    if (kind === 'skin') {
      for (let y = 0; y < size; y += 2) {
        for (let x = 0; x < size; x += 2) {
          const n = Math.sin(x * 1.7 + y * 0.9) * Math.cos(y * 1.3 - x * 0.5);
          const v = Math.round(128 + n * 14);
          ctx.fillStyle = `rgb(${v},${v},${v})`;
          ctx.fillRect(x, y, 2, 2);
        }
      }
    } else {
      // Subtle matte ribbed sweater weave
      for (let y = 0; y < size; y += 2) {
        for (let x = 0; x < size; x += 4) {
          const rib = ((x + (y % 4)) % 8) < 4 ? 146 : 112;
          ctx.fillStyle = `rgb(${rib},${rib},${rib})`;
          ctx.fillRect(x, y, 2, 2);
        }
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(kind === 'knit' ? 6 : 3, kind === 'knit' ? 6 : 3);
  tex.anisotropy = Math.max(1, Math.min(4, maxAnisotropy));
  return tex;
}

export interface AvatarAppearanceConfig {
  appearance: 'female' | 'male';
  displayName: string;
  sweaterColor: number;
  collarColor: number;
  cuffColor: number;
  hairColor: number;
  lipColor: number;
  shoulderSpan: number;
  shoulderAnchorX: number;
  torsoWidthScale: number;
  headWidthScale: number;
  jawWidthScale: number;
  neckRadiusTop: number;
  neckRadiusBottom: number;
  browRadius: number;
  hasFramingLongHair: boolean;
  hasLowBun: boolean;
  hasShortSidePart: boolean;
  hasEarrings: boolean;
  collarStyle: 'vneck' | 'crew';
}

export function getAvatarAppearanceConfig(
  appearance: 'female' | 'male'
): AvatarAppearanceConfig {
  if (appearance === 'male') {
    return {
      appearance: 'male',
      displayName: 'Male Signer',
      sweaterColor: 0x243854, // Deep slate-navy interpreter sweater
      collarColor: 0x172438,  // Structured dark navy crewneck collar
      cuffColor: 0x1b2b42,
      hairColor: 0x1f1a17,    // Deep espresso short tapered hair
      lipColor: 0xae7264,     // Natural muted matte lip tone
      shoulderSpan: 0.36,     // Broader structured shoulders
      shoulderAnchorX: 0.228,
      torsoWidthScale: 1.24,
      headWidthScale: 0.99,
      jawWidthScale: 1.08,
      neckRadiusTop: 0.052,
      neckRadiusBottom: 0.06,
      browRadius: 0.0046,     // Stronger thicker brows
      hasFramingLongHair: false,
      hasLowBun: false,
      hasShortSidePart: true,
      hasEarrings: false,
      collarStyle: 'crew',
    };
  }

  return {
    appearance: 'female',
    displayName: 'Female Signer',
    sweaterColor: 0x622b4e, // Distinct warm burgundy-plum interpreter top
    collarColor: 0xd8b4c7,  // Soft rose-cream V-neck trim visible from front
    cuffColor: 0x4b1f3b,
    hairColor: 0x2d1d18,    // Rich warm dark chestnut hair
    lipColor: 0xc96b75,     // Distinct warm rose lip tone
    shoulderSpan: 0.28,     // Softer narrower shoulder slope
    shoulderAnchorX: 0.204,
    torsoWidthScale: 1.07,
    headWidthScale: 0.91,
    jawWidthScale: 0.92,
    neckRadiusTop: 0.044,
    neckRadiusBottom: 0.051,
    browRadius: 0.0033,     // Refined arched brows
    hasFramingLongHair: true,
    hasLowBun: true,
    hasShortSidePart: false,
    hasEarrings: true,
    collarStyle: 'vneck',
  };
}

function createHeadGeometry(config: AvatarAppearanceConfig): THREE.LatheGeometry {
  // Anatomically contoured head profile from chin to crown, tailored per gender
  const jaw = config.jawWidthScale;
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.001, -0.105),          // chin bottom
    new THREE.Vector2(0.035 * jaw, -0.097),    // chin curve
    new THREE.Vector2(0.062 * jaw, -0.072),    // jaw angle
    new THREE.Vector2(0.081, -0.03),           // cheek
    new THREE.Vector2(0.088, 0.015),           // zygomatic / ear level
    new THREE.Vector2(0.087, 0.062),           // temple
    new THREE.Vector2(0.076, 0.098),           // upper forehead
    new THREE.Vector2(0.048, 0.122),           // crown shoulder
    new THREE.Vector2(0.001, 0.13),            // crown apex
  ];
  const geo = new THREE.LatheGeometry(pts, 28);
  geo.scale(config.headWidthScale, 1.0, 1.06);
  geo.computeVertexNormals();
  return geo;
}

function createTorsoGeometry(config: AvatarAppearanceConfig): THREE.LatheGeometry {
  // Tailored upper torso silhouette from waist to collar base
  const waistTaper = config.appearance === 'female' ? 0.9 : 1.02;
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.001, -0.34),
    new THREE.Vector2(0.14 * waistTaper, -0.34),
    new THREE.Vector2(0.144 * waistTaper, -0.22),
    new THREE.Vector2(0.158, -0.08),
    new THREE.Vector2(0.186, 0.07),
    new THREE.Vector2(0.194, 0.145),
    new THREE.Vector2(0.148, 0.188),
    new THREE.Vector2(0.076, 0.212),
    new THREE.Vector2(0.001, 0.215),
  ];
  const geo = new THREE.LatheGeometry(pts, 30);
  geo.scale(config.torsoWidthScale, 1.0, 0.68);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a realistic, warm, anatomically articulated upper-body 3D signing interpreter.
 * Uses distinct, unmistakable Male and Female visual characters with high-contrast attire
 * so skin-toned articulated hands and all 10 individual fingers remain crystal clear.
 */
export function buildSigningHumanoid(
  maxAnisotropy = 4,
  appearance: 'female' | 'male' = 'female'
): HumanoidRig {
  const config = getAvatarAppearanceConfig(appearance);
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  const skinBump = createMicroBumpTexture('skin', maxAnisotropy);
  const knitBump = createMicroBumpTexture('knit', maxAnisotropy);
  textures.push(skinBump, knitBump);

  // Calibrated PBR materials with clear roughness differentiation (>= 0.25 between adjacent parts)
  const skinMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xd9a17c,
      roughness: 0.54,
      metalness: 0.0,
      sheen: 0.25,
      sheenRoughness: 0.65,
      sheenColor: new THREE.Color(0xf6d5bd),
      bumpMap: skinBump,
      bumpScale: 0.0015,
    })
  );

  const palmAccentMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe2b190,
      roughness: 0.58,
      metalness: 0.0,
    })
  );

  const nailMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xf1d2bf,
      roughness: 0.24,
      metalness: 0.0,
      clearcoat: 0.45,
      clearcoatRoughness: 0.25,
    })
  );

  const hairMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: config.hairColor,
      roughness: 0.78,
      metalness: 0.02,
    })
  );

  const browMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: config.hairColor,
      roughness: 0.76,
      metalness: 0.0,
    })
  );

  const sweaterMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: config.sweaterColor,
      roughness: 0.84,
      metalness: 0.04,
      bumpMap: knitBump,
      bumpScale: 0.004,
    })
  );

  const collarMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: config.collarColor,
      roughness: 0.72,
      metalness: 0.04,
    })
  );

  const cuffTrimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: config.cuffColor,
      roughness: 0.78,
      metalness: 0.02,
    })
  );

  const earringMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xf4dce6,
      roughness: 0.18,
      metalness: 0.35,
      clearcoat: 0.7,
    })
  );

  const scleraMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xf6f2eb,
      roughness: 0.24,
      metalness: 0.0,
      clearcoat: 0.45,
    })
  );

  const irisMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x422d1e,
      roughness: 0.28,
      metalness: 0.02,
    })
  );

  const pupilMat = trackMat(
    new THREE.MeshBasicMaterial({ color: 0x110e0c })
  );

  const catchlightMat = trackMat(
    new THREE.MeshBasicMaterial({ color: 0xffffff })
  );

  const lipMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: config.lipColor,
      roughness: 0.48,
      metalness: 0.0,
    })
  );

  const mouthInnerMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x4d2522,
      roughness: 0.72,
      metalness: 0.0,
    })
  );

  const root = new THREE.Group();
  root.name = 'SigningHumanoidRoot';

  const torso = new THREE.Group();
  torso.position.set(0, 0.92, 0);
  root.add(torso);

  // Main upper torso
  const torsoMesh = new THREE.Mesh(trackGeo(createTorsoGeometry(config)), sweaterMat);
  torsoMesh.castShadow = true;
  torsoMesh.receiveShadow = true;
  torso.add(torsoMesh);

  // Distinct neckline collar per appearance
  if (config.collarStyle === 'vneck') {
    // Sculpted V-neck rose-cream trim + open collarbone wedge for Female interpreter
    const collarArc = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.068, 0.012, 12, 28)),
      collarMat
    );
    collarArc.rotation.x = Math.PI / 2 + 0.16;
    collarArc.position.set(0, 0.205, 0.006);
    torso.add(collarArc);

    const vNeckTrimGeo = trackGeo(new THREE.CapsuleGeometry(0.0085, 0.095, 6, 10));
    for (const side of [-1, 1]) {
      const vBar = new THREE.Mesh(vNeckTrimGeo, collarMat);
      vBar.position.set(side * 0.032, 0.158, 0.095);
      vBar.rotation.z = side * 0.48;
      vBar.rotation.x = 0.28;
      torso.add(vBar);
    }

    const collarbonePatch = new THREE.Mesh(
      trackGeo(new THREE.ConeGeometry(0.052, 0.088, 16)),
      skinMat
    );
    collarbonePatch.rotation.x = Math.PI + 0.25;
    collarbonePatch.scale.set(1.0, 1.0, 0.22);
    collarbonePatch.position.set(0, 0.175, 0.082);
    torso.add(collarbonePatch);
  } else {
    // Crisp structured crewneck + subtle placket detail for Male interpreter
    const collarRing = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.072, 0.017, 12, 28)),
      collarMat
    );
    collarRing.rotation.x = Math.PI / 2 + 0.12;
    collarRing.position.set(0, 0.206, 0.005);
    torso.add(collarRing);

    const placket = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.034, 0.125, 0.012)),
      collarMat
    );
    placket.position.set(0, 0.135, 0.118);
    placket.rotation.x = -0.18;
    torso.add(placket);
  }

  // Smooth tailored shoulder slope blending naturally into upper arms
  const shoulderBar = new THREE.Mesh(
    trackGeo(
      new THREE.CapsuleGeometry(
        config.appearance === 'male' ? 0.066 : 0.056,
        config.shoulderSpan,
        10,
        18
      )
    ),
    sweaterMat
  );
  shoulderBar.rotation.z = Math.PI / 2;
  shoulderBar.position.set(0, 0.132, -0.002);
  shoulderBar.scale.set(1.0, 1.0, 0.88);
  torso.add(shoulderBar);

  // Neck & Head hierarchy
  const neck = new THREE.Group();
  neck.position.set(0, 0.205, 0.005);
  torso.add(neck);

  const neckMesh = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(config.neckRadiusTop, config.neckRadiusBottom, 0.12, 20)),
    skinMat
  );
  neckMesh.position.set(0, 0.055, 0);
  neckMesh.castShadow = true;
  neck.add(neckMesh);

  const head = new THREE.Group();
  head.position.set(0, 0.174, 0.012);
  neck.add(head);

  const headMesh = new THREE.Mesh(trackGeo(createHeadGeometry(config)), skinMat);
  headMesh.castShadow = true;
  headMesh.receiveShadow = true;
  head.add(headMesh);

  // Ears + optional pearl/rose stud earrings for female appearance
  const earGeo = trackGeo(new THREE.SphereGeometry(0.02, 14, 12));
  const studGeo = config.hasEarrings ? trackGeo(new THREE.SphereGeometry(0.007, 12, 10)) : null;
  for (const side of [-1, 1]) {
    const earX = side * (config.headWidthScale * 0.086);
    const ear = new THREE.Mesh(earGeo, skinMat);
    ear.position.set(earX, 0.002, -0.006);
    ear.scale.set(0.5, 1.32, 0.8);
    head.add(ear);

    if (studGeo) {
      const stud = new THREE.Mesh(studGeo, earringMat);
      stud.position.set(earX + side * 0.004, -0.017, 0.002);
      head.add(stud);
    }
  }

  // Sculpted Nose bridge + tip
  const noseBridge = new THREE.Mesh(
    trackGeo(new THREE.CapsuleGeometry(config.appearance === 'male' ? 0.01 : 0.0082, 0.024, 6, 10)),
    skinMat
  );
  noseBridge.position.set(0, -0.003, 0.09);
  noseBridge.rotation.x = -0.2;
  head.add(noseBridge);

  const noseTip = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(config.appearance === 'male' ? 0.0128 : 0.0108, 12, 10)),
    skinMat
  );
  noseTip.position.set(0, -0.017, 0.095);
  noseTip.scale.set(1.18, 0.82, 0.9);
  head.add(noseTip);

  // Gender-distinct sculpted hairstyle (clearly visible from front camera!)
  if (config.hasFramingLongHair) {
    // FEMALE HAIRSTYLE: Layered shoulder-framing waves, side-swept bangs, full crown & low bun
    const hairCap = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.095, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.56)),
      hairMat
    );
    hairCap.position.set(0, 0.047, -0.008);
    hairCap.rotation.x = -0.32;
    hairCap.scale.set(0.99, 1.04, 1.08);
    head.add(hairCap);

    // Full back hair drape extending behind neck down to upper back
    const hairBackUpper = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.092, 22, 16)),
      hairMat
    );
    hairBackUpper.position.set(0, 0.006, -0.032);
    hairBackUpper.scale.set(1.06, 1.15, 0.94);
    head.add(hairBackUpper);

    const hairBackDrape = new THREE.Mesh(
      trackGeo(new THREE.CapsuleGeometry(0.068, 0.115, 10, 18)),
      hairMat
    );
    hairBackDrape.position.set(0, -0.095, -0.048);
    hairBackDrape.scale.set(1.38, 1.0, 0.62);
    head.add(hairBackDrape);

    // Side-swept soft forehead fringe (clear above eyebrows at y = +0.039)
    const fringeSweep = new THREE.Mesh(
      trackGeo(new THREE.CapsuleGeometry(0.022, 0.088, 8, 14)),
      hairMat
    );
    fringeSweep.position.set(0.016, 0.088, 0.064);
    fringeSweep.rotation.z = Math.PI / 2 - 0.24;
    fringeSweep.rotation.y = -0.14;
    fringeSweep.scale.set(0.76, 1.0, 0.64);
    head.add(fringeSweep);

    // Soft voluminous crown
    const crownVolume = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.068, 20, 14)),
      hairMat
    );
    crownVolume.position.set(0, 0.112, 0.0);
    crownVolume.scale.set(1.24, 0.56, 1.18);
    head.add(crownVolume);

    // Front-visible left & right layered hair cascades framing cheeks to collarbone!
    const sideWaveGeo = trackGeo(new THREE.CapsuleGeometry(0.031, 0.165, 10, 16));
    const sideCurlGeo = trackGeo(new THREE.SphereGeometry(0.033, 14, 12));
    for (const side of [-1, 1]) {
      const wave = new THREE.Mesh(sideWaveGeo, hairMat);
      wave.position.set(side * 0.093, -0.024, 0.004);
      wave.rotation.z = side * 0.14;
      wave.rotation.x = -0.06;
      wave.scale.set(0.76, 1.0, 0.96);
      head.add(wave);

      // Lower gentle inward wave resting near jaw/shoulder
      const lowerCurl = new THREE.Mesh(sideCurlGeo, hairMat);
      lowerCurl.position.set(side * 0.096, -0.118, 0.01);
      lowerCurl.scale.set(0.84, 1.12, 0.92);
      head.add(lowerCurl);
    }

    if (config.hasLowBun) {
      const lowBun = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(0.048, 18, 14)),
        hairMat
      );
      lowBun.position.set(0, -0.032, -0.104);
      lowBun.scale.set(1.16, 0.96, 0.88);
      head.add(lowBun);
    }
  } else {
    // MALE HAIRSTYLE: Clean short cropped tapered side-part hair, crisp above ears
    const hairCap = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.095, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.45)),
      hairMat
    );
    hairCap.position.set(0, 0.052, -0.01);
    hairCap.rotation.x = -0.38;
    hairCap.scale.set(1.01, 0.94, 1.08);
    head.add(hairCap);

    // Tapered short back hair (tight above nape, zero cascades)
    const hairBack = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.084, 22, 16)),
      hairMat
    );
    hairBack.position.set(0, 0.024, -0.028);
    hairBack.scale.set(0.99, 0.92, 0.9);
    head.add(hairBack);

    // Structured short side-parted top crest
    const topQuiff = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.115, 0.032, 0.115)),
      hairMat
    );
    topQuiff.position.set(0.01, 0.112, 0.014);
    topQuiff.rotation.z = -0.08;
    topQuiff.scale.set(1.0, 0.88, 1.0);
    head.add(topQuiff);

    const quiffRound = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.062, 18, 14)),
      hairMat
    );
    quiffRound.position.set(0.014, 0.108, 0.018);
    quiffRound.scale.set(1.15, 0.46, 1.12);
    head.add(quiffRound);

    // Clean short tapered sideburns neatly above ear midline
    const sideburnGeo = trackGeo(new THREE.CapsuleGeometry(0.012, 0.042, 6, 10));
    for (const side of [-1, 1]) {
      const sideburn = new THREE.Mesh(sideburnGeo, hairMat);
      sideburn.position.set(side * 0.084, 0.036, 0.008);
      sideburn.scale.set(0.55, 1.0, 0.95);
      head.add(sideburn);
    }
  }

  // Natural softly-recessed eyes with iris, pupil, specular catchlight, and warm upper eyelids
  const eyeBallGeo = trackGeo(new THREE.SphereGeometry(0.0132, 16, 12));
  const irisGeo = trackGeo(new THREE.CircleGeometry(0.0076, 16));
  const pupilGeo = trackGeo(new THREE.CircleGeometry(0.0038, 12));
  const catchlightGeo = trackGeo(new THREE.CircleGeometry(0.0016, 10));
  const lidGeo = trackGeo(new THREE.SphereGeometry(0.0146, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.54));

  let leftEyelid!: THREE.Mesh;
  let rightEyelid!: THREE.Mesh;

  for (const side of [-1, 1]) {
    const eyeGroup = new THREE.Group();
    eyeGroup.position.set(side * 0.031, 0.015, 0.076);
    head.add(eyeGroup);

    const eyeball = new THREE.Mesh(eyeBallGeo, scleraMat);
    eyeGroup.add(eyeball);

    const iris = new THREE.Mesh(irisGeo, irisMat);
    iris.position.set(0, 0, 0.0126);
    eyeGroup.add(iris);

    const pupil = new THREE.Mesh(pupilGeo, pupilMat);
    pupil.position.set(0, 0, 0.0132);
    eyeGroup.add(pupil);

    const catchlight = new THREE.Mesh(catchlightGeo, catchlightMat);
    catchlight.position.set(0.0024, 0.0024, 0.0136);
    eyeGroup.add(catchlight);

    const lid = new THREE.Mesh(lidGeo, skinMat);
    lid.rotation.x = -0.26; // Warm alert upper eyelid resting cleanly at top of iris
    eyeGroup.add(lid);

    if (side < 0) rightEyelid = lid;
    else leftEyelid = lid;
  }

  // Expressive eyebrows (essential for ASL/ISL/BSL grammatical markers!)
  const browGeo = trackGeo(new THREE.CapsuleGeometry(config.browRadius, 0.025, 6, 8));
  const browArch = config.appearance === 'female' ? 0.11 : 0.04;
  const rightBrow = new THREE.Group();
  rightBrow.position.set(-0.031, 0.039, 0.084);
  const rightBrowMesh = new THREE.Mesh(browGeo, browMat);
  rightBrowMesh.rotation.z = Math.PI / 2 - browArch;
  rightBrow.add(rightBrowMesh);
  head.add(rightBrow);

  const leftBrow = new THREE.Group();
  leftBrow.position.set(0.031, 0.039, 0.084);
  const leftBrowMesh = new THREE.Mesh(browGeo, browMat);
  leftBrowMesh.rotation.z = Math.PI / 2 + browArch;
  leftBrow.add(leftBrowMesh);
  head.add(leftBrow);

  // Expressive Mouth (subtle natural upper/lower lips)
  const mouthGroup = new THREE.Group();
  mouthGroup.position.set(0, -0.049, 0.079);
  head.add(mouthGroup);

  const upperLip = new THREE.Mesh(
    trackGeo(new THREE.CapsuleGeometry(0.004, 0.026, 6, 10)),
    lipMat
  );
  upperLip.rotation.z = Math.PI / 2;
  upperLip.position.set(0, 0.0032, 0.002);
  mouthGroup.add(upperLip);

  const lowerLip = new THREE.Mesh(
    trackGeo(new THREE.CapsuleGeometry(0.0044, 0.022, 6, 10)),
    lipMat
  );
  lowerLip.rotation.z = Math.PI / 2;
  lowerLip.position.set(0, -0.0034, 0.001);
  mouthGroup.add(lowerLip);

  const mouthInterior = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.011, 10, 8)),
    mouthInnerMat
  );
  mouthInterior.scale.set(1.05, 0.22, 0.45);
  mouthInterior.position.set(0, 0, -0.002);
  mouthGroup.add(mouthInterior);

  // Helper: build a 3-phalanx articulated finger with subtle fingernail for palm orientation clarity
  const buildFinger = (
    baseX: number,
    baseY: number,
    baseZ: number,
    lengthScale: number,
    radius: number
  ): FingerRig => {
    const l1 = 0.034 * lengthScale;
    const l2 = 0.025 * lengthScale;
    const l3 = 0.02 * lengthScale;

    const mcp = new THREE.Group();
    mcp.position.set(baseX, baseY, baseZ);

    const seg1 = new THREE.Mesh(
      trackGeo(new THREE.CapsuleGeometry(radius, l1, 6, 10)),
      skinMat
    );
    seg1.position.set(0, -l1 * 0.5 - radius * 0.2, 0);
    seg1.castShadow = true;
    mcp.add(seg1);

    const pip = new THREE.Group();
    pip.position.set(0, -l1 - radius * 0.35, 0);
    mcp.add(pip);

    const seg2 = new THREE.Mesh(
      trackGeo(new THREE.CapsuleGeometry(radius * 0.9, l2, 6, 10)),
      skinMat
    );
    seg2.position.set(0, -l2 * 0.5 - radius * 0.15, 0);
    pip.add(seg2);

    const dip = new THREE.Group();
    dip.position.set(0, -l2 - radius * 0.25, 0);
    pip.add(dip);

    const seg3 = new THREE.Mesh(
      trackGeo(new THREE.CapsuleGeometry(radius * 0.82, l3, 6, 10)),
      skinMat
    );
    seg3.position.set(0, -l3 * 0.5 - radius * 0.1, 0);
    dip.add(seg3);

    // Fingernail on dorsal side (-Z in local hand frame) so palm vs dorsal side is crystal clear
    const nail = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(radius * 1.15, l3 * 0.65, 0.0025)),
      nailMat
    );
    nail.position.set(0, -l3 * 0.62, -radius * 0.78);
    dip.add(nail);

    return { mcp, pip, dip };
  };

  // Helper: build full articulated arm + 5-finger hand
  // side: -1 = avatar's RIGHT arm (viewer's left), +1 = avatar's LEFT arm (viewer's right)
  const buildArm = (side: -1 | 1): ArmRig => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * config.shoulderAnchorX, 0.135, 0.0);
    torso.add(shoulder);

    // Upper arm sleeve
    const upperArmMesh = new THREE.Mesh(
      trackGeo(new THREE.CapsuleGeometry(0.048, 0.215, 8, 16)),
      sweaterMat
    );
    upperArmMesh.position.set(0, -0.14, 0);
    upperArmMesh.castShadow = true;
    shoulder.add(upperArmMesh);

    const elbow = new THREE.Group();
    elbow.position.set(0, -0.275, 0);
    shoulder.add(elbow);

    // Forearm twist group (handles realistic pronation/supination!)
    const forearmTwist = new THREE.Group();
    elbow.add(forearmTwist);

    // Forearm sleeve (3/4 sleeve transitioning cleanly to cuff + warm skin wrist)
    const forearmSleeve = new THREE.Mesh(
      trackGeo(new THREE.CapsuleGeometry(0.041, 0.145, 8, 14)),
      sweaterMat
    );
    forearmSleeve.position.set(0, -0.095, 0);
    forearmSleeve.castShadow = true;
    forearmTwist.add(forearmSleeve);

    const cuff = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.042, 0.036, 0.026, 16)),
      cuffTrimMat
    );
    cuff.position.set(0, -0.185, 0);
    forearmTwist.add(cuff);

    const lowerWristArm = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.031, 0.027, 0.068, 14)),
      skinMat
    );
    lowerWristArm.position.set(0, -0.222, 0);
    lowerWristArm.castShadow = true;
    forearmTwist.add(lowerWristArm);

    // Wrist & Sculpted 5-Finger Hand
    const wrist = new THREE.Group();
    wrist.position.set(0, -0.258, 0);
    wrist.scale.setScalar(1.4);
    forearmTwist.add(wrist);

    // Sculpted palm (main body + inner palm pad for depth/readability)
    const palmMain = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.078, 0.082, 0.024)),
      skinMat
    );
    palmMain.position.set(0, -0.042, 0);
    palmMain.castShadow = true;
    wrist.add(palmMain);

    // Rounded knuckle ridge
    const knuckleBar = new THREE.Mesh(
      trackGeo(new THREE.CapsuleGeometry(0.013, 0.056, 6, 10)),
      skinMat
    );
    knuckleBar.rotation.z = Math.PI / 2;
    knuckleBar.position.set(0, -0.082, 0);
    wrist.add(knuckleBar);

    // Lighter inner palm pad (+Z faces palm side in local frame)
    const palmPad = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.032, 12, 10)),
      palmAccentMat
    );
    palmPad.position.set(0, -0.046, 0.008);
    palmPad.scale.set(1.1, 1.15, 0.35);
    wrist.add(palmPad);

    // Fingers ordered from medial (thumb/index side, towards body center = -side) to lateral (pinky side = +side)
    const medial = -side; // For Right arm (side=-1), thumb is at +X (medial toward body)
    const index = buildFinger(medial * 0.028, -0.082, 0.002, 0.96, 0.0086);
    const middle = buildFinger(medial * 0.009, -0.085, 0.002, 1.06, 0.0088);
    const ring = buildFinger(-medial * 0.01, -0.083, 0.001, 0.98, 0.0084);
    const pinky = buildFinger(-medial * 0.029, -0.079, 0.0, 0.8, 0.0074);

    wrist.add(index.mcp, middle.mcp, ring.mcp, pinky.mcp);

    // Articulated Thumb (CMC + MCP + IP)
    const thumbCmc = new THREE.Group();
    thumbCmc.position.set(medial * 0.037, -0.028, 0.008);
    wrist.add(thumbCmc);

    // Thenar muscle pad
    const thenar = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.018, 10, 8)),
      skinMat
    );
    thenar.position.set(-medial * 0.006, -0.012, 0.004);
    thenar.scale.set(0.95, 1.3, 0.85);
    thumbCmc.add(thenar);

    const thumbSeg1 = new THREE.Mesh(
      trackGeo(new THREE.CapsuleGeometry(0.0102, 0.028, 6, 10)),
      skinMat
    );
    thumbSeg1.position.set(0, -0.018, 0);
    thumbCmc.add(thumbSeg1);

    const thumbMcp = new THREE.Group();
    thumbMcp.position.set(0, -0.036, 0);
    thumbCmc.add(thumbMcp);

    const thumbSeg2 = new THREE.Mesh(
      trackGeo(new THREE.CapsuleGeometry(0.0092, 0.024, 6, 10)),
      skinMat
    );
    thumbSeg2.position.set(0, -0.015, 0);
    thumbMcp.add(thumbSeg2);

    const thumbIp = new THREE.Group();
    thumbIp.position.set(0, -0.03, 0);
    thumbMcp.add(thumbIp);

    const thumbSeg3 = new THREE.Mesh(
      trackGeo(new THREE.CapsuleGeometry(0.0084, 0.019, 6, 10)),
      skinMat
    );
    thumbSeg3.position.set(0, -0.012, 0);
    thumbIp.add(thumbSeg3);

    const thumbNail = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.01, 0.012, 0.0025)),
      nailMat
    );
    thumbNail.position.set(0, -0.014, -0.0072);
    thumbIp.add(thumbNail);

    return {
      shoulder,
      elbow,
      forearmTwist,
      hand: {
        wrist,
        thumb: { cmc: thumbCmc, mcp: thumbMcp, ip: thumbIp },
        index,
        middle,
        ring,
        pinky,
      },
    };
  };

  const rightArm = buildArm(-1);
  const leftArm = buildArm(1);

  return {
    root,
    torso,
    neck,
    head,
    face: {
      leftBrow,
      rightBrow,
      leftEyelid,
      rightEyelid,
      mouthGroup,
      upperLip,
      lowerLip,
      mouthInterior,
    },
    rightArm,
    leftArm,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}

function applyFinger(rig: FingerRig, pose: FingerPose, spreadSign: number): void {
  const c = Math.max(0, Math.min(1, pose.curl));
  // Positive X rotation curls fingers forward toward the palm (+Z side)
  rig.mcp.rotation.x = c * 1.48;
  rig.mcp.rotation.z = pose.spread * 0.22 * spreadSign;
  rig.pip.rotation.x = c * 1.62;
  rig.dip.rotation.x = c * 1.15;
}

function applyHand(rig: HandRig, shape: HandShape, side: -1 | 1): void {
  const medial = -side; // +1 for Right hand, -1 for Left hand

  // Fingers spread fan outward relative to middle finger
  applyFinger(rig.index, shape.index, medial * 0.85);
  applyFinger(rig.middle, shape.middle, medial * 0.12);
  applyFinger(rig.ring, shape.ring, -medial * 0.55);
  applyFinger(rig.pinky, shape.pinky, -medial * 1.0);

  // Articulated thumb opposition + abduction + curl
  const opp = Math.max(0, Math.min(1, shape.thumb.opposition));
  const sp = shape.thumb.spread;
  const curl = Math.max(0, Math.min(1, shape.thumb.curl));

  rig.thumb.cmc.rotation.z = medial * (0.28 + sp * 0.55 - opp * 0.52);
  rig.thumb.cmc.rotation.x = 0.24 + opp * 0.65 + curl * 0.25;
  rig.thumb.cmc.rotation.y = -medial * (0.35 + opp * 0.95);
  rig.thumb.mcp.rotation.x = curl * 0.82;
  rig.thumb.ip.rotation.x = curl * 1.05;
}

function applyArm(rig: ArmRig, pose: ArmPose, handShape: HandShape, side: -1 | 1): void {
  // Mirror lateral/yaw axes symmetrically for left vs right arm
  rig.shoulder.rotation.order = 'XYZ';
  rig.shoulder.rotation.x = pose.shoulderX;
  rig.shoulder.rotation.z = side * pose.shoulderZ;
  rig.shoulder.rotation.y = -side * pose.shoulderY;

  // Negative X bends forearm forward/up toward viewer/chest
  rig.elbow.rotation.x = -pose.elbowFlex;
  rig.forearmTwist.rotation.y = -side * pose.forearmTwist;

  rig.hand.wrist.rotation.order = 'XYZ';
  rig.hand.wrist.rotation.x = pose.wristX;
  rig.hand.wrist.rotation.z = side * pose.wristZ;
  rig.hand.wrist.rotation.y = -side * pose.wristY;

  applyHand(rig.hand, handShape, side);
}

/**
 * Applies a resolved sign-language pose to the 3D humanoid rig with subtle
 * living idle breathing and periodic natural blinking. Zero per-frame allocations.
 */
export function applyPoseToHumanoid(
  rig: HumanoidRig,
  pose: ResolvedAvatarPose,
  elapsedSec: number
): void {
  const breathe = Math.sin(elapsedSec * 1.65) * 0.006;

  // Torso subtle lean & breathing
  rig.torso.position.y = 0.92 + breathe;
  rig.torso.rotation.x = pose.headTorso.torsoLean + breathe * 0.8;
  rig.torso.rotation.y = pose.headTorso.torsoYaw;

  // Head expressive nods, shakes, and tilts
  rig.head.rotation.x = pose.headTorso.headPitch;
  rig.head.rotation.y = pose.headTorso.headYaw;
  rig.head.rotation.z = pose.headTorso.headRoll;

  // Natural periodic eye blink every ~4.2 seconds
  const blinkPhase = elapsedSec % 4.2;
  const blinkAmount =
    blinkPhase > 4.02 ? Math.sin(((blinkPhase - 4.02) / 0.18) * Math.PI) : 0;

  const lidClose = -0.26 + blinkAmount * 1.02 + pose.face.eyeSquint * 0.24;
  rig.face.leftEyelid.rotation.x = lidClose;
  rig.face.rightEyelid.rotation.x = lidClose;

  // Grammatical eyebrows (crucial non-manual markers in sign language!)
  const browY = 0.039 + pose.face.browRaise * 0.0065 - pose.face.browFurrow * 0.003;
  const browTilt = pose.face.browFurrow * 0.24 - pose.face.browRaise * 0.08;
  rig.face.rightBrow.position.y = browY;
  rig.face.leftBrow.position.y = browY;
  rig.face.rightBrow.position.x = -0.031 + pose.face.browFurrow * 0.0035;
  rig.face.leftBrow.position.x = 0.031 - pose.face.browFurrow * 0.0035;
  rig.face.rightBrow.rotation.z = -browTilt;
  rig.face.leftBrow.rotation.z = browTilt;

  // Expressive mouth (smile, frown, open)
  const smile = pose.face.smile;
  const open = pose.face.mouthOpen;
  rig.face.upperLip.position.y = 0.004 + open * 0.004;
  rig.face.lowerLip.position.y = -0.004 - open * 0.009 - Math.max(0, smile) * 0.002;
  rig.face.mouthGroup.scale.x = 1.0 + smile * 0.18;
  rig.face.upperLip.rotation.x = -smile * 0.15;
  rig.face.mouthInterior.scale.y = 0.12 + open * 0.72;

  // Articulated arms & 10 fingers
  applyArm(rig.rightArm, pose.rightArm, pose.rightHand, -1);
  applyArm(rig.leftArm, pose.leftArm, pose.leftHand, 1);
}
