// ============================================================
// ANIME MULTIVERSE CLASH 3D — Core Game Engine, Camera & Controls
// Controls:
//  - WASD: Move relative to camera | Q: Dash (5 EN) | Space: Jump | Shift: Block
//  - 1, 2, 3, 4: Character Skills | 5: Ultimate | Left Click (M1): Basic Attack
//  - F (50 EN): Transform / Awaken | Hold G: Charge Ki | Click on-screen skill wheel anytime!
//  - Mouse + Arrow Keys: Rotate Camera | R: Switch Camera Mode | L: Lock Mouse 360°
// ============================================================
window.AnimeArena = window.AnimeArena || {};

const CAMERA_MODES = [
  { id: 'lock_tps', label: 'Sau Lưng (Khóa Mục Tiêu)' },
  { id: 'free_tps', label: 'Tự Do 360° (Chuột & Phím)' },
  { id: 'side_25d', label: 'Đối Kháng Ngang (2.5D)' },
  { id: 'close_ots', label: 'Cận Cảnh Vai (Action)' }
];

const LOADING_TIPS = [
  'Nhấn [Q] (tốn 5 EN) để Lướt Nhanh (Dash) né đòn hoặc áp sát đối thủ chớp nhoáng!',
  'Giữ [G] hoặc tâm Vòng Chiêu để Vận Công hồi năng lượng siêu tốc (+36/giây) và bùng hào quang!',
  'Khi đủ 50 Năng Lượng, Quả Cầu Nộ [F] ở góc phải sẽ phát sáng rực rỡ — bấm ngay để Biến Hình!',
  'Nhấn [R] bất kỳ lúc nào để chuyển giữa 4 góc quay điện ảnh (Khóa Mục Tiêu, 360°, 2.5D, Cận Cảnh).',
  'Giữ [Shift] để Phòng Thủ chặn đòn nặng — phản công đúng nhịp để nối chuỗi Hit Combo cực đại!',
  'Kết hợp đánh thường [Chuột Trái / M1] cùng kỹ năng [1–4] và Tuyệt Chiêu [5] để phá giáp và dứt điểm đối thủ!'
];

class AnimeArenaGame {
  constructor() {
    if (THREE.ColorManagement) {
      THREE.ColorManagement.legacyMode = false;
    }
    this.canvas = document.getElementById('game-canvas');
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputEncoding = THREE.sRGBEncoding;
    if ('outputColorSpace' in this.renderer && THREE.SRGBColorSpace) {
      this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    }
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.00;

    this.scene = new THREE.Scene();
    this.scene.environment = this.createStudioEnvironment();
    this.camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.2, 600);

    // Cinematic Post-Processing Pipeline (HDR EffectComposer + RenderPass + Selective UnrealBloomPass + ACES/sRGB OutputPass)
    this.composer = null;
    this.renderPass = null;
    this.bloomPass = null;
    this.outputPass = null;
    this.bloomEnabled = true;
    this.initPostProcessing();

    this.arena = new window.AnimeArena.ArenaBuilder(this.scene);
    this.combat = new window.AnimeArena.CombatEngine(this.scene, this);
    this.ai = new window.AnimeArena.BotAI();
    this.net = new window.AnimeArena.NetworkManager();

    // Game State
    this.inMatch = false;
    this.matchOver = false;
    this.mode = 'solo'; // 'solo' | 'online'
    this.selectedP1Char = 'jinwoo';
    this.selectedP2Char = 'gilgamesh';
    this.selectedArena = 'final_valley';
    this.remoteChar = 'gilgamesh';
    this.localReady = false;
    this.remoteReady = false;

    this.fighters = [];
    this.localPlayer = null;
    this.remotePlayer = null;

    // Input & Camera State
    this.keys = {};
    this.camModeIndex = 0;
    this.camYaw = 0;
    this.camPitch = 0.26;
    this.camOffsetYaw = 0;
    this.isRightDragging = false;
    this.pointerLocked = false;
    this.lastMouseX = 0;
    this.lastMouseY = 0;
    this.mouseNormX = 0;
    this.mouseNormY = 0;
    this.shakeAmount = 0;
    this.hitstopTimer = 0;
    this.netSyncAccum = 0;
    this.matchTimer = 180;
    this.chargeVfxAccum = 0;
    this.chargeSfxAccum = 0;
    this.hudChargeHeld = false;
    this.dummyTotalDmg = 0;
    this.dummyMaxHit = 0;
    this.p1HpTrailPct = 100;
    this.p2HpTrailPct = 100;
    this.p1TrailDelay = 0;
    this.p2TrailDelay = 0;
    this._lastP1HpPct = 100;
    this._lastP2HpPct = 100;
    this._loadingRafId = null;
    this._loadingFadeTimeout = null;
    this._loadingTipIndex = 0;

    // Sparking! ZERO Character Select & Real 3D Base Portrait Cache
    this.charSelectOpen = false;
    this.activePickSlot = 'p1';
    this.selectedMenuMode = 'solo';
    this.basePortraits = {};
    this._portraitRefreshQueue = new Set();
    this._portraitRefreshTimer = null;
    this._isDrainingPortraitQueue = false;
    this._isSnapshottingPortrait = false;
    this.previewFighters = [];
    this.previewSwapFlashes = [];
    this.previewStageGroup = new THREE.Group();
    this.scene.add(this.previewStageGroup);

    // Preview background arena + iconic planted Hero Sword while on Title Screen
    this.arena.build(this.selectedArena);
    this.titleSwordGroup = null;
    this.titleSunMotes = [];
    this.buildTitleHeroSword();
    this.previewAngle = 0;

    this.clock = new THREE.Clock();
    this.elapsed = 0;
    this.fighterElapsed = 0;

