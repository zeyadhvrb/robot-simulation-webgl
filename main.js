/* ============================================================================
   3D ROBOT  -  hierarchical transforms demo
   Graphics course project  -  Zeyad Harb
   ----------------------------------------------------------------------------
   WHAT THIS FILE SHOWS
   A robot made of separate parts (boxes, capsules, spheres). The parts are not
   placed by absolute coordinates. They are linked in a TREE, and each joint is
   an empty Object3D that only holds a position and a rotation. Three.js
   multiplies the matrices down the tree, so moving one joint moves every part
   below it. That is the whole idea the course grades.

   THE PART TREE (a joint is an Object3D with no geometry, only a transform)

     root                      <- walks on the ground, turns to face travel
      +- hips                  <- bobs up and down while walking
          +- pelvis            (mesh)
          +- torso             <- leans / twists with the walk
              +- chest         (mesh) + core light + shoulder caps
              +- neck
              |   +- head      <- looks around
              |       +- skull, visor, eyes, antenna (meshes)
              +- shoulderL     <- swings the whole arm from the shoulder
              |   +- upperArm  (mesh)
              |   +- elbowL    <- bends the forearm
              |       +- forearm (mesh) + hand (mesh)
              +- shoulderR / elbowR  (same, mirrored)
          +- hipL              <- swings the whole leg from the hip
          |   +- thigh         (mesh)
          |   +- kneeL         <- bends the shin
          |       +- shin      (mesh)
          |       +- ankleL    <- keeps the foot flat on the ground
          |           +- foot  (mesh)
          +- hipR / kneeR / ankleR  (same, mirrored)

   WHERE THE TRANSFORMS HAPPEN  (three kinds, all in this file)
     1. TRANSLATION of the whole robot   ->  root.position.x / .z   (update())
     2. TRANSLATION of a joint           ->  joint.position.set(...) when the
                                             robot is built (buildRobot())
     3. ROTATION of a joint              ->  joint.rotation.x / .y / .z
                                             (animateWalk() and animateIdle())
   Three.js recomposes the world matrix of every node once per frame:
        worldMatrix = parentWorldMatrix * localMatrix
   so a rotation on "shoulderL" automatically carries the upper arm, the elbow
   and the forearm with it, without any extra maths in our code.
   ============================================================================ */

'use strict';

/* ----------------------------------------------------------------------------
   CONFIG - the numbers you are meant to change to make the project your own.
   Colours, sizes, speeds: everything that shapes the robot lives here.
---------------------------------------------------------------------------- */
const CONFIG = {
  runSpeed:     2.5,   // Shift multiplies the walk speed by this
  walkSpeed:   1.9,   // metres per second when a direction key is held
  accel:       9.0,   // how fast the speed catches up with the keys (higher = snappier)
  turnSpeed:   9.0,   // how fast the robot turns to face the direction it walks
  stride:      8.5,   // walk-cycle speed: how many radians of swing per second at full speed
  arena:       6.4,   // the robot cannot walk further than this from the centre
  hipHeight:   0.945,  // height of the hips above the ground (this is what puts the feet on the floor)

  colors: {
    shell:     0xeef2f7,  // main body panels
    shellDark: 0x2b3340,  // dark panels (visor, chest plate)
    joint:     0x8b97a8,  // metal joints, hips, shoulders
    accent:    0xff7a45,  // orange accents: chest core, shoulder caps, feet
    eye:       0x39e6ff   // emissive cyan for the eyes
  },

  // --------------------------------------------------------------------------
  // TEAM NAMES  -  put your five real names in this array, and nothing else.
  // The Team button on the page reads this array and lists it on screen.
  // --------------------------------------------------------------------------
  team: [
    'Zeyad Anwer Harb',
    'Zeyad Ahmed Abdel Hamid',
    'Rawan Thabet Ali',
    'Rawan Kamel Farrag Abdel Karim',
    'Zeyad Ahmed Mohamed Hagag',
    'Ronda Mohamed Gaber',
    'Rana Ibrahim Mohamed'
  ],

  // the dance: the song is bundled in the project, and the routine is timed to
  // its beat. 109 BPM was measured from the track itself.
  dance: {
    bpm:  109,
    file: 'dance-song.mp3'
  },

  // what the robot says when you press Speak. The voice comes from the browser
  // itself, so there is no audio file and it works with no internet.
  speech: {
    text:  'Hello! I am the robot of Team Alpha. I am built from parts, and every joint moves the parts below it.',
    lang:  'en-US',
    rate:  0.95,
    pitch: 0.85
  }
};

/* ============================================================================
   1. RENDERER, SCENE, CAMERA
   ============================================================================ */
// ?demo=1 is only used by the recorder that made the video: it stops the
// real-time loop and lets the recorder ask for one exact frame at a time.
const DEMO = new URLSearchParams(location.search).has('demo');

let renderer;
try {
  renderer = new THREE.WebGLRenderer({
    antialias: !DEMO,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: DEMO    // lets the recorder read the pixels back
  });
} catch (e) {
  document.getElementById('err').style.display = 'grid';
  throw e;
}
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.6));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;                     // shadows are what make it look solid
renderer.shadowMap.type = THREE.PCFSoftShadowMap;      // soft-edged shadows
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;    // film-like highlight rolloff
renderer.toneMappingExposure = 0.92;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();

const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.1, 200);

/* ============================================================================
   2. LIGHTS  -  a soft key light that casts the shadows, a cool fill, a warm
   rim from behind, and a low blue ambience so the scene reads as a night arena
   rather than a lit room. The stage adds its own spotlights in section 8.
   ============================================================================ */
const hemi = new THREE.HemisphereLight(0x9fc4ff, 0x0a0d14, 0.30);
scene.add(hemi);

// the key light: high, to one side, and the only light that casts shadows
const keyLight = new THREE.DirectionalLight(0xfff4e8, 1.5);
keyLight.position.set(5.5, 9.0, 6.5);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(2048, 2048);
keyLight.shadow.camera.left = -6;
keyLight.shadow.camera.right = 6;
keyLight.shadow.camera.top = 7;
keyLight.shadow.camera.bottom = -3;
keyLight.shadow.camera.near = 0.5;
keyLight.shadow.camera.far = 28;
keyLight.shadow.bias = -0.0006;
keyLight.shadow.normalBias = 0.02;
scene.add(keyLight);
scene.add(keyLight.target);

// a cool fill from the opposite side, so the shadow side is not black
const fillLight = new THREE.DirectionalLight(0x8fb4ff, 0.45);
fillLight.position.set(-7, 5, -3);
scene.add(fillLight);

// a warm rim from behind, which is what separates a body from the background
const rimLight = new THREE.DirectionalLight(0xffb27a, 0.75);
rimLight.position.set(-3.5, 5.0, -8.0);
scene.add(rimLight);
/* ============================================================================
   3. GROUND  -  the arena floor. It is a dark, slightly reflective surface with
   a soft pool of light around the middle, so the character always has a floor
   to stand on and the eye is drawn to the centre of the scene.
   ============================================================================ */
function radialTexture(inner, outer, size) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, size * 0.05, size / 2, size / 2, size * 0.5);
  g.addColorStop(0, inner);
  g.addColorStop(1, outer);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ---- the sky: a dark blue night gradient behind everything
const bgCanvas = document.createElement('canvas');
bgCanvas.width = 8;
bgCanvas.height = 256;
const bgCtx = bgCanvas.getContext('2d');
const bgGrad = bgCtx.createLinearGradient(0, 0, 0, 256);
bgGrad.addColorStop(0.0, '#050a16');
bgGrad.addColorStop(0.55, '#0a1526');
bgGrad.addColorStop(1.0, '#101a2a');
bgCtx.fillStyle = bgGrad;
bgCtx.fillRect(0, 0, 8, 256);
const bgTex = new THREE.CanvasTexture(bgCanvas);
bgTex.colorSpace = THREE.SRGBColorSpace;
scene.background = bgTex;
scene.fog = new THREE.FogExp2(0x070c16, 0.030);

// ---- the floor itself: a wide disc with a pool of light in the middle
const floorTexture = radialTexture('#3a4658', '#0d121c', 512);
const floor = new THREE.Mesh(
  new THREE.CircleGeometry(120, 96),
  new THREE.MeshPhysicalMaterial({
    map: floorTexture,
    color: 0x8fa2bb,
    roughness: 0.42,
    metalness: 0.30,
    clearcoat: 0.35,
    clearcoatRoughness: 0.5
  })
);
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(floor);

// a fine grid, very faint, so movement across the floor is readable
const grid = new THREE.GridHelper(60, 60, 0x4a5d75, 0x243040);
grid.position.y = 0.002;
grid.material.transparent = true;
grid.material.opacity = 0.18;
scene.add(grid);
/* ============================================================================
   4. MATERIALS
   Nothing here is a flat colour. Each material carries a small procedural
   normal map (fabric weave, denim twill, skin pores) built in the browser from
   a canvas, so the project still needs no downloaded textures. Cloth uses
   three.js "sheen" so it catches the light like real fabric, and skin uses a
   little clearcoat and a warm sheen to fake the soft edge of real skin.
   ============================================================================ */

/* ---- turn a grey height canvas into a tangent-space normal map ------------ */
function normalFromHeight(heightCanvas, strength) {
  const w = heightCanvas.width, h = heightCanvas.height;
  const src = heightCanvas.getContext('2d').getImageData(0, 0, w, h).data;
  const out = document.createElement('canvas');
  out.width = w; out.height = h;
  const ctx = out.getContext('2d');
  const img = ctx.createImageData(w, h);
  const height = (x, y) => src[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (height(x + 1, y) - height(x - 1, y)) * strength;
      const dy = (height(x, y + 1) - height(x, y - 1)) * strength;
      const len = Math.hypot(dx, dy, 1);
      const i = (y * w + x) * 4;
      img.data[i]     = (-dx / len * 0.5 + 0.5) * 255;
      img.data[i + 1] = ( dy / len * 0.5 + 0.5) * 255;   // canvas y runs downwards
      img.data[i + 2] = (1.0 / len * 0.5 + 0.5) * 255;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(out);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

/* ---- a woven cloth height map (plain weave, or a twill for denim) -------- */
function weaveCanvas(size, threads, twill) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);
  const step = size / threads;

  for (let i = 0; i < threads; i++) {
    for (let j = 0; j < threads; j++) {
      const over = twill ? ((i + j) % 3 === 0) : ((i % 2) === (j % 2));
      const v = over ? 152 : 104;
      ctx.fillStyle = 'rgb(' + v + ',' + v + ',' + v + ')';
      ctx.fillRect(i * step, j * step, step, step);
    }
  }

  // grain, so the weave is not a perfect grid
  const img = ctx.getImageData(0, 0, size, size);
  for (let k = 0; k < img.data.length; k += 4) {
    const n = (Math.random() - 0.5) * 24;
    img.data[k] += n; img.data[k + 1] += n; img.data[k + 2] += n;
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

/* ---- fine skin noise: pores, so skin is never a smooth plastic surface --- */
function skinCanvas(size) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < size * 26; i++) {
    const v = 128 + (Math.random() - 0.5) * 90;
    ctx.fillStyle = 'rgba(' + v + ',' + v + ',' + v + ',0.5)';
    ctx.beginPath();
    ctx.arc(Math.random() * size, Math.random() * size, 0.6 + Math.random() * 1.5, 0, 6.3);
    ctx.fill();
  }
  return c;
}

const TEX = {
  fabric: normalFromHeight(weaveCanvas(256, 64, false), 1.5),
  twill:  normalFromHeight(weaveCanvas(256, 44, true), 1.9),
  skin:   normalFromHeight(skinCanvas(256), 0.5)
};
TEX.fabric.repeat.set(6, 6);
TEX.twill.repeat.set(9, 9);
TEX.skin.repeat.set(3, 3);

/* ---- material factories -------------------------------------------------- */
// cloth: matte, with sheen so the surface catches light like real fabric
function cloth(color, opts) {
  return new THREE.MeshPhysicalMaterial(Object.assign({
    color: color,
    roughness: 0.84,
    metalness: 0.0,
    sheen: 0.85,
    sheenRoughness: 0.62,
    sheenColor: new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.32),
    normalMap: TEX.fabric,
    normalScale: new THREE.Vector2(0.5, 0.5)
  }, opts || {}));
}

// denim: a twill weave, slightly darker in the folds
function denim(color, opts) {
  return new THREE.MeshPhysicalMaterial(Object.assign({
    color: color,
    roughness: 0.88,
    metalness: 0.0,
    sheen: 0.55,
    sheenRoughness: 0.7,
    sheenColor: new THREE.Color(0x9fc4ff),
    normalMap: TEX.twill,
    normalScale: new THREE.Vector2(0.7, 0.7)
  }, opts || {}));
}

// skin: soft, slightly waxy, with a warm sheen standing in for subsurface light
function skinMat(color) {
  return new THREE.MeshPhysicalMaterial({
    color: color,
    roughness: 0.58,
    metalness: 0.0,
    clearcoat: 0.14,
    clearcoatRoughness: 0.62,
    sheen: 0.3,
    sheenRoughness: 0.85,
    sheenColor: new THREE.Color(0xff9a72),
    normalMap: TEX.skin,
    normalScale: new THREE.Vector2(0.35, 0.35),
    emissive: new THREE.Color(0x2a0d06),
    emissiveIntensity: 0.16
  });
}

const MAT = {
  // ---- skin and face
  skin:       skinMat(0xd8a07a),
  skinDark:   skinMat(0xc08963),
  skinLips:   new THREE.MeshPhysicalMaterial({
    color: 0xa85a55, roughness: 0.42, clearcoat: 0.5, clearcoatRoughness: 0.4
  }),
  eyeWhite:   new THREE.MeshPhysicalMaterial({ color: 0xf6f2ec, roughness: 0.16, clearcoat: 1.0 }),
  iris:       new THREE.MeshPhysicalMaterial({ color: 0x4a2c18, roughness: 0.22, clearcoat: 1.0 }),
  pupil:      new THREE.MeshStandardMaterial({ color: 0x0a0705, roughness: 0.3 }),
  brow:       new THREE.MeshStandardMaterial({ color: 0x241713, roughness: 0.85 }),
  hairShort:  new THREE.MeshStandardMaterial({ color: 0x1d1411, roughness: 0.62, metalness: 0.06 }),
  hairLong:   new THREE.MeshStandardMaterial({ color: 0x241a16, roughness: 0.48, metalness: 0.1 }),
  beard:      new THREE.MeshStandardMaterial({ color: 0x241a16, roughness: 0.9 }),

  // ---- clothes
  tee:        cloth(0xe8e6e2),
  denimShirt: denim(0x9db9d6),
  denimShirtDark: denim(0x7f9cba),
  jeans:      denim(0x2b3a4e, { normalScale: new THREE.Vector2(0.45, 0.45) }),
  sneaker:    new THREE.MeshPhysicalMaterial({ color: 0xf2f0ec, roughness: 0.55, clearcoat: 0.3 }),
  sneakerTrim: new THREE.MeshPhysicalMaterial({ color: 0xdad6cf, roughness: 0.7 }),
  sole:       new THREE.MeshPhysicalMaterial({ color: 0xe6e2da, roughness: 0.8 }),

  // ---- the dancer's costume
  leotard:    cloth(0x121014, { roughness: 0.66, sheen: 0.7, sheenColor: new THREE.Color(0x3a3a40) }),
  skirt:      cloth(0x16131a, { roughness: 0.62, sheen: 0.8, sheenColor: new THREE.Color(0x44444c), side: THREE.DoubleSide }),
  gold:       new THREE.MeshStandardMaterial({ color: 0xd9a44a, metalness: 1.0, roughness: 0.28, emissive: 0x3a2408, emissiveIntensity: 0.35 }),
  sequin:     new THREE.MeshStandardMaterial({ color: 0xffe6c0, metalness: 1.0, roughness: 0.2, emissive: 0xffb050, emissiveIntensity: 0.7 }),

  // ---- the singer's microphone
  micBody:    new THREE.MeshStandardMaterial({ color: 0x24262b, roughness: 0.42, metalness: 0.55 }),
  micGrill:   new THREE.MeshStandardMaterial({ color: 0xb9c0c8, roughness: 0.35, metalness: 1.0 }),
  micRing:    new THREE.MeshStandardMaterial({ color: 0xd8b46a, roughness: 0.3, metalness: 1.0 }),

  // ---- the robot: smooth painted shell, dark joints, glowing eyes
  robotShell: new THREE.MeshPhysicalMaterial({
    color: 0xeef2f7, roughness: 0.28, metalness: 0.10,
    clearcoat: 0.85, clearcoatRoughness: 0.18
  }),
  robotJoint: new THREE.MeshStandardMaterial({ color: 0x39424f, roughness: 0.34, metalness: 0.85 }),
  robotVisor: new THREE.MeshPhysicalMaterial({
    color: 0x10161f, roughness: 0.14, metalness: 0.4, clearcoat: 1.0
  }),
  robotEye: new THREE.MeshStandardMaterial({
    color: 0x08222a, emissive: 0x39e6ff, emissiveIntensity: 2.4, roughness: 0.2
  }),
  robotAccent: new THREE.MeshStandardMaterial({
    color: 0xff7a45, emissive: 0xff7a45, emissiveIntensity: 0.5, roughness: 0.35
  }),

  // ---- the stage
  deck:       new THREE.MeshPhysicalMaterial({ color: 0x323a48, roughness: 0.38, metalness: 0.30, clearcoat: 0.45 }),
  deckEdge:   new THREE.MeshStandardMaterial({ color: 0x0d1119, roughness: 0.5, metalness: 0.6 }),
  stageGlow:  new THREE.MeshBasicMaterial({ color: 0x6fd0ff, transparent: true, opacity: 0.9 }),
  truss:      new THREE.MeshStandardMaterial({ color: 0x2b3038, roughness: 0.45, metalness: 0.85 }),
  backdrop:   new THREE.MeshStandardMaterial({ color: 0x04070e, roughness: 1.0, metalness: 0.0, side: THREE.BackSide }),
  canBody:    new THREE.MeshStandardMaterial({ color: 0x14171d, roughness: 0.4, metalness: 0.8 }),
  canLens:    new THREE.MeshBasicMaterial({ color: 0xdfe9ff })
};
/* ============================================================================
   5. SMALL BUILDING HELPERS
   A joint is an empty Object3D that only carries a transform. A part is a mesh
   hung inside a joint. That is the whole hierarchy idea of the project: rotate
   a joint and everything inside it moves, which is exactly how a real body and
   a real robot arm work.
   ============================================================================ */
