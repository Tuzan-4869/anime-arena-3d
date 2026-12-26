// ============================================================
// ANIME MULTIVERSE CLASH 3D â€” Upgraded Arena-Scaled 3D Models & Forms
// Supports:
//  1) Online .GLB anime models with strict arena-fit scale & pivot clamping
//  2) Refined sculpted 3D rigs for all 6 heroes (Goku, Luffy, Naruto,
//     Gilgamesh, Sung Jin-Woo, Saber) + live multi-form transformations!
// ============================================================
window.AnimeArena = window.AnimeArena || {};

class CharacterModelFactory {
  constructor() {
    this.preferOnlineGLB = false;
    this.targetHeight = 2.55;
    this.maxFootprint = 2.0;
    this.customModelUrls = {};
    this.onlineUrlCache = {};
    this.faceCache = {};
    this.jinwooMatCache = {};
    this.objPartCache = {};
    this.glbPartCache = {};
    this.autoEmissiveCache = {};
    this.sharpenedMonarchCache = {};
    this.kaidoBaseTexCache = {};
    this.kaidoHybridTexCache = {};
    this.kaidoMuscleTexCache = {};
    this.kaidoMauTexCache = null;
    this.kaidoCinematicTexCache = null;
    this.astaTexCache = null;
    this.astaSigilTexCache = null;
    this.pendingAssetPromises = [];
    this.gilFaceImages = {};
    this.gilFaceLoadPromise = null;
    this.gilFaceImagesReady = false;
    this.liveGilgameshVisuals = new Set();
    this.sjFaceImages = {};
    this.sjFaceLoadPromise = null;
    this.sjFaceImagesReady = false;
    this.liveJinWooVisuals = new Set();
    this.leviFaceImages = {};
    this.leviFaceLoadPromise = null;
    this.leviFaceImagesReady = false;
    this.leviWingsTex = null;
    this.leviTexCache = null;
    this.liveLeviVisuals = new Set();
    this.toonGradient = this.createToonGradient();
    this.inkOutlineMat = new THREE.MeshBasicMaterial({ color: 0x09090b, side: THREE.BackSide });
    this.hitFlashMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xffffff,
      emissiveIntensity: 1.65,
      roughness: 0.15,
      metalness: 0.0
    });
    const emptyData = new Uint8Array([0, 0, 0, 255, 0, 0, 0, 255, 0, 0, 0, 255, 0, 0, 0, 255]);
    this.emptyEmissiveTex = new THREE.DataTexture(emptyData, 2, 2, THREE.RGBAFormat);
    this.emptyEmissiveTex.needsUpdate = true;
  }

  setSRGB(tex) {
    if (!tex) return tex;
    tex.encoding = THREE.sRGBEncoding;
    if ('colorSpace' in tex && THREE.SRGBColorSpace) {
      tex.colorSpace = THREE.SRGBColorSpace;
    }
    // Only mark needsUpdate when image data is actually present (prevents Three.js r147 async TextureLoader warnings!)
    if (tex.image) tex.needsUpdate = true;
    return tex;
  }

  whenAssetsReady() {
    if (!this.pendingAssetPromises || !this.pendingAssetPromises.length) {
      return Promise.resolve([]);
    }
    return Promise.all(this.pendingAssetPromises.map((p) => p.catch(() => null)));
  }

  // Wait reliably for an async Three.js MTLLoader/TextureLoader texture whose .image starts undefined until PNG decode finishes!
  waitForTextureImage(diffMap, onReady) {
    const isImgReady = (im) => !!(
      im && (
        (im.naturalWidth > 0 && im.naturalHeight > 0) ||
        (im.width > 0 && im.height > 0 && (!('complete' in im) || im.complete))
      )
    );
    if (diffMap && isImgReady(diffMap.image)) {
      onReady(diffMap.image);
      return Promise.resolve(diffMap.image);
    }
    const p = new Promise((resolve) => {
      let settled = false;
      let attempts = 0;
      const finish = (im) => {
        if (settled) return;
        settled = true;
        if (im) onReady(im);
        resolve(im || null);
      };
      const poll = () => {
        if (settled) return;
        const cur = diffMap && diffMap.image;
        if (isImgReady(cur)) {
          finish(cur);
          return;
        }
        if (cur && typeof cur.addEventListener === 'function' && !cur._sjHookedLoad) {
          cur._sjHookedLoad = true;
          cur.addEventListener('load', () => finish(cur), { once: true });
          cur.addEventListener('error', () => finish(null), { once: true });
        }
        if (++attempts >= 120) {
          finish(null);
          return;
        }
        setTimeout(poll, 35);
      };
      poll();
    });
    this.pendingAssetPromises.push(p);
    return p;
  }

  // Reusable cached Binary GLB loader (clones scene safely per fighter instance, anisotropy = 8, castShadow = true!)
  loadGlbPart(url, opts = {}) {
    if (typeof THREE === 'undefined' || !THREE.GLTFLoader) {
      return Promise.resolve(null);
    }
    if (!this.glbPartCache[url]) {
      const p = new Promise((resolve) => {
        try {
          const loader = new THREE.GLTFLoader();
          loader.load(
            url,
            (gltf) => {
              const scene = gltf && gltf.scene ? gltf.scene : null;
              if (scene) {
                scene.traverse((ch) => {
                  if (!ch.isMesh) return;
                  ch.castShadow = true;
                  ch.receiveShadow = true;
                  const mats = Array.isArray(ch.material) ? ch.material : [ch.material];
                  mats.forEach((m) => {
                    if (!m) return;
                    if (m.map) m.map.anisotropy = 8;
                    if (m.emissiveMap) m.emissiveMap.anisotropy = 8;
                    if (m.normalMap) m.normalMap.anisotropy = 8;
                    if (opts.doubleSide !== false) m.side = THREE.DoubleSide;
                  });
                });
              }
              resolve(scene);
            },
            undefined,
            (err) => {
              console.warn(`[GLTFLoader] Failed to load ${url}:`, err);
              resolve(null);
            }
          );
        } catch (err) {
          console.warn(`[GLTFLoader] Exception loading ${url}:`, err);
          resolve(null);
        }
      });
      this.glbPartCache[url] = p;
      this.pendingAssetPromises.push(p);
    }
    return this.glbPartCache[url].then((tpl) => {
      if (!tpl) return null;
      const cloned = tpl.clone(true);
      if (opts.cloneMaterials) {
        cloned.traverse((ch) => {
          if (!ch.isMesh || !ch.material) return;
          ch.material = Array.isArray(ch.material)
            ? ch.material.map((m) => (m ? m.clone() : m))
            : ch.material.clone();
        });
      }
      return cloned;
    });
  }

  // Cached async-safe Base Yonko skin unifier (Form 0):
  // Supports flipY option (false for GLB UVs, true for OBJ UVs) and gently lifts warm bronzed face pixels
  // so KaidoHeadFace matches KaidoSkinMuscle (#b78266) 100% seamlessly!
  buildKaidoUnifiedBaseTexture(diffMap, isHead = false, flipY = true) {
    if (!diffMap) return null;
    const img = diffMap.image;
    const srcKey = `${(img && (img.currentSrc || img.src)) || diffMap.uuid || 'kaido_base'}|${isHead ? 'h' : 'b'}|${flipY ? '1' : '0'}`;
    if (this.kaidoBaseTexCache[srcKey]) return this.kaidoBaseTexCache[srcKey];

    const c = document.createElement('canvas');
    c.width = 512; c.height = 256;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#b78266';
    ctx.fillRect(0, 0, 512, 256);
    const tex = this.setSRGB(new THREE.CanvasTexture(c));
    tex.flipY = flipY;
    tex.anisotropy = 8;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    this.kaidoBaseTexCache[srcKey] = tex;

    const processBase = (srcImg) => {
      const iw = srcImg && (srcImg.naturalWidth || srcImg.width);
      const ih = srcImg && (srcImg.naturalHeight || srcImg.height);
      if (!iw || !ih) return;
      const w = Math.min(1024, iw);
      const h = Math.min(1024, ih);
      c.width = w; c.height = h;
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(srcImg, 0, 0, w, h);
      try {
        const imgData = ctx.getImageData(0, 0, w, h);
        const d = imgData.data;
        const clamp = (v) => (v < 0 ? 0 : (v > 255 ? 255 : v));

        for (let i = 0; i < d.length; i += 4) {
          const r = d[i], g = d[i + 1], b = d[i + 2];

          // Protect dark ink outlines, black beard/hair/boots
          if (r < 55 && g < 55 && b < 55) continue;
          // Protect bright white rope/teeth/sclera & neutral greys
          if (b >= 170 && (r - b) < 30) continue;
          if (Math.abs(r - g) < 12 && Math.abs(g - b) < 12) continue;
          // Protect purple waist sash
          if (b > g + 10) continue;
          // Protect golden irises
          if (r > 150 && g > 130 && b < 85 && (r - g) < 42) continue;
          // Protect vivid crimson-orange dragon tattoo & X-scar
          if (r > 135 && g < 72) continue;
          if (!isHead && r > 135 && (r - g) > 58 && (g / r) < 0.65) continue;

          if (isHead) {
            // Gently lift warm bronzed face pixels (~1.06x) so KaidoHeadFace matches KaidoSkinMuscle seamlessly!
            if (r >= 82 && r > g + 8 && g > b + 4 && (r - b) >= 20) {
              d[i]     = clamp(Math.round(r * 1.06));
              d[i + 1] = clamp(Math.round(g * 1.06));
              d[i + 2] = clamp(Math.round(b * 1.06));
            }
          } else {
            // Map pale yellow-peach body skin (including shaded muscle creases) to rich bronzed tan (#b78266)!
            const isPeachBody = (
              r >= 135 && g >= 95 && b >= 65 &&
              r > g + 10 && g > b + 5 && (r - b) >= 24
            );
            if (!isPeachBody) continue;
            const rawLum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
            const lumRatio = Math.max(0.46, Math.min(1.16, rawLum / 0.785));
            d[i]     = clamp(Math.round(183 * lumRatio));
            d[i + 1] = clamp(Math.round(130 * lumRatio));
            d[i + 2] = clamp(Math.round(102 * lumRatio));
          }
        }
        ctx.putImageData(imgData, 0, 0);
        tex.needsUpdate = true;
      } catch (e) {
        // Ignore cross-origin canvas taint if any
      }
    };

    this.waitForTextureImage(diffMap, (loadedImg) => {
      processBase(loadedImg);
      if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
        window.dispatchEvent(new CustomEvent('anime-assets-ready', { detail: { charId: 'kaido', source: 'base-unified' } }));
      }
    });
    return tex;
  }

  // Cached real Roblox Studio PNG textures for kaido_mau_*.glb (ALL flipY = false, anisotropy = 8!)
  getKaidoMauTextures() {
    if (this.kaidoMauTexCache) return this.kaidoMauTexCache;
    const base = 'assets/models/kaido/model_kaido_mau/';
    const loader = new THREE.TextureLoader();
    const loadGlbTex = (file, isSRGB = true, wrapRepeat = false) => {
      const tex = loader.load(base + file, () => {
        if (tex.image) tex.needsUpdate = true;
        if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
          window.dispatchEvent(new CustomEvent('anime-assets-ready', { detail: { charId: 'kaido', source: file } }));
        }
      });
      tex.flipY = false;
      tex.anisotropy = 8;
      if (wrapRepeat) {
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
      }
      if (isSRGB) this.setSRGB(tex);
      return tex;
    };

    const kaido1Diff = loadGlbTex('Kaido1_diff.png', true, false);
    const chestTattooDiff = loadGlbTex('MeshesbetterSpcube0023_diff.png', true, false);
    const capeDiff = loadGlbTex('Cape1_diff.png', true, false);
    const scarDiff = loadGlbTex('Meshpart7_diff.png', true, false);
    const scarNmap = loadGlbTex('Meshpart7_nmap.png', false, false);

    // Pre-build flipY = false Face Diffuse variants (Form 0 Unified Bronzed Tan & Form 1 Vivid Azure-Blue Scales!)
    const faceBaseDiff = this.buildKaidoUnifiedBaseTexture(kaido1Diff, true, false);
    const faceHybridDiff = this.buildKaidoHybridBlueTexture(kaido1Diff, true, false);

    this.kaidoMauTexCache = {
      kaido1Diff,
      faceBaseDiff,
      faceHybridDiff,
      chestTattooDiff,
      capeDiff,
      scarDiff,
      scarNmap
    };
    return this.kaidoMauTexCache;
  }

  // Cached procedural cinematic textures for Kaido's All-3-Form Yonko/Hybrid/Sky-Dragon VFX!
  getKaidoCinematicTextures() {
    if (this.kaidoCinematicTexCache) return this.kaidoCinematicTexCache;

    // 1. Concentric Haki / Emperor Ground Ring (radial glowing energy circle with jagged lightning arcs)
    const makeGroundRing = (innerCol, midCol, outerCol) => {
      const c = document.createElement('canvas'); c.width = 512; c.height = 512;
      const ctx = c.getContext('2d');
      ctx.clearRect(0, 0, 512, 512);
      const rg = ctx.createRadialGradient(256, 256, 70, 256, 256, 248);
      rg.addColorStop(0.0, 'rgba(0,0,0,0)');
      rg.addColorStop(0.42, 'rgba(0,0,0,0)');
      rg.addColorStop(0.62, innerCol);
      rg.addColorStop(0.76, midCol);
      rg.addColorStop(0.92, outerCol);
      rg.addColorStop(1.0, 'rgba(0,0,0,0)');
      ctx.fillStyle = rg;
      ctx.beginPath(); ctx.arc(256, 256, 248, 0, Math.PI * 2); ctx.fill();

      // Inner swirling rune/energy arcs
      ctx.strokeStyle = innerCol;
      ctx.lineWidth = 4;
      for (let i = 0; i < 6; i++) {
        const a0 = (i / 6) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(256, 256, 178 + (i % 2) * 24, a0, a0 + 0.72);
        ctx.stroke();
      }
      // Subtle radial shock rays
      ctx.strokeStyle = midCol;
      ctx.lineWidth = 2.5;
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(256 + Math.cos(a) * 145, 256 + Math.sin(a) * 145);
        ctx.lineTo(256 + Math.cos(a) * 234, 256 + Math.sin(a) * 234);
        ctx.stroke();
      }
      const tex = this.setSRGB(new THREE.CanvasTexture(c));
      tex.anisotropy = 4;
      return tex;
    };

    // 2. Translucent Blazing Orange-Gold Homuragumo Flame Cloud Ribbon Texture (wraps seamlessly along U!)
    const makeHomuragumoRibbonTex = () => {
      const c = document.createElement('canvas'); c.width = 512; c.height = 128;
      const ctx = c.getContext('2d');
      ctx.clearRect(0, 0, 512, 128);
      for (let i = 0; i < 18; i++) {
        const cx = (i / 18) * 512;
        const cy = 64 + Math.sin(i * 1.4) * 14;
        const rx = 44 + (i % 3) * 12;
        const ry = 26 + (i % 2) * 10;
        const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, rx);
        g.addColorStop(0.0, 'rgba(255, 247, 204, 0.95)');
        g.addColorStop(0.32, 'rgba(251, 146, 60, 0.84)');
        g.addColorStop(0.70, 'rgba(234, 88, 12, 0.42)');
        g.addColorStop(1.0, 'rgba(180, 35, 10, 0.0)');
        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(1.0, ry / rx);
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(0, 0, rx, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
      const tex = this.setSRGB(new THREE.CanvasTexture(c));
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.anisotropy = 4;
      return tex;
    };

    // 3. Swirling Azure-Gold Storm Magic Vortex Disc for Form 2 Giant Azure Dragon!
    const makeStormVortexTex = () => {
      const c = document.createElement('canvas'); c.width = 512; c.height = 512;
      const ctx = c.getContext('2d');
      ctx.clearRect(0, 0, 512, 512);
      const rg = ctx.createRadialGradient(256, 256, 24, 256, 256, 250);
      rg.addColorStop(0.0, 'rgba(56, 189, 248, 0.12)');
      rg.addColorStop(0.45, 'rgba(14, 165, 233, 0.42)');
      rg.addColorStop(0.75, 'rgba(251, 191, 36, 0.34)');
      rg.addColorStop(0.92, 'rgba(30, 64, 175, 0.18)');
      rg.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
      ctx.fillStyle = rg;
      ctx.beginPath(); ctx.arc(256, 256, 250, 0, Math.PI * 2); ctx.fill();

      // 6 sweeping spiral wind-storm arms
      for (let arm = 0; arm < 6; arm++) {
        const aBase = (arm / 6) * Math.PI * 2;
        ctx.strokeStyle = arm % 2 === 0 ? 'rgba(125, 211, 252, 0.78)' : 'rgba(253, 224, 71, 0.68)';
        ctx.lineWidth = arm % 2 === 0 ? 7 : 4.5;
        ctx.beginPath();
        for (let s = 0; s <= 28; s++) {
          const t = s / 28;
          const r = 34 + t * 204;
          const a = aBase + t * 2.55;
          const px = 256 + Math.cos(a) * r;
          const py = 256 + Math.sin(a) * r;
          if (s === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
      const tex = this.setSRGB(new THREE.CanvasTexture(c));
      tex.anisotropy = 4;
      return tex;
    };

    // 4. Glowing Ember Mote Sprite
    const makeEmberTex = () => {
      const c = document.createElement('canvas'); c.width = 64; c.height = 64;
      const ctx = c.getContext('2d');
      const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
      g.addColorStop(0.0, 'rgba(255, 254, 240, 1.0)');
      g.addColorStop(0.35, 'rgba(253, 186, 116, 0.92)');
      g.addColorStop(0.75, 'rgba(234, 88, 12, 0.45)');
      g.addColorStop(1.0, 'rgba(234, 88, 12, 0.0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 64, 64);
      const tex = this.setSRGB(new THREE.CanvasTexture(c));
      return tex;
    };

    this.kaidoCinematicTexCache = {
      yonkoRing: makeGroundRing('rgba(220, 38, 38, 0.85)', 'rgba(126, 34, 206, 0.68)', 'rgba(88, 28, 135, 0.16)'),
      hybridRing: makeGroundRing('rgba(56, 189, 248, 0.92)', 'rgba(139, 92, 246, 0.72)', 'rgba(239, 68, 68, 0.20)'),
      homuragumoRibbon: makeHomuragumoRibbonTex(),
      stormVortex: makeStormVortexTex(),
      ember: makeEmberTex()
    };
    return this.kaidoCinematicTexCache;
  }

  // Cached real Roblox Studio PNG textures for Asta (ALL flipY = false, anisotropy = 8, sRGB!)
  getAstaTextures() {
    if (this.astaTexCache) return this.astaTexCache;
    const loader = new THREE.TextureLoader();
    const loadGlbTex = (relPath) => {
      const tex = loader.load('assets/models/asta/' + relPath, () => {
        if (tex.image) tex.needsUpdate = true;
        if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
          window.dispatchEvent(new CustomEvent('anime-assets-ready', { detail: { charId: 'asta', source: relPath } }));
        }
      });
      tex.flipY = false;
      tex.anisotropy = 8;
      this.setSRGB(tex);
      return tex;
    };

    const f2Eyes = loadGlbTex('form2/Asta4_diff.png');
    // Extract red-channel crimson eye emissive map from form2/Asta4_diff.png so Black Asta's devil right eye glows under Bloom!
    const f2EyeEmCanvas = document.createElement('canvas');
    f2EyeEmCanvas.width = 256; f2EyeEmCanvas.height = 256;
    const f2EyeEmCtx = f2EyeEmCanvas.getContext('2d');
    f2EyeEmCtx.fillStyle = '#000000';
    f2EyeEmCtx.fillRect(0, 0, 256, 256);
    const f2EyesEmissive = this.setSRGB(new THREE.CanvasTexture(f2EyeEmCanvas));
    f2EyesEmissive.flipY = false;
    f2EyesEmissive.anisotropy = 8;
    this.waitForTextureImage(f2Eyes, (img) => {
      const iw = img && (img.naturalWidth || img.width);
      const ih = img && (img.naturalHeight || img.height);
      if (!iw || !ih) return;
      const w = Math.min(512, iw), h = Math.min(512, ih);
      f2EyeEmCanvas.width = w; f2EyeEmCanvas.height = h;
      f2EyeEmCtx.clearRect(0, 0, w, h);
      f2EyeEmCtx.drawImage(img, 0, 0, w, h);
      try {
        const id = f2EyeEmCtx.getImageData(0, 0, w, h);
        const d = id.data;
        for (let i = 0; i < d.length; i += 4) {
          const r = d[i], g = d[i + 1], b = d[i + 2], a = d[i + 3];
          if (a > 30 && r > 110 && r > g + 35 && r > b + 35) {
            d[i] = 255; d[i + 1] = 36; d[i + 2] = 48; d[i + 3] = 255;
          } else {
            d[i] = 0; d[i + 1] = 0; d[i + 2] = 0; d[i + 3] = 255;
          }
        }
        f2EyeEmCtx.putImageData(id, 0, 0);
        f2EyesEmissive.needsUpdate = true;
      } catch (e) {
        // Ignore canvas taint if any
      }
    });

    this.astaTexCache = {
      f1Body: loadGlbTex('form1/Asta1_diff.png'),
      f1Eyes: loadGlbTex('form1/Asta7_diff.png'),
      f1Mouth: loadGlbTex('form1/Asta8_diff.png'),
      f1Logo: loadGlbTex('form1/Logo1_diff.png'),
      f2Body: loadGlbTex('form2/Asta7_diff.png'),
      f2Eyes,
      f2EyesEmissive,
      f2SideL: loadGlbTex('form2/Asta6_diff.png'),
      f2Logo: loadGlbTex('form2/Meshesastahathairok0071_diff.png')
    };
    return this.astaTexCache;
  }

  // Cached procedural 5-Leaf Clover Devil Sigil & Base Anti-Magic Ground Ring textures for Asta!
  getAstaSigilTextures() {
    if (this.astaSigilTexCache) return this.astaSigilTexCache;

    const makeBaseRing = () => {
      const c = document.createElement('canvas'); c.width = 512; c.height = 512;
      const ctx = c.getContext('2d');
      ctx.clearRect(0, 0, 512, 512);
      const rg = ctx.createRadialGradient(256, 256, 90, 256, 256, 244);
      rg.addColorStop(0.0, 'rgba(0,0,0,0)');
      rg.addColorStop(0.55, 'rgba(15, 5, 10, 0.20)');
      rg.addColorStop(0.74, 'rgba(220, 38, 38, 0.72)');
      rg.addColorStop(0.88, 'rgba(127, 29, 29, 0.42)');
      rg.addColorStop(1.0, 'rgba(0,0,0,0)');
      ctx.fillStyle = rg;
      ctx.beginPath(); ctx.arc(256, 256, 244, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(239, 68, 68, 0.85)';
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(256, 256, 188, 0, Math.PI * 2); ctx.stroke();
      const tex = this.setSRGB(new THREE.CanvasTexture(c));
      tex.anisotropy = 4;
      return tex;
    };

    const makeFiveLeafSigil = () => {
      const c = document.createElement('canvas'); c.width = 512; c.height = 512;
      const ctx = c.getContext('2d');
      ctx.clearRect(0, 0, 512, 512);
      // Dark obsidian Anti-Magic void aura backdrop
      const rg = ctx.createRadialGradient(256, 256, 30, 256, 256, 248);
      rg.addColorStop(0.0, 'rgba(12, 4, 8, 0.78)');
      rg.addColorStop(0.48, 'rgba(153, 27, 27, 0.42)');
      rg.addColorStop(0.76, 'rgba(239, 68, 68, 0.88)');
      rg.addColorStop(0.92, 'rgba(20, 4, 8, 0.55)');
      rg.addColorStop(1.0, 'rgba(0,0,0,0)');
      ctx.fillStyle = rg;
      ctx.beginPath(); ctx.arc(256, 256, 248, 0, Math.PI * 2); ctx.fill();

      // Double outer devil magic circles + pentagram star
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 6;
      ctx.beginPath(); ctx.arc(256, 256, 224, 0, Math.PI * 2); ctx.stroke();
      ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.arc(256, 256, 198, 0, Math.PI * 2); ctx.stroke();

      // 5-Pointed Devil Star
      ctx.strokeStyle = 'rgba(248, 113, 113, 0.85)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      for (let i = 0; i <= 5; i++) {
        const a = -Math.PI * 0.5 + ((i * 2) % 5) * (Math.PI * 2 / 5);
        const px = 256 + Math.cos(a) * 192;
        const py = 256 + Math.sin(a) * 192;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.stroke();

      // Iconic 5-Leaf Black Clover silhouette in center with blazing crimson outline!
      ctx.save();
      ctx.translate(256, 256);
      for (let leaf = 0; leaf < 5; leaf++) {
        ctx.save();
        ctx.rotate((leaf / 5) * Math.PI * 2 - Math.PI * 0.5);
        ctx.fillStyle = '#070408';
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(0, -14);
        ctx.bezierCurveTo(-52, -46, -56, -124, 0, -138);
        ctx.bezierCurveTo(56, -124, 52, -46, 0, -14);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      // Center obsidian-crimson core
      ctx.fillStyle = '#dc2626';
      ctx.beginPath(); ctx.arc(0, 0, 18, 0, Math.PI * 2); ctx.fill();
      ctx.restore();

      const tex = this.setSRGB(new THREE.CanvasTexture(c));
      tex.anisotropy = 4;
      return tex;
    };

    this.astaSigilTexCache = {
      baseRing: makeBaseRing(),
      fiveLeafSigil: makeFiveLeafSigil()
    };
    return this.astaSigilTexCache;
  }

  // Cached procedural 512x512 sculpted muscle PBR texture set for Kaido (Base Bronzed Tan, Crimson-Gold Dragon Tattoo,
  // High-Contrast Hybrid Azure Dragon Scales + paired Bump maps, and Raised Crimson X-Battle Scar!)
  getKaidoMuscleTextures() {
    if (this.kaidoMuscleTexCache.ready) return this.kaidoMuscleTexCache;

    // 1. Base Bronzed-Tan Sculpted Muscle Diffuse + Subtle Fiber Bump
    const makeTanMuscle = () => {
      const c = document.createElement('canvas'); c.width = 256; c.height = 256;
      const ctx = c.getContext('2d');
      const g = ctx.createRadialGradient(128, 108, 18, 128, 128, 138);
      g.addColorStop(0.0, '#cc9578');
      g.addColorStop(0.55, '#b67f64');
      g.addColorStop(0.84, '#925e46');
      g.addColorStop(1.0, '#6e422f');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 256, 256);
      const tex = this.setSRGB(new THREE.CanvasTexture(c));
      tex.anisotropy = 8;
      return tex;
    };

    // 2. Smooth Deep Maroon-Plum & Warm Bronze-Gold Sweeping Dragon-Scale Tattoo (matches MeshesbetterSpcube0023_diff.png seamlessly!)
    const makeTattooTextures = () => {
      const c = document.createElement('canvas'); c.width = 512; c.height = 512;
      const ctx = c.getContext('2d');
      const bc = document.createElement('canvas'); bc.width = 512; bc.height = 512;
      const bctx = bc.getContext('2d');

      // Smooth deep maroon-plum base (#471825) matching left-pec tattoo pixel-for-pixel
      ctx.fillStyle = '#471825';
      ctx.fillRect(0, 0, 512, 512);
      bctx.fillStyle = '#808080';
      bctx.fillRect(0, 0, 512, 512);

      // Large, sweeping curved dragon-scale arches (low density -> smooth studio anime look, zero tiny bumpy beads!)
      const cols = 4, rows = 5;
      const cw = 512 / cols, ch = 512 / rows;
      for (let row = -1; row <= rows + 1; row++) {
        const xOff = (row % 2) * (cw * 0.5);
        for (let col = -1; col <= cols + 1; col++) {
          const cx = col * cw + xOff;
          const cy = row * ch;
          const rad = cw * 0.58;

          // Subtle silky maroon-plum scale fill
          const sg = ctx.createRadialGradient(cx, cy - rad * 0.18, rad * 0.08, cx, cy, rad);
          sg.addColorStop(0.0, '#6a2335');
          sg.addColorStop(0.55, '#4c1927');
          sg.addColorStop(1.0, '#36101b');
          ctx.fillStyle = sg;
          ctx.beginPath();
          ctx.arc(cx, cy, rad, 0, Math.PI * 2);
          ctx.fill();

          // Sweeping warm bronze-gold dragon-scale arch (#a86420 with soft inner amber sheen)
          ctx.strokeStyle = '#a86420';
          ctx.lineWidth = 6.5;
          ctx.beginPath();
          ctx.arc(cx, cy, rad - 3, Math.PI * 0.08, Math.PI * 0.92);
          ctx.stroke();

          ctx.strokeStyle = 'rgba(217, 148, 66, 0.55)';
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.arc(cx, cy, rad - 7, Math.PI * 0.16, Math.PI * 0.84);
          ctx.stroke();

          // Soft dark-wine outer edge
          ctx.strokeStyle = 'rgba(32, 7, 14, 0.65)';
          ctx.lineWidth = 3.0;
          ctx.beginPath();
          ctx.arc(cx, cy, rad, 0, Math.PI * 2);
          ctx.stroke();

          // Very gentle smooth low-relief bump
          const bg = bctx.createRadialGradient(cx, cy - rad * 0.15, 4, cx, cy, rad);
          bg.addColorStop(0.0, '#a8a8a8');
          bg.addColorStop(0.75, '#888888');
          bg.addColorStop(1.0, '#5c5c5c');
          bctx.fillStyle = bg;
          bctx.beginPath();
          bctx.arc(cx, cy, rad, 0, Math.PI * 2);
          bctx.fill();
        }
      }
      const map = this.setSRGB(new THREE.CanvasTexture(c));
      map.flipY = false;
      map.wrapS = map.wrapT = THREE.RepeatWrapping;
      map.repeat.set(0.55, 0.55);
      map.anisotropy = 8;
      const bump = new THREE.CanvasTexture(bc);
      bump.flipY = false;
      bump.wrapS = bump.wrapT = THREE.RepeatWrapping;
      bump.repeat.set(0.55, 0.55);
      bump.anisotropy = 8;
      return { map, bump };
    };

    // 3. Smooth Sleek One Piece Azure-Blue Hybrid Scales (delicate low-contrast translucent cerulean arches so real 3D pecs & 6-pack shine cleanly!)
    const makeAzureScaleTextures = () => {
      const c = document.createElement('canvas'); c.width = 512; c.height = 512;
      const ctx = c.getContext('2d');
      const bc = document.createElement('canvas'); bc.width = 512; bc.height = 512;
      const bctx = bc.getContext('2d');

      // Rich smooth One Piece Azure-Blue base (#1da1e6 -> #0c7ec4)
      const baseGrad = ctx.createLinearGradient(0, 0, 0, 512);
      baseGrad.addColorStop(0.0, '#1da1e6');
      baseGrad.addColorStop(0.5, '#128fd6');
      baseGrad.addColorStop(1.0, '#0c7ec4');
      ctx.fillStyle = baseGrad;
      ctx.fillRect(0, 0, 512, 512);
      bctx.fillStyle = '#848484';
      bctx.fillRect(0, 0, 512, 512);

      const cols = 5, rows = 6;
      const cw = 512 / cols, ch = 512 / rows;
      for (let row = -1; row <= rows + 1; row++) {
        const xOff = (row % 2) * (cw * 0.5);
        for (let col = -1; col <= cols + 1; col++) {
          const cx = col * cw + xOff;
          const cy = row * ch;
          const rad = cw * 0.56;

          // Soft glossy sky-azure scale highlight (zero harsh dark dots!)
          const sg = ctx.createRadialGradient(cx, cy - rad * 0.22, rad * 0.08, cx, cy, rad);
          sg.addColorStop(0.0, 'rgba(147, 224, 255, 0.28)');
          sg.addColorStop(0.55, 'rgba(29, 161, 230, 0.10)');
          sg.addColorStop(1.0, 'rgba(7, 74, 122, 0.22)');
          ctx.fillStyle = sg;
          ctx.beginPath();
          ctx.arc(cx, cy, rad, 0, Math.PI * 2);
          ctx.fill();

          // Delicate translucent cerulean scale arch outline (alpha ~0.28)
          ctx.strokeStyle = 'rgba(6, 56, 98, 0.28)';
          ctx.lineWidth = 3.2;
          ctx.beginPath();
          ctx.arc(cx, cy, rad, Math.PI * 0.06, Math.PI * 0.94);
          ctx.stroke();

          // Subtle rim sheen just inside each scale arc
          ctx.strokeStyle = 'rgba(186, 230, 253, 0.22)';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(cx, cy, rad - 3, Math.PI * 0.14, Math.PI * 0.86);
          ctx.stroke();

          // Subtle low-relief bump for clean specular flow across real sculpted pecs & abs
          const bg = bctx.createRadialGradient(cx, cy - rad * 0.18, 4, cx, cy, rad);
          bg.addColorStop(0.0, '#a6a6a6');
          bg.addColorStop(0.75, '#888888');
          bg.addColorStop(1.0, '#626262');
          bctx.fillStyle = bg;
          bctx.beginPath();
          bctx.arc(cx, cy, rad, 0, Math.PI * 2);
          bctx.fill();
        }
      }

      const map = this.setSRGB(new THREE.CanvasTexture(c));
      map.flipY = false;
      map.wrapS = map.wrapT = THREE.RepeatWrapping;
      map.repeat.set(0.60, 0.60);
      map.anisotropy = 8;
      const bump = new THREE.CanvasTexture(bc);
      bump.flipY = false;
      bump.wrapS = bump.wrapT = THREE.RepeatWrapping;
      bump.repeat.set(0.60, 0.60);
      bump.anisotropy = 8;
      return { map, bump };
    };

    // 4. Crisp Raised Crimson X-Shaped Battle Scar (transparent canvas with jagged stitched scar relief!)
    const makeScarTexture = () => {
      const c = document.createElement('canvas'); c.width = 256; c.height = 256;
      const ctx = c.getContext('2d');
      ctx.clearRect(0, 0, 256, 256);
      const drawSlash = (x0, y0, x1, y1) => {
        // Dark-maroon outer scar shadow
        ctx.strokeStyle = 'rgba(76, 11, 22, 0.92)';
        ctx.lineCap = 'round';
        ctx.lineWidth = 34;
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
        // Crimson scar body
        ctx.strokeStyle = '#be123c';
        ctx.lineWidth = 22;
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
        // Raised salmon-pink center ridge
        ctx.strokeStyle = '#fb7185';
        ctx.lineWidth = 9;
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
        // Cross-stitch scar marks
        const dx = x1 - x0, dy = y1 - y0;
        const len = Math.hypot(dx, dy);
        const nx = -dy / len, ny = dx / len;
        ctx.strokeStyle = 'rgba(136, 19, 55, 0.88)';
        ctx.lineWidth = 4;
        for (let t = 0.18; t <= 0.82; t += 0.13) {
          const px = x0 + dx * t, py = y0 + dy * t;
          ctx.beginPath();
          ctx.moveTo(px - nx * 16, py - ny * 16);
          ctx.lineTo(px + nx * 16, py + ny * 16);
          ctx.stroke();
        }
      };
      drawSlash(42, 46, 214, 210);
      drawSlash(214, 46, 42, 210);
      const tex = this.setSRGB(new THREE.CanvasTexture(c));
      tex.anisotropy = 8;
      return tex;
    };

    const tat = makeTattooTextures();
    const az = makeAzureScaleTextures();
    this.kaidoMuscleTexCache = {
      ready: true,
      tanMap: makeTanMuscle(),
      tattooMap: tat.map,
      tattooBump: tat.bump,
      azureMap: az.map,
      azureBump: az.bump,
      scarMap: makeScarTexture()
    };
    return this.kaidoMuscleTexCache;
  }

  // Cached procedural One Piece Azure-Blue Dragon-Scale Hybrid recolor for Kaido1_diff.png (async-safe via waitForTextureImage!)
  // Recolors ONLY warm peach-tan skin into vivid Azure Blue (#0ea5e9/#0284c7) + dark-cerulean diamond scales,
  // preserving golden eyes, white teeth, purple sash, black boots, crimson chest X-scar & arm tattoo!
  buildKaidoHybridBlueTexture(diffMap, isHead = false, flipY = true) {
    if (!diffMap) return null;
    const img = diffMap.image;
    const srcKey = `${(img && (img.currentSrc || img.src)) || diffMap.uuid || 'kaido_hybrid'}|${isHead ? 'h' : 'b'}|${flipY ? '1' : '0'}`;
    if (this.kaidoHybridTexCache[srcKey]) return this.kaidoHybridTexCache[srcKey];

    const c = document.createElement('canvas');
    c.width = 512; c.height = 256;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#0ea5e9';
    ctx.fillRect(0, 0, 512, 256);
    const tex = this.setSRGB(new THREE.CanvasTexture(c));
    tex.flipY = flipY;
    tex.anisotropy = 8;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    this.kaidoHybridTexCache[srcKey] = tex;

    const processHybrid = (srcImg) => {
      const iw = srcImg && (srcImg.naturalWidth || srcImg.width);
      const ih = srcImg && (srcImg.naturalHeight || srcImg.height);
      if (!iw || !ih) return;
      const w = Math.min(1024, iw);
      const h = Math.min(1024, ih);
      c.width = w; c.height = h;
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(srcImg, 0, 0, w, h);
      try {
        const imgData = ctx.getImageData(0, 0, w, h);
        const d = imgData.data;
        const clamp = (v) => (v < 0 ? 0 : (v > 255 ? 255 : v));

        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            const idx = (y * w + x) * 4;
            const r = d[idx], g = d[idx + 1], b = d[idx + 2];

            // Protect dark ink outlines / black hair / beard / boots
            if (r < 55 && g < 55 && b < 55) continue;
            // Protect bright white teeth & sclera
            if (b >= 170 && (r - b) < 30) continue;
            if (Math.abs(r - g) < 12 && Math.abs(g - b) < 12) continue;
            // Protect purple waist sash
            if (b > g + 12) continue;
            // Protect yellow-gold beast irises (boost to fierce gold!)
            if (r > 150 && g > 130 && b < 85 && (r - g) < 42) {
              d[idx] = 255; d[idx + 1] = 214; d[idx + 2] = 44;
              continue;
            }
            // Protect vivid crimson/red arm tattoo & chest X-scar
            if (r > 140 && g < 70) continue;
            if (!isHead && r > 140 && (r - g) > 58 && (g / r) < 0.65) continue;

            // Broad warm-skin classifier matching BOTH light peach body skin AND darker bronzed-tan head/cheek shadows!
            const isWarmSkin = (
              r >= 82 &&
              r > g + 8 &&
              g > b + 4 &&
              (r - b) >= 24
            );
            if (!isWarmSkin) continue;

            const rawLum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
            // Lift bronzed head skin luminance cleanly so Hybrid face matches vivid Azure body tone!
            const lum = isHead ? Math.min(1.0, rawLum * 1.38) : rawLum;
            const pitch = isHead ? 7 : 11;
            const row = Math.floor(y / pitch);
            const sx = ((x / pitch) + (row % 2) * 0.5) % 1.0;
            const sy = (y % pitch) / pitch;
            const scaleDist = Math.abs(sx - 0.5) * 1.18 + Math.abs(sy - 0.5) * 0.96;

            let shade = 1.0;
            if (scaleDist > 0.78) {
              shade = isHead ? 0.78 : 0.56;
            } else if (scaleDist < 0.28) {
              shade = 1.12;
            }

            d[idx]     = clamp(Math.round((8   + lum * 36) * shade));
            d[idx + 1] = clamp(Math.round((96  + lum * 110) * shade));
            d[idx + 2] = clamp(Math.round((152 + lum * 103) * shade));
          }
        }
        ctx.putImageData(imgData, 0, 0);
        tex.needsUpdate = true;
      } catch (e) {
        // Ignore cross-origin canvas taint if any
      }
    };

    this.waitForTextureImage(diffMap, (loadedImg) => {
      processHybrid(loadedImg);
      if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
        window.dispatchEvent(new CustomEvent('anime-assets-ready', { detail: { charId: 'kaido', source: 'hybrid-blue' } }));
      }
    });

    return tex;
  }

  // Build cached razor-sharp Diffuse (3x3 unsharp mask + obsidian deepen), Emissive (blazing violet-white cracks),
  // and Luminance-Edge Bump maps from SungJinwooRole1_diff.png (handles both sync & async image decode!)
  buildSharpenedMonarchMaps(diffMap) {
    if (!diffMap) return null;
    const img = diffMap.image;
    const srcKey = (img && (img.currentSrc || img.src)) || diffMap.uuid || 'monarch_diff';
    if (this.sharpenedMonarchCache[srcKey]) return this.sharpenedMonarchCache[srcKey];

    const cDiff = document.createElement('canvas'); cDiff.width = 512; cDiff.height = 256;
    const ctxD = cDiff.getContext('2d');
    ctxD.fillStyle = '#05030d'; ctxD.fillRect(0, 0, 512, 256);

    const cEm = document.createElement('canvas'); cEm.width = 512; cEm.height = 256;
    const ctxE = cEm.getContext('2d');
    ctxE.fillStyle = '#000000'; ctxE.fillRect(0, 0, 512, 256);

    const cBump = document.createElement('canvas'); cBump.width = 512; cBump.height = 256;
    const ctxB = cBump.getContext('2d');
    ctxB.fillStyle = '#808080'; ctxB.fillRect(0, 0, 512, 256);

    const mapTex = this.setSRGB(new THREE.CanvasTexture(cDiff));
    const emTex = this.setSRGB(new THREE.CanvasTexture(cEm));
    const bumpTex = new THREE.CanvasTexture(cBump);

    [mapTex, emTex, bumpTex].forEach((t) => {
      t.anisotropy = 8;
      t.minFilter = THREE.LinearMipmapLinearFilter;
      t.magFilter = THREE.LinearFilter;
      t.needsUpdate = true;
    });

    const bundle = { map: mapTex, emissiveMap: emTex, bumpMap: bumpTex };
    this.sharpenedMonarchCache[srcKey] = bundle;

    const processImage = (srcImg) => {
      const iw = srcImg && (srcImg.naturalWidth || srcImg.width);
      const ih = srcImg && (srcImg.naturalHeight || srcImg.height);
      if (!iw || !ih) return;
      const w = Math.min(1024, iw);
      const h = Math.min(1024, ih);
      cDiff.width = w; cDiff.height = h;
      cEm.width = w; cEm.height = h;
      cBump.width = w; cBump.height = h;

      ctxD.clearRect(0, 0, w, h);
      ctxD.drawImage(srcImg, 0, 0, w, h);
      try {
        const srcData = ctxD.getImageData(0, 0, w, h);
        const s = srcData.data;
        const outDiff = ctxD.createImageData(w, h);
        const od = outDiff.data;
        const outEm = ctxE.createImageData(w, h);
        const oe = outEm.data;
        const outBump = ctxB.createImageData(w, h);
        const ob = outBump.data;

        const clamp = (v) => (v < 0 ? 0 : (v > 255 ? 255 : v));
        // Crisp 3x3 unsharp-mask convolution (k=0.55) + deep obsidian armor plates + blazing neon-violet lightning cracks
        const k = 0.55;
        for (let y = 0; y < h; y++) {
          const yU = y > 0 ? y - 1 : 0;
          const yD = y < h - 1 ? y + 1 : h - 1;
          for (let x = 0; x < w; x++) {
            const xL = x > 0 ? x - 1 : 0;
            const xR = x < w - 1 ? x + 1 : w - 1;
            const idx = (y * w + x) * 4;
            const iU = (yU * w + x) * 4;
            const iD = (yD * w + x) * 4;
            const iL = (y * w + xL) * 4;
            const iR = (y * w + xR) * 4;

            const sr = s[idx], sg = s[idx + 1], sb = s[idx + 2];
            const blurR = (s[iU] + s[iD] + s[iL] + s[iR]) * 0.25;
            const blurG = (s[iU + 1] + s[iD + 1] + s[iL + 1] + s[iR + 1]) * 0.25;
            const blurB = (s[iU + 2] + s[iD + 2] + s[iL + 2] + s[iR + 2]) * 0.25;

            const r = clamp(Math.round(sr + (sr - blurR) * (k * 4)));
            const g = clamp(Math.round(sg + (sg - blurG) * (k * 4)));
            const b = clamp(Math.round(sb + (sb - blurB) * (k * 4)));

            const lum = 0.299 * r + 0.587 * g + 0.114 * b;
            const blurLum = 0.299 * blurR + 0.587 * blurG + 0.114 * blurB;
            const isNeutralGray = Math.abs(r - g) < 12 && Math.abs(b - g) < 12 && r < 235;
            const isVioletEnergy = (b > 82 && r > 54 && (b - g) > 13);
            const isBrightCore = (!isNeutralGray && r > 170 && g > 130 && b > 182);

            if (isVioletEnergy || isBrightCore) {
              od[idx]     = clamp(Math.round(r * 1.15 + 18));
              od[idx + 1] = clamp(Math.round(g * 0.92 + 8));
              od[idx + 2] = clamp(Math.round(b * 1.22 + 26));
              od[idx + 3] = 255;

              const hotCore = (r > 162 && b > 192);
              oe[idx]     = hotCore ? clamp(Math.round(r * 1.18 + 48)) : clamp(Math.round(r * 1.20 + 42));
              oe[idx + 1] = hotCore ? clamp(Math.round(g * 1.06 + 34)) : clamp(Math.round(g * 0.68 + 8));
              oe[idx + 2] = clamp(Math.round(b * 1.32 + 56));
              oe[idx + 3] = 255;
            } else {
              // Ultra-dark obsidian armor plates (0.45x where lum < 65) for razor-sharp HD contrast!
              const darkMix = lum < 65 ? 0.45 : 0.84;
              od[idx]     = clamp(Math.round(r * darkMix));
              od[idx + 1] = clamp(Math.round(g * (darkMix * 0.92)));
              od[idx + 2] = clamp(Math.round(b * Math.min(1.0, darkMix * 1.15)));
              od[idx + 3] = 255;
              oe[idx] = 0; oe[idx + 1] = 0; oe[idx + 2] = 0; oe[idx + 3] = 255;
            }

            const bv = clamp(Math.round(128 + (lum - blurLum) * 2.4 + (lum > 90 ? 18 : -10)));
            ob[idx] = bv; ob[idx + 1] = bv; ob[idx + 2] = bv; ob[idx + 3] = 255;
          }
        }
        ctxD.putImageData(outDiff, 0, 0);
        ctxE.putImageData(outEm, 0, 0);
        ctxB.putImageData(outBump, 0, 0);
        mapTex.needsUpdate = true;
        emTex.needsUpdate = true;
        bumpTex.needsUpdate = true;
      } catch (e) {
        // Ignore cross-origin canvas taint if any
      }
    };

    this.waitForTextureImage(diffMap, (loadedImg) => {
      processImage(loadedImg);
      if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
        window.dispatchEvent(new CustomEvent('anime-assets-ready', { detail: { charId: 'jinwoo', source: 'sharpened-monarch' } }));
      }
    });

    return bundle;
  }

  // Auto-extract cached neon-violet emissiveMap from a Roblox diffuse texture (handles both sync & async image decode!)
  buildAutoEmissiveTexture(diffMap, mode = 'monarch_armor') {
    if (!diffMap) return null;
    const img = diffMap.image;
    const srcKey = (img && (img.currentSrc || img.src)) || diffMap.uuid || 'tex';
    const cacheKey = `${srcKey}|${mode}`;
    if (this.autoEmissiveCache[cacheKey]) return this.autoEmissiveCache[cacheKey];

    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 512;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, 512, 512);
    const emTex = this.setSRGB(new THREE.CanvasTexture(c));
    this.autoEmissiveCache[cacheKey] = emTex;

    const renderFromImage = (srcImg) => {
      const iw = srcImg && (srcImg.naturalWidth || srcImg.width);
      const ih = srcImg && (srcImg.naturalHeight || srcImg.height);
      if (!iw || !ih) return;
      const w = Math.min(1024, iw);
      const h = Math.min(1024, ih);
      c.width = w;
      c.height = h;
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(srcImg, 0, 0, w, h);
      try {
        const imgData = ctx.getImageData(0, 0, w, h);
        const d = imgData.data;
        for (let i = 0; i < d.length; i += 4) {
          const r = d[i], g = d[i + 1], b = d[i + 2];
          if (mode === 'monarch_armor') {
            const isNeutralGray = Math.abs(r - g) < 12 && Math.abs(b - g) < 12 && r < 235;
            const isVioletEnergy = (b > 95 && r > 65 && (b - g) > 15);
            const isBrightCore = (!isNeutralGray && r > 180 && g > 140 && b > 190);
            if (isVioletEnergy || isBrightCore) {
              d[i]     = Math.min(255, Math.round(r * 1.15 + 38));
              d[i + 1] = Math.min(255, Math.round(g * 0.72 + 12));
              d[i + 2] = Math.min(255, Math.round(b * 1.25 + 48));
              d[i + 3] = 255;
            } else {
              d[i] = 0; d[i + 1] = 0; d[i + 2] = 0; d[i + 3] = 255;
            }
          } else {
            // 'helmet_trim': highlight bright metallic trim ridges (luminance > 88) in blazing neon violet #a855f7!
            const lum = 0.299 * r + 0.587 * g + 0.114 * b;
            if (lum > 88) {
              const t = Math.min(1.0, (lum - 88) / 76);
              d[i]     = Math.round(168 * t);
              d[i + 1] = Math.round(85 * t);
              d[i + 2] = Math.round(247 * t);
              d[i + 3] = 255;
            } else {
              d[i] = 0; d[i + 1] = 0; d[i + 2] = 0; d[i + 3] = 255;
            }
          }
        }
        ctx.putImageData(imgData, 0, 0);
        emTex.needsUpdate = true;
      } catch (e) {
        // Ignore cross-origin canvas taint if any
      }
    };

    this.waitForTextureImage(diffMap, (loadedImg) => {
      renderFromImage(loadedImg);
      if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
        window.dispatchEvent(new CustomEvent('anime-assets-ready', { detail: { charId: 'jinwoo', source: mode } }));
      }
    });

    return emTex;
  }

  // Reusable cached Roblox Studio OBJ/MTL loader with automatic PBR cleanup:
  // - Strips Roblox `map_d` alphaMap / transparency bug
  // - Overrides dark Roblox `Kd` tint to 0xffffff so diffuse PNGs stay crisp & vibrant
  // - Promotes `_nmap` bump maps to linear normalMap & caps Roblox `Ke 1 1 1` emissive so Bloom never blows out
  // - Auto-centers vertices at bounding-box center (or custom pivotOffset for weapons)
  loadRobloxObjPart(dirUrl, objFile, mtlFile, opts = {}) {
    if (typeof THREE === 'undefined' || !THREE.MTLLoader || !THREE.OBJLoader) {
      return Promise.resolve(null);
    }
    const baseDir = dirUrl.endsWith('/') ? dirUrl : `${dirUrl}/`;
    const style = opts.style || 'default';
    const pivKey = opts.pivotOffset ? `${opts.pivotOffset.x},${opts.pivotOffset.y},${opts.pivotOffset.z}` : 'center';
    const cacheKey = `${baseDir}|${objFile}|${mtlFile}|${style}|${pivKey}`;

    if (!this.objPartCache[cacheKey]) {
      this.objPartCache[cacheKey] = new Promise((resolve) => {
        try {
          const finalizeObj = (rawObj, isMatless) => {
            const convertMat = (srcMat, meshName) => {
              if (isMatless && opts.fallbackMaterial) return opts.fallbackMaterial;
              const diffMap = srcMat && srcMat.map ? this.setSRGB(srcMat.map) : null;
              let normMap = srcMat && srcMat.normalMap ? srcMat.normalMap : null;
              let bumpMap = srcMat && srcMat.bumpMap ? srcMat.bumpMap : null;
              // Roblox MTL writes normal maps under `map_Bump *_nmap.png`; promote them to true normalMap!
              if (!normMap && bumpMap) {
                const imgSrc = (bumpMap.image && (bumpMap.image.currentSrc || bumpMap.image.src)) || bumpMap.name || '';
                if (/_nmap/i.test(imgSrc)) {
                  normMap = bumpMap;
                  bumpMap = null;
                }
              }

              if (style === 'hair') {
                return new THREE.MeshStandardMaterial({
                  map: diffMap,
                  color: 0xffffff,
                  emissive: 0x000000,
                  emissiveIntensity: 0,
                  metalness: 0.06,
                  roughness: 0.54,
                  envMapIntensity: 0.35,
                  transparent: false,
                  alphaMap: null,
                  opacity: 1.0,
                  side: THREE.DoubleSide
                });
              }
              if (style === 'gold') {
                const goldOpts = {
                  map: diffMap,
                  color: 0xffffff,
                  emissive: 0x9a6505,
                  emissiveMap: diffMap,
                  emissiveIntensity: 0.14,
                  metalness: 0.58,
                  roughness: 0.28,
                  clearcoat: 0.45,
                  clearcoatRoughness: 0.24,
                  envMapIntensity: 1.05,
                  transparent: false,
                  alphaMap: null,
                  opacity: 1.0,
                  side: THREE.DoubleSide
                };
                if (normMap) {
                  goldOpts.normalMap = normMap;
                  goldOpts.normalScale = new THREE.Vector2(0.75, 0.75);
                } else if (bumpMap) {
                  goldOpts.bumpMap = bumpMap;
                  goldOpts.bumpScale = 0.015;
                }
                return new THREE.MeshPhysicalMaterial(goldOpts);
              }
              if (style === 'body') {
                return new THREE.MeshStandardMaterial({
                  map: diffMap,
                  color: 0xffffff,
                  emissive: 0x7c5208,
                  emissiveMap: diffMap,
                  emissiveIntensity: 0.10,
                  metalness: 0.36,
                  roughness: 0.40,
                  envMapIntensity: 0.78,
                  transparent: false,
                  alphaMap: null,
                  opacity: 1.0,
                  side: THREE.DoubleSide
                });
              }
              if (style === 'head') {
                return new THREE.MeshStandardMaterial({
                  map: diffMap,
                  color: 0xffffff,
                  emissive: 0x000000,
                  emissiveIntensity: 0,
                  metalness: 0.0,
                  roughness: 0.78,
                  envMapIntensity: 0.22,
                  transparent: false,
                  alphaMap: null,
                  opacity: 1.0,
                  side: THREE.DoubleSide
                });
              }
              if (style === 'ea') {
                const isBladeSeg = /sword[123]/i.test(meshName || '');
                return new THREE.MeshStandardMaterial({
                  map: diffMap,
                  color: 0xffffff,
                  emissive: isBladeSeg ? 0xb91c1c : 0x000000,
                  emissiveIntensity: isBladeSeg ? 0.30 : 0.0,
                  metalness: isBladeSeg ? 0.62 : 0.55,
                  roughness: 0.26,
                  envMapIntensity: 0.95,
                  transparent: false,
                  alphaMap: null,
                  opacity: 1.0,
                  side: THREE.DoubleSide
                });
              }
              if (style === 'sj_hair') {
                return new THREE.MeshStandardMaterial({
                  map: diffMap,
                  bumpMap: diffMap,
                  bumpScale: 0.008,
                  color: 0xffffff,
                  emissive: 0x000000,
                  emissiveIntensity: 0,
                  metalness: 0.08,
                  roughness: 0.44,
                  envMapIntensity: 0.65,
                  transparent: false,
                  alphaMap: null,
                  opacity: 1.0,
                  side: THREE.DoubleSide
                });
              }
              if (style === 'sj_monarch_body') {
                const sharp = this.buildSharpenedMonarchMaps(diffMap);
                return new THREE.MeshPhysicalMaterial({
                  map: (sharp && sharp.map) || diffMap,
                  bumpMap: (sharp && sharp.bumpMap) || null,
                  bumpScale: 0.028,
                  color: 0xffffff,
                  emissive: 0xffffff,
                  emissiveMap: (sharp && sharp.emissiveMap) || this.emptyEmissiveTex,
                  emissiveIntensity: sharp ? 1.85 : 0.0,
                  metalness: 0.54,
                  roughness: 0.28,
                  clearcoat: 0.50,
                  clearcoatRoughness: 0.20,
                  envMapIntensity: 1.05,
                  transparent: false,
                  alphaMap: null,
                  opacity: 1.0,
                  side: THREE.DoubleSide
                });
              }
              if (style === 'sj_helmet') {
                if (diffMap) diffMap.anisotropy = 8;
                const autoEm = this.buildAutoEmissiveTexture(diffMap, 'helmet_trim');
                if (autoEm) autoEm.anisotropy = 8;
                return new THREE.MeshPhysicalMaterial({
                  map: diffMap,
                  color: 0x201538,
                  emissive: 0xffffff,
                  emissiveMap: autoEm || this.emptyEmissiveTex,
                  emissiveIntensity: autoEm ? 1.15 : 0.0,
                  metalness: 0.78,
                  roughness: 0.24,
                  clearcoat: 0.65,
                  clearcoatRoughness: 0.18,
                  envMapIntensity: 1.15,
                  transparent: false,
                  alphaMap: null,
                  opacity: 1.0,
                  side: THREE.DoubleSide
                });
              }
              if (style === 'kaido_body' || style === 'kaido_head') {
                if (diffMap) diffMap.anisotropy = 8;
                return new THREE.MeshStandardMaterial({
                  map: diffMap,
                  color: 0xffffff,
                  emissive: 0x000000,
                  emissiveIntensity: 0,
                  metalness: 0.04,
                  roughness: style === 'kaido_head' ? 0.74 : 0.66,
                  envMapIntensity: 0.36,
                  transparent: false,
                  alphaMap: null,
                  opacity: 1.0,
                  side: THREE.DoubleSide
                });
              }
              if (style === 'sj_weapon') {
                // Preserve MTL Kd color (e.g. crimson 1.0, 0.098, 0.098) whenever a weapon sub-material has NO diffuse texture!
                if (!diffMap) {
                  const baseCol = (srcMat && srcMat.color) ? srcMat.color.clone() : new THREE.Color(0xcbd5e1);
                  const isCrimson = baseCol.r > 0.6 && baseCol.g < 0.25 && baseCol.b < 0.25;
                  return new THREE.MeshStandardMaterial({
                    color: baseCol,
                    emissive: isCrimson ? baseCol.clone() : new THREE.Color(0x000000),
                    emissiveIntensity: isCrimson ? 0.45 : 0.0,
                    metalness: 0.68,
                    roughness: 0.24,
                    envMapIntensity: 1.0,
                    transparent: false,
                    alphaMap: null,
                    opacity: 1.0,
                    side: THREE.DoubleSide
                  });
                }
                return new THREE.MeshStandardMaterial({
                  map: diffMap,
                  color: 0xffffff,
                  emissive: 0x000000,
                  emissiveIntensity: 0,
                  metalness: 0.62,
                  roughness: 0.26,
                  envMapIntensity: 0.98,
                  transparent: false,
                  alphaMap: null,
                  opacity: 1.0,
                  side: THREE.DoubleSide
                });
              }
              return new THREE.MeshStandardMaterial({
                map: diffMap,
                normalMap: normMap || null,
                color: 0xffffff,
                metalness: 0.25,
                roughness: 0.5,
                transparent: false,
                alphaMap: null,
                opacity: 1.0,
                side: THREE.DoubleSide
              });
            };

            rawObj.traverse((child) => {
              if (!child.isMesh) return;
              child.castShadow = true;
              child.receiveShadow = true;
              if (child.geometry && !child.geometry.attributes.normal) {
                child.geometry.computeVertexNormals();
              }
              if (Array.isArray(child.material)) {
                child.material = child.material.map((m) => convertMat(m, child.name));
              } else {
                child.material = convertMat(child.material, child.name);
              }
            });

            rawObj.updateMatrixWorld(true);
            const box = new THREE.Box3().setFromObject(rawObj);
            const pivot = opts.pivotOffset ? opts.pivotOffset.clone() : box.getCenter(new THREE.Vector3());
            rawObj.position.sub(pivot);

            const template = new THREE.Group();
            template.add(rawObj);
            resolve(template);
          };

          if (!mtlFile) {
            const objLoader = new THREE.OBJLoader();
            objLoader.setPath(baseDir);
            objLoader.load(
              objFile,
              (rawObj) => finalizeObj(rawObj, true),
              undefined,
              (err) => {
                console.warn(`[OBJLoader] Failed to load ${baseDir}${objFile}:`, err);
                resolve(null);
              }
            );
            return;
          }

          const mtlLoader = new THREE.MTLLoader();
          mtlLoader.setPath(baseDir);
          mtlLoader.setResourcePath(baseDir);
          mtlLoader.load(
            mtlFile,
            (materials) => {
              try {
                materials.preload();
                const objLoader = new THREE.OBJLoader();
                objLoader.setMaterials(materials);
                objLoader.setPath(baseDir);
                objLoader.load(
                  objFile,
                  (rawObj) => finalizeObj(rawObj, false),
                  undefined,
                  (err) => {
                    console.warn(`[OBJLoader] Failed to load ${baseDir}${objFile}:`, err);
                    resolve(null);
                  }
                );
              } catch (e) {
                console.warn(`[OBJLoader] Setup error for ${baseDir}${objFile}:`, e);
                resolve(null);
              }
            },
            undefined,
            (err) => {
              console.warn(`[MTLLoader] Failed to load ${baseDir}${mtlFile}:`, err);
              resolve(null);
            }
          );
        } catch (err) {
          console.warn(`[RobloxOBJ] Exception loading ${baseDir}${objFile}:`, err);
          resolve(null);
        }
      });
    }

    return this.objPartCache[cacheKey].then((tpl) => (tpl ? tpl.clone(true) : null));
  }

  syncGilgameshObjVisibility(ex, formIndex = 0) {
    if (!ex) return;
    const awakened = formIndex >= 1;
    const refs = ex.gilObjRefs || {};

    // Head: real Roblox rounded head.obj (517 verts) replaces procedural cylinder+domes while keeping curved 4-expression face decal!
    if (refs.headObj) {
      refs.headObj.visible = true;
      if (ex.r6HeadMesh) ex.r6HeadMesh.visible = false;
      if (ex.gilHeadTopDome) ex.gilHeadTopDome.visible = false;
      if (ex.gilHeadBotDome) ex.gilHeadBotDome.visible = false;
    }

    // Hair: real hair.obj stays visible in BOTH Form 1 & Form 2 once loaded!
    if (refs.hair) {
      refs.hair.visible = true;
      if (ex.gilProcHair) ex.gilProcHair.visible = false;
      if (ex.gilHeadTopDome) ex.gilHeadTopDome.visible = false;
    }

    // Real Roblox 3D skirt/Torso.obj:
    // - Form 1: ALL 3 groups (Armor1 waist/belt/skirt + Armor2/Armor3 upper chest/collar gold trim) visible!
    // - Form 2: Armor1 (golden waist belt, rune tabard, tassels & crimson velvet skirt) STAYS VISIBLE,
    //           while ONLY Armor2 & Armor3 (upper chest/collar trim) are hidden!
    const hasArmorSkirtObj = !!refs.armorSkirt;
    if (refs.armorSkirt) {
      refs.armorSkirt.visible = true;
      refs.armorSkirt.traverse((ch) => {
        if (!ch.isMesh) return;
        const nm = (ch.name || '').toLowerCase();
        if (nm.includes('armor2') || nm.includes('armor3')) {
          ch.visible = !awakened;
        } else {
          ch.visible = true;
        }
      });
    }
    if (ex.gilForm1Collar) ex.gilForm1Collar.visible = !awakened && !hasArmorSkirtObj;
    if (ex.gilRoyalLower) ex.gilRoyalLower.visible = !hasArmorSkirtObj;

    const hasPauldronsObj = !!(refs.pauldronRight && refs.pauldronLeft);
    if (refs.pauldronRight) refs.pauldronRight.visible = !awakened;
    if (refs.pauldronLeft) refs.pauldronLeft.visible = !awakened;
    if (ex.gilForm1Pauldrons) {
      ex.gilForm1Pauldrons.forEach((p) => { p.visible = !awakened && !hasPauldronsObj; });
    }

    // Form 1 Roblox R6 body armor meshes (TO.obj, rightarrm.obj, leftarm.obj) vs Form 2 shirtless procedural tattoo meshes!
    const hasTorsoBodyObj = !!refs.torsoBody;
    if (refs.torsoBody) refs.torsoBody.visible = !awakened;
    if (ex.r6TorsoMesh) ex.r6TorsoMesh.visible = awakened || !hasTorsoBodyObj;

    const hasArmBodyObj = !!(refs.rightArmBody && refs.leftArmBody);
    if (refs.rightArmBody) refs.rightArmBody.visible = !awakened;
    if (refs.leftArmBody) refs.leftArmBody.visible = !awakened;
    if (ex.armMeshes && ex.armMeshes.length >= 2) {
      ex.armMeshes[0].visible = awakened || !hasArmBodyObj;
      ex.armMeshes[1].visible = awakened || !hasArmBodyObj;
    }

    // Golden armored greave legs (rightleg.obj & leftleg.obj): visible in BOTH Form 1 & Form 2!
    const hasLegBodyObj = !!(refs.rightLegBody && refs.leftLegBody);
    if (refs.rightLegBody) refs.rightLegBody.visible = true;
    if (refs.leftLegBody) refs.leftLegBody.visible = true;
    if (ex.legMeshes && ex.legMeshes.length >= 2) {
      ex.legMeshes[0].visible = !hasLegBodyObj;
      ex.legMeshes[1].visible = !hasLegBodyObj;
    }

    // Form 2 Sword of Rupture â€” EA.obj (replaces procedural Ea once loaded!)
    if (refs.ea) {
      refs.ea.visible = awakened;
      if (ex.eaWeapon) ex.eaWeapon.visible = false;
    } else if (ex.eaWeapon) {
      ex.eaWeapon.visible = awakened;
    }

    // Form 2 overlays
    if (ex.gilForm2Collar) ex.gilForm2Collar.visible = awakened;
    if (ex.gilForm2Chains) ex.gilForm2Chains.visible = awakened;
  }

  // Synchronize Sung Jin-Woo's 17 real Roblox Studio OBJ/MTL meshes + raised 3D Monarch armor & fallback meshes across all 3 forms!
  syncJinWooObjVisibility(ex, formIndex = 0) {
    if (!ex) return;
    const fi = Math.max(0, Math.min(2, formIndex | 0));
    const isF0 = fi === 0;
    const isF1 = fi === 1;
    const isF2 = fi === 2;
    const refs = ex.sjObjRefs || {};

    // 1. Head & Face Decal (Form 0 & Form 1 use real head.obj + illustrated anime face; Form 2 uses real he.obj helmet!)
    const hasHeadObj = !!refs.headObj;
    const hasHelmetObj = !!refs.helmetObj;
    if (refs.headObj) refs.headObj.visible = !isF2;
    if (ex.r6HeadMesh) ex.r6HeadMesh.visible = (!isF2 && !hasHeadObj) || (isF2 && !hasHelmetObj);
    if (ex.sjHeadTopDome) ex.sjHeadTopDome.visible = !isF2 && !hasHeadObj;
    if (ex.faceDecalMesh) ex.faceDecalMesh.visible = !isF2 || !hasHelmetObj;

    // 2. Hair (Form 0 & Form 1 use real 8442v ha.obj; Form 2 hides hair!)
    const hasHairObj = !!refs.hairObj;
    if (refs.hairObj) refs.hairObj.visible = !isF2;
    if (ex.sjHair) ex.sjHair.visible = !isF2 && !hasHairObj;

    // 3. Form 2 Horned Helmet (real 8196v he.obj + sculpted 3D horns/flame crest/blazing visor eyes)
    if (refs.helmetObj) refs.helmetObj.visible = isF2;
    if (ex.sjMonarchHelmet) ex.sjMonarchHelmet.visible = isF2 && !hasHelmetObj;

    // 4. Form 0 (Arc Kiáº¿n) vs Form 1/2 (Shadow Monarch) Real Roblox Body Meshes!
    const hasF1Body = !!(refs.f1Torso && refs.f1RightArm && refs.f1LeftArm && refs.f1RightLeg && refs.f1LeftLeg);
    const hasF2Body = !!(refs.f2Torso && refs.f2RightArm && refs.f2LeftArm && refs.f2RightLeg && refs.f2LeftLeg);

    if (refs.f1Torso) refs.f1Torso.visible = isF0;
    if (refs.f1RightArm) refs.f1RightArm.visible = isF0;
    if (refs.f1LeftArm) refs.f1LeftArm.visible = isF0;
    if (refs.f1RightLeg) refs.f1RightLeg.visible = isF0;
    if (refs.f1LeftLeg) refs.f1LeftLeg.visible = isF0;

    if (refs.f2Torso) refs.f2Torso.visible = !isF0;
    if (refs.f2RightArm) refs.f2RightArm.visible = !isF0;
    if (refs.f2LeftArm) refs.f2LeftArm.visible = !isF0;
    if (refs.f2RightLeg) refs.f2RightLeg.visible = !isF0;
    if (refs.f2LeftLeg) refs.f2LeftLeg.visible = !isF0;

    const showProcBody = isF0 ? !hasF1Body : !hasF2Body;
    if (ex.r6TorsoMesh) ex.r6TorsoMesh.visible = showProcBody;
    if (ex.armMeshes && ex.armMeshes.length >= 2) {
      ex.armMeshes[0].visible = showProcBody;
      ex.armMeshes[1].visible = showProcBody;
    }
    if (ex.legMeshes && ex.legMeshes.length >= 2) {
      ex.legMeshes[0].visible = showProcBody;
      ex.legMeshes[1].visible = showProcBody;
    }

    // Form 0 procedural trenchcoat/cuffs hidden once crisp real Roblox Ant Killer body meshes load!
    if (ex.sjAntCoat) ex.sjAntCoat.visible = isF0 && !hasF1Body;
    if (ex.sjAntCuffs) ex.sjAntCuffs.forEach((c) => { c.visible = isF0 && !hasF1Body; });

    // Shadow Monarch Armor Details (NO body spikes! Clean waist band, Form 1 chin collar, Form 1 & 2 blazing winged chest core + full-body holo aura!)
    if (ex.sjMonarchArmor) ex.sjMonarchArmor.visible = !isF0;
    if (ex.sjMonarchCollar) ex.sjMonarchCollar.visible = isF1;
    if (ex.sjMonarchCore) {
      ex.sjMonarchCore.visible = !isF0;
      ex.sjCoreBaseScale = isF2 ? 0.98 : 0.78;
      ex.sjMonarchCore.scale.set(ex.sjCoreBaseScale, ex.sjCoreBaseScale, 1.0);
    }
    if (ex.sjMonarchFullHolo) {
      ex.sjMonarchFullHolo.forEach((h) => { h.visible = !isF0; });
    }

    // 5. Real Roblox Daggers (Form 0: d2.obj on lArm, d1.obj on rArm | Form 1 & 2: blade.obj on lArm, dagger.obj on rArm)
    const hasF1Daggers = !!(refs.f1DaggerLeft && refs.f1DaggerRight);
    const hasF2Daggers = !!(refs.f2DaggerLeft && refs.f2BladeRight);
    if (refs.f1DaggerLeft) refs.f1DaggerLeft.visible = isF0;
    if (refs.f1DaggerRight) refs.f1DaggerRight.visible = isF0;
    if (refs.f2DaggerLeft) refs.f2DaggerLeft.visible = !isF0;
    if (refs.f2BladeRight) refs.f2BladeRight.visible = !isF0;

    const showProcDaggers = isF0 ? !hasF1Daggers : !hasF2Daggers;
    const loadout = [
      { l: 'baruka',  r: 'knight_killer' },
      { l: 'kamish',  r: 'kamish' },
      { l: 'monarch', r: 'monarch' }
    ][fi];
    if (ex.sjLeftDaggers) {
      Object.keys(ex.sjLeftDaggers).forEach((k) => {
        ex.sjLeftDaggers[k].visible = showProcDaggers && (k === loadout.l);
      });
    }
    if (ex.sjRightDaggers) {
      Object.keys(ex.sjRightDaggers).forEach((k) => {
        ex.sjRightDaggers[k].visible = showProcDaggers && (k === loadout.r);
      });
    }
  }

  // Synchronize Kaido's 3 Forms (0 = Base Yonko 1.5x | 1 = Hybrid Azure Beast 2.25x | 2 = Giant Azure Dragon 1.0x!)
  syncKaidoObjVisibility(ex, formIndex = 0) {
    if (!ex) return;
    const fi = Math.max(0, Math.min(2, formIndex | 0));
    const isF0 = fi === 0;
    const isF1 = fi === 1;
    const isF2 = fi === 2;
    const refs = ex.kaidoObjRefs || {};

    // Form 2 (Giant Azure Dragon): hide entire humanoid rigRoot & show full_dragon_opt.glb + Storm VFX!
    if (ex.kaidoRigRoot) ex.kaidoRigRoot.visible = !isF2;
    if (ex.kaidoDragonRoot) ex.kaidoDragonRoot.visible = isF2;
    if (ex.kaidoDragonCinematic) ex.kaidoDragonCinematic.visible = isF2;

    // Real Roblox Studio kaido_mau_*.glb parts (Form 0 & Form 1!)
    const hasMauHead = !!refs.mauHead;
    const hasMauBody = !!(refs.mauTorso && refs.mauLArm && refs.mauRArm && refs.mauLLeg && refs.mauRLeg);
    if (refs.mauHead) refs.mauHead.visible = !isF2;
    if (refs.mauTorso) refs.mauTorso.visible = !isF2;
    if (refs.mauLArm) refs.mauLArm.visible = !isF2;
    if (refs.mauRArm) refs.mauRArm.visible = !isF2;
    if (refs.mauLLeg) refs.mauLLeg.visible = !isF2;
    if (refs.mauRLeg) refs.mauRLeg.visible = !isF2;

    // Hide fallback R6 boxes cleanly once real kaido_mau_*.glb parts load!
    if (ex.r6HeadMesh) ex.r6HeadMesh.visible = !isF2 && !hasMauHead;
    if (ex.kaidoHeadTopDome) ex.kaidoHeadTopDome.visible = !isF2 && !hasMauHead;
    if (ex.kaidoHeadBotDome) ex.kaidoHeadBotDome.visible = !isF2 && !hasMauHead;
    if (ex.faceDecalMesh) ex.faceDecalMesh.visible = !isF2 && !hasMauHead;

    if (ex.r6TorsoMesh) ex.r6TorsoMesh.visible = !isF2 && !hasMauBody;
    if (ex.armMeshes && ex.armMeshes.length >= 2) {
      ex.armMeshes[0].visible = !isF2 && !hasMauBody;
      ex.armMeshes[1].visible = !isF2 && !hasMauBody;
    }
    if (ex.legMeshes && ex.legMeshes.length >= 2) {
      ex.legMeshes[0].visible = !isF2 && !hasMauBody;
      ex.legMeshes[1].visible = !isF2 && !hasMauBody;
    }

    // O(1) Material Swap across ALL real sculpted KaidoSkinMuscle & KaidoHeadFace meshes (Base Bronzed Tan <-> Hybrid Azure Dragon Scales)!
    if (ex.kaidoSkinSwaps && ex.kaidoSkinSwaps.length) {
      for (let i = 0; i < ex.kaidoSkinSwaps.length; i++) {
        const sw = ex.kaidoSkinSwaps[i];
        if (sw.mesh) sw.mesh.material = isF1 ? sw.hybridMat : sw.baseMat;
      }
    }
    if (ex.kaidoTattooMat && ex.kaidoTattooMat.emissive) {
      ex.kaidoTattooMat.emissive.setHex(isF1 ? 0x7f1d1d : 0x220406);
      ex.kaidoTattooMat.emissiveIntensity = isF1 ? 0.26 : 0.08;
    }

    // Hassaikai Kanabo Club (Form 0 & Form 1) + Form-Specific Cinematic Aura Layers!
    if (ex.kaidoKanabo) ex.kaidoKanabo.visible = !isF2;
    if (ex.kaidoClubHaki) ex.kaidoClubHaki.visible = isF1;
    if (ex.kaidoForm0Cinematic) ex.kaidoForm0Cinematic.visible = isF0;
    if (ex.kaidoForm0Haki) ex.kaidoForm0Haki.visible = isF0;
    if (ex.kaidoHybridParts) {
      ex.kaidoHybridParts.forEach((p) => { p.visible = isF1; });
    }
  }

  // Synchronize Asta's 2 Real Roblox Studio GLB Forms (0 = Base Asta 1.0x | 1 = Black Asta Devil Berserk 1.04x!)
  syncAstaObjVisibility(ex, formIndex = 0) {
    if (!ex) return;
    const isF1 = (formIndex | 0) >= 1;
    const refs = ex.astaObjRefs || {};

    const hasF1Head = !!refs.f1Head;
    const hasF2Head = !!refs.f2Head;
    const hasF1Body = !!(refs.f1Torso && refs.f1LArm && refs.f1RArm && refs.f1LLeg && refs.f1RLeg);
    const hasF2Body = !!(refs.f2Torso && refs.f2LArm && refs.f2RArm && refs.f2LLeg && refs.f2RLeg);
    const useF2Head = isF1 && hasF2Head;
    const useF2Body = isF1 && hasF2Body;
    const activeHead = useF2Head || hasF1Head;
    const activeBody = useF2Body || hasF1Body;

    if (refs.f1Head) refs.f1Head.visible = !useF2Head;
    if (refs.f2Head) refs.f2Head.visible = useF2Head;

    if (refs.f1Torso) refs.f1Torso.visible = !useF2Body;
    if (refs.f1LArm) refs.f1LArm.visible = !useF2Body;
    if (refs.f1RArm) refs.f1RArm.visible = !useF2Body;
    if (refs.f1LLeg) refs.f1LLeg.visible = !useF2Body;
    if (refs.f1RLeg) refs.f1RLeg.visible = !useF2Body;

    if (refs.f2Torso) refs.f2Torso.visible = useF2Body;
    if (refs.f2LArm) refs.f2LArm.visible = useF2Body;
    if (refs.f2RArm) refs.f2RArm.visible = useF2Body;
    if (refs.f2LLeg) refs.f2LLeg.visible = useF2Body;
    if (refs.f2RLeg) refs.f2RLeg.visible = useF2Body;

    // Hide fallback R6 boxes once real Asta GLBs finish loading!
    if (ex.r6HeadMesh) ex.r6HeadMesh.visible = !activeHead;
    if (ex.astaHeadTopDome) ex.astaHeadTopDome.visible = !activeHead;
    if (ex.astaHeadBotDome) ex.astaHeadBotDome.visible = !activeHead;
    if (ex.faceDecalMesh) ex.faceDecalMesh.visible = !activeHead;
    if (ex.r6TorsoMesh) ex.r6TorsoMesh.visible = !activeBody;
    if (ex.armMeshes && ex.armMeshes.length >= 2) {
      ex.armMeshes[0].visible = !activeBody;
      ex.armMeshes[1].visible = !activeBody;
    }
    if (ex.legMeshes && ex.legMeshes.length >= 2) {
      ex.legMeshes[0].visible = !activeBody;
      ex.legMeshes[1].visible = !activeBody;
    }

    // Devil Wings, Devil Tail & Cinematic Anti-Magic Form 0 vs Form 1 Auras!
    if (ex.astaBigWingPivot) ex.astaBigWingPivot.visible = isF1;
    if (ex.astaMiniWingPivot) ex.astaMiniWingPivot.visible = isF1;
    if (ex.astaTailPivot) ex.astaTailPivot.visible = isF1;
    if (ex.astaForm0Ring) ex.astaForm0Ring.visible = !isF1;
    if (ex.astaForm1Parts) {
      for (let i = 0; i < ex.astaForm1Parts.length; i++) {
        ex.astaForm1Parts[i].visible = isF1;
      }
    }
    if (ex.astaSwordAura) {
      ex.astaSwordAura.visible = isF1;
      if (ex.astaSwordAuraMat) {
        ex.astaSwordAuraMat.opacity = isF1 ? 0.62 : 0.0;
      }
    }
    if (ex.astaSwordBladeMat && ex.astaSwordBladeMat.emissive) {
      ex.astaSwordBladeMat.emissive.setHex(isF1 ? 0x991b1b : 0x1a0406);
      ex.astaSwordBladeMat.emissiveIntensity = isF1 ? 0.24 : 0.04;
    }
  }

  // Standardized Roblox R6 smooth domed head (radius 0.36, height 0.60) + Curved-Plane Face Decal (+Z, ZERO Z-fighting)
  buildR6Head(head, skinMat, topCapMat, extra) {
    const headCyl = new THREE.Mesh(
      new THREE.CylinderGeometry(0.36, 0.36, 0.60, 28, 1, true),
      skinMat
    );
    headCyl.position.y = 0.30;
    headCyl.castShadow = true;
    head.add(headCyl);
    extra.r6HeadMesh = headCyl;

    const topDome = new THREE.Mesh(
      new THREE.SphereGeometry(0.36, 22, 10, 0, Math.PI * 2, 0, Math.PI / 2),
      topCapMat || skinMat
    );
    topDome.scale.y = 0.28;
    topDome.position.y = 0.60;
    const botDome = new THREE.Mesh(
      new THREE.SphereGeometry(0.36, 22, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2),
      skinMat
    );
    botDome.scale.y = 0.22;
    botDome.position.y = 0.0;
    head.add(topDome, botDome);

    // Curved Cylinder Segment overlay mounted directly in front (+Z) at radius headR + 0.015 = 0.375
    // CylinderGeometry maps theta = u * thetaLength + thetaStart with x = R*sin(theta), z = R*cos(theta):
    //   thetaStart = -0.34*PI, thetaLength = 0.68*PI, rotation.y = 0
    //   -> u=0.5 is at theta=0 -> (0, y, +0.375) directly facing +Z
    //   -> u=0 is at -X (viewer left), u=1 is at +X (viewer right) -> upright, NOT mirrored!
    const faceGeo = new THREE.CylinderGeometry(
      0.375, 0.375, 0.54, 24, 1, true,
      -Math.PI * 0.34, Math.PI * 0.68
    );
    const faceMat = new THREE.MeshStandardMaterial({
      map: null,
      emissive: new THREE.Color(0x000000),
      emissiveMap: this.emptyEmissiveTex,
      emissiveIntensity: 0,
      transparent: true,
      depthWrite: false,
      side: THREE.FrontSide,
      roughness: 0.85,
      metalness: 0.0,
      envMapIntensity: 0.22
    });
    const faceOverlay = new THREE.Mesh(faceGeo, faceMat);
    faceOverlay.position.y = 0.30;
    faceOverlay.rotation.y = 0;
    faceOverlay.renderOrder = 2;
    head.add(faceOverlay);
    extra.r6FaceMesh = faceOverlay;
    extra.faceDecalMesh = faceOverlay;
    return { headCyl, faceOverlay, topDome, botDome };
  }

  // O(1) Cached 4-Expression Dynamic Face System ('idle' | 'attack' | 'hurt' | 'win')
  getFaceFormKey(visual) {
    const fi = visual.formIndex || 0;
    const cid = visual.charId;
    if (cid === 'goku' || cid === 'luffy' || cid === 'naruto') return String(fi);
    if (cid === 'gilgamesh') return (fi >= 1 || visual.awakened) ? '1' : '0';
    if (cid === 'jinwoo') {
      if (fi >= 2) return 'helmet';
      if (fi >= 1 || visual.awakened) return 'monarch';
      return 'antkiller';
    }
    if (cid === 'kaido') return String(fi);
    if (cid === 'saber') return (fi >= 1 || visual.awakened) ? '1' : '0';
    return '0';
  }

  // Aspect-compensated 512x512 transparent face overlay canvas builder
  // Curved segment arc width = 0.375 * PI * 0.68 = 0.8011, height = 0.54 -> horizontal scale = 0.54 / 0.8011 = 0.674
  // Inside drawFn(ctx, ectx), uniform coordinates (cx=256) map 1:1 physically onto the curved cylinder with ZERO distortion!
  createCurvedFaceOverlay(drawFn) {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 512;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 512, 512);

    const e = document.createElement('canvas');
    e.width = 512;
    e.height = 512;
    const ectx = e.getContext('2d');
    ectx.fillStyle = '#000000';
    ectx.fillRect(0, 0, 512, 512);

    const applyUniform = (g) => {
      g.save();
      g.translate(256, 0);
      g.scale(0.674, 1.0);
      g.translate(-256, 0);
    };
    applyUniform(ctx);
    applyUniform(ectx);
    const emissiveIntensity = drawFn(ctx, ectx) || 0;
    ctx.restore();
    ectx.restore();

    const map = this.setSRGB(new THREE.CanvasTexture(c));
    const emissiveMap = emissiveIntensity > 0 ? this.setSRGB(new THREE.CanvasTexture(e)) : null;
    return { map, emissiveMap, emissiveIntensity };
  }

  // Helper: Draw crisp anime tightly-shut wincing '> <' hurt eyes
  drawHurtWinceEyes(ctx, cx, eyeDx, ey, eyeColor = '#09090b', lineW = 10) {
    ctx.strokeStyle = eyeColor;
    ctx.lineWidth = lineW;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    [-1, 1].forEach((s) => {
      const ex = cx + s * eyeDx;
      ctx.beginPath();
      ctx.moveTo(ex + s * 46, ey - 24);
      ctx.lineTo(ex - s * 36, ey + 2);
      ctx.lineTo(ex + s * 44, ey + 26);
      ctx.stroke();
      // Subtle lower wince crease
      ctx.lineWidth = lineW * 0.48;
      ctx.beginPath();
      ctx.moveTo(ex - s * 14, ey + 26);
      ctx.quadraticCurveTo(ex + s * 14, ey + 34, ex + s * 36, ey + 32);
      ctx.stroke();
      ctx.lineWidth = lineW;
    });
  }

  // Helper: Draw anime shout / battle cry mouth ('attack')
  drawAttackMouth(ctx, cx, my, wide = 62, tall = 46, gritted = false) {
    ctx.strokeStyle = '#180c06';
    ctx.lineWidth = 6;
    ctx.lineJoin = 'round';
    if (gritted) {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(cx - wide, my - tall * 0.35);
      ctx.quadraticCurveTo(cx, my - tall * 0.55, cx + wide, my - tall * 0.35);
      ctx.quadraticCurveTo(cx + wide * 0.92, my + tall * 0.45, cx + wide * 0.72, my + tall * 0.45);
      ctx.quadraticCurveTo(cx, my + tall * 0.62, cx - wide * 0.72, my + tall * 0.45);
      ctx.quadraticCurveTo(cx - wide * 0.92, my + tall * 0.45, cx - wide, my - tall * 0.35);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(cx - wide * 0.88, my + 2);
      ctx.quadraticCurveTo(cx, my + 8, cx + wide * 0.88, my + 2);
      for (let gx = -2; gx <= 2; gx++) {
        ctx.moveTo(cx + gx * (wide * 0.34), my - tall * 0.35);
        ctx.lineTo(cx + gx * (wide * 0.32), my + tall * 0.42);
      }
      ctx.stroke();
      return;
    }
    ctx.fillStyle = '#5c0e14';
    ctx.beginPath();
    ctx.moveTo(cx - wide, my - tall * 0.25);
    ctx.quadraticCurveTo(cx, my - tall * 0.52, cx + wide, my - tall * 0.25);
    ctx.quadraticCurveTo(cx + wide * 0.86, my + tall * 0.82, cx, my + tall * 0.92);
    ctx.quadraticCurveTo(cx - wide * 0.86, my + tall * 0.82, cx - wide, my - tall * 0.25);
    ctx.closePath();
    ctx.fill();
    // Tongue highlight
    ctx.fillStyle = '#c2414b';
    ctx.beginPath();
    ctx.ellipse(cx, my + tall * 0.56, wide * 0.48, tall * 0.26, 0, 0, Math.PI * 2);
    ctx.fill();
    // Upper teeth bar
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(cx - wide * 0.86, my - tall * 0.22);
    ctx.quadraticCurveTo(cx, my - tall * 0.42, cx + wide * 0.86, my - tall * 0.22);
    ctx.lineTo(cx + wide * 0.72, my + tall * 0.08);
    ctx.quadraticCurveTo(cx, my - tall * 0.04, cx - wide * 0.72, my + tall * 0.08);
    ctx.closePath();
    ctx.fill();
    // Outer outline
    ctx.beginPath();
    ctx.moveTo(cx - wide, my - tall * 0.25);
    ctx.quadraticCurveTo(cx, my - tall * 0.52, cx + wide, my - tall * 0.25);
    ctx.quadraticCurveTo(cx + wide * 0.86, my + tall * 0.82, cx, my + tall * 0.92);
    ctx.quadraticCurveTo(cx - wide * 0.86, my + tall * 0.82, cx - wide, my - tall * 0.25);
    ctx.closePath();
    ctx.stroke();
  }

  // Helper: Draw recoiling hurt grimace mouth ('hurt')
  drawHurtMouth(ctx, cx, my, wide = 52) {
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#180c06';
    ctx.lineWidth = 5.5;
    ctx.beginPath();
    ctx.moveTo(cx - wide, my + 8);
    ctx.quadraticCurveTo(cx - wide * 0.35, my - 20, cx, my - 12);
    ctx.quadraticCurveTo(cx + wide * 0.35, my - 20, cx + wide, my + 8);
    ctx.quadraticCurveTo(cx + wide * 0.55, my + 32, cx, my + 24);
    ctx.quadraticCurveTo(cx - wide * 0.55, my + 32, cx - wide, my + 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx - wide * 0.72, my + 6);
    ctx.quadraticCurveTo(cx, my + 2, cx + wide * 0.72, my + 6);
    ctx.stroke();
  }

  generateFaceOverlay(charId, formKey, state) {
    if (charId === 'goku') return this.createGokuFaceOverlay(parseInt(formKey, 10) || 0, state);
    if (charId === 'luffy') return this.createLuffyFaceOverlay(parseInt(formKey, 10) || 0, state);
    if (charId === 'gilgamesh') return this.createGilgameshFaceOverlay(parseInt(formKey, 10) || 0, state);
    if (charId === 'jinwoo') return this.createJinWooFaceOverlay(formKey, state);
    if (charId === 'kaido') return this.createKaidoFaceOverlay(parseInt(formKey, 10) || 0, state);
    if (charId === 'asta') return this.createAstaFaceOverlay(parseInt(formKey, 10) || 0, state);
    if (charId === 'levi') return this.createLeviFaceOverlay(parseInt(formKey, 10) || 0, state);
    if (charId === 'naruto') return this.createNarutoFaceOverlay(parseInt(formKey, 10) || 0, state);
    return this.createSaberFaceOverlay(parseInt(formKey, 10) >= 1, state);
  }

  setFaceExpression(visual, state = 'idle') {
    if (!visual || visual.charId === 'dummy') return;
    const faceMesh = visual.extra && visual.extra.faceDecalMesh;
    if (!faceMesh || !faceMesh.material) return;

    const normState = (state === 'attack' || state === 'hurt' || state === 'win') ? state : 'idle';
    const formKey = this.getFaceFormKey(visual);
    const cacheKey = `${visual.charId}_${formKey}_${normState}`;
    visual.faceState = normState;

    if (visual._faceCacheKey === cacheKey) return;
    visual._faceCacheKey = cacheKey;

    let entry = this.faceCache[cacheKey];
    if (!entry) {
      entry = this.generateFaceOverlay(visual.charId, formKey, normState);
      this.faceCache[cacheKey] = entry;
    }

    const mat = faceMesh.material;
    mat.map = entry.map;
    if (mat.emissive) {
      if (entry.emissiveMap && entry.emissiveIntensity > 0) {
        mat.emissive.setHex(0xffffff);
        mat.emissiveMap = entry.emissiveMap;
        mat.emissiveIntensity = entry.emissiveIntensity;
      } else {
        mat.emissive.setHex(0x000000);
        mat.emissiveMap = this.emptyEmissiveTex;
        mat.emissiveIntensity = 0;
      }
    }
    mat.needsUpdate = true;
  }

  setHitFlash(visual, active) {
    if (!visual || !visual.rigRoot) return;
    const ex = visual.extra || {};
    if (active) {
      if (visual._hitFlashing) return;
      visual._hitFlashing = true;
      if (!visual._savedHitFlashMats) visual._savedHitFlashMats = [];
      visual._savedHitFlashMats.length = 0;
      visual.rigRoot.traverse((obj) => {
        if (!obj.isMesh || !obj.material) return;
        if (obj.material === this.inkOutlineMat) return;
        if (obj === ex.faceDecalMesh) return;
        if (ex.astdBackAura && (obj === ex.astdBackAura || obj.parent === ex.astdBackAura)) return;
        if (ex.ssjLightning && (obj === ex.ssjLightning || obj.parent === ex.ssjLightning)) return;
        if (!Array.isArray(obj.material) && obj.material.blending === THREE.AdditiveBlending) return;
        visual._savedHitFlashMats.push([obj, obj.material]);
        obj.material = this.hitFlashMat;
      });
    } else {
      if (!visual._hitFlashing) return;
      if (visual._savedHitFlashMats) {
        for (let i = 0; i < visual._savedHitFlashMats.length; i++) {
          const pair = visual._savedHitFlashMats[i];
          if (pair[0]) pair[0].material = pair[1];
        }
        visual._savedHitFlashMats.length = 0;
      }
      visual._hitFlashing = false;
    }
  }

  // --- 1. GOKU 512x512 TRANSPARENT 4-EXPRESSION FACE OVERLAY (Base / SSJ1-3 / SSJ4 / UI) ---
  createGokuFaceOverlay(formIndex = 0, state = 'idle') {
    return this.createCurvedFaceOverlay((ctx, ectx) => {
      const cx = 256;
      const eyeDx = 128;
      const ey = 262;
      const isSSJ12 = formIndex === 1 || formIndex === 2;
      const isSSJ3 = formIndex === 3;
      const isSSJ4 = formIndex === 4;
      const isUI = formIndex === 5;
      const isGlowing = isSSJ12 || isSSJ3 || isSSJ4 || isUI;

      const irisColor = isUI ? '#cbd5e1' : ((isSSJ12 || isSSJ3) ? '#14b8a6' : (isSSJ4 ? '#facc15' : '#09090b'));
      const irisBright = isUI ? '#ffffff' : ((isSSJ12 || isSSJ3) ? '#5eead4' : (isSSJ4 ? '#fef08a' : '#27272a'));
      const browColor = isSSJ12 ? '#e5c158' : (isUI ? '#e2e8f0' : '#09090b');

      // Hatch tension lines between brows
      ctx.strokeStyle = '#6b3b20';
      ctx.lineWidth = state === 'attack' ? 5 : 4;
      ctx.beginPath();
      ctx.moveTo(cx - 12, 210); ctx.lineTo(cx - 10, 246);
      ctx.moveTo(cx + 12, 210); ctx.lineTo(cx + 10, 246);
      ctx.stroke();

      // Eyebrows (or iconic SSJ3 heavy brow ridge with NO eyebrows!)
      if (isSSJ3) {
        ctx.fillStyle = 'rgba(145, 78, 42, 0.52)';
        const ridgeDrop = state === 'attack' ? 14 : (state === 'hurt' ? -12 : 0);
        ctx.beginPath();
        ctx.moveTo(cx - 210, 198 - ridgeDrop * 0.4);
        ctx.lineTo(cx, 238 + ridgeDrop);
        ctx.lineTo(cx + 210, 198 - ridgeDrop * 0.4);
        ctx.lineTo(cx + 202, 232 - ridgeDrop * 0.3);
        ctx.lineTo(cx, 260 + ridgeDrop);
        ctx.lineTo(cx - 202, 232 - ridgeDrop * 0.3);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#4a2511';
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.moveTo(cx - 206, 212 - ridgeDrop * 0.3); ctx.lineTo(cx - 16, 248 + ridgeDrop);
        ctx.moveTo(cx + 206, 212 - ridgeDrop * 0.3); ctx.lineTo(cx + 16, 248 + ridgeDrop);
        ctx.stroke();
      } else {
        ctx.fillStyle = browColor;
        ctx.strokeStyle = '#09090b';
        ctx.lineWidth = 3.5;
        [-1, 1].forEach((s) => {
          ctx.beginPath();
          if (state === 'hurt') {
            ctx.moveTo(cx + s * 28, 212);
            ctx.lineTo(cx + s * 195, 236);
            ctx.lineTo(cx + s * 192, 250);
            ctx.lineTo(cx + s * 26, 228);
          } else if (state === 'win') {
            ctx.moveTo(cx + s * 24, 224);
            ctx.lineTo(cx + s * 198, 194);
            ctx.lineTo(cx + s * 202, 210);
            ctx.lineTo(cx + s * 28, 236);
          } else {
            const anger = state === 'attack' ? 16 : 0;
            ctx.moveTo(cx + s * 20, 238 + anger);
            ctx.lineTo(cx + s * 204, 196 - anger * 0.5);
            ctx.lineTo(cx + s * 208, 214 - anger * 0.5);
            ctx.lineTo(cx + s * 24, 254 + anger);
          }
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        });
      }

      // Eyes
      let emIntensity = 0;
      if (state === 'hurt') {
        if (isSSJ4) {
          ctx.strokeStyle = '#dc2626';
          ctx.lineWidth = 22;
          ctx.lineCap = 'round';
          [-1, 1].forEach((s) => {
            const ex = cx + s * eyeDx;
            ctx.beginPath();
            ctx.moveTo(ex + s * 46, ey - 24);
            ctx.lineTo(ex - s * 36, ey + 2);
            ctx.lineTo(ex + s * 44, ey + 26);
            ctx.stroke();
          });
        }
        this.drawHurtWinceEyes(ctx, cx, eyeDx, ey, '#09090b', 11);
      } else {
        const lidDrop = state === 'win' ? 10 : (state === 'attack' ? -5 : 0);
        [-1, 1].forEach((s) => {
          const ex = cx + s * eyeDx;

          if (isSSJ4) {
            ctx.fillStyle = '#dc2626';
            ctx.beginPath();
            ctx.moveTo(ex - s * 74, ey - 18 + lidDrop);
            ctx.lineTo(ex + s * 80, ey - 38 + lidDrop);
            ctx.lineTo(ex + s * 70, ey + 34);
            ctx.lineTo(ex - s * 64, ey + 28);
            ctx.closePath();
            ctx.fill();
          }

          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.moveTo(ex - s * 60, ey - 10 + lidDrop);
          ctx.lineTo(ex + s * 68, ey - 28 + lidDrop);
          ctx.lineTo(ex + s * 58, ey + 22);
          ctx.lineTo(ex - s * 54, ey + 20);
          ctx.closePath();
          ctx.fill();

          ctx.strokeStyle = '#09090b';
          ctx.lineWidth = 10;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(ex - s * 64, ey - 10 + lidDrop);
          ctx.lineTo(ex + s * 72, ey - 29 + lidDrop);
          ctx.stroke();
          ctx.lineWidth = 4.5;
          ctx.beginPath();
          ctx.moveTo(ex - s * 54, ey + 20);
          ctx.lineTo(ex + s * 58, ey + 22);
          ctx.stroke();

          const ir = state === 'attack' ? 22 : 24;
          ctx.fillStyle = irisColor;
          ctx.beginPath(); ctx.arc(ex - s * 4, ey + 2, ir, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = irisBright;
          ctx.beginPath(); ctx.arc(ex - s * 4, ey + 5, ir * 0.55, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#09090b';
          ctx.beginPath(); ctx.arc(ex - s * 4, ey + 2, ir * 0.34, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.beginPath(); ctx.arc(ex - s * 12, ey - 8, 6, 0, Math.PI * 2); ctx.fill();

          if (isGlowing) {
            const eg = ectx.createRadialGradient(ex - s * 4, ey + 2, 3, ex - s * 4, ey + 2, 34);
            eg.addColorStop(0, irisBright);
            eg.addColorStop(0.65, irisColor);
            eg.addColorStop(1, '#000000');
            ectx.fillStyle = eg;
            ectx.beginPath(); ectx.arc(ex - s * 4, ey + 2, 34, 0, Math.PI * 2); ectx.fill();
          }
        });
        if (isGlowing) {
          emIntensity = isUI ? 1.65 : (isSSJ4 ? 1.45 : 1.35);
          if (state === 'attack') emIntensity += 0.25;
        }
      }

      // Sharp DBZ nose
      ctx.strokeStyle = '#5c3118';
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx, 294);
      ctx.lineTo(cx - 12, 330);
      ctx.lineTo(cx + 10, 334);
      ctx.stroke();

      // Mouth per expression
      if (state === 'attack') {
        this.drawAttackMouth(ctx, cx, 392, 68, 48, false);
      } else if (state === 'hurt') {
        this.drawHurtMouth(ctx, cx, 392, 58);
      } else if (state === 'win') {
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#1f0d06';
        ctx.lineWidth = 6.5;
        ctx.beginPath();
        ctx.moveTo(cx - 64, 376);
        ctx.quadraticCurveTo(cx + 6, 386, cx + 72, 360);
        ctx.quadraticCurveTo(cx + 14, 424, cx - 64, 376);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.strokeStyle = '#1f0d06';
        ctx.lineWidth = 7;
        ctx.lineCap = 'round';
        ctx.beginPath();
        if (formIndex === 0 || isSSJ4) {
          ctx.moveTo(cx - 52, 384);
          ctx.quadraticCurveTo(cx + 8, 398, cx + 64, 372);
        } else {
          ctx.moveTo(cx - 52, 388);
          ctx.quadraticCurveTo(cx, 376, cx + 52, 388);
        }
        ctx.stroke();
      }

      return emIntensity;
    });
  }

  // --- 2. LUFFY 512x512 TRANSPARENT 4-EXPRESSION FACE OVERLAY (Base / G3 / Boundman / Snakeman / Gear 5) ---
  createLuffyFaceOverlay(formIndex = 0, state = 'idle') {
    return this.createCurvedFaceOverlay((ctx, ectx) => {
      const cx = 256;
      const eyeDx = 128;
      const ey = 258;
      const isBoundman = formIndex === 2;
      const isSnakeman = formIndex === 3;
      const isGear5 = formIndex === 4;

      // Eyebrows
      if (isGear5) {
        ctx.lineCap = 'round';
        [-1, 1].forEach((s) => {
          const by = state === 'hurt' ? 226 : (state === 'attack' ? 206 : 210);
          ctx.strokeStyle = '#64748b';
          ctx.lineWidth = 18;
          ctx.beginPath();
          ctx.arc(cx + s * 134, by, 44, Math.PI, Math.PI * 2.15);
          ctx.stroke();
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 12;
          ctx.beginPath();
          ctx.arc(cx + s * 134, by, 44, Math.PI, Math.PI * 2.15);
          ctx.stroke();
        });
      } else {
        ctx.strokeStyle = '#09090b';
        ctx.lineWidth = (isBoundman || isSnakeman || state === 'attack') ? 13 : 10;
        ctx.lineCap = 'round';
        [-1, 1].forEach((s) => {
          ctx.beginPath();
          if (state === 'hurt') {
            ctx.moveTo(cx + s * 36, 206);
            ctx.lineTo(cx + s * 184, 232);
          } else if (isBoundman || isSnakeman || state === 'attack') {
            ctx.moveTo(cx + s * 28, 236);
            ctx.lineTo(cx + s * 190, 192);
          } else if (state === 'win') {
            ctx.moveTo(cx + s * 44, 200);
            ctx.quadraticCurveTo(cx + s * 124, 174, cx + s * 188, 198);
          } else {
            ctx.moveTo(cx + s * 44, 208);
            ctx.quadraticCurveTo(cx + s * 122, 184, cx + s * 186, 206);
          }
          ctx.stroke();
        });
      }

      // Eyes
      let emIntensity = 0;
      if (state === 'hurt') {
        this.drawHurtWinceEyes(ctx, cx, eyeDx, ey, '#09090b', 11);
      } else if (state === 'win' && !isBoundman && !isSnakeman) {
        // Joyful anime happy-curved eyes or wide beaming Nika eyes!
        [-1, 1].forEach((s) => {
          const ex = cx + s * eyeDx;
          if (isGear5) {
            ctx.fillStyle = '#ffffff';
            ctx.strokeStyle = '#09090b';
            ctx.lineWidth = 8;
            ctx.beginPath(); ctx.ellipse(ex, ey, 54, 46, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
            ctx.fillStyle = '#f43f5e';
            ctx.beginPath(); ctx.arc(ex, ey, 28, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#ffffff';
            ctx.beginPath(); ctx.arc(ex, ey, 11, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#09090b';
            ctx.beginPath(); ctx.arc(ex, ey, 5.5, 0, Math.PI * 2); ctx.fill();
            ectx.fillStyle = '#fb7185';
            ectx.beginPath(); ectx.arc(ex, ey, 30, 0, Math.PI * 2); ectx.fill();
            emIntensity = 1.4;
          } else {
            ctx.strokeStyle = '#09090b';
            ctx.lineWidth = 12;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.arc(ex, ey + 14, 42, Math.PI * 1.12, Math.PI * 1.88);
            ctx.stroke();
          }
        });
      } else {
        [-1, 1].forEach((s) => {
          const ex = cx + s * eyeDx;
          if (isBoundman) {
            ctx.fillStyle = '#18181b';
            ctx.beginPath(); ctx.ellipse(ex, ey, 68, 46, 0, 0, Math.PI * 2); ctx.fill();
          }
          ctx.fillStyle = '#ffffff';
          ctx.strokeStyle = '#09090b';
          ctx.lineWidth = 7.5;
          ctx.beginPath();
          if (isGear5) ctx.ellipse(ex, ey, 54, 46, 0, 0, Math.PI * 2);
          else if (isBoundman || isSnakeman || state === 'attack') ctx.ellipse(ex, ey + 4, 52, 30, 0, 0, Math.PI * 2);
          else ctx.ellipse(ex, ey, 48, 42, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          if (isGear5) {
            ctx.fillStyle = '#f43f5e';
            ctx.beginPath(); ctx.arc(ex, ey, 28, 0, Math.PI * 2); ctx.fill();
            ctx.strokeStyle = '#be123c';
            ctx.lineWidth = 5;
            ctx.stroke();
            ctx.fillStyle = '#ffffff';
            ctx.beginPath(); ctx.arc(ex, ey, 11, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#09090b';
            ctx.beginPath(); ctx.arc(ex, ey, 5.5, 0, Math.PI * 2); ctx.fill();
            const eg = ectx.createRadialGradient(ex, ey, 4, ex, ey, 36);
            eg.addColorStop(0, '#ffe4e6');
            eg.addColorStop(0.55, '#f43f5e');
            eg.addColorStop(1, '#000000');
            ectx.fillStyle = eg;
            ectx.beginPath(); ectx.arc(ex, ey, 36, 0, Math.PI * 2); ectx.fill();
            emIntensity = state === 'attack' ? 1.6 : 1.35;
          } else {
            ctx.fillStyle = '#09090b';
            ctx.beginPath(); ctx.arc(ex - s * 4, ey + 2, isBoundman ? 14 : 18, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#ffffff';
            ctx.beginPath(); ctx.arc(ex - s * 10, ey - 8, 6, 0, Math.PI * 2); ctx.fill();
          }
        });
      }

      // Signature Stitched Scar under Luffy's Left Eye (viewer's RIGHT = cx + eyeDx!)
      ctx.strokeStyle = '#3f120b';
      ctx.lineWidth = 6.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx + eyeDx - 52, 316);
      ctx.quadraticCurveTo(cx + eyeDx + 6, 336, cx + eyeDx + 62, 310);
      ctx.stroke();
      ctx.lineWidth = 4.5;
      [-24, 6, 36].forEach((ox) => {
        ctx.beginPath();
        ctx.moveTo(cx + eyeDx + ox, 308);
        ctx.lineTo(cx + eyeDx + ox, 338);
        ctx.stroke();
      });

      // Nose
      ctx.strokeStyle = '#6b3b20';
      ctx.lineWidth = 5.5;
      ctx.beginPath();
      ctx.moveTo(cx, 294);
      ctx.lineTo(cx - 10, 326);
      ctx.stroke();

      // Mouth
      if (state === 'attack') {
        this.drawAttackMouth(ctx, cx, 394, 82, 52, isBoundman);
      } else if (state === 'hurt') {
        this.drawHurtMouth(ctx, cx, 394, 64);
      } else if (state === 'win' || formIndex === 0 || formIndex === 1 || isGear5) {
        const grinW = state === 'win' || isGear5 ? 102 : 88;
        const grinH = state === 'win' || isGear5 ? 72 : 56;
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#180d07';
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.moveTo(cx - grinW, 366);
        ctx.quadraticCurveTo(cx, 384, cx + grinW, 366);
        ctx.quadraticCurveTo(cx, 366 + grinH, cx - grinW, 366);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(cx - grinW * 0.82, 392);
        ctx.quadraticCurveTo(cx, 408, cx + grinW * 0.82, 392);
        ctx.stroke();
      } else if (isBoundman) {
        this.drawAttackMouth(ctx, cx, 390, 76, 40, true);
      } else {
        ctx.strokeStyle = '#180d07';
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.moveTo(cx - 56, 390);
        ctx.quadraticCurveTo(cx, 376, cx + 56, 390);
        ctx.stroke();
      }

      return emIntensity;
    });
  }

  // Preload all 4 studio-anime 1024x1024 illustrated Gilgamesh face textures (idle/attack/hurt/win)
  // Registers in pendingAssetPromises so whenAssetsReady() & 'anime-assets-ready' auto-refresh portraits!
  loadGilgameshFaceImages() {
    if (this.gilFaceLoadPromise) return this.gilFaceLoadPromise;
    if (typeof Image === 'undefined') {
      this.gilFaceLoadPromise = Promise.resolve(this.gilFaceImages);
      return this.gilFaceLoadPromise;
    }
    const keys = ['idle', 'attack', 'hurt', 'win'];
    const baseDir = 'assets/textures/gilgamesh/face/';
    this.gilFaceLoadPromise = Promise.all(
      keys.map((key) => new Promise((resolve) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
          this.gilFaceImages[key] = img;
          resolve(img);
        };
        img.onerror = () => resolve(null);
        img.src = `${baseDir}face_${key}.jpg`;
      }))
    ).then(() => {
      this.gilFaceImagesReady = true;
      // Invalidate any fallback procedural Gilgamesh entries in faceCache so illustrated textures take over immediately
      Object.keys(this.faceCache).forEach((k) => {
        if (k.startsWith('gilgamesh_')) delete this.faceCache[k];
      });
      // Refresh all live Gilgamesh visuals cleanly and release references
      this.liveGilgameshVisuals.forEach((v) => {
        if (!v || !v.extra || !v.extra.faceDecalMesh) return;
        v._faceCacheKey = '';
        this.setFaceExpression(v, v.faceState || 'idle');
        if (v.extra.faceDecalMesh.material) v.extra.faceDecalMesh.material.needsUpdate = true;
      });
      this.liveGilgameshVisuals.clear();
      if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
        window.dispatchEvent(new CustomEvent('anime-assets-ready', { detail: { charId: 'gilgamesh', source: 'face-images' } }));
      }
      return this.gilFaceImages;
    });
    this.pendingAssetPromises.push(this.gilFaceLoadPromise);
    return this.gilFaceLoadPromise;
  }

  // Seamless skin-key composite of studio-anime 1024x1024 Gilgamesh face JPG onto aspect-compensated 512x512 curved overlay
  createGilgameshIllustratedFaceOverlay(img, isForm2 = false, state = 'idle') {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 512;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 512, 512);

    const e = document.createElement('canvas');
    e.width = 512;
    e.height = 512;
    const ectx = e.getContext('2d');
    ectx.fillStyle = '#000000';
    ectx.fillRect(0, 0, 512, 512);

    // Aspect-compensated framing on curved cylinder (arcWidth 0.8011 vs height 0.54 -> 0.674 horizontal factor)
    // drawW=345, drawH=512 preserves exact 1:1 physical proportions; drawY=+18 keeps brows cleanly below hair.obj widow's peak!
    const drawH = 512;
    const drawW = 345;
    const drawX = Math.round((512 - drawW) * 0.5);
    const drawY = 18;
    ctx.drawImage(img, drawX, drawY, drawW, drawH);

    const imgData = ctx.getImageData(0, 0, 512, 512);
    const d = imgData.data;
    const emData = ectx.createImageData(512, 512);
    const ed = emData.data;

    // Sample uniform skin background RGB from 4 clean margin corners inside the drawn face rect
    const samplePts = [
      [drawX + 4, drawY + 4],
      [drawX + drawW - 5, drawY + 4],
      [drawX + 4, Math.min(507, drawY + drawH - 24)],
      [drawX + drawW - 5, Math.min(507, drawY + drawH - 24)]
    ];
    let bgR = 0, bgG = 0, bgB = 0;
    for (let i = 0; i < samplePts.length; i++) {
      const pIdx = (samplePts[i][1] * 512 + samplePts[i][0]) * 4;
      bgR += d[pIdx];
      bgG += d[pIdx + 1];
      bgB += d[pIdx + 2];
    }
    bgR /= samplePts.length;
    bgG /= samplePts.length;
    bgB /= samplePts.length;

    const halfW = drawW * 0.5;
    const halfH = drawH * 0.5;
    const midX = drawX + halfW;
    const midY = drawY + halfH;
    const eyeBandTop = drawY + drawH * 0.34;
    const eyeBandBot = drawY + drawH * 0.54;
    const drawRight = drawX + drawW;
    const drawBot = Math.min(512, drawY + drawH);
    let emissiveCount = 0;

    for (let y = 0; y < 512; y++) {
      const inY = y >= drawY && y < drawBot;
      const inEyeY = y >= eyeBandTop && y <= eyeBandBot;
      const ny = (y - midY) / halfH;
      for (let x = 0; x < 512; x++) {
        const idx = (y * 512 + x) * 4;
        if (!inY || x < drawX || x >= drawRight) {
          d[idx + 3] = 0;
          ed[idx] = 0; ed[idx + 1] = 0; ed[idx + 2] = 0; ed[idx + 3] = 255;
          continue;
        }
        const r = d[idx];
        const g = d[idx + 1];
        const b = d[idx + 2];
        const dist = Math.hypot(r - bgR, g - bgG, b - bgB);
        let alpha;
        if (dist <= 12) {
          alpha = 0;
        } else if (dist < 34) {
          alpha = Math.round(255 * ((dist - 12) / 22));
        } else {
          alpha = 255;
        }

        // Gentle elliptical border feather on outer 12% so zero rectangular edge can ever appear
        if (alpha > 0) {
          const nx = (x - midX) / halfW;
          const rad = Math.hypot(nx, ny);
          if (rad > 0.88) {
            const ef = Math.max(0, (1.0 - rad) / 0.12);
            alpha = Math.round(alpha * ef);
          }
        }
        d[idx + 3] = alpha;

        // Subtle royal crimson glint strictly on ruby-red iris pixels (never skin shadows or open mouth!)
        if (
          state !== 'hurt' &&
          inEyeY &&
          alpha > 140 &&
          r > 110 &&
          (r - g) > 65 &&
          (r - b) > 60 &&
          g < 85 &&
          (g - b) < 16
        ) {
          ed[idx] = Math.min(255, Math.round(r * 1.15));
          ed[idx + 1] = Math.round(g * 0.42);
          ed[idx + 2] = Math.round(b * 0.42);
          ed[idx + 3] = 255;
          emissiveCount++;
        } else {
          ed[idx] = 0; ed[idx + 1] = 0; ed[idx + 2] = 0; ed[idx + 3] = 255;
        }
      }
    }

    ctx.putImageData(imgData, 0, 0);
    ectx.putImageData(emData, 0, 0);

    // Form 2 shirtless Gilgamesh: crisp subtle vertical crimson Babylonian markings on forehead & cheeks!
    if (isForm2) {
      ctx.save();
      ctx.globalAlpha = 0.92;
      ctx.fillStyle = '#c81e24';
      const cx = 256;
      // Forehead vertical diamond-taper mark cleanly below hair.obj widow's peak
      ctx.beginPath();
      ctx.moveTo(cx - 5.5, 148);
      ctx.lineTo(cx + 5.5, 148);
      ctx.lineTo(cx, 194);
      ctx.closePath();
      ctx.fill();
      // Twin tapered vertical crimson streaks beneath each eye
      [-1, 1].forEach((s) => {
        ctx.beginPath();
        ctx.moveTo(cx + s * 72 - 5.2, 278);
        ctx.lineTo(cx + s * 72 + 5.2, 278);
        ctx.lineTo(cx + s * 76, 356);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(cx + s * 102 - 3.8, 272);
        ctx.lineTo(cx + s * 102 + 3.8, 272);
        ctx.lineTo(cx + s * 106, 330);
        ctx.closePath();
        ctx.fill();
      });
      ctx.restore();
    }

    const map = this.setSRGB(new THREE.CanvasTexture(c));
    const hasGlow = emissiveCount > 20 && state !== 'hurt';
    const emissiveMap = hasGlow ? this.setSRGB(new THREE.CanvasTexture(e)) : null;
    const emissiveIntensity = hasGlow ? (isForm2 ? 0.68 : 0.48) + (state === 'attack' ? 0.18 : 0) : 0;
    return { map, emissiveMap, emissiveIntensity };
  }

  // --- 3. GILGAMESH 512x512 TRANSPARENT 4-EXPRESSION FACE OVERLAY (Form 1 Armor & Form 2 Markings) ---
  createGilgameshFaceOverlay(formIndex = 0, state = 'idle') {
    const isForm2 = formIndex >= 1;
    const imgKey = (isForm2 && state === 'idle') ? 'win' : state;
    const img = this.gilFaceImages && this.gilFaceImages[imgKey];
    if (img && img.complete && img.naturalWidth > 0) {
      return this.createGilgameshIllustratedFaceOverlay(img, isForm2, state);
    }
    return this.createCurvedFaceOverlay((ctx, ectx) => {
      const cx = 256;
      const eyeDx = 148;
      const ey = 254;

      // Forehead left 100% transparent so real Roblox `hair.obj` & `head.obj` (#e6b993) frame his hairline seamlessly!

      // Eyebrows (refined low calm aristocratic brow harmonized with #e6b993 skin!)
      ctx.fillStyle = isForm2 ? '#7c5310' : '#7a502f';
      ctx.strokeStyle = '#180c06';
      ctx.lineWidth = isForm2 ? 4 : 2.0;
      [-1, 1].forEach((s) => {
        ctx.beginPath();
        if (state === 'hurt') {
          ctx.moveTo(cx + s * 36, 202);
          ctx.lineTo(cx + s * 214, 228);
          ctx.lineTo(cx + s * 212, 240);
          ctx.lineTo(cx + s * 34, 216);
        } else if (state === 'attack') {
          ctx.moveTo(cx + s * 24, 240);
          ctx.lineTo(cx + s * 220, 188);
          ctx.lineTo(cx + s * 224, 204);
          ctx.lineTo(cx + s * 28, 254);
        } else if (state === 'win') {
          const cock = s === 1 ? -16 : 4;
          ctx.moveTo(cx + s * 34, 218 + cock * 0.4);
          ctx.lineTo(cx + s * 216, 192 + cock);
          ctx.lineTo(cx + s * 218, 206 + cock);
          ctx.lineTo(cx + s * 38, 230 + cock * 0.4);
        } else if (!isForm2) {
          ctx.moveTo(cx + s * 34, 226);
          ctx.lineTo(cx + s * 216, 208);
          ctx.lineTo(cx + s * 220, 218);
          ctx.lineTo(cx + s * 38, 236);
        } else {
          ctx.moveTo(cx + s * 30, 220);
          ctx.lineTo(cx + s * 222, 184);
          ctx.lineTo(cx + s * 226, 200);
          ctx.lineTo(cx + s * 34, 234);
        }
        ctx.closePath();
        ctx.fill();
        if (isForm2 || state === 'attack') ctx.stroke();
      });

      // Sharp Aristocratic Crimson Eyes (1:1 match to close-up reference!)
      let emIntensity = 0;
      if (state === 'hurt') {
        this.drawHurtWinceEyes(ctx, cx, eyeDx, ey, '#24140e', 10);
      } else {
        const fierce = state === 'attack' || isForm2;
        [-1, 1].forEach((s) => {
          const ex = cx + s * eyeDx;
          // Soft warm brown inner-brow socket shading harmonized with #e6b993 skin
          const sg = ctx.createRadialGradient(ex - s * 18, ey - 10, 10, ex - s * 10, ey - 8, 86);
          sg.addColorStop(0, 'rgba(118, 68, 38, 0.42)');
          sg.addColorStop(0.65, 'rgba(118, 68, 38, 0.16)');
          sg.addColorStop(1, 'rgba(118, 68, 38, 0)');
          ctx.fillStyle = sg;
          ctx.fillRect(ex - 96, ey - 66, 192, 104);

          // Crisp wider sharp almond sclera
          ctx.fillStyle = '#fcf7f4';
          ctx.beginPath();
          if (fierce) {
            ctx.moveTo(ex - s * 72, ey - 4);
            ctx.lineTo(ex + s * 82, ey - 26);
            ctx.lineTo(ex + s * 70, ey + 26);
            ctx.lineTo(ex - s * 62, ey + 22);
          } else {
            ctx.moveTo(ex - s * 72, ey - 2);
            ctx.lineTo(ex + s * 78, ey - 11);
            ctx.lineTo(ex + s * 66, ey + 21);
            ctx.lineTo(ex - s * 58, ey + 20);
          }
          ctx.closePath();
          ctx.fill();

          // Deep Ruby-Crimson Iris + Pupil + Pinpoint Catchlight
          const ir = fierce ? 26 : 23;
          ctx.fillStyle = isForm2 ? '#991b1b' : '#7c1418';
          ctx.beginPath(); ctx.arc(ex, ey + 5, ir, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = isForm2 ? '#ef4444' : '#c41f25';
          ctx.beginPath(); ctx.arc(ex, ey + 7, ir * 0.62, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#0c0606';
          if (isForm2 || state === 'attack') {
            ctx.fillRect(ex - 4, ey - 12, 8, 32);
          } else {
            ctx.beginPath(); ctx.arc(ex, ey + 5, 8.5, 0, Math.PI * 2); ctx.fill();
          }
          ctx.fillStyle = '#ffffff';
          ctx.beginPath(); ctx.arc(ex - s * 10, ey - 3, 5.0, 0, Math.PI * 2); ctx.fill();

          // Heavy cold aristocratic dark upper lash line hooding top of iris
          ctx.fillStyle = '#1c0f0a';
          ctx.beginPath();
          if (fierce) {
            ctx.moveTo(ex - s * 78, ey - 8);
            ctx.lineTo(ex + s * 88, ey - 32);
            ctx.lineTo(ex + s * 84, ey - 14);
            ctx.lineTo(ex - s * 72, ey + 4);
          } else {
            ctx.moveTo(ex - s * 76, ey - 8);
            ctx.lineTo(ex + s * 82, ey - 17);
            ctx.lineTo(ex + s * 78, ey + 3);
            ctx.lineTo(ex - s * 68, ey + 3);
          }
          ctx.closePath();
          ctx.fill();

          // Subtle fine lower lid line framing bottom of eye
          ctx.strokeStyle = 'rgba(72, 38, 22, 0.58)';
          ctx.lineWidth = 3.6;
          ctx.beginPath();
          ctx.moveTo(ex - s * 56, ey + 21);
          ctx.lineTo(ex + s * 64, ey + 21);
          ctx.stroke();

          // Controlled crimson emissive glow for UnrealBloomPass
          const eg = ectx.createRadialGradient(ex, ey + 5, 3, ex, ey + 5, isForm2 ? 44 : 32);
          eg.addColorStop(0, '#ff8080');
          eg.addColorStop(0.45, '#ef4444');
          eg.addColorStop(0.85, '#991b1b');
          eg.addColorStop(1, '#000000');
          ectx.fillStyle = eg;
          ectx.beginPath(); ectx.ellipse(ex, ey + 5, isForm2 ? 44 : 34, isForm2 ? 26 : 19, 0, 0, Math.PI * 2); ectx.fill();
        });
        emIntensity = (isForm2 ? 1.55 : 1.25) + (state === 'attack' ? 0.30 : 0);
      }

      // Vertical Crimson Babylonian Face Markings (Form 2!)
      if (isForm2) {
        ctx.fillStyle = '#dc2626';
        ctx.beginPath();
        ctx.moveTo(cx - 10, 128); ctx.lineTo(cx + 10, 128); ctx.lineTo(cx, 192); ctx.closePath();
        ctx.fill();
        [-1, 1].forEach((s) => {
          const ex = cx + s * eyeDx;
          ctx.beginPath();
          ctx.moveTo(ex + s * 10 - 8, 294); ctx.lineTo(ex + s * 10 + 8, 294); ctx.lineTo(ex + s * 16, 396); ctx.closePath();
          ctx.fill();
          ctx.beginPath();
          ctx.moveTo(ex + s * 58 - 6, 290); ctx.lineTo(ex + s * 58 + 6, 290); ctx.lineTo(ex + s * 64, 366); ctx.closePath();
          ctx.fill();
        });
      }

      // Exact slender warm-brown tapered nose bridge harmonized with #e6b993 skin!
      const ng = ctx.createLinearGradient(cx, 304, cx, 362);
      ng.addColorStop(0, 'rgba(112, 64, 36, 0.0)');
      ng.addColorStop(0.55, 'rgba(104, 58, 32, 0.52)');
      ng.addColorStop(1, 'rgba(92, 48, 26, 0.64)');
      ctx.fillStyle = ng;
      ctx.beginPath();
      ctx.moveTo(cx - 3.5, 304); ctx.lineTo(cx + 3.5, 304); ctx.lineTo(cx + 6.5, 360); ctx.lineTo(cx - 5.5, 362); ctx.closePath();
      ctx.fill();

      // Mouth per expression
      if (state === 'attack') {
        this.drawAttackMouth(ctx, cx, 408, 68, 44, false);
      } else if (state === 'hurt') {
        this.drawHurtMouth(ctx, cx, 408, 56);
      } else if (state === 'win' || isForm2) {
        // Arrogant King smirk!
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#240f08';
        ctx.lineWidth = 6.5;
        ctx.beginPath();
        ctx.moveTo(cx - 68, 404);
        ctx.quadraticCurveTo(cx + 6, 410, cx + 82, 382);
        ctx.quadraticCurveTo(cx + 14, 440, cx - 68, 404);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else {
        // Form 1 poised twin-dash aristocratic mouth + subtle lower-lip shadow
        ctx.strokeStyle = '#683b24';
        ctx.lineWidth = 6.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(cx - 56, 406); ctx.lineTo(cx - 12, 406);
        ctx.moveTo(cx + 12, 406); ctx.lineTo(cx + 56, 406);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(102, 56, 32, 0.68)';
        ctx.lineWidth = 6.8;
        ctx.beginPath();
        ctx.moveTo(cx - 18, 428); ctx.lineTo(cx + 18, 428);
        ctx.stroke();
      }

      return emIntensity;
    });
  }

  // --- 4. SUNG JIN-WOO 512x512 TRANSPARENT 4-EXPRESSION FACE OVERLAY (All 7 ABA Stages!) ---
  // Preload all 4 studio-anime 1024x1024 illustrated Sung Jin-Woo face textures (f1_idle/f2_idle/attack/hurt)
  loadJinWooFaceImages() {
    if (this.sjFaceLoadPromise) return this.sjFaceLoadPromise;
    if (typeof Image === 'undefined') {
      this.sjFaceLoadPromise = Promise.resolve(this.sjFaceImages);
      return this.sjFaceLoadPromise;
    }
    const keys = ['f1_idle', 'f2_idle', 'attack', 'hurt'];
    const baseDir = 'assets/textures/jinwoo/';
    this.sjFaceLoadPromise = Promise.all(
      keys.map((key) => new Promise((resolve) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
          this.sjFaceImages[key] = img;
          resolve(img);
        };
        img.onerror = () => resolve(null);
        img.src = `${baseDir}face_${key}.jpg`;
      }))
    ).then(() => {
      this.sjFaceImagesReady = true;
      Object.keys(this.faceCache).forEach((k) => {
        if (k.startsWith('jinwoo_')) delete this.faceCache[k];
      });
      this.liveJinWooVisuals.forEach((v) => {
        if (!v || !v.extra || !v.extra.faceDecalMesh) return;
        v._faceCacheKey = '';
        this.setFaceExpression(v, v.faceState || 'idle');
        if (v.extra.faceDecalMesh.material) v.extra.faceDecalMesh.material.needsUpdate = true;
      });
      this.liveJinWooVisuals.clear();
      if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
        window.dispatchEvent(new CustomEvent('anime-assets-ready', { detail: { charId: 'jinwoo', source: 'face-images' } }));
      }
      return this.sjFaceImages;
    });
    this.pendingAssetPromises.push(this.sjFaceLoadPromise);
    return this.sjFaceLoadPromise;
  }

  // Seamless 4-corner skin-key composite of illustrated Sung Jin-Woo anime face JPG onto 512x512 curved overlay
  createJinWooIllustratedFaceOverlay(img, tier = 'antkiller', state = 'idle') {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 512;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 512, 512);

    const e = document.createElement('canvas');
    e.width = 512;
    e.height = 512;
    const ectx = e.getContext('2d');
    ectx.fillStyle = '#000000';
    ectx.fillRect(0, 0, 512, 512);

    // Exact 1:1 physical aspect ratio on curved cylinder (0.54 / 0.8011 = 0.674 -> 345x512)
    const drawH = 512;
    const drawW = 345;
    const drawX = Math.round((512 - drawW) * 0.5);
    const drawY = 14;
    ctx.drawImage(img, drawX, drawY, drawW, drawH);

    const imgData = ctx.getImageData(0, 0, 512, 512);
    const d = imgData.data;
    const emData = ectx.createImageData(512, 512);
    const ed = emData.data;

    // 4-corner uniform #f0c097 skin background sampling
    const samplePts = [
      [drawX + 4, drawY + 4],
      [drawX + drawW - 5, drawY + 4],
      [drawX + 4, Math.min(507, drawY + drawH - 20)],
      [drawX + drawW - 5, Math.min(507, drawY + drawH - 20)]
    ];
    let bgR = 0, bgG = 0, bgB = 0;
    for (let i = 0; i < samplePts.length; i++) {
      const pIdx = (samplePts[i][1] * 512 + samplePts[i][0]) * 4;
      bgR += d[pIdx];
      bgG += d[pIdx + 1];
      bgB += d[pIdx + 2];
    }
    bgR /= samplePts.length;
    bgG /= samplePts.length;
    bgB /= samplePts.length;

    const halfW = drawW * 0.5;
    const halfH = drawH * 0.5;
    const midX = drawX + halfW;
    const midY = drawY + halfH;
    const eyeBandTop = drawY + drawH * 0.34;
    const eyeBandBot = drawY + drawH * 0.56;
    const drawRight = drawX + drawW;
    const drawBot = Math.min(512, drawY + drawH);
    const isMonarchGlow = (tier === 'monarch' || state === 'attack');
    let emissiveCount = 0;

    for (let y = 0; y < 512; y++) {
      const inY = y >= drawY && y < drawBot;
      const inEyeY = y >= eyeBandTop && y <= eyeBandBot;
      const ny = (y - midY) / halfH;
      for (let x = 0; x < 512; x++) {
        const idx = (y * 512 + x) * 4;
        if (!inY || x < drawX || x >= drawRight) {
          d[idx + 3] = 0;
          ed[idx] = 0; ed[idx + 1] = 0; ed[idx + 2] = 0; ed[idx + 3] = 255;
          continue;
        }
        const r = d[idx], g = d[idx + 1], b = d[idx + 2];
        const dist = Math.hypot(r - bgR, g - bgG, b - bgB);
        let alpha;
        if (dist <= 12) alpha = 0;
        else if (dist < 34) alpha = Math.round(255 * ((dist - 12) / 22));
        else alpha = 255;

        // Outer 12% elliptical feather so ZERO rectangular sticker edge can ever appear
        if (alpha > 0) {
          const nx = (x - midX) / halfW;
          const rad = Math.hypot(nx, ny);
          if (rad > 0.88) {
            const ef = Math.max(0, (1.0 - rad) / 0.12);
            alpha = Math.round(alpha * ef);
          }
        }
        d[idx + 3] = alpha;

        // Vivid violet/lavender eye emissive mask for Form 1 Monarch & attack; subtle icy glint for Form 0 idle!
        let glowHit = false;
        if (state !== 'hurt' && inEyeY && alpha > 110) {
          if (isMonarchGlow && b > 110 && r > 85 && (b - g) > 22) {
            ed[idx]     = Math.min(255, Math.round(r * 1.15 + 35));
            ed[idx + 1] = Math.min(255, Math.round(g * 0.82 + 20));
            ed[idx + 2] = Math.min(255, Math.round(b * 1.20 + 40));
            ed[idx + 3] = 255;
            glowHit = true;
            emissiveCount++;
          } else if (!isMonarchGlow && b > 120 && (b - r) > 15 && g > 95) {
            ed[idx] = 147; ed[idx + 1] = 197; ed[idx + 2] = 253; ed[idx + 3] = 255;
            glowHit = true;
            emissiveCount++;
          }
        }
        if (!glowHit) {
          ed[idx] = 0; ed[idx + 1] = 0; ed[idx + 2] = 0; ed[idx + 3] = 255;
        }
      }
    }

    ctx.putImageData(imgData, 0, 0);
    ectx.putImageData(emData, 0, 0);

    const map = this.setSRGB(new THREE.CanvasTexture(c));
    const hasGlow = emissiveCount > 12 && state !== 'hurt';
    const emissiveMap = hasGlow ? this.setSRGB(new THREE.CanvasTexture(e)) : null;
    const emissiveIntensity = hasGlow ? (isMonarchGlow ? 1.55 : 0.35) : 0;
    return { map, emissiveMap, emissiveIntensity };
  }

  // Tiers: 'antkiller' (Form 0 Arc Kiáº¿n: cold narrow steel-lavender/pale-blue half-lidded eyes),
  //        'monarch' (Form 1 Shadow Monarch: intense glowing neon-violet/white eyes + chin armor shadow),
  //        'helmet' (Form 2 Shadow Monarch MÅ© GiÃ¡p: blazing violet-white visor eyes + brow slashes + nose-guard lines!)
  createJinWooFaceOverlay(tier = 'antkiller', state = 'idle') {
    const faceTier = (tier === 'antkiller' || tier === 'monarch' || tier === 'helmet')
      ? tier
      : (tier ? 'monarch' : 'antkiller');

    if (faceTier !== 'helmet' && this.sjFaceImages) {
      const imgKey = state === 'attack'
        ? 'attack'
        : (state === 'hurt' ? 'hurt' : (faceTier === 'monarch' ? 'f2_idle' : 'f1_idle'));
      const img = this.sjFaceImages[imgKey];
      if (img && img.complete && img.naturalWidth > 0) {
        return this.createJinWooIllustratedFaceOverlay(img, faceTier, state);
      }
    }

    return this.createCurvedFaceOverlay((ctx, ectx) => {
      const cx = 256;
      const eyeDx = 142;
      const ey = 258;

      // === FORM 2: HORNED SHADOW MONARCH HELMET VISOR FACEPLATE ===
      if (faceTier === 'helmet') {
        // Deep abyssal obsidian faceplate backing
        ctx.fillStyle = '#05040a';
        ctx.fillRect(cx - 380, 0, 760, 512);

        const drawHelmLine = (g, col, lw, pts) => {
          g.strokeStyle = col;
          g.lineWidth = lw;
          g.lineCap = 'round';
          g.lineJoin = 'round';
          g.beginPath();
          pts.forEach((p, i) => { if (i === 0) g.moveTo(p[0], p[1]); else g.lineTo(p[0], p[1]); });
          g.stroke();
        };
        const glowPath = (pts, w = 8) => {
          drawHelmLine(ctx, 'rgba(139, 92, 246, 0.52)', w * 2.2, pts);
          drawHelmLine(ctx, '#c084fc', w * 1.15, pts);
          drawHelmLine(ctx, '#faf5ff', Math.max(2.5, w * 0.48), pts);
          drawHelmLine(ectx, '#9333ea', w * 1.9, pts);
          drawHelmLine(ectx, '#e9d5ff', w * 0.9, pts);
          drawHelmLine(ectx, '#ffffff', Math.max(2.2, w * 0.42), pts);
        };

        // 1. Sharp glowing angled brow slashes right above the slanted visor eyes!
        const browTilt = state === 'attack' ? 16 : (state === 'hurt' ? -8 : 0);
        [-1, 1].forEach((s) => {
          glowPath([
            [cx + s * 46, 206 + browTilt * 0.5],
            [cx + s * 124, 174 - browTilt * 0.3],
            [cx + s * 198, 152 - browTilt * 0.6]
          ], 7.5);
        });

        // 2. Iconic twin vertical glowing nose-guard lines & sweeping cheek/jaw armor lines!
        [-1, 1].forEach((s) => {
          glowPath([
            [cx + s * 22, 248],
            [cx + s * 24, 412]
          ], 5.5);
          glowPath([
            [cx + s * 24, 304],
            [cx + s * 88, 336],
            [cx + s * 142, 420]
          ], 6.0);
          glowPath([
            [cx + s * 212, 286],
            [cx + s * 144, 326],
            [cx + s * 108, 434]
          ], 6.5);
        });
        // Chin guard horizontal glowing rim
        glowPath([[cx - 92, 446], [cx, 462], [cx + 92, 446]], 6.0);

        // 3. Blazing slanted almond violet-white visor eyes!
        [-1, 1].forEach((s) => {
          const ex = cx + s * 128;
          const vey = ey - 6;
          const drawVisor = (g, col) => {
            g.fillStyle = col;
            g.beginPath();
            if (state === 'hurt') {
              g.moveTo(ex - s * 54, vey + 10);
              g.quadraticCurveTo(ex + s * 4, vey - 6, ex + s * 66, vey - 10);
              g.quadraticCurveTo(ex + s * 10, vey + 14, ex - s * 54, vey + 10);
            } else if (state === 'attack') {
              g.moveTo(ex - s * 64, vey + 14);
              g.quadraticCurveTo(ex + s * 10, vey - 22, ex + s * 84, vey - 30);
              g.quadraticCurveTo(ex + s * 24, vey + 28, ex - s * 64, vey + 14);
            } else if (state === 'win') {
              g.moveTo(ex - s * 60, vey + 10);
              g.quadraticCurveTo(ex + s * 8, vey - 14, ex + s * 78, vey - 20);
              g.quadraticCurveTo(ex + s * 20, vey + 16, ex - s * 60, vey + 10);
            } else {
              g.moveTo(ex - s * 62, vey + 12);
              g.quadraticCurveTo(ex + s * 10, vey - 18, ex + s * 80, vey - 24);
              g.quadraticCurveTo(ex + s * 22, vey + 22, ex - s * 62, vey + 12);
            }
            g.closePath();
            g.fill();
          };

          const ag = ctx.createRadialGradient(ex + s * 8, vey, 8, ex + s * 8, vey, 102);
          ag.addColorStop(0, 'rgba(255, 255, 255, 0.96)');
          ag.addColorStop(0.38, 'rgba(216, 180, 254, 0.80)');
          ag.addColorStop(0.72, 'rgba(139, 92, 246, 0.45)');
          ag.addColorStop(1, 'rgba(139, 92, 246, 0)');
          ctx.fillStyle = ag;
          ctx.fillRect(ex - 104, vey - 104, 208, 208);
          drawVisor(ctx, '#ffffff');

          const eg = ectx.createRadialGradient(ex + s * 8, vey, 6, ex + s * 8, vey, 88);
          eg.addColorStop(0, '#ffffff');
          eg.addColorStop(0.38, '#f3e8ff');
          eg.addColorStop(0.74, '#a855f7');
          eg.addColorStop(1, '#000000');
          ectx.fillStyle = eg;
          ectx.beginPath(); ectx.ellipse(ex + s * 8, vey, 90, 44, -s * 0.22, 0, Math.PI * 2); ectx.fill();
          drawVisor(ectx, '#ffffff');
        });
        return state === 'hurt' ? 1.25 : (state === 'attack' ? 2.25 : 1.95);
      }

      // === FORM 0 (ARC KIáº¾N) & FORM 1 (SHADOW MONARCH UNHELMETED) ===
      const isMonarch = faceTier === 'monarch';

      // 1. Dark cast shadow beneath sleek pitch-black bangs across forehead & upper eyes
      const bangShadow = ctx.createLinearGradient(0, 74, 0, 250);
      bangShadow.addColorStop(0, 'rgba(8, 7, 14, 0.56)');
      bangShadow.addColorStop(0.58, 'rgba(14, 11, 22, 0.24)');
      bangShadow.addColorStop(1, 'rgba(14, 11, 22, 0)');
      ctx.fillStyle = bangShadow;
      ctx.fillRect(cx - 380, 74, 760, 176);

      // Pitch-black upper hairline cap hidden cleanly beneath flat-sheet crown
      ctx.fillStyle = '#06060a';
      ctx.fillRect(cx - 380, 0, 760, 92);

      // Form 1 Shadow Monarch: subtle dark jaw/chin cast shadow where jagged obsidian collar cradles chin!
      if (isMonarch) {
        const chinShadow = ctx.createLinearGradient(0, 434, 0, 512);
        chinShadow.addColorStop(0, 'rgba(12, 8, 22, 0)');
        chinShadow.addColorStop(0.65, 'rgba(12, 8, 22, 0.36)');
        chinShadow.addColorStop(1, 'rgba(6, 5, 12, 0.72)');
        ctx.fillStyle = chinShadow;
        ctx.fillRect(cx - 380, 434, 760, 78);
      }

      // 2. Sharp cold dark-charcoal eyebrows
      ctx.fillStyle = '#141016';
      [-1, 1].forEach((s) => {
        ctx.beginPath();
        if (state === 'hurt') {
          ctx.moveTo(cx + s * 36, 204);
          ctx.lineTo(cx + s * 208, 230);
          ctx.lineTo(cx + s * 206, 242);
          ctx.lineTo(cx + s * 34, 216);
        } else if (state === 'attack') {
          ctx.moveTo(cx + s * 22, 238);
          ctx.lineTo(cx + s * 214, 194);
          ctx.lineTo(cx + s * 218, 209);
          ctx.lineTo(cx + s * 26, 251);
        } else if (state === 'win') {
          const lift = s === 1 ? -12 : 2;
          ctx.moveTo(cx + s * 34, 220 + lift * 0.4);
          ctx.lineTo(cx + s * 210, 200 + lift);
          ctx.lineTo(cx + s * 212, 212 + lift);
          ctx.lineTo(cx + s * 38, 232 + lift * 0.4);
        } else {
          ctx.moveTo(cx + s * 34, 224);
          ctx.lineTo(cx + s * 212, 208);
          ctx.lineTo(cx + s * 216, 220);
          ctx.lineTo(cx + s * 38, 236);
        }
        ctx.closePath();
        ctx.fill();
      });

      // 3. Form-Accurate Anime Eyes (Form 0: Cold Steel-Lavender/Pale-Blue | Form 1: Blazing Neon-Violet/White!)
      let emIntensity = 0;
      if (state === 'hurt') {
        this.drawHurtWinceEyes(ctx, cx, eyeDx, ey, '#0e0a14', 10);
        if (isMonarch) {
          [-1, 1].forEach((s) => {
            const ex = cx + s * eyeDx;
            const eg = ectx.createRadialGradient(ex, ey + 2, 2, ex, ey + 2, 26);
            eg.addColorStop(0, '#c084fc');
            eg.addColorStop(1, '#000000');
            ectx.fillStyle = eg;
            ectx.beginPath(); ectx.ellipse(ex, ey + 2, 24, 9, 0, 0, Math.PI * 2); ectx.fill();
          });
          emIntensity = 0.6;
        }
      } else if (!isMonarch) {
        // FORM 0 (ARC KIáº¾N): Exact cold narrow half-lidded steel-lavender / pale-blue eyes shadowed by heavy lashes!
        [-1, 1].forEach((s) => {
          const ex = cx + s * eyeDx;
          const openH = state === 'attack' ? 23 : (state === 'win' ? 15 : 18);

          // Subtle cool-brown upper socket shadow under bangs
          const sg = ctx.createRadialGradient(ex - s * 10, ey - 8, 8, ex, ey - 4, 82);
          sg.addColorStop(0, 'rgba(68, 42, 30, 0.38)');
          sg.addColorStop(1, 'rgba(68, 42, 30, 0)');
          ctx.fillStyle = sg;
          ctx.fillRect(ex - 90, ey - 58, 180, 92);

          // Crisp narrow almond sclera
          ctx.fillStyle = '#f4f6fb';
          ctx.beginPath();
          ctx.moveTo(ex - s * 70, ey + 2);
          ctx.lineTo(ex + s * 78, ey - 14);
          ctx.lineTo(ex + s * 64, ey + openH);
          ctx.lineTo(ex - s * 56, ey + openH);
          ctx.closePath();
          ctx.fill();

          // Cold steel-lavender / pale ice-blue iris (1:1 match to Ant Killer close-up!)
          const ig = ctx.createRadialGradient(ex, ey + 6, 2, ex, ey + 3, 27);
          ig.addColorStop(0.0, '#dbeafe');
          ig.addColorStop(0.36, '#a5b4fc');
          ig.addColorStop(0.72, '#64748b');
          ig.addColorStop(1.0, '#1e293b');
          ctx.fillStyle = ig;
          ctx.beginPath(); ctx.arc(ex, ey + 3, 25, 0, Math.PI * 2); ctx.fill();

          ctx.fillStyle = '#090b12';
          ctx.beginPath(); ctx.arc(ex, ey + 3, 9.5, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.beginPath(); ctx.arc(ex - s * 9, ey - 4, 5.2, 0, Math.PI * 2); ctx.fill();

          // Heavy sharp pitch-black upper lash line hooding upper iris
          ctx.fillStyle = '#07070b';
          ctx.beginPath();
          ctx.moveTo(ex - s * 76, ey - 3);
          ctx.lineTo(ex + s * 84, ey - 20);
          ctx.lineTo(ex + s * 78, ey - 3);
          ctx.lineTo(ex - s * 68, ey + 7);
          ctx.closePath();
          ctx.fill();

          // Crisp fine lower lid line
          ctx.strokeStyle = 'rgba(38, 28, 34, 0.62)';
          ctx.lineWidth = 4.0;
          ctx.beginPath();
          ctx.moveTo(ex - s * 54, ey + openH + 1);
          ctx.lineTo(ex + s * 60, ey + openH + 1);
          ctx.stroke();
        });
      } else {
        // FORM 1 (SHADOW MONARCH): Intense blazing neon-violet / white glowing eyes blooming crisply!
        const boost = state === 'attack';
        [-1, 1].forEach((s) => {
          const ex = cx + s * eyeDx;
          const auraR = boost ? 102 : 88;
          const auraG = ctx.createRadialGradient(ex, ey + 2, 8, ex, ey + 2, auraR);
          auraG.addColorStop(0, boost ? 'rgba(255, 255, 255, 0.96)' : 'rgba(245, 232, 255, 0.88)');
          auraG.addColorStop(0.42, boost ? 'rgba(168, 85, 247, 0.76)' : 'rgba(168, 85, 247, 0.58)');
          auraG.addColorStop(1, 'rgba(168, 85, 247, 0)');
          ctx.fillStyle = auraG;
          ctx.fillRect(ex - auraR - 4, ey - auraR, auraR * 2 + 8, auraR * 2 + 8);

          const openH = state === 'attack' ? 23 : (state === 'win' ? 15 : 18);
          ctx.fillStyle = '#faf5ff';
          ctx.beginPath();
          ctx.moveTo(ex - s * 72, ey + 2);
          ctx.lineTo(ex + s * 80, ey - 15);
          ctx.lineTo(ex + s * 66, ey + openH);
          ctx.lineTo(ex - s * 58, ey + openH);
          ctx.closePath();
          ctx.fill();

          const irisG = ctx.createRadialGradient(ex, ey + 3, 4, ex, ey + 3, 30);
          irisG.addColorStop(0.0, '#ffffff');
          irisG.addColorStop(0.42, '#f5d0fe');
          irisG.addColorStop(0.70, '#c084fc');
          irisG.addColorStop(0.92, '#7e22ce');
          irisG.addColorStop(1.0, 'rgba(107, 33, 168, 0.15)');
          ctx.fillStyle = irisG;
          ctx.beginPath(); ctx.arc(ex, ey + 3, 30, 0, Math.PI * 2); ctx.fill();

          // Horizontal white-violet Monarch light flare across eye
          const flareW = boost ? 82 : 66;
          const flareG = ctx.createLinearGradient(ex - flareW, ey + 3, ex + flareW, ey + 3);
          flareG.addColorStop(0, 'rgba(192, 132, 252, 0)');
          flareG.addColorStop(0.26, 'rgba(233, 213, 255, 0.94)');
          flareG.addColorStop(0.5, '#ffffff');
          flareG.addColorStop(0.74, 'rgba(233, 213, 255, 0.94)');
          flareG.addColorStop(1, 'rgba(192, 132, 252, 0)');
          ctx.fillStyle = flareG;
          ctx.fillRect(ex - flareW, ey - 4, flareW * 2, 14);

          ctx.fillStyle = '#07060c';
          ctx.beginPath();
          ctx.moveTo(ex - s * 78, ey - 3);
          ctx.lineTo(ex + s * 86, ey - 21);
          ctx.lineTo(ex + s * 80, ey - 4);
          ctx.lineTo(ex - s * 70, ey + 7);
          ctx.closePath();
          ctx.fill();

          ctx.strokeStyle = 'rgba(72, 46, 86, 0.62)';
          ctx.lineWidth = 4.2;
          ctx.beginPath();
          ctx.moveTo(ex - s * 56, ey + openH + 1);
          ctx.lineTo(ex + s * 62, ey + openH + 1);
          ctx.stroke();

          // Blazing emissiveMap for UnrealBloomPass
          const eg = ectx.createRadialGradient(ex, ey + 3, 5, ex, ey + 3, boost ? 82 : 68);
          eg.addColorStop(0.0, '#ffffff');
          eg.addColorStop(0.32, '#f5d0fe');
          eg.addColorStop(0.62, '#c084fc');
          eg.addColorStop(0.86, '#7c3aed');
          eg.addColorStop(1.0, '#000000');
          ectx.fillStyle = eg;
          ectx.beginPath(); ectx.ellipse(ex, ey + 3, boost ? 82 : 68, boost ? 34 : 26, 0, 0, Math.PI * 2); ectx.fill();
        });
        emIntensity = state === 'attack' ? 1.95 : 1.65;
      }

      // 4. Clean slender vertical center nose bridge shadow
      const ng = ctx.createLinearGradient(cx, 302, cx, 366);
      ng.addColorStop(0, 'rgba(108, 64, 38, 0.08)');
      ng.addColorStop(0.40, 'rgba(100, 58, 34, 0.70)');
      ng.addColorStop(0.85, 'rgba(92, 52, 30, 0.78)');
      ng.addColorStop(1, 'rgba(92, 52, 30, 0.12)');
      ctx.fillStyle = ng;
      ctx.beginPath();
      ctx.moveTo(cx - 4.5, 302); ctx.lineTo(cx + 4.5, 302); ctx.lineTo(cx + 6.5, 364); ctx.lineTo(cx - 6.5, 364); ctx.closePath();
      ctx.fill();

      // 5. Stoic / Expressive Mouths across all 4 states
      if (state === 'attack') {
        this.drawAttackMouth(ctx, cx, 408, 64, 36, true);
      } else if (state === 'hurt') {
        this.drawHurtMouth(ctx, cx, 408, 52);
      } else if (state === 'win') {
        ctx.strokeStyle = '#3b2114';
        ctx.lineWidth = 6.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(cx - 48, 412);
        ctx.quadraticCurveTo(cx + 12, 416, cx + 68, 388);
        ctx.stroke();
      } else {
        ctx.strokeStyle = '#6c4530';
        ctx.lineWidth = 5.8;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(cx - 52, 408);
        ctx.quadraticCurveTo(cx, 402, cx + 52, 408);
        ctx.stroke();
        // Warm lower-lip shadow matching reference
        ctx.strokeStyle = 'rgba(104, 62, 38, 0.72)';
        ctx.lineWidth = 7.5;
        ctx.beginPath();
        ctx.moveTo(cx - 22, 428); ctx.lineTo(cx + 22, 428);
        ctx.stroke();
      }

      return emIntensity;
    });
  }

  // Fallback curved face overlay for Kaido until real head.obj (baked Kaido1_diff.png roaring face) loads
  createKaidoFaceOverlay(formIndex = 0, state = 'idle') {
    return this.createCurvedFaceOverlay((ctx, ectx) => {
      const cx = 256;
      const eyeDx = 128;
      const ey = 248;
      // Fierce furrowed black brows
      ctx.fillStyle = '#09090d';
      [-1, 1].forEach((s) => {
        ctx.beginPath();
        ctx.moveTo(cx + s * 22, 230); ctx.lineTo(cx + s * 198, 184);
        ctx.lineTo(cx + s * 204, 206); ctx.lineTo(cx + s * 28, 248);
        ctx.closePath(); ctx.fill();
      });
      // Golden Yonko eyes
      [-1, 1].forEach((s) => {
        const ex = cx + s * eyeDx;
        ctx.fillStyle = '#fef3c7';
        ctx.beginPath(); ctx.ellipse(ex, ey, 50, 18, -s * 0.12, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#f59e0b';
        ctx.beginPath(); ctx.arc(ex, ey, 14, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#09090d';
        ctx.beginPath(); ctx.arc(ex, ey, 6, 0, Math.PI * 2); ctx.fill();
        ectx.fillStyle = '#f59e0b';
        ectx.beginPath(); ectx.arc(ex, ey, 16, 0, Math.PI * 2); ectx.fill();
      });
      // Gritted roaring teeth + black mustache/goatee
      this.drawAttackMouth(ctx, cx, 368, 72, 34, true);
      ctx.fillStyle = '#09090d';
      ctx.beginPath();
      ctx.moveTo(cx - 120, 444); ctx.quadraticCurveTo(cx, 412, cx + 120, 444);
      ctx.lineTo(cx + 88, 496); ctx.lineTo(cx - 88, 496); ctx.closePath(); ctx.fill();
      return formIndex >= 1 ? 1.15 : 0.45;
    });
  }

  // Fallback curved face overlay for Asta until real asta_f1/f2_head.glb loads!
  createAstaFaceOverlay(formIndex = 0, state = 'idle') {
    return this.createCurvedFaceOverlay((ctx, ectx) => {
      const cx = 256, ey = 264, eyeDx = 114;
      const isBlack = formIndex >= 1;
      [-1, 1].forEach((s) => {
        const ex = cx + s * eyeDx;
        const isDevilEye = isBlack && s < 0;
        ctx.fillStyle = isDevilEye ? '#111116' : '#ffffff';
        ctx.beginPath(); ctx.ellipse(ex, ey, 46, 36, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = isDevilEye ? '#ef4444' : '#22c55e';
        ctx.beginPath(); ctx.ellipse(ex, ey + 2, 26, 26, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#09090b';
        ctx.beginPath(); ctx.arc(ex, ey + 2, 11, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#09090b'; ctx.lineWidth = 8;
        ctx.beginPath(); ctx.moveTo(ex - 48, ey - 32); ctx.lineTo(ex + 48, ey - 24); ctx.stroke();
        if (isDevilEye) {
          ectx.fillStyle = '#ff2a3c';
          ectx.beginPath(); ectx.ellipse(ex, ey + 2, 28, 28, 0, 0, Math.PI * 2); ectx.fill();
        }
      });
      ctx.strokeStyle = '#18181b'; ctx.lineWidth = 8; ctx.lineCap = 'round';
      ctx.beginPath();
      if (state === 'attack') {
        ctx.fillStyle = '#7f1d1d';
        ctx.roundRect(cx - 56, 358, 112, 54, 18); ctx.fill(); ctx.stroke();
      } else {
        ctx.moveTo(cx - 46, 378); ctx.quadraticCurveTo(cx, 396, cx + 46, 374); ctx.stroke();
      }
      return isBlack ? 1.5 : 0;
    });
  }

  // --- 5. NARUTO 512x512 TRANSPARENT 4-EXPRESSION FACE OVERLAY (Base / Sage / 4-Tail / 8-Tail / KCM2) ---
  createNarutoFaceOverlay(formIndex = 0, state = 'idle') {
    return this.createCurvedFaceOverlay((ctx, ectx) => {
      const cx = 256;
      const eyeDx = 126;
      const ey = 266;
      const isSage = formIndex === 1;
      const isBeast = formIndex === 2 || formIndex === 3;
      const isKCM2 = formIndex === 4;
      const isGlowing = isSage || isBeast || isKCM2;

      // Eyebrows (blonde in Base/Sage/KCM2, dark crimson in 4-8 Tails)
      ctx.fillStyle = isBeast ? '#450a0a' : (isKCM2 ? '#fef08a' : '#ca8a04');
      ctx.strokeStyle = '#09090b';
      ctx.lineWidth = 3.5;
      [-1, 1].forEach((s) => {
        ctx.beginPath();
        if (state === 'hurt') {
          ctx.moveTo(cx + s * 30, 214);
          ctx.lineTo(cx + s * 188, 238);
          ctx.lineTo(cx + s * 186, 250);
          ctx.lineTo(cx + s * 28, 228);
        } else if (state === 'attack' || isBeast) {
          ctx.moveTo(cx + s * 22, 242);
          ctx.lineTo(cx + s * 194, 200);
          ctx.lineTo(cx + s * 198, 216);
          ctx.lineTo(cx + s * 26, 256);
        } else if (state === 'win') {
          ctx.moveTo(cx + s * 32, 220);
          ctx.lineTo(cx + s * 192, 198);
          ctx.lineTo(cx + s * 194, 212);
          ctx.lineTo(cx + s * 36, 232);
        } else {
          ctx.moveTo(cx + s * 26, 232);
          ctx.lineTo(cx + s * 192, 208);
          ctx.lineTo(cx + s * 196, 222);
          ctx.lineTo(cx + s * 30, 244);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      });

      // Eyes
      let emIntensity = 0;
      if (state === 'hurt') {
        this.drawHurtWinceEyes(ctx, cx, eyeDx, ey, '#09090b', 10);
      } else {
        [-1, 1].forEach((s) => {
          const ex = cx + s * eyeDx;

          // Sage Mode iconic orange-red pigmentation around eyes!
          if (isSage || isKCM2) {
            ctx.fillStyle = isKCM2 ? 'rgba(249, 115, 22, 0.72)' : 'rgba(234, 88, 12, 0.85)';
            ctx.beginPath();
            ctx.moveTo(ex - s * 68, ey - 18);
            ctx.lineTo(ex + s * 86, ey - 32);
            ctx.lineTo(ex + s * 78, ey + 28);
            ctx.lineTo(ex - s * 60, ey + 24);
            ctx.closePath();
            ctx.fill();
          }

          // Sclera
          ctx.fillStyle = isBeast ? '#fef08a' : '#ffffff';
          ctx.beginPath();
          ctx.moveTo(ex - s * 56, ey - 10);
          ctx.lineTo(ex + s * 66, ey - 22);
          ctx.lineTo(ex + s * 56, ey + 24);
          ctx.lineTo(ex - s * 50, ey + 22);
          ctx.closePath();
          ctx.fill();

          ctx.strokeStyle = '#09090b';
          ctx.lineWidth = 9;
          ctx.beginPath();
          ctx.moveTo(ex - s * 60, ey - 10);
          ctx.lineTo(ex + s * 70, ey - 24);
          ctx.stroke();
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.moveTo(ex - s * 50, ey + 22);
          ctx.lineTo(ex + s * 56, ey + 24);
          ctx.stroke();

          // Iris & Pupils per form
          const irisCol = isBeast ? '#dc2626' : (isSage || isKCM2 ? '#f59e0b' : '#0284c7');
          const brightCol = isBeast ? '#fca5a5' : (isSage || isKCM2 ? '#fef08a' : '#38bdf8');
          ctx.fillStyle = irisCol;
          ctx.beginPath(); ctx.arc(ex, ey + 2, 24, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = brightCol;
          ctx.beginPath(); ctx.arc(ex, ey + 5, 14, 0, Math.PI * 2); ctx.fill();

          ctx.fillStyle = '#09090b';
          if (isKCM2) {
            // Iconic Kurama + Sage Cross-Slit Pupil!
            ctx.fillRect(ex - 16, ey - 2, 32, 7);
            ctx.fillRect(ex - 3.5, ey - 15, 7, 34);
          } else if (isSage) {
            // Iconic Horizontal Toad-Sage Bar Pupil!
            ctx.fillRect(ex - 16, ey - 2, 32, 8);
          } else if (isBeast) {
            // Fierce Vertical Fox Slit Pupil!
            ctx.fillRect(ex - 4, ey - 17, 8, 38);
          } else {
            ctx.beginPath(); ctx.arc(ex, ey + 2, 9, 0, Math.PI * 2); ctx.fill();
          }

          ctx.fillStyle = '#ffffff';
          ctx.beginPath(); ctx.arc(ex - s * 10, ey - 8, 5.5, 0, Math.PI * 2); ctx.fill();

          if (isGlowing) {
            const eg = ectx.createRadialGradient(ex, ey + 2, 4, ex, ey + 2, 36);
            eg.addColorStop(0, brightCol);
            eg.addColorStop(0.55, irisCol);
            eg.addColorStop(1, '#000000');
            ectx.fillStyle = eg;
            ectx.beginPath(); ectx.arc(ex, ey + 2, 36, 0, Math.PI * 2); ectx.fill();
          }
        });
        if (isGlowing) {
          emIntensity = isKCM2 ? 1.65 : (isBeast ? 1.50 : 1.35);
          if (state === 'attack') emIntensity += 0.25;
        }
      }

      // Signature 3 Fox Whiskers on EACH cheek!
      ctx.strokeStyle = isBeast ? '#270909' : '#4a2b16';
      ctx.lineWidth = isBeast ? 8.5 : 6.5;
      ctx.lineCap = 'round';
      [-1, 1].forEach((s) => {
        for (let w = 0; w < 3; w++) {
          const wy = 314 + w * 22;
          ctx.beginPath();
          ctx.moveTo(cx + s * 136, wy);
          ctx.lineTo(cx + s * 246, wy - 8 + w * 6);
          ctx.stroke();
        }
      });

      // Nose
      ctx.strokeStyle = '#5c3118';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(cx, 302);
      ctx.lineTo(cx - 8, 330);
      ctx.stroke();

      // Mouth per expression
      if (state === 'attack') {
        this.drawAttackMouth(ctx, cx, 396, 74, 48, false);
      } else if (state === 'hurt') {
        this.drawHurtMouth(ctx, cx, 396, 58);
      } else if (state === 'win') {
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#180d07';
        ctx.lineWidth = 6.5;
        ctx.beginPath();
        ctx.moveTo(cx - 82, 374);
        ctx.quadraticCurveTo(cx, 390, cx + 82, 374);
        ctx.quadraticCurveTo(cx, 434, cx - 82, 374);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (isBeast) {
        this.drawAttackMouth(ctx, cx, 394, 72, 38, true);
      } else {
        ctx.strokeStyle = '#180d07';
        ctx.lineWidth = 7;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(cx - 56, 388);
        ctx.quadraticCurveTo(cx + 4, 408, cx + 68, 376);
        ctx.stroke();
      }

      return emIntensity;
    });
  }

  // --- 6. SABER (ARTORIA PENDRAGON) 512x512 TRANSPARENT 4-EXPRESSION FACE OVERLAY ---
  createSaberFaceOverlay(awakened = false, state = 'idle') {
    return this.createCurvedFaceOverlay((ctx, ectx) => {
      const cx = 256;
      const eyeDx = 126;
      const ey = 264;

      // Delicate golden-blonde eyebrows
      ctx.strokeStyle = '#b48216';
      ctx.lineWidth = 8;
      ctx.lineCap = 'round';
      [-1, 1].forEach((s) => {
        ctx.beginPath();
        if (state === 'hurt') {
          ctx.moveTo(cx + s * 36, 206);
          ctx.lineTo(cx + s * 184, 228);
        } else if (state === 'attack') {
          ctx.moveTo(cx + s * 28, 232);
          ctx.lineTo(cx + s * 188, 198);
        } else if (state === 'win') {
          ctx.moveTo(cx + s * 38, 214);
          ctx.quadraticCurveTo(cx + s * 116, 194, cx + s * 186, 210);
        } else {
          ctx.moveTo(cx + s * 36, 222);
          ctx.quadraticCurveTo(cx + s * 116, 204, cx + s * 186, 216);
        }
        ctx.stroke();
      });

      // Noble Emerald-Green Anime Eyes
      let emIntensity = 0;
      if (state === 'hurt') {
        this.drawHurtWinceEyes(ctx, cx, eyeDx, ey, '#1c1917', 9.5);
      } else {
        [-1, 1].forEach((s) => {
          const ex = cx + s * eyeDx;
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.ellipse(ex, ey, 54, state === 'win' ? 36 : 42, 0, 0, Math.PI * 2);
          ctx.fill();

          // Emerald iris gradient
          const ig = ctx.createRadialGradient(ex, ey + 6, 4, ex, ey + 2, 32);
          ig.addColorStop(0.0, '#6ee7b7');
          ig.addColorStop(0.45, '#10b981');
          ig.addColorStop(0.85, '#047857');
          ig.addColorStop(1.0, '#064e3b');
          ctx.fillStyle = ig;
          ctx.beginPath(); ctx.arc(ex, ey + 2, 30, 0, Math.PI * 2); ctx.fill();

          // Pupil + anime twin catchlights
          ctx.fillStyle = '#052e16';
          ctx.beginPath(); ctx.arc(ex, ey + 2, 11, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.beginPath(); ctx.arc(ex - s * 12, ey - 10, 8, 0, Math.PI * 2); ctx.fill();
          ctx.beginPath(); ctx.arc(ex + s * 10, ey + 12, 4.2, 0, Math.PI * 2); ctx.fill();

          // Graceful dark upper lash arch
          ctx.strokeStyle = '#18181b';
          ctx.lineWidth = 10;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(ex - s * 56, ey - 4);
          ctx.quadraticCurveTo(ex, ey - 44, ex + s * 62, ey - 14);
          ctx.stroke();
          ctx.lineWidth = 3.5;
          ctx.beginPath();
          ctx.moveTo(ex - s * 42, ey + 34);
          ctx.quadraticCurveTo(ex, ey + 42, ex + s * 46, ey + 32);
          ctx.stroke();

          if (awakened || state === 'attack') {
            const eg = ectx.createRadialGradient(ex, ey + 2, 4, ex, ey + 2, 34);
            eg.addColorStop(0, '#a7f3d0');
            eg.addColorStop(0.6, '#10b981');
            eg.addColorStop(1, '#000000');
            ectx.fillStyle = eg;
            ectx.beginPath(); ectx.arc(ex, ey + 2, 34, 0, Math.PI * 2); ectx.fill();
          }
        });
        if (awakened || state === 'attack') {
          emIntensity = awakened ? 1.35 : 1.20;
        }
      }

      // Delicate anime nose dot/shadow
      ctx.fillStyle = '#a16244';
      ctx.beginPath(); ctx.arc(cx, 330, 4.2, 0, Math.PI * 2); ctx.fill();

      // Mouth per expression
      if (state === 'attack') {
        this.drawAttackMouth(ctx, cx, 396, 60, 42, false);
      } else if (state === 'hurt') {
        this.drawHurtMouth(ctx, cx, 396, 48);
      } else if (state === 'win') {
        ctx.strokeStyle = '#7c2d12';
        ctx.lineWidth = 6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(cx - 46, 386);
        ctx.quadraticCurveTo(cx, 408, cx + 52, 380);
        ctx.stroke();
      } else {
        ctx.strokeStyle = '#7c2d12';
        ctx.lineWidth = 5.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(cx - 38, 392);
        ctx.quadraticCurveTo(cx, 396, cx + 38, 392);
        ctx.stroke();
      }

      return emIntensity;
    });
  }

  // 3-step sharp anime cel-shading ramp (bright highlight -> vibrant midtone -> deep shadow)
  createToonGradient() {
    const data = new Uint8Array([
      85, 85, 85, 255,
      175, 175, 175, 255,
      255, 255, 255, 255
    ]);
    const tex = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat);
    tex.minFilter = THREE.NearestFilter;
    tex.magFilter = THREE.NearestFilter;
    tex.needsUpdate = true;
    return tex;
  }

  // Sculpted CURVED & TAPERED 3D Anime Hair Blade (replaces stiff straight cones!)
  createCurvedHairLock(length, width, curveAmount, material, withOutline = true) {
    const segsY = 7;
    const geo = new THREE.CylinderGeometry(0.012, width, length, 5, segsY, false);
    geo.translate(0, length / 2, 0);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const t = Math.max(0, Math.min(1, y / length));
      // Natural anime blade taper (plump near root/mid, razor sharp at tip!)
      const profile = Math.sin(Math.pow(1 - t, 0.72) * Math.PI * 0.85) + (1 - t) * 0.35;
      const sx = x * profile * 1.12;
      const sz = z * profile * 0.76;
      // Graceful parabolic bend along Z/X
      const bend = curveAmount * t * t;
      pos.setXYZ(i, sx, y, sz + bend);
    }
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, material);
    mesh.castShadow = true;
    if (withOutline) {
      const outline = new THREE.Mesh(geo, this.inkOutlineMat);
      outline.scale.set(1.07, 1.02, 1.07);
      mesh.add(outline);
    }
    return mesh;
  }

  // Add subtle inverted-hull anime ink outline to any box/cylinder mesh
  addInkOutline(mesh, pad = 1.045) {
    const out = new THREE.Mesh(mesh.geometry, this.inkOutlineMat);
    out.scale.setScalar(pad);
    mesh.add(out);
    return out;
  }

  // Soft glowing anime Flame Aura billboard texture (like Roblox SSJ3 / ASTD aura!)
  createFlameAuraTexture(innerHex, outerHex) {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 384;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 256, 384);
    const grad = ctx.createRadialGradient(128, 220, 12, 128, 200, 140);
    grad.addColorStop(0, innerHex);
    grad.addColorStop(0.45, outerHex);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(128, 12);
    ctx.quadraticCurveTo(185, 85, 226, 175);
    ctx.quadraticCurveTo(248, 270, 196, 365);
    ctx.lineTo(60, 365);
    ctx.quadraticCurveTo(8, 270, 30, 175);
    ctx.quadraticCurveTo(71, 85, 128, 12);
    ctx.closePath();
    ctx.fill();
    // Sharp inner flame tongues
    ctx.fillStyle = innerHex;
    ctx.globalAlpha = 0.55;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(128 + i * 28, 350);
      ctx.quadraticCurveTo(128 + i * 38, 180, 128 + i * 22, 42 + Math.abs(i) * 32);
      ctx.quadraticCurveTo(128 + i * 14, 180, 128 + i * 10, 350);
      ctx.fill();
    }
    return this.setSRGB(new THREE.CanvasTexture(c));
  }

  // Jagged electric zig-zag lightning bolts (SSJ2 / SSJ3 / SSJ4!)
  createZigZagLightningGroup(colorHex = 0x7dd3fc) {
    const grp = new THREE.Group();
    const mat = new THREE.LineBasicMaterial({ color: colorHex, transparent: true, opacity: 0.95 });
    for (let b = 0; b < 7; b++) {
      const pts = [];
      const baseAng = (b / 7) * Math.PI * 2;
      const r = 0.72 + (b % 2) * 0.25;
      for (let s = 0; s <= 6; s++) {
        const y = -0.25 + (s / 6) * 2.15;
        const jitterA = baseAng + (s % 2 === 0 ? 0.22 : -0.22);
        const jitterR = r + (s % 2 === 0 ? 0.14 : -0.08);
        pts.push(new THREE.Vector3(Math.cos(jitterA) * jitterR, y, Math.sin(jitterA) * jitterR));
      }
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), mat);
      grp.add(line);
    }
    return grp;
  }

  setCustomModelFile(charId, file) {
    const url = URL.createObjectURL(file);
    this.customModelUrls[charId] = url;
    return url;
  }

  async resolveOnlineModelUrl(charId) {
    if (this.customModelUrls[charId]) return this.customModelUrls[charId];
    // Goku now uses the dedicated Roblox R6 ASTD multi-form anime model by default!
    if (charId === 'goku') return null;
    if (!this.preferOnlineGLB) return null;
    if (charId in this.onlineUrlCache) return this.onlineUrlCache[charId];

    const cfg = window.AnimeArena.CHARACTERS[charId];
    if (!cfg || !cfg.onlineModelHints || !cfg.onlineModelHints.githubRepo) {
      this.onlineUrlCache[charId] = null;
      return null;
    }

    const repo = cfg.onlineModelHints.githubRepo;
    const keywords = cfg.onlineModelHints.keywords || [charId];

    try {
      const apiUrl = `https://api.github.com/repos/${repo}/git/trees/main?recursive=1`;
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 3200);
      const res = await fetch(apiUrl, { signal: ctrl.signal });
      clearTimeout(timer);
      if (res.ok) {
        const data = await res.json();
        const glbFiles = (data.tree || []).filter((item) => item.path && item.path.toLowerCase().endsWith('.glb'));
        const match = glbFiles.find((item) => keywords.some((kw) => item.path.toLowerCase().includes(kw)));
        if (match) {
          const encoded = match.path.split('/').map(encodeURIComponent).join('/');
          const resolved = `https://cdn.jsdelivr.net/gh/${repo}@main/${encoded}`;
          this.onlineUrlCache[charId] = resolved;
          return resolved;
        }
      }
    } catch (_) {}

    this.onlineUrlCache[charId] = null;
    return null;
  }

  // Strictly normalize external online .GLB so it fits cleanly inside the arena
  async attachExternalGLB(charId, fighterVisual, onStatus) {
    if (!this.gltfLoader) return false;
    const url = await this.resolveOnlineModelUrl(charId);
    if (!url) {
      if (onStatus) onStatus('rig');
      return false;
    }

    try {
      if (onStatus) onStatus('loading');
      const gltf = await new Promise((resolve, reject) => {
        this.gltfLoader.load(url, resolve, undefined, reject);
      });

      const model = gltf.scene;
      // Wrap inside a clean container so we NEVER overwrite model's internal Blender/FBX root scale!
      const normGroup = new THREE.Group();
      normGroup.add(model);

      let mixer = null;
      if (gltf.animations && gltf.animations.length > 0) {
        mixer = new THREE.AnimationMixer(model);
        mixer.clipAction(gltf.animations[0]).play();
        mixer.update(0.016);
      }

      model.traverse((obj) => {
        if (obj.isMesh) {
          obj.castShadow = true;
          obj.receiveShadow = true;
        }
      });

      // Measure TRUE GPU-rendered world bounding box (handles SkinnedMesh bone scales accurately!)
      const computeTrueBox = (rootObj) => {
        rootObj.updateMatrixWorld(true);
        const box = new THREE.Box3();
        const v = new THREE.Vector3();
        rootObj.traverse((obj) => {
          if (!obj.isMesh || !obj.geometry || !obj.geometry.attributes.position) return;
          const posAttr = obj.geometry.attributes.position;
          const count = posAttr.count;
          const step = Math.max(1, Math.floor(count / 350));
          if (obj.isSkinnedMesh && obj.skeleton && typeof obj.boneTransform === 'function') {
            obj.skeleton.update();
            for (let i = 0; i < count; i += step) {
              v.fromBufferAttribute(posAttr, i);
              obj.boneTransform(i, v);
              v.applyMatrix4(obj.matrixWorld);
              if (Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z)) {
                box.expandByPoint(v);
              }
            }
          } else {
            obj.geometry.computeBoundingBox();
            if (obj.geometry.boundingBox) {
              box.union(obj.geometry.boundingBox.clone().applyMatrix4(obj.matrixWorld));
            }
          }
        });
        return box.isEmpty() ? new THREE.Box3().setFromObject(rootObj) : box;
      };

      const rawBox = computeTrueBox(normGroup);
      const size = new THREE.Vector3();
      rawBox.getSize(size);

      const safeY = Math.max(size.y, 0.001);
      const safeHoriz = Math.max(size.x, size.z, 0.001);
      const scaleByHeight = this.targetHeight / safeY;
      const scaleByWidth = this.maxFootprint / safeHoriz;
      const finalScale = Math.min(scaleByHeight, scaleByWidth * 1.15);

      // Scale outer wrapper cleanly (never overwrites internal Blender/FBX scale!)
      normGroup.scale.setScalar(finalScale);

      // Re-measure true skinned box after scaling & ground feet exactly to y = 0
      const finalBox = computeTrueBox(normGroup);
      const finalSize = new THREE.Vector3();
      finalBox.getSize(finalSize);
      if (finalSize.y > this.targetHeight * 1.06 && Number.isFinite(finalSize.y)) {
        normGroup.scale.multiplyScalar(this.targetHeight / finalSize.y);
      }

      const groundedBox = computeTrueBox(normGroup);
      const center = new THREE.Vector3();
      groundedBox.getCenter(center);
      normGroup.position.x -= center.x;
      normGroup.position.z -= center.z;
      normGroup.position.y -= groundedBox.min.y;

      const glbWrap = new THREE.Group();
      glbWrap.add(normGroup);

      if (fighterVisual.glbRoot) fighterVisual.root.remove(fighterVisual.glbRoot);
      fighterVisual.glbRoot = glbWrap;
      fighterVisual.root.add(glbWrap);
      if (mixer) fighterVisual.glbMixer = mixer;

      fighterVisual.hasGLB = true;
      // Show GLB in Base form; switch smoothly to sculpted form rig when transformed so SSJ/Gears/Kurama look authentic!
      const showGlbNow = fighterVisual.formIndex === 0;
      fighterVisual.glbRoot.visible = showGlbNow;
      fighterVisual.rigRoot.visible = !showGlbNow;
      fighterVisual.usingGLB = showGlbNow;

      if (onStatus) onStatus('glb');
      return true;
    } catch (err) {
      console.warn(`[ModelLoader] Fallback to sculpted rig for ${charId}:`, err);
      if (onStatus) onStatus('rig');
      return false;
    }
  }

  createFaceTexture(options) {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = options.skin || '#f6cfa8';
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = 'rgba(180,110,75,0.12)';
    ctx.fillRect(0, 198, 256, 58);

    // Eyebrows
    ctx.strokeStyle = options.browColor || '#1a1a1a';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(54, 96);
    ctx.lineTo(106, 108);
    ctx.moveTo(202, 96);
    ctx.lineTo(150, 108);
    ctx.stroke();

    const drawEye = (cx) => {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(cx, 128, 22, 16, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#111827';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(cx, 130, 22, Math.PI * 1.1, Math.PI * 1.9);
      ctx.stroke();
      ctx.fillStyle = options.eyeColor || '#1e293b';
      ctx.beginPath();
      ctx.arc(cx, 129, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = options.eyeGlow || '#09090b';
      ctx.beginPath();
      ctx.arc(cx, 129, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(cx - 4, 123, 3.8, 0, Math.PI * 2);
      ctx.fill();
    };
    drawEye(82);
    drawEye(174);

    if (options.scar) {
      // Luffy's iconic cheek scar under left eye
      ctx.strokeStyle = '#7f1d1d';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(154, 152);
      ctx.quadraticCurveTo(176, 160, 198, 150);
      ctx.stroke();
      ctx.lineWidth = 2.5;
      [164, 176, 188].forEach((sx) => {
        ctx.beginPath();
        ctx.moveTo(sx, 148);
        ctx.lineTo(sx, 160);
        ctx.stroke();
      });
    }

    if (options.whiskers) {
      ctx.strokeStyle = '#5c3c24';
      ctx.lineWidth = 4;
      for (let w = 0; w < 3; w++) {
        const y = 148 + w * 11;
        ctx.beginPath();
        ctx.moveTo(30, y);
        ctx.lineTo(66, y + 3);
        ctx.moveTo(226, y);
        ctx.lineTo(190, y + 3);
        ctx.stroke();
      }
    }

    ctx.strokeStyle = '#5a2d22';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    if (options.smirk) {
      ctx.moveTo(104, 184);
      ctx.quadraticCurveTo(132, 196, 156, 178);
    } else {
      ctx.moveTo(108, 185);
      ctx.quadraticCurveTo(128, 189, 148, 184);
    }
    ctx.stroke();

    return this.setSRGB(new THREE.CanvasTexture(canvas));
  }

  // Create complete fighter visual scaled accurately to 3.15 units tall
  createFighterVisual(charId, autoLoadOnline = true, onModelStatus = null) {
    const cfg = window.AnimeArena.CHARACTERS[charId] || window.AnimeArena.CHARACTERS.jinwoo;
    const root = new THREE.Group();
    const rigRoot = new THREE.Group();
    // Sleek anime fighter proportion (~2.55 units tall, matching normalized online GLBs!)
    rigRoot.scale.setScalar(0.76);
    root.add(rigRoot);

    const skinMat = new THREE.MeshToonMaterial({ color: charId === 'jinwoo' ? 0xf5dbc8 : 0xf4caa2 });

    const hips = new THREE.Group();
    hips.position.y = 1.06;
    rigRoot.add(hips);

    const torso = new THREE.Group();
    hips.add(torso);

    const headGroup = new THREE.Group();
    headGroup.position.set(0, 1.06, 0);
    torso.add(headGroup);

    const leftArm = new THREE.Group();
    leftArm.position.set(-0.78, 1.04, 0);
    torso.add(leftArm);

    const rightArm = new THREE.Group();
    rightArm.position.set(0.78, 1.04, 0);
    torso.add(rightArm);

    const leftLeg = new THREE.Group();
    leftLeg.position.set(-0.26, 0.0, 0);
    hips.add(leftLeg);

    const rightLeg = new THREE.Group();
    rightLeg.position.set(0.26, 0.0, 0);
    hips.add(rightLeg);

    const extra = {
      hairMeshes: [],
      chestMeshes: [],
      armMeshes: [],
      legMeshes: [],
      r6HeadMesh: null,
      r6FaceMesh: null,
      faceDecalMesh: null,
      r6TorsoMesh: null,
      astdBackAura: null,
      ssj1Spikes: null,
      ssj2Bangs: null,
      ssj3Mane: null,
      ssj4Tail: null,
      ssjLightning: null,
      kuramaTails: [],
      sageCloak: null,
      eightTailsSkeleton: null,
      luffyGear3Fists: [],
      luffyScarf: null,
      luffyHat: null,
      babylonPortals: [],
      eaWeapon: null,
      immortalDome: null,
      guardShield: null,
      auraRings: []
    };

    if (charId === 'dummy') {
      return this.createStrawDummyVisual();
    }

    // STANDARDIZED FLUSH ROBLOX R6 PROPORTIONS FOR ALL 6 FIGHTERS
    // Torso: 2:2:1 (1.04 x 1.06 x 0.52) | Limbs: 1:2:1 (0.52 x 1.06 x 0.52) | Head: R6 domed cylinder (r=0.36, h=0.60)
    rigRoot.scale.setScalar(charId === 'gilgamesh' ? 0.93 : (charId === 'levi' ? 0.84 : 0.92));

    if (charId === 'goku') {
      this.dressGokuR6ASTD(torso, headGroup, leftArm, rightArm, leftLeg, rightLeg, extra);
    } else if (charId === 'luffy') {
      this.dressLuffyR6(torso, headGroup, leftArm, rightArm, leftLeg, rightLeg, extra);
    } else if (charId === 'gilgamesh') {
      this.dressGilgameshR6(torso, headGroup, leftArm, rightArm, leftLeg, rightLeg, extra);
    } else if (charId === 'jinwoo') {
      this.dressJinWooR6(torso, headGroup, leftArm, rightArm, leftLeg, rightLeg, extra);
    } else if (charId === 'kaido') {
      this.dressKaidoR6(torso, headGroup, leftArm, rightArm, leftLeg, rightLeg, extra, root, rigRoot);
    } else if (charId === 'asta') {
      this.dressAstaR6(torso, headGroup, leftArm, rightArm, leftLeg, rightLeg, extra, root);
    } else if (charId === 'levi') {
      this.dressLeviAnime(torso, headGroup, leftArm, rightArm, leftLeg, rightLeg, extra, root, rigRoot);
    } else if (charId === 'naruto') {
      this.dressNarutoR6(torso, headGroup, leftArm, rightArm, leftLeg, rightLeg, extra);
    } else {
      this.dressSaberR6(torso, headGroup, leftArm, rightArm, leftLeg, rightLeg, extra);
    }

    // Contact shadow disc directly beneath feet for crisp spatial grounding
    const contactShadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.85, 24),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.32, depthWrite: false })
    );
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.y = 0.04;
    root.add(contactShadow);
    extra.contactShadow = contactShadow;

    // Subtle team/character ground ring
    const groundRing = new THREE.Mesh(
      new THREE.RingGeometry(0.76, 0.96, 32),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(cfg.themeColor),
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
        side: THREE.DoubleSide
      })
    );
    groundRing.rotation.x = -Math.PI / 2;
    groundRing.position.y = 0.06;
    root.add(groundRing);

    // Dynamic Form Power Aura Shell
    const auraShell = new THREE.Mesh(
      new THREE.ConeGeometry(1.12, 3.0, 14, 1, true),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(cfg.glowColor),
        transparent: true,
        opacity: 0.0,
        depthWrite: false,
        side: THREE.DoubleSide
      })
    );
    auraShell.position.y = 1.55;
    auraShell.visible = false;
    root.add(auraShell);

    // Block / Guard Shield
    const guardShield = new THREE.Mesh(
      new THREE.IcosahedronGeometry(1.62, 1),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(cfg.accentColor),
        transparent: true,
        opacity: 0,
        depthWrite: false,
        wireframe: true
      })
    );
    guardShield.position.y = 1.45;
    guardShield.visible = false;
    root.add(guardShield);
    extra.guardShield = guardShield;

    // Gilgamesh Immortal / One-Shot Divine Aura Dome (HP <= 30%!)
    const immortalDome = new THREE.Mesh(
      new THREE.SphereGeometry(1.92, 18, 14),
      new THREE.MeshBasicMaterial({
        color: 0xfacc15,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        wireframe: true
      })
    );
    immortalDome.position.y = 1.5;
    immortalDome.visible = false;
    root.add(immortalDome);
    extra.immortalDome = immortalDome;

    const visual = {
      charId,
      root,
      rigRoot,
      glbRoot: null,
      glbMixer: null,
      hasGLB: false,
      usingGLB: false,
      formIndex: 0,
      faceState: 'idle',
      _faceCacheKey: '',
      _hitFlashing: false,
      _savedHitFlashMats: [],
      parts: { hips, torso, headGroup, leftArm, rightArm, leftLeg, rightLeg },
      extra,
      auraShell,
      groundRing,
      awakened: false
    };

    visual.setFaceExpression = (state) => this.setFaceExpression(visual, state);
    visual.setHitFlash = (active) => this.setHitFlash(visual, active);
    this.setFaceExpression(visual, 'idle');
    if (charId === 'gilgamesh') {
      if (!this.gilFaceImagesReady) this.liveGilgameshVisuals.add(visual);
      this.loadGilgameshFaceImages();
    } else if (charId === 'jinwoo') {
      if (!this.sjFaceImagesReady) this.liveJinWooVisuals.add(visual);
      this.loadJinWooFaceImages();
    } else if (charId === 'kaido') {
      // Kaido Form 0 Base Yonko starts at +50% scale (1.5x) with feet flush at y = 0!
      root.scale.setScalar(1.5);
    }

    return visual;
  }

  // =========================================================================
  // 1. SON GOKU â€” HIGH-GRADE ROBLOX R6 ANIME (Base @iamphel | SSJ1-2 @JohnJoh_n
  //    | SSJ3 @Sabertooth11123 | SSJ4 Kovegu IV!)
  // =========================================================================
  createGokuASTDFace(formIndex) {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 512;
    const ctx = c.getContext('2d');

    // Warm Dragon Ball anime skin
    ctx.fillStyle = '#f5c79e';
    ctx.fillRect(0, 0, 512, 512);
    // Subtle chin/jaw shadow
    ctx.fillStyle = 'rgba(185, 112, 68, 0.18)';
    ctx.fillRect(0, 410, 512, 102);

    // TIGHT front-facing center (x = 256 Â± 56) so eyes never look stretched on cylinder!
    const cx = 256;
    const isSSJ12 = formIndex === 1 || formIndex === 2;
    const isSSJ3 = formIndex === 3;
    const isSSJ4 = formIndex === 4;
    const isUI = formIndex === 5;

    const irisColor = isUI ? '#cbd5e1' : ((isSSJ12 || isSSJ3) ? '#14b8a6' : (isSSJ4 ? '#facc15' : '#09090b'));
    const irisBright = isUI ? '#ffffff' : ((isSSJ12 || isSSJ3) ? '#5eead4' : (isSSJ4 ? '#fef08a' : '#27272a'));
    const browColor = isSSJ12 ? '#e5c158' : '#09090b';

    // Intense anime hatch lines between brows (Kovegu IV / DBZ style!)
    ctx.strokeStyle = '#6b3b20';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx - 5, 224); ctx.lineTo(cx - 5, 252);
    ctx.moveTo(cx + 5, 224); ctx.lineTo(cx + 5, 252);
    ctx.stroke();

    if (isSSJ3) {
      // SSJ3 iconic heavy protruding brow ridge â€” NO EYEBROWS!
      ctx.fillStyle = 'rgba(155, 88, 48, 0.48)';
      ctx.beginPath();
      ctx.moveTo(cx - 64, 212);
      ctx.lineTo(cx, 240);
      ctx.lineTo(cx + 64, 212);
      ctx.lineTo(cx + 62, 236);
      ctx.lineTo(cx, 256);
      ctx.lineTo(cx - 62, 236);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#4a2511';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(cx - 62, 222); ctx.lineTo(cx - 7, 246);
      ctx.moveTo(cx + 62, 222); ctx.lineTo(cx + 7, 246);
      ctx.stroke();
    } else {
      // Sharp V-angled Dragon Ball brows meeting tightly near nose bridge!
      ctx.fillStyle = browColor;
      ctx.strokeStyle = '#09090b';
      ctx.lineWidth = 2.5;
      [-1, 1].forEach((side) => {
        ctx.beginPath();
        ctx.moveTo(cx + side * 8, 244);
        ctx.lineTo(cx + side * 62, 214);
        ctx.lineTo(cx + side * 64, 226);
        ctx.lineTo(cx + side * 9, 254);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      });
    }

    // Tight, Fierce DBZ Anime Eyes
    [-1, 1].forEach((side) => {
      const ex = cx + side * 34;
      const ey = 264;

      // SSJ4 iconic crimson-red eyeliner rim!
      if (isSSJ4) {
        ctx.fillStyle = '#dc2626';
        ctx.beginPath();
        ctx.moveTo(ex - side * 24, ey - 10);
        ctx.lineTo(ex + side * 26, ey - 20);
        ctx.lineTo(ex + side * 22, ey + 18);
        ctx.lineTo(ex - side * 20, ey + 15);
        ctx.closePath();
        ctx.fill();
      }

      // Crisp white eye sclera
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(ex - side * 19, ey - 6);
      ctx.lineTo(ex + side * 22, ey - 14);
      ctx.lineTo(ex + side * 18, ey + 11);
      ctx.lineTo(ex - side * 17, ey + 10);
      ctx.closePath();
      ctx.fill();

      // Thick black comic eyeliner
      ctx.strokeStyle = '#09090b';
      ctx.lineWidth = 5.5;
      ctx.beginPath();
      ctx.moveTo(ex - side * 20, ey - 6);
      ctx.lineTo(ex + side * 23, ey - 15);
      ctx.stroke();
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(ex - side * 17, ey + 10);
      ctx.lineTo(ex + side * 18, ey + 11);
      ctx.stroke();

      // Sharp iris + pinpoint pupil + catchlight
      ctx.fillStyle = irisColor;
      ctx.beginPath();
      ctx.arc(ex - side * 2, ey + 1, 9.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = irisBright;
      ctx.beginPath();
      ctx.arc(ex - side * 2, ey + 2.5, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#09090b';
      ctx.beginPath();
      ctx.arc(ex - side * 2, ey + 1, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(ex - side * 4.5, ey - 3, 2.5, 0, Math.PI * 2);
      ctx.fill();
    });

    // Minimal sharp DBZ nose line
    ctx.strokeStyle = '#5c3118';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(cx, 286);
    ctx.lineTo(cx - 5, 308);
    ctx.lineTo(cx + 4, 310);
    ctx.stroke();

    // Tight serious mouth / confident smirk
    ctx.strokeStyle = '#1f0d06';
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    if (formIndex === 0) {
      ctx.moveTo(cx - 18, 342);
      ctx.quadraticCurveTo(cx + 2, 348, cx + 22, 336);
    } else if (isSSJ4) {
      ctx.moveTo(cx - 19, 344);
      ctx.quadraticCurveTo(cx + 4, 352, cx + 24, 336);
    } else {
      ctx.moveTo(cx - 18, 344);
      ctx.quadraticCurveTo(cx, 338, cx + 18, 344);
    }
    ctx.stroke();

    return this.setSRGB(new THREE.CanvasTexture(c));
  }

  createGokuASTDTorsoMaterials(mode) {
    // mode: 0 = Normal Gi, 4 = SSJ4 Red Fur, 5 = Ultra Instinct Battle-Torn Shirtless!
    const isSSJ4 = mode === 4 || mode === true;
    const isUI = mode === 5;
    const makePanel = (drawFn) => {
      const c = document.createElement('canvas');
      c.width = 512;
      c.height = 512;
      const ctx = c.getContext('2d');
      drawFn(ctx);
      const tex = this.setSRGB(new THREE.CanvasTexture(c));
      return new THREE.MeshToonMaterial({ map: tex, gradientMap: this.toonGradient });
    };

    if (isUI) {
      // ULTRA INSTINCT GOKU (@trollface3475): Bare muscular chest + shredded dark-navy undershirt over left shoulder!
      const front = makePanel((ctx) => {
        ctx.fillStyle = '#f2c399';
        ctx.fillRect(0, 0, 512, 512);
        // Cel muscle shadows
        ctx.fillStyle = 'rgba(180, 108, 66, 0.25)';
        ctx.fillRect(32, 130, 190, 48);
        ctx.fillRect(140, 220, 220, 175);
        // Bold black anime chest & 6-pack abs linework!
        ctx.strokeStyle = '#180d07';
        ctx.lineWidth = 7;
        ctx.beginPath();
        // Collarbones & Pecs
        ctx.moveTo(60, 56); ctx.quadraticCurveTo(160, 90, 252, 64);
        ctx.moveTo(256, 62); ctx.lineTo(256, 392);
        ctx.moveTo(46, 152); ctx.quadraticCurveTo(155, 190, 256, 156);
        // 6-pack sculpted abs
        ctx.moveTo(155, 220); ctx.lineTo(355, 220);
        ctx.moveTo(160, 286); ctx.lineTo(350, 286);
        ctx.moveTo(170, 352); ctx.lineTo(340, 352);
        ctx.moveTo(155, 185); ctx.lineTo(175, 390);
        ctx.moveTo(355, 185); ctx.lineTo(335, 390);
        ctx.stroke();

        // Iconic shredded dark navy-blue undershirt hanging diagonally over left shoulder/chest!
        ctx.fillStyle = '#172554';
        ctx.beginPath();
        ctx.moveTo(325, 0);
        ctx.lineTo(512, 0);
        ctx.lineTo(512, 405);
        ctx.lineTo(295, 405);
        ctx.lineTo(342, 325);
        ctx.lineTo(278, 260);
        ctx.lineTo(335, 195);
        ctx.lineTo(295, 110);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#09090b';
        ctx.lineWidth = 8;
        ctx.stroke();

        // Dark blue waist sash + tattered orange belt overhang
        ctx.fillStyle = '#1e3a8a';
        ctx.fillRect(0, 402, 512, 110);
        ctx.strokeStyle = '#09090b';
        ctx.lineWidth = 8;
        ctx.strokeRect(4, 404, 504, 104);
      });
      const back = makePanel((ctx) => {
        ctx.fillStyle = '#f2c399';
        ctx.fillRect(0, 0, 512, 512);
        ctx.fillStyle = '#172554';
        ctx.beginPath();
        ctx.moveTo(0, 0); ctx.lineTo(215, 0); ctx.lineTo(170, 175); ctx.lineTo(235, 290); ctx.lineTo(185, 405); ctx.lineTo(0, 405); ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#09090b';
        ctx.lineWidth = 7;
        ctx.stroke();
        ctx.fillStyle = '#1e3a8a';
        ctx.fillRect(0, 402, 512, 110);
      });
      const skinSide = new THREE.MeshToonMaterial({ color: 0xf2c399, gradientMap: this.toonGradient });
      const navySide = new THREE.MeshToonMaterial({ color: 0x172554, gradientMap: this.toonGradient });
      return [navySide, skinSide, skinSide, navySide, front, back];
    }

    if (isSSJ4) {
      const front = makePanel((ctx) => {
        ctx.fillStyle = '#a81818';
        ctx.fillRect(0, 0, 512, 512);
        // High-contrast crimson fur tuft linework (Kovegu IV style!)
        ctx.strokeStyle = '#450a0a';
        ctx.lineWidth = 7;
        for (let y = 18; y < 410; y += 34) {
          for (let x = 14; x < 498; x += 48) {
            ctx.beginPath();
            ctx.moveTo(x, y); ctx.lineTo(x + 12, y + 18); ctx.lineTo(x + 26, y);
            ctx.stroke();
          }
        }
        // Sculpted muscular exposed torso center with bold black comic shading
        ctx.fillStyle = '#f2be92';
        ctx.strokeStyle = '#180a05';
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.moveTo(192, 0); ctx.lineTo(320, 0);
        ctx.lineTo(348, 178); ctx.lineTo(324, 405);
        ctx.lineTo(188, 405); ctx.lineTo(164, 178);
        ctx.closePath();
        ctx.fill(); ctx.stroke();
        // Bold comic ab & pectoral shadow lines
        ctx.strokeStyle = '#7c4321';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(256, 20); ctx.lineTo(256, 392);
        ctx.moveTo(184, 152); ctx.quadraticCurveTo(256, 178, 328, 152);
        ctx.moveTo(198, 228); ctx.lineTo(314, 228);
        ctx.moveTo(202, 304); ctx.lineTo(310, 304);
        ctx.stroke();
        // Dark Blue GT Belt Sash with crisp comic outline
        ctx.fillStyle = '#1e3a8a';
        ctx.fillRect(0, 404, 512, 108);
        ctx.strokeStyle = '#09090b';
        ctx.lineWidth = 9;
        ctx.strokeRect(4, 406, 504, 102);
      });
      const back = makePanel((ctx) => {
        ctx.fillStyle = '#a81818';
        ctx.fillRect(0, 0, 512, 512);
        ctx.strokeStyle = '#450a0a';
        ctx.lineWidth = 7;
        for (let y = 26; y < 400; y += 42) {
          for (let x = 22; x < 480; x += 62) {
            ctx.beginPath();
            ctx.moveTo(x, y); ctx.lineTo(x + 16, y + 22); ctx.lineTo(x + 32, y);
            ctx.stroke();
          }
        }
        ctx.fillStyle = '#1e3a8a';
        ctx.fillRect(0, 404, 512, 108);
      });
      const side = new THREE.MeshToonMaterial({ color: 0xa81818, gradientMap: this.toonGradient });
      return [side, side, side, new THREE.MeshToonMaterial({ color: 0x1e3a8a }), front, back];
    }

    // Crisp Anime Cel-Shaded Orange Gi + Deep Navy Undershirt + Bold Black Ink Folds (@JohnJoh_n / @iamphel!)
    const front = makePanel((ctx) => {
      ctx.fillStyle = '#ea580c';
      ctx.fillRect(0, 0, 512, 512);
      // Warm orange highlight areas
      ctx.fillStyle = '#f97316';
      ctx.fillRect(18, 18, 476, 376);
      // Deep dark-navy V-neck undershirt
      ctx.fillStyle = '#172554';
      ctx.beginPath();
      ctx.moveTo(106, 0); ctx.lineTo(406, 0); ctx.lineTo(256, 232); ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#09090b';
      ctx.lineWidth = 9;
      ctx.stroke();
      // Undershirt chest muscle ink lines
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(175, 58); ctx.quadraticCurveTo(256, 108, 337, 58);
      ctx.moveTo(256, 86); ctx.lineTo(256, 178);
      ctx.stroke();
      // Bold black-ink Gi cloth fold lines!
      ctx.strokeStyle = '#1c1008';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(96, 0); ctx.lineTo(256, 242); ctx.lineTo(416, 0);
      ctx.moveTo(256, 242); ctx.lineTo(256, 402);
      ctx.moveTo(64, 240); ctx.lineTo(208, 305);
      ctx.moveTo(448, 240); ctx.lineTo(304, 305);
      ctx.moveTo(80, 340); ctx.lineTo(222, 375);
      ctx.moveTo(432, 340); ctx.lineTo(290, 375);
      ctx.stroke();
      // Classic Kame Kanji Badge on left chest
      ctx.fillStyle = '#fef3c7';
      ctx.strokeStyle = '#09090b';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(372, 206, 44, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#09090b';
      ctx.font = 'bold 50px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('æ‚Ÿ', 372, 209);
      // Dark Navy Waist Sash with crisp ink fold lines
      ctx.fillStyle = '#1e3a8a';
      ctx.fillRect(0, 400, 512, 112);
      ctx.strokeStyle = '#09090b';
      ctx.lineWidth = 8;
      ctx.strokeRect(4, 402, 504, 106);
      ctx.beginPath();
      ctx.moveTo(18, 444); ctx.lineTo(494, 444);
      ctx.moveTo(18, 476); ctx.lineTo(494, 476);
      ctx.stroke();
    });

    const back = makePanel((ctx) => {
      ctx.fillStyle = '#f97316';
      ctx.fillRect(0, 0, 512, 512);
      ctx.fillStyle = '#fef3c7';
      ctx.strokeStyle = '#09090b';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.arc(256, 205, 86, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#09090b';
      ctx.font = 'bold 98px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('æ‚Ÿ', 256, 212);
      ctx.fillStyle = '#1e3a8a';
      ctx.fillRect(0, 400, 512, 112);
    });

    const orangeSide = new THREE.MeshToonMaterial({ color: 0xea580c, gradientMap: this.toonGradient });
    const navyTop = new THREE.MeshToonMaterial({ color: 0x172554, gradientMap: this.toonGradient });
    return [orangeSide, orangeSide, navyTop, navyTop, front, back];
  }

  createGokuASTDArmMaterial(mode) {
    const isSSJ4 = mode === 4 || mode === true;
    const isUI = mode === 5;
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 512;
    const ctx = c.getContext('2d');
    if (isSSJ4) {
      ctx.fillStyle = '#a81818';
      ctx.fillRect(0, 0, 256, 336);
      ctx.strokeStyle = '#450a0a';
      ctx.lineWidth = 6;
      for (let y = 26; y < 320; y += 40) {
        ctx.beginPath();
        ctx.moveTo(18, y); ctx.lineTo(128, y + 20); ctx.lineTo(238, y);
        ctx.stroke();
      }
    } else if (isUI) {
      // ULTRA INSTINCT: Completely BARE muscular arms with bold black comic muscle linework!
      ctx.fillStyle = '#f2c399';
      ctx.fillRect(0, 0, 256, 336);
      ctx.fillStyle = 'rgba(180, 108, 66, 0.25)';
      ctx.fillRect(166, 0, 90, 336);
      ctx.strokeStyle = '#180d07';
      ctx.lineWidth = 6.5;
      ctx.beginPath();
      // Deltoid shoulder muscle curve
      ctx.moveTo(24, 128); ctx.quadraticCurveTo(128, 162, 232, 122);
      // Bicep & forearm contour lines
      ctx.moveTo(64, 152); ctx.quadraticCurveTo(132, 215, 72, 302);
      ctx.moveTo(188, 152); ctx.quadraticCurveTo(136, 228, 182, 312);
      ctx.stroke();
    } else {
      // Deep Navy-Blue Undershirt Sleeve (like @JohnJoh_n & @Sabertooth11123!)
      ctx.fillStyle = '#172554';
      ctx.fillRect(0, 0, 256, 152);
      ctx.strokeStyle = '#09090b';
      ctx.lineWidth = 7;
      ctx.strokeRect(3, 3, 250, 148);
      // Muscular bare anime arm with crisp black comic bicep/forearm shading!
      ctx.fillStyle = '#f5c79e';
      ctx.fillRect(0, 152, 256, 184);
      ctx.fillStyle = 'rgba(180, 108, 65, 0.25)';
      ctx.fillRect(168, 152, 88, 184);
      ctx.strokeStyle = '#29150b';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(64, 175); ctx.quadraticCurveTo(132, 220, 74, 295);
      ctx.moveTo(188, 175); ctx.quadraticCurveTo(136, 232, 180, 310);
      ctx.stroke();
    }
    // Dark Navy Wristband + Skin Fist
    ctx.fillStyle = '#1e3a8a';
    ctx.fillRect(0, 336, 256, 92);
    ctx.strokeStyle = '#09090b';
    ctx.lineWidth = 7;
    ctx.strokeRect(3, 336, 250, 92);
    ctx.fillStyle = '#f5c79e';
    ctx.fillRect(0, 428, 256, 84);

    const tex = this.setSRGB(new THREE.CanvasTexture(c));
    return new THREE.MeshToonMaterial({ map: tex, gradientMap: this.toonGradient });
  }

  createGokuASTDLegMaterial(isSSJ4) {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 512;
    const ctx = c.getContext('2d');
    // Orange Gi Pants with sharp black vertical comic folds (or GT ochre-gold pants in SSJ4!)
    ctx.fillStyle = isSSJ4 ? '#ca8a04' : '#ea580c';
    ctx.fillRect(0, 0, 256, 335);
    ctx.fillStyle = isSSJ4 ? '#eab308' : '#f97316';
    ctx.fillRect(18, 0, 165, 335);
    ctx.strokeStyle = '#1c1008';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(75, 25); ctx.lineTo(115, 295);
    ctx.moveTo(192, 40); ctx.lineTo(148, 305);
    ctx.moveTo(28, 165); ctx.lineTo(138, 195);
    ctx.moveTo(226, 210); ctx.lineTo(118, 248);
    ctx.stroke();
    // Classic Dark Navy Boots + Yellow Trim + Red Center Stripe
    ctx.fillStyle = '#facc15';
    ctx.fillRect(0, 330, 256, 26);
    ctx.fillStyle = '#172554';
    ctx.fillRect(0, 356, 256, 156);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(108, 356, 40, 120);
    ctx.strokeStyle = '#09090b';
    ctx.lineWidth = 7;
    ctx.strokeRect(3, 330, 250, 178);

    const tex = this.setSRGB(new THREE.CanvasTexture(c));
    return new THREE.MeshToonMaterial({ map: tex, gradientMap: this.toonGradient });
  }

  // Build 4 Distinct Sculpted Curved-Blade Hair Meshes for Goku (Base, SSJ1/2, SSJ3, SSJ4!)
  buildGokuHairSets(head, extra) {
    const blackMat = new THREE.MeshToonMaterial({ color: 0x161820, gradientMap: this.toonGradient });
    const ssjPaleGold = new THREE.MeshStandardMaterial({
      color: 0xf7e686,
      emissive: 0xd4a72c,
      emissiveIntensity: 0.42,
      roughness: 0.3,
      metalness: 0.1
    });

    const makeCap = (mat) => {
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.38, 16, 12), mat);
      cap.position.set(0, 0.56, -0.03);
      cap.scale.set(1.05, 0.78, 1.05);
      this.addInkOutline(cap, 1.055);
      return cap;
    };

    // --- SET 0: BASE GOKU (@iamphel sweeping asymmetric wide curved spikes!) ---
    const hairBase = new THREE.Group();
    hairBase.add(makeCap(blackMat));
    const baseLocks = [
      // Huge iconic right sweeping spikes
      [0.24, 0.62, -0.02, 0.08, 0, -0.95, 1.05, 0.24, -0.35],
      [0.30, 0.44, -0.04, 0.1, 0, -1.32, 0.98, 0.22, -0.30],
      [0.26, 0.28, -0.08, 0.12, 0, -1.62, 0.72, 0.18, -0.22],
      // Left sweeping spikes
      [-0.24, 0.64, -0.02, 0.08, 0, 0.92, 0.98, 0.23, -0.32],
      [-0.28, 0.42, -0.06, 0.1, 0, 1.38, 0.82, 0.20, -0.26],
      // Tall sweeping crown spikes
      [0.06, 0.74, -0.04, -0.15, 0, -0.22, 0.95, 0.24, -0.38],
      [-0.14, 0.72, -0.08, -0.18, 0, 0.34, 0.88, 0.22, -0.34],
      // Back volume spikes
      [0.0, 0.56, -0.26, -0.85, 0, 0, 0.85, 0.26, -0.28],
      [0.20, 0.48, -0.24, -0.75, 0, -0.45, 0.76, 0.20, -0.22],
      [-0.20, 0.48, -0.24, -0.75, 0, 0.45, 0.76, 0.20, -0.22],
      // Forehead bangs
      [0.14, 0.62, 0.26, 2.35, 0, -0.32, 0.44, 0.11, 0.16],
      [-0.15, 0.62, 0.26, 2.35, 0, 0.34, 0.42, 0.11, 0.16],
      [0.0, 0.66, 0.29, 2.55, 0, 0.05, 0.38, 0.095, 0.14]
    ];
    baseLocks.forEach(([x, y, z, rx, ry, rz, len, w, curve]) => {
      const l = this.createCurvedHairLock(len, w, curve, blackMat, true);
      l.position.set(x, y, z);
      l.rotation.set(rx, ry, rz);
      hairBase.add(l);
    });
    head.add(hairBase);

    // --- SET 1 & 2: SSJ1 / SSJ2 (@JohnJoh_n tall upward golden flame-crown + sharp central bang!) ---
    const hairSSJ = new THREE.Group();
    hairSSJ.add(makeCap(ssjPaleGold));
    const ssjLocks = [
      // Tall vertical flame spikes peaking sharply at crown!
      [0.0, 0.74, -0.04, -0.08, 0, 0.02, 1.18, 0.24, -0.28],
      [0.18, 0.70, -0.02, -0.06, 0, -0.28, 1.08, 0.22, -0.25],
      [-0.18, 0.70, -0.02, -0.06, 0, 0.28, 1.08, 0.22, -0.25],
      [0.28, 0.58, -0.04, -0.04, 0, -0.58, 0.92, 0.20, -0.22],
      [-0.28, 0.58, -0.04, -0.04, 0, 0.58, 0.92, 0.20, -0.22],
      [0.32, 0.42, -0.08, 0.0, 0, -0.92, 0.72, 0.17, -0.18],
      [-0.32, 0.42, -0.08, 0.0, 0, 0.92, 0.72, 0.17, -0.18],
      // Back upright layer
      [0.0, 0.64, -0.22, -0.45, 0, 0, 1.02, 0.25, -0.32],
      [0.22, 0.56, -0.20, -0.48, 0, -0.35, 0.88, 0.21, -0.26],
      [-0.22, 0.56, -0.20, -0.48, 0, 0.35, 0.88, 0.21, -0.26],
      // Iconic SINGLE SHARP CENTRAL BANG hanging between brows + side temple locks!
      [0.0, 0.66, 0.32, 2.75, 0, 0.04, 0.48, 0.105, 0.15],
      [0.24, 0.60, 0.24, 2.55, 0, -0.42, 0.42, 0.095, 0.12],
      [-0.24, 0.60, 0.24, 2.55, 0, 0.42, 0.42, 0.095, 0.12]
    ];
    ssjLocks.forEach(([x, y, z, rx, ry, rz, len, w, curve]) => {
      const l = this.createCurvedHairLock(len, w, curve, ssjPaleGold, true);
      l.position.set(x, y, z);
      l.rotation.set(rx, ry, rz);
      hairSSJ.add(l);
    });
    hairSSJ.visible = false;
    head.add(hairSSJ);

    // --- SET 3: SSJ3 (@Sabertooth11123 massive sweeping waist-length golden mane + central bang!) ---
    const hairSSJ3 = new THREE.Group();
    hairSSJ3.add(makeCap(ssjPaleGold));
    const ssj3Locks = [
      // Rounded spiky golden crown sweeping backward
      [0.0, 0.72, -0.06, -0.55, 0, 0, 1.05, 0.26, -0.42],
      [0.22, 0.66, -0.06, -0.50, 0, -0.42, 0.96, 0.24, -0.36],
      [-0.22, 0.66, -0.06, -0.50, 0, 0.42, 0.96, 0.24, -0.36],
      [0.34, 0.50, -0.10, -0.40, 0, -0.88, 0.88, 0.22, -0.32],
      [-0.34, 0.50, -0.10, -0.40, 0, 0.88, 0.88, 0.22, -0.32],
      // MASSIVE cascading waist-length back mane layers!
      [0.0, 0.56, -0.26, -2.55, 0, 0, 2.15, 0.34, -0.45],
      [0.26, 0.52, -0.24, -2.45, 0, -0.24, 1.98, 0.30, -0.38],
      [-0.26, 0.52, -0.24, -2.45, 0, 0.24, 1.98, 0.30, -0.38],
      [0.44, 0.42, -0.20, -2.25, 0, -0.48, 1.65, 0.26, -0.30],
      [-0.44, 0.42, -0.20, -2.25, 0, 0.48, 1.65, 0.26, -0.30],
      [0.16, 0.34, -0.36, -2.72, 0, -0.12, 2.05, 0.28, -0.25],
      [-0.16, 0.34, -0.36, -2.72, 0, 0.12, 2.05, 0.28, -0.25],
      // Iconic SSJ3 single sharp central bang!
      [0.0, 0.66, 0.33, 2.82, 0, 0.02, 0.52, 0.11, 0.16]
    ];
    ssj3Locks.forEach(([x, y, z, rx, ry, rz, len, w, curve]) => {
      const l = this.createCurvedHairLock(len, w, curve, ssjPaleGold, true);
      l.position.set(x, y, z);
      l.rotation.set(rx, ry, rz);
      hairSSJ3.add(l);
    });
    hairSSJ3.visible = false;
    head.add(hairSSJ3);

    // --- SET 4: SSJ4 (Kovegu IV massive wild voluminous black lion-mane cascading past cheeks!) ---
    const hairSSJ4 = new THREE.Group();
    hairSSJ4.add(makeCap(blackMat));
    const ssj4Locks = [
      // Huge wide wild upper crown spikes
      [0.0, 0.72, -0.04, -0.18, 0, 0, 1.08, 0.27, -0.38],
      [0.24, 0.68, -0.02, -0.12, 0, -0.58, 1.15, 0.28, -0.40],
      [-0.24, 0.68, -0.02, -0.12, 0, 0.58, 1.15, 0.28, -0.40],
      [0.36, 0.52, -0.04, -0.05, 0, -1.08, 1.12, 0.26, -0.36],
      [-0.36, 0.52, -0.04, -0.05, 0, 1.08, 1.12, 0.26, -0.36],
      // Iconic Kovegu IV huge sweeping cheek/shoulder mane locks framing face!
      [0.34, 0.42, 0.08, 2.55, 0, -0.52, 1.12, 0.24, 0.26],
      [-0.34, 0.42, 0.08, 2.55, 0, 0.52, 1.12, 0.24, 0.26],
      // Thick long wild back hair draping over shoulders
      [0.0, 0.54, -0.26, -2.45, 0, 0, 1.48, 0.34, -0.32],
      [0.28, 0.48, -0.22, -2.35, 0, -0.32, 1.42, 0.28, -0.28],
      [-0.28, 0.48, -0.22, -2.35, 0, 0.32, 1.42, 0.28, -0.28],
      // Sharp central forehead bang!
      [0.0, 0.66, 0.33, 2.78, 0, 0.02, 0.50, 0.115, 0.16]
    ];
    ssj4Locks.forEach(([x, y, z, rx, ry, rz, len, w, curve]) => {
      const l = this.createCurvedHairLock(len, w, curve, blackMat, true);
      l.position.set(x, y, z);
      l.rotation.set(rx, ry, rz);
      hairSSJ4.add(l);
    });
    hairSSJ4.visible = false;
    head.add(hairSSJ4);

    // --- SET 5: ULTRA INSTINCT GOKU (@trollface3475 slender razor-sharp silver-white spikes!) ---
    const silverMat = new THREE.MeshStandardMaterial({
      color: 0xf1f5f9,
      emissive: 0xbae6fd,
      emissiveIntensity: 0.45,
      roughness: 0.22,
      metalness: 0.28
    });
    const hairUI = new THREE.Group();
    hairUI.add(makeCap(silverMat));
    const uiLocks = [
      // Long slender silver-white spikes shooting high upward & flaring outward!
      [0.0, 0.74, -0.03, -0.1, 0, 0.04, 1.32, 0.21, -0.34],
      [0.20, 0.70, -0.02, -0.06, 0, -0.42, 1.24, 0.20, -0.32],
      [-0.20, 0.70, -0.02, -0.06, 0, 0.42, 1.24, 0.20, -0.32],
      [0.32, 0.56, -0.04, 0.0, 0, -0.82, 1.05, 0.18, -0.28],
      [-0.32, 0.56, -0.04, 0.0, 0, 0.82, 1.05, 0.18, -0.28],
      [0.34, 0.36, -0.08, 0.04, 0, -1.22, 0.82, 0.16, -0.20],
      [-0.34, 0.36, -0.08, 0.04, 0, 1.22, 0.82, 0.16, -0.20],
      // Back crown silver layer
      [0.0, 0.64, -0.22, -0.52, 0, 0, 1.08, 0.24, -0.34],
      [0.24, 0.54, -0.20, -0.50, 0, -0.4, 0.92, 0.19, -0.26],
      [-0.24, 0.54, -0.20, -0.50, 0, 0.4, 0.92, 0.19, -0.26],
      // Sharp slender silver front bangs framing forehead!
      [0.0, 0.66, 0.33, 2.74, 0, 0.02, 0.46, 0.09, 0.14],
      [0.18, 0.63, 0.29, 2.58, 0, -0.34, 0.44, 0.085, 0.13],
      [-0.18, 0.63, 0.29, 2.58, 0, 0.34, 0.44, 0.085, 0.13]
    ];
    uiLocks.forEach(([x, y, z, rx, ry, rz, len, w, curve]) => {
      const l = this.createCurvedHairLock(len, w, curve, silverMat, true);
      l.position.set(x, y, z);
      l.rotation.set(rx, ry, rz);
      hairUI.add(l);
    });
    hairUI.visible = false;
    head.add(hairUI);

    extra.gokuHairSets = { base: hairBase, ssj: hairSSJ, ssj3: hairSSJ3, ssj4: hairSSJ4, ultra: hairUI };
  }

  dressGokuR6ASTD(torso, head, lArm, rArm, lLeg, rLeg, extra) {
    const skinMat = new THREE.MeshToonMaterial({ color: 0xf5c79e, gradientMap: this.toonGradient });

    // 1. STANDARDIZED ROBLOX R6 SMOOTH DOMED HEAD + CURVED-PLANE FACE DECAL (+Z, ZERO Z-FIGHTING!)
    this.buildR6Head(head, skinMat, skinMat, extra);

    // 2. TRUE FLUSH ROBLOX R6 TORSO (2:2:1 â€” 1.04 x 1.06 x 0.52) WITH CRISP INK OUTLINE!
    const torsoMesh = new THREE.Mesh(
      new THREE.BoxGeometry(1.04, 1.06, 0.52),
      this.createGokuASTDTorsoMaterials(false)
    );
    torsoMesh.position.y = 0.53;
    torsoMesh.castShadow = true;
    this.addInkOutline(torsoMesh, 1.035);
    torso.add(torsoMesh);
    extra.r6TorsoMesh = torsoMesh;

    // 3. TRUE FLUSH ROBLOX R6 ARMS (1:2:1 â€” 0.52 x 1.06 x 0.52) â€” SITTING FLUSH AGAINST TORSO SIDES!
    const armMat = this.createGokuASTDArmMaterial(false);
    [lArm, rArm].forEach((arm) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.52, 1.06, 0.52), armMat);
      m.position.y = -0.51;
      m.castShadow = true;
      this.addInkOutline(m, 1.04);
      arm.add(m);
      extra.armMeshes.push(m);
    });

    // 4. TRUE FLUSH ROBLOX R6 LEGS (1:2:1 â€” 0.52 x 1.06 x 0.52) â€” SITTING FLUSH UNDER TORSO & TOGETHER!
    const legMat = this.createGokuASTDLegMaterial(false);
    [lLeg, rLeg].forEach((leg) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.52, 1.06, 0.52), legMat);
      m.position.y = -0.53;
      m.castShadow = true;
      this.addInkOutline(m, 1.04);
      leg.add(m);
      extra.legMeshes.push(m);
    });

    // 5. ALL 4 DEDICATED CURVED-BLADE SCULPTED HAIR SETS (BASE, SSJ1/2, SSJ3, SSJ4!)
    this.buildGokuHairSets(head, extra);

    // 6. SSJ4 Curved Crimson Monkey Tail
    const tailGrp = new THREE.Group();
    const tailMat = new THREE.MeshToonMaterial({ color: 0xa81818, gradientMap: this.toonGradient });
    const t1 = this.createCurvedHairLock(1.35, 0.11, -0.45, tailMat, true);
    t1.rotation.x = -1.25;
    t1.position.set(0, 0.14, -0.26);
    tailGrp.add(t1);
    tailGrp.visible = false;
    torso.add(tailGrp);
    extra.ssj4Tail = tailGrp;

    // 7. SOFT GLOWING ANIME FLAME AURA PLANES (Like @Sabertooth11123 SSJ3!)
    const auraGrp = new THREE.Group();
    const flameTexGold = this.createFlameAuraTexture('rgba(254, 240, 138, 0.85)', 'rgba(250, 204, 21, 0.38)');
    const flameMat = new THREE.MeshBasicMaterial({
      map: flameTexGold,
      transparent: true,
      opacity: 0.82,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const p1 = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 4.0), flameMat);
    p1.position.y = 0.72;
    const p2 = p1.clone();
    p2.rotation.y = Math.PI / 2;
    auraGrp.add(p1, p2);
    auraGrp.visible = false;
    torso.add(auraGrp);
    extra.astdBackAura = auraGrp;
    extra.flameMat = flameMat;

    // 8. REAL JAGGED ZIG-ZAG ELECTRIC LIGHTNING BOLTS (SSJ2, SSJ3, SSJ4!)
    const sparks = this.createZigZagLightningGroup(0x7dd3fc);
    sparks.visible = false;
    torso.add(sparks);
    extra.ssjLightning = sparks;
  }

  // ---- STRAW TRAINING DUMMY (NGÆ¯á»œI RÆ M TEST NHÃ‚N Váº¬T!) ----
  createStrawDummyVisual() {
    const root = new THREE.Group();
    const rigRoot = new THREE.Group();
    root.add(rigRoot);

    const woodMat = new THREE.MeshToonMaterial({ color: 0x78350f, gradientMap: this.toonGradient });
    const strawMat = new THREE.MeshToonMaterial({ color: 0xeab308, gradientMap: this.toonGradient });
    const burlapMat = new THREE.MeshToonMaterial({ color: 0xd6b078, gradientMap: this.toonGradient });
    const ropeMat = new THREE.MeshToonMaterial({ color: 0x92400e });

    const hips = new THREE.Group();
    hips.position.y = 0;
    rigRoot.add(hips);
    const torso = new THREE.Group();
    hips.add(torso);

    // Wooden base stand + central wooden pole
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.85, 0.16, 12), woodMat);
    base.position.y = 0.08;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 2.4, 8), woodMat);
    pole.position.y = 1.2;
    this.addInkOutline(pole, 1.08);
    torso.add(base, pole);

    // Burlap torso sack with painted bullseye target on front!
    const tc = document.createElement('canvas');
    tc.width = 256; tc.height = 256;
    const tctx = tc.getContext('2d');
    tctx.fillStyle = '#d6b078';
    tctx.fillRect(0, 0, 256, 256);
    // Bullseye target rings
    [['#ef4444', 76], ['#ffffff', 52], ['#ef4444', 28]].forEach(([col, rad]) => {
      tctx.fillStyle = col;
      tctx.beginPath(); tctx.arc(128, 128, rad, 0, Math.PI * 2); tctx.fill();
    });
    const targetMat = new THREE.MeshToonMaterial({ map: this.setSRGB(new THREE.CanvasTexture(tc)), gradientMap: this.toonGradient });
    const sack = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.52, 1.15, 14), [targetMat, burlapMat, burlapMat]);
    sack.position.y = 1.38;
    sack.rotation.y = Math.PI;
    sack.castShadow = true;
    this.addInkOutline(sack, 1.04);
    torso.add(sack);

    // Rope tie at waist + protruding straw wisps
    const rope = new THREE.Mesh(new THREE.TorusGeometry(0.49, 0.055, 6, 16), ropeMat);
    rope.rotation.x = Math.PI / 2;
    rope.position.y = 0.92;
    torso.add(rope);

    // Crossed wooden arms with straw tufts at ends!
    const crossBar = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.95, 8), woodMat);
    crossBar.rotation.z = Math.PI / 2;
    crossBar.position.y = 1.72;
    torso.add(crossBar);
    [-1.02, 1.02].forEach((sx) => {
      const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.45, 7), strawMat);
      tuft.rotation.z = sx < 0 ? Math.PI / 2 : -Math.PI / 2;
      tuft.position.set(sx, 1.72, 0);
      torso.add(tuft);
    });

    // Burlap Head with stitched X-eyes + conical Vietnamese straw hat (NÃ³n lÃ¡ / rÆ¡m)!
    const hc = document.createElement('canvas');
    hc.width = 256; hc.height = 256;
    const hctx = hc.getContext('2d');
    hctx.fillStyle = '#e2c28b';
    hctx.fillRect(0, 0, 256, 256);
    hctx.strokeStyle = '#1c1917';
    hctx.lineWidth = 7;
    // X-stitch eyes
    [104, 152].forEach((ex) => {
      hctx.beginPath();
      hctx.moveTo(ex - 11, 108); hctx.lineTo(ex + 11, 130);
      hctx.moveTo(ex + 11, 108); hctx.lineTo(ex - 11, 130);
      hctx.stroke();
    });
    // Stitched smile
    hctx.beginPath(); hctx.moveTo(96, 162); hctx.lineTo(160, 162); hctx.stroke();
    const headMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.34, 0.56, 16),
      new THREE.MeshToonMaterial({ map: this.setSRGB(new THREE.CanvasTexture(hc)), gradientMap: this.toonGradient })
    );
    headMesh.position.y = 2.26;
    headMesh.rotation.y = Math.PI;
    this.addInkOutline(headMesh, 1.05);
    torso.add(headMesh);

    const strawHat = new THREE.Mesh(new THREE.ConeGeometry(0.76, 0.36, 16), strawMat);
    strawHat.position.y = 2.66;
    this.addInkOutline(strawHat, 1.04);
    torso.add(strawHat);

    const groundRing = new THREE.Mesh(
      new THREE.RingGeometry(0.82, 1.0, 24),
      new THREE.MeshBasicMaterial({ color: 0x4ade80, transparent: true, opacity: 0.65, depthWrite: false, side: THREE.DoubleSide })
    );
    groundRing.rotation.x = -Math.PI / 2;
    groundRing.position.y = 0.06;
    root.add(groundRing);

    const auraShell = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.1, 4), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }));
    auraShell.visible = false;
    root.add(auraShell);

    const empty = new THREE.Group();
    const dummyVisual = {
      charId: 'dummy',
      root,
      rigRoot,
      glbRoot: null,
      glbMixer: null,
      hasGLB: false,
      usingGLB: false,
      formIndex: 0,
      faceState: 'idle',
      _faceCacheKey: '',
      _hitFlashing: false,
      _savedHitFlashMats: [],
      parts: { hips, torso, headGroup: empty, leftArm: empty, rightArm: empty, leftLeg: empty, rightLeg: empty },
      extra: { hairMeshes: [], chestMeshes: [], armMeshes: [], legMeshes: [], kuramaTails: [], babylonPortals: [], luffyGear3Fists: [], guardShield: null, immortalDome: null },
      auraShell,
      groundRing,
      awakened: false
    };
    dummyVisual.setFaceExpression = (state) => this.setFaceExpression(dummyVisual, state);
    dummyVisual.setHitFlash = (active) => this.setHitFlash(dummyVisual, active);
    return dummyVisual;
  }

  // =========================================================================
  // 2. MONKEY D. LUFFY â€” HIGH-GRADE ROBLOX R6 ANIME
  //    Base (@seasdemise) -> Gear 3 -> Boundman (@aziss444)
  //    -> Snakeman (@Hazelcasts) -> Gear 5 Nika (@kittenmaster309)!
  // =========================================================================
  createLuffyFace(formIndex) {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 512;
    const ctx = c.getContext('2d');
    const cx = 256;

    ctx.fillStyle = '#f3c396';
    ctx.fillRect(0, 0, 512, 512);
    ctx.fillStyle = 'rgba(180, 108, 66, 0.16)';
    ctx.fillRect(0, 412, 512, 100);

    const isBoundman = formIndex === 2;
    const isSnakeman = formIndex === 3;
    const isGear5 = formIndex === 4;

    // Eyebrows (White curled spiral eyebrows in Gear 5, fierce dark brows in Gear 4/Snakeman!)
    if (isGear5) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 8;
      ctx.lineCap = 'round';
      [-1, 1].forEach((side) => {
        ctx.beginPath();
        ctx.arc(cx + side * 38, 224, 18, Math.PI, Math.PI * 2.15);
        ctx.stroke();
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 2.5;
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 8;
      });
    } else {
      ctx.strokeStyle = '#09090b';
      ctx.lineWidth = isBoundman || isSnakeman ? 8 : 6;
      [-1, 1].forEach((side) => {
        ctx.beginPath();
        if (isBoundman || isSnakeman) {
          ctx.moveTo(cx + side * 10, 240);
          ctx.lineTo(cx + side * 60, 212);
        } else {
          ctx.moveTo(cx + side * 14, 222);
          ctx.quadraticCurveTo(cx + side * 36, 206, cx + side * 56, 220);
        }
        ctx.stroke();
      });
    }

    // Eyes
    [-1, 1].forEach((side) => {
      const ex = cx + side * 34;
      const ey = 264;
      if (isBoundman) {
        // Boundman heavy dark rimmed eyes!
        ctx.fillStyle = '#18181b';
        ctx.beginPath();
        ctx.ellipse(ex, ey, 23, 18, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      if (isGear5) {
        ctx.ellipse(ex, ey, 19, 17, 0, 0, Math.PI * 2);
      } else if (isBoundman || isSnakeman) {
        ctx.ellipse(ex, ey + 2, 17, 11, 0, 0, Math.PI * 2);
      } else {
        ctx.ellipse(ex, ey, 17, 15, 0, 0, Math.PI * 2);
      }
      ctx.fill();
      ctx.strokeStyle = '#09090b';
      ctx.lineWidth = 4;
      ctx.stroke();

      // Iris / Pupil (Pinkish-Crimson ringed eyes in Gear 5!)
      if (isGear5) {
        ctx.fillStyle = '#f43f5e';
        ctx.beginPath();
        ctx.arc(ex, ey, 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#be123c';
        ctx.lineWidth = 2.5;
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(ex, ey, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#09090b';
        ctx.beginPath();
        ctx.arc(ex, ey, 2.2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = '#09090b';
        ctx.beginPath();
        ctx.arc(ex - side * 2, ey + 1, isBoundman ? 5.5 : 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(ex - side * 4, ey - 3, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    });

    // Iconic Curved Stitched Scar under Luffy's Left Eye (viewer right: cx + 34)!
    ctx.strokeStyle = '#3f120b';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(cx + 16, 290);
    ctx.quadraticCurveTo(cx + 36, 300, cx + 56, 287);
    ctx.stroke();
    ctx.lineWidth = 2.4;
    [25, 36, 47].forEach((ox) => {
      ctx.beginPath();
      ctx.moveTo(cx + ox, 286);
      ctx.lineTo(cx + ox, 300);
      ctx.stroke();
    });

    // Nose
    ctx.strokeStyle = '#6b3b20';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx, 282);
    ctx.lineTo(cx - 4, 302);
    ctx.stroke();

    // Mouth (Huge joyful toothy grin in Base/Gear 3/Gear 5; Fierce gritted teeth in Boundman; Stern in Snakeman!)
    ctx.strokeStyle = '#180d07';
    ctx.lineWidth = 4;
    if (formIndex === 0 || formIndex === 1 || isGear5) {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(cx - 34, 330);
      ctx.quadraticCurveTo(cx, isGear5 ? 344 : 338, cx + 34, 330);
      ctx.quadraticCurveTo(cx, isGear5 ? 386 : 374, cx - 34, 330);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Tooth divider line
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(cx - 28, 348);
      ctx.quadraticCurveTo(cx, 356, cx + 28, 348);
      ctx.stroke();
    } else if (isBoundman) {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(cx - 28, 332, 56, 24, 6) : ctx.rect(cx - 28, 332, 56, 24);
      ctx.fill();
      ctx.stroke();
      ctx.lineWidth = 2.2;
      for (let gx = -16; gx <= 16; gx += 11) {
        ctx.beginPath(); ctx.moveTo(cx + gx, 332); ctx.lineTo(cx + gx, 356); ctx.stroke();
      }
    } else {
      ctx.beginPath();
      ctx.moveTo(cx - 20, 344);
      ctx.quadraticCurveTo(cx, 338, cx + 20, 344);
      ctx.stroke();
    }

    return this.setSRGB(new THREE.CanvasTexture(c));
  }

  createLuffyTorsoMaterials(formIndex) {
    const makePanel = (drawFn) => {
      const c = document.createElement('canvas');
      c.width = 512; c.height = 512;
      const ctx = c.getContext('2d');
      drawFn(ctx);
      const tex = this.setSRGB(new THREE.CanvasTexture(c));
      return new THREE.MeshToonMaterial({ map: tex, gradientMap: this.toonGradient });
    };

    const drawChestAndXScar = (ctx, xColor = '#8c3b2b') => {
      ctx.fillStyle = '#f3c396';
      ctx.fillRect(0, 0, 512, 512);
      // Light anime chest & ab shading
      ctx.strokeStyle = '#5c3118';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(155, 165); ctx.quadraticCurveTo(256, 185, 357, 165);
      ctx.moveTo(256, 175); ctx.lineTo(256, 385);
      ctx.moveTo(195, 248); ctx.lineTo(317, 248);
      ctx.moveTo(200, 316); ctx.lineTo(312, 316);
      ctx.stroke();
      // Iconic LARGE X-SHAPED CHEST SCAR!
      ctx.strokeStyle = xColor;
      ctx.lineWidth = 26;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(170, 95); ctx.lineTo(342, 265);
      ctx.moveTo(342, 95); ctx.lineTo(170, 265);
      ctx.stroke();
      ctx.strokeStyle = '#270e07';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(170, 95); ctx.lineTo(342, 265);
      ctx.moveTo(342, 95); ctx.lineTo(170, 265);
      ctx.stroke();
    };

    if (formIndex === 2) {
      // GEAR 4 BOUNDMAN (@aziss444): Glossy Black-Crimson Flame Haki across upper chest + X-scar + yellow sash!
      const front = makePanel((ctx) => {
        drawChestAndXScar(ctx, '#7f1d1d');
        // Swirling black Haki with crimson flame border over upper shoulders/chest!
        ctx.fillStyle = '#18181b';
        ctx.strokeStyle = '#dc2626';
        ctx.lineWidth = 14;
        ctx.beginPath();
        ctx.moveTo(0, 0); ctx.lineTo(512, 0); ctx.lineTo(512, 235);
        ctx.quadraticCurveTo(420, 275, 365, 180);
        ctx.quadraticCurveTo(256, 115, 147, 180);
        ctx.quadraticCurveTo(92, 275, 0, 235);
        ctx.closePath();
        ctx.fill(); ctx.stroke();
        // Open red vest edges on extreme left & right
        ctx.fillStyle = '#b91c1c';
        ctx.fillRect(0, 190, 56, 215);
        ctx.fillRect(456, 190, 56, 215);
        // Yellow Waist Sash
        ctx.fillStyle = '#eab308';
        ctx.fillRect(0, 404, 512, 108);
        ctx.strokeStyle = '#09090b';
        ctx.lineWidth = 8;
        ctx.strokeRect(4, 404, 504, 104);
      });
      const back = makePanel((ctx) => {
        ctx.fillStyle = '#18181b';
        ctx.fillRect(0, 0, 512, 260);
        ctx.fillStyle = '#b91c1c';
        ctx.fillRect(0, 240, 512, 170);
        ctx.fillStyle = '#eab308';
        ctx.fillRect(0, 404, 512, 108);
      });
      const side = new THREE.MeshToonMaterial({ color: 0xb91c1c, gradientMap: this.toonGradient });
      return [side, side, new THREE.MeshToonMaterial({ color: 0x18181b }), side, front, back];
    }

    if (formIndex === 3) {
      // GEAR 4 SNAKEMAN (@Hazelcasts): Shirtless muscular chest + X-scar + jagged black Haki on shoulders!
      const front = makePanel((ctx) => {
        drawChestAndXScar(ctx, '#7f1d1d');
        ctx.fillStyle = '#18181b';
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.moveTo(0, 0); ctx.lineTo(175, 0); ctx.lineTo(125, 125); ctx.lineTo(65, 95); ctx.lineTo(0, 155); ctx.closePath();
        ctx.fill(); ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(512, 0); ctx.lineTo(337, 0); ctx.lineTo(387, 125); ctx.lineTo(447, 95); ctx.lineTo(512, 155); ctx.closePath();
        ctx.fill(); ctx.stroke();
        // Thin yellow waist sash over crimson shorts
        ctx.fillStyle = '#eab308';
        ctx.fillRect(0, 415, 512, 97);
        ctx.strokeStyle = '#09090b';
        ctx.lineWidth = 8;
        ctx.strokeRect(4, 415, 504, 93);
      });
      const back = makePanel((ctx) => {
        ctx.fillStyle = '#f3c396';
        ctx.fillRect(0, 0, 512, 415);
        ctx.fillStyle = '#18181b';
        ctx.fillRect(0, 0, 512, 130);
        ctx.fillStyle = '#eab308';
        ctx.fillRect(0, 415, 512, 97);
      });
      const skinSide = new THREE.MeshToonMaterial({ color: 0xf3c396, gradientMap: this.toonGradient });
      return [skinSide, skinSide, new THREE.MeshToonMaterial({ color: 0x18181b }), skinSide, front, back];
    }

    if (formIndex === 4) {
      // GEAR 5 NIKA (@kittenmaster309): All-WHITE open shirt + bare chest X-scar + DEEP PURPLE waist sash!
      const front = makePanel((ctx) => {
        drawChestAndXScar(ctx, '#b91c1c');
        // Open PURE WHITE cardigan halves with crisp grey anime folds
        ctx.fillStyle = '#f8fafc';
        ctx.strokeStyle = '#334155';
        ctx.lineWidth = 7;
        ctx.fillRect(0, 0, 148, 405); ctx.strokeRect(3, 3, 145, 402);
        ctx.fillRect(364, 0, 148, 405); ctx.strokeRect(364, 3, 145, 402);
        // Deep Purple Waist Sash!
        ctx.fillStyle = '#6b21a8';
        ctx.fillRect(0, 400, 512, 112);
        ctx.strokeStyle = '#1e1b4b';
        ctx.lineWidth = 8;
        ctx.strokeRect(4, 402, 504, 106);
        ctx.fillStyle = '#9333ea';
        ctx.fillRect(320, 415, 95, 78);
      });
      const back = makePanel((ctx) => {
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(0, 0, 512, 405);
        ctx.fillStyle = '#6b21a8';
        ctx.fillRect(0, 400, 512, 112);
      });
      const whiteSide = new THREE.MeshToonMaterial({ color: 0xf8fafc, gradientMap: this.toonGradient });
      return [whiteSide, whiteSide, whiteSide, new THREE.MeshToonMaterial({ color: 0x6b21a8 }), front, back];
    }

    // BASE & GEAR 3 (@seasdemise): Open Deep-Red Cardigan + Gold Buttons + X-Scar + Yellow Waist Sash!
    const front = makePanel((ctx) => {
      drawChestAndXScar(ctx, '#7f1d1d');
      ctx.fillStyle = '#b91c1c';
      ctx.strokeStyle = '#09090b';
      ctx.lineWidth = 7;
      ctx.fillRect(0, 0, 152, 405); ctx.strokeRect(3, 3, 149, 402);
      ctx.fillRect(360, 0, 152, 405); ctx.strokeRect(360, 3, 149, 402);
      // Gold buttons along left placket
      ctx.fillStyle = '#facc15';
      [115, 225, 335].forEach((by) => {
        ctx.beginPath(); ctx.arc(124, by, 14, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      });
      // Bright Yellow Waist Sash with gathered side tie
      ctx.fillStyle = '#eab308';
      ctx.fillRect(0, 400, 512, 112);
      ctx.strokeStyle = '#09090b';
      ctx.lineWidth = 8;
      ctx.strokeRect(4, 402, 504, 106);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(310, 412, 105, 86); ctx.strokeRect(310, 412, 105, 86);
    });
    const back = makePanel((ctx) => {
      ctx.fillStyle = '#b91c1c';
      ctx.fillRect(0, 0, 512, 405);
      ctx.fillStyle = '#eab308';
      ctx.fillRect(0, 400, 512, 112);
    });
    const redSide = new THREE.MeshToonMaterial({ color: 0xb91c1c, gradientMap: this.toonGradient });
    return [redSide, redSide, redSide, new THREE.MeshToonMaterial({ color: 0xeab308 }), front, back];
  }

  createLuffyArmMaterial(formIndex) {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 512;
    const ctx = c.getContext('2d');

    if (formIndex === 2 || formIndex === 3) {
      // Boundman & Snakeman: Bare upper arm -> GLOSSY BLACK ARMAMENT HAKI WITH CRIMSON FLAME RIM!
      ctx.fillStyle = formIndex === 2 ? '#18181b' : '#f3c396';
      ctx.fillRect(0, 0, 256, 200);
      ctx.fillStyle = '#111116';
      ctx.fillRect(0, 195, 256, 317);
      // Crimson red Haki flame transition border & glowing rim!
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.moveTo(0, 200); ctx.lineTo(64, 165); ctx.lineTo(128, 210); ctx.lineTo(192, 165); ctx.lineTo(256, 200);
      ctx.stroke();
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = 10;
      ctx.strokeRect(5, 200, 246, 306);
    } else if (formIndex === 4) {
      // Gear 5: White 3/4 sleeve -> bare skin forearm
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, 0, 256, 310);
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 7;
      ctx.strokeRect(3, 3, 250, 305);
      ctx.fillStyle = '#f3c396';
      ctx.fillRect(0, 310, 256, 202);
    } else {
      // Base & Gear 3 (@seasdemise): Deep-red 3/4 sleeve with ruffled edge -> bare skin forearm
      ctx.fillStyle = '#b91c1c';
      ctx.fillRect(0, 0, 256, 325);
      ctx.strokeStyle = '#09090b';
      ctx.lineWidth = 7;
      ctx.strokeRect(3, 3, 250, 320);
      ctx.fillStyle = '#f3c396';
      ctx.fillRect(0, 325, 256, 187);
    }

    const tex = this.setSRGB(new THREE.CanvasTexture(c));
    return new THREE.MeshToonMaterial({ map: tex, gradientMap: this.toonGradient });
  }

  createLuffyLegMaterial(formIndex) {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 512;
    const ctx = c.getContext('2d');
    // Shorts color: Dark Navy (Base/G3/Boundman), Crimson Red (Snakeman @Hazelcasts!), Pure White (Gear 5!)
    const shortCol = formIndex === 4 ? '#f8fafc' : (formIndex === 3 ? '#b91c1c' : '#1e3a8a');
    ctx.fillStyle = shortCol;
    ctx.fillRect(0, 0, 256, 285);
    ctx.strokeStyle = '#09090b';
    ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(85, 25); ctx.lineTo(115, 265); ctx.moveTo(185, 40); ctx.lineTo(155, 265); ctx.stroke();
    // Fluffy White Rolled Cuff!
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 275, 256, 54);
    ctx.strokeRect(3, 275, 250, 54);
    // Bare shin (or black/crimson Haki feet in Snakeman!)
    ctx.fillStyle = '#f3c396';
    ctx.fillRect(0, 329, 256, 183);
    if (formIndex === 3) {
      ctx.fillStyle = '#18181b';
      ctx.fillRect(0, 405, 256, 107);
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 10;
      ctx.strokeRect(5, 408, 246, 100);
    } else {
      // Classic Brown Straw Sandals!
      ctx.fillStyle = '#78350f';
      ctx.fillRect(0, 456, 256, 56);
      ctx.strokeStyle = '#451a03';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(20, 456); ctx.lineTo(128, 418); ctx.lineTo(236, 456);
      ctx.stroke();
    }
    const tex = this.setSRGB(new THREE.CanvasTexture(c));
    return new THREE.MeshToonMaterial({ map: tex, gradientMap: this.toonGradient });
  }

  // Smooth rounded hair strand (8 radial sides, gentle curve, soft tip â€” no harsh sharp spikes!)
  createSmoothHairStrand(length, width, curveAmount, material) {
    const geo = new THREE.CylinderGeometry(width * 0.22, width, length, 8, 6, false);
    geo.translate(0, length / 2, 0);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const t = Math.max(0, Math.min(1, y / length));
      const profile = Math.sin(Math.pow(1 - t, 0.55) * Math.PI * 0.9) * 0.85 + 0.25 * (1 - t);
      pos.setXYZ(i, x * profile, y, z * profile * 0.78 + curveAmount * t * t);
    }
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, material);
    mesh.castShadow = true;
    const out = new THREE.Mesh(geo, this.inkOutlineMat);
    out.scale.set(1.06, 1.02, 1.06);
    mesh.add(out);
    return mesh;
  }

  buildLuffyHairSets(head, extra) {
    const blackMat = new THREE.MeshToonMaterial({ color: 0x161820, gradientMap: this.toonGradient });
    const whiteNikaMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xe2e8f0,
      emissiveIntensity: 0.58,
      roughness: 0.22,
      metalness: 0.08
    });

    const makeCap = (mat, scaleY = 0.82) => {
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.39, 20, 14), mat);
      cap.position.set(0, 0.52, -0.02);
      cap.scale.set(1.04, scaleY, 1.04);
      this.addInkOutline(cap, 1.05);
      return cap;
    };

    // SET 0: Base / Gear 3 / Boundman â€” compact, smooth, softly draped black locks (@seasdemise!)
    const hairBase = new THREE.Group();
    hairBase.add(makeCap(blackMat, 0.84));
    // Soft rounded bangs gently hugging forehead & sides (compact, smooth, NOT spiky!)
    const baseStrands = [
      // Gentle forehead bangs draping down smoothly
      [0.0, 0.62, 0.30, 2.75, 0, 0.05, 0.28, 0.085, 0.12],
      [0.14, 0.61, 0.28, 2.65, 0, -0.22, 0.30, 0.085, 0.12],
      [-0.14, 0.61, 0.28, 2.65, 0, 0.22, 0.30, 0.085, 0.12],
      [0.25, 0.57, 0.20, 2.55, 0, -0.45, 0.32, 0.08, 0.10],
      [-0.25, 0.57, 0.20, 2.55, 0, 0.45, 0.32, 0.08, 0.10],
      // Soft side & back tousled locks hugging head tightly
      [0.34, 0.52, 0.02, 2.35, 0, -0.72, 0.32, 0.09, 0.10],
      [-0.34, 0.52, 0.02, 2.35, 0, 0.72, 0.32, 0.09, 0.10],
      [0.26, 0.54, -0.22, -2.35, 0, -0.45, 0.34, 0.095, -0.10],
      [-0.26, 0.54, -0.22, -2.35, 0, 0.45, 0.34, 0.095, -0.10],
      [0.0, 0.56, -0.30, -2.45, 0, 0, 0.35, 0.11, -0.12],
      // Subtle soft crown tufts
      [0.08, 0.74, -0.04, -0.25, 0, -0.35, 0.26, 0.09, -0.10],
      [-0.10, 0.74, -0.04, -0.25, 0, 0.38, 0.25, 0.09, -0.10]
    ];
    baseStrands.forEach(([x, y, z, rx, ry, rz, len, w, curve]) => {
      const s = this.createSmoothHairStrand(len, w, curve, blackMat);
      s.position.set(x, y, z);
      s.rotation.set(rx, ry, rz);
      hairBase.add(s);
    });
    head.add(hairBase);

    // SET 1: Snakeman â€” smooth slender wavy flame locks rising gracefully (@Hazelcasts!)
    const hairSnake = new THREE.Group();
    hairSnake.add(makeCap(blackMat, 0.86));
    const snakeStrands = [
      [0, 0.70, -0.02, -0.12, 0, 0, 0.76, 0.14, -0.26],
      [0.18, 0.66, -0.02, -0.08, 0, -0.35, 0.68, 0.125, -0.22],
      [-0.18, 0.66, -0.02, -0.08, 0, 0.35, 0.68, 0.125, -0.22],
      [0.28, 0.52, -0.04, 0, 0, -0.72, 0.56, 0.115, -0.18],
      [-0.28, 0.52, -0.04, 0, 0, 0.72, 0.56, 0.115, -0.18],
      [0.24, 0.48, 0.08, 2.55, 0, -0.4, 0.52, 0.10, 0.15],
      [-0.24, 0.48, 0.08, 2.55, 0, 0.4, 0.52, 0.10, 0.15],
      [0, 0.62, 0.30, 2.7, 0, 0.05, 0.32, 0.085, 0.11]
    ];
    snakeStrands.forEach(([x, y, z, rx, ry, rz, len, w, curve]) => {
      const s = this.createSmoothHairStrand(len, w, curve, blackMat);
      s.position.set(x, y, z);
      s.rotation.set(rx, ry, rz);
      hairSnake.add(s);
    });
    hairSnake.visible = false;
    head.add(hairSnake);

    // SET 2: Gear 5 Nika â€” soft puffy white cloud-curls & silky flame wisps (@kittenmaster309!)
    const hairG5 = new THREE.Group();
    hairG5.add(makeCap(whiteNikaMat, 0.88));
    // Soft cloud curl puffs framing crown & temples
    const puffPos = [
      [0, 0.78, 0.02, 0.24], [0.22, 0.72, 0.04, 0.20], [-0.22, 0.72, 0.04, 0.20],
      [0.32, 0.58, 0.0, 0.17], [-0.32, 0.58, 0.0, 0.17], [0, 0.68, -0.22, 0.24]
    ];
    puffPos.forEach(([x, y, z, r]) => {
      const pf = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 12), whiteNikaMat);
      pf.position.set(x, y, z);
      this.addInkOutline(pf, 1.05);
      hairG5.add(pf);
    });
    // Graceful sleek white swirling flame wisps
    const g5Strands = [
      [0, 0.78, -0.02, -0.1, 0, 0.08, 0.72, 0.14, -0.32],
      [0.20, 0.72, -0.02, -0.08, 0, -0.45, 0.64, 0.125, -0.26],
      [-0.20, 0.72, -0.02, -0.08, 0, 0.45, 0.64, 0.125, -0.26],
      [0.14, 0.62, 0.29, 2.62, 0, -0.28, 0.30, 0.085, 0.14],
      [-0.14, 0.62, 0.29, 2.62, 0, 0.28, 0.30, 0.085, 0.14]
    ];
    g5Strands.forEach(([x, y, z, rx, ry, rz, len, w, curve]) => {
      const s = this.createSmoothHairStrand(len, w, curve, whiteNikaMat);
      s.position.set(x, y, z);
      s.rotation.set(rx, ry, rz);
      hairG5.add(s);
    });
    hairG5.visible = false;
    head.add(hairG5);

    extra.luffyHairSets = { base: hairBase, snake: hairSnake, gear5: hairG5 };
  }

  dressLuffyR6(torso, head, lArm, rArm, lLeg, rLeg, extra) {
    const skinMat = new THREE.MeshToonMaterial({ color: 0xf3c396, gradientMap: this.toonGradient });

    // 1. Standardized Flush Roblox R6 Domed Head + Curved-Plane Luffy Face Decal
    this.buildR6Head(head, skinMat, skinMat, extra);

    // 2. Flush Roblox R6 Torso (2:2:1 â€” 1.04 x 1.06 x 0.52)
    const torsoMesh = new THREE.Mesh(new THREE.BoxGeometry(1.04, 1.06, 0.52), this.createLuffyTorsoMaterials(0));
    torsoMesh.position.y = 0.53;
    torsoMesh.castShadow = true;
    this.addInkOutline(torsoMesh, 1.035);
    torso.add(torsoMesh);
    extra.r6TorsoMesh = torsoMesh;

    // 3. Iconic Straw Hat Hanging Neatly on Back of Neck (visible in Base & Gear 3!)
    const hatGrp = new THREE.Group();
    const strawMat = new THREE.MeshToonMaterial({ color: 0xfde047, gradientMap: this.toonGradient });
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.64, 0.05, 18), strawMat);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.34, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), strawMat);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.09, 14), new THREE.MeshToonMaterial({ color: 0xdc2626 }));
    band.position.y = 0.06;
    hatGrp.add(brim, dome, band);
    hatGrp.rotation.x = -Math.PI * 0.42;
    hatGrp.position.set(0, 0.78, -0.34);
    torso.add(hatGrp);
    extra.luffyHat = hatGrp;

    // 4. Flush Roblox R6 Arms (1:2:1 â€” 0.52 x 1.06 x 0.52) + Hidden Gear 3 Giant Glossy Haki Fists!
    const armMat = this.createLuffyArmMaterial(0);
    const giantHakiMat = new THREE.MeshStandardMaterial({ color: 0x18181b, emissive: 0x991b1b, emissiveIntensity: 0.45, metalness: 0.55, roughness: 0.2 });
    [lArm, rArm].forEach((arm) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.52, 1.06, 0.52), armMat);
      m.position.y = -0.51;
      m.castShadow = true;
      this.addInkOutline(m, 1.04);
      arm.add(m);
      extra.armMeshes.push(m);

      // Gear 3 Giant Inflated Armament Haki Fist!
      const gf = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.96, 0.92), giantHakiMat);
      gf.position.y = -1.06;
      this.addInkOutline(gf, 1.05);
      gf.visible = false;
      arm.add(gf);
      extra.luffyGear3Fists.push(gf);
    });

    // 5. Flush Roblox R6 Legs (1:2:1 â€” 0.52 x 1.06 x 0.52)
    const legMat = this.createLuffyLegMaterial(0);
    [lLeg, rLeg].forEach((leg) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.52, 1.06, 0.52), legMat);
      m.position.y = -0.53;
      m.castShadow = true;
      this.addInkOutline(m, 1.04);
      leg.add(m);
      extra.legMeshes.push(m);
    });

    // 6. All 3 Luffy Hair Sets (Base, Snakeman, Gear 5 White Curls!)
    this.buildLuffyHairSets(head, extra);

    // 7. Sculpted Puffy White Steam / Hagoromo Cloud Scarf (Boundman, Snakeman & Gear 5!)
    const scarfGrp = new THREE.Group();
    const cloudMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.86 });
    const arcPts = [
      new THREE.Vector3(-0.98, 0.55, 0.35),
      new THREE.Vector3(-1.12, 1.25, -0.18),
      new THREE.Vector3(-0.62, 1.92, -0.32),
      new THREE.Vector3(0.0, 2.08, -0.36),
      new THREE.Vector3(0.62, 1.92, -0.32),
      new THREE.Vector3(1.12, 1.25, -0.18),
      new THREE.Vector3(0.98, 0.55, 0.35)
    ];
    const scarfTube = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(arcPts), 24, 0.19, 8, false),
      cloudMat
    );
    scarfGrp.add(scarfTube);
    // Puffy cloud puffs along the Hagoromo ring
    arcPts.forEach((pt) => {
      const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 1), cloudMat);
      puff.position.copy(pt);
      scarfGrp.add(puff);
    });
    scarfGrp.visible = false;
    torso.add(scarfGrp);
    extra.luffyScarf = scarfGrp;

    // 8. Soft Glowing Flame/Steam Aura Planes (Red-Black Haki in Gear 4/Snakeman, Pure White-Gold in Gear 5!)
    const auraGrp = new THREE.Group();
    const flameMat = new THREE.MeshBasicMaterial({
      map: this.createFlameAuraTexture('rgba(255, 255, 255, 0.85)', 'rgba(220, 38, 38, 0.45)'),
      transparent: true,
      opacity: 0.8,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const p1 = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 3.8), flameMat);
    p1.position.y = 0.72;
    const p2 = p1.clone(); p2.rotation.y = Math.PI / 2;
    auraGrp.add(p1, p2);
    auraGrp.visible = false;
    torso.add(auraGrp);
    extra.astdBackAura = auraGrp;
    extra.flameMat = flameMat;
  }

  // =========================================================================
  // 3. NARUTO UZUMAKI â€” HIGH-GRADE FLUSH ROBLOX R6
  //    Base Shippuden -> Sage Mode -> 4-Tails V2 -> 8-Tails Skeleton -> Kurama KCM2!
  // =========================================================================
  createNarutoR6Materials(formIndex = 0) {
    const mk = (drawFn, emissiveHex = 0x000000, emInt = 0) => {
      const c = document.createElement('canvas');
      c.width = 512; c.height = 512;
      const ctx = c.getContext('2d');
      drawFn(ctx);
      const tex = this.setSRGB(new THREE.CanvasTexture(c));
      if (emInt > 0) {
        return new THREE.MeshStandardMaterial({
          map: tex,
          emissive: new THREE.Color(emissiveHex),
          emissiveMap: tex,
          emissiveIntensity: emInt,
          roughness: 0.45,
          metalness: 0.05
        });
      }
      return new THREE.MeshToonMaterial({ map: tex, gradientMap: this.toonGradient });
    };

    if (formIndex === 2) {
      // 4-TAILS VERSION 2: Bubbling Dark Blood-Crimson Chakra Cloak
      const darkBlood = mk((ctx) => {
        const g = ctx.createLinearGradient(0, 0, 512, 512);
        g.addColorStop(0, '#3b0707'); g.addColorStop(0.5, '#7f1d1d'); g.addColorStop(1, '#2a0505');
        ctx.fillStyle = g; ctx.fillRect(0, 0, 512, 512);
        ctx.strokeStyle = '#ef4444'; ctx.lineWidth = 10;
        for (let y = 40; y < 480; y += 76) {
          ctx.beginPath(); ctx.moveTo(0, y); ctx.quadraticCurveTo(256, y - 34, 512, y); ctx.stroke();
        }
        ctx.strokeStyle = '#09090b'; ctx.lineWidth = 14; ctx.strokeRect(6, 6, 500, 500);
      }, 0xb91c1c, 0.85);
      return { torsoMats: [darkBlood, darkBlood, darkBlood, darkBlood, darkBlood, darkBlood], armMat: darkBlood, legMat: darkBlood };
    }

    if (formIndex === 3) {
      // 8-TAILS: Exposed Crimson-Orange Beast Muscle
      const muscleRed = mk((ctx) => {
        ctx.fillStyle = '#991b1b'; ctx.fillRect(0, 0, 512, 512);
        ctx.strokeStyle = '#fb923c'; ctx.lineWidth = 12;
        for (let i = 0; i < 8; i++) {
          ctx.beginPath(); ctx.moveTo(0, i * 68); ctx.quadraticCurveTo(256, i * 68 + 38, 512, i * 68); ctx.stroke();
        }
        ctx.strokeStyle = '#450a0a'; ctx.lineWidth = 14; ctx.strokeRect(6, 6, 500, 500);
      }, 0xea580c, 0.90);
      return { torsoMats: [muscleRed, muscleRed, muscleRed, muscleRed, muscleRed, muscleRed], armMat: muscleRed, legMat: muscleRed };
    }

    if (formIndex === 4) {
      // KURAMA LINK MODE (KCM2): Radiant Golden Chakra Cloak + Black Six-Magatama Seal Collar!
      const kcmFront = mk((ctx) => {
        const g = ctx.createLinearGradient(0, 0, 512, 512);
        g.addColorStop(0, '#fef08a'); g.addColorStop(0.5, '#facc15'); g.addColorStop(1, '#f97316');
        ctx.fillStyle = g; ctx.fillRect(0, 0, 512, 512);
        // Iconic black KCM2 collar & 6 magatama seal beads + center seal spiral!
        ctx.strokeStyle = '#09090b'; ctx.lineWidth = 14;
        ctx.beginPath(); ctx.arc(256, 36, 130, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
        ctx.fillStyle = '#09090b';
        for (let m = 0; m < 6; m++) {
          const a = 0.22 * Math.PI + (m / 5) * 0.56 * Math.PI;
          ctx.beginPath(); ctx.arc(256 + Math.cos(a) * 130, 36 + Math.sin(a) * 130, 14, 0, Math.PI * 2); ctx.fill();
        }
        // Center jacket split & stomach seal swirl
        ctx.lineWidth = 12;
        ctx.beginPath(); ctx.moveTo(256, 166); ctx.lineTo(256, 500); ctx.stroke();
        ctx.beginPath(); ctx.arc(256, 315, 42, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = '#09090b'; ctx.lineWidth = 14; ctx.strokeRect(6, 6, 500, 500);
      }, 0xf97316, 1.05);
      const kcmBack = mk((ctx) => {
        ctx.fillStyle = '#facc15'; ctx.fillRect(0, 0, 512, 512);
        ctx.strokeStyle = '#09090b'; ctx.lineWidth = 16;
        ctx.beginPath(); ctx.arc(256, 220, 82, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath(); ctx.arc(256, 220, 44, 0, Math.PI * 1.6); ctx.stroke();
        ctx.strokeRect(6, 6, 500, 500);
      }, 0xf97316, 1.05);
      const kcmLimb = mk((ctx) => {
        ctx.fillStyle = '#fde047'; ctx.fillRect(0, 0, 512, 512);
        ctx.strokeStyle = '#09090b'; ctx.lineWidth = 14;
        ctx.beginPath(); ctx.moveTo(0, 180); ctx.lineTo(512, 210); ctx.moveTo(0, 340); ctx.lineTo(512, 310); ctx.stroke();
        ctx.strokeRect(6, 6, 500, 500);
      }, 0xf97316, 1.0);
      return { torsoMats: [kcmLimb, kcmLimb, kcmLimb, kcmLimb, kcmFront, kcmBack], armMat: kcmLimb, legMat: kcmLimb };
    }

    // BASE & SAGE MODE: Iconic Naruto Shippuden Black-and-Orange Tracksuit Jacket + Uzumaki Back Crest!
    const front = mk((ctx) => {
      ctx.fillStyle = '#f97316'; ctx.fillRect(0, 0, 512, 512);
      // Black upper chest & shoulders
      ctx.fillStyle = '#18181b'; ctx.fillRect(0, 0, 512, 220);
      // White high collar & center zipper
      ctx.fillStyle = '#f8fafc'; ctx.fillRect(242, 0, 28, 496);
      ctx.fillStyle = '#18181b'; ctx.fillRect(253, 0, 6, 496);
      // Black hem trim at bottom
      ctx.fillStyle = '#18181b'; ctx.fillRect(0, 446, 512, 66);
      ctx.strokeStyle = '#09090b'; ctx.lineWidth = 10; ctx.strokeRect(6, 6, 500, 500);
    });
    const back = mk((ctx) => {
      ctx.fillStyle = '#f97316'; ctx.fillRect(0, 0, 512, 512);
      ctx.fillStyle = '#18181b'; ctx.fillRect(0, 0, 512, 185);
      // Iconic Red Uzumaki Swirl Crest on Back!
      ctx.fillStyle = '#dc2626';
      ctx.beginPath(); ctx.arc(256, 260, 82, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 12;
      ctx.beginPath(); ctx.arc(256, 260, 50, 0, Math.PI * 1.65); ctx.stroke();
      ctx.beginPath(); ctx.arc(256, 260, 22, 0, Math.PI * 1.5); ctx.stroke();
      ctx.fillStyle = '#18181b'; ctx.fillRect(0, 446, 512, 66);
      ctx.strokeStyle = '#09090b'; ctx.lineWidth = 10; ctx.strokeRect(6, 6, 500, 500);
    });
    const armMat = mk((ctx) => {
      ctx.fillStyle = '#18181b'; ctx.fillRect(0, 0, 512, 195);
      ctx.fillStyle = '#f97316'; ctx.fillRect(0, 195, 512, 195);
      ctx.fillStyle = '#18181b'; ctx.fillRect(0, 355, 512, 40);
      ctx.fillStyle = '#f4caa2'; ctx.fillRect(0, 395, 512, 117);
      // Red Uzumaki shoulder spiral patch
      ctx.fillStyle = '#dc2626'; ctx.beginPath(); ctx.arc(256, 98, 42, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#09090b'; ctx.lineWidth = 10; ctx.strokeRect(6, 6, 500, 500);
    });
    const legMat = mk((ctx) => {
      ctx.fillStyle = '#f97316'; ctx.fillRect(0, 0, 512, 370);
      // White shinobi thigh bandage wrap + black kunai holster strap
      ctx.fillStyle = '#f8fafc'; ctx.fillRect(0, 110, 512, 72);
      ctx.fillStyle = '#18181b'; ctx.fillRect(0, 132, 512, 28);
      // Black shinobi sandals + exposed skin toes
      ctx.fillStyle = '#18181b'; ctx.fillRect(0, 370, 512, 142);
      ctx.fillStyle = '#f4caa2'; ctx.fillRect(140, 446, 232, 58);
      ctx.strokeStyle = '#09090b'; ctx.lineWidth = 10; ctx.strokeRect(6, 6, 500, 500);
    });
    const sideMat = new THREE.MeshToonMaterial({ color: 0xf97316, gradientMap: this.toonGradient });
    const topMat = new THREE.MeshToonMaterial({ color: 0x18181b, gradientMap: this.toonGradient });
    return { torsoMats: [sideMat, sideMat, topMat, topMat, front, back], armMat, legMat };
  }

  dressNarutoR6(torso, head, lArm, rArm, lLeg, rLeg, extra) {
    const skinMat = new THREE.MeshToonMaterial({ color: 0xf4caa2, gradientMap: this.toonGradient });
    const navyMat = new THREE.MeshToonMaterial({ color: 0x1e3a8a, gradientMap: this.toonGradient });
    const metalMat = new THREE.MeshStandardMaterial({ color: 0xd4d4d8, metalness: 0.85, roughness: 0.22 });
    const blondeMat = new THREE.MeshToonMaterial({ color: 0xfacc15, gradientMap: this.toonGradient });
    const mats = this.createNarutoR6Materials(0);

    // 1. Standardized Flush Roblox R6 Domed Head + Curved-Plane Naruto Face Decal (Whiskers + Dynamic Eyes!)
    this.buildR6Head(head, skinMat, blondeMat, extra);

    // 2. Iconic Konoha Forehead Protector Headband (r=0.388 > 0.375 face decal -> ZERO Z-fighting!)
    const headband = new THREE.Mesh(
      new THREE.CylinderGeometry(0.388, 0.388, 0.13, 24, 1, true),
      navyMat
    );
    headband.position.y = 0.50;
    head.add(headband);
    const metalPlate = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.11, 0.05), metalMat);
    metalPlate.position.set(0, 0.50, 0.382);
    this.addInkOutline(metalPlate, 1.05);
    head.add(metalPlate);

    // 3. Sculpted Spiky Golden-Blonde Anime Hair (Curved Hair Locks!)
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.385, 18, 12), blondeMat);
    cap.position.set(0, 0.57, -0.02);
    cap.scale.set(1.06, 0.78, 1.06);
    this.addInkOutline(cap, 1.05);
    head.add(cap);
    extra.hairMeshes.push(cap);
    extra.narutoHairMat = blondeMat;

    const narutoLocks = [
      [0.0, 0.72, -0.02, -0.10, 0, 0.02, 0.68, 0.18, -0.22],
      [0.20, 0.66, -0.02, -0.06, 0, -0.45, 0.66, 0.17, -0.20],
      [-0.20, 0.66, -0.02, -0.06, 0, 0.45, 0.66, 0.17, -0.20],
      [0.32, 0.54, -0.04, 0.0, 0, -0.88, 0.58, 0.15, -0.16],
      [-0.32, 0.54, -0.04, 0.0, 0, 0.88, 0.58, 0.15, -0.16],
      [0.0, 0.62, -0.22, -0.58, 0, 0.0, 0.64, 0.19, -0.22],
      [0.22, 0.56, -0.20, -0.55, 0, -0.38, 0.58, 0.16, -0.18],
      [-0.22, 0.56, -0.20, -0.55, 0, 0.38, 0.58, 0.16, -0.18],
      // Iconic cheek-framing blonde bangs below headband!
      [0.28, 0.48, 0.24, 2.55, 0, -0.35, 0.36, 0.095, 0.12],
      [-0.28, 0.48, 0.24, 2.55, 0, 0.35, 0.36, 0.095, 0.12],
      [0.14, 0.58, 0.28, 2.52, 0, -0.18, 0.30, 0.09, 0.10],
      [-0.14, 0.58, 0.28, 2.52, 0, 0.18, 0.30, 0.09, 0.10]
    ];
    narutoLocks.forEach(([x, y, z, rx, ry, rz, len, w, curve]) => {
      const l = this.createCurvedHairLock(len, w, curve, blondeMat, true);
      l.position.set(x, y, z);
      l.rotation.set(rx, ry, rz);
      head.add(l);
      extra.hairMeshes.push(l);
    });

    // 4. Flush Roblox R6 Torso (2:2:1 â€” 1.04 x 1.06 x 0.52)
    const torsoMesh = new THREE.Mesh(new THREE.BoxGeometry(1.04, 1.06, 0.52), mats.torsoMats);
    torsoMesh.position.y = 0.53;
    torsoMesh.castShadow = true;
    this.addInkOutline(torsoMesh, 1.035);
    torso.add(torsoMesh);
    extra.r6TorsoMesh = torsoMesh;
    extra.chestMeshes.push(torsoMesh);

    // 5. Flush Roblox R6 Arms (1:2:1 â€” 0.52 x 1.06 x 0.52)
    [lArm, rArm].forEach((arm) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.52, 1.06, 0.52), mats.armMat);
      m.position.y = -0.51;
      m.castShadow = true;
      this.addInkOutline(m, 1.04);
      arm.add(m);
      extra.armMeshes.push(m);
    });

    // 6. Flush Roblox R6 Legs (1:2:1 â€” 0.52 x 1.06 x 0.52)
    [lLeg, rLeg].forEach((leg) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.52, 1.06, 0.52), mats.legMat);
      m.position.y = -0.53;
      m.castShadow = true;
      this.addInkOutline(m, 1.04);
      leg.add(m);
      extra.legMeshes.push(m);
    });

    // 7. 9 Articulated Fox Tails (4 in 4-Tail, 8 in 8-Tail, 9 in KCM2!)
    for (let t = 0; t < 9; t++) {
      const tail = new THREE.Mesh(
        new THREE.ConeGeometry(0.18, 2.55, 6),
        new THREE.MeshBasicMaterial({ color: 0xb91c1c, transparent: true, opacity: 0.85 })
      );
      const spread = (t - 4) * 0.26;
      tail.position.set(Math.sin(spread) * 0.9, 0.55 + Math.abs(t - 4) * 0.05, -0.88);
      tail.rotation.x = -1.12;
      tail.rotation.z = -spread * 1.05;
      tail.visible = false;
      torso.add(tail);
      extra.kuramaTails.push(tail);
    }

    // 8. SAGE MODE (TiÃªn NhÃ¢n Thuáº­t): Red-Black Flame Cloak + Giant Summoning Scroll on Back!
    const sageGroup = new THREE.Group();
    const sageCape = new THREE.Mesh(
      new THREE.BoxGeometry(1.18, 1.32, 0.12),
      new THREE.MeshToonMaterial({ color: 0xdc2626, gradientMap: this.toonGradient })
    );
    sageCape.position.set(0, 0.16, -0.32);
    sageCape.rotation.x = 0.14;
    this.addInkOutline(sageCape, 1.035);
    const scrollCyl = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.18, 1.38, 10),
      new THREE.MeshToonMaterial({ color: 0x991b1b, gradientMap: this.toonGradient })
    );
    scrollCyl.rotation.z = Math.PI / 2;
    scrollCyl.position.set(0, 0.56, -0.44);
    const scrollCapL = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.12, 10), new THREE.MeshToonMaterial({ color: 0xfef3c7 }));
    scrollCapL.rotation.z = Math.PI / 2;
    scrollCapL.position.set(-0.70, 0.56, -0.44);
    const scrollCapR = scrollCapL.clone();
    scrollCapR.position.x = 0.70;
    sageGroup.add(sageCape, scrollCyl, scrollCapL, scrollCapR);
    sageGroup.visible = false;
    torso.add(sageGroup);
    extra.sageCloak = sageGroup;

    // 9. 8-TAILS TRANSFORMATION: Exposed White Fox Ribcage + Fox Skull Mask!
    const skelGroup = new THREE.Group();
    const boneMat = new THREE.MeshToonMaterial({ color: 0xf8fafc, gradientMap: this.toonGradient });
    for (let r = 0; r < 3; r++) {
      const rib = new THREE.Mesh(new THREE.TorusGeometry(0.60, 0.06, 6, 14, Math.PI * 1.3), boneMat);
      rib.position.set(0, 0.34 + r * 0.26, 0.04);
      rib.rotation.x = Math.PI / 2;
      rib.rotation.z = -Math.PI * 0.15;
      skelGroup.add(rib);
    }
    const skullSnout = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.68, 5), boneMat);
    skullSnout.rotation.x = Math.PI / 2;
    skullSnout.position.set(0, 1.36, 0.44);
    skelGroup.add(skullSnout);
    skelGroup.visible = false;
    torso.add(skelGroup);
    extra.eightTailsSkeleton = skelGroup;

    // 10. Glowing Flame Aura Planes (Crimson for 4-8 Tails, Radiant Gold for KCM2!)
    const auraGrp = new THREE.Group();
    const flameMat = new THREE.MeshBasicMaterial({
      map: this.createFlameAuraTexture('rgba(254, 240, 138, 0.90)', 'rgba(249, 115, 22, 0.46)'),
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const p1 = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 3.8), flameMat);
    p1.position.y = 0.72;
    const p2 = p1.clone(); p2.rotation.y = Math.PI / 2;
    auraGrp.add(p1, p2);
    auraGrp.visible = false;
    torso.add(auraGrp);
    extra.astdBackAura = auraGrp;
    extra.flameMat = flameMat;
  }

  // =========================================================================
  // 4. GILGAMESH â€” KING OF HEROES (FORM 1: FULL GOLDEN ARMOR + MASSIVE SPIKED PAULDRONS
  //    & FORM 2: SHIRTLESS BABYLONIAN MARKINGS, SPIKED NECKLACE, SILVER CHAINS & CRIMSON SKIRT!)
  // =========================================================================
  createGilgameshFace(formIndex = 0) {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 512;
    const ctx = c.getContext('2d');
    const cx = 256;
    const isForm2 = formIndex >= 1;

    // Warm matte tan-peach skin matching exact close-up reference (#cfa17d)
    ctx.fillStyle = isForm2 ? '#dbb08e' : '#cfa17d';
    ctx.fillRect(0, 0, 512, 512);
    // Soft warm shading along bottom jawline
    const jawG = ctx.createLinearGradient(0, 400, 0, 512);
    jawG.addColorStop(0, 'rgba(115, 68, 42, 0)');
    jawG.addColorStop(1, 'rgba(98, 54, 30, 0.28)');
    ctx.fillStyle = jawG;
    ctx.fillRect(0, 400, 512, 112);

    // Exact clean golden widow's peak V-hairline at top (clean open forehead & temples, NO boxy cheek bars!)
    ctx.fillStyle = '#c99f2a';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(512, 0);
    ctx.lineTo(512, 136);
    ctx.lineTo(356, 134);
    ctx.lineTo(cx, 168); // Crisp low central widow's peak V-point!
    ctx.lineTo(156, 134);
    ctx.lineTo(0, 136);
    ctx.closePath();
    ctx.fill();

    if (!isForm2) {
      // === FORM 1 EXACT CLOSE-UP FACE (1:1 Match to reference!) ===
      // 1. Soft warm brown eye-socket / brow furrow shadows directly under inner brows
      [-1, 1].forEach((s) => {
        const sg = ctx.createRadialGradient(cx + s * 36, 250, 6, cx + s * 42, 250, 38);
        sg.addColorStop(0, 'rgba(110, 62, 34, 0.42)');
        sg.addColorStop(1, 'rgba(110, 62, 34, 0)');
        ctx.fillStyle = sg;
        ctx.fillRect(cx + s * 42 - 42, 218, 84, 56);
      });

      // 2. Very low, subtly furrowed, calm aristocratic eyebrows
      ctx.fillStyle = '#6e4729';
      [-1, 1].forEach((s) => {
        ctx.beginPath();
        ctx.moveTo(cx + s * 14, 240);
        ctx.lineTo(cx + s * 68, 229);
        ctx.lineTo(cx + s * 72, 234);
        ctx.lineTo(cx + s * 16, 246);
        ctx.closePath();
        ctx.fill();
      });

      // 3. Narrow, cold, half-lidded horizontal piercing dark-crimson eyes!
      [-1, 1].forEach((s) => {
        const ex = cx + s * 46;
        const ey = 258;
        // Narrow sclera
        ctx.fillStyle = '#f8f2ee';
        ctx.beginPath();
        ctx.moveTo(ex - s * 22, ey - 2);
        ctx.lineTo(ex + s * 24, ey - 5);
        ctx.lineTo(ex + s * 20, ey + 8);
        ctx.lineTo(ex - s * 18, ey + 8);
        ctx.closePath();
        ctx.fill();

        // Deep dark-crimson iris (slightly hooded under flat heavy upper eyelid)
        ctx.fillStyle = '#7c1719';
        ctx.beginPath();
        ctx.arc(ex, ey + 2, 9.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#a82024';
        ctx.beginPath();
        ctx.arc(ex, ey + 3.5, 5.2, 0, Math.PI * 2);
        ctx.fill();
        // Dark pupil + tiny crisp catchlight
        ctx.fillStyle = '#140908';
        ctx.beginPath();
        ctx.arc(ex, ey + 2, 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(ex - s * 3.5, ey - 0.5, 1.8, 0, Math.PI * 2);
        ctx.fill();

        // Heavy flat dark upper eyelid casting shadow over top of eye
        ctx.fillStyle = '#24140e';
        ctx.beginPath();
        ctx.moveTo(ex - s * 24, ey - 4);
        ctx.lineTo(ex + s * 26, ey - 7);
        ctx.lineTo(ex + s * 24, ey + 1);
        ctx.lineTo(ex - s * 21, ey + 1);
        ctx.closePath();
        ctx.fill();
        // Subtle fine lower lid line
        ctx.strokeStyle = 'rgba(72, 38, 22, 0.55)';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(ex - s * 16, ey + 9);
        ctx.lineTo(ex + s * 18, ey + 8.5);
        ctx.stroke();
      });

      // 4. Exact short vertical brown-shaded nose bridge right at center
      const ng = ctx.createLinearGradient(cx, 292, cx, 348);
      ng.addColorStop(0, 'rgba(110, 62, 36, 0.15)');
      ng.addColorStop(0.55, 'rgba(92, 48, 26, 0.72)');
      ng.addColorStop(1, 'rgba(84, 42, 22, 0.85)');
      ctx.fillStyle = ng;
      ctx.beginPath();
      ctx.moveTo(cx - 2, 294);
      ctx.lineTo(cx + 3, 294);
      ctx.lineTo(cx + 5, 344);
      ctx.lineTo(cx - 4, 346);
      ctx.closePath();
      ctx.fill();

      // 5. Exact delicate flat serious mouth (two crisp lip dashes + tiny lower-lip shadow!)
      ctx.strokeStyle = '#5c331e';
      ctx.lineWidth = 3.8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx - 22, 372); ctx.lineTo(cx - 4, 372);
      ctx.moveTo(cx + 4, 372); ctx.lineTo(cx + 22, 372);
      ctx.stroke();
      // Small subtle lower-lip chin shadow directly beneath center
      ctx.strokeStyle = 'rgba(92, 48, 26, 0.72)';
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.moveTo(cx - 7, 388); ctx.lineTo(cx + 7, 388);
      ctx.stroke();
    } else {
      // === FORM 2: AWAKENED ARROGANT KING SMIRK + VERTICAL CRIMSON BABYLONIAN MARKINGS! ===
      ctx.fillStyle = '#7c5310';
      ctx.strokeStyle = '#180c06';
      ctx.lineWidth = 3.0;
      [-1, 1].forEach((s) => {
        ctx.beginPath();
        ctx.moveTo(cx + s * 12, 226);
        ctx.lineTo(cx + s * 76, 198);
        ctx.lineTo(cx + s * 78, 210);
        ctx.lineTo(cx + s * 13, 236);
        ctx.closePath();
        ctx.fill(); ctx.stroke();
      });

      [-1, 1].forEach((s) => {
        const ex = cx + s * 45;
        const ey = 256;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(ex - s * 24, ey - 3);
        ctx.lineTo(ex + s * 28, ey - 14);
        ctx.lineTo(ex + s * 23, ey + 14);
        ctx.lineTo(ex - s * 20, ey + 12);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#09090b';
        ctx.lineWidth = 7.2;
        ctx.beginPath();
        ctx.moveTo(ex - s * 26, ey - 3); ctx.lineTo(ex + s * 30, ey - 15);
        ctx.stroke();
        ctx.fillStyle = '#991b1b';
        ctx.beginPath(); ctx.arc(ex - s * 2, ey + 1, 12.0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ef4444';
        ctx.beginPath(); ctx.arc(ex - s * 2, ey + 2.5, 7.2, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#09090b';
        ctx.fillRect(ex - s * 2 - 2.0, ey - 7, 4.0, 15);
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.arc(ex - s * 6, ey - 3.5, 3.4, 0, Math.PI * 2); ctx.fill();
      });

      ctx.strokeStyle = '#6e3d24';
      ctx.lineWidth = 4.0;
      ctx.beginPath();
      ctx.moveTo(cx, 272); ctx.lineTo(cx - 2, 326); ctx.lineTo(cx + 5, 330);
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#240f08';
      ctx.lineWidth = 4.6;
      ctx.beginPath();
      ctx.moveTo(cx - 30, 362);
      ctx.quadraticCurveTo(cx + 2, 366, cx + 34, 352);
      ctx.quadraticCurveTo(cx + 5, 384, cx - 30, 362);
      ctx.closePath();
      ctx.fill(); ctx.stroke();

      // Vertical Crimson Babylonian Face Markings (Awakening Form 2!)
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.moveTo(cx - 3.5, 146); ctx.lineTo(cx + 3.5, 146); ctx.lineTo(cx, 196); ctx.closePath();
      ctx.fill();
      [-1, 1].forEach((s) => {
        const ex = cx + s * 45;
        ctx.beginPath();
        ctx.moveTo(ex + s * 4 - 3.0, 278); ctx.lineTo(ex + s * 4 + 3.0, 278); ctx.lineTo(ex + s * 6, 362); ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(ex + s * 22 - 2.2, 276); ctx.lineTo(ex + s * 22 + 2.2, 276); ctx.lineTo(ex + s * 24, 338); ctx.closePath();
        ctx.fill();
      });
    }

    return this.setSRGB(new THREE.CanvasTexture(c));
  }

  createGilgameshMaterials(formIndex = 0) {
    const isForm2 = formIndex >= 1;

    // Using emissiveMap: tex + real PBR IBL reflections: bright gold gleams with studio gloss while BLACK INK LINES stay 100% JET-BLACK!
    const makeGoldPanel = (drawFn) => {
      const c = document.createElement('canvas');
      c.width = 512; c.height = 512;
      const ctx = c.getContext('2d');
      drawFn(ctx);
      const tex = this.setSRGB(new THREE.CanvasTexture(c));
      return new THREE.MeshStandardMaterial({
        map: tex,
        bumpMap: tex,
        bumpScale: 0.025,
        emissive: 0xc28606,
        emissiveMap: tex,
        emissiveIntensity: 0.32,
        metalness: 0.56,
        roughness: 0.24,
        envMapIntensity: 1.35
      });
    };

    const makeSkinPanel = (drawFn) => {
      const c = document.createElement('canvas');
      c.width = 512; c.height = 512;
      const ctx = c.getContext('2d');
      drawFn(ctx);
      const tex = this.setSRGB(new THREE.CanvasTexture(c));
      return new THREE.MeshToonMaterial({ map: tex, gradientMap: this.toonGradient });
    };

    // Shared Ornate Golden Greaves / Leg Armor with EXTRA-BOLD Black Engraved Lines & Dark-Navy Knee Diamonds!
    const legMat = makeGoldPanel((ctx) => {
      const g = ctx.createLinearGradient(0, 0, 512, 0);
      g.addColorStop(0, '#9c6804');
      g.addColorStop(0.24, '#fef08a');
      g.addColorStop(0.54, '#facc15');
      g.addColorStop(0.80, '#d99808');
      g.addColorStop(1, '#6b4203');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 512, 512);

      // Deep warm metallic shadow strips beneath each horizontal armor plate for crisp 3D depth!
      ctx.fillStyle = 'rgba(72, 34, 4, 0.48)';
      [78, 148, 224, 310, 392, 444].forEach((y) => {
        ctx.fillRect(8, y - 14, 496, 14);
      });

      // EXTRA-BOLD jet-black armor outlines & plate seams!
      ctx.strokeStyle = '#050507';
      ctx.lineWidth = 18;
      ctx.strokeRect(8, 8, 496, 496);

      ctx.lineWidth = 15;
      [78, 148, 224, 310, 392, 444].forEach((y) => {
        ctx.beginPath(); ctx.moveTo(8, y); ctx.lineTo(504, y); ctx.stroke();
      });
      // Bold vertical decorative thigh plate ribs + rivets
      ctx.lineWidth = 12;
      ctx.beginPath();
      ctx.moveTo(118, 12); ctx.lineTo(118, 224);
      ctx.moveTo(394, 12); ctx.lineTo(394, 224);
      ctx.moveTo(256, 310); ctx.lineTo(256, 444);
      ctx.stroke();

      // Iconic Dark-Navy Diamond / Chevron Knee Accents with HEAVY Black Framing!
      ctx.fillStyle = '#141d34';
      ctx.beginPath();
      ctx.moveTo(16, 224); ctx.lineTo(152, 224); ctx.lineTo(84, 310); ctx.closePath();
      ctx.moveTo(360, 224); ctx.lineTo(496, 224); ctx.lineTo(428, 310); ctx.closePath();
      ctx.moveTo(154, 310); ctx.lineTo(256, 226); ctx.lineTo(358, 310); ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#050507';
      ctx.lineWidth = 14;
      ctx.stroke();

      // Bold sculpted golden armored sabaton toe/boot overlapping chevrons at bottom!
      ctx.lineWidth = 15;
      ctx.beginPath();
      ctx.moveTo(10, 500); ctx.lineTo(256, 404); ctx.lineTo(502, 500);
      ctx.moveTo(58, 500); ctx.lineTo(256, 442); ctx.lineTo(454, 500);
      ctx.moveTo(130, 500); ctx.lineTo(256, 472); ctx.lineTo(382, 500);
      ctx.stroke();
    });

    const goldSolid = new THREE.MeshStandardMaterial({
      color: 0xf7cd36,
      emissive: 0xb87e00,
      emissiveIntensity: 0.42,
      metalness: 0.36,
      roughness: 0.22
    });

    if (!isForm2) {
      // === FORM 1: FULL GLEAMING GOLDEN ARMOR WITH EXTRA-BOLD ENGRAVED BLACK INK LINES! ===
      const torsoFront = makeGoldPanel((ctx) => {
        // Rich warm metallic gold base gradient
        const g = ctx.createLinearGradient(0, 0, 512, 512);
        g.addColorStop(0, '#9c6304');
        g.addColorStop(0.26, '#fef08a');
        g.addColorStop(0.54, '#eab308');
        g.addColorStop(0.84, '#b87406');
        g.addColorStop(1, '#6b3e04');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 512, 512);

        // Dark-navy high neck undersuit + outer side rib armor cutouts
        ctx.fillStyle = '#0e1422';
        ctx.beginPath();
        ctx.moveTo(126, 0); ctx.lineTo(386, 0); ctx.lineTo(320, 114); ctx.lineTo(192, 114); ctx.closePath();
        ctx.fill();
        ctx.fillRect(0, 200, 48, 180);
        ctx.fillRect(464, 200, 48, 180);

        // TWO SCULPTED ROUNDED GOLDEN PECTORAL PLATES with BOLD dark ink contour & rich metallic depth!
        [136, 376].forEach((px) => {
          const pg = ctx.createRadialGradient(px, 118, 14, px, 136, 138);
          pg.addColorStop(0, '#fef9c3');
          pg.addColorStop(0.42, '#facc15');
          pg.addColorStop(0.76, '#b87606');
          pg.addColorStop(1, '#572e06');
          ctx.fillStyle = pg;
          ctx.beginPath();
          ctx.ellipse(px, 140, 114, 84, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#050507';
          ctx.lineWidth = 17;
          ctx.stroke();
        });

        // Sculpted golden center abdominal cuirass plate with bold engraved border!
        const ag = ctx.createLinearGradient(60, 220, 452, 420);
        ag.addColorStop(0, '#854d0e');
        ag.addColorStop(0.32, '#fef08a');
        ag.addColorStop(0.62, '#eab308');
        ag.addColorStop(1, '#6b3e04');
        ctx.fillStyle = ag;
        ctx.beginPath();
        ctx.moveTo(32, 228); ctx.quadraticCurveTo(256, 184, 480, 228);
        ctx.lineTo(490, 404); ctx.lineTo(22, 404); ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#050507';
        ctx.lineWidth = 17;
        ctx.stroke();

        // Bold outer chest border, V-collar frame & crisp armor seam lines
        ctx.strokeStyle = '#050507';
        ctx.lineWidth = 18;
        ctx.strokeRect(6, 6, 500, 500);
        ctx.lineWidth = 15;
        ctx.beginPath();
        ctx.moveTo(126, 0); ctx.lineTo(256, 152); ctx.lineTo(386, 0);
        ctx.moveTo(256, 152); ctx.lineTo(256, 396);
        ctx.moveTo(22, 386); ctx.lineTo(490, 386);
        ctx.stroke();

        // EXTRA-BOLD Signature Dark-Navy Braided Y-Clasp Bow & Vertical Cords in Center Valley!
        ctx.strokeStyle = '#090e1a';
        ctx.lineWidth = 28;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(142, 180); ctx.quadraticCurveTo(212, 152, 256, 174);
        ctx.moveTo(370, 180); ctx.quadraticCurveTo(300, 152, 256, 174);
        ctx.moveTo(246, 174); ctx.quadraticCurveTo(224, 250, 210, 326);
        ctx.moveTo(266, 174); ctx.quadraticCurveTo(288, 250, 302, 326);
        ctx.stroke();
        ctx.strokeStyle = '#1e3a5f';
        ctx.lineWidth = 10;
        ctx.stroke();
        ctx.fillStyle = '#090e1a';
        ctx.beginPath(); ctx.arc(256, 174, 24, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#60a5fa';
        ctx.lineWidth = 3.5;
        ctx.stroke();

        // Golden waist rim blending behind 3D waist belt
        ctx.fillStyle = '#eab308';
        ctx.fillRect(0, 406, 512, 106);
        ctx.strokeStyle = '#050507';
        ctx.lineWidth = 16;
        ctx.strokeRect(6, 406, 500, 100);
      });

      const torsoBack = makeGoldPanel((ctx) => {
        const g = ctx.createLinearGradient(0, 0, 512, 512);
        g.addColorStop(0, '#fef08a'); g.addColorStop(0.5, '#eab308'); g.addColorStop(1, '#713f12');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 512, 512);
        ctx.fillStyle = '#0e1422';
        ctx.fillRect(145, 0, 222, 74);
        ctx.strokeStyle = '#050507';
        ctx.lineWidth = 18;
        ctx.strokeRect(8, 8, 496, 496);
        ctx.lineWidth = 15;
        ctx.beginPath();
        ctx.moveTo(256, 74); ctx.lineTo(256, 496);
        ctx.moveTo(16, 185); ctx.lineTo(496, 185);
        ctx.moveTo(16, 320); ctx.lineTo(496, 320);
        ctx.moveTo(16, 415); ctx.lineTo(496, 415);
        ctx.stroke();
      });

      // Form 1 Arms: Bold dark-navy bicep sleeve + crisp heavy-inked golden rings & broad golden gauntlet!
      const armForm1 = makeGoldPanel((ctx) => {
        const goldGrad = (y) => {
          const bg = ctx.createLinearGradient(0, y, 512, y);
          bg.addColorStop(0, '#6b3e04');
          bg.addColorStop(0.28, '#fef08a');
          bg.addColorStop(0.58, '#eab308');
          bg.addColorStop(0.86, '#b87606');
          bg.addColorStop(1, '#572e06');
          return bg;
        };
        ctx.fillStyle = '#0e1422';
        ctx.fillRect(0, 0, 512, 512);
        ctx.fillStyle = goldGrad(0);
        ctx.fillRect(0, 0, 512, 132);
        ctx.strokeStyle = '#050507';
        ctx.lineWidth = 16;
        ctx.strokeRect(4, 4, 504, 128);
        const nv = ctx.createLinearGradient(0, 132, 512, 132);
        nv.addColorStop(0, '#070b14'); nv.addColorStop(0.42, '#223357'); nv.addColorStop(1, '#070b14');
        ctx.fillStyle = nv;
        ctx.fillRect(0, 132, 512, 86);
        [218, 250, 282].forEach((by) => {
          ctx.fillStyle = goldGrad(by);
          ctx.fillRect(6, by, 500, 24);
          ctx.strokeStyle = '#050507';
          ctx.lineWidth = 12;
          ctx.strokeRect(6, by, 500, 24);
        });
        ctx.fillStyle = goldGrad(316);
        ctx.fillRect(6, 314, 500, 114);
        ctx.strokeStyle = '#050507';
        ctx.lineWidth = 16;
        ctx.strokeRect(6, 314, 500, 114);
        [434, 472].forEach((by) => {
          ctx.fillStyle = goldGrad(by);
          ctx.fillRect(6, by, 500, 32);
          ctx.strokeStyle = '#050507';
          ctx.lineWidth = 13;
          ctx.strokeRect(6, by, 500, 32);
        });
      });

      return {
        torsoMats: [goldSolid, goldSolid, goldSolid, goldSolid, torsoFront, torsoBack],
        rightArmMat: armForm1,
        leftArmMat: armForm1,
        legMat,
        goldSolid
      };
    }

    // === FORM 2: SHIRTLESS MUSCULAR KING â€” 1024x1024 ANIME CEL-SHADED SKIN (#e6b993) + BUMP MAPS + BABYLONIAN MARKINGS! ===
    const skinTone = '#e6b993';
    const skinShadow = '#d49b72';
    const skinDeep = '#b97b52';
    const skinHigh = '#f2cfb0';
    const inkLine = '#24120a';

    const makeAnimeSkinPanel = (drawFn, bumpFn, matOpts = {}) => {
      const size = matOpts.size || 1024;
      const c = document.createElement('canvas');
      c.width = size; c.height = size;
      const ctx = c.getContext('2d');
      drawFn(ctx, size);
      const tex = this.setSRGB(new THREE.CanvasTexture(c));

      let bumpTex = null;
      if (bumpFn) {
        const bc = document.createElement('canvas');
        bc.width = size; bc.height = size;
        const bctx = bc.getContext('2d');
        bctx.fillStyle = '#808080';
        bctx.fillRect(0, 0, size, size);
        bumpFn(bctx, size);
        bumpTex = new THREE.CanvasTexture(bc);
        bumpTex.needsUpdate = true;
      }

      const opts = {
        map: tex,
        roughness: matOpts.roughness !== undefined ? matOpts.roughness : 0.72,
        metalness: matOpts.metalness !== undefined ? matOpts.metalness : 0.02,
        envMapIntensity: matOpts.envMapIntensity !== undefined ? matOpts.envMapIntensity : 0.25
      };
      if (bumpTex) {
        opts.bumpMap = bumpTex;
        opts.bumpScale = matOpts.bumpScale !== undefined ? matOpts.bumpScale : 0.018;
      }
      if (matOpts.roughnessMap) opts.roughnessMap = matOpts.roughnessMap;
      if (matOpts.metalnessMap) opts.metalnessMap = matOpts.metalnessMap;
      return new THREE.MeshStandardMaterial(opts);
    };

    const drawCrimsonMark = (ctx, pathFn, width = 26) => {
      ctx.save();
      ctx.lineCap = 'square';
      ctx.lineJoin = 'miter';
      ctx.strokeStyle = '#6f0f13';
      ctx.lineWidth = width + 6;
      ctx.beginPath();
      pathFn(ctx);
      ctx.stroke();
      ctx.strokeStyle = '#b91c1c';
      ctx.lineWidth = width;
      ctx.beginPath();
      pathFn(ctx);
      ctx.stroke();
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = Math.max(6, width * 0.45);
      ctx.beginPath();
      pathFn(ctx);
      ctx.stroke();
      ctx.restore();
    };

    const torsoFrontF2 = makeAnimeSkinPanel((ctx) => {
      // Base #e6b993 studio-lit anime skin matching head.obj seamlessly
      const baseG = ctx.createLinearGradient(0, 0, 0, 1024);
      baseG.addColorStop(0, '#ebbf9b');
      baseG.addColorStop(0.45, skinTone);
      baseG.addColorStop(1, '#dba980');
      ctx.fillStyle = baseG;
      ctx.fillRect(0, 0, 1024, 1024);

      // Soft warm ambient occlusion along outer flanks for rounded athletic volume
      const flankL = ctx.createLinearGradient(0, 0, 150, 0);
      flankL.addColorStop(0, 'rgba(154, 96, 58, 0.34)');
      flankL.addColorStop(1, 'rgba(154, 96, 58, 0)');
      ctx.fillStyle = flankL;
      ctx.fillRect(0, 0, 150, 1024);
      const flankR = ctx.createLinearGradient(1024, 0, 874, 0);
      flankR.addColorStop(0, 'rgba(154, 96, 58, 0.34)');
      flankR.addColorStop(1, 'rgba(154, 96, 58, 0)');
      ctx.fillStyle = flankR;
      ctx.fillRect(874, 0, 150, 1024);

      // Subtle warm cel-shade under collarbone / neck hollow
      ctx.fillStyle = 'rgba(182, 118, 76, 0.34)';
      ctx.beginPath();
      ctx.moveTo(90, 116); ctx.quadraticCurveTo(310, 162, 512, 178);
      ctx.quadraticCurveTo(714, 162, 934, 116);
      ctx.lineTo(934, 184); ctx.quadraticCurveTo(714, 214, 512, 224);
      ctx.quadraticCurveTo(310, 214, 90, 184); ctx.closePath();
      ctx.fill();

      // Upper pectoral sculpted highlight domes (#f2cfb0)
      [295, 729].forEach((px) => {
        const hg = ctx.createRadialGradient(px, 246, 22, px, 268, 178);
        hg.addColorStop(0, 'rgba(248, 218, 190, 0.72)');
        hg.addColorStop(0.65, 'rgba(242, 207, 176, 0.24)');
        hg.addColorStop(1, 'rgba(242, 207, 176, 0)');
        ctx.fillStyle = hg;
        ctx.beginPath(); ctx.ellipse(px, 268, 185, 96, 0, 0, Math.PI * 2); ctx.fill();
      });

      // Chiseled warm pectoral underside shadow wedges + central sternum cleft shadow
      ctx.fillStyle = skinShadow;
      [-1, 1].forEach((s) => {
        ctx.beginPath();
        ctx.moveTo(512 + s * 22, 344);
        ctx.quadraticCurveTo(512 + s * 215, 384, 512 + s * 405, 340);
        ctx.lineTo(512 + s * 395, 396);
        ctx.quadraticCurveTo(512 + s * 215, 434, 512 + s * 16, 396);
        ctx.closePath();
        ctx.fill();
      });
      ctx.fillStyle = 'rgba(164, 102, 62, 0.36)';
      ctx.beginPath();
      ctx.moveTo(494, 212); ctx.lineTo(530, 212); ctx.lineTo(542, 396); ctx.lineTo(482, 396);
      ctx.closePath();
      ctx.fill();

      // Sculpted 6-pack abdominal cel-shading (highlights + undersides + oblique taper)
      const abRows = [
        { y: 416, h: 112, w: 174 },
        { y: 544, h: 112, w: 166 },
        { y: 672, h: 124, w: 150 }
      ];
      abRows.forEach((row) => {
        [-1, 1].forEach((s) => {
          const ax = 512 + s * (row.w * 0.54);
          // Warm highlight on upper half of ab block
          const ah = ctx.createRadialGradient(ax, row.y + row.h * 0.32, 10, ax, row.y + row.h * 0.42, row.w * 0.62);
          ah.addColorStop(0, 'rgba(246, 214, 184, 0.65)');
          ah.addColorStop(1, 'rgba(246, 214, 184, 0)');
          ctx.fillStyle = ah;
          ctx.beginPath(); ctx.ellipse(ax, row.y + row.h * 0.42, row.w * 0.44, row.h * 0.38, 0, 0, Math.PI * 2); ctx.fill();
          // Cel-shaded bottom edge of ab block
          ctx.fillStyle = 'rgba(186, 122, 80, 0.45)';
          ctx.beginPath();
          ctx.moveTo(512 + s * 12, row.y + row.h * 0.72);
          ctx.quadraticCurveTo(ax, row.y + row.h * 0.96, 512 + s * row.w, row.y + row.h * 0.72);
          ctx.lineTo(512 + s * (row.w - 8), row.y + row.h);
          ctx.quadraticCurveTo(ax, row.y + row.h * 1.12, 512 + s * 10, row.y + row.h * 0.96);
          ctx.closePath();
          ctx.fill();
        });
      });

      // Serratus / ribcage warm diagonal cel-shaded wedges along both sides
      ctx.fillStyle = 'rgba(176, 114, 74, 0.44)';
      for (let r = 0; r < 4; r++) {
        const ry = 434 + r * 62;
        [-1, 1].forEach((s) => {
          ctx.beginPath();
          ctx.moveTo(512 + s * 452, ry - 12);
          ctx.lineTo(512 + s * 224, ry + 20);
          ctx.lineTo(512 + s * 238, ry + 42);
          ctx.lineTo(512 + s * 456, ry + 14);
          ctx.closePath();
          ctx.fill();
        });
      }

      // Crisp Fate/stay night anime/manga dark-brown ink anatomy linework (#24120a)
      ctx.strokeStyle = inkLine;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // Shoulder trap / collarbone ink arches
      ctx.lineWidth = 12;
      ctx.beginPath();
      ctx.moveTo(28, 224); ctx.quadraticCurveTo(106, 118, 368, 134);
      ctx.moveTo(996, 224); ctx.quadraticCurveTo(918, 118, 656, 134);
      ctx.stroke();
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(154, 152); ctx.quadraticCurveTo(340, 178, 488, 168);
      ctx.moveTo(870, 152); ctx.quadraticCurveTo(684, 178, 536, 168);
      ctx.stroke();

      // Bold sculpted pectoral underside curves & sternum line
      ctx.lineWidth = 15;
      ctx.beginPath();
      ctx.moveTo(92, 364); ctx.quadraticCurveTo(288, 428, 496, 384);
      ctx.moveTo(932, 364); ctx.quadraticCurveTo(736, 428, 528, 384);
      ctx.stroke();
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.moveTo(512, 232); ctx.lineTo(512, 388);
      ctx.stroke();

      // Crisp anime rib/serratus hatching strokes along flanks
      ctx.lineWidth = 8.5;
      for (let r = 0; r < 4; r++) {
        const ry = 442 + r * 60;
        ctx.beginPath();
        ctx.moveTo(64, ry); ctx.quadraticCurveTo(188, ry + 26, 294, ry + 22);
        ctx.moveTo(960, ry); ctx.quadraticCurveTo(836, ry + 26, 730, ry + 22);
        ctx.stroke();
      }

      // Chiseled 6-pack abs & iliac V-taper ink contours
      ctx.lineWidth = 12;
      ctx.beginPath();
      ctx.moveTo(512, 396); ctx.lineTo(512, 836);
      ctx.moveTo(324, 412); ctx.quadraticCurveTo(304, 608, 356, 838);
      ctx.moveTo(700, 412); ctx.quadraticCurveTo(720, 608, 668, 838);
      ctx.stroke();
      ctx.lineWidth = 11;
      ctx.beginPath();
      ctx.moveTo(334, 526); ctx.quadraticCurveTo(512, 550, 690, 526);
      ctx.moveTo(336, 654); ctx.quadraticCurveTo(512, 678, 688, 654);
      ctx.moveTo(352, 774); ctx.quadraticCurveTo(512, 798, 672, 774);
      ctx.stroke();
      // Subtle navel crease & V-taper oblique grooves
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(506, 756); ctx.quadraticCurveTo(512, 774, 518, 756);
      ctx.moveTo(132, 734); ctx.quadraticCurveTo(222, 816, 304, 882);
      ctx.moveTo(892, 734); ctx.quadraticCurveTo(802, 816, 720, 882);
      ctx.stroke();

      // EXACT CRIMSON-RED BABYLONIAN RITUAL MARKINGS matching Form 2 references 1:1!
      drawCrimsonMark(ctx, (g) => {
        // Viewer's LEFT side (character's right chest): bold collar diagonal + sharp pectoral/rib zigzag
        g.moveTo(382, 174); g.lineTo(148, 286); g.lineTo(0, 344);
        g.moveTo(0, 326); g.lineTo(356, 464); g.lineTo(118, 548); g.lineTo(0, 588);
        // Viewer's RIGHT side (character's left chest): bold neck-to-pec branching lightning rune
        g.moveTo(696, 126); g.lineTo(798, 286); g.lineTo(668, 396); g.lineTo(862, 476); g.lineTo(1024, 424);
        g.moveTo(776, 256); g.lineTo(1024, 304);
        g.moveTo(732, 342); g.lineTo(1024, 524);
        // Lower-right abdominal crimson Babylonian V-chevron
        g.moveTo(1024, 622); g.lineTo(682, 636); g.lineTo(848, 846);
      }, 24);

      // Golden waist rim tucked cleanly at bottom behind real 3D Armor1 belt!
      const wg = ctx.createLinearGradient(0, 892, 0, 1024);
      wg.addColorStop(0, '#fef08a'); wg.addColorStop(0.5, '#eab308'); wg.addColorStop(1, '#9a6505');
      ctx.fillStyle = wg;
      ctx.fillRect(0, 898, 1024, 126);
      ctx.strokeStyle = '#140c06';
      ctx.lineWidth = 12;
      ctx.strokeRect(6, 898, 1012, 120);
    }, (bctx) => {
      // Paired 1024x1024 muscle-contour bumpMap (raised pecs, clavicles, 6-pack abs; recessed grooves)
      [295, 729].forEach((px) => {
        const g = bctx.createRadialGradient(px, 275, 24, px, 290, 190);
        g.addColorStop(0, '#d8d8d8'); g.addColorStop(0.75, '#a2a2a2'); g.addColorStop(1, '#808080');
        bctx.fillStyle = g;
        bctx.beginPath(); bctx.ellipse(px, 285, 195, 105, 0, 0, Math.PI * 2); bctx.fill();
      });
      [472, 600, 728].forEach((ay) => {
        [-1, 1].forEach((s) => {
          const g = bctx.createRadialGradient(512 + s * 86, ay, 12, 512 + s * 86, ay, 82);
          g.addColorStop(0, '#cecece'); g.addColorStop(1, '#808080');
          bctx.fillStyle = g;
          bctx.beginPath(); bctx.ellipse(512 + s * 86, ay, 76, 48, 0, 0, Math.PI * 2); bctx.fill();
        });
      });
      bctx.strokeStyle = '#383838';
      bctx.lineWidth = 18;
      bctx.lineCap = 'round';
      bctx.beginPath();
      bctx.moveTo(92, 368); bctx.quadraticCurveTo(288, 430, 496, 386);
      bctx.moveTo(932, 368); bctx.quadraticCurveTo(736, 430, 528, 386);
      bctx.moveTo(512, 232); bctx.lineTo(512, 836);
      bctx.moveTo(334, 526); bctx.quadraticCurveTo(512, 550, 690, 526);
      bctx.moveTo(336, 654); bctx.quadraticCurveTo(512, 678, 688, 654);
      bctx.stroke();
    });

    const torsoBackF2 = makeAnimeSkinPanel((ctx) => {
      const baseG = ctx.createLinearGradient(0, 0, 0, 1024);
      baseG.addColorStop(0, '#ebbf9b');
      baseG.addColorStop(0.5, skinTone);
      baseG.addColorStop(1, '#d8a57c');
      ctx.fillStyle = baseG;
      ctx.fillRect(0, 0, 1024, 1024);

      // Sculpted trapezius, scapulae & lats cel-shading
      [310, 714].forEach((sx) => {
        const hg = ctx.createRadialGradient(sx, 290, 24, sx, 310, 180);
        hg.addColorStop(0, 'rgba(248, 218, 190, 0.65)');
        hg.addColorStop(1, 'rgba(248, 218, 190, 0)');
        ctx.fillStyle = hg;
        ctx.beginPath(); ctx.ellipse(sx, 305, 175, 120, 0, 0, Math.PI * 2); ctx.fill();
      });
      // Spine valley shadow
      const spG = ctx.createLinearGradient(454, 0, 570, 0);
      spG.addColorStop(0, 'rgba(176, 114, 74, 0)');
      spG.addColorStop(0.5, 'rgba(176, 114, 74, 0.44)');
      spG.addColorStop(1, 'rgba(176, 114, 74, 0)');
      ctx.fillStyle = spG;
      ctx.fillRect(454, 130, 116, 750);

      // Crisp anime back anatomy linework
      ctx.strokeStyle = inkLine;
      ctx.lineWidth = 12;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(512, 138); ctx.lineTo(512, 868);
      ctx.moveTo(156, 236); ctx.quadraticCurveTo(320, 420, 412, 572);
      ctx.moveTo(868, 236); ctx.quadraticCurveTo(704, 420, 612, 572);
      ctx.moveTo(212, 190); ctx.quadraticCurveTo(350, 290, 456, 326);
      ctx.moveTo(812, 190); ctx.quadraticCurveTo(674, 290, 568, 326);
      ctx.stroke();

      // Sweeping crimson Babylonian markings continuing across upper back & lats
      drawCrimsonMark(ctx, (g) => {
        g.moveTo(0, 304); g.lineTo(298, 240); g.lineTo(426, 418); g.lineTo(222, 608); g.lineTo(0, 622);
        g.moveTo(1024, 344); g.lineTo(744, 434); g.lineTo(862, 574); g.lineTo(1024, 588);
      }, 24);

      ctx.fillStyle = '#eab308';
      ctx.fillRect(0, 898, 1024, 126);
    }, (bctx) => {
      [310, 714].forEach((sx) => {
        const g = bctx.createRadialGradient(sx, 310, 24, sx, 310, 185);
        g.addColorStop(0, '#d2d2d2'); g.addColorStop(1, '#808080');
        bctx.fillStyle = g;
        bctx.beginPath(); bctx.ellipse(sx, 310, 175, 135, 0, 0, Math.PI * 2); bctx.fill();
      });
      bctx.strokeStyle = '#383838';
      bctx.lineWidth = 22;
      bctx.beginPath();
      bctx.moveTo(512, 138); bctx.lineTo(512, 868);
      bctx.stroke();
    });

    // Per-pixel roughness & metalness maps for rightArmF2 so upper 72% stays silky matte skin & lower 28% gleams as metallic gold bracer!
    const armRoughCanvas = document.createElement('canvas');
    armRoughCanvas.width = 64; armRoughCanvas.height = 256;
    const arCtx = armRoughCanvas.getContext('2d');
    arCtx.fillStyle = 'rgb(186, 186, 186)'; // ~0.73 roughness for matte anime skin
    arCtx.fillRect(0, 0, 64, 182);
    arCtx.fillStyle = 'rgb(56, 56, 56)';    // ~0.22 roughness for polished golden bracer
    arCtx.fillRect(0, 182, 64, 74);
    const armRoughTex = new THREE.CanvasTexture(armRoughCanvas);
    armRoughTex.needsUpdate = true;

    const armMetalCanvas = document.createElement('canvas');
    armMetalCanvas.width = 64; armMetalCanvas.height = 256;
    const amCtx = armMetalCanvas.getContext('2d');
    amCtx.fillStyle = 'rgb(5, 5, 5)';       // ~0.02 metalness for skin
    amCtx.fillRect(0, 0, 64, 182);
    amCtx.fillStyle = 'rgb(198, 198, 198)'; // ~0.78 metalness for golden bracer
    amCtx.fillRect(0, 182, 64, 74);
    const armMetalTex = new THREE.CanvasTexture(armMetalCanvas);
    armMetalTex.needsUpdate = true;

    // Anatomical RIGHT arm (viewer's LEFT, lArm): Muscular #e6b993 arm + bold crimson bands + glossy metallic golden forearm bracer!
    const rightArmF2 = makeAnimeSkinPanel((ctx) => {
      const bg = ctx.createLinearGradient(0, 0, 1024, 0);
      bg.addColorStop(0, '#d8a67d');
      bg.addColorStop(0.28, '#ecc19d');
      bg.addColorStop(0.55, skinTone);
      bg.addColorStop(0.84, '#d9a77e');
      bg.addColorStop(1, '#cc976d');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, 1024, 1024);

      // Warm cel-shaded deltoid & bicep muscular highlights & shadows
      const dh = ctx.createRadialGradient(512, 236, 30, 512, 260, 260);
      dh.addColorStop(0, 'rgba(248, 218, 190, 0.62)');
      dh.addColorStop(1, 'rgba(248, 218, 190, 0)');
      ctx.fillStyle = dh;
      ctx.fillRect(140, 60, 744, 420);
      ctx.fillStyle = 'rgba(176, 114, 74, 0.36)';
      ctx.beginPath();
      ctx.moveTo(210, 250); ctx.quadraticCurveTo(320, 440, 275, 680);
      ctx.lineTo(222, 680); ctx.quadraticCurveTo(254, 440, 162, 250); ctx.closePath();
      ctx.fill();

      // Bold anime arm muscle ink anatomy (shoulder dimple, deltoid cap, bicep/tricep split, forearm contour)
      ctx.strokeStyle = inkLine;
      ctx.lineCap = 'round';
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.moveTo(418, 116); ctx.quadraticCurveTo(512, 134, 606, 116);
      ctx.moveTo(192, 244); ctx.quadraticCurveTo(340, 446, 286, 684);
      ctx.moveTo(832, 244); ctx.quadraticCurveTo(684, 446, 738, 684);
      ctx.moveTo(286, 314); ctx.quadraticCurveTo(512, 242, 738, 314);
      ctx.moveTo(494, 476); ctx.quadraticCurveTo(526, 588, 504, 694);
      ctx.stroke();

      // Exact bold crimson-red horizontal/angled Babylonian ritual bands wrapping upper arm & bicep!
      drawCrimsonMark(ctx, (g) => {
        g.moveTo(0, 294); g.lineTo(446, 342); g.lineTo(1024, 274);
        g.moveTo(0, 488); g.lineTo(548, 542); g.lineTo(1024, 504);
      }, 28);

      // Rich glossy metallic GOLDEN FOREARM BRACER / CUFF covering lower 28% (y = 728..1024)!
      const cuffG = ctx.createLinearGradient(0, 728, 1024, 728);
      cuffG.addColorStop(0, '#6e4004');
      cuffG.addColorStop(0.18, '#d99108');
      cuffG.addColorStop(0.38, '#fef3a8');
      cuffG.addColorStop(0.56, '#facc15');
      cuffG.addColorStop(0.80, '#b87206');
      cuffG.addColorStop(1, '#5c3203');
      ctx.fillStyle = cuffG;
      ctx.fillRect(0, 728, 1024, 296);

      // Warm dark-bronze shadows & bright specular bevels across horizontal armor bands
      ctx.fillStyle = 'rgba(72, 34, 4, 0.45)';
      ctx.fillRect(0, 766, 1024, 22);
      ctx.fillRect(0, 938, 1024, 22);
      ctx.fillStyle = 'rgba(255, 250, 205, 0.55)';
      ctx.fillRect(0, 792, 1024, 14);
      ctx.fillRect(0, 964, 1024, 12);

      // Crisp dark-bronze horizontal recessed grooves + navy-black wrist edge
      ctx.strokeStyle = '#140c06';
      ctx.lineWidth = 22;
      ctx.strokeRect(8, 734, 1008, 282);
      ctx.lineWidth = 18;
      ctx.beginPath();
      ctx.moveTo(0, 782); ctx.lineTo(1024, 782);
      ctx.moveTo(0, 954); ctx.lineTo(1024, 954);
      ctx.stroke();
      ctx.fillStyle = '#0e1320';
      ctx.fillRect(0, 998, 1024, 26);
    }, (bctx) => {
      // Sculpted bicep/deltoid relief + sharp horizontal golden bracer grooves
      const g = bctx.createRadialGradient(512, 380, 40, 512, 380, 290);
      g.addColorStop(0, '#cfcfcf'); g.addColorStop(1, '#808080');
      bctx.fillStyle = g;
      bctx.fillRect(160, 140, 704, 540);
      bctx.fillStyle = '#c4c4c4';
      bctx.fillRect(0, 734, 1024, 282);
      bctx.fillStyle = '#262626';
      bctx.fillRect(0, 724, 1024, 22);
      bctx.fillRect(0, 774, 1024, 20);
      bctx.fillRect(0, 946, 1024, 20);
    }, {
      roughness: 1.0,
      metalness: 1.0,
      roughnessMap: armRoughTex,
      metalnessMap: armMetalTex,
      envMapIntensity: 0.72,
      bumpScale: 0.022
    });

    // Anatomical LEFT arm (viewer's RIGHT, rArm): Pure muscular #e6b993 bare arm (NO bracer so silver Enkidu chains pop!)
    const leftArmF2 = makeAnimeSkinPanel((ctx) => {
      const bg = ctx.createLinearGradient(0, 0, 1024, 0);
      bg.addColorStop(0, '#cc976d');
      bg.addColorStop(0.18, '#d9a77e');
      bg.addColorStop(0.48, skinTone);
      bg.addColorStop(0.74, '#ecc19d');
      bg.addColorStop(1, '#d8a67d');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, 1024, 1024);

      const dh = ctx.createRadialGradient(512, 260, 30, 512, 310, 290);
      dh.addColorStop(0, 'rgba(248, 218, 190, 0.62)');
      dh.addColorStop(1, 'rgba(248, 218, 190, 0)');
      ctx.fillStyle = dh;
      ctx.fillRect(140, 70, 744, 520);

      ctx.strokeStyle = inkLine;
      ctx.lineCap = 'round';
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.moveTo(418, 118); ctx.quadraticCurveTo(512, 136, 606, 118);
      ctx.moveTo(196, 252); ctx.quadraticCurveTo(342, 464, 296, 782);
      ctx.moveTo(828, 252); ctx.quadraticCurveTo(682, 464, 728, 782);
      ctx.moveTo(292, 320); ctx.quadraticCurveTo(512, 248, 732, 320);
      ctx.moveTo(504, 488); ctx.quadraticCurveTo(476, 624, 510, 810);
      ctx.stroke();
    }, (bctx) => {
      const g = bctx.createRadialGradient(512, 420, 40, 512, 420, 320);
      g.addColorStop(0, '#cfcfcf'); g.addColorStop(1, '#808080');
      bctx.fillStyle = g;
      bctx.fillRect(150, 140, 724, 720);
    });

    const skinSide = new THREE.MeshStandardMaterial({
      color: 0xe6b993,
      roughness: 0.72,
      metalness: 0.02,
      envMapIntensity: 0.25
    });
    const bracerCapMat = new THREE.MeshStandardMaterial({
      color: 0xb87a08,
      metalness: 0.72,
      roughness: 0.24,
      envMapIntensity: 0.9
    });
    return {
      torsoMats: [skinSide, skinSide, skinSide, goldSolid, torsoFrontF2, torsoBackF2],
      rightArmMat: [rightArmF2, rightArmF2, skinSide, bracerCapMat, rightArmF2, rightArmF2],
      leftArmMat: [leftArmF2, leftArmF2, skinSide, skinSide, leftArmF2, leftArmF2],
      legMat,
      goldSolid
    };
  }

  createGilgameshRuneTabardMaterial() {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 512;
    const ctx = c.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, 256, 0);
    g.addColorStop(0, '#9a6505');
    g.addColorStop(0.32, '#fef08a');
    g.addColorStop(0.65, '#eab308');
    g.addColorStop(1, '#8c5a04');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 512);
    ctx.strokeStyle = '#111113';
    ctx.lineWidth = 10;
    ctx.strokeRect(6, 6, 244, 500);
    // Ancient Sumerian / Babylonian Black Calligraphy Runes down the center!
    ctx.strokeStyle = '#140c06';
    ctx.fillStyle = '#140c06';
    ctx.lineWidth = 9;
    ctx.lineCap = 'round';
    ctx.beginPath();
    // Upper glyph
    ctx.arc(136, 118, 22, -Math.PI * 0.6, Math.PI * 0.8);
    ctx.moveTo(104, 174); ctx.lineTo(154, 168);
    // Middle sweeping ancient rune
    ctx.moveTo(128, 210); ctx.quadraticCurveTo(88, 254, 148, 266); ctx.quadraticCurveTo(106, 304, 134, 332);
    ctx.stroke();
    // Lower cuneiform triangular dots
    [368, 404, 438].forEach((ry, i) => {
      ctx.beginPath();
      ctx.moveTo(116 + i * 2, ry);
      ctx.lineTo(140 - i * 2, ry);
      ctx.lineTo(128, ry + 20);
      ctx.closePath();
      ctx.fill();
    });
    const tex = this.setSRGB(new THREE.CanvasTexture(c));
    return new THREE.MeshStandardMaterial({
      map: tex,
      emissive: 0xa16207,
      emissiveIntensity: 0.36,
      metalness: 0.36,
      roughness: 0.22
    });
  }

  dressGilgameshR6(torso, head, lArm, rArm, lLeg, rLeg, extra) {
    const skinMat = new THREE.MeshToonMaterial({ color: 0xd3a481, gradientMap: this.toonGradient });
    const matsF1 = this.createGilgameshMaterials(0);
    const blondeMat = new THREE.MeshToonMaterial({ color: 0xecc72e, gradientMap: this.toonGradient });
    const crimsonVelvetMat = new THREE.MeshToonMaterial({ color: 0x8b0a14, gradientMap: this.toonGradient, side: THREE.DoubleSide });
    const goldBright = new THREE.MeshStandardMaterial({
      color: 0xf7cd36,
      emissive: 0xc28600,
      emissiveIntensity: 0.48,
      metalness: 0.38,
      roughness: 0.20
    });
    const silverChainMat = new THREE.MeshStandardMaterial({
      color: 0xdbe4f0,
      emissive: 0x64748b,
      emissiveIntensity: 0.34,
      metalness: 0.55,
      roughness: 0.26
    });
    const tabardMat = this.createGilgameshRuneTabardMaterial();

    // 1. Standardized Flush Roblox R6 Domed Head + Curved-Plane Gilgamesh Face Decal!
    const headParts = this.buildR6Head(head, skinMat, blondeMat, extra);
    extra.gilHeadTopDome = headParts.topDome;
    extra.gilHeadBotDome = headParts.botDome;
    extra.gilSkinMat = skinMat;
    extra.gilFormIndex = 0;
    extra.gilObjRefs = {};
    extra.eaSpinSegments = [];

    // 2. 100%-EXACT SCULPTED SILKY-TEXTURED GOLDEN CROWN HAIR (1:1 Match to close-up reference!)
    //    Procedural root-to-tip honey-to-blonde silky strand texture + bumpMap + real IBL studio gloss!
    const hairColorCanvas = document.createElement('canvas');
    hairColorCanvas.width = 512; hairColorCanvas.height = 256;
    const hctx = hairColorCanvas.getContext('2d');
    const hg = hctx.createLinearGradient(0, 0, 512, 0); // u = 0 (root) -> u = 1 (tip) along TubeGeometry!
    hg.addColorStop(0.0, '#9c680b');  // Deep warm honey-amber root at hairline
    hg.addColorStop(0.24, '#c99618'); // Rich warm gold lower body
    hg.addColorStop(0.60, '#ebd048'); // Luminous satin-gold mid-upper sheen
    hg.addColorStop(0.86, '#faeb7c'); // Bright creamy golden highlight near tip
    hg.addColorStop(1.0, '#e3c036');  // Crisp sculpted golden point
    hctx.fillStyle = hg;
    hctx.fillRect(0, 0, 512, 256);

    const hairBumpCanvas = document.createElement('canvas');
    hairBumpCanvas.width = 512; hairBumpCanvas.height = 256;
    const bctx = hairBumpCanvas.getContext('2d');
    bctx.fillStyle = '#808080';
    bctx.fillRect(0, 0, 512, 256);

    // 48 fine silky hair-fiber streaks running root-to-tip for authentic sculpted Roblox anime hair texture!
    for (let s = 0; s < 48; s++) {
      const sy = (s / 48) * 256;
      const isHi = s % 2 === 0;
      hctx.strokeStyle = isHi ? 'rgba(255, 252, 210, 0.24)' : 'rgba(120, 74, 6, 0.22)';
      hctx.lineWidth = isHi ? 2.6 : 3.2;
      hctx.beginPath(); hctx.moveTo(0, sy); hctx.lineTo(512, sy); hctx.stroke();
      bctx.strokeStyle = isHi ? '#c8c8c8' : '#404040';
      bctx.lineWidth = 3.0;
      bctx.beginPath(); bctx.moveTo(0, sy); bctx.lineTo(512, sy); bctx.stroke();
    }
    const hairMap = this.setSRGB(new THREE.CanvasTexture(hairColorCanvas));
    const hairBump = new THREE.CanvasTexture(hairBumpCanvas);

    const hairSilkyMat = new THREE.MeshStandardMaterial({
      map: hairMap,
      bumpMap: hairBump,
      bumpScale: 0.024,
      roughness: 0.34,
      metalness: 0.16,
      envMapIntensity: 1.25
    });
    const hairCapMat = new THREE.MeshStandardMaterial({
      color: 0xc28f16,
      roughness: 0.42,
      metalness: 0.14,
      envMapIntensity: 1.1
    });

    const procHairGrp = new THREE.Group();
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.385, 20, 14), hairCapMat);
    cap.position.set(0, 0.55, -0.05);
    cap.scale.set(1.07, 0.72, 1.05);
    procHairGrp.add(cap);

    // Helper: Plump curved golden hair ribbon with BOTH lateral sweep (curveX) & depth sweep (curveZ)!
    const makeGoldPlume = (len, w, curveX, curveZ) => {
      const pts = [
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(curveX * 0.22, len * 0.34, curveZ * 0.25),
        new THREE.Vector3(curveX * 0.66, len * 0.72, curveZ * 0.68),
        new THREE.Vector3(curveX, len, curveZ)
      ];
      const crv = new THREE.CatmullRomCurve3(pts);
      const geo = new THREE.TubeGeometry(crv, 12, w, 8, false);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const y = pos.getY(i);
        const t = Math.max(0, Math.min(1, y / len));
        // Thick silky root swelling slightly in lower-mid, tapering smoothly into a razor-clean curved tip!
        const profile = t < 0.20 ? (0.85 + t * 0.95) : Math.pow(Math.max(0.018, 1 - (t - 0.20) / 0.80), 0.74);
        const cPt = crv.getPoint(t);
        pos.setX(i, cPt.x + (pos.getX(i) - cPt.x) * profile * 1.15);
        pos.setZ(i, cPt.z + (pos.getZ(i) - cPt.z) * profile * 0.82);
      }
      geo.computeVertexNormals();
      return new THREE.Mesh(geo, hairSilkyMat);
    };

    // 1:1 LOCK-FOR-LOCK SILHOUETTE FROM CLOSE-UP REFERENCE:
    // Left temple flare sweeping up-left + 8 densely packed parallel front-crown locks sweeping UP & RIGHT!
    // Format: [x, y, z, rx, ry, rz, len, width, curveX, curveZ]
    const gHair = [
      // --- FRONT HAIRLINE ROW (Packed tightly shoulder-to-shoulder right along V-widow's peak!) ---
      // Left-side temple locks (viewer's LEFT = -X) sweeping cleanly UP & OUT to 10 o'clock!
      [-0.35, 0.36, 0.08, 0.04, 0, 0.62, 0.44, 0.115, -0.14, -0.06],
      [-0.34, 0.46, 0.14, 0.02, 0, 0.46, 0.50, 0.12, -0.15, -0.08],
      [-0.28, 0.53, 0.19, -0.02, 0, 0.26, 0.56, 0.125, -0.10, -0.10],

      // Signature Unified Parallel Sweeping Wave (Center-Left -> Center -> Right sweeping UP-AND-RIGHT!)
      [-0.21, 0.56, 0.23, -0.05, 0, 0.08, 0.62, 0.13, 0.06, -0.12],
      [-0.13, 0.57, 0.25, -0.06, 0, -0.04, 0.65, 0.13, 0.11, -0.13],
      [-0.04, 0.54, 0.26, -0.06, 0, -0.14, 0.68, 0.135, 0.14, -0.13], // Sweeps right off center V-peak!
      [0.05, 0.56, 0.25, -0.06, 0, -0.24, 0.70, 0.135, 0.16, -0.13],  // Tallest royal apex (~12:30)!
      [0.14, 0.57, 0.22, -0.05, 0, -0.38, 0.65, 0.13, 0.18, -0.12],
      [0.23, 0.55, 0.18, -0.03, 0, -0.54, 0.59, 0.125, 0.18, -0.10],
      [0.31, 0.49, 0.12, 0.00, 0, -0.72, 0.52, 0.12, 0.16, -0.08],
      [0.35, 0.38, 0.07, 0.03, 0, -0.88, 0.44, 0.11, 0.14, -0.05],

      // --- MID CROWN SUPPORTING WAVE (Adds thick stepped golden ridges behind front row!) ---
      [-0.28, 0.58, 0.04, -0.12, 0, 0.36, 0.60, 0.13, -0.08, -0.14],
      [-0.16, 0.63, 0.06, -0.14, 0, 0.12, 0.67, 0.135, 0.06, -0.15],
      [-0.03, 0.65, 0.06, -0.15, 0, -0.08, 0.72, 0.14, 0.12, -0.16],
      [0.11, 0.64, 0.04, -0.15, 0, -0.28, 0.69, 0.135, 0.16, -0.15],
      [0.24, 0.60, 0.01, -0.14, 0, -0.48, 0.63, 0.13, 0.18, -0.13],
      [0.34, 0.51, -0.03, -0.10, 0, -0.70, 0.54, 0.12, 0.15, -0.10],
      [-0.36, 0.48, -0.02, -0.08, 0, 0.68, 0.50, 0.12, -0.12, -0.10],

      // --- BACK CROWN VOLUMETRIC FULLNESS (Clean 360Â° golden hair silhouette from behind!) ---
      [0.0, 0.62, -0.15, -0.42, 0, -0.06, 0.64, 0.145, 0.08, -0.18],
      [0.16, 0.59, -0.14, -0.40, 0, -0.32, 0.60, 0.135, 0.12, -0.17],
      [-0.16, 0.59, -0.14, -0.40, 0, 0.26, 0.60, 0.135, -0.06, -0.17],
      [0.30, 0.51, -0.14, -0.38, 0, -0.58, 0.54, 0.125, 0.12, -0.15],
      [-0.30, 0.51, -0.14, -0.38, 0, 0.54, 0.54, 0.125, -0.10, -0.15],
      [0.0, 0.46, -0.26, -0.74, 0, 0.0, 0.52, 0.15, 0.04, -0.14],
      [0.18, 0.42, -0.24, -0.70, 0, -0.32, 0.48, 0.13, 0.08, -0.13],
      [-0.18, 0.42, -0.24, -0.70, 0, 0.32, 0.48, 0.13, -0.06, -0.13],
      [0.0, 0.28, -0.30, -1.06, 0, 0.0, 0.40, 0.15, 0.0, -0.08]
    ];
    gHair.forEach(([x, y, z, rx, ry, rz, len, w, cxCurve, czCurve]) => {
      const l = makeGoldPlume(len, w, cxCurve, czCurve);
      l.position.set(x, y, z);
      l.rotation.set(rx, ry, rz);
      procHairGrp.add(l);
    });
    head.add(procHairGrp);
    extra.gilProcHair = procHairGrp;

    // 3. Flush R6 Torso (Swaps live between Form 1 Full Gold Armor <-> Form 2 Shirtless Babylonian Tattoos!)
    const torsoMesh = new THREE.Mesh(new THREE.BoxGeometry(1.04, 1.06, 0.52), matsF1.torsoMats);
    torsoMesh.position.y = 0.53;
    torsoMesh.castShadow = true;
    this.addInkOutline(torsoMesh, 1.035);
    torso.add(torsoMesh);
    extra.r6TorsoMesh = torsoMesh;

    // REAL PBR CLEARCOAT GOLD MATERIALS (Reflects Studio Sky Environment Map like real polished gold!)
    const pauldronGoldMain = new THREE.MeshPhysicalMaterial({
      color: 0xffd22b,
      emissive: 0x7a4e00,
      emissiveIntensity: 0.20,
      metalness: 0.72,
      roughness: 0.20,
      clearcoat: 0.90,
      clearcoatRoughness: 0.12,
      envMapIntensity: 1.45
    });
    const pauldronGoldRim = new THREE.MeshPhysicalMaterial({
      color: 0xd9960c,
      emissive: 0x5c3600,
      emissiveIntensity: 0.18,
      metalness: 0.75,
      roughness: 0.26,
      clearcoat: 0.75,
      clearcoatRoughness: 0.18,
      envMapIntensity: 1.35
    });
    const pauldronGoldSpike = new THREE.MeshPhysicalMaterial({
      color: 0xffe454,
      emissive: 0x8a5e00,
      emissiveIntensity: 0.22,
      metalness: 0.70,
      roughness: 0.16,
      clearcoat: 0.95,
      clearcoatRoughness: 0.10,
      envMapIntensity: 1.55
    });
    const navyArmorMat = new THREE.MeshPhysicalMaterial({
      color: 0x162038,
      emissive: 0x090e1c,
      emissiveIntensity: 0.18,
      metalness: 0.60,
      roughness: 0.28,
      clearcoat: 0.65,
      envMapIntensity: 1.25
    });

    // 3b. FORM 1 ONLY: REAL 3D SCULPTED EMBOSSED ARMOR PLATES ON CHEST & BACK (hides automatically in Form 2!)
    const f1CollarGrp = new THREE.Group();

    // Sleek golden neck collar ring + raised back neck guard
    const neckCollarRim = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.04, 8, 22), pauldronGoldRim);
    neckCollarRim.rotation.x = Math.PI / 2;
    neckCollarRim.position.set(0, 1.05, 0.0);
    f1CollarGrp.add(neckCollarRim);
    const backNeckGuard = new THREE.Mesh(
      new THREE.CylinderGeometry(0.39, 0.42, 0.16, 16, 1, true, Math.PI * 0.65, Math.PI * 0.7),
      pauldronGoldMain
    );
    backNeckGuard.position.set(0, 1.08, -0.02);
    f1CollarGrp.add(backNeckGuard);

    // --- FRONT 3D RAISED CHEST ARMOR PLATES ---
    // 2 Sculpted 3D Raised Golden Pectoral Plates (with crisp dark backing bevel!)
    [-1, 1].forEach((sd) => {
      const pecBack = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 14), navyArmorMat);
      pecBack.scale.set(0.25, 0.20, 0.055);
      pecBack.position.set(sd * 0.26, 0.77, 0.255);
      f1CollarGrp.add(pecBack);

      const pecPlate = new THREE.Mesh(new THREE.SphereGeometry(1, 22, 16), pauldronGoldMain);
      pecPlate.scale.set(0.235, 0.185, 0.085);
      pecPlate.position.set(sd * 0.26, 0.77, 0.268);
      pecPlate.rotation.y = sd * 0.12;
      pecPlate.castShadow = true;
      f1CollarGrp.add(pecPlate);

      // Raised 3D golden V-neck collar bevel rails framing neck
      const vRail = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.30, 0.06), pauldronGoldSpike);
      vRail.position.set(sd * 0.13, 0.92, 0.275);
      vRail.rotation.z = sd * 0.46;
      f1CollarGrp.add(vRail);
    });

    // Raised 3D Sculpted Golden Abdominal Cuirass Plate + Central Vertical Keel Ridge
    const absPlate = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.36, 0.075), pauldronGoldMain);
    absPlate.position.set(0, 0.41, 0.268);
    this.addInkOutline(absPlate, 1.03);
    f1CollarGrp.add(absPlate);

    const absDome = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 12), pauldronGoldMain);
    absDome.scale.set(0.38, 0.20, 0.065);
    absDome.position.set(0, 0.43, 0.285);
    f1CollarGrp.add(absDome);

    const centerRidge = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.44, 0.06), pauldronGoldRim);
    centerRidge.position.set(0, 0.46, 0.312);
    f1CollarGrp.add(centerRidge);

    // 3D Sculpted Dark-Navy Braided Y-Clasp Bow, Knot & Two Hanging Cords on Front Chest!
    const claspKnot = new THREE.Mesh(new THREE.SphereGeometry(0.062, 12, 10), navyArmorMat);
    claspKnot.scale.set(1.0, 1.0, 0.7);
    claspKnot.position.set(0, 0.71, 0.328);
    f1CollarGrp.add(claspKnot);
    [-1, 1].forEach((sd) => {
      const upperCord = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.042, 0.042), navyArmorMat);
      upperCord.position.set(sd * 0.10, 0.73, 0.322);
      upperCord.rotation.z = sd * 0.16;
      const hangCord = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.28, 0.036), navyArmorMat);
      hangCord.position.set(sd * 0.055, 0.56, 0.332);
      hangCord.rotation.z = sd * -0.18;
      f1CollarGrp.add(upperCord, hangCord);
    });

    // --- BACK 3D RAISED ARMOR PLATES ---
    // 2 Sculpted 3D Raised Golden Shoulder-Blade / Scapula Plates
    [-1, 1].forEach((sd) => {
      const backScap = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), pauldronGoldMain);
      backScap.scale.set(0.24, 0.20, 0.08);
      backScap.position.set(sd * 0.26, 0.78, -0.268);
      backScap.rotation.y = -sd * 0.10;
      backScap.castShadow = true;
      f1CollarGrp.add(backScap);
    });
    // Raised 3D Central Golden Spine Ridge on Back
    const spineRidge = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.78, 0.075), pauldronGoldRim);
    spineRidge.position.set(0, 0.58, -0.278);
    this.addInkOutline(spineRidge, 1.04);
    f1CollarGrp.add(spineRidge);
    // 3 Layered Horizontal Raised Sculpted Golden Back Plates stepping down to waist belt!
    [
      [0.62, 0.88, 0.13, -0.272],
      [0.46, 0.84, 0.13, -0.276],
      [0.30, 0.80, 0.14, -0.272]
    ].forEach(([by, bw, bh, bz]) => {
      const bp = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, 0.068), pauldronGoldMain);
      bp.position.set(0, by, bz);
      this.addInkOutline(bp, 1.03);
      f1CollarGrp.add(bp);
    });

    torso.add(f1CollarGrp);
    extra.gilForm1Collar = f1CollarGrp;

    // Helper: Vertex-sculpted golden shoulder dome (sleek forged royal silhouette!)
    const createPauldronLeafGeo = (sideDir, radX, radY, radZ, archOut) => {
      const geo = new THREE.SphereGeometry(1, 28, 22);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        let vx = pos.getX(i);
        let vy = pos.getY(i);
        let vz = pos.getZ(i);

        // Smooth contoured almond-petal top crest curving cleanly into plump rounded dome!
        let taper = 1.0;
        if (vy > 0) {
          taper = Math.pow(Math.max(0.18, 1.0 - vy * 0.58), 0.42);
        } else {
          taper = 1.0 - Math.pow(Math.abs(vy), 2.1) * 0.22;
        }

        let nx = vx * taper * radX;
        let ny = vy * radY;
        let nz = vz * taper * radZ;

        if (vy > -0.15) {
          const t = (vy + 0.15) / 1.15;
          nx += sideDir * Math.pow(t, 1.55) * archOut;
        }
        if (vz > 0 && vy > -0.4 && vy < 0.65) {
          nz += Math.sin(((vy + 0.4) / 1.05) * Math.PI) * 0.055 * vz;
        }
        pos.setXYZ(i, nx, ny, nz);
      }
      geo.computeVertexNormals();
      return geo;
    };

    // 4. Flush R6 Arms (1:2:1 â€” 0.52 x 1.06 x 0.52) + Form 1 REFINED SCULPTED PAULDRONS + Form 2 Coiled Silver Chains & Ea!
    extra.gilForm1Pauldrons = [];
    [lArm, rArm].forEach((arm, idx) => {
      // Note: idx 0 = lArm (-X, viewer's LEFT = anatomical RIGHT arm!)
      //       idx 1 = rArm (+X, viewer's RIGHT = anatomical LEFT arm!)
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.52, 1.06, 0.52), idx === 0 ? matsF1.rightArmMat : matsF1.leftArmMat);
      m.position.y = -0.51;
      m.castShadow = true;
      this.addInkOutline(m, 1.04);
      arm.add(m);
      extra.armMeshes.push(m);

      // FORM 1 ONLY: REFINED FORGED GOLDEN PAULDRON (snug over shoulder, cleanly bridging to 3D chestplate!)
      const paulGrp = new THREE.Group();
      const sideDir = idx === 0 ? -1 : 1; // -X outer on lArm, +X outer on rArm

      // Layer 1: Main plump gleaming sculpted golden shoulder dome
      const mainShell = new THREE.Mesh(
        createPauldronLeafGeo(sideDir, 0.42, 0.38, 0.42, 0.16),
        pauldronGoldMain
      );
      mainShell.position.set(sideDir * 0.01, 0.08, 0.0);
      mainShell.castShadow = true;
      paulGrp.add(mainShell);

      // Layer 2: Outer layered sculpted golden crescent bevel
      const outerCrescent = new THREE.Mesh(
        createPauldronLeafGeo(sideDir, 0.44, 0.40, 0.36, 0.19),
        pauldronGoldRim
      );
      outerCrescent.position.set(sideDir * 0.07, 0.09, -0.02);
      paulGrp.add(outerCrescent);

      // Layer 3: Sculpted lower golden shoulder cuff hugging upper bicep cleanly
      const lowerCuff = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.048, 8, 18), pauldronGoldRim);
      lowerCuff.rotation.x = Math.PI / 2;
      lowerCuff.scale.set(1.08, 1.05, 0.85);
      lowerCuff.position.set(sideDir * 0.01, -0.17, 0.0);
      paulGrp.add(lowerCuff);

      // Layer 4: Inner upright curved golden shoulder flap neatly framing jaw/neck
      const innerFlap = new THREE.Mesh(
        createPauldronLeafGeo(-sideDir, 0.17, 0.25, 0.34, 0.025),
        pauldronGoldRim
      );
      innerFlap.position.set(-sideDir * 0.23, 0.11, 0.0);
      innerFlap.rotation.z = sideDir * 0.08;
      paulGrp.add(innerFlap);

      // Layer 5: 2 Sleek Forged Bright-Gold Wing-Spikes emerging cleanly from outer flank
      [
        [0.40, 0.02, -1.26, 0.27, 0.155],
        [0.42, -0.13, -1.66, 0.26, 0.155]
      ].forEach(([ox, oy, ang, len, rad]) => {
        const fin = new THREE.Mesh(new THREE.ConeGeometry(rad, len, 4), pauldronGoldSpike);
        fin.scale.set(1.0, 1.0, 0.36);
        fin.position.set(sideDir * ox, oy, -0.02);
        fin.rotation.z = sideDir * ang;
        paulGrp.add(fin);
      });

      arm.add(paulGrp);
      extra.gilForm1Pauldrons.push(paulGrp);

      // FORM 2 ONLY (Anatomical RIGHT hand = lArm, idx 0): SWORD OF RUPTURE â€” EA!
      if (idx === 0) {
        const ea = new THREE.Group();
        const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.45, 8), goldBright);
        const guard = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.05, 6, 14), goldBright);
        guard.position.y = 0.24;
        ea.add(hilt, guard);
        for (let seg = 0; seg < 3; seg++) {
          const cyl = new THREE.Mesh(
            new THREE.CylinderGeometry(0.14 - seg * 0.015, 0.15 - seg * 0.015, 0.56, 10),
            new THREE.MeshStandardMaterial({ color: 0x27272a, emissive: 0xef4444, emissiveIntensity: 0.95 })
          );
          cyl.position.y = 0.58 + seg * 0.58;
          const ring = new THREE.Mesh(new THREE.TorusGeometry(0.16 - seg * 0.01, 0.032, 6, 12), goldBright);
          ring.rotation.x = Math.PI / 2;
          ring.position.y = 0.58 + seg * 0.58;
          ea.add(cyl, ring);
        }
        ea.rotation.x = Math.PI * 0.48;
        ea.position.set(0, -1.04, 0.24);
        ea.visible = false;
        arm.add(ea);
        extra.eaWeapon = ea;
      }

      // FORM 2 ONLY (Anatomical LEFT arm = rArm, idx 1, viewer's RIGHT): TIGHTLY-COILED INTERLOCKING 3D SILVER ENKIDU CHAINS!
      if (idx === 1) {
        const chainGrp = new THREE.Group();
        const steelChainMat = new THREE.MeshPhysicalMaterial({
          color: 0xd4dde8,
          emissive: 0x334155,
          emissiveIntensity: 0.16,
          metalness: 0.84,
          roughness: 0.24,
          clearcoat: 0.45,
          clearcoatRoughness: 0.22,
          envMapIntensity: 1.15
        });
        const linkGeo = new THREE.TorusGeometry(0.044, 0.014, 7, 14);
        linkGeo.scale(1.42, 0.72, 1.0);

        // Helper: rounded-square (superellipse) perimeter hugging the 0.52 x 0.52 arm snugly (ZERO floating gap!)
        const sampleArmPerimeter = (t, yBase, tiltSlope) => {
          const half = 0.278;
          const a = t * Math.PI * 2;
          const ca = Math.cos(a);
          const sa = Math.sin(a);
          // Superellipse exponent p=4.5 hugs flat arm faces tightly while clearing corners smoothly!
          const p = 2 / 4.5;
          const px = Math.sign(ca) * Math.pow(Math.abs(ca), p) * half;
          const pz = Math.sign(sa) * Math.pow(Math.abs(sa), p) * half;
          const py = yBase + px * tiltSlope;
          return new THREE.Vector3(px, py, pz);
        };

        const placeLink = (pos, nextPos, twistAlternator) => {
          const link = new THREE.Mesh(linkGeo, steelChainMat);
          link.position.copy(pos);
          const dir = nextPos.clone().sub(pos).normalize();
          const upRef = Math.abs(dir.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
          const side = new THREE.Vector3().crossVectors(upRef, dir).normalize();
          const orthoUp = new THREE.Vector3().crossVectors(dir, side).normalize();
          // Basis where local X = link length along chain tangent
          const m4 = new THREE.Matrix4().makeBasis(dir, orthoUp, side);
          link.quaternion.setFromRotationMatrix(m4);
          if (twistAlternator) link.rotateX(Math.PI * 0.5);
          link.castShadow = true;
          this.addInkOutline(link, 1.07);
          chainGrp.add(link);
        };

        // 4 snug alternating-slant diagonal coils wrapping the 0.52x0.52 bare left arm!
        const coils = [
          { y: -0.26, slope: -0.18 },
          { y: -0.43, slope:  0.16 },
          { y: -0.60, slope: -0.18 },
          { y: -0.77, slope:  0.15 }
        ];
        const linksPerCoil = 20;
        coils.forEach((coil, ci) => {
          for (let li = 0; li < linksPerCoil; li++) {
            const t0 = li / linksPerCoil;
            const t1 = (li + 1) / linksPerCoil;
            const p0 = sampleArmPerimeter(t0, coil.y, coil.slope);
            const p1 = sampleArmPerimeter(t1, coil.y, coil.slope);
            placeLink(p0, p1, (li + ci) % 2 === 1);
          }
        });

        // Crisp short trailing silver chain tail rising gently off outer-top shoulder (exact Form 2 silhouette!)
        const tailPts = [
          new THREE.Vector3(0.28, -0.14, -0.02),
          new THREE.Vector3(0.29, -0.02, -0.04),
          new THREE.Vector3(0.25,  0.09, -0.05),
          new THREE.Vector3(0.19,  0.19, -0.06),
          new THREE.Vector3(0.12,  0.28, -0.05),
          new THREE.Vector3(0.05,  0.36, -0.04),
          new THREE.Vector3(-0.02, 0.42, -0.03)
        ];
        for (let ti = 0; ti < tailPts.length - 1; ti++) {
          const mid = tailPts[ti].clone().add(tailPts[ti + 1]).multiplyScalar(0.5);
          placeLink(mid, tailPts[ti + 1], ti % 2 === 1);
        }

        chainGrp.visible = false;
        arm.add(chainGrp);
        extra.gilForm2Chains = chainGrp;
      }
    });

    // 5. Flush R6 Ornate Golden Armored Legs (1:2:1 â€” 0.52 x 1.06 x 0.52 with Dark-Navy Diamond Knee Guards!)
    [lLeg, rLeg].forEach((leg) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.52, 1.06, 0.52), matsF1.legMat);
      m.position.y = -0.53;
      m.castShadow = true;
      this.addInkOutline(m, 1.04);
      leg.add(m);
      extra.legMeshes.push(m);
    });

    // 6. SHARED ROYAL LOWER ARMOR (PRESENT IN *BOTH* FORM 1 & FORM 2!):
    //    3D Golden Waist Belt + Upward Center Crest + Flanking Cylindrical Ornaments + Rune Tabard + Flowing Crimson Skirt!
    const royalLower = new THREE.Group();

    const beltBand = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.22, 0.58), goldBright);
    beltBand.position.set(0, 0.06, 0.0);
    this.addInkOutline(beltBand, 1.04);
    royalLower.add(beltBand);

    const centerCrest = new THREE.Mesh(new THREE.ConeGeometry(0.21, 0.36, 4), goldBright);
    centerCrest.position.set(0, 0.21, 0.30);
    centerCrest.rotation.y = Math.PI / 4;
    centerCrest.scale.set(1.0, 1.0, 0.36);
    this.addInkOutline(centerCrest, 1.05);
    royalLower.add(centerCrest);

    // Flanking sculpted hanging cylindrical golden ornaments / tassels
    [-0.27, 0.27].forEach((ox) => {
      const orn = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.068, 0.36, 10), goldBright);
      orn.position.set(ox, -0.15, 0.29);
      this.addInkOutline(orn, 1.05);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), goldBright);
      cap.position.set(ox, -0.32, 0.29);
      royalLower.add(orn, cap);
    });

    // Long Sculpted Central Golden Rune-Inscribed Front Tabard!
    const frontTabard = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.72, 0.09), tabardMat);
    frontTabard.position.set(0, -0.34, 0.32);
    frontTabard.rotation.x = -0.06;
    this.addInkOutline(frontTabard, 1.05);
    royalLower.add(frontTabard);

    // Dramatic Flowing Dark-Crimson Royal Skirt Panels (Side flares + central drape + back drape!)
    [-1, 1].forEach((sd) => {
      const sideSkirt = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.96, 0.56), crimsonVelvetMat);
      sideSkirt.position.set(sd * 0.46, -0.46, 0.0);
      sideSkirt.rotation.z = sd * 0.24;
      this.addInkOutline(sideSkirt, 1.04);
      royalLower.add(sideSkirt);
    });
    const frontCrimsonDrape = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.92, 0.06), crimsonVelvetMat);
    frontCrimsonDrape.position.set(0, -0.46, 0.27);
    frontCrimsonDrape.rotation.x = -0.08;
    this.addInkOutline(frontCrimsonDrape, 1.04);
    const backCrimsonDrape = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.94, 0.07), crimsonVelvetMat);
    backCrimsonDrape.position.set(0, -0.46, -0.30);
    backCrimsonDrape.rotation.x = 0.14;
    this.addInkOutline(backCrimsonDrape, 1.04);
    royalLower.add(frontCrimsonDrape, backCrimsonDrape);
    torso.add(royalLower);
    extra.gilRoyalLower = royalLower;

    // 7. FORM 2 ONLY: SLEEK PBR CLEARCOAT 3D SPIKED GOLD NECKLACE COLLAR hugging cleanly around head.obj base!
    const f2Collar = new THREE.Group();
    const collarGoldMat = new THREE.MeshPhysicalMaterial({
      color: 0xf4c430,
      emissive: 0x925800,
      emissiveIntensity: 0.22,
      metalness: 0.72,
      roughness: 0.20,
      clearcoat: 0.85,
      clearcoatRoughness: 0.14,
      envMapIntensity: 1.15
    });
    const neckRing = new THREE.Mesh(new THREE.TorusGeometry(0.30, 0.032, 10, 24), collarGoldMat);
    neckRing.rotation.x = Math.PI / 2;
    neckRing.scale.set(1.12, 0.86, 1.0);
    neckRing.position.set(0, 1.068, 0.01);
    f2Collar.add(neckRing);

    // Helper: diamond-faceted PBR gold spike pointing downward/outward cleanly outside torso box (z=+-0.26, top y=1.06)!
    const addCollarSpike = (x, y, z, len, rad, rotX, rotY, rotZ) => {
      const geo = new THREE.ConeGeometry(rad, len, 4);
      geo.rotateY(Math.PI * 0.25);
      const sp = new THREE.Mesh(geo, collarGoldMat);
      sp.scale.set(1.0, 1.0, 0.56);
      sp.position.set(x, y, z);
      sp.rotation.order = 'YXZ';
      sp.rotation.set(rotX, rotY, rotZ);
      sp.castShadow = true;
      this.addInkOutline(sp, 1.05);
      f2Collar.add(sp);
    };

    // Front 5 spikes draping cleanly over sternum & upper chest (+0.02 outside z=0.26 front face!)
    addCollarSpike( 0.000, 0.905, 0.282, 0.34, 0.068, Math.PI - 0.05,  0.00,  0.00);
    addCollarSpike(-0.135, 0.955, 0.280, 0.25, 0.058, Math.PI - 0.07, -0.10, -0.18);
    addCollarSpike( 0.135, 0.955, 0.280, 0.25, 0.058, Math.PI - 0.07,  0.10,  0.18);
    addCollarSpike(-0.265, 0.990, 0.278, 0.21, 0.052, Math.PI - 0.09, -0.18, -0.34);
    addCollarSpike( 0.265, 0.990, 0.278, 0.21, 0.052, Math.PI - 0.09,  0.18,  0.34);

    // Flanking 4 upper collarbone/shoulder spikes fanning cleanly across top of torso (y >= 1.065, zero chest clip!)
    addCollarSpike(-0.365, 1.068, 0.205, 0.19, 0.048, Math.PI * 0.62, -0.58, -0.68);
    addCollarSpike( 0.365, 1.068, 0.205, 0.19, 0.048, Math.PI * 0.62,  0.58,  0.68);
    addCollarSpike(-0.405, 1.082, 0.040, 0.17, 0.044, Math.PI * 0.56, -1.25, -0.82);
    addCollarSpike( 0.405, 1.082, 0.040, 0.17, 0.044, Math.PI * 0.56,  1.25,  0.82);

    // Back 4 spikes draping cleanly over upper back (z = -0.278)
    addCollarSpike(-0.135, 0.985, -0.278, 0.19, 0.048, Math.PI + 0.07,  0.10, -0.14);
    addCollarSpike( 0.135, 0.985, -0.278, 0.19, 0.048, Math.PI + 0.07, -0.10,  0.14);
    addCollarSpike(-0.265, 1.005, -0.276, 0.16, 0.044, Math.PI + 0.09,  0.18, -0.28);
    addCollarSpike( 0.265, 1.005, -0.276, 0.16, 0.044, Math.PI + 0.09, -0.18,  0.28);

    f2Collar.visible = false;
    torso.add(f2Collar);
    extra.gilForm2Collar = f2Collar;

    // Back kept 100% clean (no permanent floating rings behind Gilgamesh â€” portals open dynamically on attack!)

    // Golden-Crimson Flame Aura Planes (Awakening Form 2!)
    const auraGrp = new THREE.Group();
    const flameMat = new THREE.MeshBasicMaterial({
      map: this.createFlameAuraTexture('rgba(254, 240, 138, 0.85)', 'rgba(220, 38, 38, 0.38)'),
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const p1 = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 3.8), flameMat);
    p1.position.y = 0.72;
    const p2 = p1.clone(); p2.rotation.y = Math.PI / 2;
    auraGrp.add(p1, p2);
    auraGrp.visible = false;
    torso.add(auraGrp);
    extra.astdBackAura = auraGrp;
    extra.flameMat = flameMat;

    // 8. ASYNC REAL ROBLOX STUDIO .OBJ / .MTL / .PNG MESHES FOR GILGAMESH (1:1 Authentic Geometry & Textures!)
    // Roblox faces -Z -> rotation.y = Math.PI faces +Z; Roblox Right(+X) -> lArm(-X), Roblox Left(-X) -> rArm(+X)!
    const eaPivot = new THREE.Vector3(-0.554, 5.40, -0.841);
    const loadPromise = Promise.all([
      this.loadRobloxObjPart('assets/models/gilgamesh/hair/', 'hair.obj', 'hair.mtl', { style: 'hair' }),
      this.loadRobloxObjPart('assets/models/gilgamesh/pauldron_right/', 'Rightshoulder.obj', 'Rightshoulder.mtl', { style: 'gold' }),
      this.loadRobloxObjPart('assets/models/gilgamesh/pauldron_left/', 'Leftshoulder.obj', 'Leftshoulder.mtl', { style: 'gold' }),
      this.loadRobloxObjPart('assets/models/gilgamesh/skirt/', 'Torso.obj', 'Torso.mtl', { style: 'gold' }),
      this.loadRobloxObjPart('assets/models/gilgamesh/ea/', 'EA.obj', 'EA.mtl', { style: 'ea', pivotOffset: eaPivot }),
      this.loadRobloxObjPart('assets/textures/gilgamesh/torso/', 'TO.obj', 'TO.mtl', { style: 'body' }),
      this.loadRobloxObjPart('assets/textures/gilgamesh/right_arm/', 'rightarrm.obj', 'rightarrm.mtl', { style: 'body' }),
      this.loadRobloxObjPart('assets/textures/gilgamesh/left_arm/', 'leftarm.obj', 'leftarm.mtl', { style: 'body' }),
      this.loadRobloxObjPart('assets/textures/gilgamesh/right_leg/', 'rightleg.obj', 'rightleg.mtl', { style: 'body' }),
      this.loadRobloxObjPart('assets/textures/gilgamesh/left_leg/', 'leftleg.obj', 'leftleg.mtl', { style: 'body' }),
      this.loadRobloxObjPart('assets/textures/gilgamesh/face/', 'head.obj', 'head.mtl', { style: 'head' }),
      this.loadGilgameshFaceImages()
    ]).then(([hairObj, paulRObj, paulLObj, armorSkirtObj, eaObj, torsoBodyObj, rArmBodyObj, lArmBodyObj, rLegBodyObj, lLegBodyObj, headObj]) => {
      if (headObj) {
        // Keep real Roblox head.mtl peach-tan skin texture (#e6b993) + curved-plane 4-expression face overlay cleanly on top!
        headObj.scale.setScalar(0.60);
        headObj.rotation.y = Math.PI;
        headObj.position.set(0, 0.30, 0);
        head.add(headObj);
        extra.gilObjRefs.headObj = headObj;
      }
      if (hairObj) {
        hairObj.scale.setScalar(0.58);
        hairObj.rotation.y = Math.PI;
        hairObj.position.set(0, 0.49, -0.035);
        head.add(hairObj);
        extra.gilObjRefs.hair = hairObj;
      }
      if (paulRObj) {
        paulRObj.scale.set(0.52, 0.53, 0.52);
        paulRObj.rotation.y = Math.PI;
        paulRObj.position.set(-0.104, -0.008, 0.002);
        lArm.add(paulRObj);
        extra.gilObjRefs.pauldronRight = paulRObj;
      }
      if (paulLObj) {
        paulLObj.scale.set(0.52, 0.53, 0.52);
        paulLObj.rotation.y = Math.PI;
        paulLObj.position.set(0.104, -0.008, 0.002);
        rArm.add(paulLObj);
        extra.gilObjRefs.pauldronLeft = paulLObj;
      }
      if (armorSkirtObj) {
        armorSkirtObj.scale.set(0.52, 0.53, 0.52);
        armorSkirtObj.rotation.y = Math.PI;
        armorSkirtObj.position.set(-0.007, 0.183, -0.033);
        torso.add(armorSkirtObj);
        extra.gilObjRefs.armorSkirt = armorSkirtObj;
      }
      if (eaObj) {
        eaObj.scale.setScalar(0.36);
        eaObj.rotation.set(Math.PI * 0.48, Math.PI, 0);
        eaObj.position.set(0, -1.04, 0.24);
        eaObj.visible = false;
        // Keep all EA.obj segments locked solidly together in their exact Roblox relative positions!
        extra.eaSpinSegments = [];
        lArm.add(eaObj);
        extra.gilObjRefs.ea = eaObj;
      }
      if (torsoBodyObj) {
        torsoBodyObj.scale.set(0.52, 0.53, 0.52);
        torsoBodyObj.rotation.y = Math.PI;
        torsoBodyObj.position.set(0, 0.53, 0);
        torso.add(torsoBodyObj);
        extra.gilObjRefs.torsoBody = torsoBodyObj;
      }
      if (rArmBodyObj) {
        rArmBodyObj.scale.set(0.52, 0.53, 0.52);
        rArmBodyObj.rotation.y = Math.PI;
        rArmBodyObj.position.set(0, -0.51, 0);
        lArm.add(rArmBodyObj);
        extra.gilObjRefs.rightArmBody = rArmBodyObj;
      }
      if (lArmBodyObj) {
        lArmBodyObj.scale.set(0.52, 0.53, 0.52);
        lArmBodyObj.rotation.y = Math.PI;
        lArmBodyObj.position.set(0, -0.51, 0);
        rArm.add(lArmBodyObj);
        extra.gilObjRefs.leftArmBody = lArmBodyObj;
      }
      if (rLegBodyObj) {
        rLegBodyObj.scale.set(0.52, 0.53, 0.52);
        rLegBodyObj.rotation.y = Math.PI;
        rLegBodyObj.position.set(0, -0.53, 0);
        lLeg.add(rLegBodyObj);
        extra.gilObjRefs.rightLegBody = rLegBodyObj;
      }
      if (lLegBodyObj) {
        lLegBodyObj.scale.set(0.52, 0.53, 0.52);
        lLegBodyObj.rotation.y = Math.PI;
        lLegBodyObj.position.set(0, -0.53, 0);
        rLeg.add(lLegBodyObj);
        extra.gilObjRefs.leftLegBody = lLegBodyObj;
      }

      this.syncGilgameshObjVisibility(extra, extra.gilFormIndex || 0);
      if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
        window.dispatchEvent(new CustomEvent('anime-assets-ready', { detail: { charId: 'gilgamesh' } }));
      }
    });
    this.pendingAssetPromises.push(loadPromise);
  }

  // ---- 5. SUNG JIN-WOO â€” 1:1 ABA HEAD (GLOWING VIOLET EYES + SHAGGY BLACK HAIR) + FULL 7-STAGE R6 BODY! ----
  createJinWooFace(awakened = false) {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 512;
    const ctx = c.getContext('2d');

    const e = document.createElement('canvas');
    e.width = 512; e.height = 512;
    const ectx = e.getContext('2d');
    ectx.fillStyle = '#000000';
    ectx.fillRect(0, 0, 512, 512);

    const cx = 256;

    // 1. Warm matte tan-peach skin matching exact ABA close-up reference (#c89f79)
    ctx.fillStyle = '#c89f79';
    ctx.fillRect(0, 0, 512, 512);

    // Soft warm jawline contour shading along chin
    const jawG = ctx.createLinearGradient(0, 412, 0, 512);
    jawG.addColorStop(0, 'rgba(104, 62, 36, 0)');
    jawG.addColorStop(1, 'rgba(92, 52, 28, 0.28)');
    ctx.fillStyle = jawG;
    ctx.fillRect(0, 412, 512, 100);

    // Subtle dark cast shadow beneath the heavy shaggy bangs across forehead & upper eyes
    const bangShadow = ctx.createLinearGradient(0, 145, 0, 266);
    bangShadow.addColorStop(0, 'rgba(12, 10, 18, 0.42)');
    bangShadow.addColorStop(0.65, 'rgba(18, 12, 24, 0.22)');
    bangShadow.addColorStop(1, 'rgba(18, 12, 24, 0)');
    ctx.fillStyle = bangShadow;
    ctx.fillRect(0, 145, 512, 121);

    // Pitch-black top hairline cap so zero skin peeks between crown locks
    ctx.fillStyle = '#09090d';
    ctx.fillRect(0, 0, 512, 148);

    // 2. Calm serious dark eyebrows (mostly veiled under bangs, subtly peeking through right-eye slit!)
    ctx.fillStyle = '#3c261c';
    [-1, 1].forEach((s) => {
      ctx.beginPath();
      ctx.moveTo(cx + s * 14, 232);
      ctx.lineTo(cx + s * 72, 222);
      ctx.lineTo(cx + s * 74, 228);
      ctx.lineTo(cx + s * 16, 238);
      ctx.closePath();
      ctx.fill();
    });

    // 3. Signature Cold Glowing Violet-White Shadow Monarch Eyes (intensifies further in Stage 4+!)
    [-1, 1].forEach((s) => {
      const ex = cx + s * 45;
      const ey = 258;
      const auraR = awakened ? 42 : 34;

      // Radiant lavender-violet aura bleeding gently around the eye socket
      const auraG = ctx.createRadialGradient(ex, ey + 2, 4, ex, ey + 2, auraR);
      auraG.addColorStop(0, awakened ? 'rgba(233, 213, 255, 0.88)' : 'rgba(216, 180, 254, 0.72)');
      auraG.addColorStop(0.45, awakened ? 'rgba(168, 85, 247, 0.62)' : 'rgba(168, 85, 247, 0.46)');
      auraG.addColorStop(1, 'rgba(168, 85, 247, 0)');
      ctx.fillStyle = auraG;
      ctx.fillRect(ex - auraR - 2, ey - auraR, auraR * 2 + 4, auraR * 2 + 4);

      // Narrow, sharp luminous sclera
      ctx.fillStyle = '#f5f0ff';
      ctx.beginPath();
      ctx.moveTo(ex - s * 25, ey + 1);
      ctx.lineTo(ex + s * 28, ey - 7);
      ctx.lineTo(ex + s * 23, ey + 11);
      ctx.lineTo(ex - s * 20, ey + 11);
      ctx.closePath();
      ctx.fill();

      // Luminous violet-purple iris + intense white-hot pupil core
      const irisG = ctx.createRadialGradient(ex, ey + 2, 1.5, ex, ey + 2, 14.5);
      irisG.addColorStop(0.0, '#ffffff');
      irisG.addColorStop(0.36, '#faf5ff');
      irisG.addColorStop(0.62, '#c084fc');
      irisG.addColorStop(0.86, '#9333ea');
      irisG.addColorStop(1.0, 'rgba(107, 33, 168, 0.15)');
      ctx.fillStyle = irisG;
      ctx.beginPath();
      ctx.arc(ex, ey + 2, 14.5, 0, Math.PI * 2);
      ctx.fill();

      // Crisp violet-white light-flare streak horizontally across the glowing pupil
      const flareW = awakened ? 26 : 20;
      const flareG = ctx.createLinearGradient(ex - flareW, ey + 2, ex + flareW, ey + 2);
      flareG.addColorStop(0, 'rgba(192, 132, 252, 0)');
      flareG.addColorStop(0.3, 'rgba(233, 213, 255, 0.88)');
      flareG.addColorStop(0.5, '#ffffff');
      flareG.addColorStop(0.7, 'rgba(233, 213, 255, 0.88)');
      flareG.addColorStop(1, 'rgba(192, 132, 252, 0)');
      ctx.fillStyle = flareG;
      ctx.fillRect(ex - flareW, ey - 1.5, flareW * 2, 6.5);

      // Sharp dark upper lash line casting cold menacing shadow
      ctx.fillStyle = '#0e0a14';
      ctx.beginPath();
      ctx.moveTo(ex - s * 27, ey - 1);
      ctx.lineTo(ex + s * 30, ey - 10);
      ctx.lineTo(ex + s * 28, ey - 2);
      ctx.lineTo(ex - s * 24, ey + 3);
      ctx.closePath();
      ctx.fill();

      // Soft muted violet-brown lower eyelid line
      ctx.strokeStyle = 'rgba(72, 46, 86, 0.58)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(ex - s * 19, ey + 12);
      ctx.lineTo(ex + s * 21, ey + 11.5);
      ctx.stroke();

      // --- Matching Emissive Glow Map (makes ONLY the violet-white eyes glow in 3D!) ---
      const eg = ectx.createRadialGradient(ex, ey + 2, 2, ex, ey + 2, awakened ? 32 : 26);
      eg.addColorStop(0.0, '#ffffff');
      eg.addColorStop(0.28, '#f3e8ff');
      eg.addColorStop(0.54, '#c084fc');
      eg.addColorStop(0.80, '#7c3aed');
      eg.addColorStop(1.0, '#000000');
      ectx.fillStyle = eg;
      ectx.beginPath();
      ectx.ellipse(ex, ey + 2, awakened ? 30 : 25, awakened ? 17 : 14, 0, 0, Math.PI * 2);
      ectx.fill();
    });

    // 4. Clean thin vertical center nose bridge shadow (exact match to photo!)
    const ng = ctx.createLinearGradient(cx, 296, cx, 354);
    ng.addColorStop(0, 'rgba(110, 66, 40, 0.12)');
    ng.addColorStop(0.35, 'rgba(104, 62, 36, 0.72)');
    ng.addColorStop(0.85, 'rgba(96, 56, 32, 0.80)');
    ng.addColorStop(1, 'rgba(96, 56, 32, 0.15)');
    ctx.fillStyle = ng;
    ctx.beginPath();
    ctx.moveTo(cx - 2.0, 298);
    ctx.lineTo(cx + 2.2, 298);
    ctx.lineTo(cx + 2.8, 352);
    ctx.lineTo(cx - 2.6, 352);
    ctx.closePath();
    ctx.fill();

    // 5. Calm, stoic flat-neutral closed mouth + subtle centered lower-lip shadow!
    ctx.strokeStyle = '#744c34';
    ctx.lineWidth = 3.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - 22, 388);
    ctx.quadraticCurveTo(cx, 384, cx + 22, 388);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(108, 66, 42, 0.72)';
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.moveTo(cx - 8, 401);
    ctx.lineTo(cx + 8, 401);
    ctx.stroke();

    const map = this.setSRGB(new THREE.CanvasTexture(c));
    const emissiveMap = this.setSRGB(new THREE.CanvasTexture(e));
    return { map, emissiveMap };
  }

  createJinWooFaceMaterial(awakened = false) {
    const f = this.createJinWooFace(awakened);
    return new THREE.MeshStandardMaterial({
      map: f.map,
      emissive: new THREE.Color(0xffffff),
      emissiveMap: f.emissiveMap,
      emissiveIntensity: awakened ? 1.85 : 1.40,
      roughness: 0.86,
      metalness: 0.0,
      envMapIntensity: 0.25
    });
  }

  // Seamless vertical-tileable 512x512 Fresnel-edge holographic white-violet aura texture:
  // Keeps interior ~65% near-transparent (100% razor armor visibility!) while concentrating luminous rim glow & holo wisps at outer edges!
  createMonarchHoloEnergyTexture() {
    if (this._monarchHoloTex) return this._monarchHoloTex;
    const c = document.createElement('canvas');
    c.width = 512; c.height = 512;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 512, 512);

    // 1. Blazing white-violet Fresnel-like outer border shimmer; interior 65% stays crystal-clear (~0.02-0.05 alpha)!
    const edgeG = ctx.createLinearGradient(0, 0, 512, 0);
    edgeG.addColorStop(0.00, 'rgba(255, 255, 255, 0.92)');
    edgeG.addColorStop(0.05, 'rgba(216, 180, 254, 0.78)');
    edgeG.addColorStop(0.13, 'rgba(139, 92, 246, 0.28)');
    edgeG.addColorStop(0.20, 'rgba(124, 58, 237, 0.04)');
    edgeG.addColorStop(0.50, 'rgba(124, 58, 237, 0.01)');
    edgeG.addColorStop(0.80, 'rgba(124, 58, 237, 0.04)');
    edgeG.addColorStop(0.87, 'rgba(139, 92, 246, 0.28)');
    edgeG.addColorStop(0.95, 'rgba(216, 180, 254, 0.78)');
    edgeG.addColorStop(1.00, 'rgba(255, 255, 255, 0.92)');
    ctx.fillStyle = edgeG;
    ctx.fillRect(0, 0, 512, 512);

    // 2. Delicate rising translucent holographic flame wisps strictly hugging the left & right rims (periodic in Y!)
    const rimStreams = [
      { bx: 24,  amp: 12, freq: 2, phase: 0.0, w: 6.5, col: '#c084fc', core: '#ffffff' },
      { bx: 56,  amp: 14, freq: 3, phase: 1.7, w: 3.5, col: '#a855f7', core: '#e9d5ff' },
      { bx: 456, amp: 14, freq: 3, phase: 3.4, w: 3.5, col: '#a855f7', core: '#e9d5ff' },
      { bx: 488, amp: 12, freq: 2, phase: 5.1, w: 6.5, col: '#c084fc', core: '#ffffff' }
    ];
    const strokeRim = (st, col, lw, alpha) => {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = col;
      ctx.lineWidth = lw;
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (let y = 0; y <= 512; y += 8) {
        const ang = (y / 512) * Math.PI * 2 * st.freq + st.phase;
        const x = st.bx + Math.sin(ang) * st.amp + Math.cos(ang * 2) * (st.amp * 0.25);
        if (y === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.restore();
    };
    rimStreams.forEach((st) => {
      strokeRim(st, st.col, st.w * 2.2, 0.34);
      strokeRim(st, st.col, st.w, 0.62);
      strokeRim(st, st.core, Math.max(1.8, st.w * 0.36), 0.90);
    });

    // 3. Tiny crisp floating white-violet holographic diamond motes & hairline sparkles across the interior (zero clutter!)
    for (let i = 0; i < 22; i++) {
      const mx = ((i * 197 + 43) % 440) + 36;
      const my = ((i * 131 + 29) % 464) + 24;
      const r = 3.5 + (i % 3) * 2.2;
      const mg = ctx.createRadialGradient(mx, my, 0.5, mx, my, r * 2.6);
      mg.addColorStop(0.0, 'rgba(255, 255, 255, 0.85)');
      mg.addColorStop(0.45, 'rgba(192, 132, 252, 0.32)');
      mg.addColorStop(1.0, 'rgba(139, 92, 246, 0)');
      ctx.fillStyle = mg;
      ctx.beginPath(); ctx.arc(mx, my, r * 2.6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
      ctx.beginPath();
      ctx.moveTo(mx, my - r); ctx.lineTo(mx + r * 0.65, my);
      ctx.lineTo(mx, my + r); ctx.lineTo(mx - r * 0.65, my);
      ctx.closePath(); ctx.fill();
    }

    const tex = this.setSRGB(new THREE.CanvasTexture(c));
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 8;
    tex.needsUpdate = true;
    this._monarchHoloTex = tex;
    return tex;
  }

  createMonarchWingCoreTexture() {
    if (this._monarchWingCoreTex) return this._monarchWingCoreTex;
    const c = document.createElement('canvas');
    c.width = 512; c.height = 512;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 512, 512);

    // 1. Deep royal-violet & electric-indigo outer radiant aura cloud
    const bg = ctx.createRadialGradient(256, 206, 18, 256, 218, 232);
    bg.addColorStop(0.00, 'rgba(255, 255, 255, 0.96)');
    bg.addColorStop(0.22, 'rgba(216, 180, 254, 0.82)');
    bg.addColorStop(0.48, 'rgba(139, 92, 246, 0.56)');
    bg.addColorStop(0.76, 'rgba(76, 29, 149, 0.24)');
    bg.addColorStop(1.00, 'rgba(59, 7, 100, 0)');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 512, 512);

    // Helper: draw layered jagged energy flame shape (outer violet -> mid lavender -> pure white-hot core)
    const drawWingLayer = (fillCol, shadowCol, blur, scaleW, scaleH) => {
      ctx.save();
      ctx.translate(256, 206);
      ctx.scale(scaleW, scaleH);
      ctx.fillStyle = fillCol;
      ctx.shadowColor = shadowCol;
      ctx.shadowBlur = blur;

      // Symmetrical jagged energy wings flaring UP-LEFT & UP-RIGHT across upper chest!
      [-1, 1].forEach((s) => {
        ctx.beginPath();
        ctx.moveTo(0, -18);
        ctx.lineTo(s * 54, -44);
        ctx.lineTo(s * 76, -82);
        ctx.lineTo(s * 102, -56);
        ctx.lineTo(s * 150, -112);
        ctx.lineTo(s * 164, -76);
        ctx.lineTo(s * 212, -124);
        ctx.lineTo(s * 176, -42);
        ctx.lineTo(s * 138, -24);
        ctx.lineTo(s * 116, 4);
        ctx.lineTo(s * 72, 16);
        ctx.lineTo(0, 34);
        ctx.closePath();
        ctx.fill();
      });

      // Fierce blazing vertical flame tail shooting DOWN the center sternum!
      ctx.beginPath();
      ctx.moveTo(-26, 10);
      ctx.lineTo(-42, 72);
      ctx.lineTo(-22, 104);
      ctx.lineTo(-34, 152);
      ctx.lineTo(-14, 186);
      ctx.lineTo(0, 258);
      ctx.lineTo(14, 186);
      ctx.lineTo(34, 152);
      ctx.lineTo(22, 104);
      ctx.lineTo(42, 72);
      ctx.lineTo(26, 10);
      ctx.closePath();
      ctx.fill();

      // Blazing heart orb core
      ctx.beginPath();
      ctx.ellipse(0, 2, 54, 62, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };

    drawWingLayer('rgba(124, 58, 237, 0.85)', '#7c3aed', 28, 1.08, 1.06);
    drawWingLayer('rgba(216, 180, 254, 0.94)', '#c084fc', 16, 0.96, 0.96);
    drawWingLayer('#ffffff', '#f5d0fe', 8, 0.82, 0.84);

    this._monarchWingCoreTex = this.setSRGB(new THREE.CanvasTexture(c));
    return this._monarchWingCoreTex;
  }

  createJinWooMaterials(formIndex = 0) {
    const fi = Math.max(0, Math.min(2, formIndex | 0));
    // Form 1 and Form 2 share the exact same 1024x1024 obsidian Monarch armor materials!
    const cacheKey = fi === 0 ? 0 : 1;
    if (this.jinwooMatCache && this.jinwooMatCache[cacheKey]) {
      return this.jinwooMatCache[cacheKey];
    }

    const mkCloth1024 = (drawFn, drawBumpFn = null, matOpts = {}) => {
      const c = document.createElement('canvas'); c.width = 1024; c.height = 1024;
      const ctx = c.getContext('2d');
      drawFn(ctx);
      const tex = this.setSRGB(new THREE.CanvasTexture(c));
      let bumpTex = null;
      if (drawBumpFn) {
        const bc = document.createElement('canvas'); bc.width = 512; bc.height = 512;
        const bctx = bc.getContext('2d');
        bctx.fillStyle = '#808080'; bctx.fillRect(0, 0, 512, 512);
        drawBumpFn(bctx);
        bumpTex = new THREE.CanvasTexture(bc);
        bumpTex.needsUpdate = true;
      }
      const opts = {
        map: tex,
        roughness: matOpts.roughness !== undefined ? matOpts.roughness : 0.78,
        metalness: matOpts.metalness !== undefined ? matOpts.metalness : 0.04,
        envMapIntensity: matOpts.envMapIntensity !== undefined ? matOpts.envMapIntensity : 0.28
      };
      if (bumpTex) {
        opts.bumpMap = bumpTex;
        opts.bumpScale = matOpts.bumpScale !== undefined ? matOpts.bumpScale : 0.015;
      }
      return new THREE.MeshStandardMaterial(opts);
    };

    const mkMonarchArmor1024 = (drawFn) => {
      const c = document.createElement('canvas'); c.width = 1024; c.height = 1024;
      const ctx = c.getContext('2d');
      const e = document.createElement('canvas'); e.width = 1024; e.height = 1024;
      const ectx = e.getContext('2d');
      ectx.fillStyle = '#000000'; ectx.fillRect(0, 0, 1024, 1024);
      const b = document.createElement('canvas'); b.width = 1024; b.height = 1024;
      const bctx = b.getContext('2d');
      bctx.fillStyle = '#808080'; bctx.fillRect(0, 0, 1024, 1024);

      // Razor-sharp blazing neon-violet/white energy crack renderer (1024px studio precision!)
      const drawCrack = (pts, w = 14) => {
        const strokePts = (g, col, lw) => {
          g.strokeStyle = col; g.lineWidth = lw; g.lineCap = 'round'; g.lineJoin = 'round';
          g.beginPath();
          pts.forEach((p, i) => { if (i === 0) g.moveTo(p[0], p[1]); else g.lineTo(p[0], p[1]); });
          g.stroke();
        };
        strokePts(ctx, 'rgba(139, 92, 246, 0.56)', w * 2.4);
        strokePts(ctx, '#a855f7', w * 1.15);
        strokePts(ctx, '#f5f0ff', Math.max(3.5, w * 0.48));
        strokePts(ectx, '#7c3aed', w * 2.2);
        strokePts(ectx, '#c084fc', w * 1.1);
        strokePts(ectx, '#ffffff', Math.max(3.2, w * 0.44));
        strokePts(bctx, '#242424', w * 1.25);
      };

      drawFn(ctx, ectx, bctx, drawCrack);

      const map = this.setSRGB(new THREE.CanvasTexture(c));
      const emissiveMap = this.setSRGB(new THREE.CanvasTexture(e));
      const bumpMap = new THREE.CanvasTexture(b);
      bumpMap.needsUpdate = true;

      return new THREE.MeshStandardMaterial({
        map,
        bumpMap,
        bumpScale: 0.022,
        emissive: new THREE.Color(0xffffff),
        emissiveMap,
        emissiveIntensity: 1.65,
        roughness: 0.24,
        metalness: 0.72,
        envMapIntensity: 1.05
      });
    };

    const skinTone = '#cfa27c';
    let result;

    if (cacheKey === 0) {
      // === FORM 0: ARC KIáº¾N (ANT KILLER â€” 1:1 Match: Rumpled White-Grey Tee + Open Black Trenchcoat + Rolled Forearms!) ===
      const coatBlack = new THREE.MeshStandardMaterial({
        color: 0x07070b,
        roughness: 0.80,
        metalness: 0.04,
        envMapIntensity: 0.22
      });
      const skinCap = new THREE.MeshStandardMaterial({
        color: 0xcfa27c,
        roughness: 0.74,
        metalness: 0.02,
        envMapIntensity: 0.24
      });

      const torsoFront = mkCloth1024((ctx) => {
        // Pitch-black open trenchcoat framing sides
        ctx.fillStyle = '#07070b';
        ctx.fillRect(0, 0, 1024, 1024);

        // Crisp rumpled off-white / cool-grey T-shirt center panel
        const shirtG = ctx.createLinearGradient(180, 0, 844, 1024);
        shirtG.addColorStop(0.0, '#d8dde6');
        shirtG.addColorStop(0.45, '#e6eaf2');
        shirtG.addColorStop(0.85, '#cfd5e0');
        shirtG.addColorStop(1.0, '#bcc3d2');
        ctx.fillStyle = shirtG;
        ctx.fillRect(166, 130, 692, 844);

        // Muscular shadowed tan neck & collarbone V-opening peeking above crew-neck collar!
        ctx.fillStyle = skinTone;
        ctx.beginPath();
        ctx.moveTo(276, 0); ctx.lineTo(748, 0); ctx.lineTo(686, 152);
        ctx.quadraticCurveTo(512, 198, 338, 152); ctx.closePath();
        ctx.fill();
        // Warm shadow under chin & neck tendons
        const neckSh = ctx.createLinearGradient(512, 0, 512, 168);
        neckSh.addColorStop(0, 'rgba(92, 54, 34, 0.52)');
        neckSh.addColorStop(0.55, 'rgba(116, 72, 46, 0.24)');
        neckSh.addColorStop(1, 'rgba(116, 72, 46, 0)');
        ctx.fillStyle = neckSh;
        ctx.fillRect(280, 0, 464, 170);
        // Bold black manga-ink neck tendons & collarbone lines matching reference!
        ctx.strokeStyle = '#140e0b';
        ctx.lineCap = 'round';
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.moveTo(426, 26); ctx.quadraticCurveTo(466, 98, 504, 148);
        ctx.moveTo(598, 26); ctx.quadraticCurveTo(558, 98, 520, 148);
        ctx.moveTo(356, 76); ctx.quadraticCurveTo(432, 118, 488, 132);
        ctx.moveTo(668, 76); ctx.quadraticCurveTo(592, 118, 536, 132);
        ctx.stroke();

        // Crisp dark ribbed crew-neck collar border
        ctx.strokeStyle = '#252936';
        ctx.lineWidth = 18;
        ctx.beginPath();
        ctx.moveTo(324, 140); ctx.quadraticCurveTo(512, 204, 700, 140);
        ctx.stroke();

        // Soft grey manga cloth shadow wedges under folds
        ctx.fillStyle = 'rgba(130, 140, 162, 0.42)';
        const foldShadows = [
          [[248, 210], [520, 294], [768, 200], [748, 248], [520, 338], [268, 250]],
          [[212, 332], [492, 434], [790, 348], [768, 398], [492, 480], [234, 384]],
          [[244, 526], [560, 622], [794, 536], [770, 588], [556, 668], [260, 578]],
          [[230, 738], [528, 796], [786, 720], [774, 764], [528, 838], [244, 778]]
        ];
        foldShadows.forEach((poly) => {
          ctx.beginPath();
          poly.forEach((p, i) => { if (i === 0) ctx.moveTo(p[0], p[1]); else ctx.lineTo(p[0], p[1]); });
          ctx.closePath();
          ctx.fill();
        });

        // Bold jagged diagonal manga-ink cloth folds across rumpled white T-shirt!
        ctx.strokeStyle = '#14161e';
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.lineWidth = 13;
        ctx.beginPath();
        ctx.moveTo(450, 248); ctx.lineTo(526, 286); ctx.lineTo(612, 244);
        ctx.moveTo(234, 340); ctx.quadraticCurveTo(440, 412, 514, 444); ctx.lineTo(754, 382);
        ctx.moveTo(256, 540); ctx.quadraticCurveTo(446, 614, 580, 636); ctx.lineTo(772, 560);
        ctx.moveTo(240, 650); ctx.lineTo(442, 686); ctx.lineTo(668, 638);
        ctx.moveTo(272, 778); ctx.quadraticCurveTo(516, 822, 762, 756);
        ctx.moveTo(250, 886); ctx.lineTo(498, 938); ctx.lineTo(768, 892);
        ctx.stroke();

        // Crisp shirt hem & black trouser top peek at bottom edge
        ctx.fillStyle = '#07070b';
        ctx.fillRect(166, 970, 692, 54);
        ctx.strokeStyle = '#14161e';
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.moveTo(166, 970); ctx.lineTo(858, 970);
        ctx.moveTo(512, 956); ctx.lineTo(512, 1024);
        ctx.stroke();

        // Clean black trenchcoat inner lapel edges framing the white shirt
        ctx.fillStyle = '#07070b';
        ctx.fillRect(0, 0, 178, 1024);
        ctx.fillRect(846, 0, 178, 1024);
        ctx.strokeStyle = '#1b1d28';
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.moveTo(178, 0); ctx.lineTo(178, 1024);
        ctx.moveTo(846, 0); ctx.lineTo(846, 1024);
        ctx.stroke();
      }, (bctx) => {
        bctx.strokeStyle = '#484848'; bctx.lineWidth = 7;
        bctx.beginPath();
        bctx.moveTo(118, 170); bctx.lineTo(256, 222); bctx.lineTo(380, 190);
        bctx.moveTo(128, 270); bctx.lineTo(290, 318); bctx.lineTo(386, 280);
        bctx.moveTo(136, 388); bctx.lineTo(256, 412); bctx.lineTo(382, 378);
        bctx.stroke();
      });

      const torsoBack = mkCloth1024((ctx) => {
        ctx.fillStyle = '#07070b';
        ctx.fillRect(0, 0, 1024, 1024);
        // Subtle matte charcoal trenchcoat yoke & vertical spine seam
        ctx.strokeStyle = '#1a1c26';
        ctx.lineWidth = 12;
        ctx.beginPath();
        ctx.moveTo(0, 260); ctx.quadraticCurveTo(512, 326, 1024, 260);
        ctx.moveTo(512, 300); ctx.lineTo(512, 1004);
        ctx.stroke();
      });

      // Arms: Upper 58% matte pitch-black crinkled coat sleeve + Lower 42% muscular tan forearm (#cfa27c) w/ bold black ink muscle lines!
      const armSideMat = mkCloth1024((ctx) => {
        // Upper 58% pitch-black crinkled coat sleeve
        ctx.fillStyle = '#07070b';
        ctx.fillRect(0, 0, 1024, 596);
        ctx.strokeStyle = '#1c1e2a';
        ctx.lineWidth = 12;
        ctx.beginPath();
        ctx.moveTo(32, 320); ctx.quadraticCurveTo(512, 386, 992, 310);
        ctx.moveTo(24, 492); ctx.quadraticCurveTo(512, 548, 1000, 486);
        ctx.moveTo(0, 586); ctx.lineTo(1024, 586);
        ctx.stroke();

        // Lower 42% muscular tan forearm matching head skin (#cfa27c)
        const skG = ctx.createLinearGradient(0, 596, 1024, 596);
        skG.addColorStop(0.0, '#bc8f69');
        skG.addColorStop(0.24, '#d9ae89');
        skG.addColorStop(0.55, skinTone);
        skG.addColorStop(0.84, '#c2946e');
        skG.addColorStop(1.0, '#b38560');
        ctx.fillStyle = skG;
        ctx.fillRect(0, 596, 1024, 428);

        // Cast sleeve shadow right beneath rolled black cuff
        const cSh = ctx.createLinearGradient(0, 596, 0, 676);
        cSh.addColorStop(0, 'rgba(38, 22, 14, 0.56)');
        cSh.addColorStop(1, 'rgba(38, 22, 14, 0)');
        ctx.fillStyle = cSh;
        ctx.fillRect(0, 596, 1024, 80);

        // Bold crisp black anime forearm muscle & tendon ink lines (exact match to Ant Killer reference!)
        ctx.strokeStyle = '#140f0c';
        ctx.lineCap = 'round';
        ctx.lineWidth = 15;
        ctx.beginPath();
        ctx.moveTo(226, 616); ctx.quadraticCurveTo(268, 768, 244, 916);
        ctx.moveTo(798, 616); ctx.quadraticCurveTo(756, 768, 780, 916);
        ctx.stroke();
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.moveTo(486, 636); ctx.quadraticCurveTo(526, 760, 498, 884);
        ctx.moveTo(352, 668); ctx.quadraticCurveTo(382, 762, 366, 846);
        ctx.stroke();
      }, (bctx) => {
        bctx.strokeStyle = '#484848'; bctx.lineWidth = 8;
        bctx.beginPath();
        bctx.moveTo(16, 250); bctx.quadraticCurveTo(256, 276, 496, 246);
        bctx.moveTo(114, 316); bctx.lineTo(124, 452);
        bctx.moveTo(398, 316); bctx.lineTo(388, 452);
        bctx.stroke();
      });

      const legMat = mkCloth1024((ctx) => {
        // Matte pitch-black trousers
        ctx.fillStyle = '#07070b';
        ctx.fillRect(0, 0, 1024, 876);
        ctx.strokeStyle = '#181a24';
        ctx.lineWidth = 12;
        ctx.beginPath();
        ctx.moveTo(320, 48); ctx.lineTo(348, 836);
        ctx.moveTo(704, 48); ctx.lineTo(676, 836);
        ctx.moveTo(116, 520); ctx.quadraticCurveTo(512, 578, 908, 520);
        ctx.stroke();
        // Glossy dark shoes with crisp grey toe/sole seam highlights at bottom 15%
        ctx.fillStyle = '#0c0d14';
        ctx.fillRect(0, 876, 1024, 148);
        ctx.strokeStyle = '#475569';
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.moveTo(86, 916); ctx.quadraticCurveTo(512, 876, 938, 916);
        ctx.moveTo(42, 988); ctx.lineTo(982, 988);
        ctx.stroke();
      }, null, { roughness: 0.72 });

      result = {
        torsoMats: [coatBlack, coatBlack, coatBlack, coatBlack, torsoFront, torsoBack],
        armMat: [armSideMat, armSideMat, coatBlack, skinCap, armSideMat, armSideMat],
        legMat,
        coatBase: coatBlack
      };
    } else {
      // === FORM 1 & FORM 2: SHADOW MONARCH â€” 1024x1024 OBSIDIAN PLATE ARMOR + BLAZING NEON-VIOLET ENERGY LINES! ===
      const armorSide = new THREE.MeshStandardMaterial({
        color: 0x06050c,
        emissive: 0x240b4d,
        emissiveIntensity: 0.35,
        roughness: 0.24,
        metalness: 0.72,
        envMapIntensity: 1.05
      });

      const torsoFront = mkMonarchArmor1024((ctx, ectx, bctx, crack) => {
        const bg = ctx.createLinearGradient(0, 0, 1024, 1024);
        bg.addColorStop(0, '#06050c'); bg.addColorStop(0.5, '#0e081d'); bg.addColorStop(1, '#05040a');
        ctx.fillStyle = bg; ctx.fillRect(0, 0, 1024, 1024);

        // Raised metallic armor bevel plates on bumpMap
        bctx.fillStyle = '#bcbcbc';
        bctx.fillRect(64, 160, 404, 340); bctx.fillRect(556, 160, 404, 340);
        bctx.fillRect(128, 540, 768, 360);

        // 1. Jagged layered glowing neck-collar chevron plates at top!
        crack([[334, 48], [512, 96], [690, 48]], 12);
        crack([[112, 134], [380, 164], [512, 206], [644, 164], [912, 134]], 13);

        // 2. ICONIC BOLD CENTRAL VERTICAL GLOWING SWORD/CROSS SPINE down chest!
        crack([[512, 198], [512, 816]], 19);
        // Blazing diamond cross intersection flare at sternum
        crack([[468, 502], [512, 536], [556, 502]], 15);
        crack([[512, 536], [512, 804]], 22);

        // 3. Symmetrical arched pectoral/rib glowing plates flaring dramatically UPWARD at outer chest tips!
        crack([[48, 304], [248, 428], [412, 486], [512, 514], [612, 486], [776, 428], [976, 304]], 15);
        crack([[110, 294], [198, 434], [336, 464], [480, 412]], 11);
        crack([[914, 294], [826, 434], [688, 464], [544, 412]], 11);
        // Upper shoulder-to-chest diagonal energy fractures
        crack([[44, 224], [294, 292], [496, 384]], 11);
        crack([[980, 224], [730, 292], [528, 384]], 11);

        // 4. Lower sweeping parallel rib/abdomen glowing seams + waist belt glowing border!
        crack([[74, 578], [286, 636], [492, 608]], 12);
        crack([[950, 578], [738, 636], [532, 608]], 12);
        crack([[96, 706], [308, 744], [486, 718]], 10.5);
        crack([[928, 706], [716, 744], [538, 718]], 10.5);
        // Lower hip-crest horizontal glowing armor rim
        crack([[32, 926], [268, 970], [512, 944], [756, 970], [992, 926]], 14);
      });

      const torsoBack = mkMonarchArmor1024((ctx, ectx, bctx, crack) => {
        ctx.fillStyle = '#06050c'; ctx.fillRect(0, 0, 1024, 1024);
        crack([[512, 64], [512, 944]], 17);
        crack([[64, 174], [312, 296], [512, 376], [712, 296], [960, 174]], 14);
        crack([[96, 444], [344, 536], [512, 588], [680, 536], [928, 444]], 13);
        crack([[136, 716], [372, 774], [512, 816], [652, 774], [888, 716]], 12);
        crack([[36, 926], [512, 964], [988, 926]], 13);
      });

      const armMat = mkMonarchArmor1024((ctx, ectx, bctx, crack) => {
        ctx.fillStyle = '#06050c'; ctx.fillRect(0, 0, 1024, 1024);
        // Layered fierce serrated Monarch arm/gauntlet glowing energy bands (exact match to photo!)
        crack([[32, 128], [286, 178], [512, 146], [738, 178], [992, 128]], 14);
        crack([[28, 286], [220, 356], [420, 298], [604, 298], [804, 356], [996, 286]], 14);
        crack([[32, 464], [270, 558], [512, 488], [754, 558], [992, 464]], 14);
        crack([[36, 656], [296, 728], [512, 682], [728, 728], [988, 656]], 13);
        crack([[42, 842], [296, 898], [512, 862], [728, 898], [982, 842]], 13);
        // Vertical glowing ridge links
        crack([[246, 168], [222, 344], [268, 540]], 10);
        crack([[778, 168], [802, 344], [756, 540]], 10);
        crack([[512, 48], [512, 976]], 11);
      });

      const legMat = mkMonarchArmor1024((ctx, ectx, bctx, crack) => {
        ctx.fillStyle = '#06050c'; ctx.fillRect(0, 0, 1024, 1024);
        // Exact tiered curved horizontal V-chevron glowing purple leg plates matching BOTH Monarch photos!
        crack([[24, 114], [254, 186], [512, 152], [770, 186], [1000, 114]], 14);
        crack([[24, 274], [308, 346], [512, 304], [716, 346], [1000, 274]], 15);
        // Iconic knee-level curved plate + central glowing diamond crest!
        crack([[24, 464], [326, 556], [512, 496], [698, 556], [1000, 464]], 16);
        crack([[442, 526], [512, 476], [582, 526], [512, 604], [442, 526]], 12);
        // Shin & boot tiered glowing V-chevron plates
        crack([[24, 682], [320, 756], [512, 712], [704, 756], [1000, 682]], 14.5);
        crack([[24, 876], [286, 948], [512, 902], [738, 948], [1000, 876]], 15);
        // Subtle vertical side plate edges
        crack([[24, 32], [24, 992]], 9);
        crack([[1000, 32], [1000, 992]], 9);
      });

      result = {
        torsoMats: [armorSide, armorSide, armorSide, armorSide, torsoFront, torsoBack],
        armMat: [armMat, armMat, armorSide, armorSide, armMat, armMat],
        legMat: [legMat, legMat, armorSide, armorSide, legMat, legMat],
        coatBase: armorSide
      };
    }

    if (this.jinwooMatCache) this.jinwooMatCache[cacheKey] = result;
    return result;
  }

  dressJinWooR6(torso, head, lArm, rArm, lLeg, rLeg, extra) {
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xf0c097, roughness: 0.78, metalness: 0.0, envMapIntensity: 0.22 });
    const mats = this.createJinWooMaterials(0);
    extra.sjObjRefs = {};
    extra.sjFormIndex = 0;

    // 1. FLAT LAYERED RIBBON-SHEET JET-BLACK ANIME HAIR (ZERO SAUSAGE TUBES, ZERO BALD GAPS, NO STRIPED BUMP!)
    const blackHairMat = new THREE.MeshStandardMaterial({
      color: 0x06060a,
      roughness: 0.78,
      metalness: 0.02,
      envMapIntensity: 0.14,
      side: THREE.DoubleSide
    });

    const headParts = this.buildR6Head(head, skinMat, blackHairMat, extra);
    extra.sjHeadTopDome = headParts.topDome;

    // Custom flat tapered ribbon-sheet blade builder (flatZ ~ 0.18-0.24 â€” razor-sharp anime hair sheets!)
    const makeHairSheet = (pts, baseW, thick = 0.036, isFlare = false) => {
      const vecs = pts.map((p) => new THREE.Vector3(p[0], p[1], p[2]));
      const crv = new THREE.CatmullRomCurve3(vecs);
      const segs = 12;
      const center = new THREE.Vector3(0, 0.36, 0);
      const positions = [];
      const indices = [];

      for (let i = 0; i <= segs; i++) {
        const t = i / segs;
        const P = crv.getPoint(t);
        const T = crv.getTangent(t).normalize();
        const N0 = isFlare ? new THREE.Vector3(0, 0, 1) : P.clone().sub(center);
        if (N0.lengthSq() < 0.0004) N0.set(0, 0, 1);
        const N = N0.sub(T.clone().multiplyScalar(N0.dot(T)));
        if (N.lengthSq() < 0.0004) N.set(0, 0, 1);
        N.normalize();
        const B = new THREE.Vector3().crossVectors(T, N).normalize();

        const taper = t < 0.16
          ? (0.86 + (t / 0.16) * 0.14)
          : Math.pow(Math.max(0.012, 1 - (t - 0.16) / 0.84), 0.72);
        const hw = baseW * 0.5 * taper;
        const ht = thick * 0.5 * Math.pow(taper, 0.65);

        // 4-vertex flat diamond-lenticular blade ring: right edge, outer crest, left edge, inner backing
        const v0 = P.clone().addScaledVector(B, hw);
        const v1 = P.clone().addScaledVector(N, ht);
        const v2 = P.clone().addScaledVector(B, -hw);
        const v3 = P.clone().addScaledVector(N, -ht * 0.6);
        positions.push(v0.x, v0.y, v0.z, v1.x, v1.y, v1.z, v2.x, v2.y, v2.z, v3.x, v3.y, v3.z);
      }

      for (let i = 0; i < segs; i++) {
        const r0 = i * 4;
        const r1 = (i + 1) * 4;
        for (let k = 0; k < 4; k++) {
          const kn = (k + 1) % 4;
          const a = r0 + k;
          const b = r0 + kn;
          const c = r1 + k;
          const d = r1 + kn;
          indices.push(a, c, b, b, c, d);
        }
      }
      // Cap root & tip cleanly
      indices.push(0, 1, 2, 0, 2, 3);
      const last = segs * 4;
      indices.push(last, last + 2, last + 1, last, last + 3, last + 2);

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setIndex(indices);
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, blackHairMat);
      mesh.castShadow = true;
      return mesh;
    };

    // Unified Sleek Jet-Black Hair (Form 0 Arc Kiáº¿n & Form 1 Shadow Monarch â€” hidden on Form 2 Helmet!)
    const sjHair = new THREE.Group();

    // Smooth seamless 360Â° jet-black skull cap (ZERO bald spots from any angle!)
    const mainCap = new THREE.Mesh(new THREE.SphereGeometry(0.392, 24, 18), blackHairMat);
    mainCap.position.set(0.0, 0.51, -0.025);
    mainCap.scale.set(1.07, 0.78, 1.08);
    mainCap.castShadow = true;
    sjHair.add(mainCap);

    const upperForeCap = new THREE.Mesh(new THREE.SphereGeometry(0.365, 20, 14), blackHairMat);
    upperForeCap.position.set(0.0, 0.50, 0.08);
    upperForeCap.scale.set(1.06, 0.62, 0.92);
    sjHair.add(upperForeCap);

    const backNapeCap = new THREE.Mesh(new THREE.SphereGeometry(0.378, 20, 14), blackHairMat);
    backNapeCap.position.set(0.0, 0.30, -0.11);
    backNapeCap.scale.set(1.05, 0.90, 0.90);
    sjHair.add(backNapeCap);

    const hairSheets = [
      // A. CRISP CROWN SILHOUETTE PEAKS (~1 o'clock main peak & ~11 o'clock secondary sweep!)
      { w: 0.16, t: 0.036, flare: true, pts: [[0.04, 0.66, 0.02], [0.09, 0.77, 0.02], [0.13, 0.85, 0.01], [0.17, 0.90, 0.00]] },
      { w: 0.15, t: 0.034, flare: true, pts: [[-0.08, 0.66, 0.03], [-0.15, 0.76, 0.02], [-0.22, 0.82, 0.00], [-0.28, 0.86, -0.02]] },
      { w: 0.14, t: 0.034, flare: true, pts: [[-0.18, 0.64, 0.04], [-0.30, 0.71, 0.02], [-0.40, 0.73, 0.00], [-0.47, 0.72, -0.02]] },

      // B. TWO SLEEK SWEPT-LEFT BLADE FLARES ON VIEWER'S LEFT (-X, exact signature silhouette!)
      { w: 0.19, t: 0.038, flare: true, pts: [[-0.28, 0.56, 0.05], [-0.43, 0.55, 0.04], [-0.56, 0.56, 0.02], [-0.67, 0.60, 0.00]] },
      { w: 0.16, t: 0.036, flare: true, pts: [[-0.31, 0.45, 0.08], [-0.45, 0.43, 0.06], [-0.56, 0.42, 0.04], [-0.63, 0.44, 0.02]] },
      { w: 0.13, t: 0.032, flare: true, pts: [[-0.33, 0.36, 0.12], [-0.44, 0.32, 0.10], [-0.52, 0.30, 0.08], [-0.56, 0.31, 0.06]] },

      // C. SHARP OVERLAPPING FLAT FRONT BANGS (r ~ 0.40 in front of r=0.375 curved face -> ZERO Z-fighting!)
      // Left temple sweep
      { w: 0.16, t: 0.034, pts: [[-0.34, 0.58, 0.16], [-0.39, 0.44, 0.21], [-0.38, 0.32, 0.24], [-0.34, 0.23, 0.25]] },
      // Outer-left bang veiling outer edge of left eye
      { w: 0.17, t: 0.036, pts: [[-0.26, 0.64, 0.24], [-0.30, 0.50, 0.32], [-0.29, 0.38, 0.35], [-0.24, 0.295, 0.35]] },
      // Mid-left bang draping across left eye brow
      { w: 0.18, t: 0.036, pts: [[-0.15, 0.67, 0.31], [-0.17, 0.53, 0.39], [-0.16, 0.40, 0.405], [-0.12, 0.315, 0.395]] },
      // Center-left sharp bang
      { w: 0.17, t: 0.036, pts: [[-0.04, 0.68, 0.34], [-0.04, 0.54, 0.41], [-0.02, 0.40, 0.422], [0.02, 0.305, 0.41]] },
      // Iconic central-right diagonal bang dipping neatly toward bridge between both eyes!
      { w: 0.18, t: 0.038, pts: [[0.06, 0.68, 0.33], [0.08, 0.54, 0.405], [0.105, 0.395, 0.412], [0.145, 0.295, 0.395]] },
      // (Intentional narrow vertical brow slit around x ~ +0.18..+0.21 showing sliver of tan brow!)
      // Outer-right bang flanking the vertical slit cleanly!
      { w: 0.16, t: 0.036, pts: [[0.25, 0.64, 0.26], [0.285, 0.50, 0.335], [0.29, 0.385, 0.352], [0.255, 0.305, 0.345]] },
      { w: 0.15, t: 0.034, pts: [[0.33, 0.58, 0.17], [0.38, 0.45, 0.23], [0.375, 0.33, 0.25], [0.335, 0.245, 0.26]] },
      // Crisp slender sideburn blade framing viewer's right cheek (+X)
      { w: 0.10, t: 0.030, pts: [[0.37, 0.52, 0.09], [0.40, 0.36, 0.115], [0.395, 0.21, 0.12], [0.375, 0.09, 0.11]] },

      // D. UPPER FOREHEAD VOLUME SHEETS (seals crown-to-bang transition with zero gaps)
      { w: 0.22, t: 0.038, pts: [[-0.20, 0.70, 0.16], [-0.23, 0.59, 0.28], [-0.21, 0.47, 0.35], [-0.15, 0.39, 0.36]] },
      { w: 0.22, t: 0.038, pts: [[0.00, 0.72, 0.20], [0.01, 0.60, 0.33], [0.03, 0.48, 0.39], [0.06, 0.38, 0.39]] },
      { w: 0.20, t: 0.036, pts: [[0.21, 0.69, 0.16], [0.25, 0.57, 0.27], [0.27, 0.46, 0.32], [0.24, 0.38, 0.33]] },

      // E. 360Â° OVERLAPPING FLAT REAR & SIDE CURTAIN SHEETS (ZERO bald gaps from back or 3/4 orbit!)
      { w: 0.20, t: 0.038, pts: [[-0.36, 0.56, -0.02], [-0.41, 0.40, -0.04], [-0.41, 0.23, -0.05], [-0.36, 0.09, -0.04]] },
      { w: 0.20, t: 0.038, pts: [[0.36, 0.56, -0.02], [0.41, 0.40, -0.04], [0.41, 0.23, -0.05], [0.36, 0.09, -0.04]] },
      { w: 0.22, t: 0.040, pts: [[-0.28, 0.60, -0.17], [-0.33, 0.42, -0.25], [-0.33, 0.24, -0.27], [-0.28, 0.06, -0.25]] },
      { w: 0.22, t: 0.040, pts: [[0.28, 0.60, -0.17], [0.33, 0.42, -0.25], [0.33, 0.24, -0.27], [0.28, 0.06, -0.25]] },
      { w: 0.24, t: 0.040, pts: [[-0.14, 0.65, -0.23], [-0.16, 0.44, -0.35], [-0.16, 0.24, -0.37], [-0.14, 0.04, -0.34]] },
      { w: 0.24, t: 0.040, pts: [[0.14, 0.65, -0.23], [0.16, 0.44, -0.35], [0.16, 0.24, -0.37], [0.14, 0.04, -0.34]] },
      { w: 0.24, t: 0.040, pts: [[0.00, 0.67, -0.21], [0.00, 0.46, -0.37], [0.00, 0.25, -0.40], [0.00, 0.04, -0.37]] }
    ];

    hairSheets.forEach((s) => {
      const m = makeHairSheet(s.pts, s.w, s.t, !!s.flare);
      sjHair.add(m);
      extra.hairMeshes.push(m);
    });
    head.add(sjHair);
    extra.sjHair = sjHair;

    // 2. FORM 2 ONLY: 3D SCULPTED HORNED SHADOW MONARCH HELMET (1:1 Match to Horned Knight Reference!)
    const helmetGrp = new THREE.Group();
    const helmObsidian = new THREE.MeshStandardMaterial({
      color: 0x06050c,
      emissive: 0x1a0836,
      emissiveIntensity: 0.28,
      metalness: 0.78,
      roughness: 0.20,
      envMapIntensity: 1.15
    });
    const helmGlowMat = new THREE.MeshStandardMaterial({
      color: 0xf5f0ff,
      emissive: 0xa855f7,
      emissiveIntensity: 1.90,
      roughness: 0.14,
      metalness: 0.20
    });

    // Helper: sculpted tapered obsidian horn/flame with optional glowing violet rim tube
    const addSculptedHorn = (parent, pts, baseR, glowOffset = null) => {
      const vecs = pts.map((p) => new THREE.Vector3(p[0], p[1], p[2]));
      const crv = new THREE.CatmullRomCurve3(vecs);
      const geo = new THREE.TubeGeometry(crv, 16, baseR, 8, false);
      const pos = geo.attributes.position;
      const uv = geo.attributes.uv;
      for (let i = 0; i < pos.count; i++) {
        const t = Math.max(0, Math.min(1, uv.getX(i)));
        const prof = Math.pow(Math.max(0.025, 1 - t), 0.74);
        const cp = crv.getPoint(t);
        pos.setXYZ(
          i,
          cp.x + (pos.getX(i) - cp.x) * prof,
          cp.y + (pos.getY(i) - cp.y) * prof,
          cp.z + (pos.getZ(i) - cp.z) * prof * 0.68
        );
      }
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, helmObsidian);
      mesh.castShadow = true;
      parent.add(mesh);

      if (glowOffset) {
        const gPts = vecs.map((v, idx) => {
          const frac = idx / Math.max(1, vecs.length - 1);
          const sc = Math.max(0.2, 1 - frac * 0.75);
          return v.clone().add(new THREE.Vector3(glowOffset[0] * sc, glowOffset[1] * sc, glowOffset[2] * sc));
        });
        const gCrv = new THREE.CatmullRomCurve3(gPts);
        const gGeo = new THREE.TubeGeometry(gCrv, 14, 0.015, 6, false);
        parent.add(new THREE.Mesh(gGeo, helmGlowMat));
      }
    };

    // Sleek obsidian knight crown dome & back shell (leaves front window open for blazing r=0.375 visor overlay!)
    const helmDome = new THREE.Mesh(
      new THREE.SphereGeometry(0.415, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.56),
      helmObsidian
    );
    helmDome.position.set(0, 0.44, -0.01);
    helmDome.scale.set(1.04, 0.96, 1.05);
    helmDome.castShadow = true;
    helmetGrp.add(helmDome);

    const helmBack = new THREE.Mesh(
      new THREE.CylinderGeometry(0.405, 0.422, 0.58, 22, 1, false, Math.PI * 0.36, Math.PI * 1.28),
      helmObsidian
    );
    helmBack.position.y = 0.29;
    helmetGrp.add(helmBack);

    // Subtle angled obsidian cheek armor edges + glowing violet outer trim lines
    [-1, 1].forEach((s) => {
      const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.50, 0.26), helmObsidian);
      cheek.position.set(s * 0.37, 0.27, 0.14);
      cheek.rotation.y = s * 0.20;
      helmetGrp.add(cheek);
      const cheekRim = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.42, 0.028), helmGlowMat);
      cheekRim.position.set(s * 0.37, 0.27, 0.275);
      helmetGrp.add(cheekRim);

      // TWO WIDE UPWARD-CURVING DEMON SIDE HORNS rim-lit in glowing violet (exact silhouette of Form 2 reference!)
      addSculptedHorn(
        helmetGrp,
        [
          [s * 0.32, 0.54, 0.02],
          [s * 0.56, 0.52, 0.02],
          [s * 0.72, 0.66, 0.01],
          [s * 0.67, 0.90, 0.00]
        ],
        0.105,
        [s * 0.02, 0.03, 0.055]
      );

      // Flanking jagged crown mini-horns!
      addSculptedHorn(
        helmetGrp,
        [
          [s * 0.19, 0.70, 0.02],
          [s * 0.31, 0.84, 0.01],
          [s * 0.26, 0.98, 0.00]
        ],
        0.072,
        [s * 0.01, 0.015, 0.042]
      );
    });

    // Sinuous central dark-flame crown plume rising from top of helmet!
    addSculptedHorn(
      helmetGrp,
      [
        [0.00, 0.72, 0.02],
        [0.05, 0.88, 0.01],
        [-0.03, 1.02, 0.00],
        [0.04, 1.15, -0.01]
      ],
      0.095,
      [0.0, 0.01, 0.055]
    );

    helmetGrp.visible = false;
    head.add(helmetGrp);
    extra.sjMonarchHelmet = helmetGrp;

    // 3. Flush Roblox R6 Torso (2:2:1 â€” 1.04 x 1.06 x 0.52)
    const torsoMesh = new THREE.Mesh(new THREE.BoxGeometry(1.04, 1.06, 0.52), mats.torsoMats);
    torsoMesh.position.y = 0.53;
    torsoMesh.castShadow = true;
    this.addInkOutline(torsoMesh, 1.035);
    torso.add(torsoMesh);
    extra.r6TorsoMesh = torsoMesh;

    // 4. FORM 0 (ARC KIáº¾N): 3D SCULPTED OPEN PITCH-BLACK TRENCHCOAT (Rolled Shawl Collar + Open Front Panels + Flared Knee Skirt!)
    const trenchBlackMat = new THREE.MeshStandardMaterial({
      color: 0x07070b,
      roughness: 0.82,
      metalness: 0.04,
      envMapIntensity: 0.22
    });
    const antCoatGrp = new THREE.Group();

    // Thick curved matte-black rolled shawl collar cradling neck & shoulders
    const backRoll = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.86, 12), trenchBlackMat);
    backRoll.rotation.z = Math.PI / 2;
    backRoll.position.set(0, 1.09, -0.22);
    antCoatGrp.add(backRoll);

    [-1, 1].forEach((s) => {
      // Sculpted puffed curved side shawl collar hugging base of head cleanly
      const sideRoll = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.125, 0.56, 12), trenchBlackMat);
      sideRoll.rotation.x = Math.PI * 0.44;
      sideRoll.rotation.z = -s * 0.18;
      sideRoll.position.set(s * 0.42, 1.07, 0.01);
      sideRoll.castShadow = true;
      antCoatGrp.add(sideRoll);

      // Thick vertical open front coat lapel panel framing the rumpled white shirt!
      const frontLapel = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.06, 0.095), trenchBlackMat);
      frontLapel.position.set(s * 0.43, 0.53, 0.268);
      frontLapel.castShadow = true;
      this.addInkOutline(frontLapel, 1.03);
      antCoatGrp.add(frontLapel);

      // Flared lower front coat panel draping outward past knees (exact A-line Ant Killer silhouette!)
      const lowerFront = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.86, 0.10), trenchBlackMat);
      lowerFront.position.set(s * 0.48, -0.40, 0.255);
      lowerFront.rotation.z = s * 0.16;
      lowerFront.rotation.x = -0.05;
      lowerFront.castShadow = true;
      this.addInkOutline(lowerFront, 1.03);
      antCoatGrp.add(lowerFront);

      // Flared outer side coat drape sealing hips & thighs smoothly
      const lowerSide = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.88, 0.56), trenchBlackMat);
      lowerSide.position.set(s * 0.57, -0.41, 0.00);
      lowerSide.rotation.z = s * 0.17;
      lowerSide.castShadow = true;
      this.addInkOutline(lowerSide, 1.03);
      antCoatGrp.add(lowerSide);

      // Split flowing back coat tail
      const backTail = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.90, 0.10), trenchBlackMat);
      backTail.position.set(s * 0.28, -0.42, -0.285);
      backTail.rotation.x = 0.17;
      backTail.rotation.z = s * 0.07;
      backTail.castShadow = true;
      this.addInkOutline(backTail, 1.03);
      antCoatGrp.add(backTail);
    });

    antCoatGrp.visible = true; // Form 0 (Arc Kiáº¿n) is Base Form!
    torso.add(antCoatGrp);
    extra.sjAntCoat = antCoatGrp;

    // 5. FORMS 1 & 2 (SHADOW MONARCH): 3D SCULPTED SPIKED OBSIDIAN ARMOR + CHIN COLLAR + WINGED CHEST CORE!
    const monarchGrp = new THREE.Group();
    const monarchObsidian = new THREE.MeshStandardMaterial({
      color: 0x06050c,
      emissive: 0x1a0836,
      emissiveIntensity: 0.26,
      metalness: 0.76,
      roughness: 0.22,
      envMapIntensity: 1.15
    });
    const monarchNeonViolet = new THREE.MeshStandardMaterial({
      color: 0xf5f0ff,
      emissive: 0xa855f7,
      emissiveIntensity: 1.85,
      roughness: 0.15,
      metalness: 0.20
    });

    // Helper: sharp flattened obsidian armor fin with glowing neon-violet outer rim blade!
    const addGlowingArmorFin = (parent, x, y, z, rad, len, rotX, rotY, rotZ, sideDir = 1) => {
      const finGrp = new THREE.Group();
      finGrp.position.set(x, y, z);
      finGrp.rotation.set(rotX, rotY, rotZ);

      const core = new THREE.Mesh(new THREE.ConeGeometry(rad, len, 4), monarchObsidian);
      core.scale.set(1.0, 1.0, 0.44);
      core.castShadow = true;
      finGrp.add(core);

      const rim = new THREE.Mesh(new THREE.ConeGeometry(rad * 1.08, len * 1.04, 4), monarchNeonViolet);
      rim.scale.set(1.04, 1.0, 0.18);
      rim.position.set(sideDir * 0.012, 0.01, 0.018);
      finGrp.add(rim);

      parent.add(finGrp);
      return finGrp;
    };

    // Angular obsidian waist tassets (sleek low-profile purple energy seam — no harsh white bar!)
    const waistPlate = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.14, 0.54), monarchObsidian);
    waistPlate.position.set(0, 0.07, 0);
    monarchGrp.add(waistPlate);
    const waistGlow = new THREE.Mesh(
      new THREE.BoxGeometry(1.075, 0.018, 0.555),
      new THREE.MeshStandardMaterial({ color: 0xc084fc, emissive: 0x9333ea, emissiveIntensity: 1.25, roughness: 0.2, metalness: 0.2 })
    );
    waistGlow.position.set(0, 0.135, 0);
    monarchGrp.add(waistGlow);

    monarchGrp.visible = false;
    torso.add(monarchGrp);
    extra.sjMonarchArmor = monarchGrp;

    // Form 1 ONLY: Jagged obsidian neck-collar crown cradling base of his chin (exact match to unhelmeted Monarch photo!)
    const monarchCollar = new THREE.Group();
    const gorgetBand = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.15, 0.54), monarchObsidian);
    gorgetBand.position.set(0, 1.04, 0.01);
    monarchCollar.add(gorgetBand);
    [-0.36, -0.18, 0.0, 0.18, 0.36].forEach((cx, ci) => {
      const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.09, ci === 2 ? 0.16 : 0.21, 4), monarchObsidian);
      tooth.scale.set(1.0, 1.0, 0.55);
      tooth.position.set(cx, 1.12, 0.265);
      tooth.rotation.x = 0.18;
      monarchCollar.add(tooth);
    });
    const gorgetRim = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.026, 0.12), monarchNeonViolet);
    gorgetRim.position.set(0, 1.02, 0.265);
    monarchCollar.add(gorgetRim);
    monarchCollar.visible = false;
    torso.add(monarchCollar);
    extra.sjMonarchCollar = monarchCollar;

    // Form 2 ONLY: BLAZING WHITE-VIOLET WINGED CHEST CORE (Exact match to Helmeted Monarch reference!)
    const coreGrp = new THREE.Group();
    const coreCrystal = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.15, 1),
      new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false })
    );
    coreCrystal.scale.set(1.0, 1.25, 0.38);
    coreCrystal.position.set(0, 0.69, 0.285);
    coreGrp.add(coreCrystal);

    const wingCoreMat = new THREE.MeshBasicMaterial({
      map: this.createMonarchWingCoreTexture(),
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false
    });
    const wingPlaneFront = new THREE.Mesh(new THREE.PlaneGeometry(1.18, 1.04), wingCoreMat);
    wingPlaneFront.position.set(0, 0.61, 0.295);
    wingPlaneFront.renderOrder = 4;
    const wingPlaneGlow = new THREE.Mesh(new THREE.PlaneGeometry(1.36, 1.18), wingCoreMat.clone());
    wingPlaneGlow.material.opacity = 0.55;
    wingPlaneGlow.position.set(0, 0.61, 0.318);
    wingPlaneGlow.renderOrder = 5;
    coreGrp.add(wingPlaneFront, wingPlaneGlow);
    coreGrp.visible = false;
    torso.add(coreGrp);
    extra.sjMonarchCore = coreGrp;

    // 6. FORGED 3-FORM ICONIC DAGGERS (Outward Reverse-Grip â€” ZERO Clipping!)
    //    Form 0: Baruka's Dagger (lArm, curved ice-cyan fang + blue-gold guard) & Knight Killer (rArm, crimson-bronze jagged blade)
    //    Form 1: Dual Kamish's Wrath (curved blood-crimson & bone-white dragon-fang daggers)
    //    Form 2: Dual Glowing Violet-White Shadow Monarch Curved Blades!
    const buildIconicDagger = (variant, sideDir = 1) => {
      const dag = new THREE.Group();
      const grip = new THREE.Mesh(
        new THREE.CylinderGeometry(0.036, 0.042, 0.34, 8),
        new THREE.MeshStandardMaterial({ color: 0x17171c, roughness: 0.72, metalness: 0.15 })
      );
      dag.add(grip);

      if (variant === 'baruka') {
        // Blue & Gold winged crossguard matching Ant Killer reference!
        const guardMain = new THREE.Mesh(
          new THREE.BoxGeometry(0.28, 0.09, 0.11),
          new THREE.MeshStandardMaterial({ color: 0x1d4ed8, emissive: 0x1e3a8a, emissiveIntensity: 0.35, metalness: 0.65, roughness: 0.25 })
        );
        guardMain.position.y = 0.18;
        const guardGold = new THREE.Mesh(
          new THREE.BoxGeometry(0.14, 0.055, 0.13),
          new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.78, roughness: 0.20 })
        );
        guardGold.position.y = 0.18;
        dag.add(guardMain, guardGold);

        // Sculpted curved ice-cyan crystal fang blade (3 tapered curved segments!)
        const iceMat = new THREE.MeshStandardMaterial({
          color: 0xbae6fd,
          emissive: 0x38bdf8,
          emissiveIntensity: 0.85,
          metalness: 0.48,
          roughness: 0.14
        });
        const fangPts = [
          new THREE.Vector3(0.0, 0.20, 0.0),
          new THREE.Vector3(sideDir * 0.08, 0.56, 0.02),
          new THREE.Vector3(sideDir * 0.22, 0.94, 0.02),
          new THREE.Vector3(sideDir * 0.40, 1.24, 0.0)
        ];
        const fangCrv = new THREE.CatmullRomCurve3(fangPts);
        const fangGeo = new THREE.TubeGeometry(fangCrv, 14, 0.12, 6, false);
        const fPos = fangGeo.attributes.position;
        const fUv = fangGeo.attributes.uv;
        for (let i = 0; i < fPos.count; i++) {
          const t = Math.max(0, Math.min(1, fUv.getX(i)));
          const prof = t < 0.2 ? (0.85 + t * 0.75) : Math.pow(Math.max(0.02, 1 - (t - 0.2) / 0.8), 0.72);
          const cp = fangCrv.getPoint(t);
          fPos.setXYZ(i, cp.x + (fPos.getX(i) - cp.x) * prof * 1.15, cp.y + (fPos.getY(i) - cp.y) * prof, cp.z + (fPos.getZ(i) - cp.z) * prof * 0.28);
        }
        fangGeo.computeVertexNormals();
        dag.add(new THREE.Mesh(fangGeo, iceMat));
      } else if (variant === 'knight_killer') {
        // Dark bronze guard + sharp jagged crimson-red blade
        const guard = new THREE.Mesh(
          new THREE.BoxGeometry(0.28, 0.075, 0.11),
          new THREE.MeshStandardMaterial({ color: 0x5c3a21, metalness: 0.72, roughness: 0.28 })
        );
        guard.position.y = 0.18;
        dag.add(guard);
        const bladeMat = new THREE.MeshStandardMaterial({
          color: 0xdc2626,
          emissive: 0x991b1b,
          emissiveIntensity: 0.85,
          metalness: 0.72,
          roughness: 0.18
        });
        const blade = new THREE.Mesh(new THREE.ConeGeometry(0.125, 1.08, 4), bladeMat);
        blade.scale.set(0.32, 1.0, 1.25);
        blade.position.y = 0.72;
        dag.add(blade);
        // Jagged sawtooth edge flare
        const barb = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.36, 4), bladeMat);
        barb.scale.set(0.32, 1.0, 1.0);
        barb.position.set(sideDir * 0.09, 0.56, 0);
        barb.rotation.z = -sideDir * 0.55;
        dag.add(barb);
      } else if (variant === 'kamish') {
        // Bone-white dragon-tooth hilt + curved blood-crimson fang blade (Kamish's Wrath!)
        const boneMat = new THREE.MeshStandardMaterial({ color: 0xf5f5f4, roughness: 0.42, metalness: 0.15 });
        const guard = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.12, 0.12), boneMat);
        guard.position.y = 0.20;
        const wrap = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.055, 0.24, 6), boneMat);
        wrap.position.y = 0.06;
        dag.add(guard, wrap);

        const crimsonMat = new THREE.MeshStandardMaterial({
          color: 0xe11d48,
          emissive: 0xb91c1c,
          emissiveIntensity: 1.15,
          metalness: 0.68,
          roughness: 0.18
        });
        const kPts = [
          new THREE.Vector3(0.0, 0.22, 0.0),
          new THREE.Vector3(sideDir * 0.07, 0.62, 0.02),
          new THREE.Vector3(sideDir * 0.20, 1.00, 0.02),
          new THREE.Vector3(sideDir * 0.34, 1.30, 0.0)
        ];
        const kCrv = new THREE.CatmullRomCurve3(kPts);
        const kGeo = new THREE.TubeGeometry(kCrv, 14, 0.115, 6, false);
        const kPos = kGeo.attributes.position;
        const kUv = kGeo.attributes.uv;
        for (let i = 0; i < kPos.count; i++) {
          const t = Math.max(0, Math.min(1, kUv.getX(i)));
          const prof = t < 0.2 ? 0.95 : Math.pow(Math.max(0.02, 1 - (t - 0.2) / 0.8), 0.72);
          const cp = kCrv.getPoint(t);
          kPos.setXYZ(i, cp.x + (kPos.getX(i) - cp.x) * prof * 1.12, cp.y + (kPos.getY(i) - cp.y) * prof, cp.z + (kPos.getZ(i) - cp.z) * prof * 0.28);
        }
        kGeo.computeVertexNormals();
        dag.add(new THREE.Mesh(kGeo, crimsonMat));
      } else {
        // Form 2: Dual Glowing Violet-White Shadow Monarch Curved Blades!
        const guard = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.09, 0.11), monarchObsidian);
        guard.position.y = 0.18;
        const guardTrim = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.032, 0.125), monarchNeonViolet);
        guardTrim.position.y = 0.18;
        dag.add(guard, guardTrim);

        const mPts = [
          new THREE.Vector3(0.0, 0.20, 0.0),
          new THREE.Vector3(sideDir * 0.09, 0.62, 0.02),
          new THREE.Vector3(sideDir * 0.24, 1.04, 0.02),
          new THREE.Vector3(sideDir * 0.42, 1.38, 0.0)
        ];
        const mCrv = new THREE.CatmullRomCurve3(mPts);
        const mGeo = new THREE.TubeGeometry(mCrv, 14, 0.118, 6, false);
        const mPos = mGeo.attributes.position;
        const mUv = mGeo.attributes.uv;
        for (let i = 0; i < mPos.count; i++) {
          const t = Math.max(0, Math.min(1, mUv.getX(i)));
          const prof = t < 0.2 ? 0.95 : Math.pow(Math.max(0.02, 1 - (t - 0.2) / 0.8), 0.70);
          const cp = mCrv.getPoint(t);
          mPos.setXYZ(i, cp.x + (mPos.getX(i) - cp.x) * prof * 1.15, cp.y + (mPos.getY(i) - cp.y) * prof, cp.z + (mPos.getZ(i) - cp.z) * prof * 0.28);
        }
        mGeo.computeVertexNormals();
        dag.add(new THREE.Mesh(mGeo, new THREE.MeshStandardMaterial({
          color: 0xffffff,
          emissive: 0xc084fc,
          emissiveIntensity: 2.15,
          roughness: 0.10,
          metalness: 0.30
        })));
      }

      // Clean outward reverse-grip assassin stance (ZERO torso/chin/core clipping!)
      dag.rotation.set(Math.PI * 0.76, 0, sideDir * 0.34);
      dag.position.set(sideDir * 0.14, -1.00, 0.12);
      dag.visible = false;
      return dag;
    };

    extra.sjLeftDaggers = {};
    extra.sjRightDaggers = {};
    extra.sjAntCuffs = [];
    extra.sjMonarchPauldrons = [];
    extra.sjMonarchLegFins = [];
    extra.sjMonarchFullHolo = [];
    extra.sjHoloMats = [];

    // Full-Body Holographic Violet-White Energy Aura Builder (shared on BOTH Form 1 & Form 2!)
    const holoTex = this.createMonarchHoloEnergyTexture();
    const makeHoloShellMat = (opacity = 0.42) => {
      const m = new THREE.MeshBasicMaterial({
        map: holoTex,
        color: 0xd8b4fe,
        transparent: true,
        opacity,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.FrontSide,
        toneMapped: false
      });
      extra.sjHoloMats.push(m);
      return m;
    };
    const makeHoloFlareMat = (opacity = 0.56) => {
      const m = new THREE.MeshBasicMaterial({
        map: this.createMonarchWingCoreTexture(),
        color: 0xe9d5ff,
        transparent: true,
        opacity,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false
      });
      extra.sjHoloMats.push(m);
      return m;
    };

    // Tight torso holographic energy shell (+0.024 over 1.04x1.06x0.52 -> ZERO boxy overhang!) + back-chest holo flare
    const torsoHolo = new THREE.Mesh(new THREE.BoxGeometry(1.07, 1.08, 0.56), makeHoloShellMat(0.32));
    torsoHolo.position.y = 0.53;
    torsoHolo.renderOrder = 3;
    torsoHolo.visible = false;
    torso.add(torsoHolo);
    extra.sjMonarchFullHolo.push(torsoHolo);

    const backHoloFlare = new THREE.Mesh(new THREE.PlaneGeometry(1.10, 0.94), makeHoloFlareMat(0.36));
    backHoloFlare.position.set(0, 0.62, -0.30);
    backHoloFlare.renderOrder = 4;
    backHoloFlare.visible = false;
    torso.add(backHoloFlare);
    extra.sjMonarchFullHolo.push(backHoloFlare);

    // 7. Flush R6 Arms (1:2:1 - 0.52 x 1.06 x 0.52) + Form 0 Rolled Sleeve Cuffs + Form 1/2 Sleek Holo Sheath (ZERO body spikes!) + Daggers
    [lArm, rArm].forEach((arm, idx) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.52, 1.06, 0.52), mats.armMat);
      m.position.y = -0.51;
      m.castShadow = true;
      this.addInkOutline(m, 1.04);
      arm.add(m);
      extra.armMeshes.push(m);

      // Form 0 ONLY: 3D bunched rolled matte-black trenchcoat sleeve cuffs right above bare tan forearms!
      const cuffGrp = new THREE.Group();
      const cuffLower = new THREE.Mesh(new THREE.BoxGeometry(0.585, 0.13, 0.585), trenchBlackMat);
      cuffLower.position.y = -0.54;
      this.addInkOutline(cuffLower, 1.03);
      const cuffUpper = new THREE.Mesh(new THREE.BoxGeometry(0.565, 0.11, 0.565), trenchBlackMat);
      cuffUpper.position.y = -0.43;
      cuffUpper.rotation.z = (idx === 0 ? -1 : 1) * 0.05;
      cuffGrp.add(cuffLower, cuffUpper);
      cuffGrp.visible = true; // Form 0 Base!
      arm.add(cuffGrp);
      extra.sjAntCuffs.push(cuffGrp);

      // Forms 1 & 2: Tight holographic energy shell (+0.024 over 0.52x1.06x0.52 arm -> ZERO boxy overhang, ZERO spikes!)
      const sideDir = idx === 0 ? -1 : 1;
      const armHolo = new THREE.Mesh(new THREE.BoxGeometry(0.555, 1.08, 0.555), makeHoloShellMat(0.32));
      armHolo.position.y = -0.51;
      armHolo.renderOrder = 3;
      armHolo.visible = false;
      arm.add(armHolo);
      extra.sjMonarchFullHolo.push(armHolo);

      const armFlare = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.68), makeHoloFlareMat(0.32));
      armFlare.position.set(sideDir * 0.285, -0.56, 0.02);
      armFlare.rotation.y = sideDir * 0.45;
      armFlare.renderOrder = 4;
      armFlare.visible = false;
      arm.add(armFlare);
      extra.sjMonarchFullHolo.push(armFlare);

      // Mount Form 0 / 1 / 2 Daggers cleanly!
      const variants = idx === 0 ? ['baruka', 'kamish', 'monarch'] : ['knight_killer', 'kamish', 'monarch'];
      const defaultKey = idx === 0 ? 'baruka' : 'knight_killer';
      const mapRef = idx === 0 ? extra.sjLeftDaggers : extra.sjRightDaggers;
      variants.forEach((v) => {
        const d = buildIconicDagger(v, sideDir);
        if (v === defaultKey) d.visible = true;
        arm.add(d);
        mapRef[v] = d;
      });
    });

    // 8. Flush R6 Legs (1:2:1 - 0.52 x 1.06 x 0.52) + Forms 1 & 2 Sleek Holo Sheath (ZERO leg spikes!)
    [lLeg, rLeg].forEach((leg, idx) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.52, 1.06, 0.52), mats.legMat);
      m.position.y = -0.53;
      m.castShadow = true;
      this.addInkOutline(m, 1.04);
      leg.add(m);
      extra.legMeshes.push(m);

      const sideDir = idx === 0 ? -1 : 1;
      const legHolo = new THREE.Mesh(new THREE.BoxGeometry(0.555, 1.08, 0.555), makeHoloShellMat(0.32));
      legHolo.position.y = -0.53;
      legHolo.renderOrder = 3;
      legHolo.visible = false;
      leg.add(legHolo);
      extra.sjMonarchFullHolo.push(legHolo);

      const calfFlare = new THREE.Mesh(new THREE.PlaneGeometry(0.30, 0.64), makeHoloFlareMat(0.30));
      calfFlare.position.set(sideDir * 0.285, -0.60, 0.02);
      calfFlare.rotation.y = sideDir * 0.45;
      calfFlare.renderOrder = 4;
      calfFlare.visible = false;
      leg.add(calfFlare);
      extra.sjMonarchFullHolo.push(calfFlare);
    });

    // 9. Shadow Monarch Violet Flame Aura Planes (active on Form 1/2, [G] Charge, Domain, or Awakened!)
    const auraGrp = new THREE.Group();
    const flameMat = new THREE.MeshBasicMaterial({
      map: this.createFlameAuraTexture('rgba(168, 85, 247, 0.90)', 'rgba(88, 28, 135, 0.48)'),
      transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
    });
    const p1 = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 3.9), flameMat);
    p1.position.y = 0.74;
    const p2 = p1.clone(); p2.rotation.y = Math.PI / 2;
    auraGrp.add(p1, p2);
    auraGrp.visible = false;
    torso.add(auraGrp);
    extra.astdBackAura = auraGrp;
    extra.flameMat = flameMat;

    // 10. ASYNC REAL ROBLOX STUDIO .OBJ / .MTL / .PNG MESHES FOR SUNG JIN-WOO (17 Authentic Parts across Forms 0, 1, 2!)
    // Roblox faces -Z -> rotation.y = Math.PI faces +Z; Roblox Right(+X) -> lArm(-X), Roblox Left(-X) -> rArm(+X)!
    const sjHeadSkinMat = new THREE.MeshStandardMaterial({
      color: 0xf0c097,
      roughness: 0.78,
      metalness: 0.0,
      envMapIntensity: 0.22,
      side: THREE.DoubleSide
    });
    const sjLoadPromise = Promise.all([
      // Form 0 (Arc Kiáº¿n) + Shared Hair/Head
      this.loadRobloxObjPart('assets/models/jinwoo/form1/hair/', 'ha.obj', 'ha.mtl', { style: 'sj_hair' }),
      this.loadRobloxObjPart('assets/models/jinwoo/form1/head/', 'head.obj', null, { fallbackMaterial: sjHeadSkinMat }),
      this.loadRobloxObjPart('assets/models/jinwoo/form1/torso/', 'TO.obj', 'TO.mtl', { style: 'body' }),
      this.loadRobloxObjPart('assets/models/jinwoo/form1/right_arm/', 'RA.obj', 'RA.mtl', { style: 'body' }),
      this.loadRobloxObjPart('assets/models/jinwoo/form1/left_arm/', 'LA.obj', 'LA.mtl', { style: 'body' }),
      this.loadRobloxObjPart('assets/models/jinwoo/form1/right_leg/', 'RL.obj', 'RL.mtl', { style: 'body' }),
      this.loadRobloxObjPart('assets/models/jinwoo/form1/left_leg/', 'LL.obj', 'LL.mtl', { style: 'body' }),
      this.loadRobloxObjPart('assets/models/jinwoo/form1/dagger_left/', 'd1.obj', 'd1.mtl', { style: 'sj_weapon' }),
      this.loadRobloxObjPart('assets/models/jinwoo/form1/dagger_right/', 'd2.obj', 'd2.mtl', { style: 'sj_weapon' }),
      // Form 1 & Form 2 (Shadow Monarch) Armor + Weapons
      this.loadRobloxObjPart('assets/models/jinwoo/form2/torso/', 'Torso.obj', 'Torso.mtl', { style: 'sj_monarch_body' }),
      this.loadRobloxObjPart('assets/models/jinwoo/form2/right_arm/', 'Rightarm.obj', 'Rightarm.mtl', { style: 'sj_monarch_body' }),
      this.loadRobloxObjPart('assets/models/jinwoo/form2/left_arm/', 'Leftarm.obj', 'Leftarm.mtl', { style: 'sj_monarch_body' }),
      this.loadRobloxObjPart('assets/models/jinwoo/form2/right_leg/', 'Rightleg.obj', 'Rightleg.mtl', { style: 'sj_monarch_body' }),
      this.loadRobloxObjPart('assets/models/jinwoo/form2/left_leg/', 'leftleg.obj', 'leftleg.mtl', { style: 'sj_monarch_body' }),
      this.loadRobloxObjPart('assets/models/jinwoo/form2/dagger_left/', 'dagger.obj', 'dagger.mtl', { style: 'sj_weapon' }),
      this.loadRobloxObjPart('assets/models/jinwoo/form2/dagger_right/', 'blade.obj', 'blade.mtl', { style: 'sj_weapon' }),
      // Form 2 (Shadow Monarch Äá»™i MÅ©) Real 8196v Helmet Base Mesh
      this.loadRobloxObjPart('assets/models/jinwoo/form3/head/', 'he.obj', 'he.mtl', { style: 'sj_helmet' }),
      this.loadJinWooFaceImages()
    ]).then(([
      hairObj, headObj,
      f1Torso, f1RightArm, f1LeftArm, f1RightLeg, f1LeftLeg, f1DaggerLeft, f1DaggerRight,
      f2Torso, f2RightArm, f2LeftArm, f2RightLeg, f2LeftLeg, f2DaggerLeft, f2BladeRight,
      heObj
    ]) => {
      // Shared Head & Detailed 8442v Hair (Forms 0 & 1)
      if (headObj) {
        headObj.scale.setScalar(0.60);
        headObj.rotation.y = Math.PI;
        headObj.position.set(0, 0.30, 0);
        head.add(headObj);
        extra.sjObjRefs.headObj = headObj;
      }
      if (hairObj) {
        hairObj.scale.setScalar(0.57);
        hairObj.rotation.y = Math.PI;
        hairObj.position.set(0, 0.47, -0.02);
        head.add(hairObj);
        extra.sjObjRefs.hairObj = hairObj;
      }

      // Form 0 (Arc Kiáº¿n) Body & Dual Daggers
      if (f1Torso) {
        f1Torso.scale.set(0.52, 0.53, 0.52);
        f1Torso.rotation.y = Math.PI;
        f1Torso.position.set(0, 0.53, 0);
        torso.add(f1Torso);
        extra.sjObjRefs.f1Torso = f1Torso;
      }
      if (f1RightArm) {
        f1RightArm.scale.set(0.52, 0.53, 0.52);
        f1RightArm.rotation.y = Math.PI;
        f1RightArm.position.set(0, -0.51, 0);
        lArm.add(f1RightArm);
        extra.sjObjRefs.f1RightArm = f1RightArm;
      }
      if (f1LeftArm) {
        f1LeftArm.scale.set(0.52, 0.53, 0.52);
        f1LeftArm.rotation.y = Math.PI;
        f1LeftArm.position.set(0, -0.51, 0);
        rArm.add(f1LeftArm);
        extra.sjObjRefs.f1LeftArm = f1LeftArm;
      }
      if (f1RightLeg) {
        f1RightLeg.scale.set(0.52, 0.53, 0.52);
        f1RightLeg.rotation.y = Math.PI;
        f1RightLeg.position.set(0, -0.53, 0);
        lLeg.add(f1RightLeg);
        extra.sjObjRefs.f1RightLeg = f1RightLeg;
      }
      if (f1LeftLeg) {
        f1LeftLeg.scale.set(0.52, 0.53, 0.52);
        f1LeftLeg.rotation.y = Math.PI;
        f1LeftLeg.position.set(0, -0.53, 0);
        rLeg.add(f1LeftLeg);
        extra.sjObjRefs.f1LeftLeg = f1LeftLeg;
      }
      if (f1DaggerLeft) {
        // Long axis along Z (hilt at +Z, tip at -Z -> rotY=PI points blade cleanly forward +Z & outward!)
        f1DaggerLeft.scale.setScalar(0.40);
        f1DaggerLeft.rotation.set(0.24, Math.PI + 0.22, 0.14);
        f1DaggerLeft.position.set(0.14, -1.04, 0.38);
        rArm.add(f1DaggerLeft);
        extra.sjObjRefs.f1DaggerLeft = f1DaggerLeft;
      }
      if (f1DaggerRight) {
        f1DaggerRight.scale.setScalar(0.40);
        f1DaggerRight.rotation.set(0.24, Math.PI - 0.22, -0.14);
        f1DaggerRight.position.set(-0.14, -1.04, 0.38);
        lArm.add(f1DaggerRight);
        extra.sjObjRefs.f1DaggerRight = f1DaggerRight;
      }

      // Form 1 & Form 2 (Shadow Monarch) Real Roblox Armor + Auto-Glowing Violet Cracks + Weapons
      if (f2Torso) {
        f2Torso.scale.set(0.52, 0.53, 0.52);
        f2Torso.rotation.y = Math.PI;
        f2Torso.position.set(0, 0.53, 0);
        f2Torso.visible = false;
        torso.add(f2Torso);
        extra.sjObjRefs.f2Torso = f2Torso;
      }
      if (f2RightArm) {
        f2RightArm.scale.set(0.52, 0.53, 0.52);
        f2RightArm.rotation.y = Math.PI;
        f2RightArm.position.set(0, -0.51, 0);
        f2RightArm.visible = false;
        lArm.add(f2RightArm);
        extra.sjObjRefs.f2RightArm = f2RightArm;
      }
      if (f2LeftArm) {
        f2LeftArm.scale.set(0.52, 0.53, 0.52);
        f2LeftArm.rotation.y = Math.PI;
        f2LeftArm.position.set(0, -0.51, 0);
        f2LeftArm.visible = false;
        rArm.add(f2LeftArm);
        extra.sjObjRefs.f2LeftArm = f2LeftArm;
      }
      if (f2RightLeg) {
        f2RightLeg.scale.set(0.52, 0.53, 0.52);
        f2RightLeg.rotation.y = Math.PI;
        f2RightLeg.position.set(0, -0.53, 0);
        f2RightLeg.visible = false;
        lLeg.add(f2RightLeg);
        extra.sjObjRefs.f2RightLeg = f2RightLeg;
      }
      if (f2LeftLeg) {
        f2LeftLeg.scale.set(0.52, 0.53, 0.52);
        f2LeftLeg.rotation.y = Math.PI;
        f2LeftLeg.position.set(0, -0.53, 0);
        f2LeftLeg.visible = false;
        rLeg.add(f2LeftLeg);
        extra.sjObjRefs.f2LeftLeg = f2LeftLeg;
      }
      if (f2DaggerLeft) {
        // dagger.obj: hilt at +Y, tip at -Y -> rotX = -0.38*PI points tip cleanly forward-downward & outward!
        f2DaggerLeft.scale.setScalar(0.30);
        f2DaggerLeft.rotation.set(-Math.PI * 0.38, Math.PI, 0.26);
        f2DaggerLeft.position.set(0.14, -1.08, 0.32);
        f2DaggerLeft.visible = false;
        rArm.add(f2DaggerLeft);
        extra.sjObjRefs.f2DaggerLeft = f2DaggerLeft;
      }
      if (f2BladeRight) {
        // blade.obj: hilt at -Y, tip at +Y -> rotX = +0.62*PI points tip cleanly forward-downward & outward!
        f2BladeRight.scale.setScalar(0.23);
        f2BladeRight.rotation.set(Math.PI * 0.62, Math.PI, -0.26);
        f2BladeRight.position.set(-0.14, -1.08, 0.34);
        f2BladeRight.visible = false;
        lArm.add(f2BladeRight);
        extra.sjObjRefs.f2BladeRight = f2BladeRight;
      }

      // Form 2 (Shadow Monarch Äá»™i MÅ©): Real 8196v he.obj Recolored Obsidian-Violet + Sculpted 3D Horns, Dark-Flame Plume & Blazing Slanted Visor Eyes!
      if (heObj) {
        const heWrap = new THREE.Group();
        heObj.scale.setScalar(2.24);
        heObj.rotation.y = Math.PI;
        heObj.position.set(0, 0.38, 0);
        heWrap.add(heObj);

        const visorEyeCoreMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false, side: THREE.DoubleSide });
        const visorHaloMat = new THREE.MeshBasicMaterial({
          map: this.createFlameAuraTexture('rgba(233, 213, 255, 0.95)', 'rgba(168, 85, 247, 0.65)'),
          transparent: true,
          opacity: 0.92,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
          toneMapped: false
        });

        [-1, 1].forEach((s) => {
          // Wide outward-and-upward curved obsidian demon horns with glowing neon-violet ridge ribs!
          addSculptedHorn(
            heWrap,
            [
              [s * 0.34, 0.56, 0.02],
              [s * 0.58, 0.54, 0.02],
              [s * 0.75, 0.69, 0.01],
              [s * 0.70, 0.95, 0.00]
            ],
            0.105,
            [s * 0.022, 0.032, 0.058]
          );
          // Flanking jagged crown mini-horns
          addSculptedHorn(
            heWrap,
            [
              [s * 0.21, 0.76, 0.02],
              [s * 0.34, 0.90, 0.01],
              [s * 0.28, 1.04, 0.00]
            ],
            0.072,
            [s * 0.012, 0.018, 0.044]
          );

          // Blazing slanted almond violet-white visor eyes right at he.obj's front eye slit (z ~ +0.39)!
          const eyeDiamond = new THREE.Mesh(new THREE.OctahedronGeometry(0.068, 0), visorEyeCoreMat);
          eyeDiamond.scale.set(1.65, 0.44, 0.24);
          eyeDiamond.position.set(s * 0.135, 0.385, 0.386);
          eyeDiamond.rotation.set(0, s * 0.24, s * 0.28);
          heWrap.add(eyeDiamond);

          const eyeHalo = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.16), visorHaloMat);
          eyeHalo.position.set(s * 0.135, 0.385, 0.402);
          eyeHalo.rotation.set(0, s * 0.24, s * 0.28);
          eyeHalo.renderOrder = 5;
          heWrap.add(eyeHalo);

          // Glowing angled violet brow slash directly above each visor eye!
          const browSlash = new THREE.Mesh(new THREE.BoxGeometry(0.175, 0.024, 0.028), helmGlowMat);
          browSlash.position.set(s * 0.14, 0.468, 0.378);
          browSlash.rotation.set(0, s * 0.24, s * 0.34);
          heWrap.add(browSlash);
        });

        // Sinuous central dark-flame crown plume rising from top of he.obj!
        addSculptedHorn(
          heWrap,
          [
            [0.00, 0.80, 0.02],
            [0.05, 0.96, 0.01],
            [-0.03, 1.12, 0.00],
            [0.04, 1.25, -0.01]
          ],
          0.095,
          [0.0, 0.012, 0.055]
        );

        heWrap.visible = false;
        head.add(heWrap);
        extra.sjObjRefs.helmetObj = heWrap;
      }

      this.syncJinWooObjVisibility(extra, extra.sjFormIndex || 0);
      if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
        window.dispatchEvent(new CustomEvent('anime-assets-ready', { detail: { charId: 'jinwoo' } }));
      }
    });
    this.pendingAssetPromises.push(sjLoadPromise);
  }

  // =========================================================================
  // 5B. KAIDO — KING OF THE BEASTS (3 FORMS: Base Yonko 1.5x -> Hybrid Azure Beast 2.25x -> Giant Azure Dragon!)
  // =========================================================================
  dressKaidoR6(torso, head, lArm, rArm, lLeg, rLeg, extra, root, rigRoot) {
    extra.kaidoObjRefs = {};
    extra.kaidoFormIndex = 0;
    extra.kaidoRigRoot = rigRoot;
    extra.kaidoSkinSwaps = [];
    extra.kaidoHybridParts = [];
    extra.kaidoHybridLightning = [];
    extra.kaidoForm0Lightning = [];
    extra.kaidoDragonGlowMats = [];
    extra.kaidoDragonClouds = [];
    extra.kaidoDragonLightning = [];
    extra.kaidoDragonEmbers = [];
    extra.kaidoDragonUniforms = {
      uDragonWave: { value: 0.0 },
      uDragonAmp: { value: 0.95 }
    };

    const fallbackSkin = new THREE.MeshStandardMaterial({ color: 0xb78266, roughness: 0.56, metalness: 0.04, envMapIntensity: 0.35 });
    const fallbackBlack = new THREE.MeshStandardMaterial({ color: 0x0b0b10, roughness: 0.78, metalness: 0.05 });
    const fallbackPurple = new THREE.MeshStandardMaterial({ color: 0x581c87, roughness: 0.72, metalness: 0.06 });

    // 1. Instant R6 Fallback Head/Torso/Limbs (auto-hidden cleanly once real Roblox OBJ parts finish loading!)
    const headParts = this.buildR6Head(head, fallbackSkin, fallbackBlack, extra);
    extra.kaidoHeadTopDome = headParts.topDome;
    extra.kaidoHeadBotDome = headParts.botDome;

    const torsoMesh = new THREE.Mesh(new THREE.BoxGeometry(1.04, 1.06, 0.52), fallbackSkin);
    torsoMesh.position.y = 0.53;
    torsoMesh.castShadow = true;
    torso.add(torsoMesh);
    extra.r6TorsoMesh = torsoMesh;

    [lArm, rArm].forEach((arm) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.52, 1.06, 0.52), fallbackSkin);
      m.position.y = -0.51;
      m.castShadow = true;
      arm.add(m);
      extra.armMeshes.push(m);
    });
    [lLeg, rLeg].forEach((leg) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.52, 1.06, 0.52), fallbackPurple);
      m.position.y = -0.53;
      m.castShadow = true;
      leg.add(m);
      extra.legMeshes.push(m);
    });

    // 2. SCULPTED 3D SPIKED IRON KANABO — HASSAIKAI (~2.25u long, 20 iron studs, purple grip, gold pommel, mounted in rArm!)
    const kanaboGrp = new THREE.Group();
    const gunmetalMat = new THREE.MeshStandardMaterial({
      color: 0x1d212e,
      metalness: 0.80,
      roughness: 0.28,
      envMapIntensity: 1.05
    });
    const studSteelMat = new THREE.MeshStandardMaterial({
      color: 0x7c879c,
      metalness: 0.86,
      roughness: 0.22,
      envMapIntensity: 1.15
    });
    const gripPurpleMat = new THREE.MeshStandardMaterial({ color: 0x581c87, roughness: 0.72, metalness: 0.08 });
    const pommelGoldMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.82, roughness: 0.20 });

    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.052, 0.58, 10), gripPurpleMat);
    grip.position.y = 0.04;
    const pommelRing = new THREE.Mesh(new THREE.TorusGeometry(0.078, 0.019, 8, 14), pommelGoldMat);
    pommelRing.position.y = -0.28;
    const collarGold = new THREE.Mesh(new THREE.CylinderGeometry(0.076, 0.064, 0.085, 10), pommelGoldMat);
    collarGold.position.y = 0.34;
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.138, 0.066, 1.64, 12), gunmetalMat);
    shaft.position.y = 1.19;
    shaft.castShadow = true;
    const tipCap = new THREE.Mesh(new THREE.SphereGeometry(0.138, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), gunmetalMat);
    tipCap.scale.set(1.0, 0.82, 1.0);
    tipCap.position.y = 2.00;
    kanaboGrp.add(grip, pommelRing, collarGold, shaft, tipCap);

    // 20 Forged Conical Iron Studs (5 rings x 4 studs alternating 45 degrees!)
    for (let r = 0; r < 5; r++) {
      const sy = 0.62 + r * 0.30;
      const frac = (sy - 0.37) / 1.64;
      const radAtY = 0.066 + (0.138 - 0.066) * frac;
      const angOff = (r % 2) * (Math.PI * 0.25);
      for (let k = 0; k < 4; k++) {
        const a = angOff + (k * Math.PI) / 2;
        const stud = new THREE.Mesh(new THREE.ConeGeometry(0.038, 0.105, 6), studSteelMat);
        stud.position.set(Math.cos(a) * (radAtY + 0.032), sy, Math.sin(a) * (radAtY + 0.032));
        stud.rotation.z = -Math.cos(a) * (Math.PI * 0.5);
        stud.rotation.x = Math.sin(a) * (Math.PI * 0.5);
        kanaboGrp.add(stud);
      }
    }

    // Form 1 ONLY: Crackling Black-Crimson Conqueror's Haki Lightning Aura around Hassaikai!
    const clubHakiGrp = new THREE.Group();
    const hakiCrimsonMat = new THREE.MeshBasicMaterial({ color: 0xef4444, toneMapped: false });
    const hakiBlackMat = new THREE.MeshBasicMaterial({ color: 0x09050c });
    for (let li = 0; li < 4; li++) {
      const ang0 = (li / 4) * Math.PI * 2;
      const lPts = [];
      for (let s = 0; s <= 7; s++) {
        const t = s / 7;
        const a = ang0 + t * Math.PI * 1.85;
        const rr = 0.17 + t * 0.08 + ((s % 2 === 0) ? 0.04 : -0.025);
        lPts.push(new THREE.Vector3(Math.cos(a) * rr, 0.52 + t * 1.54, Math.sin(a) * rr));
      }
      const lCrv = new THREE.CatmullRomCurve3(lPts);
      clubHakiGrp.add(new THREE.Mesh(new THREE.TubeGeometry(lCrv, 14, 0.020, 5, false), li % 2 === 0 ? hakiCrimsonMat : hakiBlackMat));
    }
    const hakiSheath = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.13, 1.68, 12, 1, true),
      new THREE.MeshBasicMaterial({
        map: this.createFlameAuraTexture('rgba(239, 68, 68, 0.85)', 'rgba(127, 29, 29, 0.45)'),
        transparent: true,
        opacity: 0.58,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false
      })
    );
    hakiSheath.position.y = 1.22;
    clubHakiGrp.add(hakiSheath);
    clubHakiGrp.visible = false;
    kanaboGrp.add(clubHakiGrp);
    extra.kaidoClubHaki = clubHakiGrp;

    // Mounted on non-tattooed RIGHT arm (lArm, viewer's LEFT -X), angled cleanly outward-forward-downward (ZERO overlap with P2!)
    kanaboGrp.position.set(-0.14, -1.04, 0.14);
    kanaboGrp.rotation.set(Math.PI * 0.66, 0.0, 0.28);
    lArm.add(kanaboGrp);
    extra.kaidoKanabo = kanaboGrp;

    // 3. FORM 1 HYBRID BEAST FEATURES (Azure Dragon Tail, Dorsal Ridge Spines, Golden Beast Eye Flares & Homuragumo Flame Clouds!)
    const azureScaleMat = new THREE.MeshStandardMaterial({
      color: 0x0ea5e9,
      emissive: 0x0369a1,
      emissiveIntensity: 0.20,
      metalness: 0.24,
      roughness: 0.36,
      envMapIntensity: 0.72
    });
    const dragonBellyMat = new THREE.MeshStandardMaterial({
      color: 0xfde68a,
      roughness: 0.62,
      metalness: 0.06
    });
    const dorsalNavyMat = new THREE.MeshStandardMaterial({
      color: 0x0c2340,
      emissive: 0x1e3a8a,
      emissiveIntensity: 0.25,
      metalness: 0.38,
      roughness: 0.32
    });
    const flameCloudMat = new THREE.MeshStandardMaterial({
      color: 0xfb923c,
      emissive: 0xf97316,
      emissiveIntensity: 1.35,
      roughness: 0.45,
      metalness: 0.0,
      transparent: true,
      opacity: 0.88
    });

    // A. Articulated Curved Azure Dragon Tail attached cleanly to torso rear (z = -0.30, y = 0.16)
    const tailGrp = new THREE.Group();
    tailGrp.position.set(0, 0.16, -0.28);
    const tailPts = [
      new THREE.Vector3(0.00,  0.00,  0.00),
      new THREE.Vector3(0.05, -0.14, -0.42),
      new THREE.Vector3(0.16, -0.18, -0.88),
      new THREE.Vector3(0.24, -0.02, -1.32),
      new THREE.Vector3(0.14,  0.24, -1.66),
      new THREE.Vector3(0.02,  0.44, -1.94)
    ];
    const tailCrv = new THREE.CatmullRomCurve3(tailPts);
    const tailGeo = new THREE.TubeGeometry(tailCrv, 20, 0.165, 10, false);
    const tPos = tailGeo.attributes.position;
    const tUv = tailGeo.attributes.uv;
    for (let i = 0; i < tPos.count; i++) {
      const t = Math.max(0, Math.min(1, tUv.getX(i)));
      const prof = Math.pow(Math.max(0.16, 1 - t * 0.82), 0.72);
      const cp = tailCrv.getPoint(t);
      tPos.setXYZ(i, cp.x + (tPos.getX(i) - cp.x) * prof, cp.y + (tPos.getY(i) - cp.y) * prof, cp.z + (tPos.getZ(i) - cp.z) * prof);
    }
    tailGeo.computeVertexNormals();
    const tailMesh = new THREE.Mesh(tailGeo, azureScaleMat);
    tailMesh.castShadow = true;
    tailGrp.add(tailMesh);

    // Pale-gold belly rib rings + dark-navy dorsal fin spikes along the dragon tail
    for (let si = 1; si <= 6; si++) {
      const t = si / 7;
      const pt = tailCrv.getPoint(t);
      const scaleF = 1.0 - t * 0.55;
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.058 * scaleF, 0.22 * scaleF, 4), dorsalNavyMat);
      spike.position.set(pt.x, pt.y + 0.14 * scaleF, pt.z);
      spike.rotation.x = -0.35;
      tailGrp.add(spike);
      const bellyPlate = new THREE.Mesh(new THREE.SphereGeometry(0.115 * scaleF, 8, 6), dragonBellyMat);
      bellyPlate.scale.set(0.95, 0.45, 1.15);
      bellyPlate.position.set(pt.x, pt.y - 0.08 * scaleF, pt.z);
      tailGrp.add(bellyPlate);
    }
    // Shaggy jet-black dragon tail tip tuft!
    const tipPt = tailCrv.getPoint(1.0);
    for (let ti = 0; ti < 5; ti++) {
      const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.072, 0.34, 5), fallbackBlack);
      const a = (ti / 5) * Math.PI * 2;
      tuft.position.set(tipPt.x + Math.cos(a) * 0.04, tipPt.y + 0.08 + Math.sin(a) * 0.04, tipPt.z - 0.10);
      tuft.rotation.set(-0.95 + Math.sin(a) * 0.25, 0, Math.cos(a) * 0.32);
      tailGrp.add(tuft);
    }
    tailGrp.visible = false;
    torso.add(tailGrp);
    extra.kaidoTailGroup = tailGrp;
    extra.kaidoHybridParts.push(tailGrp);

    // B. Azure-Cyan Dorsal Ridge Spines down Hybrid upper back
    const dorsalGrp = new THREE.Group();
    for (let di = 0; di < 5; di++) {
      const sp = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.28 - di * 0.025, 4), dorsalNavyMat);
      sp.scale.set(0.55, 1.0, 1.1);
      sp.position.set(0, 0.94 - di * 0.15, -0.30);
      sp.rotation.x = -Math.PI * 0.36;
      dorsalGrp.add(sp);
    }
    dorsalGrp.visible = false;
    torso.add(dorsalGrp);
    extra.kaidoHybridParts.push(dorsalGrp);

    // C. Glowing Golden Beast Eye Flares aligned precisely to kaido_mau_head.glb's eyes (Form 1 Hybrid!)
    const eyeFlareGrp = new THREE.Group();
    const eyeFlareMat = new THREE.MeshBasicMaterial({
      map: this.createFlameAuraTexture('rgba(254, 240, 138, 0.98)', 'rgba(245, 158, 11, 0.70)'),
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false
    });
    [-1, 1].forEach((s) => {
      const ef = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.088), eyeFlareMat);
      ef.position.set(s * 0.095, 0.355, 0.326);
      ef.rotation.y = s * 0.16;
      ef.renderOrder = 5;
      eyeFlareGrp.add(ef);
    });
    eyeFlareGrp.visible = false;
    head.add(eyeFlareGrp);
    extra.kaidoHybridParts.push(eyeFlareGrp);

    // D. ALL-3-FORM CINEMATIC VFX SUITE (Form 0 Yonko Presence | Form 1 Emperor Hybrid | Form 2 Sky-Dragon Storm!)
    const cineTex = this.getKaidoCinematicTextures();

    // Helper: Jagged 3D lightning bolt along control points (used for Form 0 Haki, Form 1 Hybrid & Form 2 Sky-Dragon!)
    const buildJaggedBolt = (pts, radius, colorHex, isDark = false) => {
      const crv = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
      const mat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: !isDark,
        opacity: isDark ? 1.0 : 0.94,
        blending: isDark ? THREE.NormalBlending : THREE.AdditiveBlending,
        depthWrite: isDark,
        toneMapped: false
      });
      return new THREE.Mesh(new THREE.TubeGeometry(crv, 14, radius, 5, false), mat);
    };

    // Helper: Smooth translucent glowing Homuragumo Flame-Cloud Ribbon Ring (NOT flat tubes!)
    const buildFlameRibbonRing = (radius, bandHeight, opacity = 0.88) => {
      const mat = new THREE.MeshBasicMaterial({
        map: cineTex.homuragumoRibbon,
        transparent: true,
        opacity,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false
      });
      const geo = new THREE.CylinderGeometry(radius * 1.06, radius * 0.94, bandHeight, 32, 2, true);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i), vy = pos.getY(i), vz = pos.getZ(i);
        const ang = Math.atan2(vz, vx);
        const waveY = Math.sin(ang * 3.0) * (bandHeight * 0.32);
        const waveR = 1.0 + Math.cos(ang * 4.0) * 0.08;
        pos.setXYZ(i, vx * waveR, vy + waveY, vz * waveR);
      }
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, mat);
      mesh.renderOrder = 4;
      return mesh;
    };

    // --- FORM 0 CINEMATIC: Yonko Conqueror's Presence (Dark-Violet/Crimson Ground Ring + 4 Haki Lightning Arcs + Back Rim Wisps) ---
    const form0CineGrp = new THREE.Group();
    const form0Ring = new THREE.Mesh(
      new THREE.PlaneGeometry(3.4, 3.4),
      new THREE.MeshBasicMaterial({
        map: cineTex.yonkoRing,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false
      })
    );
    form0Ring.rotation.x = -Math.PI * 0.5;
    form0Ring.position.y = 0.04;
    form0Ring.renderOrder = 2;
    form0CineGrp.add(form0Ring);
    extra.kaidoForm0Ring = form0Ring;

    // Warm crimson-violet backlit rim-glow wisps rising behind his feathered Yonko cape
    const capeRimMat = new THREE.MeshBasicMaterial({
      map: this.createFlameAuraTexture('rgba(168, 85, 247, 0.78)', 'rgba(220, 38, 38, 0.42)'),
      transparent: true,
      opacity: 0.46,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false
    });
    const capeRimPlane = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.8), capeRimMat);
    capeRimPlane.position.set(0, 1.45, -0.78);
    capeRimPlane.renderOrder = 2;
    form0CineGrp.add(capeRimPlane);
    extra.kaidoForm0Rim = capeRimPlane;

    if (root) root.add(form0CineGrp);
    extra.kaidoForm0Cinematic = form0CineGrp;

    // 4 Jagged Black-Crimson Conqueror's Haki Lightning Arcs snapping intermittently around Form 0 shoulders & club!
    const form0HakiGrp = new THREE.Group();
    const f0BoltSpecs = [
      [[-0.85, 1.10, 0.10], [-1.18, 0.85, 0.25], [-0.95, 0.48, 0.14], [-1.24, 0.12, 0.30]],
      [[ 0.78, 1.18, 0.08], [ 1.12, 0.92, -0.10], [ 0.92, 0.56, 0.16], [ 1.18, 0.24, -0.05]],
      [[-0.62, 1.28, -0.22], [-0.24, 1.48, -0.35], [ 0.22, 1.42, -0.28], [ 0.68, 1.22, -0.18]],
      [[-1.08, 0.32, 0.38], [-1.36, 0.02, 0.56], [-1.16, -0.34, 0.70], [-1.45, -0.68, 0.88]]
    ];
    f0BoltSpecs.forEach((pts, idx) => {
      const boltWrap = new THREE.Group();
      boltWrap.add(buildJaggedBolt(pts, 0.020, 0xef4444, false));
      boltWrap.add(buildJaggedBolt(pts, 0.011, 0x09040c, true));
      form0HakiGrp.add(boltWrap);
      extra.kaidoForm0Lightning.push({ mesh: boltWrap, phase: idx * 1.7 + 0.4 });
    });
    torso.add(form0HakiGrp);
    extra.kaidoForm0Haki = form0HakiGrp;

    // --- FORM 1 CINEMATIC: Emperor of the Sky Hybrid (Orbiting Homuragumo Flame Ribbons + Scale Haki Arcs + Azure-Violet Ground Ring!) ---
    const hybridGroundRing = new THREE.Mesh(
      new THREE.PlaneGeometry(4.0, 4.0),
      new THREE.MeshBasicMaterial({
        map: cineTex.hybridRing,
        transparent: true,
        opacity: 0.86,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false
      })
    );
    hybridGroundRing.rotation.x = -Math.PI * 0.5;
    hybridGroundRing.position.y = 0.05;
    hybridGroundRing.visible = false;
    hybridGroundRing.renderOrder = 2;
    if (root) root.add(hybridGroundRing);
    extra.kaidoHybridRing = hybridGroundRing;
    extra.kaidoHybridParts.push(hybridGroundRing);

    // Cinematic Orbiting Translucent Orange-Gold Homuragumo Flame-Cloud Ribbon Rings around Hybrid shoulders & waist!
    const shoulderClouds = new THREE.Group();
    const hybRibbonUpper = buildFlameRibbonRing(1.02, 0.36, 0.88);
    hybRibbonUpper.position.set(0, 1.06, -0.04);
    hybRibbonUpper.rotation.set(0.26, 0, 0.14);
    const hybRibbonWaist = buildFlameRibbonRing(1.16, 0.32, 0.78);
    hybRibbonWaist.position.set(0, 0.48, -0.06);
    hybRibbonWaist.rotation.set(-0.22, 0.8, -0.18);
    shoulderClouds.add(hybRibbonUpper, hybRibbonWaist);
    shoulderClouds.visible = false;
    torso.add(shoulderClouds);
    extra.kaidoShoulderClouds = shoulderClouds;
    extra.kaidoHybridRibbons = [hybRibbonUpper, hybRibbonWaist];
    extra.kaidoHybridParts.push(shoulderClouds);

    // 4 Periodic Azure-Crimson Haki Lightning Arcs snapping across Kaido's Form 1 azure scales!
    const hybLightningGrp = new THREE.Group();
    const f1BoltSpecs = [
      [[-0.58, 0.98, 0.32], [-0.22, 0.76, 0.44], [ 0.16, 0.86, 0.42], [ 0.54, 0.62, 0.34]],
      [[ 0.72, 1.06, 0.18], [ 0.96, 0.72, 0.34], [ 0.82, 0.36, 0.24], [ 1.04, 0.02, 0.38]],
      [[-0.78, 0.88, 0.14], [-1.02, 0.52, 0.28], [-0.88, 0.18, 0.18], [-1.10, -0.14, 0.32]],
      [[-0.32, 1.24, -0.28], [ 0.04, 1.44, -0.38], [ 0.38, 1.18, -0.26], [ 0.62, 0.88, -0.32]]
    ];
    f1BoltSpecs.forEach((pts, idx) => {
      const bw = new THREE.Group();
      bw.add(buildJaggedBolt(pts, 0.024, idx % 2 === 0 ? 0x38bdf8 : 0xef4444, false));
      bw.add(buildJaggedBolt(pts, 0.011, 0x09040c, true));
      hybLightningGrp.add(bw);
      extra.kaidoHybridLightning.push({ mesh: bw, phase: idx * 1.45 });
    });
    hybLightningGrp.visible = false;
    torso.add(hybLightningGrp);
    extra.kaidoHybridParts.push(hybLightningGrp);

    // 4. FORM 2 GIANT AZURE DRAGON ROOT + CATACLYSMIC SKY-DRAGON STORM VFX!
    const dragonRoot = new THREE.Group();
    dragonRoot.visible = false;
    const dragonCineGrp = new THREE.Group();
    dragonCineGrp.visible = false;

    // 3 Layered Swirling Translucent Orange-Gold Homuragumo Flame-Cloud Vortex Rings wrapping the dragon's coils!
    const dragonCloudSpecs = [
      { pos: [0.0, 5.2, 4.2],   rad: 3.6, band: 1.45, tiltX: 0.32, tiltZ: 0.16 },
      { pos: [0.8, 5.8, -1.2],  rad: 4.5, band: 1.65, tiltX: -0.26, tiltZ: -0.20 },
      { pos: [-0.9, 5.4, -7.4], rad: 3.9, band: 1.50, tiltX: 0.36, tiltZ: 0.18 }
    ];
    dragonCloudSpecs.forEach((cs) => {
      const ringGrp = new THREE.Group();
      ringGrp.position.set(cs.pos[0], cs.pos[1], cs.pos[2]);
      ringGrp.rotation.set(cs.tiltX, 0, cs.tiltZ);
      const outerRibbon = buildFlameRibbonRing(cs.rad, cs.band, 0.84);
      const innerRibbon = buildFlameRibbonRing(cs.rad * 0.78, cs.band * 0.72, 0.66);
      innerRibbon.rotation.y = Math.PI * 0.5;
      ringGrp.add(outerRibbon, innerRibbon);
      dragonCineGrp.add(ringGrp);
      extra.kaidoDragonClouds.push(ringGrp);
    });

    // 6 Crackling Azure-Gold Sky Lightning Bolts flashing intermittently along the undulating dragon spine!
    for (let li = 0; li < 6; li++) {
      const z0 = 6.8 - li * 3.6;
      const side = li % 2 === 0 ? 1 : -1;
      const pts = [
        [side * 0.6, 5.8, z0],
        [side * 2.2, 7.2, z0 - 1.1],
        [side * 1.1, 8.1, z0 - 2.3],
        [side * 2.8, 6.6, z0 - 3.4]
      ];
      const boltWrap = new THREE.Group();
      boltWrap.add(buildJaggedBolt(pts, 0.11, li % 2 === 0 ? 0x38bdf8 : 0xfacc15, false));
      boltWrap.add(buildJaggedBolt(pts, 0.05, 0xffffff, false));
      dragonCineGrp.add(boltWrap);
      extra.kaidoDragonLightning.push({ mesh: boltWrap, phase: li * 1.15 });
    }

    // 18 Rising Glowing Golden-Orange Ember Motes streaming continuously off the dragon's jaws & mane!
    const emberMat = new THREE.MeshBasicMaterial({
      map: cineTex.ember,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false
    });
    for (let ei = 0; ei < 18; ei++) {
      const sz = 0.42 + (ei % 4) * 0.16;
      const em = new THREE.Mesh(new THREE.PlaneGeometry(sz, sz), emberMat);
      const bx = ((ei % 5) - 2) * 1.15;
      const by = 4.4 + (ei % 3) * 0.95;
      const bz = 8.4 - ei * 1.05;
      em.position.set(bx, by, bz);
      em.renderOrder = 5;
      dragonCineGrp.add(em);
      extra.kaidoDragonEmbers.push({ mesh: em, bx, by, bz, speed: 1.6 + (ei % 5) * 0.45, phase: ei * 0.72 });
    }

    // Giant Swirling Azure-Gold Storm Magic Vortex Disc rotating cleanly on the arena floor beneath the flying dragon!
    const stormDisc = new THREE.Mesh(
      new THREE.PlaneGeometry(18.5, 18.5),
      new THREE.MeshBasicMaterial({
        map: cineTex.stormVortex,
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false
      })
    );
    stormDisc.rotation.x = -Math.PI * 0.5;
    stormDisc.position.set(0, 0.08, -1.2);
    stormDisc.renderOrder = 2;
    dragonCineGrp.add(stormDisc);
    extra.kaidoDragonStormDisc = stormDisc;

    dragonRoot.add(dragonCineGrp);
    if (root) root.add(dragonRoot);
    extra.kaidoDragonRoot = dragonRoot;
    extra.kaidoDragonCinematic = dragonCineGrp;

    // 5. Back Conqueror's Flame Aura Planes (Form 1 Hybrid & [G] Charge!)
    const auraGrp = new THREE.Group();
    const flameMat = new THREE.MeshBasicMaterial({
      map: this.createFlameAuraTexture('rgba(56, 189, 248, 0.90)', 'rgba(124, 58, 237, 0.52)'),
      transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
    });
    const p1 = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 3.9), flameMat);
    p1.position.y = 0.74;
    const p2 = p1.clone(); p2.rotation.y = Math.PI / 2;
    auraGrp.add(p1, p2);
    auraGrp.visible = false;
    torso.add(auraGrp);
    extra.astdBackAura = auraGrp;
    extra.flameMat = flameMat;

    // 6. REAL ROBLOX STUDIO KAIDO MATERIALS (Form 0 Unified Bronzed Tan <-> Form 1 Vivid Azure Dragon Scales!)
    const mauTex = this.getKaidoMauTextures();
    const mTex = this.getKaidoMuscleTextures();

    const kaidoSkinBaseMat = new THREE.MeshPhysicalMaterial({
      color: 0xb78266,
      roughness: 0.42,
      metalness: 0.04,
      clearcoat: 0.14,
      clearcoatRoughness: 0.48,
      envMapIntensity: 0.50,
      side: THREE.DoubleSide
    });
    const kaidoSkinHybridMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: mTex.azureMap,
      bumpMap: mTex.azureBump,
      bumpScale: 0.007,
      emissive: 0x0369a1,
      emissiveIntensity: 0.16,
      roughness: 0.34,
      metalness: 0.14,
      clearcoat: 0.38,
      clearcoatRoughness: 0.30,
      envMapIntensity: 0.78,
      side: THREE.DoubleSide
    });
    const kaidoFaceBaseMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: mauTex.faceBaseDiff,
      roughness: 0.46,
      metalness: 0.04,
      clearcoat: 0.10,
      clearcoatRoughness: 0.52,
      envMapIntensity: 0.45,
      side: THREE.DoubleSide
    });
    const kaidoFaceHybridMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: mauTex.faceHybridDiff,
      emissive: 0x0284c7,
      emissiveIntensity: 0.14,
      roughness: 0.34,
      metalness: 0.16,
      clearcoat: 0.32,
      clearcoatRoughness: 0.30,
      envMapIntensity: 0.72,
      side: THREE.DoubleSide
    });
    const kaidoTattooArmMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: mTex.tattooMap,
      bumpMap: mTex.tattooBump,
      bumpScale: 0.006,
      emissive: 0x1e070e,
      emissiveIntensity: 0.08,
      roughness: 0.30,
      metalness: 0.16,
      clearcoat: 0.45,
      clearcoatRoughness: 0.28,
      envMapIntensity: 0.78,
      side: THREE.DoubleSide
    });
    extra.kaidoTattooMat = kaidoTattooArmMat;

    const kaidoChestTattooMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: mauTex.chestTattooDiff,
      transparent: true,
      alphaTest: 0.08,
      roughness: 0.28,
      metalness: 0.14,
      clearcoat: 0.45,
      clearcoatRoughness: 0.26,
      depthWrite: true,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1
    });
    const kaidoHairMat = new THREE.MeshPhysicalMaterial({
      color: 0x101118,
      roughness: 0.24,
      metalness: 0.22,
      clearcoat: 0.55,
      clearcoatRoughness: 0.28,
      envMapIntensity: 0.95,
      side: THREE.DoubleSide
    });
    const kaidoHornsMat = new THREE.MeshPhysicalMaterial({
      color: 0xf5f0e2,
      roughness: 0.28,
      metalness: 0.06,
      clearcoat: 0.35,
      clearcoatRoughness: 0.32,
      envMapIntensity: 0.75,
      side: THREE.DoubleSide
    });
    const kaidoCapeMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: mauTex.capeDiff,
      roughness: 0.56,
      metalness: 0.12,
      envMapIntensity: 0.65,
      side: THREE.DoubleSide
    });
    const kaidoScarMat = new THREE.MeshStandardMaterial({
      color: 0xd94858,
      map: mauTex.scarDiff,
      normalMap: mauTex.scarNmap,
      normalScale: new THREE.Vector2(0.65, 0.65),
      roughness: 0.36,
      metalness: 0.06,
      emissive: 0x4c0519,
      emissiveIntensity: 0.16,
      side: THREE.DoubleSide
    });
    const kaidoLegPantsMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: mauTex.kaido1Diff,
      roughness: 0.62,
      metalness: 0.08,
      envMapIntensity: 0.48,
      side: THREE.DoubleSide
    });
    const kaidoRopeMat = new THREE.MeshStandardMaterial({
      color: 0xf4f1ea,
      roughness: 0.70,
      metalness: 0.04,
      side: THREE.DoubleSide
    });
    const kaidoPurpleSashMat = new THREE.MeshStandardMaterial({
      color: 0x7e22ce,
      roughness: 0.56,
      metalness: 0.10,
      side: THREE.DoubleSide
    });
    const kaidoCrimsonObiMat = new THREE.MeshStandardMaterial({
      color: 0x9f1239,
      roughness: 0.52,
      metalness: 0.12,
      side: THREE.DoubleSide
    });
    const kaidoGoldMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      roughness: 0.22,
      metalness: 0.86,
      envMapIntensity: 1.15,
      side: THREE.DoubleSide
    });
    const kaidoBracerMat = new THREE.MeshStandardMaterial({
      color: 0x1e2433,
      roughness: 0.28,
      metalness: 0.82,
      envMapIntensity: 1.05,
      side: THREE.DoubleSide
    });
    const kaidoSkullMat = new THREE.MeshStandardMaterial({
      color: 0xebe6d8,
      roughness: 0.42,
      metalness: 0.06,
      side: THREE.DoubleSide
    });

    // Helper: bind every named material inside kaido_mau_*.glb cleanly & register swappable skin/face meshes!
    const bindKaidoMauPart = (obj) => {
      if (!obj) return;
      obj.traverse((ch) => {
        if (!ch.isMesh || !ch.material) return;
        ch.castShadow = true;
        ch.receiveShadow = true;
        const mapOne = (m) => {
          const nm = (m && m.name) ? m.name : '';
          if (nm === 'KaidoSkinMuscle') return { base: kaidoSkinBaseMat, hybrid: kaidoSkinHybridMat };
          if (nm === 'KaidoHeadFace') return { base: kaidoFaceBaseMat, hybrid: kaidoFaceHybridMat };
          if (nm === 'KaidoTattooArmMuscle') return { base: kaidoTattooArmMat };
          if (nm === 'KaidoChestTattoo') return { base: kaidoChestTattooMat };
          if (nm === 'KaidoHair' || nm === 'KaidoMoustache') return { base: kaidoHairMat };
          if (nm === 'KaidoHorns') return { base: kaidoHornsMat };
          if (nm === 'KaidoCape') return { base: kaidoCapeMat };
          if (nm === 'KaidoScar') return { base: kaidoScarMat };
          if (nm === 'KaidoLegPants') return { base: kaidoLegPantsMat };
          if (nm === 'KaidoRopeWhite') return { base: kaidoRopeMat };
          if (nm === 'KaidoPurpleSash') return { base: kaidoPurpleSashMat };
          if (nm === 'KaidoCrimsonObi') return { base: kaidoCrimsonObiMat };
          if (nm === 'KaidoGold') return { base: kaidoGoldMat };
          if (nm === 'KaidoBracer') return { base: kaidoBracerMat };
          if (nm === 'KaidoSkull') return { base: kaidoSkullMat };
          return { base: m };
        };

        if (Array.isArray(ch.material)) {
          let hasSwap = false;
          const baseArr = [];
          const hybArr = [];
          ch.material.forEach((m) => {
            const res = mapOne(m);
            baseArr.push(res.base);
            hybArr.push(res.hybrid || res.base);
            if (res.hybrid) hasSwap = true;
          });
          ch.material = baseArr;
          if (hasSwap) extra.kaidoSkinSwaps.push({ mesh: ch, baseMat: baseArr, hybridMat: hybArr });
        } else {
          const res = mapOne(ch.material);
          ch.material = res.base;
          if (res.hybrid) extra.kaidoSkinSwaps.push({ mesh: ch, baseMat: res.base, hybridMat: res.hybrid });
        }
      });
    };

    // 7. ASYNC LOAD 6 REAL ROBLOX STUDIO kaido_mau_*.glb PARTS + GIANT AZURE DRAGON GLB!
    const mauDir = 'assets/models/kaido/model_kaido_mau/';
    const kaidoLoadPromise = Promise.all([
      this.loadGlbPart(mauDir + 'kaido_mau_head.glb'),
      this.loadGlbPart(mauDir + 'kaido_mau_torso.glb'),
      this.loadGlbPart(mauDir + 'kaido_mau_larm.glb'),
      this.loadGlbPart(mauDir + 'kaido_mau_rarm.glb'),
      this.loadGlbPart(mauDir + 'kaido_mau_lleg.glb'),
      this.loadGlbPart(mauDir + 'kaido_mau_rleg.glb'),
      this.loadGlbPart('assets/models/kaido/form3/accessories/full_dragon_opt.glb', { cloneMaterials: true })
    ]).then(([
      mauHead, mauTorso, mauLArm, mauRArm, mauLLeg, mauRLeg, fullDragon
    ]) => {
      if (mauHead) {
        mauHead.position.set(0, 0, 0);
        bindKaidoMauPart(mauHead);
        head.add(mauHead);
        extra.kaidoObjRefs.mauHead = mauHead;
        extra.kaidoObjRefs.headObj = mauHead;
        extra.kaidoObjRefs.hatsHead = mauHead;
      }
      if (mauTorso) {
        mauTorso.position.set(0, 0, 0);
        bindKaidoMauPart(mauTorso);
        torso.add(mauTorso);
        extra.kaidoObjRefs.mauTorso = mauTorso;
        extra.kaidoObjRefs.f1Torso = mauTorso;
      }
      if (mauLArm) {
        mauLArm.position.set(0, 0, 0);
        bindKaidoMauPart(mauLArm);
        lArm.add(mauLArm);
        extra.kaidoObjRefs.mauLArm = mauLArm;
        extra.kaidoObjRefs.f1RightArm = mauLArm;
      }
      if (mauRArm) {
        mauRArm.position.set(0, 0, 0);
        bindKaidoMauPart(mauRArm);
        rArm.add(mauRArm);
        extra.kaidoObjRefs.mauRArm = mauRArm;
        extra.kaidoObjRefs.f1LeftArm = mauRArm;
      }
      if (mauLLeg) {
        mauLLeg.position.set(0, 0, 0);
        bindKaidoMauPart(mauLLeg);
        lLeg.add(mauLLeg);
        extra.kaidoObjRefs.mauLLeg = mauLLeg;
        extra.kaidoObjRefs.f1RightLeg = mauLLeg;
      }
      if (mauRLeg) {
        mauRLeg.position.set(0, 0, 0);
        bindKaidoMauPart(mauRLeg);
        rLeg.add(mauRLeg);
        extra.kaidoObjRefs.mauRLeg = mauRLeg;
        extra.kaidoObjRefs.f1LeftLeg = mauRLeg;
      }

      // Form 2 Giant Azure Dragon GLB (~23u x 10.5u x 9.5u, snout facing +Z!) with Metallic Clearcoat Scales + GPU Serpentine Wave!
      if (fullDragon) {
        fullDragon.position.set(0, 0, 0);
        const drUniforms = extra.kaidoDragonUniforms;
        fullDragon.traverse((ch) => {
          if (!ch.isMesh || !ch.material) return;
          ch.frustumCulled = false;
          const mats = Array.isArray(ch.material) ? ch.material : [ch.material];
          const upgraded = mats.map((origM) => {
            if (!origM) return origM;
            const nm = (origM.name || ch.name || '').toLowerCase();
            let m = origM;
            // Upgrade azure dragon body/scale meshes to MeshPhysicalMaterial with studio metallic clearcoat!
            const isFire = nm.includes('fire') || nm.includes('flame');
            const isEye = nm.includes('eye');
            if (!isFire && !isEye && origM.isMeshStandardMaterial && !origM.isMeshPhysicalMaterial) {
              const pm = new THREE.MeshPhysicalMaterial({
                color: origM.color ? origM.color.clone() : new THREE.Color(0x0ea5e9),
                map: origM.map || null,
                normalMap: origM.normalMap || null,
                roughness: 0.26,
                metalness: Math.max(0.24, origM.metalness || 0.24),
                clearcoat: 0.48,
                clearcoatRoughness: 0.22,
                envMapIntensity: 0.92,
                side: THREE.DoubleSide
              });
              pm.name = origM.name;
              m = pm;
            }
            if (isFire) {
              m.emissive = new THREE.Color(0xff7b1a);
              m.emissiveIntensity = 1.75;
              extra.kaidoDragonGlowMats.push({ mat: m, base: 1.75, amp: 0.48 });
            } else if (isEye) {
              m.emissive = new THREE.Color(0xfde047);
              m.emissiveIntensity = 2.20;
              extra.kaidoDragonGlowMats.push({ mat: m, base: 2.20, amp: 0.52 });
            }
            // Inject continuous GPU serpentine undulation shader (snout z ~ 9.2 steady -> body/tail waves smoothly!)
            m.customProgramCacheKey = () => 'kaido_dragon_wave_v1';
            m.onBeforeCompile = (shader) => {
              shader.uniforms.uDragonWave = drUniforms.uDragonWave;
              shader.uniforms.uDragonAmp = drUniforms.uDragonAmp;
              if (shader.vertexShader.includes('#include <common>')) {
                shader.vertexShader = shader.vertexShader.replace(
                  '#include <common>',
                  '#include <common>\nuniform float uDragonWave;\nuniform float uDragonAmp;'
                );
              }
              if (shader.vertexShader.includes('#include <begin_vertex>')) {
                shader.vertexShader = shader.vertexShader.replace(
                  '#include <begin_vertex>',
                  [
                    '#include <begin_vertex>',
                    'float drDist = max(0.0, 9.2 - transformed.z);',
                    'float drEnv = smoothstep(0.0, 3.8, drDist);',
                    'transformed.x += sin(drDist * 0.45 - uDragonWave) * 1.55 * drEnv * uDragonAmp;',
                    'transformed.y += cos(drDist * 0.38 - uDragonWave * 0.90) * 0.95 * drEnv * uDragonAmp;',
                    'transformed.x += sin(uDragonWave * 0.55) * 0.22 * (1.0 - drEnv) * uDragonAmp;'
                  ].join('\n')
                );
              }
            };
            m.needsUpdate = true;
            return m;
          });
          ch.material = Array.isArray(ch.material) ? upgraded : upgraded[0];
        });
        dragonRoot.add(fullDragon);
        extra.kaidoObjRefs.fullDragon = fullDragon;
      }

      this.syncKaidoObjVisibility(extra, extra.kaidoFormIndex || 0);
      if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
        window.dispatchEvent(new CustomEvent('anime-assets-ready', { detail: { charId: 'kaido' } }));
      }
    });
    this.pendingAssetPromises.push(kaidoLoadPromise);
  }

  // =========================================================================
  // 5C. ASTA — BLACK CLOVER (ABA) (2 FORMS: Base Asta 1.0x -> Black Asta / Devil Berserk 1.04x!)
  // =========================================================================
  dressAstaR6(torso, head, lArm, rArm, lLeg, rLeg, extra, root) {
    extra.astaObjRefs = {};
    extra.astaFormIndex = 0;
    extra.astaForm1Parts = [];
    extra.astaLightning = [];
    extra.astaDividerScale = 1.0;

    const fallbackSkin = new THREE.MeshStandardMaterial({ color: 0xf4c7a1, roughness: 0.62, metalness: 0.02 });
    const fallbackBlack = new THREE.MeshStandardMaterial({ color: 0x111218, roughness: 0.65, metalness: 0.08 });
    const fallbackAsh = new THREE.MeshStandardMaterial({ color: 0xb9bcb2, roughness: 0.56, metalness: 0.06 });

    // 1. Instant R6 Fallback Head/Torso/Limbs (auto-hidden cleanly once real asta_f1/f2_*.glb parts load!)
    const headParts = this.buildR6Head(head, fallbackSkin, fallbackAsh, extra);
    extra.astaHeadTopDome = headParts.topDome;
    extra.astaHeadBotDome = headParts.botDome;

    const torsoMesh = new THREE.Mesh(new THREE.BoxGeometry(1.04, 1.06, 0.52), fallbackBlack);
    torsoMesh.position.y = 0.53;
    torsoMesh.castShadow = true;
    torso.add(torsoMesh);
    extra.r6TorsoMesh = torsoMesh;

    [lArm, rArm].forEach((arm) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.52, 1.06, 0.52), fallbackBlack);
      m.position.y = -0.51;
      m.castShadow = true;
      arm.add(m);
      extra.armMeshes.push(m);
    });
    [lLeg, rLeg].forEach((leg) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.52, 1.06, 0.52), fallbackBlack);
      m.position.y = -0.53;
      m.castShadow = true;
      leg.add(m);
      extra.legMeshes.push(m);
    });

    // 2. LIVE ANIMATED DEVIL WING & TAIL PIVOTS (Form 1 Black Asta, exact extractor anatomical coords!)
    const bigWingPivot = new THREE.Group();
    bigWingPivot.position.set(-0.315, 0.814, -0.262);
    bigWingPivot.visible = false;
    torso.add(bigWingPivot);
    extra.astaBigWingPivot = bigWingPivot;

    const miniWingPivot = new THREE.Group();
    miniWingPivot.position.set(0.289, 0.761, -0.262);
    miniWingPivot.visible = false;
    torso.add(miniWingPivot);
    extra.astaMiniWingPivot = miniWingPivot;

    const tailPivot = new THREE.Group();
    tailPivot.position.set(0.0, 0.079, -0.262);
    tailPivot.scale.setScalar(0.55);
    tailPivot.visible = false;
    torso.add(tailPivot);
    extra.astaTailPivot = tailPivot;

    // 3. DEMON-SLAYER GREATSWORD PIVOT IN lArm (Asta's Anti-Magic Right Hand -X! Dynamically scales up to 2.5x on Black Divider!)
    const swordPivot = new THREE.Group();
    swordPivot.position.set(-0.04, -0.96, 0.14);
    swordPivot.rotation.set(Math.PI * 0.44, 0.0, 0.16);
    lArm.add(swordPivot);
    extra.astaSwordPivot = swordPivot;

    // Sleek Translucent Crimson-Black Anti-Magic Flame Sheath (Form 1 Black Asta & Black Divider ONLY — ZERO opaque box, Form 0 stays pure forged black iron!)
    const swordAuraGrp = new THREE.Group();
    const swordAuraMat = new THREE.MeshBasicMaterial({
      map: this.createFlameAuraTexture('rgba(239, 68, 68, 0.90)', 'rgba(12, 4, 10, 0.45)'),
      transparent: true,
      opacity: 0.62,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false
    });
    const bladeAuraFront = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 2.08), swordAuraMat);
    bladeAuraFront.position.set(0, 1.39, -0.055);
    const bladeAuraSide = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 2.04), swordAuraMat);
    bladeAuraSide.position.set(0, 1.39, -0.055);
    bladeAuraSide.rotation.y = Math.PI * 0.5;
    swordAuraGrp.add(bladeAuraFront, bladeAuraSide);
    swordAuraGrp.visible = false;
    swordPivot.add(swordAuraGrp);
    extra.astaSwordAura = swordAuraGrp;
    extra.astaSwordAuraMat = swordAuraMat;

    // 4. CINEMATIC ANTI-MAGIC AURA SUITE (Form 0 Base Ring + Form 1 5-Leaf Clover Sigil, Devil Eye Flare, Lightning & Swirling Aura!)
    const sigilTex = this.getAstaSigilTextures();

    // Form 0: Subtle Dark-Crimson Anti-Magic Floor Ring
    const form0Ring = new THREE.Mesh(
      new THREE.PlaneGeometry(2.45, 2.45),
      new THREE.MeshBasicMaterial({
        map: sigilTex.baseRing,
        transparent: true,
        opacity: 0.52,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false
      })
    );
    form0Ring.rotation.x = -Math.PI * 0.5;
    form0Ring.position.y = 0.04;
    form0Ring.renderOrder = 2;
    if (root) root.add(form0Ring);
    extra.astaForm0Ring = form0Ring;

    // Form 1: Rotating Black-Crimson 5-Leaf Clover Devil Magic Ground Sigil Ring!
    const fiveLeafRing = new THREE.Mesh(
      new THREE.PlaneGeometry(3.45, 3.45),
      new THREE.MeshBasicMaterial({
        map: sigilTex.fiveLeafSigil,
        transparent: true,
        opacity: 0.90,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false
      })
    );
    fiveLeafRing.rotation.x = -Math.PI * 0.5;
    fiveLeafRing.position.y = 0.05;
    fiveLeafRing.visible = false;
    fiveLeafRing.renderOrder = 2;
    if (root) root.add(fiveLeafRing);
    extra.astaFiveLeafRing = fiveLeafRing;
    extra.astaForm1Parts.push(fiveLeafRing);

    // Form 1: Blazing Crimson Devil Right-Eye Flare (exact coordinates on asta_f2_head.glb!)
    const devilEyeFlare = new THREE.Mesh(
      new THREE.PlaneGeometry(0.18, 0.10),
      new THREE.MeshBasicMaterial({
        map: this.createFlameAuraTexture('rgba(255, 120, 120, 0.98)', 'rgba(220, 38, 38, 0.72)'),
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false
      })
    );
    devilEyeFlare.position.set(-0.10, 0.28, 0.345);
    devilEyeFlare.rotation.y = -0.14;
    devilEyeFlare.renderOrder = 6;
    devilEyeFlare.visible = false;
    head.add(devilEyeFlare);
    extra.astaDevilEyeFlare = devilEyeFlare;
    extra.astaForm1Parts.push(devilEyeFlare);

    // Form 1: Pitch-Black & Crimson Swirling Anti-Magic Devil Aura around Demon Right Arm!
    const demonArmAura = new THREE.Mesh(
      new THREE.CylinderGeometry(0.36, 0.28, 1.12, 14, 1, true),
      new THREE.MeshBasicMaterial({
        map: this.createFlameAuraTexture('rgba(220, 38, 38, 0.88)', 'rgba(10, 4, 8, 0.75)'),
        transparent: true,
        opacity: 0.62,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false
      })
    );
    demonArmAura.position.set(0, -0.52, 0);
    demonArmAura.visible = false;
    lArm.add(demonArmAura);
    extra.astaDemonArmAura = demonArmAura;
    extra.astaForm1Parts.push(demonArmAura);

    // Form 1: 6 Intermittent Jagged Black-Crimson Anti-Magic Lightning Arcs around Devil Wing, Horns & Sword!
    const buildAntiMagicBolt = (pts, rad, colHex, isDark = false) => {
      const crv = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
      const mat = new THREE.MeshBasicMaterial({
        color: colHex,
        transparent: !isDark,
        opacity: isDark ? 1.0 : 0.95,
        blending: isDark ? THREE.NormalBlending : THREE.AdditiveBlending,
        depthWrite: isDark,
        toneMapped: false
      });
      return new THREE.Mesh(new THREE.TubeGeometry(crv, 12, rad, 5, false), mat);
    };
    const lightningGrp = new THREE.Group();
    const boltSpecs = [
      [[-0.36, 0.92, -0.32], [-0.82, 1.48, -0.86], [-0.54, 2.08, -1.32], [-0.92, 2.68, -1.78]],
      [[-0.58, 0.78, -0.45], [-1.04, 1.12, -1.10], [-0.72, 1.66, -1.58], [-1.08, 2.12, -2.02]],
      [[-0.38, 1.44, 0.14], [-0.62, 1.82, 0.04], [-0.28, 2.14, 0.16], [0.18, 1.96, 0.08]],
      [[-0.78, 0.62, 0.24], [-1.06, 0.22, 0.44], [-0.88, -0.24, 0.62], [-1.14, -0.64, 0.86]],
      [[0.46, 0.86, -0.22], [0.76, 1.14, -0.64], [0.58, 0.66, -0.92], [0.88, 0.94, -1.24]],
      [[-0.52, 0.34, 0.36], [-0.14, 0.62, 0.48], [0.24, 0.44, 0.42], [0.58, 0.72, 0.28]]
    ];
    boltSpecs.forEach((pts, idx) => {
      const bw = new THREE.Group();
      bw.add(buildAntiMagicBolt(pts, 0.022, 0xef4444, false));
      bw.add(buildAntiMagicBolt(pts, 0.011, 0x070408, true));
      lightningGrp.add(bw);
      extra.astaLightning.push({ mesh: bw, phase: idx * 1.35 + 0.2 });
    });
    lightningGrp.visible = false;
    torso.add(lightningGrp);
    extra.astaForm1Parts.push(lightningGrp);

    // Back Anti-Magic Flame Aura Planes (Form 1 Black Asta & [G] Charge!)
    const auraGrp = new THREE.Group();
    const flameMat = new THREE.MeshBasicMaterial({
      map: this.createFlameAuraTexture('rgba(239, 68, 68, 0.94)', 'rgba(18, 6, 14, 0.72)'),
      transparent: true, opacity: 0.78, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
    });
    const p1 = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 3.6), flameMat);
    p1.position.y = 0.74;
    const p2 = p1.clone(); p2.rotation.y = Math.PI / 2;
    auraGrp.add(p1, p2);
    auraGrp.visible = false;
    torso.add(auraGrp);
    extra.astdBackAura = auraGrp;
    extra.flameMat = flameMat;

    // 5. REAL ROBLOX STUDIO ASTA MATERIALS (ALL flipY = false PNGs, crisp alpha face decals with ZERO white halo!)
    const at = this.getAstaTextures();

    const makeFaceDecalMat = (map, opts = {}) => new THREE.MeshBasicMaterial({
      color: opts.color !== undefined ? opts.color : 0xffffff,
      map,
      transparent: true,
      alphaTest: opts.alphaTest !== undefined ? opts.alphaTest : 0.05,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: opts.polyOffset || -2
    });

    const f1Mats = {
      AstaHeadSkin: new THREE.MeshStandardMaterial({ color: 0xf4c7a1, roughness: 0.62, metalness: 0.02, envMapIntensity: 0.35 }),
      AstaFaceEyes: makeFaceDecalMat(at.f1Eyes, { alphaTest: 0.05, polyOffset: -2 }),
      AstaFaceMouth: makeFaceDecalMat(at.f1Mouth, { alphaTest: 0.05, polyOffset: -3 }),
      AstaLogo: new THREE.MeshStandardMaterial({
        color: 0xffffff, map: at.f1Logo, transparent: true, alphaTest: 0.08,
        roughness: 0.32, metalness: 0.45, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2
      }),
      AstaHairAsh: new THREE.MeshStandardMaterial({ color: 0xb9bcb2, roughness: 0.50, metalness: 0.06, envMapIntensity: 0.55, side: THREE.DoubleSide }),
      AstaHeadband: new THREE.MeshStandardMaterial({ color: 0x111218, roughness: 0.58, metalness: 0.08, side: THREE.DoubleSide }),
      AstaRedCloth: new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.62, metalness: 0.05, side: THREE.DoubleSide }),
      AstaBody: new THREE.MeshStandardMaterial({ color: 0xffffff, map: at.f1Body, roughness: 0.56, metalness: 0.05, envMapIntensity: 0.45 }),
      AstaGoldTrim: new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.24, metalness: 0.84, envMapIntensity: 1.15, side: THREE.DoubleSide }),
      AstaBlackCloth: new THREE.MeshStandardMaterial({ color: 0x111218, roughness: 0.62, metalness: 0.08, side: THREE.DoubleSide }),
      AstaBeltLeather: new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.58, metalness: 0.12, side: THREE.DoubleSide })
    };

    const f2Mats = {
      AstaHeadSkin: new THREE.MeshStandardMaterial({ color: 0xf4c7a1, roughness: 0.62, metalness: 0.02, envMapIntensity: 0.35 }),
      AstaFaceEyes: new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: at.f2Eyes,
        emissive: new THREE.Color(0xff2a3c),
        emissiveMap: at.f2EyesEmissive,
        emissiveIntensity: 1.85,
        transparent: true,
        alphaTest: 0.05,
        depthWrite: false,
        roughness: 0.4,
        metalness: 0.0,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -2
      }),
      AstaFaceSideR: new THREE.MeshStandardMaterial({
        color: 0x060508, emissive: 0x3b070c, emissiveIntensity: 0.25,
        roughness: 0.32, metalness: 0.22, depthWrite: false, transparent: true, opacity: 0.96,
        side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1
      }),
      AstaFaceSideL: makeFaceDecalMat(at.f2SideL, { alphaTest: 0.05, polyOffset: -1 }),
      AstaDevilHorn: new THREE.MeshPhysicalMaterial({
        color: 0x0b0a10, emissive: 0x991b1b, emissiveIntensity: 0.34,
        roughness: 0.22, metalness: 0.32, clearcoat: 0.55, clearcoatRoughness: 0.22, side: THREE.DoubleSide
      }),
      AstaHairAsh: new THREE.MeshStandardMaterial({ color: 0xb9bcb2, roughness: 0.50, metalness: 0.06, envMapIntensity: 0.55, side: THREE.DoubleSide }),
      AstaHairBlack: new THREE.MeshPhysicalMaterial({
        color: 0x09080e, emissive: 0x7f1d1d, emissiveIntensity: 0.24,
        roughness: 0.26, metalness: 0.24, clearcoat: 0.48, clearcoatRoughness: 0.26, side: THREE.DoubleSide
      }),
      AstaHeadband: new THREE.MeshStandardMaterial({ color: 0x0e0f15, roughness: 0.56, metalness: 0.08, side: THREE.DoubleSide }),
      AstaLogo: new THREE.MeshStandardMaterial({
        color: 0xffffff, map: at.f2Logo, transparent: true, alphaTest: 0.08,
        roughness: 0.32, metalness: 0.45, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2
      }),
      AstaRedCloth: new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.62, metalness: 0.05, side: THREE.DoubleSide }),
      AstaBody: new THREE.MeshStandardMaterial({ color: 0xffffff, map: at.f2Body, roughness: 0.52, metalness: 0.08, envMapIntensity: 0.50 }),
      AstaGoldTrim: new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.24, metalness: 0.84, envMapIntensity: 1.15, side: THREE.DoubleSide }),
      AstaBlackCloth: new THREE.MeshStandardMaterial({ color: 0x0d0e14, roughness: 0.60, metalness: 0.10, side: THREE.DoubleSide }),
      AstaBeltLeather: new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.58, metalness: 0.12, side: THREE.DoubleSide }),
      AstaDevilWing: new THREE.MeshPhysicalMaterial({
        color: 0x09080e, emissive: 0x7f1d1d, emissiveIntensity: 0.30,
        roughness: 0.26, metalness: 0.28, clearcoat: 0.52, clearcoatRoughness: 0.24, side: THREE.DoubleSide
      })
    };

    const swordBladeMat = new THREE.MeshPhysicalMaterial({
      color: 0x1e2028,
      emissive: 0x1a0406,
      emissiveIntensity: 0.04,
      roughness: 0.34,
      metalness: 0.82,
      clearcoat: 0.32,
      clearcoatRoughness: 0.28,
      envMapIntensity: 1.05,
      side: THREE.DoubleSide
    });
    const swordHiltMat = new THREE.MeshStandardMaterial({
      color: 0x12141a,
      roughness: 0.46,
      metalness: 0.56,
      envMapIntensity: 0.85,
      side: THREE.DoubleSide
    });
    extra.astaSwordBladeMat = swordBladeMat;

    const bindAstaPart = (obj, matMap, opts = {}) => {
      if (!obj) return;
      obj.traverse((ch) => {
        if (!ch.isMesh || !ch.material) return;
        const mapOne = (m) => {
          const nm = (m && m.name) ? m.name : '';
          return matMap[nm] || m;
        };
        if (Array.isArray(ch.material)) {
          ch.material = ch.material.map(mapOne);
        } else {
          const nm = ch.material.name || '';
          ch.material = mapOne(ch.material);
          if (nm === 'AstaFaceEyes' || nm === 'AstaFaceSideL' || nm === 'AstaFaceSideR') {
            ch.renderOrder = 3;
            ch.castShadow = false;
          } else if (nm === 'AstaFaceMouth') {
            ch.renderOrder = 4;
            ch.castShadow = false;
          } else {
            ch.castShadow = true;
            ch.receiveShadow = true;
          }
        }
      });
    };

    // 6. ASYNC LOAD ALL 16 REAL BINARY .GLB PARTS FOR ASTA (Form 0, Form 1, Wings, Tail & Demon-Slayer Sword!)
    const f1Dir = 'assets/models/asta/form1/';
    const f2Dir = 'assets/models/asta/form2/';
    const f1LoadPromise = Promise.all([
      this.loadGlbPart(f1Dir + 'asta_f1_head.glb'),
      this.loadGlbPart(f1Dir + 'asta_f1_torso.glb'),
      this.loadGlbPart(f1Dir + 'asta_f1_larm.glb'),
      this.loadGlbPart(f1Dir + 'asta_f1_rarm.glb'),
      this.loadGlbPart(f1Dir + 'asta_f1_lleg.glb'),
      this.loadGlbPart(f1Dir + 'asta_f1_rleg.glb'),
      this.loadGlbPart('assets/models/asta/weapon/asta_sword_w1.glb')
    ]).then(([f1Head, f1Torso, f1LArm, f1RArm, f1LLeg, f1RLeg, sword]) => {
      if (f1Head) { bindAstaPart(f1Head, f1Mats, { isHead: true }); head.add(f1Head); extra.astaObjRefs.f1Head = f1Head; }
      if (f1Torso) { bindAstaPart(f1Torso, f1Mats); torso.add(f1Torso); extra.astaObjRefs.f1Torso = f1Torso; }
      if (f1LArm) { bindAstaPart(f1LArm, f1Mats); lArm.add(f1LArm); extra.astaObjRefs.f1LArm = f1LArm; }
      if (f1RArm) { bindAstaPart(f1RArm, f1Mats); rArm.add(f1RArm); extra.astaObjRefs.f1RArm = f1RArm; }
      if (f1LLeg) { bindAstaPart(f1LLeg, f1Mats); lLeg.add(f1LLeg); extra.astaObjRefs.f1LLeg = f1LLeg; }
      if (f1RLeg) { bindAstaPart(f1RLeg, f1Mats); rLeg.add(f1RLeg); extra.astaObjRefs.f1RLeg = f1RLeg; }
      if (sword) {
        bindAstaPart(sword, { AstaSwordBlade: swordBladeMat, AstaSwordHilt: swordHiltMat });
        swordPivot.add(sword);
        extra.astaObjRefs.sword = sword;
      }
      this.syncAstaObjVisibility(extra, extra.astaFormIndex || 0);
      if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
        window.dispatchEvent(new CustomEvent('anime-assets-ready', { detail: { charId: 'asta' } }));
      }
    });

    const f2LoadPromise = Promise.all([
      this.loadGlbPart(f2Dir + 'asta_f2_head.glb'),
      this.loadGlbPart(f2Dir + 'asta_f2_torso.glb'),
      this.loadGlbPart(f2Dir + 'asta_f2_larm.glb'),
      this.loadGlbPart(f2Dir + 'asta_f2_rarm.glb'),
      this.loadGlbPart(f2Dir + 'asta_f2_lleg.glb'),
      this.loadGlbPart(f2Dir + 'asta_f2_rleg.glb'),
      this.loadGlbPart(f2Dir + 'asta_f2_wing_big.glb'),
      this.loadGlbPart(f2Dir + 'asta_f2_wing_mini.glb'),
      this.loadGlbPart(f2Dir + 'asta_f2_tail.glb')
    ]).then(([f2Head, f2Torso, f2LArm, f2RArm, f2LLeg, f2RLeg, wingBig, wingMini, devilTail]) => {
      if (f2Head) { bindAstaPart(f2Head, f2Mats, { isHead: true }); head.add(f2Head); extra.astaObjRefs.f2Head = f2Head; }
      if (f2Torso) { bindAstaPart(f2Torso, f2Mats); torso.add(f2Torso); extra.astaObjRefs.f2Torso = f2Torso; }
      if (f2LArm) { bindAstaPart(f2LArm, f2Mats); lArm.add(f2LArm); extra.astaObjRefs.f2LArm = f2LArm; }
      if (f2RArm) { bindAstaPart(f2RArm, f2Mats); rArm.add(f2RArm); extra.astaObjRefs.f2RArm = f2RArm; }
      if (f2LLeg) { bindAstaPart(f2LLeg, f2Mats); lLeg.add(f2LLeg); extra.astaObjRefs.f2LLeg = f2LLeg; }
      if (f2RLeg) { bindAstaPart(f2RLeg, f2Mats); rLeg.add(f2RLeg); extra.astaObjRefs.f2RLeg = f2RLeg; }
      if (wingBig) { bindAstaPart(wingBig, f2Mats); bigWingPivot.add(wingBig); extra.astaObjRefs.wingBig = wingBig; }
      if (wingMini) { bindAstaPart(wingMini, f2Mats); miniWingPivot.add(wingMini); extra.astaObjRefs.wingMini = wingMini; }
      if (devilTail) { bindAstaPart(devilTail, f2Mats); tailPivot.add(devilTail); extra.astaObjRefs.devilTail = devilTail; }
      this.syncAstaObjVisibility(extra, extra.astaFormIndex || 0);
      if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
        window.dispatchEvent(new CustomEvent('anime-assets-ready', { detail: { charId: 'asta', form: 1 } }));
      }
    });

    this.pendingAssetPromises.push(f1LoadPromise, f2LoadPromise);
  }

  // =========================================================================
  // 5D. LEVI ACKERMAN — ATTACK ON TITAN (TRUE ANIME PROPORTIONS + 1:1 FACE)
  // =========================================================================
  loadLeviAssets() {
    if (this.leviFaceLoadPromise) return this.leviFaceLoadPromise;
    const baseDir = 'assets/textures/levi/';
    const loadImg = (url) => new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = url;
    });

    this.leviFaceLoadPromise = Promise.all([
      loadImg(baseDir + 'face_idle.png'),
      loadImg(baseDir + 'face_attack.png'),
      loadImg(baseDir + 'face_hurt.png'),
      loadImg(baseDir + 'wings_emblem.png')
    ]).then(([idle, atk, hurt, wings]) => {
      if (idle) this.leviFaceImages.idle = idle;
      if (atk) this.leviFaceImages.attack = atk;
      if (hurt) this.leviFaceImages.hurt = hurt;
      if (idle || atk || hurt) this.leviFaceImagesReady = true;

      if (wings) {
        const wTex = new THREE.Texture(wings);
        this.setSRGB(wTex);
        wTex.minFilter = THREE.LinearMipmapLinearFilter;
        wTex.magFilter = THREE.LinearFilter;
        wTex.anisotropy = 8;
        wTex.needsUpdate = true;
        this.leviWingsTex = wTex;
      }

      // Clear procedural fallback face entries so crisp PNG decals bind immediately
      Object.keys(this.faceCache).forEach((k) => {
        if (k.startsWith('levi_')) delete this.faceCache[k];
      });

      this.liveLeviVisuals.forEach((ex) => {
        if (ex.leviWingsMesh && this.leviWingsTex) {
          ex.leviWingsMesh.material.map = this.leviWingsTex;
          ex.leviWingsMesh.material.needsUpdate = true;
          ex.leviWingsMesh.visible = true;
        }
        if (ex.faceDecalMesh && ex.faceDecalMesh.material && this.leviFaceImages.idle) {
          const entry = this.createLeviFaceOverlay(ex.leviFormIndex || 0, 'idle');
          ex.faceDecalMesh.material.map = entry.map;
          ex.faceDecalMesh.material.needsUpdate = true;
        }
      });

      window.dispatchEvent(new CustomEvent('anime-assets-ready', { detail: { charId: 'levi' } }));
      return true;
    });
    this.pendingAssetPromises.push(this.leviFaceLoadPromise);
    return this.leviFaceLoadPromise;
  }

  createLeviFaceOverlay(formIndex = 0, state = 'idle') {
    const key = (state === 'attack') ? 'attack' : ((state === 'hurt') ? 'hurt' : 'idle');
    const img = this.leviFaceImages && (this.leviFaceImages[key] || this.leviFaceImages.idle);
    if (img && img.complete && img.naturalWidth > 0) {
      const tex = new THREE.Texture(img);
      this.setSRGB(tex);
      tex.minFilter = THREE.LinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.anisotropy = 8;
      tex.wrapS = THREE.ClampToEdgeWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.needsUpdate = true;
      return { map: tex, emissiveMap: null, emissiveIntensity: 0 };
    }

    // Crisp transparent instant fallback (matching exact 1:1 coordinate layout while PNG decodes)
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 512;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 512, 512);
    ctx.strokeStyle = '#18181b';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    // Narrow deadpan steel-grey eyes
    const drawEye = (cx, dir) => {
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.moveTo(cx - 56, 224);
      ctx.quadraticCurveTo(cx, 212, cx + 56, 226);
      ctx.quadraticCurveTo(cx, 246, cx - 56, 224);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#7c8d9e';
      ctx.beginPath();
      ctx.arc(cx, 226, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#111827';
      ctx.beginPath();
      ctx.arc(cx, 226, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(cx - 4, 222, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(cx - 60, 220);
      ctx.quadraticCurveTo(cx, 206, cx + 60, 222);
      ctx.stroke();
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(cx - 52, 236);
      ctx.quadraticCurveTo(cx, 246, cx + 52, 236);
      ctx.stroke();
      // Sharp furrowed brow
      ctx.fillStyle = '#18181b';
      ctx.beginPath();
      ctx.moveTo(cx - dir * 68, 198);
      ctx.lineTo(cx + dir * 56, 206);
      ctx.lineTo(cx + dir * 56, 213);
      ctx.lineTo(cx - dir * 68, 202);
      ctx.closePath();
      ctx.fill();
    };
    drawEye(172, 1);
    drawEye(340, -1);
    // Subtle nose & stoic frown mouth
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(246, 332);
    ctx.quadraticCurveTo(256, 338, 266, 332);
    ctx.stroke();
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(218, 382);
    ctx.quadraticCurveTo(256, 376, 294, 382);
    ctx.stroke();

    const tex = new THREE.CanvasTexture(c);
    this.setSRGB(tex);
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    return { map: tex, emissiveMap: null, emissiveIntensity: 0 };
  }

  getLeviTextures() {
    if (this.leviTexCache) return this.leviTexCache;

    // 1. Tactical Anti-Personnel Uniform Torso Texture (matte charcoal, silver center zipper, brown chest straps)
    const tc = document.createElement('canvas');
    tc.width = 512; tc.height = 512;
    const t = tc.getContext('2d');
    t.fillStyle = '#1f2126';
    t.fillRect(0, 0, 512, 512);
    // Subtle diagonal fabric seam shadows
    t.strokeStyle = 'rgba(255,255,255,0.06)';
    t.lineWidth = 2;
    for (let i = 0; i < 512; i += 16) {
      t.beginPath(); t.moveTo(i, 0); t.lineTo(i, 512); t.stroke();
    }
    // Side tactical rib panels (slightly darker)
    t.fillStyle = '#16181c';
    t.fillRect(0, 120, 74, 340);
    t.fillRect(438, 120, 74, 340);
    // White-silver vertical center zipper seam on front (u ~ 0.5 -> x=256)
    t.fillStyle = '#cbd5e1';
    t.fillRect(253, 0, 6, 512);
    t.fillStyle = '#0f1115';
    t.fillRect(255, 0, 2, 512);
    // Chest brown leather harness strap & silver center buckle
    t.fillStyle = '#4c382c';
    t.fillRect(100, 140, 312, 32);
    t.strokeStyle = '#241913';
    t.lineWidth = 4;
    t.strokeRect(100, 140, 312, 32);
    t.fillStyle = '#b4bac2';
    t.fillRect(232, 134, 48, 44);
    t.fillStyle = '#1f2126';
    t.fillRect(241, 143, 30, 26);
    // Angled shoulder-to-waist brown harness straps
    t.strokeStyle = '#4c382c';
    t.lineWidth = 24;
    t.beginPath();
    t.moveTo(118, 0); t.lineTo(186, 512);
    t.moveTo(394, 0); t.lineTo(326, 512);
    t.stroke();
    const torsoTex = new THREE.CanvasTexture(tc);
    this.setSRGB(torsoTex);
    torsoTex.anisotropy = 8;

    // 2. Tactical Pants & Boots Texture (charcoal legs, crisp silver/white X-straps on thigh & shin, black boots)
    const lc = document.createElement('canvas');
    lc.width = 512; lc.height = 512;
    const l = lc.getContext('2d');
    l.fillStyle = '#1d1f24';
    l.fillRect(0, 0, 512, 340);
    l.fillStyle = '#141518';
    l.fillRect(0, 340, 512, 172); // matte black shin boots
    // Crisp horizontal upper-thigh silver-grey buckle straps
    const drawStrap = (y, h) => {
      l.fillStyle = '#b3b8c0';
      l.fillRect(0, y, 512, h);
      l.fillStyle = '#6f757e';
      l.fillRect(0, y + h - 4, 512, 4);
    };
    drawStrap(44, 18);
    drawStrap(86, 18);
    // Iconic X-harness thigh straps (front centered at x=256)
    l.strokeStyle = '#cfd4dc';
    l.lineWidth = 14;
    l.beginPath();
    l.moveTo(150, 108); l.lineTo(362, 238);
    l.moveTo(362, 108); l.lineTo(150, 238);
    l.stroke();
    // Subtle dark leather trim line under X
    l.strokeStyle = '#33363e';
    l.lineWidth = 3;
    l.beginPath();
    l.moveTo(150, 108); l.lineTo(362, 238);
    l.moveTo(362, 108); l.lineTo(150, 238);
    l.stroke();
    // Shin boot X-straps (front)
    l.strokeStyle = '#c4cad2';
    l.lineWidth = 12;
    l.beginPath();
    l.moveTo(158, 300); l.lineTo(354, 466);
    l.moveTo(354, 300); l.lineTo(158, 466);
    l.stroke();
    // Boot ankle metallic band
    drawStrap(466, 16);
    const legTex = new THREE.CanvasTexture(lc);
    this.setSRGB(legTex);
    legTex.anisotropy = 8;

    // 3. ODM Ribbed Scabbard Texture (gunmetal taupe + 6 dark parallel blade slots)
    const sc = document.createElement('canvas');
    sc.width = 256; sc.height = 512;
    const s = sc.getContext('2d');
    s.fillStyle = '#9b9589';
    s.fillRect(0, 0, 256, 512);
    // Darker recessed top collar & bottom cap
    s.fillStyle = '#6c685f';
    s.fillRect(0, 0, 256, 44);
    s.fillRect(0, 468, 256, 44);
    // 6 parallel blade slot channels
    for (let k = 0; k < 6; k++) {
      const rx = 20 + k * 38;
      s.fillStyle = '#383632';
      s.fillRect(rx, 48, 12, 412);
      s.fillStyle = '#b9b3a8';
      s.fillRect(rx + 12, 48, 18, 412);
    }
    // Cross rivet bands
    s.fillStyle = '#79746b';
    s.fillRect(0, 152, 256, 18);
    s.fillRect(0, 344, 256, 18);
    const scabbardTex = new THREE.CanvasTexture(sc);
    this.setSRGB(scabbardTex);
    scabbardTex.anisotropy = 8;

    this.leviTexCache = { torsoTex, legTex, scabbardTex };
    return this.leviTexCache;
  }

  // Sculpted smooth anime head contour matching front & side insets of model_Levi.webp
  evalLeviHeadContour(y) {
    // [y, halfWidth, frontZ, backZ]
    const table = [
      [0.04, 0.030, 0.132, 0.040],
      [0.08, 0.092, 0.156, -0.005],
      [0.14, 0.146, 0.172, -0.072],
      [0.21, 0.176, 0.178, -0.142],
      [0.28, 0.184, 0.175, -0.186],
      [0.36, 0.180, 0.162, -0.200],
      [0.44, 0.144, 0.128, -0.168],
      [0.50, 0.045, 0.045, -0.055]
    ];
    if (y <= table[0][0]) return table[0].slice(1);
    if (y >= table[table.length - 1][0]) return table[table.length - 1].slice(1);
    for (let i = 0; i < table.length - 1; i++) {
      const a = table[i], b = table[i + 1];
      if (y >= a[0] && y <= b[0]) {
        const t = (y - a[0]) / (b[0] - a[0]);
        return [
          a[1] + (b[1] - a[1]) * t,
          a[2] + (b[2] - a[2]) * t,
          a[3] + (b[3] - a[3]) * t
        ];
      }
    }
    return table[3].slice(1);
  }

  buildLeviHeadMesh(headSkinMat) {
    const ySegs = 20, rSegs = 32;
    const positions = [], uvs = [], indices = [];
    for (let j = 0; j <= ySegs; j++) {
      const y = 0.04 + (j / ySegs) * 0.46;
      const [hw, fZ, bZ] = this.evalLeviHeadContour(y);
      for (let k = 0; k <= rSegs; k++) {
        const th = (k / rSegs) * Math.PI * 2;
        const sx = Math.sin(th), cz = Math.cos(th);
        // Slightly flatter cheek plane in front so anime face decal rests cleanly with 0% bulging
        const zCurve = cz >= 0 ? Math.pow(cz, 0.72) * fZ : -Math.pow(-cz, 0.92) * (-bZ);
        positions.push(sx * hw, y, zCurve);
        uvs.push(k / rSegs, j / ySegs);
      }
    }
    for (let j = 0; j < ySegs; j++) {
      for (let k = 0; k < rSegs; k++) {
        const a = j * (rSegs + 1) + k;
        const b = a + 1;
        const c = a + (rSegs + 1);
        const d = c + 1;
        // Outward CCW winding (+X x +Y = +Z at theta=0)
        indices.push(a, b, d, a, d, c);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const headMesh = new THREE.Mesh(geo, headSkinMat);
    headMesh.castShadow = true;
    headMesh.receiveShadow = true;
    return headMesh;
  }

  // Exact 1:1 planar-UV face shell hugging the sculpted front face (0.00% distortion!)
  buildLeviFaceDecalMesh(mat) {
    const segs = 16;
    const S = 0.36;      // strictly 1:1 square matching enhanced 512x512 face_*.png!
    const y0 = 0.03;     // aligns brows ~0.30, eyes ~0.24, nose ~0.17, mouth ~0.125
    const x0 = -S * 0.5;
    const positions = [], uvs = [], indices = [];
    for (let j = 0; j <= segs; j++) {
      const v = j / segs;
      const y = y0 + v * S;
      const [hw, fZ] = this.evalLeviHeadContour(Math.max(0.05, Math.min(0.46, y)));
      for (let i = 0; i <= segs; i++) {
        const u = i / segs;
        const x = x0 + u * S;
        const r = Math.min(0.98, Math.abs(x) / Math.max(0.02, hw));
        const cz = Math.sqrt(Math.max(0, 1 - r * r));
        const z = Math.pow(cz, 0.72) * fZ + 0.010;
        positions.push(x, y, z);
        uvs.push(u, v);
      }
    }
    for (let j = 0; j < segs; j++) {
      for (let i = 0; i < segs; i++) {
        const a = j * (segs + 1) + i;
        const b = a + 1;
        const c = a + (segs + 1);
        const d = c + 1;
        indices.push(a, b, d, a, d, c);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, mat);
    mesh.renderOrder = 3;
    return mesh;
  }

  // Smooth tapered curved anime hair strand ribbon (zero boxy wedges!)
  createHairRibbon(pts, wStart, wEnd, thick, mat) {
    const curve = new THREE.CatmullRomCurve3(pts);
    const segs = 12;
    const positions = [], indices = [];
    const upRef = new THREE.Vector3(0, 0, 1);
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const p = curve.getPoint(t);
      const tan = curve.getTangent(t).normalize();
      let right = new THREE.Vector3().crossVectors(tan, upRef);
      if (right.lengthSq() < 0.01) right = new THREE.Vector3(1, 0, 0);
      right.normalize();
      const norm = new THREE.Vector3().crossVectors(right, tan).normalize();
      const w = wStart * (1 - t) + wEnd * t;
      const th = thick * (1 - t * 0.72);
      // 4-point diamond/elliptical blade cross-section for crisp anime strand shading
      const ring = [
        p.clone().addScaledVector(right, -w),
        p.clone().addScaledVector(norm, th),
        p.clone().addScaledVector(right, w),
        p.clone().addScaledVector(norm, -th * 0.5)
      ];
      ring.forEach((v) => positions.push(v.x, v.y, v.z));
    }
    for (let i = 0; i < segs; i++) {
      for (let k = 0; k < 4; k++) {
        const kn = (k + 1) % 4;
        const a = i * 4 + k, b = i * 4 + kn, c = (i + 1) * 4 + k, d = (i + 1) * 4 + kn;
        indices.push(a, c, d, a, d, b);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = true;
    return m;
  }

  dressLeviAnime(torso, head, lArm, rArm, lLeg, rLeg, extra, root, rigRoot) {
    this.loadLeviAssets();
    const tex = this.getLeviTextures();
    extra.leviFormIndex = 0;
    extra.leviBladeAuras = [];
    extra.leviSteamRings = [];
    extra.leviSpinTimer = 0;

    // 1. TRUE ANIME PROPORTIONS (~6.35 heads tall, 2.55 world units at rigRoot scale 0.84, soles flush at y=0!)
    const hips = torso.parent;
    if (hips) hips.position.y = 1.54;
    head.position.set(0, 0.98, 0);
    lArm.position.set(-0.34, 0.85, 0);   // Character's RIGHT arm (-X, tucked cleanly into shoulder socket)
    rArm.position.set(0.34, 0.85, 0);    // Character's LEFT arm (+X)
    lLeg.position.set(-0.165, 0.0, 0);
    rLeg.position.set(0.165, 0.0, 0);

    // 2. CALIBRATED MATERIALS (sampled directly from model_Levi.webp, tuned for ACES + Bloom!)
    const skinMat = new THREE.MeshStandardMaterial({
      color: 0xcfb093,
      emissive: 0x000000,
      emissiveIntensity: 0.0,
      roughness: 0.96,
      metalness: 0.0
    });
    const hairMat = new THREE.MeshStandardMaterial({ color: 0x15161a, roughness: 0.86, metalness: 0.02 });
    const undercutMat = new THREE.MeshStandardMaterial({ color: 0x26282e, roughness: 0.94, metalness: 0.0 });
    const uniformMat = new THREE.MeshStandardMaterial({ map: tex.torsoTex, color: 0xffffff, roughness: 0.72, metalness: 0.10 });
    const clothBlackMat = new THREE.MeshStandardMaterial({ color: 0x1f2126, roughness: 0.78, metalness: 0.08 });
    const bootMat = new THREE.MeshStandardMaterial({ color: 0x16171a, roughness: 0.56, metalness: 0.18 });
    const legMat = new THREE.MeshStandardMaterial({ map: tex.legTex, color: 0xffffff, roughness: 0.68, metalness: 0.12 });
    const capeMat = new THREE.MeshStandardMaterial({ color: 0x3a523e, roughness: 0.88, metalness: 0.02, side: THREE.DoubleSide });
    const capeInnerMat = new THREE.MeshStandardMaterial({ color: 0x263729, roughness: 0.92, metalness: 0.02, side: THREE.DoubleSide });
    const strapMat = new THREE.MeshStandardMaterial({ color: 0x4b372b, roughness: 0.74, metalness: 0.08 });
    const silverMat = new THREE.MeshStandardMaterial({ color: 0xc2c8d0, roughness: 0.30, metalness: 0.82 });
    const scabbardMat = new THREE.MeshStandardMaterial({ map: tex.scabbardTex, color: 0xffffff, roughness: 0.42, metalness: 0.64 });
    const gasMat = new THREE.MeshStandardMaterial({ color: 0x8d8980, roughness: 0.36, metalness: 0.72 });
    const gripMat = new THREE.MeshStandardMaterial({ color: 0x4f4338, roughness: 0.54, metalness: 0.55 });
    const bladeMat = new THREE.MeshStandardMaterial({ color: 0xdbe2ea, emissive: 0x1e293b, emissiveIntensity: 0.18, roughness: 0.18, metalness: 0.92 });
    const bladeAuraMat = new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false
    });

    // 3. HEAD: SCULPTED ANIME FACE + 0%-DISTORTION PLANAR FACE DECAL + EARS + UNDERCUT HAIR
    const headMesh = this.buildLeviHeadMesh(skinMat);
    head.add(headMesh);
    extra.r6HeadMesh = headMesh;

    const initialFace = this.createLeviFaceOverlay(0, 'idle');
    const faceMat = new THREE.MeshBasicMaterial({
      map: initialFace.map,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      side: THREE.FrontSide
    });
    const faceDecal = this.buildLeviFaceDecalMesh(faceMat);
    head.add(faceDecal);
    extra.faceDecalMesh = faceDecal;

    // Ears (left & right matching head_inset.png)
    [-1, 1].forEach((side) => {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.048, 12, 10), skinMat);
      ear.scale.set(0.55, 1.35, 0.85);
      ear.position.set(side * 0.174, 0.215, -0.025);
      ear.rotation.z = side * -0.18;
      ear.rotation.y = side * -0.25;
      head.add(ear);
    });

    // Smooth Anime Neck descending cleanly into high black turtle-neck collar
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.080, 0.094, 0.20, 16), skinMat);
    neck.position.set(0, 0.0, -0.01);
    head.add(neck);

    // Undercut shaved nape & lower sides — STRICTLY behind ears (phi 0.90π..2.10π), overlapping high into backHair (ZERO skin gap!)
    const undercut = new THREE.Mesh(
      new THREE.SphereGeometry(0.194, 28, 18, Math.PI * 0.90, Math.PI * 1.20, Math.PI * 0.26, Math.PI * 0.58),
      undercutMat
    );
    undercut.scale.set(1.01, 1.06, 1.07);
    undercut.position.set(0, 0.295, -0.022);
    head.add(undercut);
    const napeShave = new THREE.Mesh(new THREE.CylinderGeometry(0.156, 0.102, 0.22, 18), undercutMat);
    napeShave.position.set(0, 0.195, -0.092);
    napeShave.rotation.x = 0.22;
    head.add(napeShave);

    // Upper Raven-Black Hair Crown Dome (rounded full silhouette above forehead: theta 0..0.34π -> y >= 0.405!)
    const crownDome = new THREE.Mesh(
      new THREE.SphereGeometry(0.218, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.34),
      hairMat
    );
    crownDome.scale.set(1.05, 0.94, 1.10);
    crownDome.position.set(0, 0.312, -0.020);
    crownDome.castShadow = true;
    head.add(crownDome);
    extra.hairMeshes.push(crownDome);

    // Side & Back Hair Overhang Shell (phi 0.84π..2.16π, overlaps undercut deeply — ZERO skin crescent gap!)
    const backHair = new THREE.Mesh(
      new THREE.SphereGeometry(0.218, 28, 18, Math.PI * 0.84, Math.PI * 1.32, Math.PI * 0.18, Math.PI * 0.48),
      hairMat
    );
    backHair.scale.set(1.05, 1.06, 1.09);
    backHair.position.set(0, 0.305, -0.022);
    backHair.castShadow = true;
    head.add(backHair);

    // Rounded upper forehead parted volume lobes (matches lush rounded top of head_inset.png, stops above brows!)
    [-1, 1].forEach((s) => {
      const topSideCap = new THREE.Mesh(
        new THREE.SphereGeometry(0.145, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.54),
        hairMat
      );
      topSideCap.scale.set(1.04, 0.78, 1.04);
      topSideCap.position.set(s * 0.095, 0.398, 0.062);
      topSideCap.rotation.z = s * -0.26;
      head.add(topSideCap);
    });

    // Signature Center-Parted Front Curtains (lush straight sleek locks framing temples & upper forehead, NEVER blocking eyes!)
    [-1, 1].forEach((s) => {
      // Main lush outer curtain framing cheekbones down past ear level
      head.add(this.createHairRibbon([
        new THREE.Vector3(s * 0.016, 0.494, 0.055),
        new THREE.Vector3(s * 0.106, 0.452, 0.148),
        new THREE.Vector3(s * 0.176, 0.368, 0.146),
        new THREE.Vector3(s * 0.204, 0.278, 0.102),
        new THREE.Vector3(s * 0.190, 0.195, 0.056)
      ], 0.052, 0.010, 0.026, hairMat));
      // Secondary outer volume lock behind main curtain
      head.add(this.createHairRibbon([
        new THREE.Vector3(s * 0.026, 0.490, 0.008),
        new THREE.Vector3(s * 0.136, 0.438, 0.100),
        new THREE.Vector3(s * 0.212, 0.348, 0.082),
        new THREE.Vector3(s * 0.228, 0.262, 0.040),
        new THREE.Vector3(s * 0.210, 0.190, 0.006)
      ], 0.054, 0.012, 0.028, hairMat));
      // Forehead side curtain sweeping cleanly above outer eyebrow tail (y >= 0.312!)
      head.add(this.createHairRibbon([
        new THREE.Vector3(s * 0.014, 0.494, 0.082),
        new THREE.Vector3(s * 0.072, 0.436, 0.168),
        new THREE.Vector3(s * 0.128, 0.370, 0.168),
        new THREE.Vector3(s * 0.146, 0.308, 0.152)
      ], 0.036, 0.006, 0.018, hairMat));
      // Iconic center-part hanging wispy strand framing forehead center V-gap (stops cleanly at y=0.318!)
      head.add(this.createHairRibbon([
        new THREE.Vector3(s * 0.006, 0.492, 0.088),
        new THREE.Vector3(s * 0.032, 0.432, 0.175),
        new THREE.Vector3(s * 0.058, 0.368, 0.178),
        new THREE.Vector3(s * 0.068, 0.318, 0.170)
      ], 0.024, 0.005, 0.014, hairMat));
      // Rear-side undercut overhang locks (sealing side temple down over undercut!)
      head.add(this.createHairRibbon([
        new THREE.Vector3(s * 0.135, 0.445, -0.05),
        new THREE.Vector3(s * 0.218, 0.34, -0.05),
        new THREE.Vector3(s * 0.210, 0.225, -0.08)
      ], 0.064, 0.016, 0.030, hairMat));
    });
    // Back tapered overhang fringe
    [-0.14, -0.07, 0.0, 0.07, 0.14].forEach((bx) => {
      head.add(this.createHairRibbon([
        new THREE.Vector3(bx, 0.46, -0.095),
        new THREE.Vector3(bx * 1.12, 0.33, -0.228),
        new THREE.Vector3(bx * 1.04, 0.205, -0.210)
      ], 0.056, 0.016, 0.026, hairMat));
    });

    // 4. SLEEK ANIME TORSO (Athletic V-taper + high turtle-neck collar + brown harness + waist sash)
    const torsoPts = [
      new THREE.Vector2(0.01, -0.04),
      new THREE.Vector2(0.245, 0.02),
      new THREE.Vector2(0.225, 0.18),
      new THREE.Vector2(0.218, 0.32),   // slim athletic waist
      new THREE.Vector2(0.265, 0.56),   // ribcage flare
      new THREE.Vector2(0.305, 0.78),   // athletic chest/shoulders
      new THREE.Vector2(0.180, 0.88),
      new THREE.Vector2(0.095, 0.90)
    ];
    const torsoGeo = new THREE.LatheGeometry(torsoPts, 24);
    torsoGeo.rotateY(Math.PI); // align canvas u=0.5 zipper & buckle cleanly to +Z front!
    torsoGeo.scale(1.06, 1.0, 0.62);
    const torsoMesh = new THREE.Mesh(torsoGeo, uniformMat);
    torsoMesh.castShadow = true;
    torsoMesh.receiveShadow = true;
    torso.add(torsoMesh);
    extra.r6TorsoMesh = torsoMesh;

    // High black turtle-neck collar with white center zipper line
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.112, 0.132, 0.16, 20), clothBlackMat);
    collar.position.set(0, 0.91, -0.005);
    torso.add(collar);
    const collarZip = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.155, 0.02), silverMat);
    collarZip.position.set(0, 0.91, 0.118);
    torso.add(collarZip);

    // Waist Leather Belt + Metallic Silver Buckle
    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.258, 0.268, 0.085, 22), strapMat);
    belt.scale.set(1.08, 1.0, 0.68);
    belt.position.set(0, 0.17, 0);
    torso.add(belt);
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.096, 0.036), silverMat);
    buckle.position.set(0, 0.17, 0.185);
    torso.add(buckle);
    const buckleIn = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.056, 0.042), strapMat);
    buckleIn.position.set(0, 0.17, 0.186);
    torso.add(buckleIn);

    // Crossed Dark Brown Waist Sash / Flaps around Hips (exact front_body.png silhouette!)
    [-1, 1].forEach((side) => {
      const sash = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.22, 0.045), strapMat);
      sash.position.set(side * 0.11, 0.04, 0.155);
      sash.rotation.z = side * 0.30;
      sash.rotation.y = side * -0.22;
      torso.add(sash);
      const sideFlap = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.24, 0.31), strapMat);
      sideFlap.position.set(side * 0.26, 0.02, 0.0);
      sideFlap.rotation.z = side * -0.14;
      torso.add(sideFlap);
    });
    const backSash = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.22, 0.06), strapMat);
    backSash.position.set(0, 0.04, -0.165);
    torso.add(backSash);

    // 5. SCOUT REGIMENT OLIVE-GREEN CLOAK + HOOD + SILVER CLASP + WINGS OF FREEDOM EMBLEM
    const cloakGroup = new THREE.Group();
    torso.add(cloakGroup);
    extra.leviCloakGroup = cloakGroup;

    // Upper shoulder mantle wrap (sits gracefully over shoulders without hiding front uniform!)
    const mantle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.54, 0.34, 24, 1, true, -Math.PI * 0.85, Math.PI * 1.70),
      capeMat
    );
    mantle.scale.set(1.06, 1.0, 0.64);
    mantle.position.set(0, 0.77, -0.02);
    mantle.rotation.y = Math.PI; // open front seam showing zipper & chest!
    mantle.castShadow = true;
    cloakGroup.add(mantle);

    // Front draped olive cowl flaps fastened by iconic round silver clasp!
    [-1, 1].forEach((side) => {
      const cowl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.20, 0.075), capeMat);
      cowl.position.set(side * 0.14, 0.80, 0.158);
      cowl.rotation.z = side * 0.26;
      cowl.rotation.y = side * -0.32;
      cowl.rotation.x = 0.22;
      cloakGroup.add(cowl);
    });
    const clasp = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.028, 16), silverMat);
    clasp.rotation.x = Math.PI * 0.5;
    clasp.position.set(0.03, 0.79, 0.215);
    cloakGroup.add(clasp);

    // Resting bunched hood on upper back (matches cape_emblem.png!)
    const hood = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.092, 12, 24, Math.PI * 1.25), capeMat);
    hood.scale.set(1.16, 0.88, 1.0);
    hood.rotation.set(Math.PI * 0.36, 0, Math.PI * 0.88);
    hood.position.set(0, 0.84, -0.155);
    hood.castShadow = true;
    cloakGroup.add(hood);

    // Animated Rear Flowing Cloak Tail Pivot (carries razor-sharp Wings of Freedom crest!)
    const backCapePivot = new THREE.Group();
    backCapePivot.position.set(0, 0.79, -0.15);
    cloakGroup.add(backCapePivot);
    extra.leviCloakPivot = backCapePivot;

    const buildCapePanel = (wTop, wBot, len, curveZ, mat) => {
      const geo = new THREE.PlaneGeometry(wBot, len, 12, 10);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const px = pos.getX(i), py = pos.getY(i);
        const t = (len * 0.5 - py) / len; // 0 top -> 1 bottom
        const wFactor = (wTop / wBot) * (1 - t) + 1.0 * t;
        pos.setX(i, px * wFactor);
        const arch = -Math.cos((px / (wBot * 0.5)) * Math.PI * 0.5) * 0.08;
        const flare = -t * t * curveZ;
        pos.setY(i, -t * len);
        pos.setZ(i, arch + flare);
      }
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = true;
      return mesh;
    };
    const backCape = buildCapePanel(0.76, 1.24, 0.90, 0.24, capeMat);
    backCapePivot.add(backCape);

    // Wings of Freedom 1:1 square emblem plaque mounted smoothly on back of cloak
    const wingsMat = new THREE.MeshBasicMaterial({
      map: this.leviWingsTex || null,
      transparent: true,
      alphaTest: 0.05,
      side: THREE.DoubleSide
    });
    const wingsMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.46), wingsMat);
    wingsMesh.position.set(0, -0.36, -0.145);
    wingsMesh.rotation.y = Math.PI;
    wingsMesh.rotation.x = 0.22;
    wingsMesh.visible = !!this.leviWingsTex;
    backCapePivot.add(wingsMesh);
    extra.leviWingsMesh = wingsMesh;

    // Flared left/right wing-cape sides (matches front_body.png iconic flowing silhouette!)
    [-1, 1].forEach((side) => {
      const wingPivot = new THREE.Group();
      wingPivot.position.set(side * 0.36, 0.80, -0.05);
      cloakGroup.add(wingPivot);
      const sidePanel = buildCapePanel(0.28, 0.56, 0.78, 0.14, capeInnerMat);
      sidePanel.rotation.y = side * Math.PI * 0.52;
      sidePanel.rotation.z = side * 0.46;
      wingPivot.add(sidePanel);
      if (side < 0) extra.leviCapeLeft = wingPivot;
      else extra.leviCapeRight = wingPivot;
    });

    // 6. FULL 3D ODM GEAR (Dual Hip Scabbards, Gas Cylinders, Anchor Pods, Back Wire Turbine & Steel Cables)
    [-1, 1].forEach((side) => {
      const odmHip = new THREE.Group();
      odmHip.position.set(side * 0.315, 0.02, -0.03);
      odmHip.rotation.x = 0.34;
      odmHip.rotation.z = side * -0.10;
      torso.add(odmHip);

      // Ribbed rectangular blade housing box
      const scab = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.78, 0.225), scabbardMat);
      scab.position.y = -0.38;
      scab.castShadow = true;
      odmHip.add(scab);

      // Steel gas canister cylinder mounted cleanly on outer top face
      const gas = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.052, 0.62, 14), gasMat);
      gas.position.set(side * 0.048, -0.32, 0.05);
      odmHip.add(gas);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.055, 14), silverMat);
      cap.position.set(side * 0.048, 0.0, 0.05);
      odmHip.add(cap);

      // Rear lower muzzle nozzles
      [-0.06, 0.0, 0.06].forEach((nz) => {
        const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.012, 0.11, 8), silverMat);
        tip.position.set(0, -0.81, nz);
        odmHip.add(tip);
      });

      // Hip grapple anchor launcher pod on belt
      const anchor = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.14, 0.11), silverMat);
      anchor.position.set(side * 0.31, 0.19, 0.02);
      torso.add(anchor);

      // Curved steel cable connecting anchor pod to rear turbine spool
      const cableCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.31, 0.18, 0.0),
        new THREE.Vector3(side * 0.34, 0.06, -0.14),
        new THREE.Vector3(side * 0.14, 0.12, -0.25)
      ]);
      const cable = new THREE.Mesh(new THREE.TubeGeometry(cableCurve, 10, 0.012, 6, false), bootMat);
      torso.add(cable);
    });

    // Rear Lower-Back Wire Spool Turbine Unit
    const turbine = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.145, 0.16, 18), silverMat);
    turbine.rotation.x = Math.PI * 0.5;
    turbine.position.set(0, 0.15, -0.24);
    torso.add(turbine);
    const turbHub = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.19, 14), bootMat);
    turbHub.rotation.x = Math.PI * 0.5;
    turbHub.position.set(0, 0.15, -0.24);
    torso.add(turbHub);

    // 7. SMOOTH TAPERED ANIME ARMS + GLOVED HANDS + REVERSE-GRIP DUAL ULTRACARD BLADES
    const buildArm = (armGroup, side) => {
      const deltoid = new THREE.Mesh(new THREE.SphereGeometry(0.106, 16, 14), clothBlackMat);
      deltoid.scale.set(0.98, 1.08, 0.94);
      deltoid.position.y = -0.02;
      deltoid.castShadow = true;
      armGroup.add(deltoid);

      const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.078, 0.48, 16), clothBlackMat);
      upper.position.y = -0.26;
      upper.castShadow = true;
      armGroup.add(upper);

      // Upper arm silver tactical ring
      const uBand = new THREE.Mesh(new THREE.CylinderGeometry(0.087, 0.084, 0.044, 16), silverMat);
      uBand.position.y = -0.34;
      armGroup.add(uBand);

      const fore = new THREE.Mesh(new THREE.CylinderGeometry(0.076, 0.056, 0.45, 16), clothBlackMat);
      fore.position.y = -0.71;
      fore.castShadow = true;
      armGroup.add(fore);

      // Forearm & wrist silver bands
      const fBand = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.069, 0.040, 16), silverMat);
      fBand.position.y = -0.60;
      armGroup.add(fBand);
      const wBand = new THREE.Mesh(new THREE.CylinderGeometry(0.060, 0.058, 0.036, 16), silverMat);
      wBand.position.y = -0.89;
      armGroup.add(wBand);

      // Compact gloved anime hand
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.064, 14, 12), bootMat);
      hand.scale.set(0.84, 1.42, 0.96);
      hand.position.y = -0.99;
      armGroup.add(hand);
      extra.armMeshes.push(upper, fore);

      // Iconic Dual Ultrahard Steel Blade (Right hand in signature Levi reverse-grip!)
      const swordPivot = new THREE.Group();
      swordPivot.position.set(0, -1.00, 0.03);
      // side < 0 is character's RIGHT arm (-X): reverse-grip angled back/outward!
      if (side < 0) swordPivot.rotation.set(-Math.PI * 0.56, 0.14, 0.16);
      else swordPivot.rotation.set(Math.PI * 0.44, -0.10, -0.12);
      armGroup.add(swordPivot);

      const hilt = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.24, 0.055), gripMat);
      hilt.position.set(0, -0.02, 0);
      swordPivot.add(hilt);
      const guard = new THREE.Mesh(new THREE.BoxGeometry(0.050, 0.032, 0.135), silverMat);
      guard.position.set(0, 0.10, 0.02);
      swordPivot.add(guard);
      const trigger = new THREE.Mesh(new THREE.BoxGeometry(0.020, 0.09, 0.035), silverMat);
      trigger.position.set(0, 0.0, 0.045);
      swordPivot.add(trigger);

      // Sleek tapered gleaming ultrahard steel blade (box-cutter snap segment grooves!)
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.016, 1.18, 0.072), bladeMat);
      blade.position.set(0, 0.70, 0.01);
      blade.castShadow = true;
      swordPivot.add(blade);
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.12, 4), bladeMat);
      tip.scale.set(0.22, 1.0, 1.0);
      tip.rotation.y = Math.PI * 0.25;
      tip.position.set(0, 1.35, 0.01);
      swordPivot.add(tip);

      // Subtle glowing Ackerman wind/steam edge sheath (lights up in Form 1!)
      const auraBlade = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 1.32), bladeAuraMat);
      auraBlade.position.set(0, 0.74, 0.02);
      auraBlade.rotation.y = Math.PI * 0.5;
      swordPivot.add(auraBlade);
      extra.leviBladeAuras.push(auraBlade);
    };
    buildArm(lArm, -1);
    buildArm(rArm, 1);

    // 8. SMOOTH TAPERED ANIME LEGS + SILVER KNEE GUARDS + TACTICAL BOOTS (bottom flush at y = -1.54 -> world 0.00!)
    const buildLeg = (legGroup) => {
      const thighGeo = new THREE.CylinderGeometry(0.132, 0.096, 0.68, 18);
      thighGeo.rotateY(Math.PI * 0.5);
      const thigh = new THREE.Mesh(thighGeo, legMat);
      thigh.position.y = -0.34;
      thigh.castShadow = true;
      legGroup.add(thigh);

      // Silver knee cap guard plate
      const knee = new THREE.Mesh(new THREE.BoxGeometry(0.156, 0.18, 0.105), silverMat);
      knee.position.set(0, -0.68, 0.072);
      legGroup.add(knee);
      const kneeCenter = new THREE.Mesh(new THREE.BoxGeometry(0.112, 0.12, 0.118), bootMat);
      kneeCenter.position.set(0, -0.68, 0.075);
      legGroup.add(kneeCenter);

      // Sculpted calf / boot shaft
      const calfGeo = new THREE.CylinderGeometry(0.104, 0.076, 0.70, 18);
      calfGeo.rotateY(Math.PI * 0.5);
      const calf = new THREE.Mesh(calfGeo, legMat);
      calf.position.y = -1.03;
      calf.castShadow = true;
      legGroup.add(calf);

      // Boot foot (sole sits EXACTLY at y = -1.54!)
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.148, 0.16, 0.285), bootMat);
      foot.position.set(0, -1.46, 0.068);
      foot.castShadow = true;
      legGroup.add(foot);
      const toeStrap = new THREE.Mesh(new THREE.BoxGeometry(0.154, 0.042, 0.065), silverMat);
      toeStrap.position.set(0, -1.42, 0.135);
      legGroup.add(toeStrap);
      const ankleBand = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.086, 0.042, 16), silverMat);
      ankleBand.position.y = -1.36;
      legGroup.add(ankleBand);
      extra.legMeshes.push(thigh, calf);
    };
    buildLeg(lLeg);
    buildLeg(rLeg);

    // 9. Register live Levi instance for immediate PNG swap & Form 1 Ackerman aura!
    const steamMat = new THREE.MeshBasicMaterial({
      color: 0xbae6fd,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const steamRing = new THREE.Mesh(new THREE.RingGeometry(0.75, 1.35, 32), steamMat);
    steamRing.rotation.x = -Math.PI * 0.5;
    steamRing.position.y = 0.09;
    root.add(steamRing);
    extra.leviSteamRing = steamRing;
    extra.leviBladeAuraMat = bladeAuraMat;

    this.liveLeviVisuals.add(extra);
  }

  // ---- LEGACY JIN-WOO FALLBACK (redirected to R6) ----
  dressJinWoo(torso, head, lArm, rArm, lLeg, rLeg, skinMat, extra) {
    const coatMat = new THREE.MeshToonMaterial({ color: 0x111320 });
    const innerMat = new THREE.MeshToonMaterial({ color: 0x1e1b33 });
    const violetGlow = new THREE.MeshBasicMaterial({ color: 0xa855f7 });
    const hairMat = new THREE.MeshToonMaterial({ color: 0x0c0e16 });

    const chest = new THREE.Mesh(new THREE.BoxGeometry(0.82, 1.02, 0.46), coatMat);
    chest.position.y = 0.52;
    chest.castShadow = true;
    torso.add(chest);
    [-0.18, 0.18].forEach((tx) => {
      const trim = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.94, 0.48), violetGlow);
      trim.position.set(tx, 0.5, 0);
      torso.add(trim);
    });
    const backCoat = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.2, 0.12), coatMat);
    backCoat.position.set(0, -0.56, -0.24);
    backCoat.rotation.x = 0.15;
    torso.add(backCoat);

    const buildDagger = (bladeColor, edgeColor) => {
      const dag = new THREE.Group();
      dag.add(new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.34, 6), innerMat));
      const blade = new THREE.Mesh(
        new THREE.ConeGeometry(0.11, 1.12, 4),
        new THREE.MeshStandardMaterial({ color: bladeColor, emissive: edgeColor, emissiveIntensity: 0.75, metalness: 0.82, roughness: 0.2 })
      );
      blade.scale.set(0.45, 1, 1.2);
      blade.position.y = 0.72;
      dag.add(blade);
      dag.rotation.x = Math.PI * 0.52;
      dag.position.set(0, -0.94, 0.18);
      return dag;
    };

    [lArm, rArm].forEach((arm, idx) => {
      const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.13, 0.84, 8), coatMat);
      sleeve.position.y = -0.44;
      arm.add(sleeve);
      arm.add(idx === 0 ? buildDagger(0x38bdf8, 0x7c3aed) : buildDagger(0xe11d48, 0xa855f7));
    });

    [lLeg, rLeg].forEach((leg) => {
      const pant = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.145, 1.44, 8), innerMat);
      pant.position.y = -0.72;
      leg.add(pant);
      const boot = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.24, 0.44), coatMat);
      boot.position.set(0, -1.52, 0.1);
      leg.add(boot);
    });

    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.37, 10, 10), hairMat);
    cap.position.set(0, 0.52, -0.04);
    head.add(cap);
    for (let i = 0; i < 8; i++) {
      const a = (i / 7 - 0.5) * Math.PI * 1.3;
      const bang = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.46, 5), hairMat);
      bang.position.set(Math.sin(a) * 0.32, 0.6, Math.cos(a) * 0.3);
      bang.rotation.x = Math.cos(a) * 0.55;
      bang.rotation.z = -Math.sin(a) * 0.6;
      head.add(bang);
    }
  }

  // =========================================================================
  // 6. SABER â€” ARTORIA PENDRAGON (HIGH-GRADE FLUSH ROBLOX R6 â€” FATE/GRAND ORDER!)
  // =========================================================================
  createSaberR6Materials() {
    const mk = (drawFn, metal = false) => {
      const c = document.createElement('canvas');
      c.width = 512; c.height = 512;
      const ctx = c.getContext('2d');
      drawFn(ctx);
      const tex = this.setSRGB(new THREE.CanvasTexture(c));
      if (metal) {
        return new THREE.MeshStandardMaterial({
          map: tex,
          metalness: 0.52,
          roughness: 0.26,
          envMapIntensity: 1.25
        });
      }
      return new THREE.MeshToonMaterial({ map: tex, gradientMap: this.toonGradient });
    };

    const torsoFront = mk((ctx) => {
      ctx.fillStyle = '#1d4ed8'; ctx.fillRect(0, 0, 512, 512);
      // White blouse high collar & gold ribbon trim
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath(); ctx.moveTo(156, 0); ctx.lineTo(356, 0); ctx.lineTo(298, 92); ctx.lineTo(214, 92); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#facc15'; ctx.lineWidth = 8; ctx.stroke();
      // Polished silver knight breastplate cuirass
      const sg = ctx.createLinearGradient(60, 88, 452, 410);
      sg.addColorStop(0, '#94a3b8'); sg.addColorStop(0.32, '#f8fafc'); sg.addColorStop(0.68, '#cbd5e1'); sg.addColorStop(1, '#64748b');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.moveTo(54, 96); ctx.lineTo(458, 96); ctx.lineTo(426, 396); ctx.lineTo(256, 434); ctx.lineTo(86, 396); ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 10; ctx.stroke();
      // Royal gold dragon/lion filigree & center keel line
      ctx.strokeStyle = '#eab308'; ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(256, 108); ctx.lineTo(256, 416);
      ctx.moveTo(118, 162); ctx.quadraticCurveTo(256, 212, 394, 162);
      ctx.moveTo(132, 326); ctx.quadraticCurveTo(256, 366, 380, 326);
      ctx.stroke();
      // Royal blue & gold waist sash
      ctx.fillStyle = '#1e3a8a'; ctx.fillRect(0, 424, 512, 88);
      ctx.fillStyle = '#facc15'; ctx.fillRect(0, 424, 512, 16);
      ctx.strokeStyle = '#09090b'; ctx.lineWidth = 10; ctx.strokeRect(6, 6, 500, 500);
    }, true);

    const torsoBack = mk((ctx) => {
      ctx.fillStyle = '#1d4ed8'; ctx.fillRect(0, 0, 512, 512);
      ctx.fillStyle = '#cbd5e1'; ctx.fillRect(72, 92, 368, 324);
      ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 10; ctx.strokeRect(72, 92, 368, 324);
      ctx.strokeStyle = '#eab308'; ctx.lineWidth = 8;
      ctx.beginPath(); ctx.moveTo(256, 92); ctx.lineTo(256, 416); ctx.stroke();
      ctx.fillStyle = '#1e3a8a'; ctx.fillRect(0, 424, 512, 88);
      ctx.strokeStyle = '#09090b'; ctx.lineWidth = 10; ctx.strokeRect(6, 6, 500, 500);
    }, true);

    const armMat = mk((ctx) => {
      // Royal blue puffy sleeve -> white cuff -> silver knight gauntlet!
      ctx.fillStyle = '#1d4ed8'; ctx.fillRect(0, 0, 512, 236);
      ctx.fillStyle = '#f8fafc'; ctx.fillRect(0, 212, 512, 30);
      const sg = ctx.createLinearGradient(0, 242, 512, 242);
      sg.addColorStop(0, '#94a3b8'); sg.addColorStop(0.4, '#f8fafc'); sg.addColorStop(1, '#64748b');
      ctx.fillStyle = sg; ctx.fillRect(0, 242, 512, 270);
      ctx.strokeStyle = '#eab308'; ctx.lineWidth = 10;
      ctx.beginPath(); ctx.moveTo(0, 250); ctx.lineTo(512, 250); ctx.moveTo(0, 396); ctx.lineTo(512, 396); ctx.stroke();
      ctx.strokeStyle = '#09090b'; ctx.lineWidth = 10; ctx.strokeRect(6, 6, 500, 500);
    }, true);

    const legMat = mk((ctx) => {
      // Royal blue stocking upper -> polished silver armored greaves & sabatons!
      ctx.fillStyle = '#1e3a8a'; ctx.fillRect(0, 0, 512, 165);
      const sg = ctx.createLinearGradient(0, 165, 512, 165);
      sg.addColorStop(0, '#94a3b8'); sg.addColorStop(0.4, '#f8fafc'); sg.addColorStop(1, '#64748b');
      ctx.fillStyle = sg; ctx.fillRect(0, 165, 512, 347);
      ctx.strokeStyle = '#1d4ed8'; ctx.lineWidth = 14;
      ctx.beginPath(); ctx.moveTo(256, 175); ctx.lineTo(256, 470); ctx.stroke();
      ctx.strokeStyle = '#eab308'; ctx.lineWidth = 10;
      ctx.beginPath(); ctx.moveTo(0, 172); ctx.lineTo(512, 172); ctx.moveTo(0, 320); ctx.lineTo(512, 320); ctx.stroke();
      ctx.strokeStyle = '#09090b'; ctx.lineWidth = 10; ctx.strokeRect(6, 6, 500, 500);
    }, true);

    const blueSide = new THREE.MeshToonMaterial({ color: 0x1d4ed8, gradientMap: this.toonGradient });
    return { torsoMats: [blueSide, blueSide, blueSide, blueSide, torsoFront, torsoBack], armMat, legMat };
  }

  dressSaberR6(torso, head, lArm, rArm, lLeg, rLeg, extra) {
    const skinMat = new THREE.MeshToonMaterial({ color: 0xfce1cc, gradientMap: this.toonGradient });
    const royalBlue = new THREE.MeshToonMaterial({ color: 0x1d4ed8, gradientMap: this.toonGradient });
    const whiteCloth = new THREE.MeshToonMaterial({ color: 0xf8fafc, gradientMap: this.toonGradient });
    const silverArmor = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, emissive: 0x475569, emissiveIntensity: 0.25, metalness: 0.62, roughness: 0.22 });
    const goldTrim = new THREE.MeshStandardMaterial({ color: 0xffd700, emissive: 0xc98a00, emissiveIntensity: 0.45, metalness: 0.52, roughness: 0.20 });
    const blondeHair = new THREE.MeshToonMaterial({ color: 0xf5d056, gradientMap: this.toonGradient });
    const mats = this.createSaberR6Materials();

    // 1. Standardized Flush Roblox R6 Domed Head + Curved-Plane Saber Face Decal (Emerald Eyes!)
    this.buildR6Head(head, skinMat, blondeHair, extra);

    // 2. Sculpted Golden-Blonde Hair Cap + Cheek Framing Bangs + Back Bun + Royal Blue Ribbon + Iconic Ahoge!
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.39, 20, 14), blondeHair);
    cap.position.set(0, 0.55, -0.03);
    cap.scale.set(1.06, 0.80, 1.06);
    this.addInkOutline(cap, 1.045);
    head.add(cap);
    extra.hairMeshes.push(cap);

    // Soft side bangs framing forehead & cheeks cleanly outside face decal radius (r > 0.375)
    const saberStrands = [
      [0.0, 0.63, 0.31, 2.72, 0, 0.04, 0.30, 0.095, 0.12],
      [0.14, 0.62, 0.29, 2.66, 0, -0.18, 0.32, 0.09, 0.11],
      [-0.14, 0.62, 0.29, 2.66, 0, 0.18, 0.32, 0.09, 0.11],
      [0.30, 0.56, 0.20, 2.62, 0, -0.34, 0.48, 0.10, 0.10],
      [-0.30, 0.56, 0.20, 2.62, 0, 0.34, 0.48, 0.10, 0.10],
      [0.34, 0.52, 0.02, 2.52, 0, -0.42, 0.46, 0.10, 0.08],
      [-0.34, 0.52, 0.02, 2.52, 0, 0.42, 0.46, 0.10, 0.08]
    ];
    saberStrands.forEach(([x, y, z, rx, ry, rz, len, w, curve]) => {
      const s = this.createSmoothHairStrand(len, w, curve, blondeHair);
      s.position.set(x, y, z);
      s.rotation.set(rx, ry, rz);
      head.add(s);
      extra.hairMeshes.push(s);
    });

    const bun = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 12), blondeHair);
    bun.position.set(0, 0.50, -0.42);
    this.addInkOutline(bun, 1.05);
    head.add(bun);
    extra.hairMeshes.push(bun);

    // Royal blue ribbon bow behind bun
    const ribbon = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.10, 0.08), royalBlue);
    ribbon.position.set(0, 0.56, -0.36);
    this.addInkOutline(ribbon, 1.05);
    head.add(ribbon);

    // Iconic curved golden Ahoge strand on top of head!
    const ahoge = this.createCurvedHairLock(0.42, 0.055, 0.16, blondeHair, true);
    ahoge.position.set(0.04, 0.80, 0.04);
    ahoge.rotation.set(0.18, 0, -0.32);
    head.add(ahoge);
    extra.hairMeshes.push(ahoge);

    // 3. Flush Roblox R6 Torso (2:2:1 â€” 1.04 x 1.06 x 0.52) + Flowing Royal Knight Skirt & White Apron!
    const torsoMesh = new THREE.Mesh(new THREE.BoxGeometry(1.04, 1.06, 0.52), mats.torsoMats);
    torsoMesh.position.y = 0.53;
    torsoMesh.castShadow = true;
    this.addInkOutline(torsoMesh, 1.035);
    torso.add(torsoMesh);
    extra.r6TorsoMesh = torsoMesh;

    // 3D Sculpted Silver Waist Tassets & Royal Pleated Knight Skirt (fits cleanly above R6 boots!)
    const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.94, 0.94, 14), royalBlue);
    skirt.position.y = -0.43;
    this.addInkOutline(skirt, 1.03);
    torso.add(skirt);
    const goldHem = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.032, 6, 20), goldTrim);
    goldHem.rotation.x = Math.PI / 2;
    goldHem.position.y = -0.88;
    torso.add(goldHem);
    const apron = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.94, 0.10), whiteCloth);
    apron.position.set(0, -0.43, 0.54);
    apron.rotation.x = -0.28;
    this.addInkOutline(apron, 1.04);
    torso.add(apron);
    [-1, 1].forEach((sd) => {
      const tasset = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.56, 0.58), silverArmor);
      tasset.position.set(sd * 0.62, -0.22, 0);
      tasset.rotation.z = sd * 0.24;
      this.addInkOutline(tasset, 1.04);
      torso.add(tasset);
    });

    // 4. Flush Roblox R6 Arms (1:2:1 â€” 0.52 x 1.06 x 0.52) + Silver Shoulder Pauldrons + EXCALIBUR!
    [lArm, rArm].forEach((arm, idx) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.52, 1.06, 0.52), mats.armMat);
      m.position.y = -0.51;
      m.castShadow = true;
      this.addInkOutline(m, 1.04);
      arm.add(m);
      extra.armMeshes.push(m);

      const pauldron = new THREE.Mesh(new THREE.SphereGeometry(0.32, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.62), silverArmor);
      pauldron.position.y = 0.04;
      pauldron.scale.set(1.06, 0.85, 1.06);
      this.addInkOutline(pauldron, 1.04);
      arm.add(pauldron);

      if (idx === 1) {
        const sword = new THREE.Group();
        sword.add(new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.46, 8), royalBlue));
        const guard = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.16, 0.13), goldTrim);
        guard.position.y = 0.24;
        this.addInkOutline(guard, 1.05);
        sword.add(guard);
        const blade = new THREE.Mesh(
          new THREE.BoxGeometry(0.16, 2.30, 0.055),
          new THREE.MeshStandardMaterial({ color: 0xfef9c3, emissive: 0xfacc15, emissiveIntensity: 1.15, metalness: 0.85, roughness: 0.14 })
        );
        blade.position.y = 1.46;
        sword.add(blade);
        sword.rotation.x = Math.PI * 0.48;
        sword.position.set(0, -1.04, 0.24);
        arm.add(sword);
      }
    });

    // 5. Flush Roblox R6 Legs (1:2:1 â€” 0.52 x 1.06 x 0.52)
    [lLeg, rLeg].forEach((leg) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.52, 1.06, 0.52), mats.legMat);
      m.position.y = -0.53;
      m.castShadow = true;
      this.addInkOutline(m, 1.04);
      leg.add(m);
      extra.legMeshes.push(m);
    });
  }

  // ============================================================
  // APPLY VISUAL TRANSFORMATION FOR FORM LEVEL (SSJ1-4, GEAR 3-5, KURAMA!)
  // ============================================================
  applyFormVisual(visual, formIndex) {
    if (visual._hitFlashing) this.setHitFlash(visual, false);
    visual.formIndex = formIndex;
    const form = window.AnimeArena.getFighterFormData(visual.charId, formIndex);
    const ex = visual.extra;

    // Show sculpted transformation rig whenever transformed (>0), or online GLB in Base (0)
    if (visual.hasGLB && visual.glbRoot) {
      const showGlb = formIndex === 0;
      visual.glbRoot.visible = showGlb;
      visual.rigRoot.visible = !showGlb;
      visual.usingGLB = showGlb;
    }

    visual.auraShell.material.color.set(form.auraColor || '#fde047');
    visual.auraShell.material.opacity = formIndex > 0 ? 0.34 : 0.0;
    visual.groundRing.material.color.set(form.auraColor || '#38bdf8');
    visual.awakened = visual.charId === 'jinwoo' ? formIndex >= 1 : formIndex > 0;

    // --- GOKU HIGH-GRADE R6: BASE -> SSJ1/2 -> SSJ3 -> SSJ4 -> ULTRA INSTINCT! ---
    if (visual.charId === 'goku') {
      const isSSJ4 = formIndex === 4;
      const isUI = formIndex === 5;
      const outfitMode = isUI ? 5 : (isSSJ4 ? 4 : 0);

      if (ex.r6TorsoMesh) ex.r6TorsoMesh.material = this.createGokuASTDTorsoMaterials(outfitMode);
      const armMat = this.createGokuASTDArmMaterial(outfitMode);
      ex.armMeshes.forEach((m) => { m.material = armMat; });
      const legMat = this.createGokuASTDLegMaterial(isSSJ4);
      ex.legMeshes.forEach((m) => { m.material = legMat; });

      if (ex.gokuHairSets) {
        ex.gokuHairSets.base.visible = formIndex === 0;
        ex.gokuHairSets.ssj.visible = formIndex === 1 || formIndex === 2;
        ex.gokuHairSets.ssj.scale.y = formIndex === 2 ? 1.12 : 1.0;
        ex.gokuHairSets.ssj3.visible = formIndex === 3;
        ex.gokuHairSets.ssj4.visible = formIndex === 4;
        if (ex.gokuHairSets.ultra) ex.gokuHairSets.ultra.visible = isUI;
      }

      if (ex.ssj4Tail) ex.ssj4Tail.visible = isSSJ4;
      if (ex.ssjLightning) ex.ssjLightning.visible = formIndex >= 2;

      // Flame Aura: Golden (SSJ1-3), Crimson-Gold (SSJ4), Electric Blue-Silver Cosmic Glow (Ultra Goku!)
      if (ex.astdBackAura && ex.flameMat) {
        ex.astdBackAura.visible = formIndex >= 1;
        ex.flameMat.map = isUI
          ? this.createFlameAuraTexture('rgba(248, 250, 252, 0.92)', 'rgba(56, 189, 248, 0.55)')
          : (isSSJ4
            ? this.createFlameAuraTexture('rgba(254, 215, 170, 0.85)', 'rgba(220, 38, 38, 0.45)')
            : this.createFlameAuraTexture('rgba(254, 249, 195, 0.85)', 'rgba(250, 204, 21, 0.42)'));
        ex.flameMat.needsUpdate = true;
      }
      visual.auraShell.material.opacity = 0;
    }

    // --- LUFFY R6 HIGH-GRADE: BASE (@seasdemise) -> GEAR 3 -> BOUNDMAN (@aziss444) -> SNAKEMAN (@Hazelcasts) -> GEAR 5 (@kittenmaster309!) ---
    if (visual.charId === 'luffy') {
      if (ex.r6TorsoMesh) ex.r6TorsoMesh.material = this.createLuffyTorsoMaterials(formIndex);
      const armMat = this.createLuffyArmMaterial(formIndex);
      ex.armMeshes.forEach((m) => { m.material = armMat; });
      const legMat = this.createLuffyLegMaterial(formIndex);
      ex.legMeshes.forEach((m) => { m.material = legMat; });

      // Gear 3 Giant Haki Fists
      ex.luffyGear3Fists.forEach((f) => { f.visible = formIndex === 1; });

      // Boundman (+15% LARGER overall body + barrel-inflated upper torso & huge arms over shorter legs!)
      const isBoundman = formIndex === 2;
      visual.rigRoot.scale.setScalar(isBoundman ? 0.92 * 1.15 : 0.92);
      visual.parts.torso.scale.set(isBoundman ? 1.48 : 1.0, isBoundman ? 1.16 : 1.0, isBoundman ? 1.42 : 1.0);
      visual.parts.leftArm.scale.set(isBoundman ? 1.24 : 1.0, isBoundman ? 1.1 : 1.0, isBoundman ? 1.24 : 1.0);
      visual.parts.rightArm.scale.set(isBoundman ? 1.24 : 1.0, isBoundman ? 1.1 : 1.0, isBoundman ? 1.24 : 1.0);
      visual.parts.leftLeg.scale.y = isBoundman ? 0.80 : 1.0;
      visual.parts.rightLeg.scale.y = isBoundman ? 0.80 : 1.0;

      // Hair Sets (Base/G3/Boundman, Snakeman flame spikes, Gear 5 Pure White curls!)
      if (ex.luffyHairSets) {
        ex.luffyHairSets.base.visible = formIndex <= 2;
        ex.luffyHairSets.snake.visible = formIndex === 3;
        ex.luffyHairSets.gear5.visible = formIndex === 4;
      }

      // White Steam / Hagoromo Cloud Scarf (Boundman, Snakeman & Gear 5!)
      if (ex.luffyScarf) ex.luffyScarf.visible = formIndex >= 2;
      // Straw hat on back in Base & Gear 3
      if (ex.luffyHat) ex.luffyHat.visible = formIndex <= 1;

      if (ex.astdBackAura && ex.flameMat) {
        ex.astdBackAura.visible = formIndex >= 2;
        ex.flameMat.map = formIndex === 4
          ? this.createFlameAuraTexture('rgba(255, 255, 255, 0.92)', 'rgba(254, 240, 138, 0.48)')
          : (formIndex === 3
            ? this.createFlameAuraTexture('rgba(248, 113, 113, 0.85)', 'rgba(168, 85, 247, 0.45)')
            : this.createFlameAuraTexture('rgba(254, 202, 202, 0.8)', 'rgba(220, 38, 38, 0.48)'));
        ex.flameMat.needsUpdate = true;
      }
      visual.auraShell.material.opacity = 0;
    }

    // --- GILGAMESH FORM 1 (FULL GOLDEN ARMOR) <-> FORM 2 (SHIRTLESS BABYLONIAN KING!) ---
    if (visual.charId === 'gilgamesh') {
      const awakened = formIndex >= 1;
      ex.gilFormIndex = formIndex;
      const gMats = this.createGilgameshMaterials(awakened ? 1 : 0);

      if (ex.r6HeadMesh && ex.r6HeadMesh.material) {
        ex.r6HeadMesh.material.color.setHex(awakened ? 0xe6b993 : 0xd3a481);
      }
      if (ex.r6TorsoMesh) ex.r6TorsoMesh.material = gMats.torsoMats;
      if (ex.armMeshes.length >= 2) {
        ex.armMeshes[0].material = gMats.rightArmMat; // lArm (-X, viewer's LEFT = right arm bracer)
        ex.armMeshes[1].material = gMats.leftArmMat;  // rArm (+X, viewer's RIGHT = bare + chains)
      }

      // Sync real Roblox OBJ meshes + Form 1/2 overlays cleanly!
      this.syncGilgameshObjVisibility(ex, formIndex);
      if (ex.astdBackAura) ex.astdBackAura.visible = awakened;
      visual.auraShell.material.opacity = 0;
    }

    // --- SUNG JIN-WOO: 3 ICONIC FORMS (0 = Arc Kiáº¿n | 1 = Shadow Monarch | 2 = Shadow Monarch MÅ© GiÃ¡p!) ---
    if (visual.charId === 'jinwoo') {
      const fi = Math.max(0, Math.min(2, formIndex | 0));
      ex.sjFormIndex = fi;
      const sjMats = this.createJinWooMaterials(fi);
      if (ex.r6TorsoMesh) ex.r6TorsoMesh.material = sjMats.torsoMats;
      ex.armMeshes.forEach((m) => { m.material = sjMats.armMat; });
      ex.legMeshes.forEach((m) => { m.material = sjMats.legMat; });
      if (ex.r6HeadMesh && ex.r6HeadMesh.material) {
        ex.r6HeadMesh.material.color.setHex(fi === 2 ? 0x05040a : 0xf0c097);
      }

      // Sync ALL 17 real Roblox OBJ/MTL meshes, full-body holo aura, winged chest core & procedural fallbacks cleanly!
      this.syncJinWooObjVisibility(ex, fi);

      // Form 3 (formIndex === 2, Shadow Monarch Đội Mũ) scales up by +50% (1.5x vs 1.0x) with feet planted at y = 0!
      const formScale = fi === 2 ? 1.5 : 1.0;
      if (visual.root) visual.root.scale.setScalar(formScale);

      if (ex.astdBackAura && ex.flameMat) {
        ex.astdBackAura.visible = fi >= 1;
        ex.astdBackAura.scale.setScalar(fi === 2 ? 1.24 : 1.0);
        ex.flameMat.map = fi === 2
          ? this.createFlameAuraTexture('rgba(233, 213, 255, 0.96)', 'rgba(139, 92, 246, 0.58)')
          : this.createFlameAuraTexture('rgba(168, 85, 247, 0.88)', 'rgba(88, 28, 135, 0.48)');
        ex.flameMat.needsUpdate = true;
      }
      visual.auraShell.material.opacity = 0;
    }

    // --- KAIDO — KING OF THE BEASTS (0 = Base Yonko 1.5x | 1 = Hybrid Azure 2.25x | 2 = Giant Azure Dragon 1.0x!) ---
    if (visual.charId === 'kaido') {
      const fi = Math.max(0, Math.min(2, formIndex | 0));
      ex.kaidoFormIndex = fi;
      this.syncKaidoObjVisibility(ex, fi);

      const formScale = fi === 2 ? 1.0 : (fi === 1 ? 2.25 : 1.5);
      if (visual.root) visual.root.scale.setScalar(formScale);
      if (visual.groundRing) visual.groundRing.scale.setScalar(fi === 2 ? 4.4 : 1.0);
      if (ex.contactShadow) ex.contactShadow.scale.setScalar(fi === 2 ? 4.4 : 1.0);

      if (ex.astdBackAura && ex.flameMat) {
        ex.astdBackAura.visible = fi === 1;
        ex.astdBackAura.scale.setScalar(1.15);
        ex.flameMat.map = this.createFlameAuraTexture('rgba(56, 189, 248, 0.92)', 'rgba(220, 38, 38, 0.54)');
        ex.flameMat.needsUpdate = true;
      }
      visual.auraShell.material.opacity = 0;
    }

    // --- ASTA — BLACK CLOVER (ABA) (0 = Base Asta 1.0x | 1 = Black Asta Devil Berserk 1.04x!) ---
    if (visual.charId === 'asta') {
      const fi = Math.max(0, Math.min(1, formIndex | 0));
      ex.astaFormIndex = fi;
      this.syncAstaObjVisibility(ex, fi);

      const formScale = fi >= 1 ? 1.04 : 1.0;
      if (visual.root) visual.root.scale.setScalar(formScale);

      if (ex.astdBackAura && ex.flameMat) {
        ex.astdBackAura.visible = fi >= 1;
        ex.astdBackAura.scale.setScalar(fi >= 1 ? 1.12 : 1.0);
        ex.flameMat.map = this.createFlameAuraTexture('rgba(239, 68, 68, 0.95)', 'rgba(14, 4, 10, 0.72)');
        ex.flameMat.needsUpdate = true;
      }
      visual.auraShell.material.opacity = 0;
    }

    // --- LEVI ACKERMAN (0 = Scout Captain | 1 = Ackerman Awakened cyan-silver steam & blazing blades!) ---
    if (visual.charId === 'levi') {
      const fi = Math.max(0, Math.min(1, formIndex | 0));
      ex.leviFormIndex = fi;
      if (ex.leviBladeAuraMat) {
        ex.leviBladeAuraMat.opacity = fi >= 1 ? 0.56 : 0.0;
      }
      if (ex.leviSteamRing && ex.leviSteamRing.material) {
        ex.leviSteamRing.material.opacity = fi >= 1 ? 0.42 : 0.0;
      }
      if (ex.astdBackAura && ex.flameMat) {
        ex.astdBackAura.visible = fi >= 1;
        ex.astdBackAura.scale.setScalar(fi >= 1 ? 1.04 : 1.0);
        ex.flameMat.map = this.createFlameAuraTexture('rgba(125, 211, 252, 0.85)', 'rgba(226, 232, 240, 0.45)');
        ex.flameMat.needsUpdate = true;
      }
      visual.auraShell.material.opacity = 0;
    }

    // --- NARUTO R6: 1=SAGE MODE, 2=4-TAILS V2, 3=8-TAILS SKELETON, 4=KURAMA KCM2 ---
    if (visual.charId === 'naruto') {
      const nMats = this.createNarutoR6Materials(formIndex);
      if (ex.r6TorsoMesh) ex.r6TorsoMesh.material = nMats.torsoMats;
      ex.armMeshes.forEach((m) => { m.material = nMats.armMat; });
      ex.legMeshes.forEach((m) => { m.material = nMats.legMat; });
      if (ex.r6HeadMesh && ex.r6HeadMesh.material) {
        ex.r6HeadMesh.material.color.setHex(
          formIndex === 2 ? 0x7f1d1d : (formIndex === 3 ? 0xb91c1c : (formIndex === 4 ? 0xfde047 : 0xf4caa2))
        );
      }
      if (ex.narutoHairMat) {
        ex.narutoHairMat.color.setHex(
          formIndex === 2 ? 0x5c0a0a : (formIndex === 3 ? 0x991b1b : (formIndex === 4 ? 0xfef08a : 0xfacc15))
        );
      }

      if (ex.sageCloak) ex.sageCloak.visible = formIndex === 1;
      if (ex.eightTailsSkeleton) ex.eightTailsSkeleton.visible = formIndex === 3;
      visual.rigRoot.scale.setScalar(formIndex === 3 ? 0.92 * 1.15 : 0.92);

      ex.kuramaTails.forEach((tail, idx) => {
        if (formIndex <= 1) {
          tail.visible = false;
        } else if (formIndex === 2) {
          tail.visible = idx >= 2 && idx <= 5;
          tail.material.color.setHex(0x991b1b);
        } else if (formIndex === 3) {
          tail.visible = idx < 8;
          tail.material.color.setHex(0xea580c);
        } else {
          tail.visible = true;
          tail.material.color.setHex(0xfde047);
        }
      });

      if (ex.astdBackAura && ex.flameMat) {
        ex.astdBackAura.visible = formIndex >= 2;
        ex.flameMat.map = formIndex === 4
          ? this.createFlameAuraTexture('rgba(254, 249, 195, 0.95)', 'rgba(249, 115, 22, 0.52)')
          : this.createFlameAuraTexture('rgba(254, 202, 202, 0.85)', 'rgba(185, 28, 28, 0.55)');
        ex.flameMat.needsUpdate = true;
      }
      visual.auraShell.material.opacity = 0;
    }

    // Refresh curved-plane face expression cleanly for the new form!
    visual.auraShell.visible = visual.auraShell.material.opacity > 0.005;
    this.setFaceExpression(visual, visual.faceState || 'idle');
  }

  setAwakened(visual, active) {
    visual.awakened = active || (visual.charId === 'jinwoo' ? visual.formIndex >= 1 : visual.formIndex > 0);
    if (visual.charId === 'jinwoo') {
      visual.auraShell.material.opacity = 0;
      visual.auraShell.visible = false;
      const auraOn = active || visual.formIndex >= 1;
      if (visual.extra.astdBackAura) visual.extra.astdBackAura.visible = auraOn;
      this.setFaceExpression(visual, visual.faceState || 'idle');
      return;
    }
    if (visual.awakened) {
      visual.auraShell.material.opacity = (visual.charId === 'saber') ? 0.34 : 0;
    } else {
      visual.auraShell.material.opacity = 0;
    }
    visual.auraShell.visible = visual.auraShell.material.opacity > 0.005;
    this.setFaceExpression(visual, visual.faceState || 'idle');
  }

  animateFighter(visual, state, dt, elapsed) {
    if (visual.glbMixer) visual.glbMixer.update(dt);

    if (visual.charId === 'dummy') {
      // Straw Training Dummy wobbles & springs back realistically when struck!
      const tgtRx = state.anim === 'hit' ? -0.45 : Math.sin(elapsed * 2.2) * 0.03;
      const tgtRz = state.anim === 'hit' ? Math.sin(elapsed * 45) * 0.28 : 0;
      visual.parts.torso.rotation.x += (tgtRx - visual.parts.torso.rotation.x) * Math.min(1, dt * 16);
      visual.parts.torso.rotation.z += (tgtRz - visual.parts.torso.rotation.z) * Math.min(1, dt * 16);
      return;
    }

    // Aura & Form Extras Animation (Goku, Luffy, Gilgamesh, Jin-Woo, Kaido, Asta & Naruto use soft flame aura planes!)
    const usesFlamePlanes = visual.charId === 'goku' || visual.charId === 'luffy' || visual.charId === 'gilgamesh' || visual.charId === 'jinwoo' || visual.charId === 'kaido' || visual.charId === 'asta' || visual.charId === 'levi' || visual.charId === 'naruto';
    if (!usesFlamePlanes && (visual.awakened || visual.formIndex > 0 || state.charging || state.anim === 'cast_beam' || state.anim === 'ultimate')) {
      visual.auraShell.material.opacity = state.charging ? 0.42 : (0.24 + Math.sin(elapsed * 14) * 0.1);
      visual.auraShell.rotation.y += dt * (state.charging ? 8.5 : 4.0);
    } else {
      visual.auraShell.material.opacity = Math.max(0, visual.auraShell.material.opacity - dt * 2.5);
    }
    visual.auraShell.visible = visual.auraShell.material.opacity > 0.005;

    if (visual.extra.ssjLightning) {
      const hasLightning = (visual.charId === 'goku' && visual.formIndex >= 2) || (state.charging && visual.charId === 'goku' && visual.formIndex >= 1);
      visual.extra.ssjLightning.visible = hasLightning && Math.sin(elapsed * 26) > -0.55;
      if (hasLightning) visual.extra.ssjLightning.rotation.y += dt * 12.0;
    }
    if (visual.extra.astdBackAura) {
      const showFlame = visual.charId === 'jinwoo'
        ? (visual.formIndex >= 1 || state.charging || (state.awakenedTimer || 0) > 0 || (state.buffTimer || 0) > 0)
        : (visual.charId === 'kaido'
          ? (visual.formIndex === 1 || (visual.formIndex === 0 && state.charging))
          : (visual.charId === 'naruto'
            ? (visual.formIndex >= 2 || state.charging)
            : (visual.formIndex >= 1 || state.charging)));
      visual.extra.astdBackAura.visible = showFlame;
      if (showFlame) {
        visual.extra.astdBackAura.rotation.y += dt * (state.charging ? 5.5 : 2.2);
        const boost = state.charging ? 1.24 : 1.0;
        const pulseX = boost * (0.96 + Math.sin(elapsed * 14) * 0.1);
        const pulseY = boost * (0.96 + Math.cos(elapsed * 16) * 0.09);
        visual.extra.astdBackAura.scale.set(pulseX, pulseY, pulseX);
      }
    }
    if (visual.extra.sjMonarchCore && visual.extra.sjMonarchCore.visible) {
      const baseSc = visual.extra.sjCoreBaseScale || 1.0;
      const cp = baseSc * (1.0 + Math.sin(elapsed * 7.5) * 0.055);
      visual.extra.sjMonarchCore.scale.set(cp, cp, 1.0);
    }
    if (visual.charId === 'jinwoo' && visual.extra.sjHoloMats && visual.extra.sjHoloMats.length && visual.formIndex >= 1) {
      if (this._monarchHoloTex) {
        this._monarchHoloTex.offset.y = (this._monarchHoloTex.offset.y - dt * 1.15) % 1;
      }
      const baseOp = visual.formIndex >= 2 ? 0.38 : 0.30;
      const holoOp = baseOp + Math.sin(elapsed * 5.2) * 0.08;
      for (let hi = 0; hi < visual.extra.sjHoloMats.length; hi++) {
        visual.extra.sjHoloMats[hi].opacity = holoOp;
      }
    }

    // Kaido All-3-Form Cinematic, Hybrid Beast & Giant Azure Dragon dynamic animations!
    if (visual.charId === 'kaido') {
      // Scroll translucent Homuragumo flame ribbon UVs smoothly
      if (this.kaidoCinematicTexCache && this.kaidoCinematicTexCache.homuragumoRibbon) {
        this.kaidoCinematicTexCache.homuragumoRibbon.offset.x = (this.kaidoCinematicTexCache.homuragumoRibbon.offset.x + dt * 0.42) % 1;
      }

      // Form 0 Cinematic: Yonko Conqueror's Haki Ground Ring + Intermittent Lightning + Cape Rim Wisps!
      if (visual.extra.kaidoForm0Cinematic && visual.extra.kaidoForm0Cinematic.visible) {
        if (visual.extra.kaidoForm0Ring) {
          visual.extra.kaidoForm0Ring.rotation.z -= dt * 0.55;
          const s0 = 0.96 + Math.sin(elapsed * 3.2) * 0.06;
          visual.extra.kaidoForm0Ring.scale.set(s0, s0, 1);
          visual.extra.kaidoForm0Ring.material.opacity = 0.58 + Math.sin(elapsed * 4.0) * 0.14;
        }
        if (visual.extra.kaidoForm0Rim) {
          visual.extra.kaidoForm0Rim.material.opacity = 0.36 + Math.sin(elapsed * 5.2) * 0.12;
          visual.extra.kaidoForm0Rim.scale.set(1.0 + Math.sin(elapsed * 4.2) * 0.06, 1.0 + Math.cos(elapsed * 5.0) * 0.08, 1);
        }
        if (visual.extra.kaidoForm0Lightning && visual.extra.kaidoForm0Lightning.length) {
          visual.extra.kaidoForm0Lightning.forEach((bl) => {
            const flash = Math.sin(elapsed * 13.5 + bl.phase * 3.1) * Math.sin(elapsed * 5.3 + bl.phase);
            bl.mesh.visible = flash > 0.38;
          });
        }
      }

      // Form 1 Cinematic: Hybrid Azure Tail, Haki Club, Orbiting Homuragumo Ribbons, Scale Lightning & Emperor Ground Ring!
      if (visual.extra.kaidoTailGroup && visual.extra.kaidoTailGroup.visible) {
        visual.extra.kaidoTailGroup.rotation.y = Math.sin(elapsed * 4.6) * 0.34;
        visual.extra.kaidoTailGroup.rotation.x = Math.sin(elapsed * 2.8) * 0.08;
      }
      if (visual.extra.kaidoClubHaki && visual.extra.kaidoClubHaki.visible) {
        visual.extra.kaidoClubHaki.rotation.y += dt * 7.5;
      }
      if (visual.extra.kaidoHybridRing && visual.extra.kaidoHybridRing.visible) {
        visual.extra.kaidoHybridRing.rotation.z += dt * 0.95;
        const sh = 0.98 + Math.sin(elapsed * 4.5) * 0.07;
        visual.extra.kaidoHybridRing.scale.set(sh, sh, 1);
      }
      if (visual.extra.kaidoShoulderClouds && visual.extra.kaidoShoulderClouds.visible) {
        visual.extra.kaidoShoulderClouds.position.y = Math.sin(elapsed * 3.6) * 0.05;
        if (visual.extra.kaidoHybridRibbons && visual.extra.kaidoHybridRibbons.length >= 2) {
          visual.extra.kaidoHybridRibbons[0].rotation.y += dt * 1.45;
          visual.extra.kaidoHybridRibbons[1].rotation.y -= dt * 1.25;
        }
      }
      if (visual.extra.kaidoHybridLightning && visual.extra.kaidoHybridLightning.length && visual.formIndex === 1) {
        visual.extra.kaidoHybridLightning.forEach((bl) => {
          const flash = Math.sin(elapsed * 16.0 + bl.phase * 2.7) * Math.cos(elapsed * 6.4 + bl.phase);
          bl.mesh.visible = flash > 0.22;
        });
      }

      // Form 2 Cinematic: Living GPU Serpentine Undulation + Swirling Homuragumo Vortex + Sky Lightning + Embers + Storm Disc!
      if ((visual.formIndex === 2 || state.formIndex === 2) && visual.extra.kaidoDragonRoot && visual.extra.kaidoDragonRoot.visible) {
        const dr = visual.extra.kaidoDragonRoot;
        const isAtk = state.anim === 'attack' || state.anim === 'skill' || state.anim === 'cast_beam' || state.anim === 'ultimate';
        const isHit = state.anim === 'hit';
        const isKO = state.anim === 'ko';
        const speedXZ = state.vel ? Math.hypot(state.vel.x || 0, state.vel.z || 0) : 0;
        const isFlying = state.anim === 'run' || state.anim === 'dash' || speedXZ > 1.2 || isAtk;

        // Advance GPU serpentine wave CONTINUOUSLY in BOTH idle (3.6 rad/s, amp 0.95) AND flying (7.2 rad/s, amp 1.45)!
        if (visual.extra.kaidoDragonUniforms) {
          const du = visual.extra.kaidoDragonUniforms;
          const waveSpeed = isKO ? 0.8 : (isFlying ? 7.2 : 3.6);
          const targetAmp = isKO ? 0.25 : (isFlying ? 1.45 : 0.95);
          du.uDragonWave.value += dt * waveSpeed;
          du.uDragonAmp.value += (targetAmp - du.uDragonAmp.value) * Math.min(1, dt * 6);
        }

        const tgtY = isKO ? -1.8 : (Math.sin(elapsed * (isFlying ? 3.8 : 2.3)) * (isFlying ? 0.62 : 0.44) + (isAtk ? 0.38 : 0));
        const tgtZ = isAtk ? 1.85 : (isHit ? -1.1 : 0);
        const tgtRx = isKO ? 0.35 : (isAtk ? 0.14 : (isHit ? -0.16 : Math.sin(elapsed * (isFlying ? 2.8 : 1.6)) * (isFlying ? 0.08 : 0.045)));
        const tgtRy = Math.sin(elapsed * (isFlying ? 2.4 : 1.3)) * (isFlying ? 0.15 : 0.06);
        const tgtRz = Math.sin(elapsed * (isFlying ? 3.2 : 1.8)) * (isFlying ? 0.11 : 0.05);
        dr.position.y += (tgtY - dr.position.y) * Math.min(1, dt * 8);
        dr.position.z += (tgtZ - dr.position.z) * Math.min(1, dt * 10);
        dr.rotation.x += (tgtRx - dr.rotation.x) * Math.min(1, dt * 8);
        dr.rotation.y += (tgtRy - dr.rotation.y) * Math.min(1, dt * 8);
        dr.rotation.z += (tgtRz - dr.rotation.z) * Math.min(1, dt * 8);

        if (visual.extra.kaidoDragonClouds && visual.extra.kaidoDragonClouds.length) {
          visual.extra.kaidoDragonClouds.forEach((cl, ci) => {
            cl.rotation.y += dt * (isFlying ? 1.85 : 1.05) * (ci % 2 === 0 ? 1 : -1);
          });
        }
        if (visual.extra.kaidoDragonLightning && visual.extra.kaidoDragonLightning.length) {
          visual.extra.kaidoDragonLightning.forEach((bl) => {
            const flash = Math.sin(elapsed * 18.0 + bl.phase * 3.4) * Math.sin(elapsed * 6.8 + bl.phase);
            bl.mesh.visible = flash > (isFlying ? 0.15 : 0.30);
          });
        }
        if (visual.extra.kaidoDragonEmbers && visual.extra.kaidoDragonEmbers.length) {
          visual.extra.kaidoDragonEmbers.forEach((em) => {
            const cycle = ((elapsed * em.speed + em.phase) % 2.4) / 2.4;
            em.mesh.position.set(
              em.bx + Math.sin(elapsed * 3.2 + em.phase) * 0.85,
              em.by + cycle * 4.2,
              em.bz - cycle * (isFlying ? 3.8 : 1.4)
            );
            const s = (1.0 - cycle * 0.72);
            em.mesh.scale.setScalar(Math.max(0.15, s));
          });
        }
        if (visual.extra.kaidoDragonStormDisc) {
          visual.extra.kaidoDragonStormDisc.rotation.z += dt * (isFlying ? 1.45 : 0.78);
        }
        if (visual.extra.kaidoDragonGlowMats && visual.extra.kaidoDragonGlowMats.length) {
          visual.extra.kaidoDragonGlowMats.forEach((gm) => {
            gm.mat.emissiveIntensity = gm.base + Math.sin(elapsed * 6.0) * gm.amp;
          });
        }
        return;
      }
    }

    // Asta (Black Clover / ABA) Dynamic Devil Wings, Devil Tail, Black Divider Sword Scale & Anti-Magic Auras!
    if (visual.charId === 'asta') {
      const isF1 = visual.formIndex >= 1;
      const isAction = state.anim === 'attack' || state.anim === 'skill' || state.anim === 'dash' || !state.onGround || state.anim === 'ultimate';
      const flapFreq = isAction ? 11.5 : 4.2;
      const flapAmp = isAction ? 0.42 : 0.20;

      // Dynamic organic flapping on Big Devil Wing (fanned dramatically outward so serrated wing silhouette pops in front view!) & counter-flap on Mini Wing!
      if (visual.extra.astaBigWingPivot && visual.extra.astaBigWingPivot.visible) {
        visual.extra.astaBigWingPivot.rotation.y = 0.62 + Math.sin(elapsed * flapFreq) * flapAmp;
        visual.extra.astaBigWingPivot.rotation.z = 0.24 + Math.cos(elapsed * flapFreq * 0.85) * (flapAmp * 0.45);
        visual.extra.astaBigWingPivot.rotation.x = -0.10;
      }
      if (visual.extra.astaMiniWingPivot && visual.extra.astaMiniWingPivot.visible) {
        visual.extra.astaMiniWingPivot.rotation.y = -0.45 - Math.sin(elapsed * flapFreq + 0.5) * (flapAmp * 0.65);
        visual.extra.astaMiniWingPivot.rotation.z = -0.18 - Math.cos(elapsed * flapFreq * 0.85) * (flapAmp * 0.32);
      }
      // Sleek curved serpentine whip swish on proportional Devil Tail (0.55x scale, angled downward-back)!
      if (visual.extra.astaTailPivot && visual.extra.astaTailPivot.visible) {
        visual.extra.astaTailPivot.rotation.y = Math.sin(elapsed * 5.6) * 0.42;
        visual.extra.astaTailPivot.rotation.x = 0.25 + Math.cos(elapsed * 3.8) * 0.14;
      }
      // Black Divider colossal Demon-Slayer Sword enlargement (smooth lerp up to 2.5x when state.astaDividerTimer > 0!)
      const divActive = ((state.astaDividerTimer || 0) > 0) || ((visual.extra.astaDividerTimer || 0) > 0);
      if ((visual.extra.astaDividerTimer || 0) > 0) {
        visual.extra.astaDividerTimer = Math.max(0, visual.extra.astaDividerTimer - dt);
      }
      const targetSwordScale = divActive ? 2.5 : (isF1 ? 1.08 : 1.0);
      visual.extra.astaDividerScale = (visual.extra.astaDividerScale || 1.0) + (targetSwordScale - (visual.extra.astaDividerScale || 1.0)) * Math.min(1, dt * 14);
      if (visual.extra.astaSwordPivot) {
        visual.extra.astaSwordPivot.scale.setScalar(visual.extra.astaDividerScale);
      }
      if (visual.extra.astaSwordAura && visual.extra.astaSwordAuraMat) {
        visual.extra.astaSwordAura.visible = isF1 || divActive;
        if (visual.extra.astaSwordAura.visible) {
          const baseOp = divActive ? 0.85 : 0.56;
          visual.extra.astaSwordAuraMat.opacity = Math.min(0.95, baseOp + Math.sin(elapsed * 16) * 0.14);
        }
      }
      // Form 0 & Form 1 Ground Sigils, Devil Eye Pulse, Demon Arm Aura & Anti-Magic Lightning!
      if (visual.extra.astaForm0Ring && visual.extra.astaForm0Ring.visible) {
        visual.extra.astaForm0Ring.rotation.z -= dt * 0.65;
        visual.extra.astaForm0Ring.material.opacity = (isAction || state.charging) ? 0.78 : (0.42 + Math.sin(elapsed * 3.6) * 0.10);
      }
      if (visual.extra.astaFiveLeafRing && visual.extra.astaFiveLeafRing.visible) {
        visual.extra.astaFiveLeafRing.rotation.z += dt * 1.05;
        const s5 = 0.96 + Math.sin(elapsed * 4.8) * 0.06;
        visual.extra.astaFiveLeafRing.scale.set(s5, s5, 1);
      }
      if (visual.extra.astaDemonArmAura && visual.extra.astaDemonArmAura.visible) {
        visual.extra.astaDemonArmAura.rotation.y += dt * 6.2;
      }
      if (visual.extra.astaDevilEyeFlare && visual.extra.astaDevilEyeFlare.visible) {
        const ef = 0.92 + Math.sin(elapsed * 14.0) * 0.14;
        visual.extra.astaDevilEyeFlare.scale.set(ef, ef, 1);
      }
      if (visual.extra.astaLightning && visual.extra.astaLightning.length && isF1) {
        visual.extra.astaLightning.forEach((bl) => {
          const flash = Math.sin(elapsed * 17.0 + bl.phase * 2.9) * Math.cos(elapsed * 6.8 + bl.phase);
          bl.mesh.visible = flash > (isAction ? 0.12 : 0.28);
        });
      }
    }

    // Levi Ackerman dynamic Scout cloak sway, Ackerman steam aura & Beyblade buzzsaw spin!
    if (visual.charId === 'levi') {
      const isF1 = visual.formIndex >= 1;
      const isMoving = state.anim === 'run' || state.anim === 'dash' || !state.onGround;
      const isAction = state.anim === 'attack' || state.anim === 'skill' || state.anim === 'ultimate';
      const billow = isMoving ? 0.56 : (isAction ? 0.42 : 0.14);
      const swayFreq = isMoving ? 10.5 : 2.8;
      if (visual.extra.leviCloakPivot) {
        visual.extra.leviCloakPivot.rotation.x = billow + Math.sin(elapsed * swayFreq) * (isMoving ? 0.14 : 0.05);
      }
      if (visual.extra.leviCapeLeft) {
        visual.extra.leviCapeLeft.rotation.z = -(isMoving ? 0.24 : 0.06) + Math.sin(elapsed * swayFreq + 0.6) * 0.08;
      }
      if (visual.extra.leviCapeRight) {
        visual.extra.leviCapeRight.rotation.z = (isMoving ? 0.24 : 0.06) - Math.sin(elapsed * swayFreq + 0.6) * 0.08;
      }
      if (visual.extra.leviBladeAuraMat) {
        const tgtOp = isF1 ? (isAction ? 0.78 : 0.48 + Math.sin(elapsed * 10) * 0.10) : (isAction ? 0.34 : 0.0);
        visual.extra.leviBladeAuraMat.opacity += (tgtOp - visual.extra.leviBladeAuraMat.opacity) * Math.min(1, dt * 14);
      }
      if (visual.extra.leviSteamRing && visual.extra.leviSteamRing.material) {
        visual.extra.leviSteamRing.visible = isF1 || isMoving || state.charging;
        if (visual.extra.leviSteamRing.visible) {
          const s = isF1 ? (0.95 + Math.sin(elapsed * 7) * 0.14) : 0.85;
          visual.extra.leviSteamRing.scale.set(s, s, 1);
          visual.extra.leviSteamRing.material.opacity = isF1 ? 0.38 : 0.16;
          visual.extra.leviSteamRing.rotation.z += dt * (isF1 ? 3.2 : 1.4);
        }
      }
      // Beyblade sawblade spin during skill spin timer!
      if ((state.leviSpinTimer || 0) > 0 && visual.rigRoot) {
        visual.rigRoot.rotation.y += dt * 28.0;
        visual.rigRoot.rotation.z = Math.sin(elapsed * 18) * 0.22;
      } else if (visual.rigRoot) {
        visual.rigRoot.rotation.y *= Math.max(0, 1 - dt * 18);
        visual.rigRoot.rotation.z *= Math.max(0, 1 - dt * 18);
      }
    }

    if (visual.extra.kuramaTails.length && visual.formIndex > 0) {
      visual.extra.kuramaTails.forEach((tail, idx) => {
        if (tail.visible) tail.rotation.y = Math.sin(elapsed * 6.5 + idx * 0.75) * 0.35;
      });
    }

    if (visual.extra.babylonPortals.length) {
      visual.extra.babylonPortals.forEach((pt, idx) => {
        pt.rotation.z = elapsed * (idx % 2 === 0 ? 2.4 : -2.4);
      });
    }
    if (visual.extra.eaWeapon && visual.extra.eaWeapon.visible) {
      visual.extra.eaWeapon.rotation.y += dt * 3.2;
    }

    // Gilgamesh Immortal / One-Shot Golden Sphere (HP <= 30%!)
    if (visual.extra.immortalDome) {
      const imm = (state.gilgameshImmortalTimer || 0) > 0;
      visual.extra.immortalDome.material.opacity = imm ? 0.55 + Math.sin(elapsed * 18) * 0.15 : 0;
      visual.extra.immortalDome.visible = visual.extra.immortalDome.material.opacity > 0.005;
      if (imm) {
        visual.extra.immortalDome.rotation.y += dt * 3.5;
        visual.extra.immortalDome.rotation.x += dt * 1.8;
      }
    }

    if (visual.extra.guardShield) {
      const targetOp = state.blocking || state.invulnerable > 0 ? 0.48 : 0;
      visual.extra.guardShield.material.opacity += (targetOp - visual.extra.guardShield.material.opacity) * Math.min(1, dt * 12);
      visual.extra.guardShield.visible = visual.extra.guardShield.material.opacity > 0.005;
      if (visual.extra.guardShield.visible) {
        visual.extra.guardShield.rotation.y += dt * 2.5;
      }
    }

    // Smooth procedural motion for Online GLB models
    if (visual.usingGLB && visual.glbRoot) {
      const g = visual.glbRoot;
      let rx = 0, rz = 0, py = 0;
      if (state.anim === 'run') {
        rx = 0.15;
        py = Math.abs(Math.sin(elapsed * 14)) * 0.14;
      } else if (state.anim === 'attack') {
        rx = 0.22;
        rz = Math.sin(state.animTimer * 26) * 0.2;
      } else if (state.anim === 'hit') {
        rx = -0.28;
      } else if (state.anim === 'ko') {
        rx = -Math.PI / 2;
        py = 0.3;
      } else {
        py = Math.sin(elapsed * 3) * 0.03;
      }
      g.rotation.x += (rx - g.rotation.x) * Math.min(1, dt * 14);
      g.rotation.z += (rz - g.rotation.z) * Math.min(1, dt * 14);
      g.position.y += (py - g.position.y) * Math.min(1, dt * 14);
      return;
    }

    // Smooth Articulated Rig Animations
    const p = visual.parts;
    const lerp = (cur, tgt, spd = 15) => cur + (tgt - cur) * Math.min(1, dt * spd);

    const baseHipY = visual.charId === 'levi' ? 1.54 : 1.06;
    let hipY = baseHipY, torsoRx = 0, torsoRy = 0;
    let lArmRx = 0.15, rArmRx = 0.15, lArmRz = 0.14, rArmRz = -0.14;
    let lLegRx = 0, rLegRx = 0;

    if (state.anim === 'ko') {
      hipY = 0.42; torsoRx = -Math.PI / 2; lArmRz = 0.8; rArmRz = -0.8;
    } else if (state.anim === 'hit') {
      torsoRx = -0.34; lArmRx = -0.68; rArmRx = -0.68;
    } else if (state.charging) {
      // Iconic Anime Ki-Charging Power-Up Stance ([G] Váº­n CÃ´ng!)
      hipY = baseHipY - 0.12 + Math.sin(elapsed * 28) * 0.03;
      torsoRx = -0.14;
      lArmRx = -0.55;
      rArmRx = -0.55;
      lArmRz = 0.62;
      rArmRz = -0.62;
      lLegRx = -0.22;
      rLegRx = 0.22;
    } else if (state.blocking) {
      torsoRx = 0.12; lArmRx = -1.35; rArmRx = -1.35; lArmRz = -0.52; rArmRz = 0.52;
    } else if (state.anim === 'gil_point_away') {
      // Exact ABA Exterminate / Rapid Fire pose: Gilgamesh looks arrogantly away while pointing forward!
      torsoRy = -0.68;
      torsoRx = -0.04;
      rArmRx = -1.52;
      rArmRz = -0.58;
      lArmRx = 0.14;
      lArmRz = 0.22;
      lLegRx = -0.06;
      rLegRx = 0.06;
    } else if (state.anim === 'gil_zasshu_turn') {
      // Exact ABA ZASSHU! counter pose: Turns his back 180Â° disdainfully calling opponent "Mongrel"!
      torsoRy = Math.PI * 0.94;
      torsoRx = -0.05;
      lArmRx = -0.45; lArmRz = -0.32;
      rArmRx = -0.45; rArmRz = 0.32;
    } else if (state.anim === 'gil_enuma_charge') {
      // Exact ABA Enuma Elish pose: Levitates high holding spinning Ea straight ABOVE HIS HEAD!
      hipY = baseHipY + 0.14;
      torsoRx = -0.14;
      torsoRy = -0.18;
      lArmRx = -2.92;
      lArmRz = 0.18;
      rArmRx = 0.12;
      rArmRz = -0.35;
      lLegRx = 0.22;
      rLegRx = -0.18;
    } else if (state.anim === 'cast_beam' || state.anim === 'ultimate') {
      torsoRx = 0.12; lArmRx = -1.55; rArmRx = -1.55; lArmRz = -0.2; rArmRz = 0.2;
      hipY = baseHipY + 0.04 + Math.sin(elapsed * 20) * 0.05;
    } else if (state.anim === 'attack' || state.anim === 'skill') {
      const swing = Math.sin(state.animTimer * 24);
      const odd = (state.comboStep || 0) % 2 === 1;
      if (visual.charId === 'gilgamesh') {
        // Regal King of Heroes commanding spatial portals with poised arm gesture!
        torsoRy = odd ? -0.18 : 0.18;
        torsoRx = -0.04;
        if (odd) { rArmRx = -1.35; rArmRz = -0.25; lArmRx = 0.08; lArmRz = 0.15; }
        else { lArmRx = -1.35; lArmRz = 0.25; rArmRx = 0.08; rArmRz = -0.15; }
        lLegRx = -0.06; rLegRx = 0.06;
      } else if (visual.charId === 'jinwoo') {
        // High-speed dual-dagger assassin X-slash!
        torsoRy = odd ? -0.62 : 0.62;
        torsoRx = 0.28;
        lArmRx = -1.55 + swing * 0.95;
        rArmRx = -1.55 - swing * 0.95;
        lArmRz = 0.36; rArmRz = -0.36;
        lLegRx = -0.30; rLegRx = 0.30;
      } else if (visual.charId === 'kaido') {
        // Brutal Yonko Hassaikai Kanabo heavy smash with lArm (non-tattooed right arm)!
        torsoRy = odd ? -0.58 : 0.68;
        torsoRx = 0.24;
        lArmRx = -1.85 + swing * 1.15;
        lArmRz = odd ? -0.28 : 0.42;
        rArmRx = -0.45; rArmRz = 0.32;
        lLegRx = -0.26; rLegRx = 0.26;
      } else if (visual.charId === 'asta') {
        // Heavy Demon-Slayer Greatsword cleaving swing with lArm (Anti-Magic Right Arm)!
        const divSwing = (state.astaDividerTimer || 0) > 0;
        torsoRy = divSwing ? 0.22 : (odd ? -0.64 : 0.72);
        torsoRx = divSwing ? 0.34 : 0.24;
        lArmRx = divSwing ? (-2.25 + swing * 1.45) : (-1.92 + swing * 1.25);
        lArmRz = odd ? -0.22 : 0.36;
        rArmRx = -0.52; rArmRz = 0.28;
        lLegRx = -0.28; rLegRx = 0.28;
      } else if (visual.charId === 'levi') {
        // Ultra-fast reverse-grip dual ultrahard blade crisscross slash!
        torsoRy = odd ? -0.78 : 0.78;
        torsoRx = 0.26;
        lArmRx = odd ? (-1.85 + swing * 1.15) : (-0.95 - swing * 0.90);
        rArmRx = odd ? (-0.95 - swing * 0.90) : (-1.85 + swing * 1.15);
        lArmRz = odd ? -0.55 : 0.48;
        rArmRz = odd ? -0.48 : 0.55;
        lLegRx = -0.34; rLegRx = 0.34;
      } else {
        torsoRy = odd ? -0.55 : 0.55;
        torsoRx = 0.2;
        if (odd) { rArmRx = -1.65 + swing * 0.65; lArmRx = 0.35; }
        else { lArmRx = -1.65 + swing * 0.65; rArmRx = -0.85 + swing * 0.4; }
        lLegRx = -0.28; rLegRx = 0.28;
      }
    } else if (state.anim === 'dash') {
      // Sleek forward-leaning anime flash-step / shunpo dash pose for [Q] Dash!
      hipY = baseHipY - 0.08;
      torsoRx = 0.42;
      torsoRy = 0.0;
      lArmRx = 0.85; lArmRz = -0.28;
      rArmRx = 0.85; rArmRz = 0.28;
      lLegRx = -0.58;
      rLegRx = 0.62;
    } else if (!state.onGround) {
      hipY = baseHipY + 0.1; lLegRx = 0.45; rLegRx = -0.32; lArmRx = -0.58; rArmRx = -0.58; lArmRz = 0.42; rArmRz = -0.42;
    } else if (state.anim === 'run') {
      const cyc = elapsed * 13.5;
      torsoRx = 0.2;
      hipY = baseHipY + Math.abs(Math.sin(cyc)) * 0.1;
      lLegRx = Math.sin(cyc) * 0.82;
      rLegRx = -Math.sin(cyc) * 0.82;
      lArmRx = -Math.sin(cyc) * 0.74;
      rArmRx = Math.sin(cyc) * 0.74;
    } else {
      // Gear 4 Boundman continuously bounces elastically on the ground!
      const isBoundman = visual.charId === 'luffy' && visual.formIndex === 2;
      const isGilgamesh = visual.charId === 'gilgamesh';
      const isJinWoo = visual.charId === 'jinwoo';
      const isKaido = visual.charId === 'kaido';
      const isAsta = visual.charId === 'asta';
      const isLevi = visual.charId === 'levi';
      const b = Math.sin(elapsed * (isBoundman ? 8.5 : 3.4));
      hipY = baseHipY - 0.02 + (isBoundman ? Math.abs(b) * 0.24 : b * 0.035);
      if (isGilgamesh) {
        // Regal, proud, unbothered King of Heroes standing stance!
        torsoRy = 0.04;
        torsoRx = -0.04;
        lArmRx = visual.formIndex >= 1 ? -0.22 + b * 0.03 : 0.04 + b * 0.03;
        rArmRx = 0.05 - b * 0.03;
        lArmRz = 0.11;
        rArmRz = -0.11;
        lLegRx = -0.04;
        rLegRx = 0.04;
      } else if (isJinWoo) {
        // Shadow Monarch cool low-ready outward dual-dagger assassin stance (arms clear of torso!)
        torsoRy = -0.10;
        torsoRx = 0.04;
        lArmRx = -0.12 + b * 0.03;
        rArmRx = -0.18 - b * 0.03;
        lArmRz = -0.14;
        rArmRz = 0.14;
        lLegRx = -0.08;
        rLegRx = 0.10;
      } else if (isKaido) {
        // Imposing Yonko stance holding Hassaikai Kanabo cleanly outward-left in lArm (ZERO overlap with P2!)
        torsoRy = 0.10;
        torsoRx = 0.03;
        lArmRx = -0.18 - b * 0.04;
        rArmRx = 0.08 + b * 0.03;
        lArmRz = -0.20;
        rArmRz = 0.14;
        lLegRx = -0.06;
        rLegRx = 0.06;
      } else if (isAsta) {
        // Heroic Black Bulls stance holding Demon-Slayer Greatsword poised outward-left in lArm (ZERO clipping/overlap!)
        torsoRy = 0.12;
        torsoRx = 0.04;
        lArmRx = -0.24 - b * 0.04;
        rArmRx = 0.12 + b * 0.03;
        lArmRz = -0.22;
        rArmRz = 0.16;
        lLegRx = -0.08;
        rLegRx = 0.08;
      } else if (isLevi) {
        // Calm, deadly Captain Levi standing pose matching model_Levi.webp (arms angled outward clear of ODM scabbards!)
        torsoRy = -0.04;
        torsoRx = 0.02;
        lArmRx = 0.06 + b * 0.02;
        rArmRx = -0.06 - b * 0.02;
        lArmRz = -0.24;
        rArmRz = 0.24;
        lLegRx = -0.03;
        rLegRx = 0.03;
      } else {
        torsoRy = 0.16;
        lArmRx = -0.52 + b * 0.05;
        rArmRx = -0.72 - b * 0.05;
        lArmRz = 0.2; rArmRz = -0.2;
        lLegRx = -0.1; rLegRx = 0.12;
      }
    }

    p.hips.position.y = lerp(p.hips.position.y, hipY);
    p.torso.rotation.x = lerp(p.torso.rotation.x, torsoRx);
    p.torso.rotation.y = lerp(p.torso.rotation.y, torsoRy);
    p.leftArm.rotation.x = lerp(p.leftArm.rotation.x, lArmRx, 18);
    p.rightArm.rotation.x = lerp(p.rightArm.rotation.x, rArmRx, 18);
    p.leftArm.rotation.z = lerp(p.leftArm.rotation.z, lArmRz, 16);
    p.rightArm.rotation.z = lerp(p.rightArm.rotation.z, rArmRz, 16);
    p.leftLeg.rotation.x = lerp(p.leftLeg.rotation.x, lLegRx, 16);
    p.rightLeg.rotation.x = lerp(p.rightLeg.rotation.x, rLegRx, 16);
  }
}

window.AnimeArena.modelFactory = new CharacterModelFactory();