    this.bindInputs();
    this.bindNetwork();
    this.bindUI();
    this.animate();
  }

  initPostProcessing() {
    try {
      if (THREE.EffectComposer && THREE.RenderPass && THREE.UnrealBloomPass && THREE.ShaderPass) {
        const w = window.innerWidth;
        const h = window.innerHeight;
        const canHalfFloat = !!(
          THREE.HalfFloatType &&
          this.renderer.capabilities &&
          (this.renderer.capabilities.isWebGL2 || this.renderer.extensions.get('EXT_color_buffer_half_float'))
        );
        const renderTarget = new THREE.WebGLRenderTarget(w, h, {
          minFilter: THREE.LinearFilter,
          magFilter: THREE.LinearFilter,
          format: THREE.RGBAFormat,
          type: canHalfFloat ? THREE.HalfFloatType : THREE.UnsignedByteType
        });

        this.composer = new THREE.EffectComposer(this.renderer, renderTarget);
        if (typeof this.composer.setPixelRatio === 'function') {
          this.composer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        }
        this.composer.setSize(w, h);

        this.renderPass = new THREE.RenderPass(this.scene, this.camera);
        this.composer.addPass(this.renderPass);

        // Crisp daylight HDR threshold (1.15) on HalfFloat buffer so ONLY glowing eyes, sun glare,
        // energy beams, sparks & skill trails bloom — zero haze on grass, sky, clouds, or fighters!
        this.bloomPass = new THREE.UnrealBloomPass(
          new THREE.Vector2(w, h),
          0.32,
          0.30,
          1.15
        );
        this.composer.addPass(this.bloomPass);

        // Final Output Pass: ACESFilmicToneMapping + Linear-to-sRGB encoding to screen
        const outputShader = {
          uniforms: {
            tDiffuse: { value: null },
            exposure: { value: 1.00 }
          },
          vertexShader: [
            'varying vec2 vUv;',
            'void main() {',
            '  vUv = uv;',
            '  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);',
            '}'
          ].join('\n'),
          fragmentShader: [
            'uniform sampler2D tDiffuse;',
            'uniform float exposure;',
            'varying vec2 vUv;',
            'vec3 RRTAndODTFit(vec3 v) {',
            '  vec3 a = v * (v + 0.0245786) - 0.000090537;',
            '  vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081;',
            '  return a / b;',
            '}',
            'vec3 acesFilmicToneMap(vec3 color, float expVal) {',
            '  mat3 ACESInputMat = mat3(',
            '    0.59719, 0.07600, 0.02840,',
            '    0.35458, 0.90834, 0.13383,',
            '    0.04823, 0.01566, 0.83777',
            '  );',
            '  mat3 ACESOutputMat = mat3(',
            '     1.60475, -0.10208, -0.00327,',
            '    -0.53108,  1.10813, -0.07276,',
            '    -0.07367, -0.00605,  1.07602',
            '  );',
            '  color *= expVal / 0.6;',
            '  color = ACESInputMat * color;',
            '  color = RRTAndODTFit(color);',
            '  color = ACESOutputMat * color;',
            '  return clamp(color, 0.0, 1.0);',
            '}',
            'vec3 linearToSRGB(vec3 c) {',
            '  vec3 safeC = max(c, vec3(0.0000001));',
            '  return mix(c * 12.92, 1.055 * pow(safeC, vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c));',
            '}',
            'void main() {',
            '  vec4 texel = texture2D(tDiffuse, vUv);',
            '  vec3 mapped = acesFilmicToneMap(max(texel.rgb, vec3(0.0)), exposure);',
            '  vec3 srgb = linearToSRGB(mapped);',
            '  gl_FragColor = vec4(srgb, texel.a);',
            '}'
          ].join('\n')
        };
        this.outputPass = new THREE.ShaderPass(outputShader);
        if (this.outputPass.material) {
          this.outputPass.material.toneMapped = false;
        }
        this.composer.addPass(this.outputPass);
      }
    } catch (err) {
      console.warn('[AnimeArena] Post-processing disabled, falling back to WebGLRenderer:', err);
      this.composer = null;
      this.renderPass = null;
      this.bloomPass = null;
      this.outputPass = null;
    }
  }

  // Build Studio-Grade Procedural IBL Environment Map for real glossy reflections on gold armor, hair, water & glass!
  createStudioEnvironment() {
    try {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      pmrem.compileEquirectangularShader();
      const envScene = new THREE.Scene();

      // Stylized Daylight Anime Sky Gradient Sphere inside environment dome
      const c = document.createElement('canvas');
      c.width = 256; c.height = 128;
      const ctx = c.getContext('2d');
      const g = ctx.createLinearGradient(0, 0, 0, 128);
      g.addColorStop(0.0, '#3898e0');
      g.addColorStop(0.32, '#8fd4f5');
      g.addColorStop(0.50, '#f5ebd0');
      g.addColorStop(0.58, '#3b5932');
      g.addColorStop(1.0, '#23381e');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 256, 128);
      const skyTex = new THREE.CanvasTexture(c);
      skyTex.encoding = THREE.sRGBEncoding;
      if ('colorSpace' in skyTex && THREE.SRGBColorSpace) {
        skyTex.colorSpace = THREE.SRGBColorSpace;
      }
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(40, 24, 16),
        new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide })
      );
      envScene.add(dome);

      // Moderate Daylight Softbox Panels so gold armor & hair catch crisp natural highlights without washing out grass or skin
      const panels = [
        { pos: [-16, 20, 14], size: [10, 7], col: 0xc7b998, rot: [0.65, 0.55, 0] },
        { pos: [18, 14, 10], size: [9, 6], col: 0x6da9cc, rot: [0.4, -0.85, 0] },
        { pos: [0, 16, -20], size: [12, 6], col: 0x9e8c5c, rot: [-0.55, 0, 0] },
        { pos: [0, -14, 0], size: [24, 24], col: 0x2f4a28, rot: [-Math.PI / 2, 0, 0] }
      ];
      panels.forEach((p) => {
        const m = new THREE.Mesh(
          new THREE.PlaneGeometry(p.size[0], p.size[1]),
          new THREE.MeshBasicMaterial({ color: p.col, side: THREE.DoubleSide })
        );
        m.position.set(p.pos[0], p.pos[1], p.pos[2]);
        m.rotation.set(p.rot[0], p.rot[1], p.rot[2]);
        envScene.add(m);
      });

      const rt = pmrem.fromScene(envScene, 0.04);
      pmrem.dispose();
      return rt.texture;
    } catch (_) {
      return null;
    }
  }

  // ============================================================
  // AAA TITLE SCREEN 3D BACKDROP — PLANTED HERO SWORD & SUN MOTES
  // ============================================================
  buildTitleHeroSword() {
    if (this.titleSwordGroup) {
      this.scene.remove(this.titleSwordGroup);
    }
    const group = new THREE.Group();
    group.position.set(4.2, 0, 1.8);

    // Subtle mossy grass mound + weathered stones at sword entry point
    const moundGeo = new THREE.CylinderGeometry(1.05, 1.75, 0.28, 18);
    const moundMat = new THREE.MeshStandardMaterial({
      color: 0x4b7d2c,
      roughness: 0.9,
      metalness: 0.02
    });
    const mound = new THREE.Mesh(moundGeo, moundMat);
    mound.position.y = 0.08;
    mound.receiveShadow = true;
    group.add(mound);

    const rockMat = new THREE.MeshStandardMaterial({
      color: 0x64707a,
      roughness: 0.88,
      metalness: 0.05
    });
    const rockSpecs = [
      { pos: [-0.82, 0.16, 0.48], scale: [0.45, 0.26, 0.36], rot: [0.2, 0.5, 0.1] },
      { pos: [0.76, 0.14, -0.35], scale: [0.38, 0.22, 0.32], rot: [-0.15, 1.1, 0.2] },
      { pos: [-0.25, 0.11, -0.78], scale: [0.34, 0.18, 0.28], rot: [0.1, -0.4, -0.15] }
    ];
    rockSpecs.forEach((rk) => {
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.7, 0), rockMat);
      rock.position.set(rk.pos[0], rk.pos[1], rk.pos[2]);
      rock.scale.set(rk.scale[0], rk.scale[1], rk.scale[2]);
      rock.rotation.set(rk.rot[0], rk.rot[1], rk.rot[2]);
      rock.castShadow = true;
      rock.receiveShadow = true;
      group.add(rock);
    });

    // Stylized sunlit emerald-gold grass tuft blades ringing the planted sword
    const grassBladeGeo = new THREE.ConeGeometry(0.085, 0.82, 4);
    grassBladeGeo.translate(0, 0.41, 0);
    const grassColors = [0x6bb832, 0x8ad042, 0x529b2c, 0xa8cf45];
    this.titleGrassBlades = [];
    for (let i = 0; i < 26; i++) {
      const ang = (i / 26) * Math.PI * 2 + (i % 3) * 0.14;
      const rad = 0.48 + (i % 4) * 0.34;
      const mat = new THREE.MeshStandardMaterial({
        color: grassColors[i % grassColors.length],
        roughness: 0.84,
        metalness: 0.02
      });
      const blade = new THREE.Mesh(grassBladeGeo, mat);
      blade.position.set(Math.cos(ang) * rad, 0.05, Math.sin(ang) * rad);
      const tiltX = (Math.random() - 0.5) * 0.42;
      const tiltZ = (Math.random() - 0.5) * 0.42;
      blade.rotation.set(tiltX, ang, tiltZ);
      blade.scale.set(0.85 + (i % 3) * 0.22, 0.72 + (i % 4) * 0.24, 0.85);
      blade.userData.baseRotZ = tiltZ;
      blade.userData.phase = i * 0.65;
      group.add(blade);
      this.titleGrassBlades.push(blade);
    }

    // Iconic Crimson-Gold Ring-Hilted Anime Hero Greatsword (tilted dramatically into the meadow)
    const swordPivot = new THREE.Group();
    swordPivot.position.set(0, 0.14, 0);
    swordPivot.rotation.set(0.09, -0.34, 0.26);

    const crimsonMetal = new THREE.MeshStandardMaterial({
      color: 0xc8242e,
      metalness: 0.58,
      roughness: 0.28,
      envMapIntensity: 1.05
    });
    const darkSteel = new THREE.MeshStandardMaterial({
      color: 0x262936,
      metalness: 0.72,
      roughness: 0.32
    });
    const goldAccent = new THREE.MeshStandardMaterial({
      color: 0xebb134,
      metalness: 0.78,
      roughness: 0.24,
      envMapIntensity: 1.15
    });
    const coreGlowMat = new THREE.MeshStandardMaterial({
      color: 0xfff5d6,
      emissive: 0xffd269,
      emissiveIntensity: 1.65,
      roughness: 0.18,
      metalness: 0.1
    });

    // Lower planted blade body (plunged tip-first into the ground)
    const bladeMain = new THREE.Mesh(new THREE.BoxGeometry(0.42, 2.35, 0.11), crimsonMetal);
    bladeMain.position.y = 1.05;
    bladeMain.castShadow = true;
    swordPivot.add(bladeMain);

    // Inner steel fuller & bevel edges along blade
    const edgeLeft = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.28, 0.06), darkSteel);
    edgeLeft.position.set(-0.23, 1.02, 0);
    swordPivot.add(edgeLeft);
    const edgeRight = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.28, 0.06), darkSteel);
    edgeRight.position.set(0.23, 1.02, 0);
    swordPivot.add(edgeRight);

    // Subtle glowing rune line down the blade spine
    const runeStrip = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.78, 0.13), coreGlowMat);
    runeStrip.position.y = 1.12;
    swordPivot.add(runeStrip);

    // Ornate Circular Energy Ring Core (centerpiece silhouette like the reference!)
    const ringHousing = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.125, 14, 36), crimsonMetal);
    ringHousing.position.y = 2.66;
    ringHousing.castShadow = true;
    swordPivot.add(ringHousing);

    const ringGoldRim = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.042, 10, 32), goldAccent);
    ringGoldRim.position.y = 2.66;
    swordPivot.add(ringGoldRim);

    const ringEnergy = new THREE.Mesh(new THREE.TorusGeometry(0.41, 0.036, 10, 32), coreGlowMat);
    ringEnergy.position.y = 2.66;
    swordPivot.add(ringEnergy);
    this.titleSwordCore = ringEnergy;

    // Sculpted side wing flanges flanking the circular ring
    const wingGeo = new THREE.BoxGeometry(0.16, 0.92, 0.14);
    const leftWing = new THREE.Mesh(wingGeo, crimsonMetal);
    leftWing.position.set(-0.58, 2.34, 0);
    leftWing.rotation.z = -0.22;
    swordPivot.add(leftWing);

    const rightWing = new THREE.Mesh(wingGeo, crimsonMetal);
    rightWing.position.set(0.58, 2.34, 0);
    rightWing.rotation.z = 0.22;
    swordPivot.add(rightWing);

    // Upper angled hilt arm & wrapped grip rising above the circular core
    const hiltStem = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.105, 1.18, 10), darkSteel);
    hiltStem.position.set(-0.08, 3.68, 0);
    hiltStem.rotation.z = 0.12;
    hiltStem.castShadow = true;
    swordPivot.add(hiltStem);

    const hiltGuardBar = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.02, 0.14), crimsonMetal);
    hiltGuardBar.position.set(0.06, 3.55, 0);
    hiltGuardBar.rotation.z = 0.16;
    swordPivot.add(hiltGuardBar);

    const pommel = new THREE.Mesh(new THREE.OctahedronGeometry(0.17, 0), goldAccent);
    pommel.position.set(-0.16, 4.30, 0);
    swordPivot.add(pommel);

    group.add(swordPivot);

    // Warm golden-hour backlit halo light behind the circular sword core
    const backHaloLight = new THREE.PointLight(0xffbe55, 1.9, 16, 1.6);
    backHaloLight.position.set(0.6, 2.8, -1.6);
    group.add(backHaloLight);
    this.titleHaloLight = backHaloLight;

    // Floating warm golden-hour sunlight dust motes drifting across the meadow
    this.titleSunMotes = [];
    const moteGeo = new THREE.SphereGeometry(0.055, 6, 6);
    for (let i = 0; i < 48; i++) {
      const moteMat = new THREE.MeshBasicMaterial({
        color: i % 3 === 0 ? 0xfff5c2 : 0xffcb66,
        transparent: true,
        opacity: 0.45 + Math.random() * 0.45,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false
      });
      const mote = new THREE.Mesh(moteGeo, moteMat);
      const bx = (Math.random() - 0.5) * 14;
      const by = 0.4 + Math.random() * 5.2;
      const bz = (Math.random() - 0.5) * 10;
      mote.position.set(bx, by, bz);
      const s = 0.55 + Math.random() * 1.15;
      mote.scale.setScalar(s);
      mote.userData = {
        bx,
        by,
        bz,
        speed: 0.25 + Math.random() * 0.45,
        phase: Math.random() * Math.PI * 2,
        driftX: 0.35 + Math.random() * 0.65
      };
      group.add(mote);
      this.titleSunMotes.push(mote);
    }

    this.titleSwordGroup = group;
    this.scene.add(group);
  }

  setTitleBackdropVisible(visible) {
    if (this.titleSwordGroup) {
      this.titleSwordGroup.visible = !!visible;
    }
  }

  updateTitleBackdrop(dt) {
    if (!this.titleSwordGroup || !this.titleSwordGroup.visible) return;
    const t = this.elapsed;
    if (this.titleSwordCore && this.titleSwordCore.material) {
      this.titleSwordCore.material.emissiveIntensity = 1.45 + Math.sin(t * 2.2) * 0.32;
    }
    if (this.titleHaloLight) {
      this.titleHaloLight.intensity = 1.75 + Math.sin(t * 1.8) * 0.35;
    }
    if (this.titleGrassBlades) {
      for (let i = 0; i < this.titleGrassBlades.length; i++) {
        const b = this.titleGrassBlades[i];
        b.rotation.z = b.userData.baseRotZ + Math.sin(t * 2.1 + b.userData.phase) * 0.08;
      }
    }
    for (let i = 0; i < this.titleSunMotes.length; i++) {
      const m = this.titleSunMotes[i];
      const u = m.userData;
      m.position.x = u.bx + Math.sin(t * u.speed + u.phase) * u.driftX;
      m.position.y = 0.35 + ((u.by + t * u.speed * 0.55) % 5.4);
      m.position.z = u.bz + Math.cos(t * u.speed * 0.8 + u.phase) * 0.45;
      m.material.opacity = 0.32 + 0.52 * (0.5 + 0.5 * Math.sin(t * 1.9 + u.phase));
    }
  }

  // ============================================================
  // SPARKING! ZERO 3D BASE-FORM PORTRAIT SNAPSHOTTER & SHOWCASE STAGE
  // ============================================================
  ensureBasePortraits() {
    const needed = Object.keys(window.AnimeArena.CHARACTERS).concat(['dummy']);
    const missing = needed.filter((id) => !this.basePortraits[id]);
    if (missing.length === 0) return;
    this.generateBasePortraits(missing);
  }

  generateBasePortraits(charIds, hydratedVisualsMap) {
    const ids = charIds || Object.keys(window.AnimeArena.CHARACTERS).concat(['dummy']);
    const size = 320;
    const rt = new THREE.WebGLRenderTarget(size, size, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      type: THREE.UnsignedByteType
    });
    rt.texture.encoding = THREE.sRGBEncoding;
    if ('colorSpace' in rt.texture && THREE.SRGBColorSpace) {
      rt.texture.colorSpace = THREE.SRGBColorSpace;
    }

    const miniScene = new THREE.Scene();
    if (this.scene.environment) {
      miniScene.environment = this.scene.environment;
    }
    const hemi = new THREE.HemisphereLight(0x9ed4ff, 0x3b4a36, 0.65);
    miniScene.add(hemi);
    const keyLight = new THREE.DirectionalLight(0xfff4dc, 1.05);
    keyLight.position.set(2.4, 4.2, 4.6);
    miniScene.add(keyLight);
    const coolRim = new THREE.DirectionalLight(0x38bdf8, 0.78);
    coolRim.position.set(-3.4, 3.0, -3.0);
    miniScene.add(coolRim);
    const warmRim = new THREE.DirectionalLight(0xfb923c, 0.68);
    warmRim.position.set(3.4, 2.5, -3.0);
    miniScene.add(warmRim);

    const cam = new THREE.PerspectiveCamera(34, 1, 0.1, 30);
    const pixels = new Uint8Array(size * size * 4);
    const scratchCanvas = document.createElement('canvas');
    scratchCanvas.width = size;
    scratchCanvas.height = size;
    const scratchCtx = scratchCanvas.getContext('2d');
    const imgData = scratchCtx.createImageData(size, size);

    const finalCanvas = document.createElement('canvas');
    finalCanvas.width = size;
    finalCanvas.height = size;
    const finalCtx = finalCanvas.getContext('2d');

    const prevRT = this.renderer.getRenderTarget();
    const prevClearColor = new THREE.Color();
    this.renderer.getClearColor(prevClearColor);
    const prevClearAlpha = this.renderer.getClearAlpha();
    const prevShadowAuto = this.renderer.shadowMap.autoUpdate;

    try {
      this.renderer.shadowMap.autoUpdate = false;
      this.renderer.setRenderTarget(rt);
      this.renderer.setClearColor(0x000000, 0);

      for (const charId of ids) {
        if (!hydratedVisualsMap && this.basePortraits[charId]) continue;
        const visual = (hydratedVisualsMap && hydratedVisualsMap[charId])
          ? hydratedVisualsMap[charId]
          : window.AnimeArena.modelFactory.createFighterVisual(charId, false, null);
        if (typeof window.AnimeArena.modelFactory.applyFormVisual === 'function') {
          window.AnimeArena.modelFactory.applyFormVisual(visual, 0);
        }
        if (visual && typeof visual.setFaceExpression === 'function') {
          visual.setFaceExpression('idle');
        }

        visual.root.position.set(0, 0, 0);
        // Reset default studio lighting per fighter
        hemi.intensity = 0.65;
        keyLight.intensity = 1.05;
        coolRim.color.setHex(0x38bdf8);
        coolRim.intensity = 0.78;
        warmRim.intensity = 0.68;

        if (charId === 'jinwoo') {
          // Heroic Solo Leveling bust framing for spiky ha.obj hair + sharp face_f1_idle.jpg + coat collar
          visual.root.rotation.set(0, -0.15, 0);
          cam.position.set(0.06, 2.26, 2.58);
          cam.lookAt(0, 2.12, 0);
          hemi.intensity = 0.72;
          keyLight.intensity = 1.22;
          coolRim.color.setHex(0xa78bfa);
          coolRim.intensity = 1.35;
          warmRim.intensity = 0.72;
        } else if (charId === 'kaido') {
          // Heroic Yonko bust framing for real kaido_mau_*.glb (wild ribbon crown hair, curved white horns, roaring face, mustache & upper chest)
          visual.root.rotation.set(0, -0.16, 0);
          cam.position.set(0.06, 3.25, 4.15);
          cam.lookAt(0, 3.05, 0);
          hemi.intensity = 0.74;
          keyLight.intensity = 1.22;
          coolRim.color.setHex(0x818cf8);
          coolRim.intensity = 1.38;
          warmRim.intensity = 0.85;
        } else if (charId === 'asta') {
          // Heroic Black Clover Anti-Magic bust framing (spiky ash-blond hair, Black Bulls headband, emerald eyes, red collar & cloak)
          visual.root.rotation.set(0, -0.16, 0);
          cam.position.set(0.06, 2.34, 2.68);
          cam.lookAt(0, 2.18, 0);
          hemi.intensity = 0.72;
          keyLight.intensity = 1.18;
          coolRim.color.setHex(0xf87171);
          coolRim.intensity = 1.28;
          warmRim.intensity = 0.78;
        } else if (charId === 'levi') {
          // Balanced 1:1 close-up anime bust framing showing full hair crown, face & olive cloak collar!
          visual.root.rotation.set(0, -0.04, 0);
          cam.position.set(0.01, 2.34, 1.38);
          cam.lookAt(0, 2.31, 0);
          hemi.intensity = 0.80;
          keyLight.intensity = 0.86;
          coolRim.color.setHex(0xe2e8f0);
          coolRim.intensity = 0.48;
          warmRim.intensity = 0.36;
        } else if (charId === 'dummy') {
          visual.root.rotation.set(0, -0.18, 0);
          cam.position.set(0, 2.22, 3.05);
          cam.lookAt(0, 2.08, 0);
        } else {
          visual.root.rotation.set(0, -0.22, 0);
          cam.position.set(0, 2.38, 2.52);
          cam.lookAt(0, 2.24, 0);
        }

        miniScene.add(visual.root);
        cam.updateMatrixWorld();

        // Warm-up render pass guarantees GPU texture uploads before final crisp readback
        this.renderer.clear(true, true, true);
        this.renderer.render(miniScene, cam);
        this.renderer.clear(true, true, true);
        this.renderer.render(miniScene, cam);
        this.renderer.readRenderTargetPixels(rt, 0, 0, size, size, pixels);

        miniScene.remove(visual.root);

        // Flip bottom-up WebGL readback vertically so portrait is 100% right-side up
        const rowBytes = size * 4;
        for (let y = 0; y < size; y++) {
          const srcOffset = y * rowBytes;
          const dstOffset = (size - 1 - y) * rowBytes;
          imgData.data.set(pixels.subarray(srcOffset, srcOffset + rowBytes), dstOffset);
        }
        scratchCtx.putImageData(imgData, 0, 0);

        // Composite over sleek Sparking! ZERO character-accented radial backdrop
        const ch = window.AnimeArena.CHARACTERS[charId];
        const accent = (ch && ch.themeColor) ? ch.themeColor : '#4ade80';
        const grad = finalCtx.createRadialGradient(size * 0.5, size * 0.36, 14, size * 0.5, size * 0.52, size * 0.74);
        if (charId === 'jinwoo') {
          grad.addColorStop(0.0, '#8b5cf6');
          grad.addColorStop(0.44, '#2e1065');
          grad.addColorStop(1.0, '#09071a');
        } else if (charId === 'kaido') {
          grad.addColorStop(0.0, '#0284c7');
          grad.addColorStop(0.45, '#1e1b4b');
          grad.addColorStop(1.0, '#070b16');
        } else if (charId === 'asta') {
          grad.addColorStop(0.0, '#dc2626');
          grad.addColorStop(0.45, '#290a14');
          grad.addColorStop(1.0, '#07060a');
        } else if (charId === 'levi') {
          grad.addColorStop(0.0, '#4c7554');
          grad.addColorStop(0.48, '#1b2b20');
          grad.addColorStop(1.0, '#070b09');
        } else {
          grad.addColorStop(0.0, accent);
          grad.addColorStop(0.42, '#16213c');
          grad.addColorStop(1.0, '#070b16');
        }
        finalCtx.clearRect(0, 0, size, size);
        finalCtx.fillStyle = grad;
        finalCtx.fillRect(0, 0, size, size);

        // Subtle diagonal anime speed accent line
        finalCtx.save();
        finalCtx.globalAlpha = 0.16;
        finalCtx.fillStyle = '#ffffff';
        finalCtx.beginPath();
        finalCtx.moveTo(size * 0.12, size);
        finalCtx.lineTo(size * 0.36, 0);
        finalCtx.lineTo(size * 0.44, 0);
        finalCtx.lineTo(size * 0.2, size);
        finalCtx.closePath();
        finalCtx.fill();
        finalCtx.restore();

        finalCtx.drawImage(scratchCanvas, 0, 0);
        this.basePortraits[charId] = finalCanvas.toDataURL('image/png');
      }
    } catch (err) {
      console.warn('[AnimeArena] Base portrait snapshot failed:', err);
    } finally {
      this.renderer.setRenderTarget(prevRT);
      this.renderer.setClearColor(prevClearColor, prevClearAlpha);
      this.renderer.shadowMap.autoUpdate = prevShadowAuto;
      rt.dispose();
    }
  }

  applyPortraitToDOM(charId) {
    const src = this.basePortraits[charId];
    if (!src) return;
    document.querySelectorAll(`#roster-grid .sz-char-card[data-char-id="${charId}"] .sz-card-portrait`).forEach((img) => {
      img.src = src;
    });
    if (this.selectedP1Char === charId) {
      const p1Preview = document.getElementById('preview-p1-img');
      if (p1Preview) p1Preview.src = src;
    }
    if (this.selectedMenuMode !== 'training' && this.selectedP2Char === charId) {
      const p2Preview = document.getElementById('preview-p2-img');
      if (p2Preview) p2Preview.src = src;
    }
    if (this.localPlayer && this.localPlayer.charId === charId) {
      const p1Hud = document.getElementById('p1-hud-portrait');
      if (p1Hud) p1Hud.src = src;
    }
    if (this.remotePlayer && this.remotePlayer.charId === charId) {
      const p2Hud = document.getElementById('p2-hud-portrait');
      if (p2Hud) p2Hud.src = src;
    }
  }

  enqueuePortraitRefresh(charId) {
    if (!charId) return;
    this._portraitRefreshQueue.add(charId);
    if (this._portraitRefreshTimer) clearTimeout(this._portraitRefreshTimer);
    this._portraitRefreshTimer = setTimeout(() => {
      this._portraitRefreshTimer = null;
      this.drainPortraitRefreshQueue();
    }, 120);
  }

  async drainPortraitRefreshQueue() {
    if (this._isDrainingPortraitQueue) return;
    this._isDrainingPortraitQueue = true;
    try {
      while (this._portraitRefreshQueue.size > 0) {
        const nextChar = this._portraitRefreshQueue.values().next().value;
        this._portraitRefreshQueue.delete(nextChar);
        await this.refreshBasePortraitAsync(nextChar);
      }
    } finally {
      this._isDrainingPortraitQueue = false;
      if (this._portraitRefreshQueue.size > 0 && !this._portraitRefreshTimer) {
        this._portraitRefreshTimer = setTimeout(() => {
          this._portraitRefreshTimer = null;
          this.drainPortraitRefreshQueue();
        }, 120);
      }
    }
  }

  areVisualTexturesReady(root) {
    let allReady = true;
    if (!root || typeof root.traverse !== 'function') return true;
    root.traverse((obj) => {
      if (!allReady || !obj.isMesh || !obj.material) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (let i = 0; i < mats.length; i++) {
        const m = mats[i];
        if (m && m.map && m.map.image) {
          const img = m.map.image;
          if ('complete' in img && (!img.complete || img.naturalWidth <= 0)) {
            allReady = false;
            return;
          }
        }
      }
    });
    return allReady;
  }

  isPortraitVisualHydrated(charId, visual) {
    const mf = window.AnimeArena.modelFactory;
    const ex = visual && visual.extra;
    if (charId === 'jinwoo') {
      return !!(
        ex &&
        ex.sjObjRefs &&
        ex.sjObjRefs.hairObj &&
        ex.sjObjRefs.headObj &&
        ex.sjObjRefs.f1Torso &&
        mf &&
        mf.sjFaceImagesReady
      );
    }
    if (charId === 'gilgamesh') {
      return !!(
        ex &&
        ex.gilObjRefs &&
        ex.gilObjRefs.hair &&
        (ex.gilObjRefs.headObj || ex.gilObjRefs.head) &&
        mf &&
        mf.gilFaceImagesReady
      );
    }
    if (charId === 'kaido') {
      const refs = ex && ex.kaidoObjRefs;
      if (!refs) return false;
      const hasMau = !!(refs.mauHead && refs.mauTorso && refs.mauLArm && refs.mauRArm);
      const hasAlias = !!(refs.headObj && refs.f1Torso && refs.hatsHead);
      return hasMau || hasAlias;
    }
    if (charId === 'asta') {
      const refs = ex && ex.astaObjRefs;
      return !!(refs && refs.f1Head && refs.f1Torso && refs.sword);
    }
    if (charId === 'levi') {
      return !!(mf && mf.leviFaceImagesReady && ex && ex.faceDecalMesh);
    }
    return true;
  }

  async refreshBasePortraitAsync(charId) {
    if (!charId) return;
    this._isSnapshottingPortrait = true;
    try {
      const mf = window.AnimeArena.modelFactory;
      const visual = mf.createFighterVisual(charId, false, null);

      // Poll up to 25 times (~50ms apart, max ~1.25s) until ALL OBJ meshes + face images + diffuse PNGs finish loading
      for (let attempt = 0; attempt < 25; attempt++) {
        if (typeof mf.whenAssetsReady === 'function') {
          await mf.whenAssetsReady();
        }
        if (this.isPortraitVisualHydrated(charId, visual) && this.areVisualTexturesReady(visual.root)) {
          await new Promise((resolve) => setTimeout(resolve, 25));
          break;
        }
        await new Promise((resolve) => setTimeout(resolve, 50));
      }

      if (typeof mf.applyFormVisual === 'function') {
        mf.applyFormVisual(visual, 0);
      }
      if (visual && typeof visual.setFaceExpression === 'function') {
        visual.setFaceExpression('idle');
      }

      this.generateBasePortraits([charId], { [charId]: visual });
      this.applyPortraitToDOM(charId);
    } catch (err) {
      console.warn('[AnimeArena] Async portrait refresh failed for', charId, err);
    } finally {
      this._isSnapshottingPortrait = false;
    }
  }

  clearCharacterPreviewStage() {
    while (this.previewStageGroup.children.length > 0) {
      const obj = this.previewStageGroup.children[0];
      this.previewStageGroup.remove(obj);
    }
    this.previewFighters = [];
    this.previewSwapFlashes = [];
  }

  spawnPreviewSwapFlash(x, z, colorHex) {
    const ringGeo = new THREE.RingGeometry(0.45, 0.92, 36);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: colorHex || 0xfde047,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false
    });
    const mesh = new THREE.Mesh(ringGeo, ringMat);
    mesh.position.set(x, 0.08, z);
    this.previewStageGroup.add(mesh);
    this.previewSwapFlashes.push({ mesh, life: 0.38, maxLife: 0.38 });
  }

  updateCharacterPreviewStage(flashSlot) {
    this.clearCharacterPreviewStage();
    if (!this.charSelectOpen || this.inMatch) return;

    const specs = [];
    if (this.selectedMenuMode === 'solo') {
      specs.push({ slot: 'p1', charId: this.selectedP1Char, x: -1.35, z: 0.15, yaw: 0.26, accent: 0x38bdf8 });
      specs.push({ slot: 'p2', charId: this.selectedP2Char, x: 1.35, z: 0.15, yaw: -0.26, accent: 0xf97316 });
    } else if (this.selectedMenuMode === 'training') {
      specs.push({ slot: 'p1', charId: this.selectedP1Char, x: -1.25, z: 0.15, yaw: 0.24, accent: 0x38bdf8 });
      specs.push({ slot: 'p2', charId: 'dummy', x: 1.45, z: -0.05, yaw: -0.24, accent: 0x4ade80 });
    } else {
      specs.push({ slot: 'p1', charId: this.selectedP1Char, x: 0.0, z: 0.2, yaw: 0.14, accent: 0x38bdf8 });
    }

    specs.forEach((sp) => {
      const visual = window.AnimeArena.modelFactory.createFighterVisual(sp.charId, false, null);
      if (typeof window.AnimeArena.modelFactory.applyFormVisual === 'function') {
        window.AnimeArena.modelFactory.applyFormVisual(visual, 0);
      }
      if (sp.charId === 'kaido') {
        // Preview stage ONLY: keep Kaido towering visibly over other fighters while horns stay inside top UI frame
        visual.root.scale.setScalar(1.22);
      }
      if (visual && typeof visual.setFaceExpression === 'function') {
        visual.setFaceExpression('idle');
      }
      visual.root.position.set(sp.x, 0, sp.z);
      visual.root.rotation.set(0, sp.yaw, 0);
      this.previewStageGroup.add(visual.root);

      // Sleek Sparking! ZERO glowing circular pedestal aura under each preview fighter
      const pedRing = new THREE.Mesh(
        new THREE.RingGeometry(0.82, 1.02, 40),
        new THREE.MeshBasicMaterial({
          color: sp.accent,
          transparent: true,
          opacity: 0.72,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          toneMapped: false
        })
      );
      pedRing.rotation.x = -Math.PI / 2;
      pedRing.position.set(sp.x, 0.04, sp.z);
      this.previewStageGroup.add(pedRing);

      const dummyState = {
        charId: sp.charId,
        isDummy: sp.charId === 'dummy',
        anim: 'idle',
        animTimer: 0,
        stunTimer: 0,
        blocking: false,
        charging: false,
        onGround: true,
        hp: 1000,
        maxHp: 1000,
        formIndex: 0,
        gilgameshImmortalTimer: 0,
        vel: new THREE.Vector3()
      };
      this.previewFighters.push({
        slot: sp.slot,
        charId: sp.charId,
        visual,
        fighterDummy: dummyState,
        pedRing,
        baseYaw: sp.yaw
      });

      if (flashSlot === sp.slot || flashSlot === 'both') {
        this.spawnPreviewSwapFlash(sp.x, sp.z, sp.slot === 'p1' ? 0xfde047 : 0xfb923c);
      }
    });
  }

  updateCharacterPreviewAnim(dt) {
    if (!this.charSelectOpen || this.inMatch) return;
    const t = this.elapsed;
    for (let i = 0; i < this.previewFighters.length; i++) {
      const pf = this.previewFighters[i];
      if (pf.visual) {
        if (pf.charId === 'kaido' && pf.visual.root.scale.x !== 1.22) {
          pf.visual.root.scale.setScalar(1.22);
        }
        window.AnimeArena.modelFactory.animateFighter(pf.visual, pf.fighterDummy, dt, t);
        pf.visual.root.rotation.y = pf.baseYaw + Math.sin(t * 0.75 + i * 1.8) * 0.07;
      }
      if (pf.pedRing) {
        pf.pedRing.rotation.z += dt * (pf.slot === 'p1' ? 0.55 : -0.55);
        const pulse = 0.96 + Math.sin(t * 2.6 + i) * 0.04;
        pf.pedRing.scale.set(pulse, pulse, 1);
      }
    }
    for (let i = this.previewSwapFlashes.length - 1; i >= 0; i--) {
      const fl = this.previewSwapFlashes[i];
      fl.life -= dt;
      if (fl.life <= 0) {
        this.previewStageGroup.remove(fl.mesh);
        if (fl.mesh.geometry) fl.mesh.geometry.dispose();
        if (fl.mesh.material) fl.mesh.material.dispose();
        this.previewSwapFlashes.splice(i, 1);
      } else {
        const p = 1 - fl.life / fl.maxLife;
        const s = 1 + p * 2.4;
        fl.mesh.scale.set(s, s, 1);
        fl.mesh.material.opacity = (1 - p) * 0.9;
      }
    }
  }

  // ============================================================
  // FIGHTER CREATION & MATCH LIFECYCLE
  // ============================================================
  createFighter(charId, spawnPos, yaw, isLocal) {
    const isDummy = charId === 'dummy';
    const cfg = isDummy
      ? { id: 'dummy', name: 'Người Rơm Tập Luyện', seriesTag: 'TRAINING DUMMY', stats: { maxHp: 5000, maxEnergy: 100, speed: 0, jumpForce: 0, baseDamage: 0, defense: 0 }, skills: [] }
      : (window.AnimeArena.CHARACTERS[charId] || window.AnimeArena.CHARACTERS.jinwoo);
    const visual = window.AnimeArena.modelFactory.createFighterVisual(charId, false, null);
    visual.root.position.copy(spawnPos);
    visual.root.rotation.y = yaw;
    this.scene.add(visual.root);

    return {
      charId,
      isDummy,
      dummyRegenDelay: 0,
      config: cfg,
      visual,
      isLocal,
      pos: spawnPos.clone(),
      vel: new THREE.Vector3(),
      targetNetPos: spawnPos.clone(),
      yaw,
      hp: cfg.stats.maxHp,
      maxHp: cfg.stats.maxHp,
      energy: 50,
      maxEnergy: cfg.stats.maxEnergy,
      formIndex: 0,
      gilgameshPassiveUsed: false,
      gilgameshImmortalTimer: 0,
      cooldowns: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 },
      dashCooldown: 0,
      dashTimer: 0,
      dashDir: new THREE.Vector3(0, 0, 1),
      onGround: true,
      jumpsLeft: 2,
      blocking: false,
      charging: false,
      anim: 'idle',
      animTimer: 0,
      stunTimer: 0,
      invulnerable: 0,
      awakenedTimer: 0,
      buffTimer: 0,
      comboStep: 0,
      hitCombo: 0,
      hitComboReset: 0,
      hitFlashFrames: 0,
      exprTimer: 0,
      _autoExpr: 'idle',
      _hadExprTimer: false
    };
  }

  clearFighters() {
    this.fighters.forEach((f) => {
      if (f.visual && f.visual.root) this.scene.remove(f.visual.root);
    });
    this.fighters = [];
    this.localPlayer = null;
    this.remotePlayer = null;
  }

  hideLoadingOverlayImmediate() {
    if (this._loadingRafId) {
      cancelAnimationFrame(this._loadingRafId);
      this._loadingRafId = null;
    }
    if (this._loadingFadeTimeout) {
      clearTimeout(this._loadingFadeTimeout);
      this._loadingFadeTimeout = null;
    }
    const overlay = document.getElementById('loading-overlay');
    if (overlay) {
      overlay.classList.add('hidden');
      overlay.classList.remove('fade-out');
    }
  }

  showLoadingTransition(p1Cfg, p2Cfg, arenaId, bannerText, bannerColor) {
    this.hideLoadingOverlayImmediate();
    const overlay = document.getElementById('loading-overlay');
    if (!overlay) {
      this.showSkillBanner(bannerText, bannerColor);
      return;
    }

    const arenaMeta = window.AnimeArena.ARENAS[arenaId] || { name: 'Đấu Trường Đa Vũ Trụ' };
    const p1NameEl = document.getElementById('load-p1-name');
    const p1SeriesEl = document.getElementById('load-p1-series');
    const p2NameEl = document.getElementById('load-p2-name');
    const p2SeriesEl = document.getElementById('load-p2-series');
    const arenaNameEl = document.getElementById('load-arena-name');
    const tipEl = document.getElementById('load-tip-text');
    const pctEl = document.getElementById('load-pct-text');
    const fillEl = document.getElementById('load-bar-fill');

    if (p1NameEl) p1NameEl.textContent = p1Cfg ? p1Cfg.name : 'Player 1';
    if (p1SeriesEl) p1SeriesEl.textContent = p1Cfg ? (p1Cfg.seriesTag || 'FIGHTER') : 'FIGHTER';
    if (p2NameEl) p2NameEl.textContent = p2Cfg ? p2Cfg.name : 'Opponent';
    if (p2SeriesEl) p2SeriesEl.textContent = p2Cfg ? (p2Cfg.seriesTag || 'OPPONENT') : 'OPPONENT';
    if (arenaNameEl) arenaNameEl.textContent = arenaMeta.name;
    if (tipEl) {
      tipEl.textContent = LOADING_TIPS[this._loadingTipIndex % LOADING_TIPS.length];
      this._loadingTipIndex += 1;
    }
    if (fillEl) fillEl.style.width = '0%';
    if (pctEl) pctEl.textContent = '0%';

    overlay.classList.remove('hidden', 'fade-out');

    const durationMs = 1250;
    let startTs = null;
    const step = (now) => {
      if (startTs === null) startTs = now;
      const t = Math.max(0, Math.min(1, (now - startTs) / durationMs));
      // Smooth anime ease-out curve for crisp loading progress
      const eased = 1 - Math.pow(1 - t, 2.2);
      const pct = Math.max(0, Math.min(100, Math.round(eased * 100)));
      if (fillEl) fillEl.style.width = `${pct}%`;
      if (pctEl) pctEl.textContent = `${pct}%`;

      if (t < 1) {
        this._loadingRafId = requestAnimationFrame(step);
      } else {
        this._loadingRafId = null;
        overlay.classList.add('fade-out');
        this._loadingFadeTimeout = setTimeout(() => {
          overlay.classList.add('hidden');
          overlay.classList.remove('fade-out');
          this._loadingFadeTimeout = null;
          if (this.inMatch) {
            this.showSkillBanner(bannerText, bannerColor);
          }
        }, 320);
      }
    };
    this._loadingRafId = requestAnimationFrame(step);
  }

  startMatch(mode, p1Char, p2Char, arenaId) {
    window.AnimeArena.sound.play('transform');
    this.mode = mode;
    this.selectedArena = arenaId;
    this.inMatch = true;
    this.matchOver = false;
    this.hitstopTimer = 0;
    this.matchTimer = 180;
    this.dummyTotalDmg = 0;
    this.dummyMaxHit = 0;
    this.p1HpTrailPct = 100;
    this.p2HpTrailPct = 100;
    this.p1TrailDelay = 0;
    this.p2TrailDelay = 0;
    this._lastP1HpPct = 100;
    this._lastP2HpPct = 100;

    // Hide Title Screen, Character Select Stage, Modals & Planted Hero Sword immediately
    this.charSelectOpen = false;
    this.clearCharacterPreviewStage();
    this.closeMenuPanels();
    this.setTitleBackdropVisible(false);
    document.getElementById('menu-overlay').classList.add('hidden');
    document.getElementById('ko-overlay').classList.add('hidden');

    this.ensureBasePortraits();
    this.combat.clear();
    this.clearFighters();
    this.arena.build(arenaId);

    const isHost = mode !== 'online' || this.net.role === 'host';
    const localChar = isHost ? p1Char : p2Char;
    const oppChar = mode === 'training' ? 'dummy' : (isHost ? p2Char : p1Char);

    const p1Pos = new THREE.Vector3(0, 0, 18);
    const p2Pos = new THREE.Vector3(0, 0, -18);

    const localSpawn = isHost ? p1Pos : p2Pos;
    const oppSpawn = isHost ? p2Pos : p1Pos;
    const localYaw = isHost ? Math.PI : 0;
    const oppYaw = isHost ? 0 : Math.PI;

    this.localPlayer = this.createFighter(localChar, localSpawn, localYaw, true);
    this.remotePlayer = this.createFighter(oppChar, oppSpawn, oppYaw, false);
    this.fighters = [this.localPlayer, this.remotePlayer];

    this.camYaw = localYaw;
    this.camOffsetYaw = 0;
    this.camPitch = 0.26;

    // Reset Red Acrylic HP trails immediately
    const p1Trail = document.getElementById('p1-hp-trail');
    const p2Trail = document.getElementById('p2-hp-trail');
    if (p1Trail) p1Trail.style.width = '100%';
    if (p2Trail) p2Trail.style.width = '100%';

    // Show HUD underneath Loading VS Screen
    document.getElementById('hud').classList.remove('hidden');

    this.buildSkillBarHUD();
    this.updateHUDNames();
    this.updateCameraBadge();
    this.updateRageOrbHUD(this.localPlayer);
    const dummyPanel = document.getElementById('dummy-stats-pill');
    if (dummyPanel) {
      dummyPanel.classList.toggle('hidden', mode !== 'training');
      dummyPanel.textContent = 'Tổng DMG: 0 | Max Hit: 0';
    }

    const bannerText = mode === 'training' ? 'CHẾ ĐỘ TẬP LUYỆN — ĐÁNH NGƯỜI RƠM!' : 'BẮT ĐẦU TRẬN ĐẤU!';
    const bannerColor = mode === 'training' ? '#4ade80' : '#38bdf8';
    this.showLoadingTransition(this.localPlayer.config, this.remotePlayer.config, arenaId, bannerText, bannerColor);
  }

  recordDummyDamage(dmg) {
    this.dummyTotalDmg += dmg;
    if (dmg > this.dummyMaxHit) this.dummyMaxHit = dmg;
    const el = document.getElementById('dummy-stats-pill');
    if (el) el.textContent = `Tổng DMG: ${this.dummyTotalDmg} | Max Hit: ${this.dummyMaxHit}`;
  }

  returnToMenu() {
    this.inMatch = false;
    this.matchOver = false;
    this.hitstopTimer = 0;
    this.hudChargeHeld = false;
    this.hideLoadingOverlayImmediate();
    if (document.pointerLockElement) {
      try { document.exitPointerLock(); } catch (_) {}
    }
    this.combat.clear();
    this.clearFighters();
    this.setTitleBackdropVisible(true);
    this.closeMenuPanels();
    document.getElementById('hud').classList.add('hidden');
    document.getElementById('ko-overlay').classList.add('hidden');
    document.getElementById('menu-overlay').classList.remove('hidden');
  }

  onFighterKO(winner, loser) {
    if (this.matchOver) return;
    this.matchOver = true;
    window.AnimeArena.sound.play('ko');
    this.addShake(1.1);
    if (winner && winner.visual && typeof winner.visual.setFaceExpression === 'function') {
      winner.exprTimer = 0;
      winner._autoExpr = 'win';
      winner.visual.setFaceExpression('win');
    }
    if (loser && loser.visual && typeof loser.visual.setFaceExpression === 'function') {
      loser.exprTimer = 0;
      loser._autoExpr = 'hurt';
      loser.visual.setFaceExpression('hurt');
    }
    const localWon = winner === this.localPlayer;
    const koOverlay = document.getElementById('ko-overlay');
    document.getElementById('ko-title').textContent = localWon ? 'CHIẾN THẮNG!' : 'THẤT BẠI!';
    document.getElementById('ko-title').style.color = localWon ? '#fde047' : '#f87171';
    document.getElementById('ko-sub').textContent = `${winner.config.name} đã hạ gục ${loser.config.name}!`;
    setTimeout(() => {
      koOverlay.classList.remove('hidden');
    }, 900);
  }

  // ============================================================
  // INPUTS: WASD, 1-6, M1, MOUSE CAMERA, KEYBOARD CAMERA, R KEY
  // ============================================================
  bindInputs() {
    window.addEventListener('resize', () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
      if (this.composer) {
        this.composer.setSize(w, h);
      }
      if (this.bloomPass) {
        this.bloomPass.setSize(w, h);
      }
    });

    window.addEventListener('keydown', (e) => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
      const code = e.code;
      this.keys[code] = true;

      if (code === 'Escape' && !this.inMatch) {
        this.closeMenuPanels();
        return;
      }

      if (!this.inMatch || this.matchOver) return;

      // Skills 1 - 4 (Normal Skills), 5 = Ultimate (slot 6), Left Click (M1) = Basic Attack (slot 5)
      if (code === 'Digit1' || code === 'Numpad1') this.useLocalSkill(1);
      else if (code === 'Digit2' || code === 'Numpad2') this.useLocalSkill(2);
      else if (code === 'Digit3' || code === 'Numpad3') this.useLocalSkill(3);
      else if (code === 'Digit4' || code === 'Numpad4') this.useLocalSkill(4);
      else if (code === 'Digit5' || code === 'Numpad5') this.useLocalSkill(6);
      else if (code === 'KeyF') {
        this.combat.transformFighter(this.localPlayer, false);
      } else if (code === 'KeyQ' && !e.repeat) {
        this.tryDash(this.localPlayer);
      } else if (code === 'KeyR') {
        this.cycleCameraMode();
      } else if (code === 'Space') {
        e.preventDefault();
        this.tryJump(this.localPlayer);
      } else if (code === 'KeyL') {
        this.togglePointerLock();
      } else if (code === 'Escape' && document.pointerLockElement) {
        try { document.exitPointerLock(); } catch (_) {}
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys[e.code] = false;
    });

    // Mouse: Left Click (M1) on canvas = Basic Attack (slot 5), Right Click drag = Free 360 Camera Orbit
    this.canvas.addEventListener('mousedown', (e) => {
      if (!this.inMatch || this.matchOver) return;
      if (e.button === 0) {
        this.useLocalSkill(5);
      } else if (e.button === 2) {
        this.isRightDragging = true;
        this.lastMouseX = e.clientX;
        this.lastMouseY = e.clientY;
      }
    });

    window.addEventListener('mouseup', (e) => {
      if (e.button === 2) this.isRightDragging = false;
    });

    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    window.addEventListener('mousemove', (e) => {
      if (!this.inMatch) return;

      if (this.pointerLocked) {
        this.rotateCameraBy(e.movementX * 0.0042, e.movementY * 0.0032);
      } else if (this.isRightDragging) {
        const dx = e.clientX - this.lastMouseX;
        const dy = e.clientY - this.lastMouseY;
        this.lastMouseX = e.clientX;
        this.lastMouseY = e.clientY;
        this.rotateCameraBy(dx * 0.0065, dy * 0.0045);
      } else {
        // Gentle mouse-follow camera sway even without holding RMB or locking cursor,
        // so moving mouse always responds smoothly while keeping Skill Icons 100% clickable!
        const nx = (e.clientX / window.innerWidth) * 2 - 1;
        const ny = (e.clientY / window.innerHeight) * 2 - 1;
        const dx = nx - this.mouseNormX;
        const dy = ny - this.mouseNormY;
        this.mouseNormX = nx;
        this.mouseNormY = ny;
        if (e.target === this.canvas) {
          this.rotateCameraBy(dx * 0.85, dy * 0.35);
        }
      }
    });

    document.addEventListener('pointerlockchange', () => {
      this.pointerLocked = document.pointerLockElement === this.canvas;
      const btn = document.getElementById('btn-lock-mouse');
      if (btn) {
        btn.textContent = this.pointerLocked ? 'Mở Chuột [ESC]' : '360° [L]';
      }
    });
  }

  togglePointerLock() {
    if (!this.inMatch) return;
    try {
      if (document.pointerLockElement === this.canvas) {
        if (document.exitPointerLock) {
          const res = document.exitPointerLock();
          if (res && typeof res.catch === 'function') res.catch(() => {});
        }
      } else if (this.canvas && this.canvas.requestPointerLock) {
        const res = this.canvas.requestPointerLock();
        if (res && typeof res.catch === 'function') res.catch(() => {});
      }
    } catch (_) {
      // Ignore WrongDocumentError / pointer lock rejection cleanly
    }
  }

  rotateCameraBy(deltaYaw, deltaPitch) {
    const mode = CAMERA_MODES[this.camModeIndex].id;
    if (mode === 'lock_tps') {
      this.camOffsetYaw = Math.max(-1.45, Math.min(1.45, this.camOffsetYaw - deltaYaw));
    } else {
      this.camYaw -= deltaYaw;
    }
    this.camPitch = Math.max(0.06, Math.min(1.12, this.camPitch + deltaPitch));
  }

  cycleCameraMode() {
    this.camModeIndex = (this.camModeIndex + 1) % CAMERA_MODES.length;
    this.camOffsetYaw = 0;
    window.AnimeArena.sound.play('ui');
    this.updateCameraBadge();
    const camSel = document.getElementById('opt-cam-select');
    if (camSel) camSel.value = String(this.camModeIndex);
    this.showToast(`Góc quay [R]: ${CAMERA_MODES[this.camModeIndex].label}`, '#38bdf8');
  }

  updateCameraBadge() {
    const el = document.getElementById('hud-cam-mode');
    if (el) el.textContent = `[R] ${CAMERA_MODES[this.camModeIndex].label}`;
  }

  useLocalSkill(slotIndex) {
    if (!this.inMatch || this.matchOver || !this.localPlayer) return;
    this.combat.triggerSkill(this.localPlayer, this.remotePlayer, slotIndex, false);
  }

  tryJump(fighter) {
    if (!fighter || fighter.hp <= 0 || fighter.stunTimer > 0) return;
    if (fighter.jumpsLeft > 0) {
      fighter.vel.y = fighter.config.stats.jumpForce;
      fighter.onGround = false;
      fighter.jumpsLeft -= 1;
      window.AnimeArena.sound.play('jump');
    }
  }

  tryDash(fighter) {
    if (!fighter || !this.inMatch || this.matchOver || fighter.hp <= 0 || fighter.stunTimer > 0) return;
    if ((fighter.dashCooldown || 0) > 0) return;

    const DASH_COST = 5;
    if (fighter.energy < DASH_COST) {
      this.showToast('Không đủ 5 Năng Lượng để Dash [Q]!', '#f87171');
      return;
    }

    // Compute horizontal dash direction: camera-relative WASD if held, otherwise fighter's facing direction
    let inF = 0, inR = 0;
    if (this.keys['KeyW']) inF += 1;
    if (this.keys['KeyS']) inF -= 1;
    if (this.keys['KeyD']) inR += 1;
    if (this.keys['KeyA']) inR -= 1;

    const dashDir = new THREE.Vector3();
    if (inF !== 0 || inR !== 0) {
      const camFwd = new THREE.Vector3();
      this.camera.getWorldDirection(camFwd);
      camFwd.y = 0;
      if (camFwd.lengthSq() < 0.001) camFwd.set(0, 0, -1);
      camFwd.normalize();
      const camRight = new THREE.Vector3().crossVectors(camFwd, new THREE.Vector3(0, 1, 0)).normalize();
      dashDir.addScaledVector(camFwd, inF).addScaledVector(camRight, inR).normalize();
    } else {
      dashDir.set(Math.sin(fighter.yaw), 0, Math.cos(fighter.yaw)).normalize();
    }

    fighter.energy = Math.max(0, fighter.energy - DASH_COST);
    fighter.charging = false;
    fighter.blocking = false;
    fighter.dashCooldown = 0.04;
    fighter.dashTimer = 0.18;
    fighter.invulnerable = Math.max(fighter.invulnerable || 0, 0.14);
    if (!fighter.dashDir) fighter.dashDir = new THREE.Vector3(0, 0, 1);
    fighter.dashDir.copy(dashDir);
    fighter.yaw = Math.atan2(dashDir.x, dashDir.z);
    fighter.anim = 'dash';
    fighter.animTimer = Math.max(fighter.animTimer || 0, 0.18);

    if (this.combat && typeof this.combat.spawnDashVFX === 'function') {
      this.combat.spawnDashVFX(fighter, dashDir);
    }
    this.addShake(0.12);
    this.updateHUD(0, 0);
  }

  // ============================================================
  // PHYSICS, PLAYER MOVEMENT & CAMERA UPDATE
  // ============================================================
  updateLocalPlayer(dt) {
    const p = this.localPlayer;
    if (!p || p.hp <= 0) return;

    // Keyboard camera rotation (Arrow keys or E; KeyQ is dedicated to Dash)
    const keyRotSpeed = 2.25;
    if (this.keys['ArrowLeft']) this.rotateCameraBy(-keyRotSpeed * dt, 0);
    if (this.keys['ArrowRight'] || this.keys['KeyE']) this.rotateCameraBy(keyRotSpeed * dt, 0);
    if (this.keys['ArrowUp']) this.rotateCameraBy(0, -1.4 * dt);
    if (this.keys['ArrowDown']) this.rotateCameraBy(0, 1.4 * dt);

    // Shift blocks/guards cleanly; Hold [G] (or HUD button) to Charge Ki/Energy (Vận Công!)
    p.blocking = !!(this.keys['ShiftLeft'] || this.keys['ShiftRight']) && p.stunTimer <= 0;
    const wantsCharge = !!(this.keys['KeyG'] || this.hudChargeHeld) && p.stunTimer <= 0 && !p.blocking && p.animTimer <= 0;
    p.charging = wantsCharge;

    if (p.charging) {
      p.energy = Math.min(p.maxEnergy, p.energy + dt * 36);
      this.addShake(0.14);
      this.chargeVfxAccum += dt;
      this.chargeSfxAccum += dt;
      if (this.chargeVfxAccum >= 0.24) {
        this.chargeVfxAccum = 0;
        this.combat.spawnChargeVFX(p);
      }
      if (this.chargeSfxAccum >= 0.45) {
        this.chargeSfxAccum = 0;
        window.AnimeArena.sound.playTone(150 + p.energy * 3.5, 280 + p.energy * 4.5, 0.38, 'sawtooth', 0.16);
      }
      p.anim = 'idle';
      return;
    }

    if (p.stunTimer > 0 || p.blocking) {
      if (p.blocking && p.animTimer <= 0) p.anim = 'idle';
      return;
    }

    // Compute WASD movement relative to camera's forward horizontal direction
    let inF = 0, inR = 0;
    if (this.keys['KeyW']) inF += 1;
    if (this.keys['KeyS']) inF -= 1;
    if (this.keys['KeyD']) inR += 1;
    if (this.keys['KeyA']) inR -= 1;

    if (inF !== 0 || inR !== 0) {
      const camFwd = new THREE.Vector3();
      this.camera.getWorldDirection(camFwd);
      camFwd.y = 0;
      if (camFwd.lengthSq() < 0.001) camFwd.set(0, 0, -1);
      camFwd.normalize();
      const camRight = new THREE.Vector3().crossVectors(camFwd, new THREE.Vector3(0, 1, 0)).normalize();

      const moveDir = new THREE.Vector3()
        .addScaledVector(camFwd, inF)
        .addScaledVector(camRight, inR)
        .normalize();

      const form = window.AnimeArena.getFighterFormData(p.charId, p.formIndex);
      const domainSpd = (this.combat && this.combat.isInDomain(p)) ? 1.18 : 1.0;
      const speed = p.config.stats.speed * (form.speedMult || 1.0) * domainSpd;
      p.pos.addScaledVector(moveDir, speed * dt);

      if (p.animTimer <= 0) {
        p.yaw = Math.atan2(moveDir.x, moveDir.z);
        p.anim = 'run';
      }
    } else if (p.animTimer <= 0) {
      p.anim = 'idle';
    }
  }

  updateFighterPhysics(f, dt) {
    // Timers & passive energy regen
    f.stunTimer = Math.max(0, f.stunTimer - dt);
    f.animTimer = Math.max(0, f.animTimer - dt);
    f.invulnerable = Math.max(0, f.invulnerable - dt);
    f.buffTimer = Math.max(0, f.buffTimer - dt);
    f.dashCooldown = Math.max(0, (f.dashCooldown || 0) - dt);
    if (f.gilgameshImmortalTimer > 0) {
      f.gilgameshImmortalTimer = Math.max(0, f.gilgameshImmortalTimer - dt);
    }
    if (f.zasshuCounterTimer > 0) {
      f.zasshuCounterTimer = Math.max(0, f.zasshuCounterTimer - dt);
    }
    if (f.astaCounterTimer > 0) {
      f.astaCounterTimer = Math.max(0, f.astaCounterTimer - dt);
    }
    if (f.astaDividerTimer > 0) {
      f.astaDividerTimer = Math.max(0, f.astaDividerTimer - dt);
    }
    if (f.leviSpinTimer > 0) {
      f.leviSpinTimer = Math.max(0, f.leviSpinTimer - dt);
    }
    f.hitComboReset = Math.max(0, f.hitComboReset - dt);
    if (f.hitComboReset <= 0) f.hitCombo = 0;

    if (f.awakenedTimer > 0) {
      f.awakenedTimer = Math.max(0, f.awakenedTimer - dt);
      if (f.awakenedTimer <= 0) {
        window.AnimeArena.modelFactory.setAwakened(f.visual, false);
      }
    }

    for (let s = 1; s <= 6; s++) {
      f.cooldowns[s] = Math.max(0, f.cooldowns[s] - dt);
    }

    if (f.hp > 0) {
      f.energy = Math.min(f.maxEnergy, f.energy + dt * 5.8);
      // Active form HP drain debuff (if configured)
      if (!f.isDummy && !this.matchOver) {
        const curForm = window.AnimeArena.getFighterFormData(f.charId, f.formIndex);
        if (curForm.hpDrainPercent && curForm.hpDrainPercent > 0) {
          const drain = f.maxHp * curForm.hpDrainPercent * dt;
          if (this.mode === 'training') {
            f.hp = Math.max(1, f.hp - drain);
          } else {
            f.hp = Math.max(0, f.hp - drain);
            if (f.hp <= 0) {
              const other = f === this.localPlayer ? this.remotePlayer : this.localPlayer;
              this.onFighterKO(other, f);
            }
          }
        }
      }
    }

    // Straw Training Dummy auto-regens HP after 3.5s without being hit & gently drifts back toward arena center
    if (f.isDummy) {
      if (f.dummyRegenDelay > 0) {
        f.dummyRegenDelay = Math.max(0, f.dummyRegenDelay - dt);
      } else if (f.hp < f.maxHp) {
        f.hp = Math.min(f.maxHp, f.hp + dt * 1200);
      }
      if (f.stunTimer <= 0 && f.pos.distanceTo(new THREE.Vector3(0, 0, -14)) > 20) {
        f.pos.lerp(new THREE.Vector3(0, 0, -14), Math.min(1, dt * 0.8));
      }
    }

    // Apply velocity & gravity
    f.vel.y -= 36 * dt;
    f.pos.addScaledVector(f.vel, dt);

    // Apply crisp [Q] Dash burst
    if ((f.dashTimer || 0) > 0 && f.dashDir) {
      const dashSpd = 34 * (0.45 + 0.55 * (f.dashTimer / 0.18));
      f.pos.addScaledVector(f.dashDir, dashSpd * dt);
      f.dashTimer = Math.max(0, f.dashTimer - dt);
    }

    // Horizontal friction / damping
    const damp = Math.pow(0.06, dt);
    f.vel.x *= damp;
    f.vel.z *= damp;

    // Ground collision
    if (f.pos.y <= 0) {
      f.pos.y = 0;
      f.vel.y = 0;
      f.onGround = true;
      f.jumpsLeft = 2;
    }

    // Keep inside Arena boundary circle (extra margin for Giant Azure Dragon's coiled body)
    const maxR = this.arena.radius - ((f.charId === 'kaido' && f.formIndex === 2) ? 5.5 : 2.0);
    const distFromCenter = Math.hypot(f.pos.x, f.pos.z);
    if (distFromCenter > maxR) {
      const k = maxR / distFromCenter;
      f.pos.x *= k;
      f.pos.z *= k;
    }

    // Smooth remote player position in online mode
    if (this.mode === 'online' && !f.isLocal && f.targetNetPos) {
      f.pos.lerp(f.targetNetPos, Math.min(1, dt * 14));
    }

    f.visual.root.position.copy(f.pos);
    f.visual.root.rotation.y = f.yaw;
    window.AnimeArena.modelFactory.animateFighter(f.visual, f, dt, this.fighterElapsed);
  }

  updateFighterHitFlash(f) {
    if (!f) return;
    if ((f.hitFlashFrames || 0) > 0) {
      f.hitFlashFrames -= 1;
      if (f.hitFlashFrames <= 0) {
        f.hitFlashFrames = 0;
        if (f.visual && typeof f.visual.setHitFlash === 'function') {
          f.visual.setHitFlash(false);
        }
      }
    }
  }

  updateFighterExpression(f, dt) {
    if (!f || !f.visual || typeof f.visual.setFaceExpression !== 'function') return;

    if (this.matchOver && f.hp > 0) {
      if (f._autoExpr !== 'win') {
        f._autoExpr = 'win';
        f.visual.setFaceExpression('win');
      }
      return;
    }

    if (f.hp <= 0) {
      if (f._autoExpr !== 'hurt') {
        f._autoExpr = 'hurt';
        f.visual.setFaceExpression('hurt');
      }
      return;
    }

    if ((f.exprTimer || 0) > 0) {
      f.exprTimer = Math.max(0, f.exprTimer - dt);
      f._hadExprTimer = true;
      if (f.exprTimer <= 0) {
        f._hadExprTimer = false;
        const nextExpr = (f.stunTimer || 0) > 0 ? 'hurt' : 'idle';
        f._autoExpr = nextExpr;
        f.visual.setFaceExpression(nextExpr);
      }
    } else if ((f.stunTimer || 0) > 0) {
      if (f._autoExpr !== 'hurt') {
        f._autoExpr = 'hurt';
        f.visual.setFaceExpression('hurt');
      }
    } else if (f._autoExpr === 'hurt' || f._autoExpr === 'win' || f._hadExprTimer) {
      f._hadExprTimer = false;
      f._autoExpr = 'idle';
      f.visual.setFaceExpression('idle');
    }
  }

  updateCamera(dt) {
    if (!this.inMatch || !this.localPlayer) {
      if (this.charSelectOpen) {
        // Hero-lit Sparking! ZERO Character Showcase camera framing full Base fighter(s)
        // cleanly in the open upper ~64% above the bottom horizontal roster dock!
        this.previewAngle += dt * 0.42;
        const swayX = Math.sin(this.previewAngle * 0.65) * 0.38;
        const swayY = Math.sin(this.previewAngle * 0.9) * 0.06;
        this.camera.position.set(swayX, 2.02 + swayY, 5.85);
        this.camera.lookAt(0, 1.12, 0.1);
        return;
      }
      // Sweeping cinematic low golden-hour camera framing the planted Hero Sword on center-right
      // while the left-aligned AAA Title Menu floats cleanly over open sunlit meadow & sky!
      this.previewAngle += dt * 0.24;
      const swayX = Math.sin(this.previewAngle) * 1.35;
      const swayY = Math.sin(this.previewAngle * 0.7) * 0.22;
      const swayZ = Math.cos(this.previewAngle * 0.85) * 0.75;
      this.camera.position.set(-2.0 + swayX, 2.55 + swayY, 12.1 + swayZ);
      this.camera.lookAt(1.05, 2.35, 1.15);
      return;
    }

    const p = this.localPlayer;
    const opp = this.remotePlayer;
    const mode = CAMERA_MODES[this.camModeIndex].id;

    // Dynamic smart camera zoom for giant fighters (Kaido Base 1.5x / Hybrid 2.25x / Giant Dragon, Jin-Woo Form 2 1.5x)
    let targetDist = 14.2;
    let targetFreeDist = 14.8;
    let targetHeightOff = 0.0;
    let targetPitchScale = 7.0;
    let targetLookYOff = 0.0;
    let targetSideExtra = 0.0;
    let targetOtsDist = 5.2;
    let targetOtsRight = 1.45;

    if (p.charId === 'kaido' && p.formIndex === 2) {
      targetDist = 25.5;
      targetFreeDist = 26.2;
      targetHeightOff = 4.2;
      targetPitchScale = 8.0;
      targetLookYOff = 4.2;
      targetSideExtra = 11.5;
      targetOtsDist = 13.0;
      targetOtsRight = 2.8;
    } else if (p.charId === 'kaido' && p.formIndex === 1) {
      targetDist = 18.8;
      targetFreeDist = 19.6;
      targetHeightOff = 1.8;
      targetPitchScale = 7.2;
      targetLookYOff = 1.4;
      targetSideExtra = 4.8;
      targetOtsDist = 7.6;
      targetOtsRight = 2.0;
    } else if ((p.charId === 'kaido' && p.formIndex === 0) || (p.charId === 'jinwoo' && p.formIndex === 2)) {
      targetDist = 16.5;
      targetFreeDist = 17.2;
      targetHeightOff = 0.8;
      targetPitchScale = 7.0;
      targetLookYOff = 0.7;
      targetSideExtra = 2.4;
      targetOtsDist = 6.2;
      targetOtsRight = 1.7;
    }

    const camEase = Math.min(1, dt * 6);
    if (this._camLookYOff === undefined) this._camLookYOff = targetLookYOff;
    this._camLookYOff += (targetLookYOff - this._camLookYOff) * camEase;
    const lookYOff = this._camLookYOff;

    const desiredPos = new THREE.Vector3();
    const lookTarget = new THREE.Vector3();

    if (mode === 'lock_tps' && opp) {
      // Classic Anime Arena Fighter Lock-On Camera behind player looking toward opponent + mouse offset!
      const toOpp = new THREE.Vector3().subVectors(opp.pos, p.pos);
      const baseYaw = Math.atan2(toOpp.x, toOpp.z) + this.camOffsetYaw;
      const dist = targetDist;
      const height = 4.4 + targetHeightOff + this.camPitch * targetPitchScale;
      desiredPos.set(
        p.pos.x - Math.sin(baseYaw) * dist,
        p.pos.y + height,
        p.pos.z - Math.cos(baseYaw) * dist
      );
      lookTarget.set(
        p.pos.x * 0.55 + opp.pos.x * 0.45,
        p.pos.y * 0.6 + opp.pos.y * 0.4 + 1.8 + lookYOff,
        p.pos.z * 0.55 + opp.pos.z * 0.45
      );
    } else if (mode === 'side_25d' && opp) {
      // Cinematic 2.5D Fighting Game Side Camera framing both fighters
      const mid = new THREE.Vector3().addVectors(p.pos, opp.pos).multiplyScalar(0.5);
      const diff = new THREE.Vector3().subVectors(opp.pos, p.pos);
      const sep = Math.max(12, diff.length());
      const perp = new THREE.Vector3(-diff.z, 0, diff.x);
      if (perp.lengthSq() < 0.01) perp.set(1, 0, 0);
      perp.normalize();
      const camDist = Math.min(44, sep * 0.95 + 8 + targetSideExtra);
      desiredPos.set(
        mid.x + perp.x * camDist,
        mid.y + 7.2 + targetHeightOff + this.camPitch * 4,
        mid.z + perp.z * camDist
      );
      lookTarget.set(mid.x, mid.y + 2.2 + lookYOff, mid.z);
    } else if (mode === 'close_ots') {
      // Intense Over-the-Shoulder / Action Close-Up
      const yaw = this.camYaw;
      const rightX = Math.cos(yaw);
      const rightZ = -Math.sin(yaw);
      desiredPos.set(
        p.pos.x - Math.sin(yaw) * targetOtsDist + rightX * targetOtsRight,
        p.pos.y + 3.1 + targetHeightOff + this.camPitch * 2.2,
        p.pos.z - Math.cos(yaw) * targetOtsDist + rightZ * targetOtsRight
      );
      lookTarget.set(
        p.pos.x + Math.sin(yaw) * 14,
        p.pos.y + 2.5 + lookYOff - this.camPitch * 3.5,
        p.pos.z + Math.cos(yaw) * 14
      );
    } else {
      // Free Orbit 360 TPS Camera controlled freely by Mouse + Arrow keys
      const dist = targetFreeDist;
      const horiz = Math.cos(this.camPitch) * dist;
      const vert = Math.sin(this.camPitch) * dist + 2.4 + targetHeightOff;
      desiredPos.set(
        p.pos.x - Math.sin(this.camYaw) * horiz,
        p.pos.y + vert,
        p.pos.z - Math.cos(this.camYaw) * horiz
      );
      lookTarget.set(p.pos.x, p.pos.y + 1.9 + lookYOff, p.pos.z);
    }

    // Clamp above floor slightly so glass/water floor always looks clean
    desiredPos.y = Math.max(1.2, desiredPos.y);

    this.camera.position.lerp(desiredPos, Math.min(1, dt * 10));

    // Apply screen shake
    if (this.shakeAmount > 0.01) {
      this.camera.position.x += (Math.random() - 0.5) * this.shakeAmount;
      this.camera.position.y += (Math.random() - 0.5) * this.shakeAmount;
      this.shakeAmount = Math.max(0, this.shakeAmount - dt * 2.8);
    }

    this.camera.lookAt(lookTarget);
  }

  addShake(val) {
    this.shakeAmount = Math.min(1.8, Math.max(this.shakeAmount, val));
  }

  triggerHitstop(duration = 0.07) {
    const dur = Math.max(0, Math.min(0.12, typeof duration === 'number' ? duration : 0.07));
    this.hitstopTimer = Math.max(this.hitstopTimer, dur);
  }

  // ============================================================
  // NETWORKING SYNC (ONLINE ROOM CODE MULTIPLAYER)
  // ============================================================
  bindNetwork() {
    this.net.on('status', (text) => {
      const el = document.getElementById('room-status');
      if (el) { el.textContent = text; el.style.color = '#7dd3fc'; }
    });

    this.net.on('error', (text) => {
      const el = document.getElementById('room-status');
      if (el) { el.textContent = '⚠️ ' + text; el.style.color = '#f87171'; }
    });

    this.net.on('room_created', ({ code }) => {
      document.getElementById('active-room-code').textContent = code;
      document.getElementById('room-share-box').classList.remove('hidden');
      this.updateOnlineLobbyUI();
    });

    this.net.on('connected', ({ role, code }) => {
      window.AnimeArena.sound.play('heal');
      document.getElementById('active-room-code').textContent = code;
      document.getElementById('room-share-box').classList.remove('hidden');
      const el = document.getElementById('room-status');
      el.textContent = role === 'host'
        ? `✅ Bạn bè đã vào phòng [${code}]! Chọn nhân vật & bấm Bắt Đầu Trận Đấu.`
        : `✅ Đã kết nối vào phòng [${code}]! Hãy chọn nhân vật và chờ Chủ phòng bắt đầu.`;
      el.style.color = '#4ade80';
      this.net.sendLobby(this.selectedP1Char, this.selectedArena, true);
      this.updateOnlineLobbyUI();
    });

    this.net.on('disconnected', (reason) => {
      const el = document.getElementById('room-status');
      if (el) { el.textContent = '❌ ' + reason; el.style.color = '#f87171'; }
      if (this.inMatch && this.mode === 'online') {
        this.showToast(reason, '#f87171');
      }
      this.updateOnlineLobbyUI();
    });

    this.net.on('message', (msg) => {
      if (msg.type === 'lobby') {
        const incomingChar = msg.charId || 'gilgamesh';
        this.remoteChar = window.AnimeArena.CHARACTERS[incomingChar] ? incomingChar : 'gilgamesh';
        if (this.net.role === 'guest' && msg.arenaId) {
          this.selectedArena = msg.arenaId;
          this.arena.build(msg.arenaId);
          this.refreshArenaCards();
        }
        this.remoteReady = !!msg.ready;
        this.updateOnlineLobbyUI();
      } else if (msg.type === 'start_match') {
        this.startMatch('online', msg.hostChar, msg.guestChar, msg.arenaId);
      } else if (msg.type === 'state' && this.remotePlayer) {
        this.remotePlayer.targetNetPos.set(msg.x, msg.y, msg.z);
        this.remotePlayer.vel.set(msg.vx, msg.vy, msg.vz);
        this.remotePlayer.yaw = msg.yaw;
        this.remotePlayer.anim = msg.anim;
        this.remotePlayer.blocking = msg.blocking;
        this.remotePlayer.charging = !!msg.charging;
        this.remotePlayer.onGround = msg.onGround;
        if (typeof msg.gilgameshImmortal === 'number') {
          this.remotePlayer.gilgameshImmortalTimer = msg.gilgameshImmortal;
        }
        if (typeof msg.formIndex === 'number' && msg.formIndex !== this.remotePlayer.formIndex) {
          this.combat.transformFighter(this.remotePlayer, true, msg.formIndex);
        }
      } else if (msg.type === 'transform' && this.remotePlayer) {
        this.combat.transformFighter(this.remotePlayer, true, msg.formIndex);
      } else if (msg.type === 'skill' && this.remotePlayer) {
        this.remotePlayer.pos.set(msg.x, msg.y, msg.z);
        this.remotePlayer.yaw = msg.yaw;
        this.combat.triggerSkill(this.remotePlayer, this.localPlayer, msg.slot, true);
      } else if (msg.type === 'hit' && this.localPlayer && this.remotePlayer) {
        const kb = new THREE.Vector3(msg.kb[0], msg.kb[1], msg.kb[2]);
        this.combat.applyDamage(this.remotePlayer, this.localPlayer, msg.damage, kb, msg.stun, msg.isHeavy, true);
      } else if (msg.type === 'rematch') {
        if (this.net.role === 'host') {
          this.net.sendStartMatch(this.selectedP1Char, this.remoteChar, this.selectedArena);
          this.startMatch('online', this.selectedP1Char, this.remoteChar, this.selectedArena);
        }
      }
    });
  }

  updateOnlineLobbyUI() {
    const startBtn = document.getElementById('btn-start-online');
    const peerInfo = document.getElementById('online-peer-info');
    if (!startBtn || !peerInfo) return;
    const setStartText = (txt) => {
      const inner = startBtn.querySelector('.sz-unskew');
      if (inner) inner.textContent = txt;
      else startBtn.textContent = txt;
    };
    if (this.net.connected) {
      const oppName = (window.AnimeArena.CHARACTERS[this.remoteChar] || {}).name || 'Đối thủ';
      peerInfo.textContent = `Đối thủ Online đã sẵn sàng — Nhân vật: ${oppName}`;
      peerInfo.style.color = '#4ade80';
      if (this.net.role === 'host') {
        startBtn.disabled = false;
        setStartText('BẮT ĐẦU ONLINE!');
      } else {
        startBtn.disabled = true;
        setStartText('CHỜ CHỦ PHÒNG...');
      }
    } else {
      peerInfo.textContent = 'Chưa có đối thủ kết nối vào phòng.';
      peerInfo.style.color = '#94a3b8';
      startBtn.disabled = true;
      setStartText('CHỜ ĐỐI THỦ...');
    }
  }

  // ============================================================
  // HUD, CIRCULAR SKILL WHEEL (CUSTOM SVG ICONS) & RAGE ORB
  // ============================================================
  getSkillSvgIcon(skill, slotIndex) {
    const sk = skill || {};
    const id = String(sk.id || '').toLowerCase();
    const type = String(sk.type || '').toLowerCase();
    const key = String(sk.icon || '').toLowerCase();

    // High-specificity thematic overrides for iconic anime abilities
    if (key === 'charge') {
      return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2.5c2.2 3.2 5.2 5.4 5.2 9.4A5.2 5.2 0 0 1 12 17.2a5.2 5.2 0 0 1-5.2-5.3c0-1.9.8-3.6 2-5-.1 1.7.8 2.8 2 3.1-.7-2.6 0-5.2 1.2-7.5z" fill="currentColor" fill-opacity="0.26"/><path d="M7.5 19.8h9M9.5 22h5"/></svg>';
    }
    if (id.includes('enkidu') || id.includes('chain') || type.includes('chain') || type.includes('enkidu')) {
      return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="13" width="8" height="4.5" rx="2.2" transform="rotate(-45 7 15.2)"/><rect x="13" y="6.5" width="8" height="4.5" rx="2.2" transform="rotate(-45 17 8.8)"/><path d="M9.5 14.5l5-5"/><path d="M18.5 3.5l2 2-2.5 2.5" fill="currentColor" fill-opacity="0.3"/></svg>';
    }
    if (id.includes('gates') || id.includes('pinpoint') || id.includes('rapid_fire') || id.includes('royal_volley')) {
      return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="6.5" cy="7" r="3" fill="currentColor" fill-opacity="0.22"/><circle cx="6.5" cy="17" r="3" fill="currentColor" fill-opacity="0.22"/><path d="M9.5 7h11.5M18 4.5l3 2.5-3 2.5M9.5 17h11.5M18 14.5l3 2.5-3 2.5M11 12h9.5"/></svg>';
    }
    if (id.includes('arise') || id.includes('army') || id.includes('summon') || id.includes('monarch') && key === 'clones') {
      return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 17l1.8-9 4.2 4 2-6 2 6 4.2-4L20 17z" fill="currentColor" fill-opacity="0.26"/><path d="M5 20h14"/><circle cx="12" cy="4.2" r="1.1" fill="currentColor"/></svg>';
    }
    if (id.includes('thunder') || id.includes('kaminari') || id.includes('lightning') || type.includes('lightning')) {
      return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M13.5 2L4.5 13.5h6.5L9.5 22l10-12h-6.5L13.5 2z" fill="currentColor" fill-opacity="0.3"/></svg>';
    }
    if (id.includes('rasenshuriken') || id.includes('shuriken')) {
      return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2.2l2.4 6.6 6.8 1.2-5.4 4.2 1.6 6.8-5.4-4-5.4 4 1.6-6.8-5.4-4.2 6.8-1.2z" fill="currentColor" fill-opacity="0.22"/><circle cx="12" cy="12" r="3" fill="currentColor" fill-opacity="0.45"/></svg>';
    }

    const icons = {
      beam: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="5.5" cy="12" r="3.2" fill="currentColor" fill-opacity="0.35"/><path d="M8.8 12H21.5M14.5 7.2L21.5 12l-7 4.8"/><path d="M9.5 8.5l4-2M9.5 15.5l4 2" opacity="0.65"/></svg>',
      fist: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6.5 12.2V8.2a1.8 1.8 0 0 1 3.6 0v2M10.1 7.4a1.8 1.8 0 0 1 3.6 0v3.2M13.7 8.4a1.8 1.8 0 0 1 3.6 0v4.8a5.8 5.8 0 0 1-5.8 5.8h-1.4a5.4 5.4 0 0 1-5.4-5.4v-2.4a1.8 1.8 0 0 1 1.8-1.8z" fill="currentColor" fill-opacity="0.22"/><path d="M18.5 5.5l2-1.5M19.5 10l2.2-.3"/></svg>',
      dragon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 18.5C5.5 12 10 7.2 19 5c-2.2 4.4-1.4 7.8 1.8 10.2-5.8-.2-10.2 1.8-17.3 3.3z" fill="currentColor" fill-opacity="0.25"/><path d="M12.5 9.5l3.5-1.2M7.5 15c2.2-1.4 4.8-2 8-1.8"/><circle cx="15.2" cy="9.6" r="1.1" fill="currentColor"/></svg>',
      orb: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="7.5" fill="currentColor" fill-opacity="0.2"/><path d="M7.2 11.5a4.8 4.8 0 0 1 9.1-1.6M16.8 12.5a4.8 4.8 0 0 1-9.1 1.6"/><circle cx="12" cy="12" r="2.2" fill="currentColor"/></svg>',
      wind: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9h11.5a2.8 2.8 0 1 0-2.6-3.8"/><path d="M3 14h15a2.8 2.8 0 1 1-2.6 3.8"/><path d="M3 19h8.5"/></svg>',
      teleport: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M13 2.5L4.5 13.5h6.5L9.8 21.5 19.5 10.5H13l0-8z" fill="currentColor" fill-opacity="0.28"/></svg>',
      barrage: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 17l5-5m0 0l8-8-2.2 5.2L9 12z" fill="currentColor" fill-opacity="0.25"/><path d="M5 10l4-4 3 1M13 19l5-5 1-3"/><circle cx="18.5" cy="14" r="1.4" fill="currentColor"/></svg>',
      slash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 19.5C8.5 16.5 14.8 10.4 20.5 3.5"/><path d="M7.5 20.5C12.2 16.8 16.6 12.6 20.5 8.5" opacity="0.62"/><path d="M16.5 4.2l4-.7-.7 4"/></svg>',
      dagger: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20l5.5-5.5M9.5 14.5L20 4l-3.2 8.2-4.6 4.6z" fill="currentColor" fill-opacity="0.28"/><path d="M7.2 12.2l4.6 4.6"/></svg>',
      sword: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M19.8 3.2l-9.2 10.4-3.4-3.4-1.8 1.8 3.2 3.2-4.8 4.8 1.8 1.8 4.8-4.8 3.2 3.2 1.8-1.8-3.4-3.4 9.2-10.4z" fill="currentColor" fill-opacity="0.24"/></svg>',
      clones: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="6.2" r="2.4" fill="currentColor" fill-opacity="0.3"/><path d="M8.2 19.2v-4.6a3.8 3.8 0 0 1 7.6 0v4.6"/><circle cx="5.4" cy="9.2" r="1.9" opacity="0.65"/><circle cx="18.6" cy="9.2" r="1.9" opacity="0.65"/><path d="M3 18.2v-2.4a2.6 2.6 0 0 1 3.4-2.4M21 18.2v-2.4a2.6 2.6 0 0 0-3.4-2.4" opacity="0.65"/></svg>',
      domain: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polygon points="12,2.2 20.6,7.1 20.6,16.9 12,21.8 3.4,16.9 3.4,7.1" fill="currentColor" fill-opacity="0.16"/><circle cx="12" cy="12" r="4.2"/><circle cx="12" cy="12" r="1.4" fill="currentColor"/></svg>',
      gravity: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3.8" fill="currentColor" fill-opacity="0.32"/><circle cx="12" cy="12" r="8.6" stroke-dasharray="3.2 2.4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/></svg>',
      shield: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2.8l8 3v6.2c0 4.9-3.4 8.3-8 9.8-4.6-1.5-8-4.9-8-9.8V5.8l8-3z" fill="currentColor" fill-opacity="0.24"/><path d="M12 6.8v10.2M8.2 10.6h7.6" opacity="0.72"/></svg>',
      ultimate: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2l2.3 6.2 6.5.8-5 4.2 1.5 6.4L12 16.3 6.7 19.6l1.5-6.4-5-4.2 6.5-.8z" fill="currentColor" fill-opacity="0.32"/><circle cx="12" cy="12" r="2.2" fill="currentColor"/></svg>'
    };

    if (icons[key]) return icons[key];
    if (slotIndex === 6) return icons.ultimate;
    if (slotIndex === 5) return icons.fist;
    return icons.ultimate;
  }

  buildSkillBarHUD() {
    const bar = document.getElementById('skill-bar');
    if (!bar || !this.localPlayer) return;
    bar.innerHTML = '';

    const form = window.AnimeArena.getFighterFormData(this.localPlayer.charId, this.localPlayer.formIndex);
    const skills = (form.skills || []).slice().sort((a, b) => a.slot - b.slot);

    // Strictly clockwise radial slots: 1 (12h) -> 2 (2h) -> 3 (4h) -> 4 (6h) -> 5 Ult [slot 6] (8h) -> M1 Basic [slot 5] (10h)
    skills.forEach((sk) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `wheel-slot wheel-pos-${sk.slot} ${sk.slot === 6 ? 'ultimate-slot' : ''} ${sk.slot === 5 ? 'attack-slot' : ''}`;
      btn.dataset.slot = String(sk.slot);
      btn.style.setProperty('--sk-color', sk.color || '#38bdf8');
      const badgeKey = sk.slot === 6 ? '5' : (sk.slot === 5 ? 'M1' : sk.key);
      const tooltipText = sk.slot === 6
        ? `[5] ${sk.shortName}`
        : (sk.slot === 5 ? '[Chuột Trái / M1] Đánh Thường' : `[${sk.key}] ${sk.shortName}`);
      btn.title = sk.slot === 6
        ? `[5] ${sk.name} — ${sk.desc} (Năng lượng: ${sk.energyCost})`
        : (sk.slot === 5
          ? `[Chuột Trái / M1] ${sk.name} — ${sk.desc}`
          : `[${sk.key}] ${sk.name} — ${sk.desc} (Năng lượng: ${sk.energyCost})`);
      btn.innerHTML = `
        <span class="key-badge">${badgeKey}</span>
        <span class="skill-svg-icon">${this.getSkillSvgIcon(sk, sk.slot)}</span>
        <span class="cost-badge ${sk.energyCost > 0 ? '' : 'free'}">${sk.energyCost > 0 ? sk.energyCost : 'M1'}</span>
        <span class="wheel-tooltip">${tooltipText}</span>
        <span class="cd-mask"><span class="cd-text"></span></span>
      `;
      btn.addEventListener('mousedown', (e) => e.stopPropagation());
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.useLocalSkill(sk.slot);
      });
      bar.appendChild(btn);
    });

    // Center Hub Button: Press-and-Hold [G] Vận Công (Charge Ki / Energy)
    const gBtn = document.createElement('button');
    gBtn.type = 'button';
    gBtn.id = 'btn-charge-g';
    gBtn.className = 'wheel-slot wheel-center charge-slot';
    gBtn.style.setProperty('--sk-color', '#38bdf8');
    gBtn.title = 'Giữ phím [G] hoặc giữ nút tâm để Vận Công hồi Năng Lượng siêu nhanh (+36/giây)!';
    gBtn.innerHTML = `
      <span class="key-badge">G</span>
      <span class="skill-svg-icon">${this.getSkillSvgIcon({ icon: 'charge' }, 0)}</span>
      <span class="cost-badge free">+EN</span>
      <span class="wheel-tooltip">[G] Vận Công (+EN)</span>
    `;
    const stopCharge = () => { this.hudChargeHeld = false; };
    gBtn.addEventListener('mousedown', (e) => e.stopPropagation());
    gBtn.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.hudChargeHeld = true;
    });
    gBtn.addEventListener('pointerup', stopCharge);
    gBtn.addEventListener('pointerleave', stopCharge);
    gBtn.addEventListener('pointercancel', stopCharge);
    bar.appendChild(gBtn);

    this.updateRageOrbHUD(this.localPlayer);
    this.updateSkillCooldownHUD(this.localPlayer);
  }

  updateSkillCooldownHUD(p1) {
    if (!p1) return;
    const activeForm = window.AnimeArena.getFighterFormData(p1.charId, p1.formIndex);
    const slots = document.querySelectorAll('#skill-bar .wheel-slot[data-slot]');
    slots.forEach((btn) => {
      const s = Number(btn.dataset.slot);
      const sk = activeForm.skills[s - 1];
      if (!sk) return;
      const cd = p1.cooldowns[s] || 0;
      const cdText = btn.querySelector('.cd-text');
      const noEnergy = p1.energy < sk.energyCost;

      btn.classList.toggle('no-en', noEnergy && cd <= 0);
      btn.classList.toggle('no-energy', noEnergy && cd <= 0);
      if (cd > 0) {
        if (cdText) cdText.textContent = cd >= 1 ? String(Math.ceil(cd)) : cd.toFixed(1);
        btn.classList.add('on-cd');
      } else {
        if (cdText) cdText.textContent = '';
        btn.classList.remove('on-cd');
      }
    });

    const gBtn = document.getElementById('btn-charge-g');
    if (gBtn) {
      gBtn.classList.toggle('is-charging', !!p1.charging);
    }
  }

  updateRageOrbHUD(p1) {
    if (!p1) return;
    const orbBtn = document.getElementById('rage-orb-btn');
    const ringEl = document.getElementById('rage-ring-progress');
    const labelEl = document.getElementById('rage-form-label');
    const pctEl = document.getElementById('rage-pct-text');
    if (!orbBtn) return;

    const RING_C = 314.16;
    let hasNextForm = false;
    let isMaxed = false;
    let progress = 0;
    let isReady = false;
    let label = 'AWAKEN';
    let pctText = `${Math.min(50, Math.floor(p1.energy))} / 50`;
    let titleText = '[F] Biến Hình / Thức Tỉnh (Cần 50 EN)';

    if (p1.config.forms && p1.config.forms.length > 1) {
      const nextIdx = p1.formIndex + 1;
      const nextForm = p1.config.forms[nextIdx];
      hasNextForm = !!nextForm;
      isMaxed = !hasNextForm;
      progress = isMaxed ? 1 : Math.max(0, Math.min(1, p1.energy / 50));
      isReady = hasNextForm && p1.energy >= 50;
      if (nextForm) {
        const cleanBadge = String(nextForm.badge || nextForm.name || 'EVOLVE').replace(/\s*\(.*?\)\s*/g, '').trim();
        label = cleanBadge.length > 11 ? cleanBadge.split(' ')[0] : cleanBadge;
        pctText = isReady ? 'READY!' : `${Math.min(50, Math.floor(p1.energy))} / 50`;
        titleText = `[F] Biến hình lên ${nextForm.name} (Cần 50 EN)`;
      } else {
        label = 'MAX FORM';
        pctText = 'MAX';
        titleText = 'Đã đạt hình thái tối thượng cao nhất!';
      }
    } else if (p1.config.fAbility === 'summon_shadow_commander') {
      hasNextForm = true;
      isMaxed = false;
      progress = Math.max(0, Math.min(1, p1.energy / 50));
      isReady = p1.energy >= 50;
      label = 'IGRIS/BERU';
      pctText = isReady ? 'READY!' : `${Math.min(50, Math.floor(p1.energy))} / 50`;
      titleText = '[F] Triệu hồi Bóng Tướng IGRIS / BERU (Cần 50 EN)';
    } else {
      hasNextForm = false;
      isMaxed = true;
      progress = Math.max(0, Math.min(1, p1.energy / Math.max(1, p1.maxEnergy)));
      isReady = false;
      label = 'MAX FORM';
      pctText = `${Math.floor(p1.energy)}%`;
      titleText = `${p1.config.name} đang ở trạng thái tối đa`;
    }

    if (ringEl) {
      ringEl.style.strokeDashoffset = (RING_C * (1 - progress)).toFixed(2);
    }
    if (labelEl) labelEl.textContent = label;
    if (pctEl) pctEl.textContent = pctText;
    orbBtn.title = titleText;
    orbBtn.classList.toggle('rage-ready', isReady);
    orbBtn.classList.toggle('rage-max', isMaxed);
  }

  formatCompactFormBadge(badgeText) {
    const clean = String(badgeText || 'BASE').replace(/\s*\(.*?\)\s*/g, '').trim();
    return clean.length > 13 ? clean.slice(0, 13) : clean;
  }

  updateHUDNames() {
    this.ensureBasePortraits();
    const f1 = window.AnimeArena.getFighterFormData(this.localPlayer.charId, this.localPlayer.formIndex);
    const f2 = this.remotePlayer.isDummy ? { badge: 'DUMMY' } : window.AnimeArena.getFighterFormData(this.remotePlayer.charId, this.remotePlayer.formIndex);
    document.getElementById('p1-name').textContent = `${this.localPlayer.config.name} (Bạn)`;
    document.getElementById('p1-series').textContent = this.localPlayer.config.forms ? f1.badge : this.localPlayer.config.seriesTag;
    document.getElementById('p2-name').textContent = this.remotePlayer.isDummy
      ? 'Người Rơm (Test Chiêu)'
      : `${this.remotePlayer.config.name} (${this.mode === 'online' ? 'Online' : 'AI Bot'})`;
    document.getElementById('p2-series').textContent = this.remotePlayer.isDummy
      ? 'HÌNH NHÂN TEST'
      : (this.remotePlayer.config.forms ? f2.badge : this.remotePlayer.config.seriesTag);

    // Sparking! ZERO Hexagonal Base-Form Portrait Medallions & Form Badges
    const p1Portrait = document.getElementById('p1-hud-portrait');
    const p2Portrait = document.getElementById('p2-hud-portrait');
    if (p1Portrait && this.basePortraits[this.localPlayer.charId]) {
      p1Portrait.src = this.basePortraits[this.localPlayer.charId];
    }
    if (p2Portrait && this.basePortraits[this.remotePlayer.charId]) {
      p2Portrait.src = this.basePortraits[this.remotePlayer.charId];
    }
    const p1FormBadge = document.getElementById('p1-form-badge');
    const p2FormBadge = document.getElementById('p2-form-badge');
    if (p1FormBadge) {
      p1FormBadge.textContent = this.localPlayer.config.forms
        ? this.formatCompactFormBadge(f1.badge)
        : 'BASE';
    }
    if (p2FormBadge) {
      p2FormBadge.textContent = this.remotePlayer.isDummy
        ? 'DUMMY'
        : (this.remotePlayer.config.forms ? this.formatCompactFormBadge(f2.badge) : 'BASE');
    }
  }

  updateSparkingPips(containerId, selector, litCount) {
    const el = document.getElementById(containerId);
    if (!el) return;
    const nodes = el.querySelectorAll(selector);
    for (let i = 0; i < nodes.length; i++) {
      nodes[i].classList.toggle('lit', i < litCount);
    }
  }

  updateHUD(dt, dtVisual) {
    if (!this.inMatch || !this.localPlayer || !this.remotePlayer) return;
    const dtVis = typeof dtVisual === 'number' ? dtVisual : dt;

    if (this.mode === 'training') {
      document.getElementById('hud-timer').textContent = '∞ TEST';
    } else if (!this.matchOver) {
      this.matchTimer = Math.max(0, this.matchTimer - dt);
      const mins = Math.floor(this.matchTimer / 60);
      const secs = Math.floor(this.matchTimer % 60);
      document.getElementById('hud-timer').textContent = `${mins}:${secs < 10 ? '0' : ''}${secs}`;
      if (this.matchTimer <= 0) {
        const winner = this.localPlayer.hp >= this.remotePlayer.hp ? this.localPlayer : this.remotePlayer;
        const loser = winner === this.localPlayer ? this.remotePlayer : this.localPlayer;
        this.onFighterKO(winner, loser);
      }
    }

    const p1 = this.localPlayer;
    const p2 = this.remotePlayer;

    const p1Pct = Math.max(0, Math.min(100, (p1.hp / p1.maxHp) * 100));
    const p2Pct = Math.max(0, Math.min(100, (p2.hp / p2.maxHp) * 100));

    // Delayed white-gold chip-damage trail behind Red Acrylic HP fills
    if (p1Pct < this._lastP1HpPct - 0.05) this.p1TrailDelay = 0.28;
    if (p1Pct >= this.p1HpTrailPct) {
      this.p1HpTrailPct = p1Pct;
    } else if (this.p1TrailDelay > 0) {
      this.p1TrailDelay = Math.max(0, this.p1TrailDelay - dtVis);
    } else {
      this.p1HpTrailPct = Math.max(p1Pct, this.p1HpTrailPct - dtVis * 34);
    }
    this._lastP1HpPct = p1Pct;

    if (p2Pct < this._lastP2HpPct - 0.05) this.p2TrailDelay = 0.28;
    if (p2Pct >= this.p2HpTrailPct) {
      this.p2HpTrailPct = p2Pct;
    } else if (this.p2TrailDelay > 0) {
      this.p2TrailDelay = Math.max(0, this.p2TrailDelay - dtVis);
    } else {
      this.p2HpTrailPct = Math.max(p2Pct, this.p2HpTrailPct - dtVis * 34);
    }
    this._lastP2HpPct = p2Pct;

    document.getElementById('p1-hp-bar').style.width = `${p1Pct.toFixed(2)}%`;
    const p1TrailEl = document.getElementById('p1-hp-trail');
    if (p1TrailEl) p1TrailEl.style.width = `${this.p1HpTrailPct.toFixed(2)}%`;
    document.getElementById('p1-hp-text').textContent = `${Math.ceil(p1.hp)} / ${p1.maxHp}`;
    const p1EnRatio = Math.max(0, Math.min(1, p1.energy / Math.max(1, p1.maxEnergy)));
    const p1EnBar = document.getElementById('p1-en-bar');
    p1EnBar.style.width = `${(p1EnRatio * 100).toFixed(1)}%`;
    p1EnBar.classList.toggle('ki-sparking', p1EnRatio >= 0.8);
    document.getElementById('p1-en-text').textContent = `${Math.floor(p1.energy)} / ${p1.maxEnergy}`;

    document.getElementById('p2-hp-bar').style.width = `${p2Pct.toFixed(2)}%`;
    const p2TrailEl = document.getElementById('p2-hp-trail');
    if (p2TrailEl) p2TrailEl.style.width = `${this.p2HpTrailPct.toFixed(2)}%`;
    document.getElementById('p2-hp-text').textContent = `${Math.ceil(p2.hp)} / ${p2.maxHp}`;
    const p2EnRatio = Math.max(0, Math.min(1, p2.energy / Math.max(1, p2.maxEnergy)));
    const p2EnBar = document.getElementById('p2-en-bar');
    p2EnBar.style.width = `${(p2EnRatio * 100).toFixed(1)}%`;
    p2EnBar.classList.toggle('ki-sparking', p2EnRatio >= 0.8);

    // Sparking! ZERO HP Stock Pips (4 bars) & 5-Pip Ki Stock Diamonds
    const p1HpStocks = p1.hp <= 0 ? 0 : Math.ceil((p1Pct / 100) * 4);
    const p2HpStocks = p2.hp <= 0 ? 0 : Math.ceil((p2Pct / 100) * 4);
    this.updateSparkingPips('p1-hp-stocks', '.sz-hp-stock', p1HpStocks);
    this.updateSparkingPips('p2-hp-stocks', '.sz-hp-stock', p2HpStocks);
    this.updateSparkingPips('p1-stock-pips', '.sz-stock-pip', Math.min(5, Math.floor(p1.energy / 20)));
    this.updateSparkingPips('p2-stock-pips', '.sz-stock-pip', Math.min(5, Math.floor(p2.energy / 20)));

    // Combo Counter
    const comboEl = document.getElementById('combo-counter');
    if (p1.hitCombo >= 2) {
      comboEl.classList.remove('hidden');
      comboEl.textContent = `${p1.hitCombo} HIT COMBO!`;
    } else {
      comboEl.classList.add('hidden');
    }

    // Gilgamesh Immortal live HUD badges
    const p1Series = document.getElementById('p1-series');
    const p2Series = document.getElementById('p2-series');
    if (p1.gilgameshImmortalTimer > 0) {
      p1Series.textContent = `BẤT TỬ & TẤT SÁT: ${p1.gilgameshImmortalTimer.toFixed(1)}s`;
      p1Series.style.background = 'rgba(239,68,68,0.85)';
      p1Series.style.color = '#fef08a';
    } else {
      p1Series.style.background = '';
      p1Series.style.color = '';
      if (p1.charId === 'gilgamesh') {
        p1Series.textContent = p1.gilgameshPassiveUsed ? 'FATE/GRAND ORDER' : 'HP≤30%: BẤT TỬ 10s';
      }
    }
    if (p2.gilgameshImmortalTimer > 0) {
      p2Series.textContent = `BẤT TỬ & TẤT SÁT: ${p2.gilgameshImmortalTimer.toFixed(1)}s`;
      p2Series.style.background = 'rgba(239,68,68,0.85)';
      p2Series.style.color = '#fef08a';
    } else {
      p2Series.style.background = '';
      p2Series.style.color = '';
    }

    // Circular Clockwise Skill Wheel Cooldowns & Bottom-Right Rage/Transform Orb
    this.updateSkillCooldownHUD(p1);
    this.updateRageOrbHUD(p1);
  }

  spawnDamagePopup(worldPos, text, color) {
    const v = worldPos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 1.6, 3.6, 0));
    v.project(this.camera);
    if (v.z > 1) return;
    const x = (v.x * 0.5 + 0.5) * window.innerWidth;
    const y = (-v.y * 0.5 + 0.5) * window.innerHeight;
    const el = document.createElement('div');
    el.className = 'damage-popup';
    el.textContent = text;
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    el.style.color = color;
    document.getElementById('fx-layer').appendChild(el);
    setTimeout(() => el.remove(), 900);
  }

  showSkillBanner(text, color = '#fde047') {
    const el = document.getElementById('skill-banner');
    if (!el) return;
    el.textContent = text;
    el.style.borderColor = color;
    el.style.color = color;
    el.classList.remove('hidden');
    clearTimeout(this._bannerTimeout);
    this._bannerTimeout = setTimeout(() => el.classList.add('hidden'), 1750);
  }

  showToast(text, color = '#38bdf8') {
    const el = document.getElementById('toast-msg');
    if (!el) return;
    el.textContent = text;
    el.style.borderLeftColor = color;
    el.classList.remove('hidden');
    clearTimeout(this._toastTimeout);
    this._toastTimeout = setTimeout(() => el.classList.add('hidden'), 2200);
  }

  // ============================================================
  // MENU, AAA TITLE NAVIGATION, OPTIONS MODAL & UI WIRING
  // ============================================================
  switchMenuTab(target) {
    const tabName = target || 'solo';
    this.selectedMenuMode = tabName;
    if (tabName !== 'solo') {
      this.activePickSlot = 'p1';
    }

    document.querySelectorAll('.mode-tab').forEach((t) => {
      t.classList.toggle('active', t.dataset.tab === tabName);
    });
    const soloPanel = document.getElementById('panel-solo');
    const trainingPanel = document.getElementById('panel-training');
    const onlinePanel = document.getElementById('panel-online');
    if (soloPanel) soloPanel.classList.toggle('hidden', tabName !== 'solo');
    if (trainingPanel) trainingPanel.classList.toggle('hidden', tabName !== 'training');
    if (onlinePanel) onlinePanel.classList.toggle('hidden', tabName !== 'online');

    // Show the active Sparking! ZERO Launch CTA on the bottom-right dock
    const btnSolo = document.getElementById('btn-start-solo');
    const btnTrain = document.getElementById('btn-start-training');
    const btnOnline = document.getElementById('btn-start-online');
    if (btnSolo) btnSolo.classList.toggle('hidden', tabName !== 'solo');
    if (btnTrain) btnTrain.classList.toggle('hidden', tabName !== 'training');
    if (btnOnline) btnOnline.classList.toggle('hidden', tabName !== 'online');

    // Keep right-hand P2 preview card visible in Solo & Training; hide in Online so online drawer has clean space
    const p2Card = document.getElementById('preview-p2-card');
    if (p2Card) p2Card.classList.toggle('hidden', tabName === 'online');

    this.renderCharacterGrids();
    this.updatePreviewInfoCards();
    if (this.charSelectOpen && !this.inMatch) {
      this.updateCharacterPreviewStage('both');
    }
  }

  openMenuPanel(tabName) {
    window.AnimeArena.sound.play('ui');
    this.charSelectOpen = true;
    this.setTitleBackdropVisible(false);
    this.ensureBasePortraits();

    const optModal = document.getElementById('options-modal');
    if (optModal) optModal.classList.add('hidden');
    const titleLayer = document.getElementById('title-screen-layer');
    if (titleLayer) titleLayer.classList.add('hidden');
    const panelModal = document.getElementById('menu-panel-modal');
    if (panelModal) panelModal.classList.remove('hidden');

    this.switchMenuTab(tabName || 'solo');
  }

  openOptionsModal() {
    window.AnimeArena.sound.play('ui');
    this.charSelectOpen = false;
    this.clearCharacterPreviewStage();
    const panelModal = document.getElementById('menu-panel-modal');
    if (panelModal) panelModal.classList.add('hidden');
    const titleLayer = document.getElementById('title-screen-layer');
    if (titleLayer) titleLayer.classList.remove('hidden');
    this.setTitleBackdropVisible(true);
    this.syncOptionsUI();
    const optModal = document.getElementById('options-modal');
    if (optModal) optModal.classList.remove('hidden');
  }

  closeMenuPanels() {
    this.charSelectOpen = false;
    this.clearCharacterPreviewStage();
    const panelModal = document.getElementById('menu-panel-modal');
    const optModal = document.getElementById('options-modal');
    const titleLayer = document.getElementById('title-screen-layer');
    if (panelModal) panelModal.classList.add('hidden');
    if (optModal) optModal.classList.add('hidden');
    if (!this.inMatch) {
      if (titleLayer) titleLayer.classList.remove('hidden');
      this.setTitleBackdropVisible(true);
    }
  }

  setActivePickSlot(slot) {
    if (this.selectedMenuMode !== 'solo') {
      this.activePickSlot = 'p1';
    } else {
      this.activePickSlot = slot === 'p2' ? 'p2' : 'p1';
    }
    this.updatePreviewInfoCards();
  }

  updatePreviewInfoCards() {
    this.ensureBasePortraits();
    const p1Cfg = window.AnimeArena.CHARACTERS[this.selectedP1Char] || window.AnimeArena.CHARACTERS.jinwoo;
    const isTraining = this.selectedMenuMode === 'training';
    const p2Id = isTraining ? 'dummy' : this.selectedP2Char;
    const p2Cfg = isTraining
      ? { id: 'dummy', name: 'Người Rơm Tập Luyện', seriesTag: 'TRAINING DUMMY', stats: { maxHp: 5000, baseDamage: 0, speed: 0 } }
      : (window.AnimeArena.CHARACTERS[p2Id] || window.AnimeArena.CHARACTERS.gilgamesh);

    const fillCard = (prefix, cfg, charId, baseTagText) => {
      const img = document.getElementById(`preview-${prefix}-img`);
      const series = document.getElementById(`preview-${prefix}-series`);
      const name = document.getElementById(`preview-${prefix}-name`);
      const baseTag = document.getElementById(`preview-${prefix}-base-tag`);
      const hpBar = document.getElementById(`preview-${prefix}-hp`);
      const atkBar = document.getElementById(`preview-${prefix}-atk`);
      const spdBar = document.getElementById(`preview-${prefix}-spd`);

      if (img && this.basePortraits[charId]) img.src = this.basePortraits[charId];
      if (series) series.textContent = cfg.seriesTag || 'FIGHTER';
      if (name) name.textContent = cfg.name;
      if (baseTag) baseTag.textContent = baseTagText;

      const hpPct = charId === 'dummy' ? 100 : Math.max(25, Math.min(100, Math.round((cfg.stats.maxHp / 1320) * 100)));
      const atkPct = charId === 'dummy' ? 12 : Math.max(25, Math.min(100, Math.round((cfg.stats.baseDamage / 46) * 100)));
      const spdPct = charId === 'dummy' ? 12 : Math.max(25, Math.min(100, Math.round((cfg.stats.speed / 15.8) * 100)));
      if (hpBar) hpBar.style.width = `${hpPct}%`;
      if (atkBar) atkBar.style.width = `${atkPct}%`;
      if (spdBar) spdBar.style.width = `${spdPct}%`;
    };

    fillCard('p1', p1Cfg, this.selectedP1Char, 'DẠNG BASE');
    fillCard('p2', p2Cfg, p2Id, isTraining ? 'NGƯỜI RƠM' : 'DẠNG BASE');

    const btnP1 = document.getElementById('btn-pick-p1');
    const btnP2 = document.getElementById('btn-pick-p2');
    const cardP1 = document.getElementById('preview-p1-card');
    const cardP2 = document.getElementById('preview-p2-card');
    const p1Active = this.activePickSlot === 'p1' || this.selectedMenuMode !== 'solo';
    const p2Active = this.selectedMenuMode === 'solo' && this.activePickSlot === 'p2';

    if (btnP1) btnP1.classList.toggle('is-active', p1Active);
    if (cardP1) cardP1.classList.toggle('is-picking', p1Active);
    if (btnP2) {
      btnP2.classList.toggle('is-active', p2Active);
      btnP2.disabled = isTraining;
      const lbl = btnP2.querySelector('.sz-unskew');
      if (lbl) lbl.textContent = isTraining ? 'P2 • NGƯỜI RƠM' : 'P2 • ĐỐI THỦ';
    }
    if (cardP2) cardP2.classList.toggle('is-picking', p2Active);
  }

  syncAudioUI() {
    const muted = !!(window.AnimeArena.sound && window.AnimeArena.sound.muted);
    const hudMute = document.getElementById('btn-mute');
    if (hudMute) hudMute.textContent = muted ? 'Tắt Tiếng' : 'Âm Thanh';
    const optMute = document.getElementById('opt-mute-toggle');
    if (optMute) {
      optMute.textContent = muted ? 'TẮT' : 'BẬT';
      optMute.setAttribute('aria-pressed', muted ? 'false' : 'true');
      optMute.classList.toggle('is-on', !muted);
      optMute.classList.toggle('is-off', muted);
    }
  }

  syncOptionsUI() {
    this.syncAudioUI();
    const optBloom = document.getElementById('opt-bloom-toggle');
    if (optBloom) {
      optBloom.textContent = this.bloomEnabled ? 'BẬT' : 'TẮT';
      optBloom.setAttribute('aria-pressed', this.bloomEnabled ? 'true' : 'false');
      optBloom.classList.toggle('is-on', this.bloomEnabled);
      optBloom.classList.toggle('is-off', !this.bloomEnabled);
    }
    const camSel = document.getElementById('opt-cam-select');
    if (camSel) {
      camSel.value = String(this.camModeIndex);
    }
  }

  bindUI() {
    // Register bulletproof serial portrait refresh listener BEFORE building initial grids
    // so zero async 'anime-assets-ready' events (face-images, jinwoo OBJ, gilgamesh OBJ) are ever dropped!
    window.addEventListener('anime-assets-ready', (e) => {
      if (this._isSnapshottingPortrait) return;
      const charId = (e && e.detail && e.detail.charId) ? e.detail.charId : null;
      if (charId) this.enqueuePortraitRefresh(charId);
    });

    this.renderCharacterGrids();
    this.updatePreviewInfoCards();
    this.renderArenaGrid();
    this.syncOptionsUI();

    // Guaranteed fallback refresh once initial OBJ/GLB & face assets settle
    const kickObjPortraits = () => {
      this.enqueuePortraitRefresh('jinwoo');
      this.enqueuePortraitRefresh('gilgamesh');
      this.enqueuePortraitRefresh('kaido');
      this.enqueuePortraitRefresh('asta');
      this.enqueuePortraitRefresh('levi');
    };
    if (window.AnimeArena.modelFactory && typeof window.AnimeArena.modelFactory.whenAssetsReady === 'function') {
      window.AnimeArena.modelFactory.whenAssetsReady().then(() => {
        setTimeout(kickObjPortraits, 150);
      });
    } else {
      setTimeout(kickObjPortraits, 450);
    }

    // AAA Title Screen Left Navigation
    const navPlay = document.getElementById('nav-play');
    const navTraining = document.getElementById('nav-training');
    const navOnline = document.getElementById('nav-online');
    const navRoster = document.getElementById('nav-roster');
    const navOptions = document.getElementById('nav-options');
    const btnClosePanel = document.getElementById('btn-close-panel');
    const btnCloseOptions = document.getElementById('btn-close-options');
    const panelModal = document.getElementById('menu-panel-modal');
    const optModal = document.getElementById('options-modal');

    if (navPlay) navPlay.addEventListener('click', () => this.openMenuPanel('solo'));
    if (navTraining) navTraining.addEventListener('click', () => this.openMenuPanel('training'));
    if (navOnline) navOnline.addEventListener('click', () => this.openMenuPanel('online'));
    if (navRoster) navRoster.addEventListener('click', () => this.openMenuPanel('solo'));
    if (navOptions) navOptions.addEventListener('click', () => this.openOptionsModal());
    if (btnClosePanel) {
      btnClosePanel.addEventListener('click', () => {
        window.AnimeArena.sound.play('ui');
        this.closeMenuPanels();
      });
    }
    if (btnCloseOptions) {
      btnCloseOptions.addEventListener('click', () => {
        window.AnimeArena.sound.play('ui');
        this.closeMenuPanels();
      });
    }
    if (panelModal) {
      panelModal.addEventListener('click', (e) => {
        if (e.target === panelModal) this.closeMenuPanels();
      });
    }
    if (optModal) {
      optModal.addEventListener('click', (e) => {
        if (e.target === optModal) this.closeMenuPanels();
      });
    }

    // Options Modal Controls (Audio Mute, HDR Bloom Toggle, Default Camera Mode)
    const optMute = document.getElementById('opt-mute-toggle');
    if (optMute) {
      optMute.addEventListener('click', () => {
        window.AnimeArena.sound.toggleMute();
        this.syncAudioUI();
        if (!window.AnimeArena.sound.muted) window.AnimeArena.sound.play('ui');
      });
    }
    const optBloom = document.getElementById('opt-bloom-toggle');
    if (optBloom) {
      optBloom.addEventListener('click', () => {
        window.AnimeArena.sound.play('ui');
        this.bloomEnabled = !this.bloomEnabled;
        if (this.bloomPass) {
          this.bloomPass.enabled = this.bloomEnabled;
        }
        this.syncOptionsUI();
      });
    }
    const optCam = document.getElementById('opt-cam-select');
    if (optCam) {
      optCam.addEventListener('change', (e) => {
        window.AnimeArena.sound.play('ui');
        this.camModeIndex = Math.max(0, Math.min(CAMERA_MODES.length - 1, Number(e.target.value) || 0));
        this.camOffsetYaw = 0;
        this.updateCameraBadge();
      });
    }

    // Sparking! ZERO P1/P2 Slot Pick Toggles
    const btnPickP1 = document.getElementById('btn-pick-p1');
    const btnPickP2 = document.getElementById('btn-pick-p2');
    if (btnPickP1) {
      btnPickP1.addEventListener('click', () => {
        window.AnimeArena.sound.play('ui');
        this.setActivePickSlot('p1');
      });
    }
    if (btnPickP2) {
      btnPickP2.addEventListener('click', () => {
        if (this.selectedMenuMode !== 'solo') return;
        window.AnimeArena.sound.play('ui');
        this.setActivePickSlot('p2');
      });
    }

    // Tab switches (Solo vs Training vs Online Room)
    document.querySelectorAll('.mode-tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        window.AnimeArena.sound.play('ui');
        this.switchMenuTab(tab.dataset.tab);
      });
    });

    // Solo Fight Start
    document.getElementById('btn-start-solo').addEventListener('click', () => {
      const diff = document.getElementById('bot-difficulty').value;
      this.ai.setDifficulty(diff);
      this.startMatch('solo', this.selectedP1Char, this.selectedP2Char, this.selectedArena);
    });

    // Training Mode (Straw Dummy) Start!
    document.getElementById('btn-start-training').addEventListener('click', () => {
      this.startMatch('training', this.selectedP1Char, 'dummy', this.selectedArena);
    });

    // Online Room Controls
    const roomInput = document.getElementById('room-code-input');
    const transportSelect = document.getElementById('online-transport');

    document.getElementById('btn-gen-code').addEventListener('click', () => {
      window.AnimeArena.sound.play('ui');
      roomInput.value = this.net.generateRandomCode();
    });

    document.getElementById('btn-create-room').addEventListener('click', () => {
      window.AnimeArena.sound.play('ui');
      const code = this.net.createRoom(roomInput.value, transportSelect.value);
      roomInput.value = code;
    });

    document.getElementById('btn-join-room').addEventListener('click', () => {
      window.AnimeArena.sound.play('ui');
      this.net.joinRoom(roomInput.value, transportSelect.value);
    });

    document.getElementById('btn-copy-code').addEventListener('click', () => {
      const code = document.getElementById('active-room-code').textContent;
      if (navigator.clipboard) navigator.clipboard.writeText(code).catch(() => {});
      this.showToast(`Đã sao chép mã phòng: ${code}`, '#4ade80');
    });

    document.getElementById('btn-start-online').addEventListener('click', () => {
      if (!this.net.connected || this.net.role !== 'host') return;
      this.net.sendStartMatch(this.selectedP1Char, this.remoteChar, this.selectedArena);
      this.startMatch('online', this.selectedP1Char, this.remoteChar, this.selectedArena);
    });

    // HUD Quick Buttons
    document.getElementById('btn-switch-cam').addEventListener('click', (e) => {
      e.stopPropagation();
      this.cycleCameraMode();
    });
    document.getElementById('btn-lock-mouse').addEventListener('click', (e) => {
      e.stopPropagation();
      this.togglePointerLock();
    });
    document.getElementById('btn-mute').addEventListener('click', (e) => {
      e.stopPropagation();
      window.AnimeArena.sound.toggleMute();
      this.syncAudioUI();
    });
    document.getElementById('btn-exit-match').addEventListener('click', (e) => {
      e.stopPropagation();
      this.returnToMenu();
    });

    // Bottom-Right Circular Rage / Transformation Orb ([F])
    const rageOrbBtn = document.getElementById('rage-orb-btn');
    if (rageOrbBtn) {
      rageOrbBtn.addEventListener('mousedown', (e) => e.stopPropagation());
      rageOrbBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (!this.inMatch || this.matchOver || !this.localPlayer) return;
        this.combat.transformFighter(this.localPlayer, false);
      });
    }

    // KO Rematch & Menu
    document.getElementById('btn-rematch').addEventListener('click', () => {
      if (this.mode === 'online') {
        if (this.net.role === 'host') {
          this.net.sendStartMatch(this.selectedP1Char, this.remoteChar, this.selectedArena);
          this.startMatch('online', this.selectedP1Char, this.remoteChar, this.selectedArena);
        } else {
          this.net.sendRematch();
          this.showToast('Đã gửi yêu cầu tái đấu tới Chủ phòng!', '#38bdf8');
        }
      } else if (this.mode === 'training') {
        this.startMatch('training', this.selectedP1Char, 'dummy', this.selectedArena);
      } else {
        this.startMatch('solo', this.selectedP1Char, this.selectedP2Char, this.selectedArena);
      }
    });
    document.getElementById('btn-ko-menu').addEventListener('click', () => this.returnToMenu());
  }

  renderCharacterGrids() {
    const rosterGrid = document.getElementById('roster-grid');
    if (!rosterGrid) return;
    this.ensureBasePortraits();

    const chars = Object.values(window.AnimeArena.CHARACTERS);
    rosterGrid.innerHTML = '';

    chars.forEach((ch) => {
      const isP1 = ch.id === this.selectedP1Char;
      const isP2 = this.selectedMenuMode === 'solo' && ch.id === this.selectedP2Char;
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `sz-char-card ${isP1 ? 'selected-p1' : ''} ${isP2 ? 'selected-p2' : ''}`;
      card.dataset.charId = ch.id;
      card.style.setProperty('--accent', ch.themeColor);
      const portraitSrc = this.basePortraits[ch.id] || '';
      card.innerHTML = `
        <div class="sz-card-inner">
          ${isP1 ? '<span class="sz-pick-badge p1-badge">P1</span>' : ''}
          ${isP2 ? '<span class="sz-pick-badge p2-badge">P2</span>' : ''}
          <img class="sz-card-portrait" src="${portraitSrc}" alt="${ch.name}" />
          <div class="sz-card-meta">
            <div class="sz-card-series">${ch.seriesTag}</div>
            <div class="sz-card-name">${ch.name}</div>
          </div>
        </div>
      `;
      card.addEventListener('click', () => {
        window.AnimeArena.sound.play('ui');
        if (this.selectedMenuMode === 'solo' && this.activePickSlot === 'p2') {
          this.selectedP2Char = ch.id;
          this.renderCharacterGrids();
          this.updatePreviewInfoCards();
          this.updateCharacterPreviewStage('p2');
        } else {
          this.selectedP1Char = ch.id;
          this.renderCharacterGrids();
          this.updatePreviewInfoCards();
          this.updateCharacterPreviewStage('p1');
          if (this.net.connected) this.net.sendLobby(this.selectedP1Char, this.selectedArena, true);
        }
      });
      rosterGrid.appendChild(card);
    });
  }

  renderArenaGrid() {
    const grid = document.getElementById('arena-grid');
    grid.innerHTML = '';
    Object.values(window.AnimeArena.ARENAS).forEach((ar) => {
      const card = document.createElement('div');
      card.className = `arena-card ${ar.id === this.selectedArena ? 'selected' : ''}`;
      card.dataset.arena = ar.id;
      card.style.setProperty('--accent', ar.accent);
      card.innerHTML = `
        <div class="arena-badge">${ar.badge}</div>
        <div class="arena-name">${ar.name}</div>
        <div class="arena-sub">${ar.subtitle}</div>
      `;
      card.addEventListener('click', () => {
        window.AnimeArena.sound.play('ui');
        this.selectedArena = ar.id;
        this.arena.build(ar.id); // Live 3D background preview updates immediately!
        this.refreshArenaCards();
        if (this.net.connected && this.net.role === 'host') {
          this.net.sendLobby(this.selectedP1Char, this.selectedArena, true);
        }
      });
      grid.appendChild(card);
    });
  }

  refreshArenaCards() {
    document.querySelectorAll('#arena-grid .arena-card').forEach((c) => {
      c.classList.toggle('selected', c.dataset.arena === this.selectedArena);
    });
  }

  openCustomModelModal() {
    const body = document.getElementById('model-modal-list');
    body.innerHTML = '';
    Object.values(window.AnimeArena.CHARACTERS).forEach((ch) => {
      const row = document.createElement('div');
      row.className = 'model-row';
      const hasCustom = !!window.AnimeArena.modelFactory.customModelUrls[ch.id];
      row.innerHTML = `
        <div>
          <strong>${ch.name}</strong> <span class="muted">(${ch.series})</span>
          <div class="muted small">${hasCustom ? '✅ Đã gắn Model .GLB tùy chỉnh' : (ch.onlineModelHints.githubRepo ? '🌐 Tự động nạp .GLB từ GitHub + Anime Rig dự phòng' : '🎨 Anime 3D Rig tích hợp (có thể nạp .GLB Sketchfab)')}</div>
        </div>
        <div class="model-actions">
          <label class="btn-mini">
            📂 Chọn file .GLB
            <input type="file" accept=".glb,.gltf" style="display:none" />
          </label>
          <a class="btn-mini link-btn" href="${ch.onlineModelHints.sketchfabSearch}" target="_blank" rel="noopener">🔍 Tìm trên Sketchfab</a>
        </div>
      `;
      const input = row.querySelector('input[type="file"]');
      input.addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (!file) return;
        window.AnimeArena.modelFactory.setCustomModelFile(ch.id, file);
        this.showToast(`Đã nạp model 3D [${file.name}] cho ${ch.name}!`, '#4ade80');
        this.openCustomModelModal();
      });
      body.appendChild(row);
    });
    document.getElementById('model-modal').classList.remove('hidden');
  }

  // ============================================================
  // MAIN GAME LOOP
  // ============================================================
  animate() {
    requestAnimationFrame(() => this.animate());
    const dt = Math.min(this.clock.getDelta(), 0.05);
    this.elapsed += dt;

    // Hitstop: crisp fighter freeze on heavy impacts while keeping camera shake,
    // hit-flash countdown, and combat VFX particles ticking smoothly!
    let dtFighter = dt;
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      dtFighter = 0;
    }
    this.fighterElapsed += dtFighter;

    this.arena.update(dt, this.elapsed);

    if (this.inMatch) {
      for (const f of this.fighters) {
        this.updateFighterHitFlash(f);
      }

      if (dtFighter > 0) {
        if (!this.matchOver) {
          this.updateLocalPlayer(dtFighter);
          if (this.mode === 'solo') {
            this.ai.update(this.remotePlayer, this.localPlayer, dtFighter, this.combat);
          }
        }

        for (const f of this.fighters) {
          this.updateFighterPhysics(f, dtFighter);
        }
      }

      this.combat.update(dt);

      for (const f of this.fighters) {
        this.updateFighterExpression(f, dt);
      }

      this.updateHUD(dtFighter, dt);

      // Online 30Hz state sync
      if (this.mode === 'online' && this.net.connected && this.localPlayer) {
        this.netSyncAccum += dt;
        if (this.netSyncAccum >= 0.035) {
          this.netSyncAccum = 0;
          this.net.sendState(this.localPlayer);
        }
      }
    } else {
      if (this.charSelectOpen) {
        this.updateCharacterPreviewAnim(dt);
      } else {
        this.updateTitleBackdrop(dt);
      }
    }

    this.updateCamera(dt);
    if (this.composer) {
      this.composer.render(dt);
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }
}

window.addEventListener('DOMContentLoaded', () => {
  const game = new AnimeArenaGame();
  window.AnimeArena.game = game;
  window.game = game;
});