function joint(parent, x, y, z) {
  const o = new THREE.Object3D();
  o.position.set(x || 0, y || 0, z || 0);
  parent.add(o);
  return o;
}

function part(parent, geometry, material, x, y, z) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x || 0, y || 0, z || 0);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

const box     = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const capsule = (r, len)  => new THREE.CapsuleGeometry(r, len, 6, 16);
const sphere  = (r)       => new THREE.SphereGeometry(r, 24, 18);
const cyl     = (r, h)    => new THREE.CylinderGeometry(r, r, h, 20);

/* ---- lathe: spin a 2D profile around the Y axis --------------------------
   A lathe is what turns a simple outline into an organic surface: a shoulder,
   a thigh, a neck. The profile is a list of [radius, height] pairs. --------- */
function lathe(profile, segments, phiStart, phiLength) {
  const pts = profile.map((p) => new THREE.Vector2(Math.max(p[0], 0.0006), p[1]));
  return new THREE.LatheGeometry(
    pts, segments || 28, phiStart === undefined ? 0 : phiStart,
    phiLength === undefined ? Math.PI * 2 : phiLength
  );
}

/* ---- smooth a hand-written profile with a spline -------------------------
   Without this the lathe shows a crease at every profile point. With it, the
   silhouette curves the way a body curves. ---------------------------------- */
function smoothProfile(points, samples) {
  const curve = new THREE.CatmullRomCurve3(
    points.map((p) => new THREE.Vector3(p[0], p[1], 0)), false, 'catmullrom', 0.35
  );
  return curve.getPoints(samples || 20).map((v) => [Math.max(v.x, 0.0006), v.y]);
}

/* ---- small maths helpers used by the animation -------------------------- */
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function smoothstep(a, b, x) {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}
const rand = (a, b) => a + Math.random() * (b - a);
/* ============================================================================
   6. THE CHARACTERS
   Two people, built from smooth surfaces only. There is no box anywhere in a
   body: every limb is a lathe (a profile spun around an axis) so it tapers the
   way a real arm or thigh tapers, the head is a set of blended spheres, and the
   clothes are separate shells that sit on the body.

   Both characters share one skeleton of joints, so the walk, the laser, the
   speech and the performances all work with either of them:

       root -> hips -> torso -> neck -> head
                         \-> shoulder -> elbow -> hand
              hips -> hip -> knee -> ankle

   The two bodies differ only in their measurements (BODY below) and in their
   outfits, which are built at the end of buildCharacter().
   ============================================================================ */
const BODY = {
  // a dancer: narrower waist, wider hips, longer neck, smaller shoulders
  dancer: {
    hipHeight: 0.945, hipW: 0.098, waist: 0.092, chest: 0.136, shoulder: 0.168,
    torsoZ: 0.60, thighR: 0.080, shinR: 0.055, armR: 0.038, headR: 0.098
  },
  // the robot: the base character. Same skeleton, mechanical shell materials.
  robot: {
    hipHeight: 0.945, hipW: 0.104, waist: 0.108, chest: 0.156, shoulder: 0.198,
    torsoZ: 0.66, thighR: 0.086, shinR: 0.062, armR: 0.046, headR: 0.108
  },
  // the singer: broader shoulders, thicker arms, a straighter waist
  singer: {
    hipHeight: 0.945, hipW: 0.102, waist: 0.102, chest: 0.156, shoulder: 0.205,
    torsoZ: 0.68, thighR: 0.088, shinR: 0.062, armR: 0.046, headR: 0.104
  }
};

/* ---- the robot's head: a smooth helmet with a dark visor band and two
   glowing lenses. No boxes, and the lenses are the laser's two eyes. -------- */
function buildRobotHead(parent, B) {
  const head = joint(parent, 0, 0.105, 0);
  const R = B.headR;

  const helmet = part(head, sphere(R), MAT.robotShell, 0, 0.075, 0);
  helmet.scale.set(1.0, 1.10, 1.04);

  // the visor: a dark band across the front of the helmet
  const visor = part(head, new THREE.SphereGeometry(R * 1.005, 30, 18, Math.PI * 2 - 0.95, 1.90, 0.78, 0.62), MAT.robotVisor, 0, 0.078, 0);
  visor.scale.set(1.0, 1.08, 1.02);
  visor.castShadow = false;

  // the two lenses
  [-1, 1].forEach((side) => {
    const lens = part(head, sphere(R * 0.17), MAT.robotEye, side * 0.040, 0.096, 0.092);
    lens.scale.set(1.0, 0.72, 0.6);
    lens.castShadow = false;
  });

  // a mouth grille: thin slits, and the shape that opens when it talks
  const mouth = part(head, new THREE.CylinderGeometry(0.030, 0.030, 0.012, 18), MAT.robotJoint, 0, 0.020, 0.098);
  mouth.rotation.x = Math.PI / 2;
  mouth.scale.set(1.5, 1.0, 0.8);

  // side vents and a jaw line, so the head reads as a machine
  [-1, 1].forEach((side) => {
    const vent = part(head, capsule(R * 0.10, R * 0.34), MAT.robotJoint, side * (R * 0.94), 0.062, -0.010);
    vent.rotation.z = Math.PI / 2;
  });

  return { head, mouth };
}

/* ---- the head: skull, jaw, cheeks, eyes with lids, nose, lips, ears ------ */
function buildHead(parent, B, female) {
  const head = joint(parent, 0, 0.105, 0);
  const R = B.headR;

  // ---- skull, jaw, chin and cheeks: overlapping smooth shapes, no seams
  const skull = part(head, sphere(R), MAT.skin, 0, 0.070, 0);
  skull.scale.set(1.00, 1.08, 1.02);

  const jaw = part(head, sphere(R * 0.86), MAT.skin, 0, 0.026, 0.012);
  jaw.scale.set(0.95, 0.86, 1.00);

  const chin = part(head, sphere(R * 0.30), MAT.skin, 0, -0.008, 0.076);
  chin.scale.set(1.05, 0.80, 0.80);

  // a soft brow ridge, so the eyes sit in a face and not on a ball
  const browRidge = part(head, sphere(R * 0.62), MAT.skin, 0, 0.108, 0.062);
  browRidge.scale.set(1.20, 0.34, 0.60);

  [-1, 1].forEach((side) => {
    const cheek = part(head, sphere(R * 0.31), MAT.skin, side * 0.049, 0.052, 0.062);
    cheek.scale.set(1.0, 0.86, 0.78);
    const ear = part(head, sphere(R * 0.21), MAT.skin, side * (R * 0.98), 0.072, -0.006);
    ear.scale.set(0.42, 1.0, 0.74);
  });

  // ---- eyes: a ball, an iris, a pupil and a thin upper lid
  const eyeGeo = sphere(R * 0.205);
  [-1, 1].forEach((side) => {
    const x = side * 0.040, y = 0.092, z = 0.076;
    const eye = part(head, eyeGeo, MAT.eyeWhite, x, y, z);
    eye.scale.set(1.0, 0.92, 0.78);
    eye.castShadow = false;

    // the socket: a ring of skin that blends the eyeball into the face
    const socket = part(head, new THREE.TorusGeometry(R * 0.215, R * 0.042, 8, 22), MAT.skin, x, y, z + R * 0.03);
    socket.castShadow = false;

    const iris = part(head, sphere(R * 0.098), MAT.iris, x, y, z + R * 0.125);
    iris.scale.set(1.0, 1.0, 0.55);
    iris.castShadow = false;
    part(head, sphere(R * 0.042), MAT.pupil, x, y, z + R * 0.165).castShadow = false;

    const lid = part(head, new THREE.SphereGeometry(R * 0.222, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.46), MAT.skin, x, y + 0.001, z);
    lid.scale.set(1.02, 1.0, 0.84);
    lid.rotation.x = -0.30;
    lid.castShadow = false;

    const brow = part(head, capsule(0.0056, 0.034), MAT.brow, x, y + 0.036, z + 0.014);
    brow.rotation.z = Math.PI / 2 + side * 0.13;
    brow.rotation.y = -side * 0.25;
    brow.castShadow = false;
  });

  // ---- nose: bridge, tip and two nostrils
  const bridge = part(head, capsule(R * 0.10, R * 0.42), MAT.skin, 0, 0.074, 0.084);
  bridge.rotation.x = 0.24;
  bridge.scale.set(1.0, 1.0, 0.88);
  const tip = part(head, sphere(R * 0.155), MAT.skin, 0, 0.044, 0.096);
  tip.scale.set(1.0, 0.84, 1.08);
  [-1, 1].forEach((side) => {
    const nostril = part(head, sphere(R * 0.065), MAT.skinDark, side * 0.014, 0.036, 0.092);
    nostril.scale.set(1.0, 0.8, 0.8);
  });

  // ---- lips. "mouth" is scaled in Y while talking and while singing
  const mouth = part(head, sphere(R * 0.215), MAT.skinLips, 0, 0.012, 0.092);
  mouth.scale.set(1.34, 0.42, 0.58);
  const upperLip = part(head, sphere(R * 0.185), MAT.skinLips, 0, 0.019, 0.092);
  upperLip.scale.set(1.16, 0.30, 0.52);

  return { head, mouth };
}

/* ---- hair -----------------------------------------------------------------
   The hair is a lathe that hugs the skull and is tipped backwards, so its rim
   becomes a real hairline: high at the forehead, low at the nape. The dancer
   gets long hair, built in swinging pieces so it can carry the motion.
   -------------------------------------------------------------------------- */
function buildHair(head, female) {
  const group = new THREE.Group();
  head.add(group);
  const segs = [];

  const profile = smoothProfile([
    [0.124, 0.100], [0.132, 0.118], [0.128, 0.144],
    [0.104, 0.158], [0.062, 0.176], [0.001, 0.184]
  ], 16);

  // the sides and the back of the head, left open at the face
  const sideProfile = smoothProfile([
    [0.126, -0.020], [0.130, 0.030], [0.128, 0.080], [0.112, 0.120]
  ], 10);

  if (female) {
    const sides = part(group, lathe(sideProfile, 30, Math.PI - 2.05, 4.10), MAT.hairLong, 0, 0.028, -0.004);
    sides.scale.set(1.03, 1.04, 1.05);
    const hairMesh = part(group, lathe(profile, 34), MAT.hairLong, 0, 0.020, -0.004);
    hairMesh.rotation.x = -0.86;
    hairMesh.scale.set(1.02, 1.02, 1.05);

    // the long mass down the back, in two swinging lengths
    const upper = part(group, capsule(0.062, 0.15), MAT.hairLong, 0, -0.010, -0.078);
    upper.scale.set(1.35, 1.0, 0.72);
    segs.push(upper);
    const lower = part(group, capsule(0.050, 0.17), MAT.hairLong, 0, -0.140, -0.088);
    lower.scale.set(1.22, 1.0, 0.60);
    segs.push(lower);

    // strands falling in front of the shoulders
    [-1, 1].forEach((side) => {
      const strand = part(group, capsule(0.021, 0.21), MAT.hairLong, side * 0.094, -0.030, 0.008);
      strand.rotation.z = -side * 0.06;
      segs.push(strand);
    });
  } else {
    const sides = part(group, lathe(sideProfile, 26, Math.PI - 2.05, 4.10), MAT.hairShort, 0, 0.028, -0.004);
    sides.scale.set(1.02, 1.02, 1.04);
    const hairMesh = part(group, lathe(profile, 30), MAT.hairShort, 0, 0.020, -0.004);
    hairMesh.rotation.x = -0.88;
    hairMesh.scale.set(1.01, 0.98, 1.04);

    // ---- a trimmed beard: chin, two jaw lines and a moustache
    const chin = part(head, sphere(0.040), MAT.beard, 0, -0.026, 0.052);
    chin.scale.set(1.00, 0.58, 0.78);
    [-1, 1].forEach((side) => {
      const jawLine = part(head, capsule(0.0085, 0.042), MAT.beard, side * 0.044, 0.010, 0.052);
      jawLine.rotation.z = Math.PI / 2 - side * 0.70;
      jawLine.rotation.y = side * 0.70;
      const moustache = part(head, capsule(0.0050, 0.016), MAT.beard, side * 0.008, 0.028, 0.092);
      moustache.rotation.z = Math.PI / 2 + side * 0.30;
    });
  }

  return { group, segs };
}

/* ---- one arm: shoulder -> elbow -> hand --------------------------------- */
function buildArm(torso, side, B, upperMat, lowerMat) {
  const shoulder = joint(torso, side * B.shoulder * 0.72, 0.318, 0);

  const deltoid = part(shoulder, lathe(smoothProfile([
    [0.001, 0.055], [B.armR * 0.85, 0.040], [B.armR * 1.20, 0.005],
    [B.armR * 1.12, -0.045], [B.armR * 1.02, -0.075]
  ], 10), 20), upperMat, 0, 0, 0);
  deltoid.scale.set(1.0, 1.0, 0.92);

  part(shoulder, lathe(smoothProfile([
    [0.001, 0.012], [B.armR * 1.04, -0.010], [B.armR * 0.96, -0.090],
    [B.armR * 0.88, -0.210], [B.armR * 0.86, -0.300]
  ], 12), 20), upperMat, 0, 0, 0);

  const elbow = joint(shoulder, 0, -0.245, 0);
  part(elbow, lathe(smoothProfile([
    [B.armR * 0.92, 0.070], [B.armR * 0.96, -0.020], [B.armR * 0.94, -0.060],
    [B.armR * 0.72, -0.140], [B.armR * 0.58, -0.205]
  ], 12), 20), lowerMat, 0, 0, 0);

  // the hand: a palm plus four fingers and a thumb
  const hand = joint(elbow, 0, -0.225, 0);
  const palm = part(hand, sphere(0.046), MAT.skin, 0, -0.022, 0);
  palm.scale.set(0.74, 1.05, 0.46);
  for (let i = 0; i < 4; i++) {
    const finger = part(hand, capsule(0.0080, 0.046), MAT.skin, (i - 1.5) * 0.018, -0.082, 0.004);
    finger.rotation.x = 0.30;
    finger.castShadow = false;
  }
  const thumb = part(hand, capsule(0.0088, 0.026), MAT.skin, -side * 0.028, -0.042, 0.014);
  thumb.rotation.z = side * 0.75;
  thumb.rotation.x = 0.4;

  return { shoulder, elbow, hand };
}

