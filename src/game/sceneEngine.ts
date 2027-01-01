import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { WasherAudioEngine } from './audio';
import {
  MaskGrid,
  computeFoamPercent,
  createBackdropCanvas,
  createMaskGrid,
  createMudTextureCanvas,
  createPersianCarpetCanvas,
  createSoftBokehPillarCanvas,
  createWaterDropSpriteCanvas,
  createWetPuddleCanvas,
  createWoodTextureCanvas,
  createWoolWeaveCanvas,
  simulateFoamDrip,
  stampFoam,
  stampMask,
} from './carpetTextures';
import {
  ModelAssetBag,
  buildArtisanRugFrame,
  buildArtisanWasherGun,
  buildStageProps,
} from './models';
import {
  CARPET_PRESETS,
  CLEAN_MILESTONES,
  CarpetPreset,
  DEFAULT_FLOW,
  FEED_TAPS_TO_UNLOCK,
  GamePhase,
  NozzleMode,
  SceneMode,
  ToolMode,
  calculateCleanPercentFromDirtSum,
  computeFlowParams,
  computeStars,
  hasReachedVictory,
  interpolateStrokePoints,
  isValidFeedSingleTap,
  pickNextCarpetPresetId,
  updateBestTime,
} from './rules';
import {
  SaveStorageAdapter,
  createSaveAdapter,
  mergeBestTimes,
} from './storage';

export interface HudSnapshot {
  scene: SceneMode;
  phase: GamePhase;
  tool: ToolMode;
  cleanPercent: number;
  foamPercent: number;
  feedTaps: number;
  elapsedSeconds: number;
  stars: 1 | 2 | 3;
  flow: number;
  nozzleMode: NozzleMode;
  highlightDirt: boolean;
  muted: boolean;
  presetId: string;
  presetName: string;
  bestSeconds: number | null;
  isNewRecord: boolean;
  hintText: string;
}

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
}

const MAX_PARTICLES = 280;
const RUG_WIDTH = 2.65;
const RUG_HEIGHT = 3.65;
const RUG_CENTER_Y = 1.62;
const RUG_Z = 0.0;