/* ---- one leg: hip -> knee -> ankle -------------------------------------- */
function buildLeg(hips, side, B, legMat) {
  const hip = joint(hips, side * B.hipW * 0.62, -0.035, 0);

  part(hip, lathe(smoothProfile([
    [0.001, 0.020], [B.thighR * 0.94, -0.020], [B.thighR, -0.150],
    [B.thighR * 0.84, -0.370], [B.shinR * 1.06, -0.500]
  ], 14), 22), legMat, 0, 0, 0);

  const knee = joint(hip, 0, -0.455, 0);
  part(knee, lathe(smoothProfile([
    [B.shinR * 1.10, 0.070], [B.shinR * 1.04, -0.020], [B.shinR * 0.92, -0.090],
    [B.shinR * 0.68, -0.215], [B.shinR * 0.54, -0.380]
  ], 12), 20), legMat, 0, 0, 0);

  const ankle = joint(knee, 0, -0.375, 0);

  // a sneaker: rounded body, toe cap, sole. Feet sit on the floor at y = 0.
  const shoe = part(ankle, sphere(0.062), MAT.sneaker, 0, -0.030, 0.045);
  shoe.scale.set(0.80, 0.62, 1.80);
  const sole = part(ankle, sphere(0.060), MAT.sole, 0, -0.062, 0.045);
  sole.scale.set(0.84, 0.26, 1.86);
  const toe = part(ankle, sphere(0.044), MAT.sneakerTrim, 0, -0.036, 0.112);
  toe.scale.set(0.76, 0.52, 0.72);

  return { hip, knee, ankle };
}

/* ---- the dancer's outfit: leotard trim, belt, swinging skirt, sequins ---- */
function buildDancerOutfit(parts) {
  const { torso, hips, head, armL, armR } = parts;

  // a thin gold belt where the skirt meets the waist
  const belt = part(hips, new THREE.CylinderGeometry(0.121, 0.124, 0.035, 30), MAT.gold, 0, 0.028, 0);
  belt.scale.z = 0.78;

  // the skirt: an open lathe, so the fabric has a thickness-free inside too.
  // Its vertices are moved every frame in swaySkirt(), which is what gives it
  // weight: it lags behind the hips and keeps moving after they stop.
  const skirtGeo = lathe(smoothProfile([
    [0.116, 0.030], [0.140, -0.030], [0.190, -0.130],
    [0.245, -0.240], [0.285, -0.330], [0.292, -0.350]
  ], 16), 40);
  const skirt = part(hips, skirtGeo, MAT.skirt, 0, 0, 0);
  skirt.scale.z = 0.92;
  skirt.userData.base = Float32Array.from(skirtGeo.attributes.position.array);
  skirt.castShadow = true;

  // a sequin hem, one ring of small bright beads
  const sequinGeo = sphere(0.0072);
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * Math.PI * 2;
    const dot = new THREE.Mesh(sequinGeo, MAT.sequin);
    dot.position.set(Math.sin(a) * 0.288, -0.338, Math.cos(a) * 0.288 * 0.92);
    dot.castShadow = false;
    hips.add(dot);
  }
  // a second ring higher up the skirt
  for (let i = 0; i < 34; i++) {
    const a = (i / 34) * Math.PI * 2 + 0.09;
    const dot = new THREE.Mesh(sequinGeo, MAT.sequin);
    dot.position.set(Math.sin(a) * 0.215, -0.196, Math.cos(a) * 0.215 * 0.92);
    dot.castShadow = false;
    hips.add(dot);
  }

  // A second, short skirt. Key 1 dances alone in a plain room, and the long
  // stage skirt belongs on a stage, so the solo look is this short one.
  const shortGeo = lathe(smoothProfile([
    [0.118, 0.032], [0.146, -0.026], [0.168, -0.098], [0.176, -0.150]
  ], 12), 40);
  const shortSkirt = part(hips, shortGeo, MAT.skirt, 0, 0, 0);
  shortSkirt.scale.z = 0.94;
  shortSkirt.visible = false;
  shortSkirt.castShadow = true;
  shortSkirt.userData.base = Float32Array.from(shortGeo.attributes.position.array);

  // wrist bands and a small jewel, the last touches of a stage costume
  [armL.elbow, armR.elbow].forEach((elbow) => {
    part(elbow, new THREE.CylinderGeometry(0.046, 0.046, 0.022, 18), MAT.gold, 0, -0.200, 0);
  });
  part(head, sphere(0.011), MAT.sequin, 0, 0.150, 0.092).castShadow = false;

  // the sequins belong to the long skirt, so they are handed back as a list and
  // hidden together with it
  const sequins = hips.children.filter((c) => c.material === MAT.sequin);
  return { skirt, shortSkirt, sequins };
}

/* ---- the singer's outfit: white tee, open denim overshirt, mic ---------- */
function buildSingerOutfit(parts, B) {
  const { torso, hips, armR, head } = parts;

  // the denim overshirt: the same torso profile, slightly larger, spun with a
  // gap at the front so it hangs open over the tee. phiStart/phiLength are the
  // two numbers that make it an open shirt instead of a closed shell.
  const gap = 0.42;
  const shirtProfile = smoothProfile([
    [0.001, -0.075], [B.waist * 1.06, -0.060], [B.waist * 1.02, 0.030],
    [B.waist * 1.10, 0.110], [B.chest * 1.03, 0.180], [B.chest * 1.08, 0.250],
    [B.shoulder * 0.95, 0.335], [B.shoulder * 0.72, 0.382], [B.shoulder * 0.45, 0.402]
  ], 20);
  const overshirt = part(torso, lathe(shirtProfile, 34, gap, Math.PI * 2 - gap * 2), MAT.denimShirt, 0, 0, 0);
  overshirt.scale.z = B.torsoZ * 1.10;
  overshirt.material = MAT.denimShirt.clone();
  overshirt.material.side = THREE.DoubleSide;

  // collar: two small panels standing at the neck
  [-1, 1].forEach((side) => {
    const collar = part(torso, capsule(0.016, 0.075), MAT.denimShirtDark, side * 0.052, 0.365, 0.036);
    collar.rotation.z = side * 0.55;
    collar.rotation.x = -0.25;
  });

  // the two lapels, so the opening reads as an open shirt and not a panel
  [-1, 1].forEach((side) => {
    const lapel = part(torso, capsule(0.017, 0.235), MAT.denimShirtDark, side * 0.056, 0.235, 0.098);
    lapel.rotation.z = side * 0.10;
    lapel.rotation.x = -0.05;
    lapel.scale.set(1.0, 1.0, 0.55);
  });

  // the neckline of the tee
  const neckline = part(torso, new THREE.TorusGeometry(0.052, 0.006, 8, 26), MAT.tee, 0, 0.360, 0);
  neckline.rotation.x = Math.PI / 2;
  neckline.scale.z = B.torsoZ;

  // a chain at the neck, so the open shirt has something inside it
  const chain = part(torso, new THREE.TorusGeometry(0.052, 0.0035, 8, 24), MAT.micGrill, 0, 0.330, 0.030);
  chain.rotation.x = Math.PI * 0.42;
  chain.scale.z = 0.8;

  // the microphone, held in the right hand
  const mic = new THREE.Group();
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.017, 0.135, 18), MAT.micBody);
  const grill = new THREE.Mesh(new THREE.SphereGeometry(0.030, 20, 16), MAT.micGrill);
  grill.position.y = 0.088;
  grill.scale.set(1, 1.12, 1);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.030, 0.004, 8, 20), MAT.micRing);
  ring.position.y = 0.062;
  ring.rotation.x = Math.PI / 2;
  mic.add(handle, grill, ring);
  mic.position.set(0, -0.070, 0.020);
  mic.rotation.x = -0.30;
  mic.visible = false;
  armR.hand.add(mic);

  return { mic };
}

/* ============================================================================
   7. BUILD THE TWO CHARACTERS
   buildCharacter() assembles one person out of the pieces above. It returns
   the joints (so the animation can rotate them) and the extras the buttons
   need: the laser, the mouth, the hair and the microphone.
   ============================================================================ */
function buildCharacter(kind) {
  const B = BODY[kind];
  const female = kind === 'dancer';
  const isRobot = kind === 'robot';
  const root = new THREE.Group();

  // ---- pelvis: the centre of the body, and the joint that bobs when walking
  const hips = joint(root, 0, B.hipHeight, 0);
  const pelvis = part(hips, lathe(smoothProfile([
    [0.001, -0.150], [0.052, -0.146], [0.094, -0.110], [B.hipW * 1.16, -0.045],
    [B.hipW * 1.10, 0.010], [B.hipW * 0.90, 0.048], [0.001, 0.062]
  ], 16), 34), isRobot ? MAT.robotJoint : (female ? MAT.leotard : MAT.jeans), 0, 0, 0);
  pelvis.scale.z = 0.76;

  // ---- torso: a lathe from the waist up to the shoulders
  const torso = joint(hips, 0, 0.090, 0);
  // The dancer's top is cut longer than the others: it carries on down over the
  // top of the hips and stops level with the belt, so the waist is one shape
  // instead of a thin stalk between the top and the skirt. The shoulders,
  // chest and arms are untouched, and the other two bodies keep the short cut.
  const torsoProfile = female ? [
    [0.001, -0.048], [B.waist * 1.22, -0.044], [B.waist * 1.18, -0.010],
    [B.waist * 1.05, 0.040], [B.waist * 1.02, 0.095], [B.chest * 0.94, 0.165],
    [B.chest, 0.235], [B.chest * 1.02, 0.290], [B.shoulder * 0.88, 0.340],
    [B.shoulder * 0.60, 0.380], [0.001, 0.396]
  ] : [
    [0.001, -0.060], [B.waist * 0.98, -0.045], [B.waist * 0.92, 0.020],
    [B.waist * 1.00, 0.095], [B.chest * 0.94, 0.165], [B.chest, 0.235],
    [B.chest * 1.02, 0.290], [B.shoulder * 0.88, 0.340], [B.shoulder * 0.60, 0.380], [0.001, 0.396]
  ];
  const torsoMesh = part(torso, lathe(smoothProfile(torsoProfile, 22), 40),
    isRobot ? MAT.robotShell : (female ? MAT.leotard : MAT.tee), 0, 0, 0);
  torsoMesh.scale.z = B.torsoZ;

  // ---- neck and head
  const neck = joint(torso, 0, 0.385, 0);
  part(neck, lathe(smoothProfile([[0.038, -0.030], [0.041, 0.020], [0.039, 0.070]], 8), 20), MAT.skin, 0, 0, 0);
  const headParts = isRobot ? buildRobotHead(neck, B) : buildHead(neck, B, female);
  const head = headParts.head;
  const mouth = headParts.mouth;

  // ---- hair
  const hair = isRobot ? { group: new THREE.Group(), segs: [] } : buildHair(head, female);
  if (isRobot) head.add(hair.group);

  // ---- a small pendant on the chest: the one thing that pulses when idle
  const core = part(torso, sphere(0.012), new THREE.MeshStandardMaterial({
    color: 0xffb27a, emissive: 0xff7a45, emissiveIntensity: 0.6, roughness: 0.4
  }), 0, 0.300, female ? 0.098 : 0.112);
  core.castShadow = false;

  // ---- arms and legs
  const sleeveUpper = isRobot ? MAT.robotShell : (female ? MAT.skin : MAT.denimShirt);
  const sleeveLower = isRobot ? MAT.robotJoint : (female ? MAT.skin : MAT.denimShirt);
  const armL = buildArm(torso, -1, B, sleeveUpper, sleeveLower);
  const armR = buildArm(torso, 1, B, sleeveUpper, sleeveLower);
  const legMat = isRobot ? MAT.robotShell : (female ? MAT.skin : MAT.jeans);
  const legL = buildLeg(hips, -1, B, legMat);
  const legR = buildLeg(hips, 1, B, legMat);

  // ---- the laser: two beams, children of the head, aimed with the face
  const laserGroup = joint(head, 0, 0.096, 0.10);
  laserGroup.visible = false;
  const laserMat = new THREE.MeshBasicMaterial({ color: 0xff1f30, transparent: true, opacity: 0.95, depthWrite: false });
  const laserGlowMat = new THREE.MeshBasicMaterial({
    color: 0xff3345, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false
  });
  const laserBeams = [];
  [-1, 1].forEach((side) => {
    const eye = joint(laserGroup, side * 0.040, 0, 0);
    const beam = part(eye, new THREE.CylinderGeometry(0.014, 0.014, 1, 12, 1, true), laserMat, 0, 0, 0.5);
    beam.rotation.x = Math.PI / 2;
    const glow = part(eye, new THREE.CylinderGeometry(0.040, 0.040, 1, 12, 1, true), laserGlowMat, 0, 0, 0.5);
    glow.rotation.x = Math.PI / 2;
    const flash = part(eye, sphere(0.022), laserMat, 0, 0, 0.01);
    [beam, glow, flash].forEach((m) => { m.castShadow = false; m.receiveShadow = false; });
    laserBeams.push({ beam, glow, flash });
  });

  // ---- outfits last, because they hang off joints made above
  const outfit = isRobot
    ? {}
    : (female
        ? buildDancerOutfit({ torso, hips, head, armL, armR })
        : buildSingerOutfit({ torso, hips, armR, head }, B));

  // the robot gets a chest plate and shoulder caps, so it reads as a machine
  if (isRobot) {
    const plate = part(torso, new THREE.SphereGeometry(0.135, 26, 18, Math.PI * 2 - 1.1, 2.2, 0.85, 0.9), MAT.robotShell, 0, 0.235, 0);
    plate.scale.set(1.10, 1.05, 0.80);
    const ring = part(torso, new THREE.TorusGeometry(0.052, 0.008, 8, 24), MAT.robotAccent, 0, 0.245, 0.104);
    [armL, armR].forEach((arm) => {
      const cap = part(arm.shoulder, new THREE.SphereGeometry(B.armR * 1.35, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.55), MAT.robotShell, 0, 0.006, 0);
      cap.scale.set(1.05, 1.0, 1.0);
    });
  }

  root.traverse((o) => { if (o.isMesh) o.frustumCulled = true; });

  return {
    kind, root, hips, torso, neck, head, armL, armR, legL, legR,
    mouth, core, hair, laser: laserGroup, laserBeams,
    skirt: outfit.skirt || null,
    shortSkirt: outfit.shortSkirt || null,
    sequins: outfit.sequins || null,
    mic: outfit.mic || null
  };
}

const characters = {
  robot:  buildCharacter('robot'),
  dancer: buildCharacter('dancer'),
  singer: buildCharacter('singer')
};
characters.dancer.root.visible = false;
characters.singer.root.visible = false;
scene.add(characters.robot.root, characters.dancer.root, characters.singer.root);

// "robot" is the character the keyboard and the camera are following. The show
// buttons swap it, which is why it is a let and not a const.
let robot = characters.robot;
/* ============================================================================
   8. THE ARENA  -  a round stage, a truss with lights, a curved back wall,
   visible light beams in the haze, and a big crowd in front holding up phones.
   The crowd is drawn with InstancedMesh: one geometry, one draw call, hundreds
   of people. That is the only way a crowd this size stays fast in a browser.
   ============================================================================ */
const stage = (function buildStage() {
  const group = new THREE.Group();
  group.visible = false;

  // ---- the deck: a thick round platform, with a glowing edge strip
  const deck = new THREE.Mesh(new THREE.CylinderGeometry(2.55, 2.66, 0.46, 64), MAT.deck);
  deck.position.y = 0.23;
  deck.receiveShadow = true;
  deck.castShadow = true;
  group.add(deck);

  // a thin dark lip around the deck, instead of a bright ring
  const edge = new THREE.Mesh(new THREE.TorusGeometry(2.62, 0.020, 8, 128), MAT.deckEdge);
  edge.rotation.x = Math.PI / 2;
  edge.position.y = 0.462;
  group.add(edge);

  const under = new THREE.Mesh(new THREE.CylinderGeometry(2.70, 2.78, 0.10, 64), MAT.deckEdge);
  under.position.y = 0.05;
  group.add(under);

  // ---- the back wall: a tall curved surface, so the stage has real depth
  const wall = new THREE.Mesh(
    new THREE.CylinderGeometry(18, 18, 18, 56, 1, true, Math.PI * 0.42, Math.PI * 1.16),
    MAT.backdrop
  );
  wall.position.y = 9;
  group.add(wall);

  // ---- the big screen behind the stage: a soft glow panel, not a flat colour
  const screenCanvas = document.createElement('canvas');
  screenCanvas.width = 256; screenCanvas.height = 128;
  const sctx = screenCanvas.getContext('2d');
  const sgrad = sctx.createLinearGradient(0, 0, 0, 128);
  sgrad.addColorStop(0.0, '#22457f');
  sgrad.addColorStop(0.55, '#2f5fa8');
  sgrad.addColorStop(1.0, '#132346');
  sctx.fillStyle = sgrad;
  sctx.fillRect(0, 0, 256, 128);
  for (let i = 0; i < 90; i++) {
    sctx.fillStyle = 'rgba(190,220,255,' + (0.06 + Math.random() * 0.16) + ')';
    sctx.fillRect(Math.random() * 256, Math.random() * 128, 2 + Math.random() * 22, 1);
  }
  const screenTex = new THREE.CanvasTexture(screenCanvas);
  screenTex.colorSpace = THREE.SRGBColorSpace;
  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(10.5, 5.2),
    new THREE.MeshBasicMaterial({ map: screenTex, toneMapped: false })
  );
  screen.position.set(0, 4.4, -4.4);
  screen.rotation.y = Math.PI;
  group.add(screen);

  // ---- two light towers at the sides of the stage
  [-1, 1].forEach((side) => {
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.10, 6.2, 10), MAT.truss);
    tower.position.set(side * 5.6, 3.1, -1.4);
    group.add(tower);
    for (let i = 0; i < 3; i++) {
      const can = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.24, 12), MAT.canBody);
      can.position.set(side * 5.6, 3.4 + i * 1.1, -1.4);
      can.rotation.x = Math.PI / 2;
      group.add(can);
      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.11, 14), MAT.canLens);
      lens.position.set(side * 5.6, 3.4 + i * 1.1, -1.24);
      group.add(lens);
    }
  });

  // ---- the truss ring above the stage
  const truss = new THREE.Mesh(new THREE.TorusGeometry(4.4, 0.075, 8, 72), MAT.truss);
  truss.rotation.x = Math.PI / 2;
  truss.position.y = 6.4;
  group.add(truss);

  const truss2 = new THREE.Mesh(new THREE.TorusGeometry(2.4, 0.05, 8, 56), MAT.truss);
  truss2.rotation.x = Math.PI / 2;
  truss2.position.y = 5.9;
  group.add(truss2);

  // ---- lighting cans on the truss, each with a beam of light in the haze
  const beams = [];
  const BEAM_COLORS = [0xbfd8ff, 0x8fb6ff, 0xffd9a8, 0xa9c6ff, 0xffe2bd, 0x9fb8ff];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.4;
    const r = 4.4;
    const can = new THREE.Group();
    can.position.set(Math.sin(a) * r, 6.4, Math.cos(a) * r);
    can.lookAt(0, 1.2, 0);
    group.add(can);

    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.20, 0.42, 16), MAT.canBody);
    body.rotation.x = Math.PI / 2;
    can.add(body);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.15, 18), MAT.canLens);
    lens.position.z = 0.22;
    can.add(lens);

    // the beam: a long thin cone with additive blending, so it reads as light
    // in the air rather than as a solid object
    const beamMat = new THREE.MeshBasicMaterial({
      color: BEAM_COLORS[i], transparent: true, opacity: 0.045,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
    });
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.85, 6.4, 20, 1, true), beamMat);
    beam.position.z = 3.2;
    beam.rotation.x = Math.PI / 2;
    beam.castShadow = false;
    can.add(beam);
    beams.push({ beam, can, phase: i * 1.1 });
  }

  // ---- the stage lights themselves
  const spotA = new THREE.SpotLight(0xfff2e2, 85, 22, 0.40, 0.65, 1.9);
  spotA.position.set(0, 8.4, 4.6);
  spotA.target.position.set(0, 1.0, 0);
  group.add(spotA, spotA.target);

  const spotB = new THREE.SpotLight(0x9ec4ff, 30, 26, 0.55, 0.85, 1.7);
  spotB.position.set(-6.2, 6.6, -4.4);
  spotB.target.position.set(0, 1.2, 0);
  group.add(spotB, spotB.target);

  const spotC = new THREE.SpotLight(0xffc38a, 50, 24, 0.5, 0.85, 1.8);
  spotC.position.set(6.4, 6.2, -3.6);
  spotC.target.position.set(0, 1.2, 0);
  group.add(spotC, spotC.target);

  // ---- stage furniture that belongs on a concert stage: two monitor wedges
  // at the front edge, and a drum kit on a low riser at the back
  [-2.1, 2.1].forEach((x) => {
    const wedge = new THREE.Mesh(new THREE.SphereGeometry(0.26, 18, 12), MAT.canBody);
    wedge.scale.set(1.0, 0.42, 1.25);
    wedge.position.set(x, 0.60, 1.75);
    wedge.rotation.x = -0.30;
    wedge.castShadow = true;
    group.add(wedge);
    const grille = new THREE.Mesh(new THREE.CircleGeometry(0.24, 18), MAT.truss);
    grille.position.set(x, 0.64, 2.02);
    grille.rotation.x = -0.30;
    group.add(grille);
  });

  const drumRiser = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.08, 0.30, 40), MAT.deck);
  drumRiser.position.set(0, 0.60, -1.85);
  drumRiser.receiveShadow = true;
  group.add(drumRiser);

  // kick drum, two toms and a couple of cymbals
  const kick = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.30, 0.28, 26), MAT.canBody);
  kick.position.set(0, 0.92, -1.75);
  kick.rotation.x = Math.PI / 2;
  group.add(kick);
  [-0.30, 0.30].forEach((x) => {
    const tom = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.15, 18), MAT.canBody);
    tom.position.set(x, 1.22, -1.80);
    tom.rotation.x = Math.PI / 2;
    group.add(tom);
  });
  [-0.72, 0.72].forEach((x) => {
    const cymbal = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.008, 26), MAT.micRing);
    cymbal.position.set(x, 1.42, -1.70);
    cymbal.rotation.z = 0.18;
    group.add(cymbal);
    const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.75, 8), MAT.truss);
    stand.position.set(x, 1.05, -1.70);
    group.add(stand);
  });

  // a follow spot: it moves with the performer, so the face is always lit
  const followSpot = new THREE.SpotLight(0xfff6ea, 55, 16, 0.30, 0.60, 2.0);
  followSpot.position.set(0, 6.6, 3.4);
  group.add(followSpot, followSpot.target);

  // a rim light from the stage: it catches the tops of heads and shoulders, so
  // the crowd reads as people and not as one dark mass
  const crowdRim = new THREE.SpotLight(0x9dc0ff, 120, 30, 0.95, 1.0, 1.2);
  crowdRim.position.set(0, 3.6, -2.2);
  crowdRim.target.position.set(0, 1.1, 9.0);
  group.add(crowdRim, crowdRim.target);

  // a soft wash over the crowd, so the people are visible and not silhouettes
  const crowdWash = new THREE.SpotLight(0xb6cdf0, 70, 26, 1.25, 1.0, 1.0);
  crowdWash.position.set(0, 4.4, 0.6);
  crowdWash.target.position.set(0, 0.4, 7.5);
  group.add(crowdWash, crowdWash.target);

  scene.add(group);
  return { group, beams, edge, spotA, spotB, spotC, crowdWash, followSpot };
})();

/* ---- the crowd: instanced bodies, instanced heads, instanced phone lights -- */
const crowd = (function buildCrowd() {
  const COUNT = 420;
  const group = new THREE.Group();
  group.visible = false;

  // body and shoulders in one silhouette: narrow waist, wide shoulders
  const bodyGeo = lathe(smoothProfile([
    [0.001, 0.10], [0.090, 0.05], [0.120, 0.34], [0.150, 0.64],
    [0.205, 0.88], [0.165, 0.98], [0.070, 1.04], [0.001, 1.06]
  ], 14), 16);
  const headGeo = sphere(0.088);

  const bodies = new THREE.InstancedMesh(bodyGeo, new THREE.MeshStandardMaterial({
    color: 0xffffff, roughness: 1.0, metalness: 0.0
  }), COUNT);
  const heads = new THREE.InstancedMesh(headGeo, new THREE.MeshStandardMaterial({
    color: 0x232020, roughness: 0.98
  }), COUNT);

  bodies.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  heads.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  bodies.castShadow = false;
  bodies.receiveShadow = false;
  heads.castShadow = false;

  const SHIRTS = [0x2a3039, 0x33303a, 0x2a3138, 0x38332c, 0x2e333c, 0x3a343d, 0x2c2a33, 0x31363e];
  const people = [];
  const c = new THREE.Color();

  for (let i = 0; i < COUNT; i++) {
    // rows in front of the stage: the further back, the wider the spread
    const row = Math.floor(i / 42);
    const inRow = i % 42;
    const spread = 1.30 + row * 0.012;
    const a = ((inRow / 41) - 0.5) * 2 * spread;
    const r = 3.25 + row * 0.50 + rand(-0.16, 0.16);
    people.push({
      x: Math.sin(a) * r,
      z: Math.cos(a) * r,
      yaw: a + Math.PI,
      scale: rand(0.84, 1.12),
      phase: Math.random() * Math.PI * 2,
      sway: rand(0.6, 1.4)
    });
    c.setHex(SHIRTS[i % SHIRTS.length]).multiplyScalar(rand(0.8, 1.2));
    bodies.setColorAt(i, c);
  }
  bodies.instanceColor.needsUpdate = true;

  group.add(bodies, heads);

  // ---- phone lights: small bright dots above the crowd, as in the clip
  const PHONES = 120;
  const phoneGeo = sphere(0.032);
  const phones = new THREE.InstancedMesh(phoneGeo, new THREE.MeshBasicMaterial({ color: 0xc8d6ef }), PHONES);
  phones.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const phoneState = [];
  const m4 = new THREE.Matrix4();
  for (let i = 0; i < PHONES; i++) {
    const p = people[Math.floor(Math.random() * people.length)];
    phoneState.push({
      x: p.x + rand(-0.25, 0.25),
      z: p.z + rand(-0.25, 0.25),
      y: rand(1.55, 2.05),
      phase: Math.random() * Math.PI * 2,
      speed: rand(0.6, 1.8)
    });
    m4.makeTranslation(phoneState[i].x, phoneState[i].y, phoneState[i].z);
    phones.setMatrixAt(i, m4);
  }
  phones.instanceMatrix.needsUpdate = true;
  group.add(phones);

  scene.add(group);
  return { group, bodies, heads, phones, people, phoneState, count: COUNT };
})();

// put one frame of crowd motion on screen: everyone bobs on the beat, and the
// phone lights drift a little, which is what makes the crowd feel alive
const _m4 = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _v = new THREE.Vector3();
const _s = new THREE.Vector3();

function animateCrowd(t) {
  if (!crowd.group.visible) return;

  for (let i = 0; i < crowd.count; i++) {
    const p = crowd.people[i];
    const bob = Math.sin(t * 4.4 + p.phase) * 0.030 * p.sway;
    const lean = Math.sin(t * 2.2 + p.phase) * 0.045;

    _v.set(p.x, bob, p.z);
    _e.set(0, p.yaw, lean);
    _q.setFromEuler(_e);
    _s.set(p.scale, p.scale, p.scale);
    _m4.compose(_v, _q, _s);
    crowd.bodies.setMatrixAt(i, _m4);

    _v.set(p.x, 1.10 * p.scale + bob * 1.1, p.z);
    _s.setScalar(p.scale);
    _m4.compose(_v, _q, _s);
    crowd.heads.setMatrixAt(i, _m4);
  }
  crowd.bodies.instanceMatrix.needsUpdate = true;
  crowd.heads.instanceMatrix.needsUpdate = true;

  // the phone lights drift and flicker gently
  for (let i = 0; i < crowd.phoneState.length; i++) {
    const ph = crowd.phoneState[i];
    const wob = Math.sin(t * ph.speed + ph.phase) * 0.05;
    const sc = 0.85 + 0.35 * Math.sin(t * ph.speed * 2.3 + ph.phase);
    _v.set(ph.x + wob, ph.y + wob * 0.6, ph.z);
    _s.setScalar(sc);
    _q.identity();
    _m4.compose(_v, _q, _s);
    crowd.phones.setMatrixAt(i, _m4);
  }
  crowd.phones.instanceMatrix.needsUpdate = true;
}

// the light beams breathe with the music, so the stage feels driven by the track
function animateStageLights(t, energy) {
  if (!stage.group.visible) return;
  stage.beams.forEach((b, i) => {
    const pulse = 0.5 + 0.5 * Math.sin(t * 1.6 + b.phase);
    b.beam.material.opacity = 0.022 + 0.030 * pulse * energy;
    b.beam.rotation.z = Math.sin(t * 0.5 + b.phase) * 0.10;
  });
  stage.edge.material.opacity = 0.55 + 0.35 * Math.sin(t * 1.2);
  if (stage.followSpot) {
    stage.followSpot.target.position.copy(robot.root.position);
    stage.followSpot.target.position.y += 1.1;
    stage.followSpot.target.updateMatrixWorld();
    stage.followSpot.position.set(robot.root.position.x * 0.4, 6.6, robot.root.position.z + 3.4);
  }
}

// a soft contact shadow under the character, so the feet sit on the floor
const contactShadow = (function buildContactShadow() {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  g.addColorStop(0.0, 'rgba(0,0,0,0.55)');
  g.addColorStop(0.45, 'rgba(0,0,0,0.28)');
  g.addColorStop(1.0, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(c);
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(1.9, 1.9),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0.9 })
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.012;
  mesh.renderOrder = 1;
  scene.add(mesh);
  return mesh;
})();
/* ----------------------------------------------------------------------------
   The controls panel starts folded shut so it does not sit over the scene.
   Clicking the header (or the arrow) unfolds it downward; clicking again folds it.
   ---------------------------------------------------------------------------- */
const controlsPanel  = document.getElementById('controls');
const controlsToggle = document.getElementById('controls-toggle');
function toggleControls() {
  const open = controlsPanel.classList.toggle('open');
  controlsToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
}
controlsToggle.addEventListener('click', toggleControls);
controlsToggle.addEventListener('keydown', (e) => {
  if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); toggleControls(); }
});

/* ============================================================================
   8b. FOOTSTEPS  -  a soft step, built with the Web Audio API (no sound files)
   A real step is a short low thump plus a little scuff of noise. We make both:
   a sine wave whose pitch drops fast (the thump) and a burst of filtered noise
   (the sole brushing the floor). Two of those per stride, so it matches the legs.
   The browser only allows audio after the page has been clicked or a key pressed,
   which is exactly when the character starts walking, so we open the audio
   context lazily on the first step and reuse it afterwards.
   ============================================================================ */
const audio = { ctx: null, master: null, noise: null };

function audioReady() {
  if (audio.ctx) {
    if (audio.ctx.state === 'suspended') audio.ctx.resume();
    return audio.ctx;
  }
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;                       // very old browser: stay silent
  audio.ctx = new Ctx();
  audio.master = audio.ctx.createGain();
  audio.master.gain.value = 0.5;               // overall footstep level
  audio.master.connect(audio.ctx.destination);

  // one second of white noise, made once and reused by every step
  const len = Math.floor(audio.ctx.sampleRate * 0.25);
  audio.noise = audio.ctx.createBuffer(1, len, audio.ctx.sampleRate);
  const d = audio.noise.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  return audio.ctx;
}

/* A laser shot: a short square-wave zap that drops in pitch fast, with a
   breath of noise on the front. Held down, it repeats, which is the "pew pew"
   the user asked for. Built with Web Audio, so there is no sound file. */