// Module-level reusable math scratch objects (zero GC in loop)
const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _vC = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _mat4 = new THREE.Matrix4();
const _upY = new THREE.Vector3(0, 1, 0);
const _ndc = new THREE.Vector2();

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class WasherSceneEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private audio = new WasherAudioEngine();
  private isSoftwareGl = detectSoftwareGl();

  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private pmremGenerator!: THREE.PMREMGenerator;
  private resizeObserver: ResizeObserver | null = null;

  // Game state
  private mode: SceneMode;
  private phase: GamePhase = 'playing';
  private tool: ToolMode = 'rinse';
  private flow = DEFAULT_FLOW;
  private muted = false;
  private highlightDirt = false;
  private feedTaps = 0;
  private unlockChimePlayed = false;
  private elapsedSeconds = 0;
  private timerStarted = false;
  private victorySweep = 0;
  private presetIndex = 0;
  private bestTimes: Record<string, number> = {};
  private isNewRecord = false;
  private saveAdapter: SaveStorageAdapter = createSaveAdapter();
  private activeDirtRate = 0;

  // Textures & masks
  private maskGrid: MaskGrid;
  private maskTex!: THREE.DataTexture;
  private carpetTex!: THREE.CanvasTexture;
  private carpetMat!: THREE.ShaderMaterial;
  private carpetMesh!: THREE.Mesh;
  private hitPlane!: THREE.Mesh;
  private fringeMesh!: THREE.InstancedMesh;
  private puddleMesh!: THREE.Mesh;
  private puddleMat!: THREE.MeshBasicMaterial;

  // Washer gun rig
  private gunAnchor!: THREE.Group;
  private gunPivot!: THREE.Group;
  private gunBody!: THREE.Group;
  private gunTrigger!: THREE.Mesh;
  private nozzleTip!: THREE.Object3D;
  private gunTipRingMat!: THREE.MeshStandardMaterial;
  private strapMat: THREE.MeshStandardMaterial | null = null;
  private reachedMilestones = new Set<number>();
  private aimWorldTarget = new THREE.Vector3(0, RUG_CENTER_Y, RUG_Z);
  private smoothedAimTarget = new THREE.Vector3(0, RUG_CENTER_Y, RUG_Z);
  private recoil = 0;
  private trauma = 0;

  // Water jet, fan mist cone & impact halo
  private jetMesh!: THREE.Mesh;
  private jetMat!: THREE.ShaderMaterial;
  private mistMesh!: THREE.Mesh;
  private mistMat!: THREE.ShaderMaterial;
  private impactRing!: THREE.Mesh;
  private impactRingMat!: THREE.MeshBasicMaterial;
  private jetOpacity = 0;
  private burstTimer = 0;

  // Particle ring buffer
  private particlePoints!: THREE.Points;
  private pPos = new Float32Array(MAX_PARTICLES * 3);
  private pVel = new Float32Array(MAX_PARTICLES * 3);
  private pCol = new Float32Array(MAX_PARTICLES * 3);
  private pLife = new Float32Array(MAX_PARTICLES);
  private pMaxLife = new Float32Array(MAX_PARTICLES);
  private pCursor = 0;

  // Input
  private raycaster = new THREE.Raycaster();
  private isPointerDown = false;
  private activePointerId: number | null = null;
  private lastUv: { x: number; y: number } | null = null;
  private lastHitWorld = new THREE.Vector3(0, RUG_CENTER_Y, RUG_Z);
  private pointerDownPos = { x: 0, y: 0 };
  private pointerDownTime = 0;
  private lastFeedTapAt = 0;
  private feedDownHit: { point: THREE.Vector3; uv: THREE.Vector2 } | null = null;
  private hintText = '轻点地毯冲掉污渍（点 3 下解锁详情页）';

  // Timing & pacing
  private frameId = 0;
  private isDisposed = false;
  private lastFrameTime = performance.now();
  private elapsedClock = 0;
  private lastHudPush = 0;
  private lastCleanReported = -1;
  private lastMaskDirty = false;
  private foamDripCooldown = 0;
  private wetDryCooldown = 0;
  private lastVibrate = 0;

  // Disposable geometries / textures cache
  private disposableGeos: THREE.BufferGeometry[] = [];
  private disposableMats: THREE.Material[] = [];
  private disposableTexs: THREE.Texture[] = [];

  constructor(
    container: HTMLElement,
    initialMode: SceneMode,
    callbacks: EngineCallbacks
  ) {
    this.container = container;
    this.mode = initialMode;
    this.callbacks = callbacks;
    this.hintText =
      initialMode === 'feed'
        ? '轻点地毯冲掉污渍（点 3 下解锁详情页）'
        : '按住并拖动冲洗地毯';
    this.maskGrid = createMaskGrid(256, 352);

    this.initThree();
    this.buildStageEnvironment();
    this.buildFrameAndCarpet();
    this.buildWasherGun();
    this.buildWaterJetAndParticles();
    this.bindEvents();
    this.updateCameraFraming();
    this.pushHudSnapshot(true);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Hydrate best records via Douyin cloud storage (or localStorage fallback in local preview)
    void this.hydrateBestTimes();

    // Render frame 0 immediately so first paint never shows a blank background
    this.renderer.render(this.scene, this.camera);
    this.lastFrameTime = performance.now();
    this.scheduleNextTick();
  }

  private async hydrateBestTimes(): Promise<void> {
    try {
      const loaded = await this.saveAdapter.load();
      if (this.isDisposed) return;
      this.bestTimes = mergeBestTimes(this.bestTimes, loaded.bestTimes);
      this.pushHudSnapshot(true);
    } catch {
      // Ignore storage failures in restricted contexts
    }
  }

  private saveBestTime(presetId: string, seconds: number): void {
    const result = updateBestTime(this.bestTimes[presetId], seconds);
    this.isNewRecord = result.isNewRecord;
    this.bestTimes[presetId] = result.bestSeconds;
    void this.saveAdapter.save({
      version: 1,
      bestTimes: this.bestTimes,
      updatedAt: Date.now(),
    });
  }

  private getCurrentPreset(): CarpetPreset {
    return CARPET_PRESETS[this.presetIndex % CARPET_PRESETS.length];
  }

  private initThree(): void {
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.98;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const w = Math.max(1, this.container.clientWidth || window.innerWidth);
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.renderer.setSize(w, h);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = this.mode === 'feed' ? 'pan-y' : 'none';
    this.renderer.domElement.setAttribute('data-testid', 'wash-canvas');

    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#e3d5c3');
    this.scene.fog = new THREE.FogExp2('#dfd0bc', 0.028);

    this.camera = new THREE.PerspectiveCamera(42, w / h, 0.1, 45);
    this.camera.position.set(0, 2.05, 8.2);
    this.camera.lookAt(0, 1.85, 0);

    // Zero-dependency studio PBR environment for soft satin vinyl & glossy wet water sheen
    this.pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    const envTex = this.pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = envTex;
    this.disposableTexs.push(envTex);

    // Cozy diffused pastel clay diorama lighting (soft tactile shadows, balanced daylight)
    const hemi = new THREE.HemisphereLight('#fff5e4', '#b89470', 0.92);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight('#ffecd0', 1.48);
    keyLight.position.set(2.8, 6.2, 5.4);
    if (!this.isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.left = -4.5;
      keyLight.shadow.camera.right = 4.5;
      keyLight.shadow.camera.top = 5.5;
      keyLight.shadow.camera.bottom = -1.5;
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 16;
      keyLight.shadow.bias = -0.0006;
      keyLight.shadow.normalBias = 0.025;
    }
    this.scene.add(keyLight);

    // Soft airy warm-sky rim light separating rounded mint & honey silhouettes cleanly
    const rimLight = new THREE.DirectionalLight('#e8edf2', 0.50);
    rimLight.position.set(-4.2, 4.8, -3.5);
    this.scene.add(rimLight);

    // Gentle peach-cream bounce fill across the foreground gun
    const warmFill = new THREE.PointLight('#ffd2a8', 2.0, 12, 1.5);
    warmFill.position.set(-1.6, 3.8, 3.4);
    this.scene.add(warmFill);

    this.audio.setVolume(computeFlowParams(this.flow).audioVolume);
  }

  private buildStageEnvironment(): void {
    // Deep forest-green warm bokeh stage backdrop
    const backdropCanvas = createBackdropCanvas(512, 512);
    const backdropTex = new THREE.CanvasTexture(backdropCanvas);
    backdropTex.colorSpace = THREE.SRGBColorSpace;
    this.disposableTexs.push(backdropTex);

    const backdropGeo = new THREE.PlaneGeometry(24, 18);
    const backdropMat = new THREE.MeshBasicMaterial({
      map: backdropTex,
      fog: false,
      depthWrite: false,
    });
    const backdrop = new THREE.Mesh(backdropGeo, backdropMat);
    backdrop.position.set(0, 3.8, -6.5);
    this.scene.add(backdrop);
    this.disposableGeos.push(backdropGeo);
    this.disposableMats.push(backdropMat);

    // Warm timber workshop stage floor
    const floorGeo = new THREE.PlaneGeometry(26, 18);
    const woodCanvas = createWoodTextureCanvas(512, 512);
    const floorTex = new THREE.CanvasTexture(woodCanvas);
    floorTex.colorSpace = THREE.SRGBColorSpace;
    floorTex.wrapS = THREE.RepeatWrapping;
    floorTex.wrapT = THREE.RepeatWrapping;
    floorTex.repeat.set(4, 3);
    floorTex.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
    this.disposableTexs.push(floorTex);

    const floorMat = new THREE.MeshStandardMaterial({
      map: floorTex,
      color: '#dfba8b',
      roughness: 0.68,
      metalness: 0.02,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI * 0.5;
    floor.position.set(0, -0.58, -0.8);
    floor.receiveShadow = true;
    this.scene.add(floor);
    this.disposableGeos.push(floorGeo);
    this.disposableMats.push(floorMat);

    // Soft warm cocoa contact shadow beneath the toy rug stand
    const shadowGeo = new THREE.CircleGeometry(2.35, 36);
    const shadowCanvas = document.createElement('canvas');
    shadowCanvas.width = 128;
    shadowCanvas.height = 128;
    const sctx = shadowCanvas.getContext('2d')!;
    const sg = sctx.createRadialGradient(64, 64, 6, 64, 64, 62);
    sg.addColorStop(0, 'rgba(92, 62, 40, 0.42)');
    sg.addColorStop(0.55, 'rgba(92, 62, 40, 0.18)');
    sg.addColorStop(1, 'rgba(92, 62, 40, 0)');
    sctx.fillStyle = sg;
    sctx.fillRect(0, 0, 128, 128);
    const shadowTex = new THREE.CanvasTexture(shadowCanvas);
    this.disposableTexs.push(shadowTex);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
    });
    const shadowDisc = new THREE.Mesh(shadowGeo, shadowMat);
    shadowDisc.rotation.x = -Math.PI * 0.5;
    shadowDisc.scale.set(1.25, 0.45, 1);
    shadowDisc.position.set(0, -0.56, 0.02);
    this.scene.add(shadowDisc);
    this.disposableGeos.push(shadowGeo);
    this.disposableMats.push(shadowMat);

    // Growing wet glistening puddle beneath the rug frame
    const puddleCanvas = createWetPuddleCanvas(256);
    const puddleTex = new THREE.CanvasTexture(puddleCanvas);
    puddleTex.colorSpace = THREE.SRGBColorSpace;
    this.disposableTexs.push(puddleTex);

    const puddleGeo = new THREE.CircleGeometry(1.9, 32);
    this.puddleMat = new THREE.MeshBasicMaterial({
      map: puddleTex,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
    });
    this.puddleMesh = new THREE.Mesh(puddleGeo, this.puddleMat);
    this.puddleMesh.rotation.x = -Math.PI * 0.5;
    this.puddleMesh.scale.set(1.15, 0.52, 1);
    this.puddleMesh.position.set(0, -0.555, 0.58);
    this.scene.add(this.puddleMesh);
    this.disposableGeos.push(puddleGeo);
    this.disposableMats.push(this.puddleMat);

    // Soft-focus shallow-depth-of-field green background pillars (feathered bokeh silhouettes!)
    const softPillarCanvas = createSoftBokehPillarCanvas(256, 512);
    const softPillarTex = new THREE.CanvasTexture(softPillarCanvas);
    softPillarTex.colorSpace = THREE.SRGBColorSpace;
    this.disposableTexs.push(softPillarTex);

    const pillarPlaneGeo = new THREE.PlaneGeometry(1, 1);
    this.disposableGeos.push(pillarPlaneGeo);

    const bokehPillars = [
      { x: -3.55, y: 4.05, z: -3.2, w: 1.55, h: 9.2, op: 0.92 },
      { x: 3.55, y: 4.05, z: -3.2, w: 1.55, h: 9.2, op: 0.92 },
      { x: -5.4, y: 4.45, z: -4.7, w: 2.05, h: 10.0, op: 0.72 },
      { x: 5.4, y: 4.45, z: -4.7, w: 2.05, h: 10.0, op: 0.72 },
      { x: -2.0, y: 4.45, z: -5.3, w: 1.4, h: 10.0, op: 0.48 },
      { x: 2.0, y: 4.45, z: -5.3, w: 1.4, h: 10.0, op: 0.48 },
    ];

    for (const bp of bokehPillars) {
      const mat = new THREE.MeshBasicMaterial({
        map: softPillarTex,
        transparent: true,
        opacity: bp.op,
        depthWrite: false,
      });
      this.disposableMats.push(mat);
      const m = new THREE.Mesh(pillarPlaneGeo, mat);
      m.position.set(bp.x, bp.y, bp.z);
      m.scale.set(bp.w, bp.h, 1);
      this.scene.add(m);
    }

    // Ultra-soft warm pastel studio bokeh glow (NormalBlending prevents clipped white discs)
    const bokehCanvas = document.createElement('canvas');
    bokehCanvas.width = 128;
    bokehCanvas.height = 128;
    const bctx = bokehCanvas.getContext('2d')!;
    const bg = bctx.createRadialGradient(64, 64, 4, 64, 64, 62);
    bg.addColorStop(0, 'rgba(255, 244, 222, 0.55)');
    bg.addColorStop(0.4, 'rgba(255, 228, 192, 0.24)');
    bg.addColorStop(0.75, 'rgba(245, 206, 165, 0.06)');
    bg.addColorStop(1, 'rgba(245, 206, 165, 0)');
    bctx.fillStyle = bg;
    bctx.fillRect(0, 0, 128, 128);
    const bokehTex = new THREE.CanvasTexture(bokehCanvas);
    bokehTex.colorSpace = THREE.SRGBColorSpace;
    this.disposableTexs.push(bokehTex);

    const haloMat = new THREE.SpriteMaterial({
      map: bokehTex,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
      opacity: 0.34,
    });
    this.disposableMats.push(haloMat);

    const lampPositions = [
      [-3.1, 4.75, -2.9, 2.4],
      [3.1, 4.75, -2.9, 2.4],
      [0.0, 5.1, -3.8, 3.8],
    ];
    for (const [lx, ly, lz, sc] of lampPositions) {
      const sprite = new THREE.Sprite(haloMat);
      sprite.position.set(lx, ly, lz);
      sprite.scale.set(sc, sc, 1);
      this.scene.add(sprite);
    }

    const propBag: ModelAssetBag = {
      geometries: this.disposableGeos,
      materials: this.disposableMats,
      textures: this.disposableTexs,
    };
    buildStageProps(this.scene, propBag, this.isSoftwareGl);
  }

  private buildFrameAndCarpet(): void {
    const assetBag: ModelAssetBag = {
      geometries: this.disposableGeos,
      materials: this.disposableMats,
      textures: this.disposableTexs,
    };
    const frameGroup = buildArtisanRugFrame(
      assetBag,
      RUG_WIDTH,
      RUG_HEIGHT,
      RUG_CENTER_Y,
      this.isSoftwareGl
    );
    this.strapMat = (frameGroup.userData.strapMat as THREE.MeshStandardMaterial) ?? null;
    this.scene.add(frameGroup);

    // Back recessed dark board behind rug so zero void ever shows behind edges
    const backGeo = new THREE.PlaneGeometry(RUG_WIDTH + 0.16, RUG_HEIGHT + 0.18);
    const backMat = new THREE.MeshStandardMaterial({
      color: '#20150f',
      roughness: 0.92,
      metalness: 0,
    });
    const backBoard = new THREE.Mesh(backGeo, backMat);
    backBoard.position.set(0, RUG_CENTER_Y, -0.07);
    frameGroup.add(backBoard);
    this.disposableGeos.push(backGeo);
    this.disposableMats.push(backMat);

    // Procedural Persian carpet texture + mud texture + live mask DataTexture
    const carpetCanvas = createPersianCarpetCanvas(this.getCurrentPreset());
    this.carpetTex = new THREE.CanvasTexture(carpetCanvas);
    this.carpetTex.colorSpace = THREE.SRGBColorSpace;
    this.carpetTex.anisotropy = this.renderer.capabilities.getMaxAnisotropy();

    const mudCanvas = createMudTextureCanvas(512, 704);
    const mudTex = new THREE.CanvasTexture(mudCanvas);
    mudTex.colorSpace = THREE.SRGBColorSpace;
    mudTex.anisotropy = this.renderer.capabilities.getMaxAnisotropy();

    this.maskTex = new THREE.DataTexture(
      this.maskGrid.data,
      this.maskGrid.width,
      this.maskGrid.height,
      THREE.RGBAFormat
    );
    this.maskTex.minFilter = THREE.LinearFilter;
    this.maskTex.magFilter = THREE.LinearFilter;
    this.maskTex.wrapS = THREE.ClampToEdgeWrapping;
    this.maskTex.wrapT = THREE.ClampToEdgeWrapping;
    this.maskTex.needsUpdate = true;

    this.disposableTexs.push(this.carpetTex, mudTex, this.maskTex);

    // Tactile wool weave relief texture for micro-normals inside the rug shader
    const weaveCanvas = createWoolWeaveCanvas(256);
    const weaveTex = new THREE.CanvasTexture(weaveCanvas);
    weaveTex.wrapS = THREE.RepeatWrapping;
    weaveTex.wrapT = THREE.RepeatWrapping;
    this.disposableTexs.push(weaveTex);

    // Custom PBR-inspired GLSL ShaderMaterial: wool weave normal, stubborn dark grime,
    // wet clearcoat sheen, frothy frontier, residual dirt highlight & victory golden shimmer
    this.carpetMat = new THREE.ShaderMaterial({
      uniforms: {
        uCarpetTex: { value: this.carpetTex },
        uMudTex: { value: mudTex },
        uMaskTex: { value: this.maskTex },
        uWeaveTex: { value: weaveTex },
        uTime: { value: 0 },
        uVictorySweep: { value: 0 },
        uHighlightDirt: { value: 0 },
        uLightDir: { value: new THREE.Vector3(0.38, 0.72, 0.65).normalize() },
        uRimDir: { value: new THREE.Vector3(-0.65, 0.55, 0.45).normalize() },
      },
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vWorldPos;
        varying vec3 vNormalW;
        uniform float uTime;

        void main() {
          vUv = uv;
          vec3 pos = position;
          // Gentle gravity drape wave strongest toward bottom fringe
          float hang = 1.0 - uv.y;
          float wave = sin(uv.x * 9.5 + 0.4) * 0.022 + cos(uv.x * 16.0 - 0.8) * 0.01;
          float sway = sin(uTime * 1.15 + uv.x * 3.5) * 0.008;
          pos.z += (wave + sway) * hang;

          // Approximate normal perturbation from drape slope
          float dx = cos(uv.x * 9.5 + 0.4) * 0.16 * hang;
          vec3 n = normalize(vec3(-dx, 0.0, 1.0));
          vNormalW = normalize(mat3(modelMatrix) * n);

          vec4 worldPos = modelMatrix * vec4(pos, 1.0);
          vWorldPos = worldPos.xyz;
          gl_Position = projectionMatrix * viewMatrix * worldPos;
        }
      `,
      fragmentShader: `
        uniform sampler2D uCarpetTex;
        uniform sampler2D uMudTex;
        uniform sampler2D uMaskTex;
        uniform sampler2D uWeaveTex;
        uniform float uTime;
        uniform float uVictorySweep;
        uniform float uHighlightDirt;
        uniform vec3 uLightDir;
        uniform vec3 uRimDir;

        varying vec2 vUv;
        varying vec3 vWorldPos;
        varying vec3 vNormalW;

        float hashSpeck(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }

        float valueSpeck(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          float a = hashSpeck(i);
          float b = hashSpeck(i + vec2(1.0, 0.0));
          float c = hashSpeck(i + vec2(0.0, 1.0));
          float d = hashSpeck(i + vec2(1.0, 1.0));
          return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
        }

        // Fast 2D cellular bubble distance helper (returns bubble dome center distance)
        float bubbleCell(vec2 p) {
          vec2 n = floor(p);
          vec2 f = fract(p);
          float md = 1.0;
          for (int j = -1; j <= 1; j++) {
            for (int i = -1; i <= 1; i++) {
              vec2 g = vec2(float(i), float(j));
              vec2 o = vec2(hashSpeck(n + g), hashSpeck(n + g + vec2(17.3, 9.1)));
              o = 0.20 + 0.60 * o;
              vec2 r = g + o - f;
              float d = length(r);
              if (d < md) md = d;
            }
          }
          return clamp(md, 0.0, 1.0);
        }

        void main() {
          vec4 cleanSample = texture2D(uCarpetTex, vUv);
          vec4 mudSample = texture2D(uMudTex, vUv);
          vec4 mask = texture2D(uMaskTex, vUv);

          float dirt = mask.r;        // 1 = full mud, 0 = spotless
          float wetness = mask.g;     // 0 = dry, 1 = soaked glistening
          float foam = mask.b;        // thick creamy snow foam
          float stubborn = mask.a;    // 0 = normal silt, 1 = dark oily/mossy stubborn grime

          vec3 cleanCol = cleanSample.rgb;
          // Darken stubborn oil/moss grime spots so players visually read uneven heavy patches
          vec3 mudCol = mix(mudSample.rgb, mudSample.rgb * vec3(0.54, 0.56, 0.45), stubborn * 0.88);
          // Wet dampened silt slightly darkens while thinning out on pass 1
          vec3 dampMudCol = mudCol * mix(1.0, 0.82, wetness * 0.52);

          // Combined micro-normals: mud edge relief + fine woven Persian wool texture
          float tx = 1.0 / 256.0;
          float dR = texture2D(uMaskTex, vUv + vec2(tx, 0.0)).r;
          float dU = texture2D(uMaskTex, vUv + vec2(0.0, tx)).r;

          vec2 wUv = vUv * vec2(14.0, 20.0);
          float wC = texture2D(uWeaveTex, wUv).r;
          float wR = texture2D(uWeaveTex, wUv + vec2(0.02, 0.0)).r;
          float wU = texture2D(uWeaveTex, wUv + vec2(0.0, 0.02)).r;
          float weaveStrength = mix(1.38, 0.35, smoothstep(0.18, 0.68, dirt));

          vec3 bumpN = normalize(
            vNormalW +
            vec3((dirt - dR) * 4.4 + (wC - wR) * weaveStrength, (dirt - dU) * 4.4 + (wC - wU) * weaveStrength, 0.0)
          );

          // Wet cleaned wool deepens saturation slightly and picks up glossy reflection
          vec3 wetClean = cleanCol * mix(1.0, 0.87, wetness * 0.62);

          // 3-Stage Progressive Mud Appearance:
          //  - Pass 0 (heavy): opaque thick crust
          //  - Pass 1 (faded): translucent damp film letting red/gold pattern peek through
          //  - Pass 2 (speckle): discrete scattered mud dots & crumbs clinging to fibers!
          float speckFine = valueSpeck(vUv * vec2(96.0, 132.0));
          float speckCoarse = valueSpeck(vUv * vec2(34.0, 46.0));
          float speckField = speckFine * 0.62 + speckCoarse * 0.38;

          // Thin film alpha when partially washed (0.28..0.85 -> vivid faded silt revealing pattern)
          float filmAlpha = smoothstep(0.26, 0.84, dirt) * 0.92;
          // Crisp discrete mud dots appearing sharply once dirt sits in 0.04..0.48 range!
          float speckleThresh = mix(0.94, 0.34, clamp(dirt * 2.1, 0.0, 1.0));
          float dotMask = smoothstep(speckleThresh, speckleThresh + 0.09, speckField) * smoothstep(0.04, 0.14, dirt);
          float mudAlpha = clamp(max(filmAlpha, dotMask * 0.96), 0.0, 1.0);
          float dampRim = smoothstep(0.04, 0.32, dirt) * (1.0 - smoothstep(0.32, 0.72, dirt));

          // Make scattered leftover speckles slightly darker like wet mud crumbs
          vec3 speckCol = dampMudCol * mix(0.72, 1.0, filmAlpha);
          vec3 color = mix(wetClean, speckCol, mudAlpha);
          color *= (1.0 - dampRim * 0.14);

          // Warm stage diffuse lighting
          float diff = max(dot(bumpN, uLightDir), 0.0);
          float rimDiff = max(dot(bumpN, uRimDir), 0.0);
          float hemi = 0.5 + 0.5 * bumpN.y;
          vec3 lightTint = mix(vec3(0.76, 0.65, 0.54), vec3(1.12, 1.03, 0.90), hemi);
          color *= (lightTint * 0.78 + vec3(1.08, 0.94, 0.78) * diff * 0.44 + vec3(0.72, 0.90, 0.80) * rimDiff * 0.14);

          // Wet clearcoat specular glint over freshly washed zones!
          vec3 viewDir = normalize(cameraPosition - vWorldPos);
          vec3 halfVec = normalize(uLightDir + viewDir);
          vec3 halfRim = normalize(uRimDir + viewDir);
          float specPower = mix(10.0, 68.0, wetness);
          float specKey = pow(max(dot(bumpN, halfVec), 0.0), specPower);
          float specRim = pow(max(dot(bumpN, halfRim), 0.0), mix(10.0, 48.0, wetness));
          float fresnel = pow(1.0 - max(dot(bumpN, viewDir), 0.0), 3.0);

          float wetMask = wetness * (1.0 - mudAlpha * 0.68) * (1.0 - foam * 0.75);
          color += vec3(1.0, 0.96, 0.86) * specKey * (0.04 + wetMask * 0.54);
          color += vec3(0.78, 0.95, 0.98) * specRim * (0.02 + wetMask * 0.26);
          color += vec3(0.86, 0.94, 0.98) * fresnel * wetMask * 0.24;

          // Fluffy 3D cellular sprayed-on soap foam with lacy overspray & real dripping beads!
          if (foam > 0.03) {
            float txF = 1.0 / 256.0;
            float fUp = texture2D(uMaskTex, vUv + vec2(0.0, txF * 1.4)).b;
            float fDn = texture2D(uMaskTex, vUv - vec2(0.0, txF * 1.4)).b;
            float fL = texture2D(uMaskTex, vUv - vec2(txF * 1.4, 0.0)).b;
            float fR = texture2D(uMaskTex, vUv + vec2(txF * 1.4, 0.0)).b;

            // Layered macro plump soap bubbles + fine shaving-cream froth
            float bMacro = bubbleCell(vUv * vec2(34.0, 46.0) + vec2(0.0, uTime * 0.04));
            float bMicro = bubbleCell(vUv * vec2(86.0, 118.0) + vec2(0.2, uTime * 0.07));
            float domeMacro = sqrt(max(0.0, 1.0 - min(1.0, bMacro * bMacro * 2.5)));
            float domeMicro = sqrt(max(0.0, 1.0 - min(1.0, bMicro * bMicro * 2.8)));
            float frothNoise = valueSpeck(vUv * vec2(128.0, 176.0));

            // Lacy bubble ring mask: thin overspray lets wet carpet peek right through bubble holes!
            float ringMacro = smoothstep(0.32, 0.62, bMacro) * (1.0 - smoothstep(0.62, 0.85, bMacro));
            float lacyAlpha = smoothstep(0.06, 0.34, foam + frothNoise * 0.16 - (1.0 - ringMacro) * 0.20);
            float thickAlpha = smoothstep(0.28, 0.72, foam + (domeMicro - 0.5) * 0.12);
            float fAlpha = clamp(mix(lacyAlpha * 0.68, 0.96, thickAlpha), 0.0, 0.96);

            // Real 3D surface slope normal of pooled foam & dripping beads
            vec3 foamN = normalize(vec3((fL - fR) * 5.2 + (domeMicro - 0.5) * 0.35, (fDn - fUp) * 5.2 + (domeMacro - 0.5) * 0.35, 1.0));
            float fDiff = max(dot(foamN, uLightDir), 0.0);
            vec3 fHalf = normalize(uLightDir + viewDir);
            float fSpec = pow(max(dot(foamN, fHalf), 0.0), 42.0);
            // Tiny wet pinpoint glint on upper-left of individual soap bubbles
            float bubGlint = pow(max(0.0, domeMacro * (0.55 + 0.45 * domeMicro)), 3.2) * (0.25 + 0.75 * smoothstep(0.18, 0.72, foam));

            // Soft drop-shadow kiss underneath bottom rim of heavy foam mounds & dripping fingers!
            float dripShadow = clamp((fUp - foam) * 3.1, 0.0, 1.0) * (1.0 - thickAlpha * 0.80);
            color *= (1.0 - dripShadow * 0.34);

            // Translucent cool sky-blue crevices between bubbles vs pure glossy cream domes
            float cellHeight = domeMacro * 0.52 + domeMicro * 0.32 + frothNoise * 0.16;
            vec3 creviceCol = vec3(0.74, 0.85, 0.93);
            vec3 domeCol = vec3(1.0, 1.0, 1.0);
            vec3 foamCol = mix(creviceCol, domeCol, smoothstep(0.18, 0.80, cellHeight));
            // Subtle crisp white rim on thin lacy overspray bubbles
            foamCol = mix(foamCol, vec3(1.0), ringMacro * (1.0 - thickAlpha) * 0.70);

            vec3 litFoam = foamCol * (0.86 + 0.22 * fDiff) + vec3(1.0) * (fSpec * 0.56 + bubGlint * 0.20);
            color = mix(color, litFoam, fAlpha);
          }

          // Vivid high-contrast residual-dirt highlight (electric cyan-gold pulse pops clearly over brown mud!)
          if (uHighlightDirt > 0.01 && dirt > 0.01) {
            float pulse = 0.55 + 0.45 * sin(uTime * 7.2);
            float rimGlow = smoothstep(0.008, 0.14, dirt);
            vec3 scanCol = mix(vec3(1.0, 0.55, 0.08), vec3(0.22, 1.0, 0.86), 0.5 + 0.5 * sin(uTime * 4.5 + vUv.y * 8.0));
            color = mix(color, scanCol, rimGlow * (0.34 + 0.28 * pulse) * uHighlightDirt);
          }

          // Celebratory golden shimmer sweep on auto-finish & victory!
          if (uVictorySweep > 0.01) {
            float bandPos = uVictorySweep * 1.8 - 0.4;
            float distBand = abs((vUv.x * 0.6 + vUv.y * 0.8) - bandPos);
            float gleam = exp(-distBand * distBand * 44.0);
            color += vec3(1.0, 0.88, 0.52) * gleam * 0.62;
          }

          // Subtle inner frame ambient shadow vignette around carpet perimeter
          float edgeX = smoothstep(0.0, 0.045, vUv.x) * smoothstep(0.0, 0.045, 1.0 - vUv.x);
          float edgeY = smoothstep(0.0, 0.035, vUv.y) * smoothstep(0.0, 0.035, 1.0 - vUv.y);
          float ao = mix(0.80, 1.0, edgeX * edgeY);
          color *= ao;

          gl_FragColor = vec4(color, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });

    const rugGeo = new THREE.PlaneGeometry(RUG_WIDTH, RUG_HEIGHT, 24, 32);
    this.carpetMesh = new THREE.Mesh(rugGeo, this.carpetMat);
    this.carpetMesh.position.set(0, RUG_CENTER_Y, RUG_Z);
    frameGroup.add(this.carpetMesh);
    this.disposableGeos.push(rugGeo);
    this.disposableMats.push(this.carpetMat);

    // Invisible flat raycast hit plane aligned to rug
    const hitGeo = new THREE.PlaneGeometry(RUG_WIDTH, RUG_HEIGHT);
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });
    this.hitPlane = new THREE.Mesh(hitGeo, hitMat);
    this.hitPlane.position.set(0, RUG_CENTER_Y, RUG_Z + 0.02);
    frameGroup.add(this.hitPlane);
    this.disposableGeos.push(hitGeo);
    this.disposableMats.push(hitMat);

    // Adorable chunky matte-clay knotted yarn tassels alternating coral, mint, mustard & cream!
    const bundleCount = 9;
    const ribPerBundle = 5;
    const totalCount = bundleCount * ribPerBundle;
    const tasselGeo = new THREE.CapsuleGeometry(0.032, 0.165, 6, 10);
    const tasselMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.88,
      metalness: 0,
    });
    this.fringeMesh = new THREE.InstancedMesh(tasselGeo, tasselMat, totalCount);
    const palette = [
      new THREE.Color('#ea7263'), // coral
      new THREE.Color('#6fb3a4'), // mint
      new THREE.Color('#eebd4b'), // mustard
      new THREE.Color('#f4e2c6'), // cream
    ];
    const dummy = new THREE.Object3D();
    const rugBottomY = RUG_CENTER_Y - RUG_HEIGHT * 0.5 - 0.118;
    let ti = 0;
    for (let b = 0; b < bundleCount; b++) {
      const f = b / (bundleCount - 1);
      const bx = (f - 0.5) * (RUG_WIDTH - 0.30);
      const col = palette[b % palette.length];
      for (let r = 0; r < ribPerBundle; r++) {
        const offset = (r - (ribPerBundle - 1) * 0.5) * 0.038;
        const flare = (r - (ribPerBundle - 1) * 0.5) * 0.12;
        dummy.position.set(bx + offset, rugBottomY + Math.abs(offset) * 0.10, 0.055 - Math.abs(offset) * 0.20);
        dummy.rotation.set(0.08, 0, flare);
        dummy.scale.set(0.95, 1.02 - Math.abs(offset) * 0.35, 0.95);
        dummy.updateMatrix();
        this.fringeMesh.setMatrixAt(ti, dummy.matrix);
        this.fringeMesh.setColorAt(ti, col);
        ti++;
      }
    }
    this.fringeMesh.instanceMatrix.needsUpdate = true;
    if (this.fringeMesh.instanceColor) this.fringeMesh.instanceColor.needsUpdate = true;
    this.fringeMesh.computeBoundingSphere();
    frameGroup.add(this.fringeMesh);
    this.disposableGeos.push(tasselGeo);
    this.disposableMats.push(tasselMat);
  }

  /**
   * Builds the sculpted studio-grade 3D High-Pressure Washer Gun anchored in the
   * foreground bottom-right corner, smoothly tracking the pointer target.
   */
  private buildWasherGun(): void {
    const assetBag: ModelAssetBag = {
      geometries: this.disposableGeos,
      materials: this.disposableMats,
      textures: this.disposableTexs,
    };
    const build = buildArtisanWasherGun(assetBag, this.isSoftwareGl);
    this.gunAnchor = build.anchor;
    this.gunPivot = build.pivot;
    this.gunBody = build.body;
    this.gunTrigger = build.trigger;
    this.nozzleTip = build.nozzleTip;
    this.gunTipRingMat = build.tipRingMat;
    this.scene.add(this.gunAnchor);

    // Initial gun aim toward center of rug
    this.gunPivot.lookAt(this.aimWorldTarget);
  }

  private buildWaterJetAndParticles(): void {
    // Tapered volumetric water jet beam (aligned along +Y, oriented toward rug impact)
    const jetGeo = new THREE.CylinderGeometry(1.0, 0.35, 1.0, 14, 1, true);
    this.jetMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: 0 },
        uFoamMode: { value: 0 },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uOpacity;
        uniform float uFoamMode;
        varying vec2 vUv;
        void main() {
          // Animated frothy pressurized streaks scrolling rapidly from nozzle (vUv.y=0) to impact (1)
          float streak1 = sin(vUv.x * 38.0 + sin(vUv.y * 12.0 - uTime * 36.0) * 1.4) * 0.5 + 0.5;
          float streak2 = sin(vUv.y * 28.0 - uTime * 46.0) * 0.5 + 0.5;
          float core = 0.55 + 0.45 * streak1 * streak2;
          float endFade = smoothstep(0.0, 0.08, vUv.y) * smoothstep(1.0, 0.88, vUv.y);
          vec3 waterCol = mix(vec3(0.68, 0.90, 1.0), vec3(0.98, 0.99, 1.0), core);
          vec3 foamCol = mix(vec3(0.92, 0.96, 0.99), vec3(1.0, 1.0, 1.0), core);
          vec3 col = mix(waterCol, foamCol, uFoamMode);
          float alpha = uOpacity * endFade * mix(0.34 + 0.48 * core, 0.58 + 0.38 * core, uFoamMode);
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.NormalBlending,
    });
    this.jetMesh = new THREE.Mesh(jetGeo, this.jetMat);
    this.jetMesh.visible = false;
    this.scene.add(this.jetMesh);
    this.disposableGeos.push(jetGeo);
    this.disposableMats.push(this.jetMat);

    // Outer translucent fan spray mist cone enveloping the high-pressure core
    const mistGeo = new THREE.CylinderGeometry(1.0, 0.14, 1.0, 14, 1, true);
    this.mistMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: 0 },
        uFoamMode: { value: 0 },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uOpacity;
        uniform float uFoamMode;
        varying vec2 vUv;
        void main() {
          float haze = 0.55 + 0.45 * sin(vUv.y * 16.0 - uTime * 28.0 + vUv.x * 12.0);
          float fade = smoothstep(0.0, 0.18, vUv.y) * smoothstep(1.0, 0.72, vUv.y);
          vec3 col = mix(vec3(0.82, 0.94, 1.0), vec3(0.99, 0.995, 1.0), uFoamMode);
          gl_FragColor = vec4(col, uOpacity * fade * haze * mix(0.28, 0.52, uFoamMode));
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.mistMesh = new THREE.Mesh(mistGeo, this.mistMat);
    this.mistMesh.visible = false;
    this.scene.add(this.mistMesh);
    this.disposableGeos.push(mistGeo);
    this.disposableMats.push(this.mistMat);

    // Soft frothy radial water spray impact halo hugging the rug surface
    const haloCanvas = document.createElement('canvas');
    haloCanvas.width = 128;
    haloCanvas.height = 128;
    const hctx = haloCanvas.getContext('2d')!;
    const hg = hctx.createRadialGradient(64, 64, 4, 64, 64, 62);
    hg.addColorStop(0.0, 'rgba(255, 255, 255, 0.85)');
    hg.addColorStop(0.32, 'rgba(215, 245, 255, 0.55)');
    hg.addColorStop(0.68, 'rgba(185, 232, 252, 0.25)');
    hg.addColorStop(0.86, 'rgba(240, 250, 255, 0.42)');
    hg.addColorStop(1.0, 'rgba(200, 238, 255, 0.0)');
    hctx.fillStyle = hg;
    hctx.fillRect(0, 0, 128, 128);
    const impactHaloTex = new THREE.CanvasTexture(haloCanvas);
    impactHaloTex.colorSpace = THREE.SRGBColorSpace;
    this.disposableTexs.push(impactHaloTex);

    const ringGeo = new THREE.PlaneGeometry(2.1, 2.1);
    this.impactRingMat = new THREE.MeshBasicMaterial({
      map: impactHaloTex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    this.impactRing = new THREE.Mesh(ringGeo, this.impactRingMat);
    this.impactRing.position.set(0, RUG_CENTER_Y, RUG_Z + 0.045);
    this.scene.add(this.impactRing);
    this.disposableGeos.push(ringGeo);
    this.disposableMats.push(this.impactRingMat);

    // Pooled splash droplet particles (zero GC)
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(this.pPos, 3));
    pGeo.setAttribute('color', new THREE.BufferAttribute(this.pCol, 3));

    const dropTex = new THREE.CanvasTexture(createWaterDropSpriteCanvas(64));
    dropTex.colorSpace = THREE.SRGBColorSpace;
    this.disposableTexs.push(dropTex);

    const pMat = new THREE.PointsMaterial({
      size: 0.105,
      map: dropTex,
      transparent: true,
      opacity: 0.78,
      vertexColors: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
      sizeAttenuation: true,
    });
    this.particlePoints = new THREE.Points(pGeo, pMat);
    this.particlePoints.frustumCulled = false;
    this.scene.add(this.particlePoints);
    this.disposableGeos.push(pGeo);
    this.disposableMats.push(pMat);

    // Hide all particles initially offscreen
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.pPos[i * 3 + 1] = -99;
      this.pLife[i] = 0;
    }
  }

  private spawnSplashParticles(
    worldPos: THREE.Vector3,
    count: number,
    dirtRemovedRatio: number,
    isFoam = false
  ): void {
    const flowParams = computeFlowParams(this.flow);
    for (let i = 0; i < count; i++) {
      const idx = this.pCursor;
      this.pCursor = (this.pCursor + 1) % MAX_PARTICLES;

      const angle = Math.random() * Math.PI * 2;
      const spread = (isFoam ? 0.55 : 0.7 + Math.random() * 1.95) * (0.75 + flowParams.flow * 0.3);
      const speedZ = isFoam ? 0.45 + Math.random() * 1.25 : 0.8 + Math.random() * 2.2;

      const i3 = idx * 3;
      this.pPos[i3] = worldPos.x + (Math.random() - 0.5) * (isFoam ? 0.18 : 0.08);
      this.pPos[i3 + 1] = worldPos.y + (Math.random() - 0.5) * (isFoam ? 0.18 : 0.08);
      this.pPos[i3 + 2] = worldPos.z + 0.05;

      this.pVel[i3] = Math.cos(angle) * spread;
      this.pVel[i3 + 1] = Math.sin(angle) * spread + (isFoam ? 0.65 : 1.05);
      this.pVel[i3 + 2] = speedZ;

      this.pLife[idx] = isFoam ? 0.42 + Math.random() * 0.36 : 0.32 + Math.random() * 0.34;
      this.pMaxLife[idx] = this.pLife[idx];

      if (isFoam) {
        // Creamy pure snow-white soap bubbles
        this.pCol[i3] = 0.96 + Math.random() * 0.04;
        this.pCol[i3 + 1] = 0.98 + Math.random() * 0.02;
        this.pCol[i3 + 2] = 1.0;
      } else if (dirtRemovedRatio > 0.08 && Math.random() < 0.28) {
        // Muddy fleck when lifting heavy grime
        this.pCol[i3] = 0.52;
        this.pCol[i3 + 1] = 0.42;
        this.pCol[i3 + 2] = 0.31;
      } else {
        const tint = Math.random() * 0.16;
        this.pCol[i3] = 0.82 + tint;
        this.pCol[i3 + 1] = 0.94 + tint * 0.4;
        this.pCol[i3 + 2] = 1.0;
      }
    }
    this.particlePoints.geometry.attributes.position.needsUpdate = true;
    this.particlePoints.geometry.attributes.color.needsUpdate = true;
  }

  private vibrate(ms: number): void {
    const now = performance.now();
    if (now - this.lastVibrate < 65) return;
    this.lastVibrate = now;
    try {
      navigator.vibrate?.(ms);
    } catch {
      // Unsupported browser
    }
  }

  private getPointerHit(clientX: number, clientY: number): { point: THREE.Vector3; uv: THREE.Vector2 } | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    _ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    _ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(_ndc, this.camera);
    const hits = this.raycaster.intersectObject(this.hitPlane, false);
    if (hits.length === 0 || !hits[0].uv) return null;
    return { point: hits[0].point, uv: hits[0].uv };
  }

  private applySprayAt(u: number, v: number, worldPos: THREE.Vector3, radiusScale = 1, strengthScale = 1): void {
    if (this.phase !== 'playing') return;
    if (!this.timerStarted) this.timerStarted = true;

    const params = computeFlowParams(this.flow);

    // Foam gun pass in Detail mode: lay thick creamy snow foam that softens stubborn grime
    if (this.mode === 'detail' && this.tool === 'foam') {
      const added = stampFoam(
        this.maskGrid,
        u,
        v,
        params.foamRadiusUv * radiusScale,
        Math.max(0.45, strengthScale * 0.95)
      );
      this.lastMaskDirty = true;
      const foamBurst = Math.round(params.particlesPerTick * 0.85);
      this.spawnSplashParticles(worldPos, foamBurst, 0, true);
      this.activeDirtRate = Math.max(this.activeDirtRate, Math.min(1, added / 14000));
      this.recoil = Math.min(0.65, this.recoil + 0.08);
      this.trauma = Math.min(0.28, this.trauma + 0.015);
      return;
    }

    const { removed, foamRinsed } = stampMask(
      this.maskGrid,
      u,
      v,
      params.brushRadiusUv * radiusScale,
      params.brushStrength * strengthScale,
      params.stubbornPower * (radiusScale > 1.2 ? 1.55 : 1.0)
    );
    this.lastMaskDirty = true;

    const dirtRatio = Math.min(1, removed / 7500);
    this.activeDirtRate = Math.max(this.activeDirtRate, dirtRatio);
    const burstCount = Math.round(params.particlesPerTick * (radiusScale > 1.1 ? 2.6 : 1.0));
    // Burst fluffy white suds when blasting right through pre-foamed carpet!
    this.spawnSplashParticles(worldPos, burstCount, dirtRatio, foamRinsed > 5500);

    this.recoil = Math.min(1.0, this.recoil + (radiusScale > 1.1 ? 0.62 : 0.16));
    this.trauma = Math.min(0.65, this.trauma + (radiusScale > 1.1 ? 0.30 : 0.04));

    const cleanPct = this.getCleanPercent();
    if (this.mode === 'detail' && this.phase === 'playing') {
      for (const m of CLEAN_MILESTONES) {
        if (cleanPct >= m && !this.reachedMilestones.has(m)) {
          this.reachedMilestones.add(m);
          this.audio.playUnlockChime();
          this.hintText =
            m === 95
              ? '快冲完啦！右上可高亮残留泥点'
              : `已冲净 ${m}%！继续冲到 100%`;
          this.pushHudSnapshot(true);
        }
      }
    }

    if (this.mode === 'detail' && hasReachedVictory(cleanPct)) {
      // Auto-clear the final ~1% trace residue so the finished rug shines completely spotless
      const { data } = this.maskGrid;
      for (let i = 0; i < data.length; i += 4) {
        data[i] = 0;
        data[i + 2] = 0;
        data[i + 3] = 0;
      }
      this.maskGrid.currentDirtSum = 0;
      this.lastMaskDirty = true;

      this.phase = 'victory';
      this.victorySweep = 0.01;
      this.highlightDirt = false;
      this.isPointerDown = false;
      this.audio.setSpraying(false, this.flow, 0);
      this.saveBestTime(this.getCurrentPreset().id, this.elapsedSeconds);
      this.audio.playVictoryFanfare();
      this.vibrate(40);
      this.hintText = '100% 焕然一新！';
      this.pushHudSnapshot(true);
    }
  }

  private handlePointerDown = (e: PointerEvent): void => {
    if (this.phase !== 'playing') return;
    this.audio.unlock();
    this.isPointerDown = true;
    this.activePointerId = e.pointerId;
    this.pointerDownPos = { x: e.clientX, y: e.clientY };
    this.pointerDownTime = performance.now();

    const hit = this.getPointerHit(e.clientX, e.clientY);

    if (this.mode === 'feed') {
      // Feed compliance: only trigger on clean single-tap release; never hijack swipes or long-presses
      this.feedDownHit = hit;
      if (hit) {
        this.aimWorldTarget.copy(hit.point);
      }
      return;
    }

    try {
      this.renderer.domElement.setPointerCapture(e.pointerId);
    } catch {
      // Ignore pointer capture issues on synthetic events
    }

    if (!hit) return;

    this.aimWorldTarget.copy(hit.point);
    this.lastHitWorld.copy(hit.point);
    this.lastUv = { x: hit.uv.x, y: hit.uv.y };

    // Detail mode: immediate continuous foaming or 3-pass washing!
    this.applySprayAt(hit.uv.x, hit.uv.y, hit.point, 1.0, this.tool === 'foam' ? 1.15 : 1.05);
    this.audio.setSpraying(true, this.flow, this.activeDirtRate);
    this.vibrate(12);
  };

  private handlePointerMove = (e: PointerEvent): void => {
    const hit = this.getPointerHit(e.clientX, e.clientY);
    if (hit) {
      this.aimWorldTarget.copy(hit.point);
    }

    if (!this.isPointerDown || this.activePointerId !== e.pointerId) return;
    if (this.phase === 'victory') return;

    if (this.mode === 'feed') {
      // In Feed mode dragging/swiping cancels the tap candidate and does NOT wash!
      const dragDist = Math.hypot(
        e.clientX - this.pointerDownPos.x,
        e.clientY - this.pointerDownPos.y
      );
      if (dragDist > 14) {
        this.feedDownHit = null;
        if (this.feedTaps < FEED_TAPS_TO_UNLOCK) {
          this.hintText = '预览页仅支持单击试喷 · 点 3 下进入详情页';
          this.pushHudSnapshot(true);
        }
      }
      return;
    }

    if (!hit) {
      this.lastUv = null;
      return;
    }

    const params = computeFlowParams(this.flow);
    if (this.lastUv) {
      const stepUv = this.tool === 'foam' ? params.foamRadiusUv * 0.42 : params.brushRadiusUv * 0.48;
      const pts = interpolateStrokePoints(
        this.lastUv.x,
        this.lastUv.y,
        hit.uv.x,
        hit.uv.y,
        stepUv
      );
      for (const p of pts) {
        this.applySprayAt(p.x, p.y, hit.point, 1.0, this.tool === 'foam' ? 0.72 : 0.46);
      }
    } else {
      this.applySprayAt(hit.uv.x, hit.uv.y, hit.point, 1.0, this.tool === 'foam' ? 0.9 : 0.56);
    }

    this.lastUv = { x: hit.uv.x, y: hit.uv.y };
    this.lastHitWorld.copy(hit.point);
  };

  private handlePointerUp = (e: PointerEvent): void => {
    if (this.activePointerId !== null && e.pointerId !== this.activePointerId) return;
    const wasDown = this.isPointerDown;
    this.isPointerDown = false;
    this.activePointerId = null;
    this.lastUv = null;

    if (this.mode === 'feed') {
      const tapHit = this.feedDownHit;
      this.feedDownHit = null;
      if (!wasDown || this.phase !== 'playing' || !tapHit) return;

      const now = performance.now();
      const dragDistPx = Math.hypot(
        e.clientX - this.pointerDownPos.x,
        e.clientY - this.pointerDownPos.y
      );
      const pressDurationMs = now - this.pointerDownTime;
      const msSinceLastTap = now - this.lastFeedTapAt;

      if (!isValidFeedSingleTap({ dragDistPx, pressDurationMs, msSinceLastTap })) {
        return;
      }

      this.lastFeedTapAt = now;
      this.aimWorldTarget.copy(tapHit.point);
      this.lastHitWorld.copy(tapHit.point);
      this.feedTaps += 1;
      this.burstTimer = 0.34;
      const blastScale = this.feedTaps === 1 ? 2.3 : 2.05;
      this.applySprayAt(tapHit.uv.x, tapHit.uv.y, tapHit.point, blastScale, 2.35);
      this.audio.playBurst(this.flow);
      this.vibrate(24);

      if (this.feedTaps >= FEED_TAPS_TO_UNLOCK && !this.unlockChimePlayed) {
        this.unlockChimePlayed = true;
        this.hintText = '已解锁！点击下方「进入详情页」拖动完整冲洗';
        this.audio.playUnlockChime();
      } else if (this.feedTaps < FEED_TAPS_TO_UNLOCK) {
        const left = FEED_TAPS_TO_UNLOCK - this.feedTaps;
        this.hintText = `再轻点 ${left} 下解锁完整冲洗`;
      }
      this.pushHudSnapshot(true);
      return;
    }

    if (this.mode === 'detail') {
      this.audio.setSpraying(false, this.flow);
    }
  };

  private handleDblClick = (e: MouseEvent): void => {
    if (this.mode === 'feed') {
      e.preventDefault();
    }
  };

  private handleBlur = (): void => {
    this.isPointerDown = false;
    this.activePointerId = null;
    this.feedDownHit = null;
    this.lastUv = null;
    this.audio.setSpraying(false, this.flow);
  };

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
  };

  private bindEvents(): void {
    const el = this.renderer.domElement;
    el.addEventListener('pointerdown', this.handlePointerDown);
    el.addEventListener('dblclick', this.handleDblClick);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointercancel', this.handlePointerUp);
    window.addEventListener('blur', this.handleBlur);
    document.addEventListener('visibilitychange', this.handleBlur);
    el.addEventListener('webglcontextlost', this.handleContextLost);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);
  }

  private handleResize(): void {
    if (this.isDisposed) return;
    const w = Math.max(1, this.container.clientWidth || window.innerWidth);
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.updateCameraFraming();
  }

  private updateCameraFraming(): void {
    const aspect = this.camera.aspect;
    // Heroic portrait phone framing: pull 3D gun inward & higher so teal receiver,
    // brass pressure dial, red trigger, and curved hose shine unmistakably in frame!
    if (aspect < 0.72) {
      this.camera.fov = 50;
      this.camera.position.set(0, 1.88, 9.45);
      // Generous portrait framing: rug, tassels & frame float cleanly above bottom controls
      this.gunAnchor.position.set(0.82, 0.76, 4.05);
      this.gunAnchor.scale.setScalar(0.58);
    } else if (aspect < 1.05) {
      this.camera.fov = 45;
      this.camera.position.set(0, 1.98, 8.05);
      this.gunAnchor.position.set(1.16, 0.88, 4.05);
      this.gunAnchor.scale.setScalar(0.82);
    } else {
      // Desktop widescreen framing
      this.camera.fov = 43;
      this.camera.position.set(0, 2.08, 7.25);
      this.gunAnchor.position.set(1.58, 0.92, 3.65);
      this.gunAnchor.scale.setScalar(1.0);
    }
    this.camera.updateProjectionMatrix();
  }

  private getCleanPercent(): number {
    return calculateCleanPercentFromDirtSum(
      this.maskGrid.currentDirtSum,
      this.maskGrid.initialDirtSum
    );
  }

  public setFlow(flow: number): void {
    this.flow = Math.max(0.4, Math.min(1.8, flow));
    const params = computeFlowParams(this.flow);
    this.audio.setVolume(params.audioVolume);
    this.pushHudSnapshot(true);
  }

  public toggleMute(): void {
    this.muted = !this.muted;
    this.audio.setMuted(this.muted);
    this.pushHudSnapshot(true);
  }

  public toggleHighlightDirt(): void {
    this.highlightDirt = !this.highlightDirt;
    this.pushHudSnapshot(true);
  }

  public setTool(tool: ToolMode): void {
    if (this.tool === tool) return;
    this.tool = tool;
    this.audio.setToolMode(tool);
    this.audio.playToolSwitch(tool);
    this.vibrate(10);
    if (this.mode === 'detail') {
      this.hintText =
        tool === 'foam'
          ? '喷涂雪白泡沫泡软顽固泥垢'
          : '冲 1 下变淡 · 2 下剩泥点 · 3 下冲净';
    }
    this.pushHudSnapshot(true);
  }

  public enterDetailMode(): void {
    if (this.mode === 'detail') return;
    this.audio.unlock();
    this.mode = 'detail';
    this.feedDownHit = null;
    this.renderer.domElement.style.touchAction = 'none';
    this.audio.setToolMode(this.tool);
    this.hintText = '可先切「打泡沫」泡软泥垢，再冲水更解压';
    this.pushHudSnapshot(true);
  }

  public switchNextPreset(): void {
    this.presetIndex = (this.presetIndex + 1) % CARPET_PRESETS.length;
    const newCanvas = createPersianCarpetCanvas(this.getCurrentPreset());
    this.carpetTex.image = newCanvas;
    this.carpetTex.needsUpdate = true;
    this.audio.playToolSwitch('rinse');
    this.pushHudSnapshot(true);
  }

  public resetCarpet(nextPreset = false): void {
    if (nextPreset) {
      this.presetIndex = (this.presetIndex + 1) % CARPET_PRESETS.length;
      const newCanvas = createPersianCarpetCanvas(this.getCurrentPreset());
      this.carpetTex.image = newCanvas;
      this.carpetTex.needsUpdate = true;
    }

    this.maskGrid = createMaskGrid(this.maskGrid.width, this.maskGrid.height);
    this.maskTex.image.data = this.maskGrid.data;
    this.maskTex.needsUpdate = true;

    this.phase = 'playing';
    this.elapsedSeconds = 0;
    this.timerStarted = false;
    this.victorySweep = 0;
    this.reachedMilestones.clear();
    this.highlightDirt = false;
    this.isNewRecord = false;
    this.activeDirtRate = 0;
    this.isPointerDown = false;
    this.burstTimer = 0;
    this.lastUv = null;
    this.audio.setSpraying(false, this.flow, 0);

    if (this.mode === 'feed') {
      this.tool = 'rinse';
      this.audio.setToolMode('rinse');
      this.feedTaps = 0;
      this.unlockChimePlayed = false;
      this.hintText = '轻点地毯冲掉污渍（点 3 下解锁详情页）';
    } else {
      this.hintText =
        this.tool === 'foam'
          ? '喷涂雪白泡沫泡软顽固泥垢'
          : '冲 1 下变淡 · 2 下剩泥点 · 3 下冲净';
    }

    // Clear particles
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.pPos[i * 3 + 1] = -99;
      this.pLife[i] = 0;
    }
    this.particlePoints.geometry.attributes.position.needsUpdate = true;

    this.pushHudSnapshot(true);
  }

  private pushHudSnapshot(force = false): void {
    const now = performance.now();
    const clean = this.phase === 'victory' ? 100 : this.getCleanPercent();
    if (!force && now - this.lastHudPush < 95 && Math.abs(clean - this.lastCleanReported) < 0.4) {
      return;
    }
    this.lastHudPush = now;
    this.lastCleanReported = clean;
    const preset = this.getCurrentPreset();
    const params = computeFlowParams(this.flow);
    this.callbacks.onHudUpdate({
      scene: this.mode,
      phase: this.phase,
      tool: this.tool,
      cleanPercent: clean,
      foamPercent: computeFoamPercent(this.maskGrid),
      feedTaps: this.feedTaps,
      elapsedSeconds: this.elapsedSeconds,
      stars: computeStars(this.elapsedSeconds),
      flow: this.flow,
      nozzleMode: params.nozzleMode,
      highlightDirt: this.highlightDirt,
      muted: this.muted,
      presetId: preset.id,
      presetName: preset.name,
      bestSeconds: this.bestTimes[preset.id] ?? null,
      isNewRecord: this.isNewRecord,
      hintText: this.hintText,
    });
  }

  private scheduleNextTick(): void {
    if (this.isDisposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => {
        if (!this.isDisposed) this.tick();
      });
    } else {
      this.frameId = requestAnimationFrame(() => {
        if (!this.isDisposed) this.tick();
      });
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.isDisposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick(): void {
    const now = performance.now();
    const rawDt = (now - this.lastFrameTime) / 1000;
    this.lastFrameTime = now;
    const dt = Math.min(rawDt, 0.05);
    this.elapsedClock += dt;

    if (this.phase === 'playing' && this.timerStarted) {
      this.elapsedSeconds += dt;
    }

    if (this.phase === 'victory' && this.victorySweep < 1.35) {
      this.victorySweep += dt * 0.85;
    }

    // Smoothly decay dirt-peeling audio rate so splatter contrasts clean vs muddy spots
    this.activeDirtRate = THREE.MathUtils.damp(this.activeDirtRate, 0, 8.5, dt);

    // Continuous drag spray in Detail mode
    const isSpraying =
      this.phase === 'playing' &&
      ((this.mode === 'detail' && this.isPointerDown && this.lastUv !== null) ||
        this.burstTimer > 0);

    if (this.burstTimer > 0) {
      this.burstTimer = Math.max(0, this.burstTimer - dt);
    }

    if (this.mode === 'detail' && this.isPointerDown && this.lastUv && this.phase === 'playing') {
      this.applySprayAt(
        this.lastUv.x,
        this.lastUv.y,
        this.lastHitWorld,
        1.0,
        this.tool === 'foam' ? 0.42 : 0.16
      );
      this.audio.setSpraying(true, this.flow, this.activeDirtRate);
    }

    // Real gravity dripping: thick piled-up soap foam slowly trickles & forms rivulets downward!
    this.foamDripCooldown -= dt;
    if (this.foamDripCooldown <= 0 && this.phase === 'playing') {
      this.foamDripCooldown = 0.075;
      if (simulateFoamDrip(this.maskGrid, 0.075)) {
        this.lastMaskDirty = true;
      }
    }

    if (this.lastMaskDirty) {
      this.maskTex.needsUpdate = true;
      this.lastMaskDirty = false;
    }

    // Grow wet puddle beneath the wooden frame as washing progresses
    const cleanFrac = Math.min(1, this.getCleanPercent() / 100);
    this.puddleMat.opacity = 0.12 + cleanFrac * 0.46;
    const pScale = 0.85 + cleanFrac * 0.55;
    this.puddleMesh.scale.set(pScale * 1.15, pScale * 0.52, 1);

    // Update carpet shader uniforms & smoothly fade top leather straps during residual scan
    this.carpetMat.uniforms.uTime.value = this.elapsedClock;
    this.carpetMat.uniforms.uHighlightDirt.value = this.highlightDirt && this.phase === 'playing' ? 1.0 : 0.0;
    this.carpetMat.uniforms.uVictorySweep.value =
      this.phase === 'victory' ? Math.min(1.2, this.victorySweep) : 0;
    if (this.strapMat) {
      const targetStrapOp = this.highlightDirt && this.phase === 'playing' ? 0.28 : 1.0;
      this.strapMat.opacity = THREE.MathUtils.damp(this.strapMat.opacity, targetStrapOp, 10, dt);
    }

    // Breathing camera sway + decaying trauma recoil shake
    this.trauma = Math.max(0, this.trauma - dt * 1.45);
    const shake = this.trauma * this.trauma * 0.085;
    const breathX = Math.sin(this.elapsedClock * 0.55) * 0.06;
    const breathY = Math.cos(this.elapsedClock * 0.42) * 0.04;
    const aspect = this.camera.aspect;
    const baseZ = aspect < 0.72 ? 9.45 : aspect < 1.05 ? 8.05 : 7.25;
    const baseY = aspect < 0.72 ? 1.88 : aspect < 1.05 ? 1.98 : 2.08;

    this.camera.position.set(
      breathX + (Math.random() - 0.5) * shake,
      baseY + breathY + (Math.random() - 0.5) * shake,
      baseZ
    );
    // Lift portrait framing so bottom controls never overlap the carpet or tassels on short viewports
    const lookYOffset = aspect < 0.72 ? -0.24 : aspect < 1.05 ? 0.14 : 0.38;
    this.camera.lookAt(0, RUG_CENTER_Y + lookYOffset, 0);

    // Smoothly track aim target with pressure gun & spring recoil
    const lerpAlpha = 1 - Math.exp(-16 * dt);
    this.smoothedAimTarget.lerp(this.aimWorldTarget, lerpAlpha);
    this.gunPivot.lookAt(this.smoothedAimTarget);

    this.recoil = THREE.MathUtils.damp(this.recoil, 0, 14, dt);
    this.gunBody.position.z = -this.recoil * 0.085;
    this.gunTrigger.rotation.x = isSpraying ? -0.46 : -0.22;

    // Water jet volumetric beam & outer translucent fan mist cone update
    const targetJetOpacity = isSpraying ? 1.0 : 0.0;
    const isFoamActive = this.mode === 'detail' && this.tool === 'foam' ? 1.0 : 0.0;
    this.jetOpacity = THREE.MathUtils.damp(this.jetOpacity, targetJetOpacity, 22, dt);
    this.jetMat.uniforms.uTime.value = this.elapsedClock;
    this.jetMat.uniforms.uOpacity.value = this.jetOpacity;
    this.jetMat.uniforms.uFoamMode.value = isFoamActive;
    this.mistMat.uniforms.uTime.value = this.elapsedClock;
    this.mistMat.uniforms.uOpacity.value = this.jetOpacity;
    this.mistMat.uniforms.uFoamMode.value = isFoamActive;
    if (this.gunTipRingMat) {
      if (isFoamActive > 0.5) {
        this.gunTipRingMat.color.setHex(0xdcf5ff);
        this.gunTipRingMat.emissive.setHex(0x418fa8);
      } else {
        this.gunTipRingMat.color.setHex(0xff7362);
        this.gunTipRingMat.emissive.setHex(0x4d140e);
      }
    }

    const params = computeFlowParams(this.flow);
    if (this.jetOpacity > 0.02) {
      this.jetMesh.visible = true;
      this.mistMesh.visible = true;
      this.nozzleTip.getWorldPosition(_vA);
      _vB.copy(this.smoothedAimTarget);
      _vB.z += 0.03;

      _vC.addVectors(_vA, _vB).multiplyScalar(0.5);
      _dir.subVectors(_vB, _vA);
      const len = Math.max(0.1, _dir.length());
      _dir.normalize();

      this.jetMesh.position.copy(_vC);
      _quat.setFromUnitVectors(_upY, _dir);
      this.jetMesh.quaternion.copy(_quat);
      const rScale = params.jetRadius * (isSpraying ? 1.0 + Math.sin(this.elapsedClock * 50) * 0.08 : 0.6) * (isFoamActive > 0.5 ? 1.38 : 1.0);
      this.jetMesh.scale.set(rScale * 1.4, len, rScale * 1.4);

      this.mistMesh.position.copy(_vC);
      this.mistMesh.quaternion.copy(_quat);
      const mistW = params.mistSpread * (isFoamActive > 0.5 ? 1.42 : 1.0);
      this.mistMesh.scale.set(mistW, len, mistW * 0.45);

      this.impactRing.position.set(_vB.x, _vB.y, RUG_Z + 0.048);
      const ringR =
        (isFoamActive > 0.5 ? params.foamRadiusUv : params.brushRadiusUv) *
        RUG_WIDTH *
        (this.burstTimer > 0 ? 1.45 : 0.95);
      this.impactRing.scale.set(ringR, ringR, 1);
      this.impactRingMat.opacity = this.jetOpacity * (isFoamActive > 0.5 ? 0.72 : 0.58);
    } else {
      this.jetMesh.visible = false;
      this.mistMesh.visible = false;
      this.impactRingMat.opacity = 0;
    }

    // Update splash droplet particles in-place (zero GC)
    let anyAlive = false;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      if (this.pLife[i] <= 0) continue;
      anyAlive = true;
      this.pLife[i] -= dt;
      const i3 = i * 3;
      if (this.pLife[i] <= 0) {
        this.pPos[i3 + 1] = -99;
        continue;
      }
      this.pVel[i3 + 1] -= 7.8 * dt; // Gravity
      this.pVel[i3] *= 1 - 1.5 * dt; // Air drag
      this.pVel[i3 + 2] *= 1 - 1.4 * dt;

      this.pPos[i3] += this.pVel[i3] * dt;
      this.pPos[i3 + 1] += this.pVel[i3 + 1] * dt;
      this.pPos[i3 + 2] += this.pVel[i3 + 2] * dt;
    }
    if (anyAlive) {
      this.particlePoints.geometry.attributes.position.needsUpdate = true;
    }

    // Gentle sway on bottom cotton fringe tassels
    if (this.fringeMesh) {
      this.fringeMesh.rotation.x = Math.sin(this.elapsedClock * 1.2) * 0.015;
    }

    this.pushHudSnapshot(false);
    this.renderer.render(this.scene, this.camera);
    this.scheduleNextTick();
  }

  public dispose(): void {
    this.isDisposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    this.audio.dispose();

    const el = this.renderer.domElement;
    el.removeEventListener('pointerdown', this.handlePointerDown);
    el.removeEventListener('dblclick', this.handleDblClick);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerUp);
    window.removeEventListener('blur', this.handleBlur);
    document.removeEventListener('visibilitychange', this.handleBlur);
    el.removeEventListener('webglcontextlost', this.handleContextLost);
    this.resizeObserver?.disconnect();

    this.disposableGeos.forEach((g) => g.dispose());
    this.disposableMats.forEach((m) => m.dispose());
    this.disposableTexs.forEach((t) => t.dispose());
    this.pmremGenerator.dispose();
    this.renderer.dispose();
    if (el.parentNode) el.parentNode.removeChild(el);
  }
}