function laserZap() {
  const ctx = audioReady();
  if (!ctx) return;
  const t0 = ctx.currentTime;

  // the zap itself
  const osc = ctx.createOscillator();
  osc.type = 'square';
  osc.frequency.setValueAtTime(1500, t0);
  osc.frequency.exponentialRampToValueAtTime(220, t0 + 0.15);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(0.16, t0 + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.17);
  osc.connect(g).connect(audio.master);
  osc.start(t0);
  osc.stop(t0 + 0.19);

  // a little noise on the attack, so it cracks instead of beeping
  const src = ctx.createBufferSource();
  src.buffer = audio.noise;
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 1800;
  const ng = ctx.createGain();
  ng.gain.setValueAtTime(0.10, t0);
  ng.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.06);
  src.connect(hp).connect(ng).connect(audio.master);
  src.start(t0);
  src.stop(t0 + 0.07);
}

// strength: 0..1, how hard the foot lands (a slow walk is quieter than a run)
function footstep(strength) {
  const ctx = audioReady();
  if (!ctx) return;
  const t0 = ctx.currentTime;
  const vol = 0.10 + 0.16 * Math.min(1, strength);

  // ---- the thump: a sine that drops from 120 Hz to 55 Hz in 60 ms ----
  const osc = ctx.createOscillator();
  const oGain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(120, t0);
  osc.frequency.exponentialRampToValueAtTime(55, t0 + 0.06);
  oGain.gain.setValueAtTime(0.0001, t0);
  oGain.gain.exponentialRampToValueAtTime(vol, t0 + 0.008);
  oGain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.11);
  osc.connect(oGain).connect(audio.master);
  osc.start(t0);
  osc.stop(t0 + 0.13);

  // ---- the scuff: filtered noise, very short and quiet ----
  const src = ctx.createBufferSource();
  src.buffer = audio.noise;
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = 1400;
  bp.Q.value = 0.9;
  const nGain = ctx.createGain();
  nGain.gain.setValueAtTime(vol * 0.35, t0);
  nGain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.07);
  src.connect(bp).connect(nGain).connect(audio.master);
  src.start(t0);
  src.stop(t0 + 0.09);
}

/* ============================================================================
   9. INPUT  -  keyboard. We store which keys are down, and read them each frame.
   ============================================================================ */
const keys = new Set();
const MOVE_CODES = ['KeyW', 'KeyA', 'KeyS', 'KeyD',
                    'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight',
                    'ShiftLeft', 'ShiftRight'];   // shift is the run key

window.addEventListener('keydown', (e) => {
  if (e.code === 'KeyR') { resetScene(); return; }
  if (e.code === 'KeyT') { startLaser(); return; }      // hold T: the beams stay on
  if (e.code === 'KeyY') { toggleTeamCard(); return; }
  if (e.code === 'Digit1') { toggleShow('dance'); return; }
  if (e.code === 'Digit2') { toggleShow('sing'); return; }
  if (MOVE_CODES.includes(e.code)) {
    keys.add(e.code);
    e.preventDefault();          // stop the arrow keys from scrolling the page
  }
});
window.addEventListener('keyup', (e) => {
  keys.delete(e.code);
  if (e.code === 'KeyT') stopLaser();
});
window.addEventListener('blur', () => keys.clear());

// Which way the keys push the robot, as a unit vector on the ground plane.
// World axes: +X is right, -Z is away from the camera at the start.
function readInput() {
  let x = 0, z = 0;
  if (keys.has('KeyW') || keys.has('ArrowUp'))    z -= 1;
  if (keys.has('KeyS') || keys.has('ArrowDown'))  z += 1;
  if (keys.has('KeyA') || keys.has('ArrowLeft'))  x -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) x += 1;

  const len = Math.hypot(x, z);
  if (len > 0) { x /= len; z /= len; }   // normalise, so diagonals are not faster
  return { x, z, len: len > 0 ? 1 : 0 };
}

/* ============================================================================
   10. CAMERA ORBIT  -  a small orbit controller written by hand so the project
   has no extra files to load. Drag to orbit, wheel to zoom, it eases to a stop.
   ============================================================================ */
const orbit = {
  target: new THREE.Vector3(0, 1.15, 0),   // what the camera looks at
  azimuth: 0.55,                            // horizontal angle, radians
  polar: 1.12,                              // vertical angle, radians (0 = straight down)
  radius: 4.2,
  // the "smooth" copies that actually drive the camera
  sAzimuth: 0.55, sPolar: 1.12, sRadius: 4.2,
  dragging: false, lastX: 0, lastY: 0
};

renderer.domElement.addEventListener('pointerdown', (e) => {
  orbit.dragging = true;
  orbit.lastX = e.clientX;
  orbit.lastY = e.clientY;
  renderer.domElement.setPointerCapture(e.pointerId);
  renderer.domElement.style.cursor = 'grabbing';
});
renderer.domElement.addEventListener('pointermove', (e) => {
  if (!orbit.dragging) return;
  orbit.azimuth -= (e.clientX - orbit.lastX) * 0.007;
  orbit.polar   -= (e.clientY - orbit.lastY) * 0.006;
  orbit.polar = Math.max(0.22, Math.min(1.46, orbit.polar));  // do not go under the floor
  orbit.lastX = e.clientX;
  orbit.lastY = e.clientY;
});
window.addEventListener('pointerup', () => {
  orbit.dragging = false;
  renderer.domElement.style.cursor = 'grab';
});
renderer.domElement.addEventListener('wheel', (e) => {
  orbit.radius = Math.max(3.0, Math.min(13.0, orbit.radius + e.deltaY * 0.0035));
  e.preventDefault();
}, { passive: false });
renderer.domElement.style.cursor = 'grab';

// Rebuild the camera position from (target, radius, azimuth, polar).
function updateCamera(dt) {
  // ease the stored angles towards the ones the user asked for
  const k = 1 - Math.exp(-12 * dt);
  orbit.sAzimuth += (orbit.azimuth - orbit.sAzimuth) * k;
  orbit.sPolar   += (orbit.polar   - orbit.sPolar)   * k;
  orbit.sRadius  += (orbit.radius  - orbit.sRadius)  * k;

  // the camera also drifts to follow the robot, so it never walks out of frame
  const follow = 1 - Math.exp(-3.2 * dt);
  orbit.target.x += (robot.root.position.x - orbit.target.x) * follow;
  orbit.target.z += (robot.root.position.z - orbit.target.z) * follow;
  orbit.target.y += ((robot.root.position.y + 1.15) - orbit.target.y) * follow;

  const sp = Math.sin(orbit.sPolar), cp = Math.cos(orbit.sPolar);
  camera.position.set(
    orbit.target.x + orbit.sRadius * sp * Math.sin(orbit.sAzimuth),
    orbit.target.y + orbit.sRadius * cp,
    orbit.target.z + orbit.sRadius * sp * Math.cos(orbit.sAzimuth)
  );

  // a little handheld drift, so the camera never feels bolted to a rail
  const t = state.time;
  const dx = Math.sin(t * 0.37) * 0.030 + Math.sin(t * 0.93) * 0.011;
  const dy = Math.cos(t * 0.29) * 0.024 + Math.sin(t * 1.17) * 0.009;
  camera.position.x += dx;
  camera.position.y += dy;
  camera.lookAt(orbit.target.x + dx * 0.5, orbit.target.y + dy * 0.5, orbit.target.z);
}

/* ============================================================================
   11. MOTION STATE
   ============================================================================ */
const state = {
  stepHalf: 0,              // which half of the stride we are in (for the footsteps)
  velocity: new THREE.Vector2(0, 0),   // (x, z) metres per second
  yaw: 0,                              // where the robot faces, radians
  phase: 0,                            // how far through the walk cycle we are
  amp: 0,                              // 0 = standing still, 1 = full walk
  time: 0
};

function resetScene() {
  robot.root.position.set(0, 0, 0);
  state.velocity.set(0, 0);
  state.yaw = 0;
  state.phase = 0;
  state.amp = 0;
  orbit.azimuth = 0.55;
  orbit.polar = 1.12;
  orbit.radius = 4.2;
  orbit.target.set(0, 1.15, 0);
}

/* ============================================================================
   12. THE WALK CYCLE AND THE IDLE POSE
   This is where every ROTATION of the joints happens.
   ============================================================================ */
function animateWalk(dt) {
  const amp = state.amp;      // 0..1, how strongly the walk is applied
  const s = Math.sin(state.phase);
  const c = Math.cos(state.phase);

  // ---- legs ----------------------------------------------------------------
  // The hip swings the whole leg about its local X axis. +X rotation swings the
  // foot backwards, -X forwards, so the two legs use opposite phase.
  const swing = 0.62 * amp;
  robot.legL.hip.rotation.x =  s * swing;
  robot.legR.hip.rotation.x = -s * swing;

  // The knee only bends one way (backwards). It bends most while the leg is
  // lifting off and passing under the body, which is when c is negative.
  const bendL = Math.max(0, -c) * 1.05 * amp + 0.06;
  const bendR = Math.max(0,  c) * 1.05 * amp + 0.06;
  robot.legL.knee.rotation.x = bendL;
  robot.legR.knee.rotation.x = bendR;

  // The ankle cancels most of the hip + knee rotation, so the foot stays flat
  // on the ground instead of pointing at the sky.
  robot.legL.ankle.rotation.x = -(robot.legL.hip.rotation.x + bendL) * 0.85;
  robot.legR.ankle.rotation.x = -(robot.legR.hip.rotation.x + bendR) * 0.85;

  // ---- arms: they swing opposite to the legs, from the shoulder ------------
  robot.armL.shoulder.rotation.x = -s * 0.48 * amp;
  robot.armR.shoulder.rotation.x =  s * 0.48 * amp;
  robot.armL.shoulder.rotation.z = -0.10 - 0.03 * amp;   // held slightly away from the body
  robot.armR.shoulder.rotation.z =  0.10 + 0.03 * amp;

  // the elbows stay a little bent, and bend more on the forward swing
  robot.armL.elbow.rotation.x = -(0.22 + Math.max(0, -s) * 0.42 * amp);
  robot.armR.elbow.rotation.x = -(0.22 + Math.max(0,  s) * 0.42 * amp);

  // ---- body: the hips bob twice per stride, the torso counter-rotates ------
  robot.hips.position.y = CONFIG.hipHeight + Math.abs(s) * 0.035 * amp;
  robot.torso.rotation.y = s * 0.09 * amp;     // shoulders twist against the hips
  robot.torso.rotation.z = c * 0.03 * amp;     // a slight side-to-side roll
  robot.torso.rotation.x = 0.05 * amp;         // lean forward a touch when walking
}

function animateIdle(dt) {
  // A slow breathing motion so the robot is never completely frozen.
  const t = state.time;
  const idle = 1 - state.amp;                  // fade the idle pose out while walking

  robot.hips.position.y = CONFIG.hipHeight + Math.sin(t * 1.7) * 0.012 * idle;
  robot.torso.rotation.x = -0.015 * idle + Math.sin(t * 1.7) * 0.012 * idle;
  robot.torso.rotation.y *= (1 - idle);        // walk twist fades away when stopping
  robot.torso.rotation.z *= (1 - idle);

  robot.head.rotation.y = Math.sin(t * 0.65) * 0.22 * idle;
  robot.head.rotation.x = Math.sin(t * 0.9 + 1.2) * 0.05 * idle;

  robot.armL.shoulder.rotation.z = -0.10 - 0.012 * Math.sin(t * 1.7) * idle;
  robot.armR.shoulder.rotation.z =  0.10 + 0.012 * Math.sin(t * 1.7) * idle;

  // the chest core pulses gently
  robot.core.material.emissiveIntensity = 0.35 + 0.25 * Math.sin(t * 2.1);

  // the mouth grille stays shut in this build
  robot.mouth.scale.set(1.5, 1.0, 0.8);
}

/* ============================================================================
   13. UPDATE  -  one frame of the simulation
   The order matters: move the root, turn the root, work out how strongly the
   walk cycle should play, pose the joints, then let a performance overwrite the
   pose if one is running.
   ============================================================================ */
function update(dt, input) {
  state.time += dt;

  // while performing, the character stays on the stage, so the keys do not move
  // it. The city is the exception: there, walking is the whole point.
  if (show.mode === 'dance') input = { x: 0, z: 0, len: 0 };

  // ---- 1) ROOT TRANSLATION: turn the keys into a velocity, then move ------
  // Holding Shift runs: the same keys, 2.5x the speed, and a quicker stride so
  // the legs and the footsteps keep up with it.
  const running = keys.has('ShiftLeft') || keys.has('ShiftRight');
  const speedMul = running ? CONFIG.runSpeed : 1;
  const wantedX = input.x * CONFIG.walkSpeed * speedMul;
  const wantedZ = input.z * CONFIG.walkSpeed * speedMul;
  const k = 1 - Math.exp(-CONFIG.accel * dt);       // frame-rate independent easing
  state.velocity.x += (wantedX - state.velocity.x) * k;
  state.velocity.y += (wantedZ - state.velocity.y) * k;

  robot.root.position.x += state.velocity.x * dt;
  robot.root.position.z += state.velocity.y * dt;

  const lim = CONFIG.arena;
  robot.root.position.x = Math.max(-lim, Math.min(lim, robot.root.position.x));
  robot.root.position.z = Math.max(-lim, Math.min(lim, robot.root.position.z));

  // ---- 2) ROOT ROTATION: face the direction of travel --------------------
  const speed = state.velocity.length();
  if (speed > 0.12) {
    const wantedYaw = Math.atan2(state.velocity.x, state.velocity.y);   // +Z is "forward"
    let diff = wantedYaw - state.yaw;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));                  // shortest way round
    state.yaw += diff * (1 - Math.exp(-CONFIG.turnSpeed * dt));
    robot.root.rotation.y = state.yaw;
  }

  // ---- 3) how strong is the walk cycle right now? ------------------------
  const targetAmp = Math.min(1, speed / CONFIG.walkSpeed);
  state.amp += (targetAmp - state.amp) * (1 - Math.exp(-8 * dt));
  // the stride speeds up with the run, so the legs and the footsteps quicken
  const strideMul = 1 + (running ? 0.7 : 0) * state.amp;
  state.phase += CONFIG.stride * state.amp * strideMul * dt;
  if (state.phase > Math.PI * 2) state.phase -= Math.PI * 2;

  // The legs pass each other twice per stride, so a foot lands at phase 0 and
  // again at phase PI. Watch for the crossing and play one step each time.
  const half = state.phase > Math.PI ? 1 : 0;
  if (half !== state.stepHalf) {
    state.stepHalf = half;
    if (state.amp > 0.22) footstep(state.amp);
  }

  // ---- 4) joint rotations: idle, walk, and then the performance ----------
  animateIdle(dt);
  animateWalk(dt);
  updateShow(dt);

  // ---- 5) the soft contact shadow under the feet -------------------------
  contactShadow.position.set(
    robot.root.position.x,
    robot.root.position.y + 0.012,
    robot.root.position.z
  );

  // ---- 6) slide the key light along with the character -------------------
  // The light and the point it looks at move together, so the light direction
  // never changes; only the shadow box follows the character.
  keyLight.position.set(robot.root.position.x + 5.5, 9.0, robot.root.position.z + 6.5);
  keyLight.target.position.set(robot.root.position.x, 0, robot.root.position.z);
  keyLight.target.updateMatrixWorld();

  // ---- 7) the laser beam, if one is in flight ----------------------------
  updateLaser(dt);

  // ---- 8) camera and on-screen readout -----------------------------------
  updateCamera(dt);
  updateHud(speed);
}
/* ============================================================================
   13b. THE SOLO ROOM  -  the plain room key 1 dances in
   No stage, no crowd, no spotlights: a neutral floor and a seamless backdrop,
   so the only thing in frame is the dancer. One soft fill light keeps her face
   readable without the stage rig.
   ============================================================================ */
const solo = (function buildSoloRoom() {
  const group = new THREE.Group();
  group.visible = false;
  scene.add(group);

  // a plain floor, no colour of its own. It does not receive shadows: with the
  // stage shadow map switched off there is nothing to cast one, and leaving it
  // on only paints stripes across the room.
  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(8.5, 64),
    new THREE.MeshStandardMaterial({ color: 0xcfd2d4, roughness: 0.9, metalness: 0.0 })
  );
  floor.rotation.x = -Math.PI / 2;
  group.add(floor);

  // the backdrop is a full cylinder seen from the inside, so the wall curves
  // into the floor and there is no corner, no horizon and no gap to the sky
  const backdrop = new THREE.Mesh(
    new THREE.CylinderGeometry(8.5, 8.5, 12, 64, 1, true),
    new THREE.MeshStandardMaterial({ color: 0xd2d5d7, roughness: 1.0, side: THREE.BackSide })
  );
  backdrop.position.y = 6;
  group.add(backdrop);

  // a ceiling, so the room closes over her head
  const ceiling = new THREE.Mesh(
    new THREE.CircleGeometry(8.5, 48),
    new THREE.MeshStandardMaterial({ color: 0xbfc3c6, roughness: 1.0, side: THREE.BackSide })
  );
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = 11.9;
  group.add(ceiling);

  // two soft lights: one from the camera side so her face reads, one from behind
  const fill = new THREE.DirectionalLight(0xeaf1ff, 1.15);
  fill.position.set(4, 6, 7);
  group.add(fill);
  const rim = new THREE.DirectionalLight(0xdfe8ff, 0.5);
  rim.position.set(-5, 4, -6);
  group.add(rim);

  return { group };
})();


/* ============================================================================
   14. HUD  -  the numbers and the keypad lights on the page
   ============================================================================ */
const hud = {
  pos:   document.getElementById('v-pos'),
  head:  document.getElementById('v-head'),
  arrow: document.getElementById('v-arrow'),
  speed: document.getElementById('v-speed'),
  state: document.getElementById('v-state'),
  keys:  Array.from(document.querySelectorAll('.key[data-key]'))
};

const COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

function updateHud(speed) {
  const x = robot.root.position.x, z = robot.root.position.z;
  hud.pos.textContent = `${x >= 0 ? ' ' : ''}${x.toFixed(2)} , ${z >= 0 ? ' ' : ''}${z.toFixed(2)}`;

  // compass bearing of the facing direction: 0 = north (-Z), 90 = east (+X)
  // the robot looks along (sin yaw, cos yaw) in the (x, z) plane
  const bearing = (Math.atan2(Math.sin(state.yaw), -Math.cos(state.yaw)) * 180 / Math.PI + 360) % 360;
  hud.head.textContent = `${String(Math.round(bearing)).padStart(3, '0')}\u00B0 ${COMPASS[Math.round(bearing / 45) % 8]}`;
  hud.arrow.style.transform = `rotate(${bearing}deg)`;

  hud.speed.textContent = `${speed.toFixed(2)} m/s`;
  hud.state.textContent = show.mode === 'dance' ? 'dancing'
    : show.mode === 'sing' ? 'singing'
    : (speed > CONFIG.walkSpeed * 1.6 ? 'running'
      : speed > 0.12 ? 'walking' : 'idle');

  hud.keys.forEach((el) => el.classList.toggle('on', keys.has(el.dataset.key)));
}

/* ============================================================================
   15. THE LASER  -  what the T key and the Laser button do
   The beams are ordinary meshes that are CHILDREN OF THE HEAD joint: aim the
   head and the beams follow, which is the same hierarchy idea as the arms.
   They come out of both eyes and keep firing for as long as T is held; when the
   key is released they fade out. There is no speech in this build.
   ============================================================================ */
const speakButton = document.getElementById('speak');       // the button on the page
const laser = { on: false, held: false, t: 0, duration: 0.55 };

// Press the button or hold T: the beams come out of both eyes.
// There is no speech in this build: T is the laser only.
function startLaser() {
  laser.held = true;
  laser.soundAt = 0;          // fire the first pew straight away
  fireLaser();
  laserZap();
}
function stopLaser() {
  laser.held = false;
  laser.t = 0;                 // let the beams fade out from full length
}

function fireLaser() {
  laser.on = true;
  laser.t = 0;
  robot.laser.visible = true;
}

// One frame of the beam: it shoots out, flickers, then fades away.
function updateLaser(dt) {
  // Held down (T or the button): the beams stay on, full length, with a small
  // flicker so they look like energy rather than a painted cone.
  if (laser.held) {
    laser.on = true;
    robot.laser.visible = true;

    // one zap every 150 ms: pew ... pew ... pew while the key is down
    laser.soundAt = (laser.soundAt || 0) + dt;
    if (laser.soundAt >= 0.15) {
      laser.soundAt = 0;
      laserZap();
    }
    const length = 7 * (0.95 + Math.random() * 0.05);
    robot.laserBeams.forEach(({ beam, glow, flash }) => {
      beam.scale.y = length; beam.position.z = length / 2;
      glow.scale.y = length; glow.position.z = length / 2;
      flash.scale.setScalar(1 + Math.random() * 0.08);
    });
    laserMatOpacity(1);
    return;
  }

  if (!laser.on) return;
  laser.t += dt;

  const p = laser.t / laser.duration;              // 0 -> 1 over the life of the shot
  if (p >= 1) {
    laser.on = false;
    robot.laser.visible = false;
    return;
  }

  const grow = Math.min(1, laser.t / 0.07);        // it reaches full length almost at once
  const flicker = 0.85 + Math.random() * 0.15;     // a little energy noise
  const length = 7 * grow * flicker;
  const fade = 1 - p * p;                          // fade out towards the end
  const flashScale = 1 + Math.sin(p * Math.PI) * 0.7;

  // both eyes fire together, with the same length, flicker and fade
  robot.laserBeams.forEach(({ beam, glow, flash }) => {
    // the beam geometry is 1 unit long, so scaling its Y scales its length
    beam.scale.y = length;
    beam.position.z = length / 2;
    glow.scale.y = length;
    glow.position.z = length / 2;
    flash.scale.setScalar(flashScale);
  });
  laserMatOpacity(fade);
}

// the two beams share their materials, so one call fades both
function laserMatOpacity(fade) {
  const first = robot.laserBeams[0];
  first.beam.material.opacity = 0.95 * fade;
  first.glow.material.opacity = 0.30 * fade;
}

// pointerdown / pointerup, so the beams stay on while the button is pressed
speakButton.addEventListener('pointerdown', (e) => { e.preventDefault(); startLaser(); });
speakButton.addEventListener('pointerup',   () => stopLaser());
speakButton.addEventListener('pointerleave', () => stopLaser());

/* ============================================================================
   16. THE PERFORMANCES  -  what buttons 1 and 2 do
   Button 1: the dancer, on the dance track. Button 2: the singer, on the 55
   second concert track. Each track stops by itself at its own end, and the
   show ends with it: the music stops, the routine stops, the stage goes away.

   The routines are not loops of joint rotations. Each one is a list of poses,
   and the code blends from one pose to the next over a musical phrase, with an
   accent on every beat. That is why it reads as choreography: the weight moves
   between the feet, the hips lead and the shoulders follow, and the hair and
   the skirt keep moving after the body has changed direction.
   ============================================================================ */
const songDance = document.getElementById('song');
const songSing  = document.getElementById('song-sing');
const danceBtn  = document.getElementById('dance');
const singBtn   = document.getElementById('sing');

const TRACKS = {
  dance: { el: songDance, length: 29.00, bpm: 98 },
  sing:  { el: songSing,  length: 54.98, bpm: 96  }
};

// The length of each show is read from the audio file itself, so dropping a
// different song into the folder needs no code change: the show ends when the
// song ends, whatever its length is.
Object.keys(TRACKS).forEach((k) => {
  const el = TRACKS[k].el;
  if (!el) return;
  const syncLength = () => {
    if (isFinite(el.duration) && el.duration > 1) TRACKS[k].length = el.duration;
  };
  el.addEventListener('loadedmetadata', syncLength);
  el.addEventListener('durationchange', syncLength);
  syncLength();
});

const show = { mode: null, time: 0, baseYaw: 0, spin: 0 };

// the two buttons on the page do the same thing as keys 1 and 2
danceBtn.addEventListener('click', () => toggleShow('dance'));
singBtn.addEventListener('click', () => toggleShow('sing'));

/* ---- a pose: every joint value the routines are allowed to touch ---------- */
function pose(o) {
  return Object.assign({
    hipX: 0, hipY: 0, hipZ: 0, hipRotX: 0, hipRotY: 0, hipRotZ: 0,
    torsoX: 0, torsoZ: 0,
    spineX: 0, spineY: 0, spineZ: 0,
    neckX: 0, neckY: 0,
    headX: 0, headY: 0, headZ: 0,
    shLX: 0, shLY: 0, shLZ: -0.10, shRX: 0, shRY: 0, shRZ: 0.10,
    elLX: -0.22, elRX: -0.22,
    legLX: 0, legLZ: 0, kneeL: 0.06, ankleL: 0,
    legRX: 0, legRZ: 0, kneeR: 0.06, ankleR: 0
  }, o);
}

function blendPose(a, b, u) {
  const out = {};
  for (const k in a) out[k] = a[k] + (b[k] - a[k]) * u;
  return out;
}

function applyPose(p) {
  robot.hips.position.set(p.hipX, CONFIG.hipHeight + p.hipY, p.hipZ);
  robot.hips.rotation.set(p.hipRotX, p.hipRotY, p.hipRotZ);

  // the torso is its own control: it can slide and turn against the hips, which
  // is what lets the waist move while the chest stays where it is
  const t = robot.torso;
  if (t.userData.baseX === undefined) {
    t.userData.baseX = t.position.x;
    t.userData.baseZ = t.position.z;
  }
  t.position.x = t.userData.baseX + (p.torsoX || 0);
  t.position.z = t.userData.baseZ + (p.torsoZ || 0);
  t.rotation.set(p.spineX, p.spineY, p.spineZ);
  robot.neck.rotation.set(p.neckX, p.neckY, 0);
  robot.head.rotation.set(p.headX, p.headY, p.headZ);

  robot.armL.shoulder.rotation.set(p.shLX, p.shLY, p.shLZ);
  robot.armR.shoulder.rotation.set(p.shRX, p.shRY, p.shRZ);
  robot.armL.elbow.rotation.x = p.elLX;
  robot.armR.elbow.rotation.x = p.elRX;

  robot.legL.hip.rotation.set(p.legLX, 0, p.legLZ);
  robot.legR.hip.rotation.set(p.legRX, 0, p.legRZ);
  robot.legL.knee.rotation.x = p.kneeL;
  robot.legR.knee.rotation.x = p.kneeR;
  robot.legL.ankle.rotation.x = p.ankleL - (p.legLX + p.kneeL) * 0.55;
  robot.legR.ankle.rotation.x = p.ankleR - (p.legRX + p.kneeR) * 0.55;
}

/* ---- the dancer's poses ------------------------------------------------
   Each one is a still frame of a real routine: weight on one leg, rib cage
   shifted the other way, arms in a different line. ------------------------ */
const DANCER_POSES = [
  // Modelled on the Mixamo clip Zeyad sent: the arms are open most of the
  // time and travel in wide arcs, the weight moves from foot to foot, and the
  // body never stops between two poses.

  // 0 - ready: weight on the right foot, arms open and low, palms turned out
  pose({ hipX: 0.05, hipRotZ: -0.07, hipRotY: 0.08, spineZ: 0.04, spineY: -0.08,
         shLZ: -0.75, shLX: -0.10, elLX: -0.35, shRZ: 0.70, shRX: -0.10, elRX: -0.35,
         legLX: 0.06, kneeL: 0.20, kneeR: 0.14, headY: -0.06 }),

  // 1 - both arms open wide, chest open, a small step of the weight to the left
  pose({ hipX: -0.04, hipRotZ: 0.08, spineZ: -0.05, spineX: -0.06,
         shLZ: -1.45, shLX: 0.05, elLX: -0.22, shRZ: 1.40, shRX: 0.05, elRX: -0.22,
         kneeL: 0.16, kneeR: 0.18, headX: -0.05 }),

  // 2 - both arms up in a wide V, chin up
  pose({ hipX: 0.0, hipRotZ: 0.0, spineX: -0.10,
         shLZ: -2.15, shLX: -0.20, elLX: -0.30, shRZ: 2.10, shRX: -0.20, elRX: -0.30,
         kneeL: 0.14, kneeR: 0.14, headX: -0.12 }),

  // 3 - right arm up and out, left arm open low, the head turns with the arm
  pose({ hipX: -0.05, hipRotZ: 0.10, hipRotY: -0.10, spineZ: -0.06, spineY: 0.12,
         shRZ: 1.95, shRX: -0.25, elRX: -0.55, shLZ: -0.95, shLX: 0.05, elLX: -0.25,
         kneeR: 0.20, kneeL: 0.12, headY: 0.14 }),

  // 4 - both hands drawn in towards the chest, elbows wide
  pose({ hipY: -0.01, spineX: -0.03,
         shLZ: -1.25, shLX: -0.45, elLX: -1.75, shRZ: 1.20, shRX: -0.45, elRX: -1.75,
         kneeL: 0.18, kneeR: 0.18, headX: 0.03 }),

  // 5 - arms open high and wide, the chest lifted, hips forward
  pose({ hipX: 0.06, hipRotZ: -0.08, spineX: -0.10,
         shLZ: -1.70, shLX: 0.10, elLX: -0.18, shRZ: 1.65, shRX: 0.10, elRX: -0.18,
         kneeL: 0.14, kneeR: 0.14, headX: -0.10 }),

  // 6 - a gentle sway to the left: the hips travel, the chest stays over them
  pose({ hipX: -0.05, hipRotZ: 0.09, hipRotY: -0.04, spineZ: 0.02, spineY: 0.06,
         shLZ: -1.15, shLX: -0.30, elLX: -0.55, shRZ: 0.55, shRX: -0.30, elRX: -0.60,
         legLX: -0.05, kneeL: 0.18, kneeR: 0.20, headY: 0.12, headZ: -0.03 }),

  // 7 - the same sway mirrored
  pose({ hipX: 0.05, hipRotZ: -0.09, hipRotY: 0.04, spineZ: -0.02, spineY: -0.06,
         shRZ: 1.15, shRX: -0.30, elRX: -0.55, shLZ: -0.55, shLX: -0.30, elLX: -0.60,
         legRX: 0.05, kneeR: 0.18, kneeL: 0.20, headY: -0.12, headZ: 0.03 }),

  // 8 - arms crossed above the head, a slow body roll underneath
  pose({ hipX: 0.02, spineX: 0.04, spineZ: 0.03,
         shLZ: -2.00, shLX: -0.60, elLX: -1.40, shRZ: 2.00, shRX: 0.60, elRX: -1.40,
         kneeL: 0.18, kneeR: 0.18, headX: 0.05 }),

  // 9 - finish: both arms open wide and high, weight settled, chin up
  pose({ hipY: 0.0, hipRotY: 0.06, spineX: -0.12,
         shLZ: -2.05, shLX: -0.10, elLX: -0.22, shRZ: 2.00, shRX: -0.10, elRX: -0.22,
         legLX: 0.05, kneeL: 0.16, kneeR: 0.12, headX: -0.12 }),

  // 10 - the pirouette: up on the right foot, the left leg folded behind the
  // knee, both hands held on the waist (one on each side, elbows out) and the
  // whole body turning on the spot. The arms here are the same shape as pose
  // 11, so the hands stay on the waist all the way round the turn.
  pose({ hipY: 0.05, hipRotY: 0.0, spineX: -0.03, spineZ: 0.0,
         shLZ: -0.41, shLY: 0.42, shLX: 0.95, elLX: -1.55,
         shRZ: 0.41, shRY: -0.42, shRX: 0.95, elRX: -1.55,
         legRX: -0.02, kneeR: 0.04, legLX: -0.52, legLZ: 0.26, kneeL: 1.80, ankleL: 0.40,
         headY: 0.0, headX: -0.04 }),

  // 11 - both hands on the waist, one on each side, elbows out: the shape she
  // takes just before she turns
  pose({ hipY: 0.0, spineX: -0.02, spineZ: 0.0,
         shLZ: -0.41, shLY: 0.42, shLX: 0.95, elLX: -1.55,
         shRZ: 0.41, shRY: -0.42, shRX: 0.95, elRX: -1.55,
         kneeL: 0.15, kneeR: 0.15, headX: -0.03 })
];

// the order the poses are danced in: ready, wide, up, one arm, hands in,
// high, left sway, right sway, wide again, hands on the waist, then the turn
// held over TWO phrases (10, 10) so she has the time to go round twice,
// crossed, finish
const DANCER_ROUTINE = [0, 1, 2, 3, 4, 5, 6, 7, 5, 11, 10, 10, 8, 9, 1];

// how many phrases the turn lasts, and how many times she goes round in them
const SPIN_PHRASES = 2;
const SPIN_TURNS = 2;

/* ---- the singer's poses, from the reference clip ------------------------
   He walks the stage, leans out over the crowd, holds the mic to his mouth,
   throws one arm up, and bobs his head on the beat. ---------------------- */
const SINGER_POSES = [
  // 0 - stand with the mic at his chest
  pose({ shRX: -0.55, elRX: -1.30, shRZ: 0.30, shLX: -0.10, shLZ: -0.22, elLX: -0.45 }),

  // 1 - mic to the mouth, singing
  pose({ shRX: -1.32, elRX: -2.24, shRZ: 0.58, shLX: -0.15, shLZ: -0.30, elLX: -0.60,
         spineX: -0.04, headX: 0.06 }),

  // 2 - lean out towards the crowd, free arm back
  pose({ hipZ: 0.10, spineX: 0.22, spineZ: -0.05,
         shRX: -1.25, elRX: -2.10, shRZ: 0.65, shLX: 0.55, shLZ: -0.65, elLX: -0.35,
         legLX: 0.16, legRX: -0.12, kneeR: 0.28, headX: -0.10 }),

  // 3 - free arm thrown up
  pose({ hipZ: 0.02, spineX: 0.06, spineZ: 0.05,
         shRX: -1.20, elRX: -2.05, shRZ: 0.60, shLX: -0.30, shLZ: -2.30, elLX: -0.40,
         headX: -0.16 }),

  // 4 - walking to his left, mic low
  pose({ hipX: -0.10, hipRotY: -0.16, spineY: 0.20,
         shRX: -0.75, elRX: -1.55, shRZ: 0.35, shLX: 0.35, shLZ: -0.35, elLX: -0.55,
         legLX: -0.24, kneeL: 0.16, legRX: 0.22, kneeR: 0.40, headY: 0.10 }),

  // 5 - walking to his right
  pose({ hipX: 0.10, hipRotY: 0.16, spineY: -0.20,
         shRX: -0.75, elRX: -1.55, shRZ: 0.35, shLX: -0.35, shLZ: -0.35, elLX: -0.55,
         legRX: -0.24, kneeR: 0.16, legLX: 0.22, kneeL: 0.40, headY: -0.10 })
];

const SINGER_ROUTINE = [1, 2, 3, 1, 4, 1, 5, 2, 3, 1];

/* ---- secondary motion: the skirt and the hair carry the movement --------- */
function swaySkirt(skirt, t, amount) {
  if (!skirt) return;
  const pos = skirt.geometry.attributes.position;
  const base = skirt.userData.base;
  for (let i = 0; i < pos.count; i++) {
    const bx = base[i * 3], by = base[i * 3 + 1], bz = base[i * 3 + 2];
    const f = clamp((0.030 - by) / 0.380, 0, 1);        // 0 at the waist, 1 at the hem
    const w = f * f * amount;
    pos.setXYZ(i,
      bx + Math.sin(t * 3.1 + f * 2.4) * 0.055 * w,
      by + Math.abs(Math.sin(t * 6.2 + f * 1.6)) * 0.012 * w,
      bz + Math.cos(t * 2.7 + f * 2.0) * 0.050 * w
    );
  }
  pos.needsUpdate = true;
  skirt.geometry.computeVertexNormals();
}

function swayHair(segs, t, amount) {
  if (!segs) return;
  segs.forEach((s, i) => {
    s.rotation.x = Math.sin(t * 2.6 - i * 0.7) * 0.14 * amount + 0.05 * i * amount;
    s.rotation.z = Math.sin(t * 2.1 - i * 0.5) * 0.11 * amount;
  });
}

/* ---- the two routines --------------------------------------------------- */
function animateDance(t) {
  const beatLen = 60 / TRACKS.dance.bpm;
  const beat = t / beatLen;
  // two and a quarter beats to a pose: a small step up from two and a half,
  // still locked to the beat of the song. Change POSE_BEATS to retime the
  // whole routine.
  const POSE_BEATS = 2.25;
  const phrase = Math.floor(beat / POSE_BEATS);
  const local = (beat % POSE_BEATS) / POSE_BEATS;
  const i = phrase % DANCER_ROUTINE.length;
  const a = DANCER_POSES[DANCER_ROUTINE[i]];
  const b = DANCER_POSES[DANCER_ROUTINE[(i + 1) % DANCER_ROUTINE.length]];

  // the pose changes on a cosine curve, so it leaves one pose slowly, passes
  // the middle quickly and arrives slowly. That is what makes the change read
  // as a movement instead of a snap between two shapes.
  const ease = 0.5 - 0.5 * Math.cos(Math.PI * local);
  const p = blendPose(a, b, ease);

  // ---- everything below is a sine wave, so the body is always in motion and
  // never freezes on a pose. This is the smooth, continuous feel of the
  // Mixamo reference clip.
  const s1 = Math.sin(beat * Math.PI);          // one cycle per beat
  const s2 = Math.sin(beat * Math.PI);          // one cycle per beat
  const s4 = Math.sin(beat * Math.PI * 0.5);    // one cycle per two beats

  // the weight travels from one foot to the other, gently. The sideways slide
  // is kept small on purpose: the hips turn and tilt far more than they slide,
  // so the waist joint never opens up.
  p.hipX += 0.012 * s2;
  p.hipRotZ += 0.040 * s2;
  p.hipRotY += 0.050 * s2;
  p.spineY += 0.030 * s2;
  p.headZ += 0.015 * s2;
  p.headY -= 0.030 * s2;

  // the knees stay soft, and one takes the weight while the other lets go
  p.kneeL += 0.10 + 0.05 * s2;
  p.kneeR += 0.10 - 0.05 * s2;
  p.hipY -= 0.012 + 0.008 * Math.sin(beat * Math.PI * 2);

  // the arms trail the body: a slow wave, a little later than the hips, with a
  // second faster wave laid on top of it. Two waves of different length never
  // reach their ends at the same moment, so the hands and elbows are moving at
  // every single frame and never sit still between two poses.
  const w1 = Math.sin(beat * Math.PI * 0.5 - 0.7);
  const w2 = Math.sin(beat * Math.PI * 1.25 + 0.4);
  const w3 = Math.sin(beat * Math.PI * 1.75 - 0.9);
  p.shLZ += 0.10 * w1 + 0.035 * w2;
  p.shRZ -= 0.10 * w1 + 0.035 * Math.sin(beat * Math.PI * 1.25 + 1.2);
  p.shLX += 0.14 * Math.sin(beat * Math.PI * 0.5 - 1.1) + 0.05 * w3;
  p.shRX += 0.14 * Math.sin(beat * Math.PI * 0.5 - 1.1) + 0.05 * Math.sin(beat * Math.PI * 1.75 - 0.4);
  p.elLX -= 0.10 * Math.sin(beat * Math.PI * 0.5 - 1.5) + 0.06 * w2;
  p.elRX -= 0.10 * Math.sin(beat * Math.PI * 0.5 - 1.5) + 0.06 * Math.sin(beat * Math.PI * 1.25 - 0.3);
  // the hands roll a little as well, so the wrists are never frozen
  p.shLY += 0.05 * w3;
  p.shRY -= 0.05 * Math.sin(beat * Math.PI * 1.75 - 1.2);

  // a slow lift of the chest once a bar
  p.spineX -= 0.035 * s4;

  // ---- the waist shake, on its own control -------------------------------
  // The hips flick fast from side to side while the chest stays exactly over
  // the feet: the torso is pushed back the other way and turned back by the
  // same angle, so the shoulders and the head do not lean at all. It comes in
  // waves, so the dance breathes between them.
  // The envelope never drops to zero: it swells and eases, but the shake keeps
  // going for the whole routine instead of stopping between waves.
  const shakeEnv = 0.45 + 0.55 * Math.pow(Math.max(0, Math.sin(beat * Math.PI * 0.34)), 2.0);
  const shake = Math.sin(beat * Math.PI * 1.5) * shakeEnv;
  p.hipX += 0.009 * shake;
  p.hipRotZ += 0.085 * shake;
  p.kneeL += 0.04 * shakeEnv;
  p.kneeR += 0.04 * shakeEnv;

  // ---- the upper body is held upright -----------------------------------
  // Whatever the hips did - the sway, the shake, the turn - the spine gives it
  // back and the chest slides back over the feet. So the waist moves on its
  // own and she never leans as one block.
  // The chest is given back almost all of the hip turn, so she stands upright,
  // and the torso barely slides at all: it rides on the hips instead of pulling
  // away from them. That is what keeps the two halves looking like one body.
  p.spineZ -= p.hipRotZ * 0.95;
  p.torsoX -= p.hipX * 0.15;

  // the pirouette: TWO full turns on the standing leg, hands on the waist. The
  // turn is spread over the two phrases that hold pose 10, so each turn takes
  // its time and can be seen. It starts slowly, turns through the middle and
  // settles, and it finishes exactly where it began, so there is no jump back
  // to the starting angle.
  const spinPhrase = DANCER_ROUTINE.indexOf(10);
  const nPoses = DANCER_ROUTINE.length;
  let spin = 0;
  if (spinPhrase >= 0) {
    const past = ((phrase % nPoses) - spinPhrase + nPoses) % nPoses;
    if (past < SPIN_PHRASES) {
      const u = (past + local) / SPIN_PHRASES;              // 0 to 1 over the turn
      // the turn is finished a little before the end of the second phrase, so
      // her hands are still on her waist when the last degree is turned
      spin = smoothstep(0.06, 0.80, u) * Math.PI * 2 * SPIN_TURNS;
    }
  }
  robot.root.rotation.y = show.baseYaw + spin;

  applyPose(p);

  // the shadow stays under her feet, and spreads a little as she drops
  contactShadow.position.set(robot.root.position.x, 0.014, robot.root.position.z);
  contactShadow.scale.setScalar(1 + Math.max(0, -p.hipY) * 1.6);

  // hair and skirt follow the body, and keep going a moment after it stops
  if (robot.skirt) swaySkirt(robot.skirt, t, 1.0 + 0.25 * s1);
  swayHair(robot.hair.segs, t, 1.0 + 0.20 * s1);
}

function animateSing(t) {
  const beatLen = 60 / TRACKS.sing.bpm;
  const beat = t / beatLen;
  const phrase = Math.floor(beat / 4);
  const local = (beat % 4) / 4;
  const i = phrase % SINGER_ROUTINE.length;
  const a = SINGER_POSES[SINGER_ROUTINE[i]];
  const b = SINGER_POSES[SINGER_ROUTINE[(i + 1) % SINGER_ROUTINE.length]];
  const p = blendPose(a, b, smoothstep(0, 1, local));

  // the head bob and the knee bounce, both on the beat
  const hit = Math.pow(1 - (beat % 1), 2.0);
  p.headX += -0.10 * hit;
  p.kneeL += 0.07 * hit;
  p.kneeR += 0.07 * hit;
  p.hipY -= 0.014 * hit;

  // he looks around the crowd a little, so he is not a statue
  p.headY += Math.sin(t * 0.55) * 0.16;
  p.spineZ += Math.sin(t * 0.4) * 0.02;

  // ---- he is free to roam: the keys move him in any direction, so nothing
  // here pins him to a spot. Only a small weight shift is added. ----
  p.hipX += Math.sin(t * 0.62) * 0.05;

  // ---- and every few seconds he drops into a crouch and comes back up ----
  // ---- "ونزلت لتحت": he goes all the way down to the floor, stays there a
  // moment, and comes back up. The knees fold, the hips drop, the chest goes
  // over the legs, and the mic hand stays up at his mouth the whole way. ----
  const cyc = (t % 12.0) / 12.0;
  const down = (cyc > 0.42 && cyc < 0.78)
    ? Math.sin(((cyc - 0.42) / 0.36) * Math.PI) : 0;
  p.hipY -= 0.78 * down;
  p.kneeL += 2.10 * down;
  p.kneeR += 2.10 * down;
  p.spineX += 0.85 * down;
  p.headX += 0.30 * down;
  p.legLX -= 0.55 * down;
  p.legRX -= 0.55 * down;
  p.shLZ += 0.45 * down;
  p.shRZ -= 0.45 * down;

  // ---- he works the stage: left, right, a step forward to the crowd and
  // back, on a slow cycle that does not fight the crouch ----
  p.hipX += Math.sin(t * 0.42) * 0.10;
  p.spineY += Math.sin(t * 0.42) * 0.14;
  p.legLX += Math.sin(t * 0.42) * 0.12;
  p.legRX -= Math.sin(t * 0.42) * 0.12;

  // ---- leaning out over the crowd on the long notes ----
  const lean = Math.max(0, Math.sin(t * 0.75 - 0.6));
  p.spineX += 0.10 * lean;
  p.hipX += 0.04 * lean;

  robot.root.rotation.y = show.baseYaw;
  applyPose(p);

  // the mic hand: he lifts it towards his mouth on the loud parts
  if (robot.mic) robot.mic.visible = true;

  // his mouth opens and closes with the track. It is deliberately big: a
  // small movement is invisible from the audience.
  const open = Math.abs(Math.sin(t * 9.5)) * (0.55 + 0.45 * Math.abs(Math.sin(t * 1.7)));
  robot.mouth.scale.y = 1 + open * 2.9;
  robot.mouth.scale.z = 0.58 + open * 0.45;
  swayHair(robot.hair.segs, t, 0.25);
}

/* ---- starting and stopping a show --------------------------------------- */
function setStageVisible(on) {
  stage.group.visible = on;
  crowd.group.visible = on;
}

function startShow(mode, playAudio) {
  const track = TRACKS[mode];
  if (!track) return;

  // Key 1 is the dance: no stage change at all. She appears where the robot
  // was standing, in the long black skirt of the reference clip, and dances
  // there on the same floor.
  const soloDance = mode === 'dance';

  // stop whatever was playing first
  Object.keys(TRACKS).forEach((k) => {
    const el = TRACKS[k].el;
    if (el) { try { el.pause(); el.currentTime = 0; } catch (e) {} }
  });

  // swap to the character this button belongs to
  const target = mode === 'dance' ? characters.dancer : characters.singer;
  if (robot !== target) {
    target.root.position.copy(robot.root.position);
    target.root.rotation.copy(robot.root.rotation);
    robot.root.visible = false;
    target.root.visible = true;
    robot = target;
  }

  show.mode = mode;
  show.time = 0;
  if (!soloDance) robot.root.position.set(0, 0, 0);   // she dances in place, where he stood
  state.velocity.set(0, 0);
  state.amp = 0;

  // the performer turns to the audience
  const dx = camera.position.x - robot.root.position.x;
  const dz = camera.position.z - robot.root.position.z;
  state.yaw = Math.atan2(dx, dz);
  robot.root.rotation.y = state.yaw;
  show.baseYaw = state.yaw;

  if (robot.mic) robot.mic.visible = mode === 'sing';

  // the camera steps back to a concert framing: the performer on the stage,
  // the crowd in the foreground between the camera and the stage
  if (soloDance) {
    // a quiet room, so the camera comes in closer
    orbit.radius = 3.7;
    orbit.polar = 1.19;
    orbit.azimuth = 0.22;
  } else {
    orbit.radius = 6.6;
    orbit.polar = 1.32;
    orbit.azimuth = 0.20;
  }
  orbit.target.set(0, 0.46 + 1.05, 0);

  // the dance keeps the same scene he was walking in; the song gets the stage
  setStageVisible(!soloDance);
  solo.group.visible = false;
  setDancerLook(false);   // the long skirt, as in the clip she copies
  contactShadow.visible = true;
  keyLight.castShadow = true;            // she keeps a shadow, so she stands on the floor
  floor.visible = true;                  // the same floor, no scene change
  danceBtn.classList.toggle('on', mode === 'dance');
  singBtn.classList.toggle('on', mode === 'sing');

  if (track.el && playAudio !== false) {
    try { track.el.currentTime = 0; track.el.play().catch(() => {}); } catch (e) {}
  }
}

function stopShow() {
  const wasPlaying = show.mode;
  show.mode = null;
  show.time = 0;

  // the robot is the base state: after a show, it is back on the stage floor
  if (robot !== characters.robot) {
    characters.robot.root.position.copy(robot.root.position);
    characters.robot.root.position.y = 0;
    characters.robot.root.rotation.y = robot.root.rotation.y;
    robot.root.visible = false;
    characters.robot.root.visible = true;
    robot = characters.robot;
    state.yaw = robot.root.rotation.y;
  }
  robot.root.rotation.y = state.yaw;
  if (robot.mic) robot.mic.visible = false;

  // the music stops, the stage goes away, and the character goes back to idle
  Object.keys(TRACKS).forEach((k) => {
    const el = TRACKS[k].el;
    if (el) { try { el.pause(); el.currentTime = 0; } catch (e) {} }
  });
  setStageVisible(false);
  solo.group.visible = false;
  setDancerLook(false);
  keyLight.castShadow = true;
  floor.visible = true;
  orbit.radius = 4.2;
  orbit.polar = 1.12;
  danceBtn.classList.remove('on');
  singBtn.classList.remove('on');
  if (wasPlaying && robot.skirt) swaySkirt(robot.skirt, 0, 0);
}

function toggleShow(mode) {
  if (show.mode === mode) stopShow(); else startShow(mode);
}

/* ---- the dancer's two looks -------------------------------------------
   The long stage skirt for a concert, the short one for the solo room.
   The sequins belong to the long skirt, so they travel with it. */
function setDancerLook(short) {
  const d = characters.dancer;
  if (d.skirt) d.skirt.visible = !short;
  if (d.shortSkirt) d.shortSkirt.visible = short;
  if (d.sequins) d.sequins.forEach((m) => { m.visible = !short; });
  if (robot === d) robot.skirt = short ? d.shortSkirt : d.skirt;
}

// the show ends with the track, with no key press. Both tracks get the same
// treatment, and a safety net covers the case where the browser never fires
// the 'ended' event.
Object.keys(TRACKS).forEach((key) => {
  const el = TRACKS[key].el;
  if (!el) return;
  el.addEventListener('ended', () => { if (show.mode === key) stopShow(); });
});

function updateShow(dt) {
  if (!show.mode) return;

  const track = TRACKS[show.mode];
  show.time += dt;

  // stay on the track's own clock, so the routine never drifts out of the music
  if (track.el && !track.el.paused && track.el.readyState >= 2) show.time = track.el.currentTime;

  if (show.mode === 'dance') animateDance(show.time);
  else animateSing(show.time);

  // the solo dance has no crowd and no stage lights to animate
  if (show.mode !== 'dance') {
    animateCrowd(show.time);
    animateStageLights(show.time, 1.0);
  }

  // safety net: if the ended event never arrives, stop at the length of the track
  if (show.time > track.length + 0.20) stopShow();
}
/* ============================================================================
   17. TEAM PANEL  -  what the Team button shows
   The names are read from CONFIG.team at the top of this file.
   ============================================================================ */
const teamButton = document.getElementById('team');
const teamCard   = document.getElementById('teamcard');
const teamList   = document.getElementById('team-list');
const teamCount  = document.getElementById('team-count');

function buildTeamCard() {
  teamList.innerHTML = '';                        // empty the list, then fill it again
  CONFIG.team.forEach((name, i) => {
    const li   = document.createElement('li');
    const num  = document.createElement('span');
    const text = document.createElement('span');
    num.className = 'num';
    num.textContent = String(i + 1);
    text.className = 'name';
    text.textContent = name;                      // textContent, so a name can never inject HTML
    li.appendChild(num);
    li.appendChild(text);
    teamList.appendChild(li);
  });
  teamCount.textContent = CONFIG.team.length + ' members';
}

function toggleTeamCard(force) {
  const show = (force === undefined) ? !teamCard.classList.contains('show') : force;
  teamCard.classList.toggle('show', show);
  teamButton.classList.toggle('on', show);
}

teamButton.addEventListener('click', () => toggleTeamCard());
window.addEventListener('keydown', (e) => { if (e.code === 'Escape') toggleTeamCard(false); });
buildTeamCard();


/* ============================================================================
   18. POST PROCESSING  -  depth of field, bloom, film grain and a vignette.
   Three.js ships these effects as extra modules; this project cannot load extra
   files, so the whole pipeline is written here by hand: the scene is drawn into
   a render target that also carries a depth texture, a bright pass and two blur
   passes make the bloom, and one last shader puts it all together.
   ============================================================================ */
const FX = (function buildFX() {
  const pr = () => renderer.getPixelRatio();

  const rtScene = new THREE.WebGLRenderTarget(1, 1, {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    type: THREE.HalfFloatType
  });
  rtScene.depthTexture = new THREE.DepthTexture(1, 1);
  rtScene.depthTexture.type = THREE.UnsignedIntType;

  const rtBright = new THREE.WebGLRenderTarget(1, 1, {
    minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
    type: THREE.HalfFloatType, depthBuffer: false
  });
  const rtBlurA = rtBright.clone();
  const rtBlurB = rtBright.clone();

  const quadScene = new THREE.Scene();
  const quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), null);
  quad.frustumCulled = false;
  quadScene.add(quad);

  const VERT = [
    'varying vec2 vUv;',
    'void main() {',
    '  vUv = uv;',
    '  gl_Position = vec4(position.xy, 0.0, 1.0);',
    '}'
  ].join('\n');

  // ---- pass 1: keep only the bright parts of the picture
  const brightMat = new THREE.ShaderMaterial({
    uniforms: { tDiffuse: { value: null }, threshold: { value: 0.78 } },
    vertexShader: VERT,
    fragmentShader: [
      'uniform sampler2D tDiffuse;',
      'uniform float threshold;',
      'varying vec2 vUv;',
      'void main() {',
      '  vec3 c = texture2D(tDiffuse, vUv).rgb;',
      '  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));',
      '  float w = smoothstep(threshold, threshold + 0.55, l);',
      '  gl_FragColor = vec4(c * w, 1.0);',
      '}'
    ].join('\n'),
    depthTest: false, depthWrite: false
  });

  // ---- pass 2: a separable blur, run twice (horizontal, then vertical)
  const blurMat = new THREE.ShaderMaterial({
    uniforms: {
      tDiffuse: { value: null },
      direction: { value: new THREE.Vector2(1, 0) }
    },
    vertexShader: VERT,
    fragmentShader: [
      'uniform sampler2D tDiffuse;',
      'uniform vec2 direction;',
      'varying vec2 vUv;',
      'void main() {',
      '  vec3 sum = texture2D(tDiffuse, vUv).rgb * 0.227027;',
      '  sum += texture2D(tDiffuse, vUv + direction * 1.3846).rgb * 0.316216;',
      '  sum += texture2D(tDiffuse, vUv - direction * 1.3846).rgb * 0.316216;',
      '  sum += texture2D(tDiffuse, vUv + direction * 3.2308).rgb * 0.070270;',
      '  sum += texture2D(tDiffuse, vUv - direction * 3.2308).rgb * 0.070270;',
      '  gl_FragColor = vec4(sum, 1.0);',
      '}'
    ].join('\n'),
    depthTest: false, depthWrite: false
  });

  // ---- pass 3: depth of field + bloom + grain + vignette, all in one
  const finalMat = new THREE.ShaderMaterial({
    uniforms: {
      tDiffuse:  { value: null },
      tDepth:    { value: null },
      tBloom:    { value: null },
      resolution:{ value: new THREE.Vector2(1, 1) },
      near:      { value: 0.1 },
      far:       { value: 200.0 },
      focus:     { value: 6.0 },
      aperture:  { value: 1.1 },
      bloom:     { value: 0.32 },
      grain:     { value: 0.055 },
      time:      { value: 0.0 }
    },
    vertexShader: VERT,
    fragmentShader: [
      'uniform sampler2D tDiffuse;',
      'uniform sampler2D tDepth;',
      'uniform sampler2D tBloom;',
      'uniform vec2 resolution;',
      'uniform float near;',
      'uniform float far;',
      'uniform float focus;',
      'uniform float aperture;',
      'uniform float bloom;',
      'uniform float grain;',
      'uniform float time;',
      'varying vec2 vUv;',
      '',
      'float linearDepth(vec2 uv) {',
      '  float d = texture2D(tDepth, uv).x;',
      '  float z = d * 2.0 - 1.0;',
      '  return (2.0 * near * far) / (far + near - z * (far - near));',
      '}',
      '',
      'void main() {',
      '  vec2 uv = vUv;',
      '  float depth = linearDepth(uv);',
      '  float coc = clamp(abs(depth - focus) / max(focus, 0.001) * aperture * 0.05, 0.0, 1.0);',
      '',
      '  vec3 col = texture2D(tDiffuse, uv).rgb;',
      '  if (coc > 0.02) {',
      '    vec3 sum = col;',
      '    float wsum = 1.0;',
      '    for (int i = 0; i < 14; i++) {',
      '      float fi = float(i);',
      '      float a = fi * 2.3999632;',
      '      float r = sqrt(fi + 0.5) / 3.8 * coc * 0.0042;',
      '      vec2 o = vec2(cos(a), sin(a)) * r;',
      '      sum += texture2D(tDiffuse, uv + o).rgb;',
      '      wsum += 1.0;',
      '    }',
      '    col = sum / wsum;',
      '  }',
      '',
      '  col += texture2D(tBloom, uv).rgb * bloom;',
      '',
      '  float v = smoothstep(1.05, 0.30, length(uv - 0.5));',
      '  col *= mix(0.78, 1.0, v);',
      '',
      '  col = pow(max(col, vec3(0.0)), vec3(1.0 / 2.2));',   // to sRGB for the screen
      '',
      '  float n = fract(sin(dot(uv * resolution + time, vec2(12.9898, 78.233))) * 43758.5453);',
      '  float luma = dot(col, vec3(0.299, 0.587, 0.114));',
      '  col += (n - 0.5) * grain * (1.0 - luma);',            // grain lives in the shadows
      '  gl_FragColor = vec4(col, 1.0);',
      '}'
    ].join('\n'),
    depthTest: false, depthWrite: false,
    toneMapped: false
  });

  let bw = 1, bh = 1;

  function setSize(w, h) {
    const p = pr();
    rtScene.setSize(Math.floor(w * p), Math.floor(h * p));
    bw = Math.max(2, Math.floor(w * p * 0.32));
    bh = Math.max(2, Math.floor(h * p * 0.32));
    rtBright.setSize(bw, bh);
    rtBlurA.setSize(bw, bh);
    rtBlurB.setSize(bw, bh);
    finalMat.uniforms.resolution.value.set(Math.floor(w * p), Math.floor(h * p));
    finalMat.uniforms.near.value = camera.near;
    finalMat.uniforms.far.value = camera.far;
  }

  function render(focusDistance) {
    // 1) the scene, with its depth
    renderer.setRenderTarget(rtScene);
    renderer.clear();
    renderer.render(scene, camera);

    // 2) the bright pass, at a third of the resolution
    quad.material = brightMat;
    brightMat.uniforms.tDiffuse.value = rtScene.texture;
    renderer.setRenderTarget(rtBright);
    renderer.render(quadScene, quadCamera);

    // 3) blur it horizontally, then vertically
    quad.material = blurMat;
    blurMat.uniforms.tDiffuse.value = rtBright.texture;
    blurMat.uniforms.direction.value.set(1 / bw, 0);
    renderer.setRenderTarget(rtBlurA);
    renderer.render(quadScene, quadCamera);

    blurMat.uniforms.tDiffuse.value = rtBlurA.texture;
    blurMat.uniforms.direction.value.set(0, 1 / bh);
    renderer.setRenderTarget(rtBlurB);
    renderer.render(quadScene, quadCamera);

    // 4) put it together on the screen
    quad.material = finalMat;
    finalMat.uniforms.tDiffuse.value = rtScene.texture;
    finalMat.uniforms.tDepth.value = rtScene.depthTexture;
    finalMat.uniforms.tBloom.value = rtBlurB.texture;
    finalMat.uniforms.focus.value = focusDistance;
    finalMat.uniforms.time.value = performance.now() * 0.001;
    renderer.setRenderTarget(null);
    renderer.render(quadScene, quadCamera);
  }

  return { setSize, render, finalMat, rtScene };
})();

// one frame on screen: the post pipeline, focused on the character
function renderFrame() {
  const focus = camera.position.distanceTo(orbit.target);
  FX.render(focus);
}
/* ============================================================================
   19. MAIN LOOP
   ============================================================================ */
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  FX.setSize(window.innerWidth, window.innerHeight);
});
FX.setSize(window.innerWidth, window.innerHeight);

if (!DEMO) {
  // normal use: a real-time loop driven by the keyboard
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);   // clamp, so tab switches do not teleport anyone
    last = now;
    update(dt, readInput());
    renderFrame();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
} else {
  /* ------------------------------------------------------------------------
     DEMO MODE (?demo=1) - used only to record the video.
     The page stops driving itself and waits for demoFrame(n), so every frame is
     computed from an exact time step and the recording is repeatable.
     ------------------------------------------------------------------------ */
  const FPS = 24;
  const WALK = [
    [0.0,  1.4, []],                    // stand still
    [1.4,  3.9, ['KeyD']],              // walk right  (+X)
    [3.9,  6.4, ['KeyW']],              // walk away   (-Z)
    [6.4,  8.6, ['KeyA']],              // walk left   (-X)
    [8.6,  9.7, ['KeyS']]               // walk toward (+Z)
  ];
  // The demo clip, one segment after another: the robot walks, the laser
  // fires, key 1 dances alone, key 3 walks the corniche, key 2 sings.
  const LASER_AT   = 8.4;
  const LASER_END  = 10.4;
  const DANCE_AT   = 11.0;
  const DANCE_END  = 20.0;
  const SING_AT    = 20.5;
  const DEMO_END = 35.0;                // the clip stops here, mid-song

  let laserFired = false, laserOff = false;
  let danceStarted = false, danceEnded = false;
  let singStarted = false;

  function keysAt(t) {
    const seg = WALK.find(([a, b]) => t >= a && t < b);
    return new Set(seg ? seg[2] : []);
  }

  window.demoFrame = function (n, skipRender) {
    const dt = 1 / FPS;
    const t = n * dt;
    const ks = keysAt(t);

    // camera: it circles while the character walks, comes in for the dance,
    // and drifts slowly during the song
    if (t < DANCE_AT) {
      // the arena walk: the camera circles him
      orbit.azimuth = 0.55 + 0.80 * Math.sin((t / DANCE_AT) * Math.PI * 2);
      orbit.polar   = 1.14 + 0.07 * Math.sin((t / DANCE_AT) * Math.PI * 4);
      orbit.radius  = 6.4 + 0.50 * Math.sin((t / DANCE_AT) * Math.PI * 2 + 1.0);
    } else if (t < SING_AT) {
      // the solo room: a slow drift around her
      const d = t - DANCE_AT;
      orbit.azimuth = 0.22 + 0.45 * Math.sin(d * 0.32);
      orbit.polar   = 1.19;
      orbit.radius  = 3.9;
    } else {
      const d = t - SING_AT;
      orbit.azimuth = 0.15 + 0.40 * Math.sin(d * 0.22);
      orbit.polar   = 1.10;
      orbit.radius  = 6.2;
    }
    orbit.sAzimuth = orbit.azimuth;
    orbit.sPolar = orbit.polar;
    orbit.sRadius = orbit.radius;

    keys.clear();
    ks.forEach((c) => keys.add(c));

    if (!laserFired && t >= LASER_AT) { laserFired = true; startLaser(); }
    if (laserFired && !laserOff && t >= LASER_END) { laserOff = true; stopLaser(); }
    if (!danceStarted && t >= DANCE_AT) { danceStarted = true; startShow('dance', false); }
    if (danceStarted && !danceEnded && t >= DANCE_END) { danceEnded = true; stopShow(); }
    if (!singStarted && t >= SING_AT) { singStarted = true; startShow('sing', false); }

    update(dt, readInput());
    if (!skipRender) renderFrame();

    return {
      t: +t.toFixed(3),
      x: +robot.root.position.x.toFixed(3),
      z: +robot.root.position.z.toFixed(3),
      yaw: +state.yaw.toFixed(3),
      speed: +state.velocity.length().toFixed(3),
      show: show.mode,
      keys: Array.from(ks)
    };
  };

  // render a run of frames and hand back their JPEG data URLs
  window.demoBatch = function (start, count, quality) {
    const out = [];
    for (let i = 0; i < count; i++) {
      window.demoFrame(start + i, false);
      out.push(renderer.domElement.toDataURL('image/jpeg', quality || 0.92));
    }
    return out;
  };
}
