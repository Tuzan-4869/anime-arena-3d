// ============================================================
// ANIME MULTIVERSE CLASH 3D — Combat, Projectiles, Summons & 3D VFX
// ============================================================
window.AnimeArena = window.AnimeArena || {};

// ============================================================
// ZERO-ALLOCATION OBJECT-POOLED VFX SYSTEM (60 FPS SAFE)
// Pre-allocates Hit Sparks, Impact Flash Stars, Dust Puffs,
// Shockwave Rings, and Curved Tapered Ribbon Attack Trails.
// ============================================================
class VFXPool {
  constructor(scene, opts = {}) {
    this.scene = scene;
    this.root = new THREE.Group();
    this.root.name = 'CombatVFXPool';
    this.scene.add(this.root);

    // Scratch math objects (zero per-frame allocations)
    this._up = new THREE.Vector3(0, 1, 0);
    this._fwdZ = new THREE.Vector3(0, 0, 1);
    this._tmpDir = new THREE.Vector3();
    this._tmpRight = new THREE.Vector3();
    this._tmpUp = new THREE.Vector3();
    this._tmpCol = new THREE.Color();

    // Shared procedural textures (created ONCE at construction)
    this.dustTex = this._createDustTexture();
    this.ringTex = this._createRingTexture();
    this.flashTex = this._createFlashStarTexture();
    this.ribbonTex = this._createRibbonTexture();

    // 1. HIT SPARK POOL (~128 razor-sharp stretched energy sparks, HDR + Additive)
    const sparkCount = opts.sparkCount || 128;
    this.sparkGeo = new THREE.OctahedronGeometry(0.14, 0);
    this.sparkGeo.scale(0.36, 4.4, 0.36);
    this.sparks = [];
    this.activeSparks = [];
    this._sparkCursor = 0;
    for (let i = 0; i < sparkCount; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false
      });
      const mesh = new THREE.Mesh(this.sparkGeo, mat);
      mesh.visible = false;
      mesh.frustumCulled = false;
      this.root.add(mesh);
      this.sparks.push({
        mesh,
        mat,
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 0.25,
        drag: 3.5,
        gravity: 16,
        baseScale: 1,
        active: false
      });
    }

    // 2. IMPACT FLASH STAR POOL (~16 crisp white-gold hit stars, HDR + Additive)
    const flashCount = opts.flashCount || 16;
    this.flashes = [];
    this.activeFlashes = [];
    this._flashCursor = 0;
    for (let i = 0; i < flashCount; i++) {
      const mat = new THREE.SpriteMaterial({
        map: this.flashTex,
        color: 0xffffff,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false
      });
      const sprite = new THREE.Sprite(mat);
      sprite.visible = false;
      sprite.frustumCulled = false;
      this.root.add(sprite);
      this.flashes.push({
        sprite,
        mat,
        life: 0,
        maxLife: 0.11,
        baseScale: 3.0,
        spin: 0,
        active: false
      });
    }

    // 3. DUST PUFF POOL (~56 soft radial ground dust puffs, non-bloomed soft alpha)
    const dustCount = opts.dustCount || 56;
    this.dusts = [];
    this.activeDusts = [];
    this._dustCursor = 0;
    for (let i = 0; i < dustCount; i++) {
      const mat = new THREE.SpriteMaterial({
        map: this.dustTex,
        color: 0xd8cfc2,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        toneMapped: true
      });
      const sprite = new THREE.Sprite(mat);
      sprite.visible = false;
      sprite.frustumCulled = false;
      this.root.add(sprite);
      this.dusts.push({
        sprite,
        mat,
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 0.65,
        startScale: 1.0,
        endScale: 3.2,
        peakOpacity: 0.55,
        drag: 2.6,
        spin: 0,
        active: false
      });
    }

    // 4. SHOCKWAVE RING POOL (~20 luminous expanding rings, HDR + Additive)
    const ringCount = opts.ringCount || 20;
    this.ringGeo = new THREE.PlaneGeometry(2, 2);
    this.rings = [];
    this.activeRings = [];
    this._ringCursor = 0;
    for (let i = 0; i < ringCount; i++) {
      const mat = new THREE.MeshBasicMaterial({
        map: this.ringTex,
        color: 0xffffff,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false
      });
      const mesh = new THREE.Mesh(this.ringGeo, mat);
      mesh.visible = false;
      mesh.frustumCulled = false;
      this.root.add(mesh);
      this.rings.push({
        mesh,
        mat,
        life: 0,
        maxLife: 0.45,
        startScale: 0.6,
        maxRadius: 10,
        peakOpacity: 0.95,
        active: false
      });
    }

    // 5. CURVED TAPERED RIBBON TRAIL POOL (~24 sweeping attack trails, HDR + Additive)
    const ribbonCount = opts.ribbonCount || 24;
    this.ribbonGeo = this._createTaperedRibbonGeometry();
    this.ribbons = [];
    this.activeRibbons = [];
    this._ribbonCursor = 0;
    for (let i = 0; i < ribbonCount; i++) {
      const mat = new THREE.MeshBasicMaterial({
        map: this.ribbonTex,
        color: 0xffffff,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false
      });
      const mesh = new THREE.Mesh(this.ribbonGeo, mat);
      mesh.rotation.order = 'YXZ';
      mesh.visible = false;
      mesh.frustumCulled = false;
      this.root.add(mesh);
      this.ribbons.push({
        mesh,
        mat,
        life: 0,
        maxLife: 0.15,
        radius: 2.1,
        mirror: 1,
        spinRate: 4.0,
        peakOpacity: 0.95,
        vel: new THREE.Vector3(),
        active: false
      });
    }
  }

  _createDustTexture() {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 128, 128);
    // Layered soft cloud lobes for stylized anime ground dust
    const lobes = [
      [64, 64, 58, 0.72],
      [48, 56, 36, 0.42],
      [80, 58, 34, 0.40],
      [62, 76, 38, 0.36]
    ];
    for (let i = 0; i < lobes.length; i++) {
      const [cx, cy, r, a] = lobes[i];
      const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, r);
      g.addColorStop(0, `rgba(255,250,242,${a})`);
      g.addColorStop(0.55, `rgba(232,222,208,${a * 0.55})`);
      g.addColorStop(1, 'rgba(210,198,184,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    return tex;
  }

  _createRingTexture() {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 256, 256);
    const g = ctx.createRadialGradient(128, 128, 36, 128, 128, 126);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.52, 'rgba(255,255,255,0.06)');
    g.addColorStop(0.76, 'rgba(255,255,255,0.55)');
    g.addColorStop(0.87, 'rgba(255,255,255,1.0)');
    g.addColorStop(0.94, 'rgba(255,255,255,0.65)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(128, 128, 126, 0, Math.PI * 2);
    ctx.fill();
    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    return tex;
  }

  _createFlashStarTexture() {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 128, 128);
    // Hot glowing center halo
    const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 54);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.24, 'rgba(255,248,214,0.92)');
    g.addColorStop(0.55, 'rgba(255,214,102,0.35)');
    g.addColorStop(1, 'rgba(255,200,80,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    // Razor 4-point anime impact starburst rays
    ctx.save();
    ctx.translate(64, 64);
    for (let k = 0; k < 2; k++) {
      ctx.save();
      ctx.rotate(k === 0 ? 0 : Math.PI / 4);
      const rayLen = k === 0 ? 62 : 42;
      const rayW = k === 0 ? 7 : 4.5;
      for (let r = 0; r < 2; r++) {
        ctx.rotate(Math.PI / 2);
        const rg = ctx.createLinearGradient(-rayLen, 0, rayLen, 0);
        rg.addColorStop(0, 'rgba(255,240,180,0)');
        rg.addColorStop(0.42, 'rgba(255,252,235,0.85)');
        rg.addColorStop(0.5, 'rgba(255,255,255,1)');
        rg.addColorStop(0.58, 'rgba(255,252,235,0.85)');
        rg.addColorStop(1, 'rgba(255,240,180,0)');
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.moveTo(-rayLen, 0);
        ctx.quadraticCurveTo(0, -rayW, rayLen, 0);
        ctx.quadraticCurveTo(0, rayW, -rayLen, 0);
        ctx.fill();
      }
      ctx.restore();
    }
    ctx.restore();
    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    return tex;
  }

  _createRibbonTexture() {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 64;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 256, 64);
    const img = ctx.createImageData(256, 64);
    const data = img.data;
    for (let y = 0; y < 64; y++) {
      const v = y / 63; // 0 = inner tail edge, 1 = outer blade edge
      // Soft feathered inner side, blazing bright outer blade edge
      const vCore = Math.exp(-Math.pow((v - 0.80) / 0.14, 2));
      const vBody = Math.pow(Math.sin(Math.min(1, v) * Math.PI), 0.75) * (0.35 + 0.65 * v);
      for (let x = 0; x < 256; x++) {
        const u = x / 255; // 0 = trail tail, 1 = leading strike tip
        // Comet tail ramp: fades smoothly from 0 at tail to peak near u=0.84, sharp tip at 1.0
        const uFade = u < 0.86
          ? Math.pow(u / 0.86, 1.45)
          : Math.max(0, 1 - (u - 0.86) / 0.14);
        const alpha = Math.min(1, (vBody * 0.78 + vCore * 0.65) * uFade);
        const idx = (y * 256 + x) * 4;
        // White-hot outer streak tinted by material color
        const hot = Math.min(1, 0.72 + vCore * 0.28);
        data[idx] = Math.round(255 * hot);
        data[idx + 1] = Math.round(255 * hot);
        data[idx + 2] = Math.round(255 * hot);
        data[idx + 3] = Math.round(alpha * 255);
      }
    }
    ctx.putImageData(img, 0, 0);
    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    return tex;
  }

  _createTaperedRibbonGeometry() {
    const segs = 20;
    const arcSpan = Math.PI * 1.14;
    const halfArc = arcSpan * 0.5;
    const positions = new Float32Array((segs + 1) * 2 * 3);
    const uvs = new Float32Array((segs + 1) * 2 * 2);
    const indices = [];

    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const theta = -halfArc + t * arcSpan;
      const sinT = Math.sin(theta);
      const cosT = Math.cos(theta);
      const rOut = 1.0 + Math.sin(t * Math.PI) * 0.10;
      // Tapered curved slash profile: pointed tail -> thick glowing sweep -> razor tip
      const width = 0.025 + Math.pow(Math.sin(t * Math.PI), 0.72) * (0.24 + 0.36 * t);
      const rIn = Math.max(0.16, rOut - width);
      const yLift = Math.sin(t * Math.PI) * 0.05;

      const vIdx = i * 2;
      // Inner vertex
      positions[vIdx * 3] = sinT * rIn;
      positions[vIdx * 3 + 1] = 0;
      positions[vIdx * 3 + 2] = cosT * rIn;
      uvs[vIdx * 2] = t;
      uvs[vIdx * 2 + 1] = 0;
      // Outer vertex
      positions[(vIdx + 1) * 3] = sinT * rOut;
      positions[(vIdx + 1) * 3 + 1] = yLift;
      positions[(vIdx + 1) * 3 + 2] = cosT * rOut;
      uvs[(vIdx + 1) * 2] = t;
      uvs[(vIdx + 1) * 2 + 1] = 1;

      if (i < segs) {
        const a = vIdx;
        const b = vIdx + 1;
        const c = vIdx + 2;
        const d = vIdx + 3;
        indices.push(a, b, c, b, d, c);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  _acquireSlot(pool, activeList, cursorKey) {
    const len = pool.length;
    for (let n = 0; n < len; n++) {
      const idx = (this[cursorKey] + n) % len;
      if (!pool[idx].active) {
        this[cursorKey] = (idx + 1) % len;
        pool[idx].active = true;
        activeList.push(pool[idx]);
        return pool[idx];
      }
    }
    // Pool saturated: recycle next slot in ring buffer with zero allocation
    const slot = pool[this[cursorKey]];
    this[cursorKey] = (this[cursorKey] + 1) % len;
    return slot;
  }

  // Burst directional razor-sharp hit sparks biased along hitDir
  spawnHitSparks(pos, hitDir, color, count = 18, scale = 1.0) {
    this._tmpCol.set(color || '#ffe066');
    // Build orthonormal basis around hitDir so sparks fan out along strike direction
    if (hitDir && hitDir.lengthSq() > 0.0001) {
      this._tmpDir.copy(hitDir).normalize();
    } else {
      this._tmpDir.set(0, 0.35, 1).normalize();
    }
    if (Math.abs(this._tmpDir.y) < 0.92) {
      this._tmpRight.crossVectors(this._up, this._tmpDir).normalize();
    } else {
      this._tmpRight.set(1, 0, 0);
    }
    this._tmpUp.crossVectors(this._tmpDir, this._tmpRight).normalize();

    const n = Math.min(36, Math.max(1, count));
    for (let i = 0; i < n; i++) {
      const s = this._acquireSlot(this.sparks, this.activeSparks, '_sparkCursor');
      // 30% blazing white-gold hot core sparks, 70% vivid HDR character/impact sparks
      const isHotCore = (i % 3 === 0);
      if (isHotCore) {
        s.mat.color.setRGB(1.9, 1.78, 1.32);
      } else {
        s.mat.color.copy(this._tmpCol).multiplyScalar(1.7);
      }
      s.mat.opacity = 1.0;

      // Cone spread biased strongly along hitDir (plus a few crisp ricochet sparks)
      const isRicochet = (i >= n - 3);
      const fwdSpeed = (isRicochet ? -(6 + Math.random() * 10) : (14 + Math.random() * 22)) * scale;
      const spreadAng = Math.random() * Math.PI * 2;
      const spreadMag = (4 + Math.random() * 14) * scale;
      const cosA = Math.cos(spreadAng) * spreadMag;
      const sinA = Math.sin(spreadAng) * spreadMag;

      s.vel.set(
        this._tmpDir.x * fwdSpeed + this._tmpRight.x * cosA + this._tmpUp.x * sinA,
        this._tmpDir.y * fwdSpeed + this._tmpRight.y * cosA + this._tmpUp.y * sinA + (2.5 + Math.random() * 5.5),
        this._tmpDir.z * fwdSpeed + this._tmpRight.z * cosA + this._tmpUp.z * sinA
      );

      s.mesh.position.set(
        pos.x + (Math.random() - 0.5) * 0.45,
        pos.y + (Math.random() - 0.5) * 0.45,
        pos.z + (Math.random() - 0.5) * 0.45
      );
      s.life = s.maxLife = 0.18 + Math.random() * 0.22;
      s.drag = 3.2 + Math.random() * 2.2;
      s.gravity = 18;
      s.baseScale = (0.7 + Math.random() * 0.65) * scale;
      s.mesh.visible = true;

      // Orient immediately on frame 0 so even frame-1 hitstop shows razor directional streaks!
      const spd = s.vel.length();
      if (spd > 0.05) {
        this._tmpDir.copy(s.vel).multiplyScalar(1 / spd);
        if (this._tmpDir.y < -0.999) s.mesh.quaternion.set(1, 0, 0, 0);
        else s.mesh.quaternion.setFromUnitVectors(this._up, this._tmpDir);
        const stretch = Math.min(2.6, Math.max(0.5, spd * 0.068)) * s.baseScale;
        s.mesh.scale.set(s.baseScale, stretch, s.baseScale);
      }
      // Restore _tmpDir for next spark in loop
      if (hitDir && hitDir.lengthSq() > 0.0001) {
        this._tmpDir.copy(hitDir).normalize();
      } else {
        this._tmpDir.set(0, 0.35, 1).normalize();
      }
    }
  }

  // Omnidirectional spark burst (replaces allocating spawnBurst)
  spawnRadialSparks(pos, color, count = 16, speedScale = 1.0) {
    this._tmpCol.set(color || '#ffffff');
    const n = Math.min(34, Math.max(1, count));
    for (let i = 0; i < n; i++) {
      const s = this._acquireSlot(this.sparks, this.activeSparks, '_sparkCursor');
      if (i % 4 === 0) {
        s.mat.color.setRGB(1.8, 1.72, 1.45);
      } else {
        s.mat.color.copy(this._tmpCol).multiplyScalar(1.6);
      }
      s.mat.opacity = 1.0;

      const theta = Math.random() * Math.PI * 2;
      const phi = (Math.random() - 0.25) * Math.PI * 0.85;
      const spd = (10 + Math.random() * 18) * speedScale;
      s.vel.set(
        Math.cos(theta) * Math.cos(phi) * spd,
        Math.sin(phi) * spd + 4.0,
        Math.sin(theta) * Math.cos(phi) * spd
      );
      s.mesh.position.set(
        pos.x + (Math.random() - 0.5) * 0.5,
        pos.y + (Math.random() - 0.5) * 0.5,
        pos.z + (Math.random() - 0.5) * 0.5
      );
      s.life = s.maxLife = 0.24 + Math.random() * 0.22;
      s.drag = 2.8;
      s.gravity = 18;
      s.baseScale = 0.65 + Math.random() * 0.6;
      s.mesh.visible = true;

      const vLen = s.vel.length();
      if (vLen > 0.05) {
        this._tmpDir.copy(s.vel).multiplyScalar(1 / vLen);
        if (this._tmpDir.y < -0.999) s.mesh.quaternion.set(1, 0, 0, 0);
        else s.mesh.quaternion.setFromUnitVectors(this._up, this._tmpDir);
        s.mesh.scale.set(s.baseScale, Math.min(2.3, vLen * 0.065) * s.baseScale, s.baseScale);
      }
    }
  }

  // Crisp white-gold impact flash star
  spawnImpactFlash(pos, colorHex = 0xfff4c2, isHeavy = false) {
    const f = this._acquireSlot(this.flashes, this.activeFlashes, '_flashCursor');
    f.mat.color.set(colorHex).multiplyScalar(1.65);
    f.mat.opacity = 1.0;
    f.mat.rotation = Math.random() * Math.PI * 0.5;
    f.sprite.position.copy(pos);
    f.life = f.maxLife = isHeavy ? 0.14 : 0.10;
    f.baseScale = isHeavy ? 4.6 : 3.0;
    f.spin = (Math.random() < 0.5 ? 1 : -1) * (isHeavy ? 4.5 : 3.0);
    f.sprite.scale.set(f.baseScale * 0.65, f.baseScale * 0.65, 1);
    f.sprite.visible = true;
  }

  // Pooled foot-level radial dust burst for heavy strikes, finishers, specials & landings
  spawnDustBurst(pos, count = 10, opts = {}) {
    const spread = opts.spread !== undefined ? opts.spread : 1.4;
    const outSpeed = opts.speed !== undefined ? opts.speed : 9.5;
    const colorHex = opts.colorHex !== undefined ? opts.colorHex : 0xd8cfc2;
    const scaleMult = opts.scale !== undefined ? opts.scale : 1.0;
    const n = Math.min(20, Math.max(1, count));

    for (let i = 0; i < n; i++) {
      const d = this._acquireSlot(this.dusts, this.activeDusts, '_dustCursor');
      const ang = (i / n) * Math.PI * 2 + (Math.random() - 0.5) * 0.55;
      const r = Math.random() * spread;
      d.sprite.position.set(
        pos.x + Math.cos(ang) * r,
        Math.max(0.28, (pos.y || 0) + 0.28 + Math.random() * 0.45),
        pos.z + Math.sin(ang) * r
      );
      const spd = outSpeed * (0.55 + Math.random() * 0.75);
      d.vel.set(
        Math.cos(ang) * spd,
        (1.6 + Math.random() * 3.0) * scaleMult,
        Math.sin(ang) * spd
      );
      d.mat.color.set(colorHex);
      d.mat.rotation = Math.random() * Math.PI * 2;
      d.peakOpacity = opts.opacity !== undefined ? opts.opacity : 0.56;
      d.mat.opacity = d.peakOpacity;
      d.startScale = (0.95 + Math.random() * 0.55) * scaleMult;
      d.endScale = (2.7 + Math.random() * 1.4) * scaleMult;
      d.life = d.maxLife = (opts.duration || 0.58) * (0.8 + Math.random() * 0.4);
      d.drag = 2.7;
      d.spin = (Math.random() - 0.5) * 2.8;
      d.sprite.scale.set(d.startScale, d.startScale, 1);
      d.sprite.visible = true;
    }
  }

  // Pooled expanding luminous shockwave ring (ground flat or directional impact)
  spawnShockwaveRing(pos, colorHex = 0xfde047, maxRadius = 10, duration = 0.42, normalVec = null) {
    const r = this._acquireSlot(this.rings, this.activeRings, '_ringCursor');
    r.mesh.position.copy(pos);
    if (normalVec && normalVec.lengthSq() > 0.001) {
      this._tmpDir.copy(normalVec).normalize();
      if (this._tmpDir.z < -0.999) {
        r.mesh.quaternion.set(0, 1, 0, 0);
      } else {
        r.mesh.quaternion.setFromUnitVectors(this._fwdZ, this._tmpDir);
      }
    } else {
      r.mesh.rotation.set(-Math.PI / 2, 0, Math.random() * Math.PI * 2);
    }
    this._tmpCol.set(colorHex);
    r.mat.color.copy(this._tmpCol).multiplyScalar(1.55);
    r.peakOpacity = 0.92;
    r.mat.opacity = r.peakOpacity;
    r.startScale = Math.max(0.5, maxRadius * 0.12);
    r.maxRadius = Math.max(1.8, maxRadius);
    r.life = r.maxLife = Math.max(0.14, duration);
    r.mesh.scale.set(r.startScale, r.startScale, 1);
    r.mesh.visible = true;
  }

  // Pooled curved tapered ribbon attack trail (0.15s fade, HDR + Additive)
  spawnRibbon(pos, yaw, color, opts = {}) {
    const rb = this._acquireSlot(this.ribbons, this.activeRibbons, '_ribbonCursor');
    const radius = opts.radius || 2.15;
    const mirror = opts.mirror ? -1 : 1;
    const tiltX = opts.tiltX !== undefined ? opts.tiltX : 0.14;
    const tiltZ = opts.tiltZ !== undefined ? opts.tiltZ : 0.28;
    const yawOffset = opts.yawOffset !== undefined ? opts.yawOffset : (-0.32 * mirror);

    rb.mesh.position.copy(pos);
    rb.mesh.rotation.set(tiltX, yaw + yawOffset, tiltZ, 'YXZ');
    this._tmpCol.set(color || '#38bdf8');
    rb.mat.color.copy(this._tmpCol).multiplyScalar(opts.hdrBoost || 1.6);
    rb.peakOpacity = opts.opacity || 0.96;
    rb.mat.opacity = rb.peakOpacity;
    rb.radius = radius;
    rb.mirror = mirror;
    rb.spinRate = (opts.spinRate !== undefined ? opts.spinRate : 4.2) * mirror;
    rb.life = rb.maxLife = opts.duration || 0.15;
    if (opts.vel) rb.vel.copy(opts.vel);
    else rb.vel.set(0, 0, 0);
    rb.mesh.scale.set(mirror * radius * 0.88, radius * 0.88, radius * 0.88);
    rb.mesh.visible = true;
  }

  update(dt) {
    if (!dt || dt <= 0) return;

    // 1. Update pooled Hit Sparks (velocity-oriented razor streaks)
    for (let i = this.activeSparks.length - 1; i >= 0; i--) {
      const s = this.activeSparks[i];
      s.life -= dt;
      if (s.life <= 0) {
        s.active = false;
        s.mesh.visible = false;
        const last = this.activeSparks.pop();
        if (i < this.activeSparks.length) this.activeSparks[i] = last;
        continue;
      }
      const ratio = s.life / s.maxLife;
      const damp = Math.max(0, 1 - s.drag * dt);
      s.vel.x *= damp;
      s.vel.z *= damp;
      s.vel.y = s.vel.y * damp - s.gravity * dt;
      s.mesh.position.addScaledVector(s.vel, dt);
      if (s.mesh.position.y < 0.08) {
        s.mesh.position.y = 0.08;
        s.vel.y = Math.abs(s.vel.y) * 0.42;
      }

      const spdSq = s.vel.lengthSq();
      if (spdSq > 0.0025) {
        const spd = Math.sqrt(spdSq);
        this._tmpDir.copy(s.vel).multiplyScalar(1 / spd);
        if (this._tmpDir.y < -0.999) s.mesh.quaternion.set(1, 0, 0, 0);
        else s.mesh.quaternion.setFromUnitVectors(this._up, this._tmpDir);
        const stretch = Math.min(2.6, Math.max(0.42, spd * 0.068)) * s.baseScale;
        const thin = (0.28 + 0.72 * ratio) * s.baseScale;
        s.mesh.scale.set(thin, stretch * (0.35 + 0.65 * ratio), thin);
      }
      s.mat.opacity = Math.min(1, ratio * 1.5);
    }

    // 2. Update pooled Impact Flash Stars
    for (let i = this.activeFlashes.length - 1; i >= 0; i--) {
      const f = this.activeFlashes[i];
      f.life -= dt;
      if (f.life <= 0) {
        f.active = false;
        f.sprite.visible = false;
        const last = this.activeFlashes.pop();
        if (i < this.activeFlashes.length) this.activeFlashes[i] = last;
        continue;
      }
      const p = 1 - f.life / f.maxLife;
      // Snap big on first 22%, then collapse rapidly
      const sc = p < 0.22
        ? f.baseScale * (0.65 + (p / 0.22) * 0.45)
        : f.baseScale * Math.max(0.05, 1.1 * (1 - (p - 0.22) / 0.78));
      f.sprite.scale.set(sc, sc, 1);
      f.mat.rotation += f.spin * dt;
      f.mat.opacity = p < 0.2 ? 1.0 : Math.max(0, 1 - (p - 0.2) / 0.8);
    }

    // 3. Update pooled Dust Puffs
    for (let i = this.activeDusts.length - 1; i >= 0; i--) {
      const d = this.activeDusts[i];
      d.life -= dt;
      if (d.life <= 0) {
        d.active = false;
        d.sprite.visible = false;
        const last = this.activeDusts.pop();
        if (i < this.activeDusts.length) this.activeDusts[i] = last;
        continue;
      }
      const p = 1 - d.life / d.maxLife;
      const damp = Math.max(0, 1 - d.drag * dt);
      d.vel.multiplyScalar(damp);
      d.sprite.position.addScaledVector(d.vel, dt);
      const ease = 1 - Math.pow(1 - p, 2);
      const sc = d.startScale + (d.endScale - d.startScale) * ease;
      d.sprite.scale.set(sc, sc, 1);
      d.mat.rotation += d.spin * dt;
      d.mat.opacity = d.peakOpacity * Math.pow(1 - p, 1.35);
    }

    // 4. Update pooled Shockwave Rings
    for (let i = this.activeRings.length - 1; i >= 0; i--) {
      const r = this.activeRings[i];
      r.life -= dt;
      if (r.life <= 0) {
        r.active = false;
        r.mesh.visible = false;
        const last = this.activeRings.pop();
        if (i < this.activeRings.length) this.activeRings[i] = last;
        continue;
      }
      const p = 1 - r.life / r.maxLife;
      const ease = 1 - Math.pow(1 - p, 2.4);
      const sc = r.startScale + (r.maxRadius - r.startScale) * ease;
      r.mesh.scale.set(sc, sc, 1);
      r.mat.opacity = r.peakOpacity * Math.pow(1 - p, 1.3);
    }

    // 5. Update pooled Curved Tapered Ribbon Trails (smooth 0.15s sweep + fade)
    for (let i = this.activeRibbons.length - 1; i >= 0; i--) {
      const rb = this.activeRibbons[i];
      rb.life -= dt;
      if (rb.life <= 0) {
        rb.active = false;
        rb.mesh.visible = false;
        const last = this.activeRibbons.pop();
        if (i < this.activeRibbons.length) this.activeRibbons[i] = last;
        continue;
      }
      const p = 1 - rb.life / rb.maxLife;
      rb.mesh.rotation.y += rb.spinRate * dt;
      if (rb.vel.lengthSq() > 0.001) {
        rb.mesh.position.addScaledVector(rb.vel, dt);
      }
      const sc = rb.radius * (0.88 + 0.24 * Math.sqrt(p));
      rb.mesh.scale.set(rb.mirror * sc, sc, sc);
      const fade = p < 0.18 ? (0.75 + 0.25 * (p / 0.18)) : Math.pow(1 - (p - 0.18) / 0.82, 1.55);
      rb.mat.opacity = rb.peakOpacity * Math.max(0, fade);
    }
  }

  reset() {
    for (let i = 0; i < this.activeSparks.length; i++) {
      this.activeSparks[i].active = false;
      this.activeSparks[i].mesh.visible = false;
    }
    this.activeSparks.length = 0;

    for (let i = 0; i < this.activeFlashes.length; i++) {
      this.activeFlashes[i].active = false;
      this.activeFlashes[i].sprite.visible = false;
    }
    this.activeFlashes.length = 0;

    for (let i = 0; i < this.activeDusts.length; i++) {
      this.activeDusts[i].active = false;
      this.activeDusts[i].sprite.visible = false;
    }
    this.activeDusts.length = 0;

    for (let i = 0; i < this.activeRings.length; i++) {
      this.activeRings[i].active = false;
      this.activeRings[i].mesh.visible = false;
    }
    this.activeRings.length = 0;

    for (let i = 0; i < this.activeRibbons.length; i++) {
      this.activeRibbons[i].active = false;
      this.activeRibbons[i].mesh.visible = false;
    }
    this.activeRibbons.length = 0;
  }
}

window.AnimeArena.VFXPool = VFXPool;

class CombatEngine {
  constructor(scene, game) {
    this.scene = scene;
    this.game = game;
    this.projectiles = [];
    this.effects = [];
    this.summons = [];
    this.domainZones = [];
    this._lastHitstopAt = 0;
    this.vfxPool = new VFXPool(this.scene, {
      sparkCount: 128,
      flashCount: 16,
      dustCount: 56,
      ringCount: 20,
      ribbonCount: 24
    });
  }

  // Safe facial expression bridge with rig-face (models.js) & post-engine (game.js)
  setFighterExpression(fighter, state, duration = 0.45) {
    if (!fighter) return;
    if (duration > 0) {
      fighter.exprTimer = Math.max(fighter.exprTimer || 0, duration);
    }
    if (fighter.visual && typeof fighter.visual.setFaceExpression === 'function') {
      fighter.visual.setFaceExpression(state);
    }
  }

  // Resolve vivid character/form theme color for Bloom-friendly trails & sparks
  getFighterVFXColor(fighter, fallback = '#fde047') {
    if (!fighter) return fallback;
    if (window.AnimeArena && typeof window.AnimeArena.getFighterFormData === 'function') {
      const form = window.AnimeArena.getFighterFormData(fighter.charId, fighter.formIndex || 0);
      if (form && form.auraColor) return form.auraColor;
    }
    if (fighter.config) {
      return fighter.config.glowColor || fighter.config.accentColor || fighter.config.themeColor || fallback;
    }
    return fallback;
  }

  // Dynamic curved tapered ribbon trail sweeping along arm/leg/weapon arc (0.15s fade)
  spawnLimbTrail(attacker, opts = {}) {
    if (!attacker || !this.vfxPool) return;
    const step = opts.comboStep || attacker.comboStep || 1;
    const color = opts.color || this.getFighterVFXColor(attacker, '#fde047');
    const fwd = new THREE.Vector3(Math.sin(attacker.yaw), 0, Math.cos(attacker.yaw));
    const height = opts.height !== undefined ? opts.height : (step === 3 ? 1.55 : 1.92);
    const fwdOffset = opts.fwdOffset !== undefined ? opts.fwdOffset : 0.75;
    const pos = attacker.pos.clone().add(new THREE.Vector3(fwd.x * fwdOffset, height, fwd.z * fwdOffset));

    // Vary swing plane dynamically across combo steps (hook, cross, rising kick/uppercut, heavy finisher)
    const mirror = opts.mirror !== undefined ? opts.mirror : (step === 2);
    const tiltZ = opts.tiltZ !== undefined
      ? opts.tiltZ
      : (step === 1 ? 0.24 : (step === 2 ? -0.32 : (step === 3 ? 1.02 : 0.08)));
    const tiltX = opts.tiltX !== undefined
      ? opts.tiltX
      : (step === 3 ? -0.35 : 0.14);
    const radius = opts.radius !== undefined ? opts.radius : (step === 4 ? 2.65 : 2.05);
    const duration = opts.duration !== undefined ? opts.duration : 0.15;
    const vel = fwd.clone().multiplyScalar(opts.forwardDrift !== undefined ? opts.forwardDrift : 3.2);

    this.vfxPool.spawnRibbon(pos, attacker.yaw, color, {
      radius,
      mirror,
      tiltX,
      tiltZ,
      duration,
      spinRate: opts.spinRate !== undefined ? opts.spinRate : 4.8,
      hdrBoost: opts.hdrBoost !== undefined ? opts.hdrBoost : 1.65,
      vel
    });

    // Double-layer crisp white-hot core ribbon on finishers & heavy weapon arcs
    if (opts.isFinisher || step === 4) {
      this.vfxPool.spawnRibbon(pos, attacker.yaw, '#ffffff', {
        radius: radius * 0.88,
        mirror: !mirror,
        tiltX: -tiltX * 0.5,
        tiltZ: -tiltZ * 0.7 - 0.18,
        duration: duration * 0.92,
        spinRate: 5.6,
        hdrBoost: 1.85,
        opacity: 0.88,
        vel
      });
    }
  }

  // Heavy / Special / Finisher / Ultimate ground feedback: Shockwave Ring + foot-level Dust Burst
  triggerHeavyAttackGroundVFX(fighter, colorHex, intensity = 1.0) {
    if (!fighter || !this.vfxPool) return;
    const footPos = new THREE.Vector3(fighter.pos.x, Math.max(0.14, fighter.pos.y + 0.14), fighter.pos.z);
    const col = colorHex !== undefined ? colorHex : new THREE.Color(this.getFighterVFXColor(fighter, '#fde047')).getHex();
    this.vfxPool.spawnShockwaveRing(footPos, col, 6.8 * intensity, 0.36 + 0.08 * intensity);
    this.vfxPool.spawnDustBurst(footPos, Math.round(9 * intensity), {
      spread: 1.2 * intensity,
      speed: 8.5 * intensity,
      scale: 0.92 * Math.min(1.45, intensity),
      duration: 0.54
    });
  }

  isInDomain(fighter) {
    if (!fighter || !this.domainZones.length) return false;
    for (let i = 0; i < this.domainZones.length; i++) {
      const z = this.domainZones[i];
      if (z.owner === fighter && Math.hypot(fighter.pos.x - z.x, fighter.pos.z - z.z) <= z.radius) {
        return true;
      }
    }
    return false;
  }

  clear() {
    this.projectiles.forEach((p) => this.disposeObj(p.mesh));
    this.effects.forEach((e) => this.disposeObj(e.mesh));
    this.summons.forEach((s) => this.disposeObj(s.mesh));
    this.projectiles = [];
    this.effects = [];
    this.summons = [];
    this.domainZones = [];
    if (this.vfxPool) this.vfxPool.reset();
  }

  disposeObj(obj) {
    if (!obj) return;
    this.scene.remove(obj);
    obj.traverse((child) => {
      if (child.geometry && !(child.geometry.userData && child.geometry.userData._shared)) child.geometry.dispose();
      if (child.material) {
        if (Array.isArray(child.material)) child.material.forEach((m) => m.dispose());
        else child.material.dispose();
      }
    });
  }

  // Execute Form Evolution OR Sung Jin-Woo Shadow Commander Summon via [F] key (50 Energy!)
  transformFighter(fighter, isRemoteReplay = false, forcedFormIndex = null) {
    if (!fighter || fighter.hp <= 0) return false;

    // SPECIAL [F] ABILITY FOR SUNG JIN-WOO: ARISE IGRIS & BERU!
    if (fighter.config.fAbility === 'summon_shadow_commander') {
      if (!isRemoteReplay) {
        if (fighter.energy < 50) {
          if (fighter === this.game.localPlayer) {
            this.game.showToast(`Cần đủ 50 năng lượng để triệu hồi Igris / Beru [F] (${Math.floor(fighter.energy)}/50)!`, '#a855f7');
          }
          return false;
        }
        fighter.energy = Math.max(0, fighter.energy - 50);
      }
      const nextStep = forcedFormIndex !== null ? forcedFormIndex : ((fighter.shadowSummonStep || 0) + 1);
      fighter.shadowSummonStep = nextStep;
      const target = fighter === this.game.localPlayer ? this.game.remotePlayer : this.game.localPlayer;
      this.summonNamedShadow(fighter, target, nextStep);
      if (!isRemoteReplay && this.game.mode === 'online' && fighter === this.game.localPlayer) {
        this.game.net.sendTransform(nextStep);
      }
      return true;
    }

    const forms = fighter.config.forms;
    if (!forms || forms.length <= 1) {
      if (fighter === this.game.localPlayer && !isRemoteReplay) {
        this.game.showToast(`${fighter.config.name} không có biến hình phím [F].`, '#94a3b8');
      }
      return false;
    }

    const nextIdx = forcedFormIndex !== null ? forcedFormIndex : fighter.formIndex + 1;
    if (nextIdx >= forms.length) {
      if (fighter === this.game.localPlayer && !isRemoteReplay) {
        this.game.showToast('Đã đạt hình thái tối thượng cao nhất!', '#fde047');
      }
      return false;
    }

    if (!isRemoteReplay) {
      if (fighter.energy < 50) {
        if (fighter === this.game.localPlayer) {
          this.game.showToast(`Cần đủ 50 năng lượng để biến hình [F] (hiện có ${Math.floor(fighter.energy)}/50)!`, '#f59e0b');
        }
        return false;
      }
      fighter.energy = Math.max(0, fighter.energy - 50);
    }

    fighter.formIndex = nextIdx;
    const form = forms[nextIdx];
    window.AnimeArena.modelFactory.applyFormVisual(fighter.visual, nextIdx);
    window.AnimeArena.sound.play('transform');

    // Epic Transformation Light Pillar + Shockwave Burst + Pooled Foot Dust
    const colHex = new THREE.Color(form.auraColor || '#fde047').getHex();
    this.setFighterExpression(fighter, 'attack', 0.85);
    this.triggerHeavyAttackGroundVFX(fighter, colHex, 1.55);
    this.spawnRingWave(fighter.pos.clone().add(new THREE.Vector3(0, 0.25, 0)), colHex, 18, 0.9);
    this.spawnBurst(fighter.pos.clone().add(new THREE.Vector3(0, 2.0, 0)), form.auraColor || '#fde047', 34);

    const pillar = new THREE.Mesh(
      new THREE.CylinderGeometry(2.2, 2.8, 36, 16, 1, true),
      new THREE.MeshBasicMaterial({ color: colHex, transparent: true, opacity: 0.58, side: THREE.DoubleSide })
    );
    pillar.position.set(fighter.pos.x, 18, fighter.pos.z);
    this.scene.add(pillar);
    this.effects.push({
      mesh: pillar,
      life: 0.75,
      maxLife: 0.75,
      update: (e) => {
        const r = e.life / e.maxLife;
        pillar.scale.set(1 + (1 - r) * 0.8, 1, 1 + (1 - r) * 0.8);
        pillar.material.opacity = r * 0.6;
      }
    });

    fighter.invulnerable = Math.max(fighter.invulnerable, 1.0);
    // Jin-Woo 3-Form Shadow Monarch Ascension (Form 0: Arc Kien -> Form 1: Shadow Monarch -> Form 2: Horned Helmet Monarch)
    let healNote = '';
    if (fighter.charId === 'jinwoo') {
      if (fighter.hp < fighter.maxHp) {
        const gained = Math.min(175, Math.round(fighter.maxHp - fighter.hp));
        fighter.hp = Math.min(fighter.maxHp, fighter.hp + 175);
        if (gained > 0) {
          this.game.spawnDamagePopup(fighter.pos, `+${gained} HP (LEVEL UP!)`, '#4ade80');
          healNote = ` • +${gained} HP`;
        }
      } else {
        this.game.spawnDamagePopup(fighter.pos, nextIdx >= 2 ? 'SHADOW MONARCH MAX!' : 'ARISE — MONARCH!', '#c084fc');
      }
      if (nextIdx >= 1) {
        this.activateAwakening(fighter, nextIdx >= 2 ? 22 : 16);
        fighter.buffTimer = Math.max(fighter.buffTimer || 0, nextIdx >= 2 ? 12.0 : 8.0);
        if (this.vfxPool) {
          const jFoot = new THREE.Vector3(fighter.pos.x, Math.max(0.18, fighter.pos.y + 0.18), fighter.pos.z);
          this.vfxPool.spawnShockwaveRing(jFoot, 0x6b21a8, nextIdx >= 2 ? 24 : 18, 0.72);
          this.vfxPool.spawnShockwaveRing(jFoot.clone().add(new THREE.Vector3(0, 0.06, 0)), 0xc084fc, nextIdx >= 2 ? 17 : 12, 0.55);
          this.vfxPool.spawnRadialSparks(fighter.pos.clone().add(new THREE.Vector3(0, 2.0, 0)), '#7e22ce', 24, 1.25);
          this.vfxPool.spawnRadialSparks(fighter.pos.clone().add(new THREE.Vector3(0, 2.0, 0)), '#e9d5ff', 14, 1.1);
        }
      }
    }
    this.game.addShake(0.75);
    if (fighter.charId === 'kaido' && nextIdx === 1) {
      // FORM 0 -> FORM 1 (HYBRID AZURE KAIDO): Towering Azure-Blue & Black-Crimson Conqueror's Haki Lightning Pillar + Swirling Flame Clouds!
      this.game.showSkillBanner('THÚ NHÂN THANH LONG — HYBRID KAIDO!', '#0ea5e9');
      this.game.addShake(1.05);
      const kPos = fighter.pos.clone();
      const hybridPillar = new THREE.Group();
      hybridPillar.position.set(kPos.x, 0, kPos.z);
      const azureCol = new THREE.Mesh(
        new THREE.CylinderGeometry(2.4, 3.8, 42, 18, 1, true),
        new THREE.MeshBasicMaterial({ color: 0x0ea5e9, transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false, toneMapped: false })
      );
      azureCol.position.y = 21;
      const crimsonCol = new THREE.Mesh(
        new THREE.CylinderGeometry(1.4, 2.5, 42, 14, 1, true),
        new THREE.MeshBasicMaterial({ color: 0xdc2626, transparent: true, opacity: 0.65, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false, toneMapped: false })
      );
      crimsonCol.position.y = 21;
      const voidCore = new THREE.Mesh(
        new THREE.CylinderGeometry(0.65, 1.2, 42, 10, 1, true),
        new THREE.MeshBasicMaterial({ color: 0x09020b, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false })
      );
      voidCore.position.y = 21;
      hybridPillar.add(voidCore, azureCol, crimsonCol);
      this.scene.add(hybridPillar);
      this.effects.push({
        mesh: hybridPillar,
        life: 0.95,
        maxLife: 0.95,
        update: (e) => {
          const r = e.life / e.maxLife;
          hybridPillar.scale.set(0.85 + (1 - r) * 1.15, 1, 0.85 + (1 - r) * 1.15);
          azureCol.material.opacity = r * 0.72;
          crimsonCol.material.opacity = r * 0.65;
          voidCore.material.opacity = r * 0.85;
        }
      });
      this.spawnHomuragumoCloudRing(kPos.clone().add(new THREE.Vector3(0, 2.2, 0)), 5.8, 10, 1.35);
      for (let bi = 0; bi < 6; bi++) {
        const ba = (bi / 6) * Math.PI * 2;
        this.spawnConquerorLightning(
          kPos.clone().add(new THREE.Vector3(0, 2.5, 0)),
          kPos.clone().add(new THREE.Vector3(Math.cos(ba) * 10.5, 0.5 + (bi % 3) * 3.5, Math.sin(ba) * 10.5)),
          { color: bi % 2 === 0 ? 0xdc2626 : 0x0ea5e9, life: 0.52 }
        );
      }
      if (this.vfxPool) {
        const fPt = new THREE.Vector3(kPos.x, 0.2, kPos.z);
        this.vfxPool.spawnShockwaveRing(fPt, 0x0ea5e9, 22, 0.72);
        this.vfxPool.spawnShockwaveRing(fPt.clone().add(new THREE.Vector3(0, 0.08, 0)), 0xdc2626, 16, 0.55);
        this.vfxPool.spawnDustBurst(fPt, 16, { spread: 3.4, speed: 14, colorHex: 0x0369a1, scale: 1.3, duration: 0.7 });
      }
    } else if (fighter.charId === 'kaido' && nextIdx >= 2) {
      // FORM 1 -> FORM 2 (GIANT AZURE DRAGON): Cataclysmic Sky-Coiling Azure Dragon Storm + Homuragumo Clouds + Thunderbolts!
      this.game.showSkillBanner('UO UO NO MI — THANH LONG KHỔNG LỒ!', '#38bdf8');
      this.game.addShake(1.35);
      const kPos = fighter.pos.clone();
      const stormGrp = new THREE.Group();
      stormGrp.position.set(kPos.x, 0.2, kPos.z);
      const vortexCone = new THREE.Mesh(
        new THREE.CylinderGeometry(14.0, 5.2, 26, 22, 1, true),
        new THREE.MeshBasicMaterial({ color: 0x0284c7, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false, toneMapped: false })
      );
      vortexCone.position.y = 13;
      const goldBand = new THREE.Mesh(
        new THREE.TorusGeometry(9.5, 0.42, 10, 36),
        new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })
      );
      goldBand.rotation.x = Math.PI / 2;
      goldBand.position.y = 6.5;
      stormGrp.add(vortexCone, goldBand);
      this.scene.add(stormGrp);
      this.effects.push({
        mesh: stormGrp,
        life: 1.45,
        maxLife: 1.45,
        update: (e, dt) => {
          const r = e.life / e.maxLife;
          stormGrp.rotation.y += dt * 4.2;
          vortexCone.scale.set(0.85 + (1 - r) * 0.75, 1, 0.85 + (1 - r) * 0.75);
          vortexCone.material.opacity = r * 0.45;
          goldBand.scale.setScalar(0.8 + (1 - r) * 1.1);
          goldBand.material.opacity = r * 0.92;
        }
      });
      this.spawnHomuragumoCloudRing(kPos.clone().add(new THREE.Vector3(0, 3.8, 0)), 10.5, 14, 1.65);
      this.spawnHomuragumoCloudRing(kPos.clone().add(new THREE.Vector3(0, 7.6, 0)), 8.2, 10, 1.5);
      for (let ti = 0; ti < 4; ti++) {
        const ta = (ti / 4) * Math.PI * 2 + 0.4;
        this.spawnSkyLightning(new THREE.Vector3(kPos.x + Math.cos(ta) * 11, 0, kPos.z + Math.sin(ta) * 11), ti % 2 === 0 ? 0x38bdf8 : 0xf59e0b);
      }
      if (this.vfxPool) {
        const fPt = new THREE.Vector3(kPos.x, 0.22, kPos.z);
        this.vfxPool.spawnShockwaveRing(fPt, 0x38bdf8, 28, 0.88);
        this.vfxPool.spawnShockwaveRing(fPt.clone().add(new THREE.Vector3(0, 0.08, 0)), 0xf97316, 22, 0.72);
        this.vfxPool.spawnDustBurst(fPt, 20, { spread: 5.5, speed: 18, colorHex: 0x0c4a6e, scale: 1.5, duration: 0.85 });
        this.vfxPool.spawnRadialSparks(kPos.clone().add(new THREE.Vector3(0, 4.5, 0)), '#38bdf8', 26, 1.4);
      }
    } else if (fighter.charId === 'asta' && nextIdx >= 1) {
      // FORM 0 -> FORM 1 (BLACK ASTA — DEVIL BERSERK!): Colossal Pitch-Black & Blazing Crimson Anti-Magic Vortex Pillar + 5-Leaf Grimoire Seal + 8 Bolts!
      this.game.showSkillBanner('BLACK ASTA — DEVIL BERSERK!!', '#ef4444');
      this.game.addShake(1.15);
      const aPos = fighter.pos.clone();
      const awakenGrp = new THREE.Group();
      awakenGrp.position.set(aPos.x, 0, aPos.z);

      const sealMat = new THREE.MeshBasicMaterial({
        map: this.getAstaFiveLeafSealTexture(),
        transparent: true,
        opacity: 0.96,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false
      });
      const sealDisc = new THREE.Mesh(new THREE.PlaneGeometry(16.0, 16.0), sealMat);
      sealDisc.rotation.x = -Math.PI / 2;
      sealDisc.position.y = 0.14;

      const voidPillar = new THREE.Mesh(
        new THREE.CylinderGeometry(2.6, 4.2, 42, 18, 1, true),
        new THREE.MeshBasicMaterial({ color: 0x07010a, transparent: true, opacity: 0.88, side: THREE.DoubleSide, depthWrite: false })
      );
      voidPillar.position.y = 21;
      const crimsonPillar = new THREE.Mesh(
        new THREE.CylinderGeometry(3.4, 5.2, 42, 18, 1, true),
        new THREE.MeshBasicMaterial({ color: 0xdc2626, transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false, toneMapped: false })
      );
      crimsonPillar.position.y = 21;
      const vortexShell = new THREE.Mesh(
        new THREE.CylinderGeometry(5.6, 2.2, 18, 16, 1, true),
        new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false, toneMapped: false })
      );
      vortexShell.position.y = 9;

      awakenGrp.add(sealDisc, voidPillar, crimsonPillar, vortexShell);
      this.scene.add(awakenGrp);
      this.effects.push({
        mesh: awakenGrp,
        life: 1.25,
        maxLife: 1.25,
        update: (e, dt) => {
          const r = e.life / e.maxLife;
          const p = 1 - r;
          sealDisc.rotation.z += dt * 2.4;
          vortexShell.rotation.y += dt * 7.5;
          voidPillar.scale.set(0.85 + p * 1.05, 1, 0.85 + p * 1.05);
          crimsonPillar.scale.set(0.85 + p * 1.15, 1, 0.85 + p * 1.15);
          sealMat.opacity = r * 0.96;
          voidPillar.material.opacity = r * 0.88;
          crimsonPillar.material.opacity = r * 0.72;
          vortexShell.material.opacity = r * 0.45;
        }
      });

      // 8 Jagged Black-Crimson Anti-Magic Lightning Bolts erupting outward!
      for (let bi = 0; bi < 8; bi++) {
        const ba = (bi / 8) * Math.PI * 2;
        this.spawnConquerorLightning(
          aPos.clone().add(new THREE.Vector3(0, 2.2, 0)),
          aPos.clone().add(new THREE.Vector3(Math.cos(ba) * 11.5, 0.6 + (bi % 3) * 3.8, Math.sin(ba) * 11.5)),
          { color: bi % 2 === 0 ? 0xdc2626 : 0xef4444, thickness: 0.26, life: 0.56, segs: 10, jitter: 1.4 }
        );
      }
      if (this.vfxPool) {
        const fPt = new THREE.Vector3(aPos.x, 0.2, aPos.z);
        this.vfxPool.spawnShockwaveRing(fPt, 0xdc2626, 22.0, 0.72);
        this.vfxPool.spawnShockwaveRing(fPt.clone().add(new THREE.Vector3(0, 0.08, 0)), 0xef4444, 15.0, 0.54);
        this.vfxPool.spawnDustBurst(fPt, 18, { spread: 3.4, speed: 14, colorHex: 0x450a0a, scale: 1.25, duration: 0.7 });
        this.vfxPool.spawnRadialSparks(aPos.clone().add(new THREE.Vector3(0, 2.2, 0)), '#ef4444', 26, 1.35);
      }
    } else if (fighter.charId === 'levi' && nextIdx >= 1) {
      // FORM 0 -> FORM 1 (HUYẾT THỐNG ACKERMAN): Roaring white-cyan ODM steam vortex + Scout green/silver lightning burst!
      this.game.showSkillBanner('HUYẾT THỐNG ACKERMAN — THỨC TỈNH!!', '#38bdf8');
      this.game.addShake(1.05);
      const lPos = fighter.pos.clone();
      const steamGrp = new THREE.Group();
      steamGrp.position.set(lPos.x, 0, lPos.z);
      const steamCol = new THREE.Mesh(
        new THREE.CylinderGeometry(2.2, 3.8, 34, 18, 1, true),
        new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.65, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false, toneMapped: false })
      );
      steamCol.position.y = 17;
      const windShell = new THREE.Mesh(
        new THREE.CylinderGeometry(4.8, 1.8, 16, 18, 1, true),
        new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.48, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false, toneMapped: false })
      );
      windShell.position.y = 8;
      steamGrp.add(steamCol, windShell);
      this.scene.add(steamGrp);
      this.effects.push({
        mesh: steamGrp,
        life: 1.05,
        maxLife: 1.05,
        update: (e, dt) => {
          const r = e.life / e.maxLife;
          const p = 1 - r;
          windShell.rotation.y += dt * 9.0;
          steamCol.scale.set(0.85 + p * 0.95, 1, 0.85 + p * 0.95);
          steamCol.material.opacity = r * 0.65;
          windShell.material.opacity = r * 0.48;
        }
      });
      for (let bi = 0; bi < 6; bi++) {
        const ba = (bi / 6) * Math.PI * 2;
        this.spawnConquerorLightning(
          lPos.clone().add(new THREE.Vector3(0, 2.0, 0)),
          lPos.clone().add(new THREE.Vector3(Math.cos(ba) * 10.5, 0.8 + (bi % 3) * 3.4, Math.sin(ba) * 10.5)),
          { color: bi % 2 === 0 ? 0x38bdf8 : 0xe2e8f0, thickness: 0.20, life: 0.48, segs: 9, jitter: 1.2 }
        );
      }
      if (this.vfxPool) {
        const fPt = new THREE.Vector3(lPos.x, 0.2, lPos.z);
        this.vfxPool.spawnShockwaveRing(fPt, 0x38bdf8, 20.0, 0.68);
        this.vfxPool.spawnShockwaveRing(fPt.clone().add(new THREE.Vector3(0, 0.08, 0)), 0xe2e8f0, 14.0, 0.50);
        this.vfxPool.spawnDustBurst(fPt, 18, { spread: 3.2, speed: 14, colorHex: 0xcbd5e1, scale: 1.15, duration: 0.65 });
        this.vfxPool.spawnRadialSparks(lPos.clone().add(new THREE.Vector3(0, 2.0, 0)), '#7dd3fc', 24, 1.3);
      }
    } else {
      this.game.showSkillBanner(`${fighter.config.name}: ${form.name.toUpperCase()} (${form.badge})${healNote}!`, form.auraColor || '#fde047');
    }

    // Sleek Imperial Babylonian Awakening VFX for Gilgamesh Form 2 (Rotating Ground Seal + 6 Golden Light Rays + Golden-Crimson Shockwave Flash — ZERO throne chair!)
    if (fighter.charId === 'gilgamesh' && nextIdx >= 1) {
      const awakenGrp = new THREE.Group();

      // Giant Rotating Babylonian Imperial Magic Circle on the ground
      const sealDisc = new THREE.Mesh(
        new THREE.PlaneGeometry(14.5, 14.5),
        new THREE.MeshBasicMaterial({
          map: this.getBabylonSealTexture('imperial'),
          transparent: true,
          opacity: 0.94,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
          toneMapped: false
        })
      );
      sealDisc.rotation.x = -Math.PI / 2;
      sealDisc.position.y = 0.12;

      const outerHalo = new THREE.Mesh(
        new THREE.PlaneGeometry(16.2, 16.2),
        new THREE.MeshBasicMaterial({
          map: this.getBabylonRuneRingTexture(true),
          transparent: true,
          opacity: 0.88,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
          toneMapped: false
        })
      );
      outerHalo.rotation.x = -Math.PI / 2;
      outerHalo.position.y = 0.16;

      // 6 Golden Vertical Pillar Rays rising around Gilgamesh
      const rayRingGrp = new THREE.Group();
      const rayMat = new THREE.MeshBasicMaterial({
        color: 0xf59e0b,
        transparent: true,
        opacity: 0.45,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false
      });
      for (let ri = 0; ri < 6; ri++) {
        const ra = (ri / 6) * Math.PI * 2;
        const ray = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.48, 16, 8, 1, true), rayMat);
        ray.position.set(Math.cos(ra) * 5.2, 8.0, Math.sin(ra) * 5.2);
        rayRingGrp.add(ray);
      }

      awakenGrp.add(sealDisc, outerHalo, rayRingGrp);
      awakenGrp.position.set(fighter.pos.x, fighter.pos.y, fighter.pos.z);
      awakenGrp.rotation.y = fighter.yaw;
      this.scene.add(awakenGrp);

      // Golden-Crimson Shockwave Flash on Awakening!
      if (this.vfxPool) {
        const gPt = new THREE.Vector3(fighter.pos.x, Math.max(0.2, fighter.pos.y + 0.2), fighter.pos.z);
        this.vfxPool.spawnShockwaveRing(gPt, 0xf59e0b, 20.0, 0.65);
        this.vfxPool.spawnShockwaveRing(gPt.clone().add(new THREE.Vector3(0, 0.08, 0)), 0xdc2626, 14.5, 0.50);
        this.vfxPool.spawnImpactFlash(fighter.pos.clone().add(new THREE.Vector3(0, 2.2, 0)), 0xffd166, true);
      }

      let emberAccum = 0;
      this.effects.push({
        mesh: awakenGrp,
        life: 1.75,
        maxLife: 1.75,
        update: (e, dt) => {
          const p = 1 - e.life / e.maxLife;
          const fade = p > 0.78 ? Math.max(0, (1 - p) / 0.22) : 1.0;
          awakenGrp.position.set(fighter.pos.x, fighter.pos.y, fighter.pos.z);
          awakenGrp.rotation.y = fighter.yaw;
          sealDisc.rotation.z += dt * 1.4;
          outerHalo.rotation.z -= dt * 2.2;
          rayRingGrp.rotation.y += dt * 0.9;
          sealDisc.material.opacity = 0.94 * fade;
          outerHalo.material.opacity = 0.88 * fade;
          rayMat.opacity = (0.36 + Math.sin(p * 18) * 0.1) * fade;
          emberAccum += dt;
          if (emberAccum >= 0.09 && this.vfxPool) {
            emberAccum = 0;
            this.vfxPool.spawnRadialSparks(
              fighter.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 4.5, 0.8 + Math.random() * 2.5, (Math.random() - 0.5) * 4.5)),
              Math.random() < 0.45 ? '#dc2626' : '#f59e0b',
              5,
              0.72
            );
          }
        }
      });
    }

    // Immediately refresh HUD skill bar & form badge if local player transformed
    if (fighter === this.game.localPlayer) {
      this.game.buildSkillBarHUD();
      this.game.updateHUDNames();
    } else {
      this.game.updateHUDNames();
    }

    if (!isRemoteReplay && this.game.mode === 'online' && fighter === this.game.localPlayer) {
      this.game.net.sendTransform(fighter.formIndex);
    }
    return true;
  }

  // Execute a skill slot (1..6) for attacker against target
  triggerSkill(attacker, target, slotIndex, isRemoteReplay = false) {
    if (!attacker || attacker.hp <= 0) return false;
    if (!isRemoteReplay && attacker.stunTimer > 0) return false;

    const form = window.AnimeArena.getFighterFormData(attacker.charId, attacker.formIndex);
    const skill = form.skills[slotIndex - 1];
    if (!skill) return false;

    if (!isRemoteReplay) {
      if (attacker.cooldowns[slotIndex] > 0) return false;
      if (attacker.energy < skill.energyCost) {
        if (attacker === this.game.localPlayer) {
          this.game.showToast('Không đủ năng lượng (Mana/Ki)!', '#f59e0b');
        }
        return false;
      }
      attacker.cooldowns[slotIndex] = skill.cooldown;
      attacker.energy = Math.max(0, attacker.energy - skill.energyCost);
    }

    // Face opponent or forward aim direction when attacking
    if (target && target.hp > 0) {
      const dx = target.pos.x - attacker.pos.x;
      const dz = target.pos.z - attacker.pos.z;
      const dist = Math.hypot(dx, dz);
      if (dist < skill.range * 1.45 || skill.type.includes('teleport') || skill.type.includes('ultimate')) {
        attacker.yaw = Math.atan2(dx, dz);
      }
    }

    const fwd = new THREE.Vector3(Math.sin(attacker.yaw), 0, Math.cos(attacker.yaw)).normalize();
    // Apply +10% cumulative form multiplier (SSJ1-4, Gear 3-5, Kurama!) + temporary buff
    const baseMult = form.powerMult || 1.0;
    const domainDmg = this.isInDomain(attacker) ? 1.15 : 1.0;
    const dmgScale = baseMult * (attacker.buffTimer > 0 ? 1.2 : 1.0) * domainDmg;
    const sfx = window.AnimeArena.sound;

    // Broadcast skill to remote peer if local player initiated it
    if (!isRemoteReplay && this.game.mode === 'online' && attacker === this.game.localPlayer) {
      this.game.net.sendSkill(slotIndex, attacker.pos, attacker.yaw);
    }

    // Automatic attacker facial expression ('attack' for 0.45s)
    this.setFighterExpression(attacker, 'attack', 0.45);

    // Heavy / Special / Finisher / Ultimate ground Shockwave Ring + pooled foot-level Dust Burst
    const sType = skill.type || '';
    const isLightBasic = (sType === 'melee' || sType === 'aba_chain_m1' || sType === 'jinwoo_spatial_m1' || sType === 'kaido_kanabo_m1' || sType === 'kaido_dragon_bite_m1' || sType === 'asta_sword_m1' || sType === 'sj_dodge_roll' || sType === 'sj_dagger_slash');
    if (!isLightBasic) {
      const isUlt = (
        slotIndex === 6 ||
        sType.includes('ultimate') ||
        sType.includes('bajrang') ||
        sType.includes('enuma') ||
        sType.includes('eclipse') ||
        sType.includes('arise') ||
        sType.includes('supreme') ||
        sType.includes('galaxy') ||
        sType.includes('shenron') ||
        sType.includes('kurama') ||
        sType.includes('heavens_throne') ||
        sType.includes('ragnarok') ||
        sType.includes('sky_split') ||
        sType.includes('flame_bagua') ||
        sType.includes('fate_release') ||
        sType.includes('infinite_slash')
      );
      const isSpecialOrHeavy = isUlt || (
        slotIndex !== 5 && (
          (skill.energyCost || 0) >= 12 ||
          (skill.damage || 0) >= 80 ||
          sType.includes('slam') ||
          sType.includes('beam') ||
          sType.includes('kame') ||
          sType.includes('dash') ||
          sType.includes('nova') ||
          sType.includes('giant') ||
          sType.includes('red_hawk') ||
          sType.includes('domain') ||
          sType.includes('wrath') ||
          sType.includes('claw') ||
          sType.includes('slash') ||
          sType.includes('strike') ||
          sType.includes('desperation')
        )
      );
      if (isSpecialOrHeavy) {
        const fxHex = new THREE.Color(skill.color || this.getFighterVFXColor(attacker, '#fde047')).getHex();
        this.triggerHeavyAttackGroundVFX(attacker, fxHex, isUlt ? 1.45 : 1.0);
      }
    }

    switch (skill.type) {
      case 'melee':
        this.doMeleeCombo(attacker, target, skill, fwd, dmgScale);
        break;
      case 'beam':
        sfx.play('beam');
        this.game.showSkillBanner(`${attacker.config.name}: ${skill.name.toUpperCase()}!`, skill.color);
        attacker.anim = 'cast_beam';
        attacker.animTimer = 0.85;
        this.spawnBeam(attacker, target, fwd, skill.color, 0xe0f7ff, skill.range, 1.35, skill.damage * dmgScale, 0.9);
        this.game.addShake(0.45);
        break;
      case 'teleport_strike':
      case 'shadow_teleport':
        sfx.play('teleport');
        this.doTeleportStrike(attacker, target, skill, dmgScale);
        break;
      case 'barrage':
        sfx.play('barrage');
        attacker.anim = 'skill';
        attacker.animTimer = 0.55;
        this.spawnBarrage(attacker, target, fwd, skill, dmgScale);
        break;
      case 'dash_dragon':
        sfx.play('transform');
        this.game.showSkillBanner('LONG QUYỀN — DRAGON FIST!', skill.color);
        this.doDashStrike(attacker, target, fwd, skill, dmgScale, true);
        break;
      case 'ultimate_spirit_bomb':
        sfx.play('transform');
        this.game.showSkillBanner(`${attacker.config.name}: ${skill.name.toUpperCase()}!`, skill.color);
        attacker.anim = 'ultimate';
        attacker.animTimer = 1.05;
        this.spawnGiantOrb(attacker, target, fwd, new THREE.Color(skill.color).getHex(), 0xffffff, 3.6, skill.damage * dmgScale, 28);
        this.game.addShake(0.8);
        break;
      case 'kame_charged':
        this.doKameCharged(attacker, target, fwd, skill, dmgScale);
        break;
      case 'kaioken_slam':
        this.doKaiokenSlam(attacker, target, fwd, skill, dmgScale);
        break;
      case 'spirit_bomb_charge':
        this.doSpiritBombCharge(attacker, target, fwd, skill, dmgScale);
        break;
      case 'angry_cone':
        this.doAngryCone(attacker, target, fwd, skill, dmgScale);
        break;
      case 'golden_nova':
        this.doGoldenNova(attacker, target, skill, dmgScale);
        break;
      case 'sky_lightning_strike':
        this.doSkyLightningStrike(attacker, target, skill, dmgScale);
        break;
      case 'vanish_blitz':
        this.doVanishBlitz(attacker, target, skill, dmgScale);
        break;
      case 'helix_waves':
        this.doHelixWaves(attacker, target, fwd, skill, dmgScale);
        break;
      case 'flank_barrage':
        this.doFlankBarrage(attacker, target, fwd, skill, dmgScale);
        break;
      case 'shenron_dragon_3d':
        this.doShenronDragon3D(attacker, target, fwd, skill, dmgScale);
        break;
      case 'twin_dragons':
        this.doTwinDragons(attacker, target, fwd, skill, dmgScale);
        break;
      case 'dimension_scream':
        this.doDimensionScream(attacker, target, skill, dmgScale);
        break;
      case 'ui_unseen_strikes':
        this.doUIUnseenStrikes(attacker, target, fwd, skill, dmgScale);
        break;
      case 'ui_galaxy_impact':
        this.doUIGalaxyImpact(attacker, target, skill, dmgScale);
        break;
      case 'ui_supreme_kame':
        this.doUISupremeKame(attacker, target, fwd, skill, dmgScale);
        break;
      case 'luffy_stretch_fist':
        this.doLuffyStretchFist(attacker, target, fwd, skill, dmgScale);
        break;
      case 'luffy_gatling_arms':
        this.doLuffyGatlingArms(attacker, target, fwd, skill, dmgScale);
        break;
      case 'luffy_twin_palms':
        this.doLuffyTwinPalms(attacker, target, fwd, skill, dmgScale);
        break;
      case 'luffy_bending_culverin':
        this.doLuffyBendingCulverin(attacker, target, fwd, skill, dmgScale);
        break;
      case 'luffy_leg_whip':
        this.doLuffyLegWhip(attacker, target, fwd, skill, dmgScale);
        break;
      case 'luffy_red_hawk':
        this.doLuffyRedHawk(attacker, target, fwd, skill, dmgScale);
        break;
      case 'luffy_giant_slam':
        this.doLuffyGiantSlam(attacker, target, fwd, skill, dmgScale);
        break;
      case 'luffy_bajrang_gun':
        this.doLuffyBajrangGun(attacker, target, fwd, skill, dmgScale);
        break;
      case 'luffy_kaminari':
        this.doLuffyKaminari(attacker, target, fwd, skill, dmgScale);
        break;
      case 'aba_gates_barrage':
        this.doABAGatesBarrage(attacker, target, fwd, skill, dmgScale);
        break;
      case 'aba_exterminate':
        this.doABAExterminate(attacker, target, fwd, skill, dmgScale);
        break;
      case 'aba_rapid_fire':
        this.doABARapidFire(attacker, target, fwd, skill, dmgScale);
        break;
      case 'aba_zasshu_counter':
        this.doABAZasshuCounter(attacker, target, skill, dmgScale);
        break;
      case 'aba_enuma_elish_air':
        this.doABAEnumaElishAir(attacker, target, fwd, skill, dmgScale);
        break;
      case 'aba_heavens_throne':
        this.doABAHeavensThrone(attacker, target, fwd, skill, dmgScale);
        break;
      case 'aba_enkidu_pierce':
        this.doABAEnkiduPierce(attacker, target, skill, dmgScale);
        break;
      case 'aba_chain_m1':
        this.doABAChainM1(attacker, target, skill, fwd, dmgScale);
        break;
      case 'instant_kamehameha':
        sfx.play('teleport');
        this.game.showSkillBanner(`${attacker.config.name}: ${skill.name.toUpperCase()}!`, skill.color);
        this.doInstantKamehameha(attacker, target, skill, dmgScale);
        break;
      case 'meteor_combination':
        sfx.play('teleport');
        this.game.showSkillBanner(`${attacker.config.name}: ${skill.name.toUpperCase()}!`, skill.color);
        this.doMeteorCombination(attacker, target, skill, dmgScale);
        break;
      case 'kurama_avatar':
        sfx.play('transform');
        this.game.showSkillBanner('KURAMA AVATAR — HÓA THÂN CỬU VĨ!', '#facc15');
        this.spawnKuramaAvatar(attacker, target, fwd, skill, dmgScale);
        break;
      case 'enkidu_bind':
        sfx.play('arise');
        this.game.showSkillBanner('ENKIDU: THIÊN CHI TỎA!', '#fde047');
        this.doEnkiduBind(attacker, target, skill, dmgScale);
        break;
      case 'sha_naqba_imuru':
        sfx.play('heal');
        this.game.showSkillBanner('SHA NAQBA IMURU — ĐÔI MẮT NHÌN THẤU VẠN VẬT!', '#fde047');
        this.doShaNaqbaImuru(attacker, target, skill, dmgScale);
        break;
      case 'gate_of_babylon':
        sfx.play('slash');
        this.game.showSkillBanner('GATE OF BABYLON — VƯƠNG TÀI BẢO KHỐ!', '#facc15');
        attacker.anim = 'skill';
        attacker.animTimer = 0.65;
        this.spawnGateOfBabylon(attacker, target, fwd, skill, dmgScale);
        break;
      case 'ultimate_enuma_elish':
        sfx.play('excalibur');
        this.game.showSkillBanner('ENUMA ELISH!! — THIÊN ĐỊA QUAI LY!', '#ef4444');
        attacker.anim = 'ultimate';
        attacker.animTimer = 1.2;
        this.spawnBeam(attacker, target, fwd, '#ef4444', 0xfef08a, skill.range, 3.1, skill.damage * dmgScale, 1.3);
        this.spawnRingWave(attacker.pos.clone().add(new THREE.Vector3(0, 0.25, 0)), 0xef4444, 22, 0.85);
        this.game.addShake(1.1);
        break;
      case 'dagger_rush':
        sfx.play('slash');
        this.doDaggerRush(attacker, target, fwd, skill, dmgScale);
        break;
      case 'gravity_pull':
        sfx.play('arise');
        this.doRulersAuthority(attacker, target, skill, dmgScale);
        break;
      case 'domain_aoe':
        sfx.play('arise');
        this.game.showSkillBanner('LÃNH ĐỊA QUÂN VƯƠNG!', '#a855f7');
        this.doMonarchDomain(attacker, target, skill, dmgScale);
        break;
      case 'ultimate_arise':
        sfx.play('arise');
        this.game.showSkillBanner('"TRỖI DẬY!" — ARISE!', '#9333ea');
        this.activateAwakening(attacker, 14);
        attacker.anim = 'ultimate';
        attacker.animTimer = 0.95;
        this.spawnShadowArmy(attacker, target, skill.damage * dmgScale);
        this.game.addShake(0.85);
        break;
      // --- SUNG JIN-WOO 3-FORM KIT & +200% DEEP-VIOLET SPATIAL SLASH M1 ---
      case 'jinwoo_spatial_m1':
        this.doJinWooSpatialSlashM1(attacker, target, skill, fwd, dmgScale);
        break;
      case 'sj_dagger_slash':
        this.doSjDaggerSlash(attacker, target, fwd, skill, dmgScale);
        break;
      case 'sj_dodge_roll':
        this.doSjDodgeRoll(attacker, fwd, skill);
        break;
      case 'sj_weak_strike':
        this.doSjWeakStrike(attacker, target, fwd, skill, dmgScale);
        break;
      case 'sj_hunters_desperation':
        this.doSjHuntersDesperation(attacker, target, fwd, skill, dmgScale);
        break;
      case 'sj_assassins_step':
        this.doSjAssassinsStep(attacker, target, skill, dmgScale);
        break;
      case 'sj_rulers_hand':
        this.doSjRulersHand(attacker, target, fwd, skill, dmgScale);
        break;
      case 'sj_void_step':
        this.doSjVoidStep(attacker, target, fwd, skill, dmgScale);
        break;
      case 'sj_summon_tank':
        this.doSjSummonTank(attacker, target, skill, dmgScale);
        break;
      case 'sj_shadow_rain':
        this.doSjShadowRain(attacker, target, fwd, skill, dmgScale);
        break;
      case 'sj_summon_beru':
        this.doSjSummonBeru(attacker, target, skill, dmgScale);
        break;
      case 'sj_dark_claw':
        this.doSjDarkClaw(attacker, target, fwd, skill, dmgScale);
        break;
      case 'sj_rulers_authority':
        this.doSjRulersAuthority(attacker, target, fwd, skill, dmgScale);
        break;
      case 'sj_monarch_domain':
        sfx.play('arise');
        this.game.showSkillBanner("MONARCH'S DOMAIN (+15% DMG/DEF/SPEED!)", '#a855f7');
        this.doSjMonarchDomain(attacker, target, skill, dmgScale);
        break;
      case 'sj_shadow_surge':
        this.doSjShadowSurge(attacker, target, skill, dmgScale);
        break;
      case 'sj_summon_igris':
        this.doSjSummonIgris(attacker, target, skill, dmgScale);
        break;
      case 'sj_army_small':
        this.doSjArmy(attacker, target, skill, dmgScale, 3, 'SHADOW SOLDIERS (3)!');
        break;
      case 'sj_army_of_shadows':
        this.doSjArmy(attacker, target, skill, dmgScale, skill.count || 8, 'ARMY OF SHADOWS (8)!');
        break;
      case 'sj_arise':
        this.activateAwakening(attacker, 14);
        this.doSjArmy(attacker, target, skill, dmgScale, skill.count || 18, '"ARISE!" — 18 SHADOW SOLDIERS!');
        break;
      case 'sj_eternal_slash':
        this.doSjEternalSlash(attacker, target, fwd, skill, dmgScale);
        break;
      case 'sj_temporal_rift':
        this.doSjTemporalRift(attacker, target, fwd, skill, dmgScale);
        break;
      case 'sj_monarch_wrath':
        this.doSjMonarchWrath(attacker, target, fwd, skill, dmgScale);
        break;
      case 'sj_endless_eclipse':
        this.doSjEndlessEclipse(attacker, target, fwd, skill, dmgScale);
        break;
      // --- KAIDO — KING OF THE BEASTS (3-FORM ABA MOVESET) ---
      case 'kaido_kanabo_m1':
        this.doKaidoKanaboM1(attacker, target, skill, fwd, dmgScale);
        break;
      case 'kaido_thunder_bagua':
        this.doKaidoThunderBagua(attacker, target, fwd, skill, dmgScale);
        break;
      case 'kaido_demolition_gust':
        this.doKaidoDemolitionGust(attacker, target, fwd, skill, dmgScale);
        break;
      case 'kaido_bellowing_thunder':
        this.doKaidoBellowingThunder(attacker, target, fwd, skill, dmgScale);
        break;
      case 'kaido_conqueror_slam':
        this.doKaidoConquerorSlam(attacker, target, skill, dmgScale);
        break;
      case 'kaido_ragnarok':
        this.doKaidoRagnarok(attacker, target, fwd, skill, dmgScale);
        break;
      case 'kaido_death_destroyer':
        this.doKaidoDeathDestroyer(attacker, target, fwd, skill, dmgScale);
        break;
      case 'kaido_hybrid_boro_breath':
        this.doKaidoBoroBreath(attacker, target, fwd, skill, dmgScale, false);
        break;
      case 'kaido_roaring_ragnarok':
        this.doKaidoRoaringRagnarok(attacker, target, fwd, skill, dmgScale);
        break;
      case 'kaido_dragon_twister_demolition':
        this.doKaidoDragonTwister(attacker, target, fwd, skill, dmgScale, false);
        break;
      case 'kaido_conqueror_sky_split':
        this.doKaidoConquerorSkySplit(attacker, target, fwd, skill, dmgScale);
        break;
      case 'kaido_dragon_bite_m1':
        this.doKaidoDragonBiteM1(attacker, target, skill, fwd, dmgScale);
        break;
      case 'kaido_dragon_boro_breath':
        this.doKaidoBoroBreath(attacker, target, fwd, skill, dmgScale, true);
        break;
      case 'kaido_dragon_twister':
        this.doKaidoDragonTwister(attacker, target, fwd, skill, dmgScale, true);
        break;
      case 'kaido_kaifu_barrage':
        this.doKaidoKaifuBarrage(attacker, target, fwd, skill, dmgScale);
        break;
      case 'kaido_flame_clouds_crash':
        this.doKaidoFlameCloudsCrash(attacker, target, fwd, skill, dmgScale);
        break;
      case 'kaido_flame_bagua':
        this.doKaidoFlameBagua(attacker, target, fwd, skill, dmgScale);
        break;
      // --- ASTA — BLACK CLOVER (2-FORM ABA ANTI-MAGIC MOVESET) ---
      case 'asta_sword_m1':
        this.doAstaSwordM1(attacker, target, skill, fwd, dmgScale);
        break;
      case 'asta_bull_thrust':
        this.doAstaBullThrust(attacker, target, fwd, skill, dmgScale);
        break;
      case 'asta_black_slash':
        this.doAstaBlackSlash(attacker, target, fwd, skill, dmgScale);
        break;
      case 'asta_counter':
        this.doAstaCounter(attacker, target, skill, dmgScale);
        break;
      case 'asta_black_hurricane':
        this.doAstaBlackHurricane(attacker, target, fwd, skill, dmgScale);
        break;
      case 'asta_fate_release':
        this.doAstaFateRelease(attacker, target, skill, dmgScale);
        break;
      case 'asta_black_meteorite':
        this.doAstaBlackMeteorite(attacker, target, fwd, skill, dmgScale);
        break;
      case 'asta_black_divider':
        this.doAstaBlackDivider(attacker, target, fwd, skill, dmgScale);
        break;
      case 'asta_infinite_slash':
        this.doAstaInfiniteSlash(attacker, target, fwd, skill, dmgScale);
        break;
      // --- LEVI ACKERMAN — ATTACK ON TITAN (2-FORM ODM & ACKERMAN MOVESET) ---
      case 'levi_blade_m1':
        this.doLeviBladeM1(attacker, target, skill, fwd, dmgScale);
        break;
      case 'levi_grapple':
        this.doLeviGrapple(attacker, target, fwd, skill, dmgScale);
        break;
      case 'levi_beyblade':
        this.doLeviBeyblade(attacker, target, skill, dmgScale);
        break;
      case 'levi_nape_dash':
        this.doLeviNapeDash(attacker, target, fwd, skill, dmgScale);
        break;
      case 'levi_thunder_spear':
        this.doLeviThunderSpear(attacker, target, fwd, skill, dmgScale);
        break;
      case 'levi_humanity_strongest':
        this.doLeviHumanityStrongest(attacker, target, fwd, skill, dmgScale, false);
        break;
      case 'levi_ultimate_eclipse':
        this.doLeviHumanityStrongest(attacker, target, fwd, skill, dmgScale, true);
        break;
      case 'wind_wave':
        sfx.play('rasengan');
        attacker.anim = 'skill';
        attacker.animTimer = 0.55;
        this.spawnWindWave(attacker, target, fwd, skill, dmgScale);
        break;
      case 'dash_cleave':
        sfx.play('slash');
        this.doDashStrike(attacker, target, fwd, skill, dmgScale, false);
        break;
      case 'sword_waves':
        sfx.play('slash');
        attacker.anim = 'skill';
        attacker.animTimer = 0.5;
        this.spawnCrescentWaves(attacker, target, fwd, skill, dmgScale);
        break;
      case 'heal_barrier':
        sfx.play('heal');
        this.game.showSkillBanner('AVALON — THÁNH ĐỊA BẤT TỬ!', '#fde047');
        this.doAvalonBarrier(attacker, target, skill, dmgScale);
        break;
      case 'ultimate_excalibur':
        sfx.play('excalibur');
        this.game.showSkillBanner(`${attacker.config.name}: ${skill.name.toUpperCase()}!`, skill.color);
        attacker.anim = 'ultimate';
        attacker.animTimer = 1.15;
        this.spawnBeam(attacker, target, fwd, skill.color, 0xffffff, skill.range, 2.75, skill.damage * dmgScale, 1.25);
        this.spawnRingWave(attacker.pos.clone().add(new THREE.Vector3(0, 0.2, 0)), new THREE.Color(skill.color).getHex(), 16, 0.7);
        this.game.addShake(1.0);
        break;
      case 'rasengan_dash':
        sfx.play('rasengan');
        this.doRasenganDash(attacker, target, fwd, skill, dmgScale);
        break;
      case 'summon_clones':
        sfx.play('teleport');
        this.spawnNarutoClones(attacker, target, skill.damage * dmgScale);
        break;
      case 'kunai_fan':
        sfx.play('slash');
        attacker.anim = 'skill';
        attacker.animTimer = 0.45;
        this.spawnKunaiFan(attacker, target, fwd, skill, dmgScale);
        break;
      case 'rasenshuriken':
        sfx.play('rasengan');
        this.game.showSkillBanner('PHONG ĐỘN: RASENSHURIKEN!', '#67e8f9');
        attacker.anim = 'skill';
        attacker.animTimer = 0.65;
        this.spawnRasenshuriken(attacker, target, fwd, skill.damage * dmgScale);
        break;
      case 'ultimate_bijuudama':
        sfx.play('transform');
        this.game.showSkillBanner(`${attacker.config.name}: ${skill.name.toUpperCase()}!`, skill.color);
        attacker.anim = 'ultimate';
        attacker.animTimer = 1.05;
        this.spawnGiantOrb(attacker, target, fwd, 0x2e1065, new THREE.Color(skill.color).getHex(), 3.4, skill.damage * dmgScale, 32);
        this.game.addShake(0.85);
        break;
    }

    return true;
  }

  activateAwakening(fighter, duration) {
    fighter.awakenedTimer = Math.max(fighter.awakenedTimer, duration);
    window.AnimeArena.modelFactory.setAwakened(fighter.visual, true);
    this.spawnRingWave(fighter.pos.clone().add(new THREE.Vector3(0, 0.2, 0)), new THREE.Color(fighter.config.glowColor).getHex(), 11, 0.65);
  }

  // --- BASIC ATTACK [5 / M1] 4-HIT COMBO ---
  doMeleeCombo(attacker, target, skill, fwd, dmgScale) {
    attacker.comboStep = ((attacker.comboStep || 0) % 4) + 1;
    attacker.anim = 'attack';
    attacker.animTimer = 0.32;
    const isFinisher = attacker.comboStep === 4;

    // Slight forward step on attack
    attacker.vel.x += fwd.x * (isFinisher ? 11 : 6.5);
    attacker.vel.z += fwd.z * (isFinisher ? 11 : 6.5);

    const isBlade = attacker.charId === 'saber' || attacker.charId === 'jinwoo';
    window.AnimeArena.sound.play(isBlade ? 'slash' : 'swing');

    // Dynamic Curved Tapered Ribbon Attack Trail (0.15s smooth fade, Additive + Bloom)
    const trailColor = skill.color || this.getFighterVFXColor(attacker, '#fde047');
    this.spawnLimbTrail(attacker, {
      comboStep: attacker.comboStep,
      color: trailColor,
      radius: isFinisher ? 2.75 : (isBlade ? 2.35 : 2.0),
      duration: 0.15,
      isFinisher
    });

    // Finisher (Step 4): Shockwave Ring + pooled foot-level Dust Burst beneath striker!
    if (isFinisher) {
      this.triggerHeavyAttackGroundVFX(attacker, new THREE.Color(trailColor).getHex(), 1.05);
    }

    // Hit check
    if (target && target.hp > 0) {
      const toTarget = new THREE.Vector3().subVectors(target.pos, attacker.pos);
      const dist = toTarget.length();
      toTarget.y = 0;
      const facingDot = dist > 0.01 ? toTarget.normalize().dot(fwd) : 1;
      if (dist <= skill.range + (isFinisher ? 1.2 : 0) && (dist < 2.4 || facingDot > 0.15)) {
        const dmg = skill.damage * (isFinisher ? 1.45 : 1.0) * dmgScale;
        const kb = fwd.clone().multiplyScalar(isFinisher ? 18 : 7);
        kb.y = isFinisher ? 7.5 : 2.0;
        this.applyDamage(attacker, target, dmg, kb, isFinisher ? 0.35 : 0.12, isFinisher);
        // Basic attacks regenerate energy!
        attacker.energy = Math.min(attacker.maxEnergy, attacker.energy + 9);
      }
    }
  }

  // --- TELEPORT BEHIND TARGET (Goku Instant Transmission / Jin-Woo Shadow Step) ---
  doTeleportStrike(attacker, target, skill, dmgScale) {
    const startPos = attacker.pos.clone();
    this.spawnBurst(startPos.clone().add(new THREE.Vector3(0, 1.8, 0)), skill.color, 18);

    if (target && target.hp > 0) {
      const backX = target.pos.x - Math.sin(target.yaw) * 3.0;
      const backZ = target.pos.z - Math.cos(target.yaw) * 3.0;
      attacker.pos.x = backX;
      attacker.pos.z = backZ;
      attacker.pos.y = target.pos.y;
      attacker.yaw = Math.atan2(target.pos.x - attacker.pos.x, target.pos.z - attacker.pos.z);
    } else {
      attacker.pos.x += Math.sin(attacker.yaw) * 14;
      attacker.pos.z += Math.cos(attacker.yaw) * 14;
    }

    this.spawnBurst(attacker.pos.clone().add(new THREE.Vector3(0, 1.8, 0)), skill.color, 22);
    attacker.anim = 'attack';
    attacker.animTimer = 0.45;
    this.spawnLimbTrail(attacker, { color: skill.color, radius: 2.55, tiltZ: -0.35, duration: 0.15, isFinisher: true });

    if (target && target.hp > 0 && attacker.pos.distanceTo(target.pos) <= 7.5) {
      const fwd = new THREE.Vector3(Math.sin(attacker.yaw), 0, Math.cos(attacker.yaw));
      const kb = fwd.multiplyScalar(15);
      kb.y = 5.5;
      this.applyDamage(attacker, target, skill.damage * dmgScale, kb, 0.45, true);
    }
  }

  // --- CONTINUOUS ENERGY BEAM (Kamehameha / Excalibur) ---
  spawnBeam(attacker, target, fwd, outerColorHex, coreColorHex, length, radius, damage, duration) {
    const beamGroup = new THREE.Group();
    const start = attacker.pos.clone().add(new THREE.Vector3(fwd.x * 1.4, 2.05, fwd.z * 1.4));
    beamGroup.position.copy(start);
    beamGroup.rotation.y = attacker.yaw;

    const outerGeo = new THREE.CylinderGeometry(radius, radius * 0.85, length, 16, 1, true);
    outerGeo.rotateX(Math.PI / 2);
    outerGeo.translate(0, 0, length / 2);
    const outerMesh = new THREE.Mesh(
      outerGeo,
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(outerColorHex),
        transparent: true,
        opacity: 0.65,
        side: THREE.DoubleSide
      })
    );
    beamGroup.add(outerMesh);

    const coreGeo = new THREE.CylinderGeometry(radius * 0.48, radius * 0.42, length, 12);
    coreGeo.rotateX(Math.PI / 2);
    coreGeo.translate(0, 0, length / 2);
    const coreMesh = new THREE.Mesh(coreGeo, new THREE.MeshBasicMaterial({ color: coreColorHex }));
    beamGroup.add(coreMesh);

    // Charge sphere at hands
    const originOrb = new THREE.Mesh(
      new THREE.SphereGeometry(radius * 1.25, 14, 14),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(outerColorHex), transparent: true, opacity: 0.85 })
    );
    beamGroup.add(originOrb);

    // Shockwave rings along beam
    for (let i = 1; i <= 5; i++) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(radius * 1.4, 0.12, 8, 20),
        new THREE.MeshBasicMaterial({ color: coreColorHex, transparent: true, opacity: 0.8 })
      );
      ring.position.z = (i / 5) * length * 0.85;
      beamGroup.add(ring);
    }

    this.scene.add(beamGroup);

    let hitApplied = false;
    this.effects.push({
      mesh: beamGroup,
      life: duration,
      maxLife: duration,
      update: (e, dt) => {
        const ratio = e.life / e.maxLife;
        const pulse = 0.85 + Math.sin(e.life * 40) * 0.18;
        beamGroup.scale.set(pulse * Math.min(1, ratio * 2.5), pulse * Math.min(1, ratio * 2.5), 1);

        // Ray-distance check against target while beam active
        if (!hitApplied && target && target.hp > 0) {
          const toT = new THREE.Vector3().subVectors(target.pos, start);
          const proj = toT.dot(fwd);
          if (proj > 0 && proj <= length) {
            const perp = toT.clone().addScaledVector(fwd, -proj);
            perp.y *= 0.6;
            if (perp.length() <= radius + 2.1) {
              hitApplied = true;
              const kb = fwd.clone().multiplyScalar(22);
              kb.y = 7;
              this.applyDamage(attacker, target, damage, kb, 0.65, true);
              this.spawnBurst(target.pos.clone().add(new THREE.Vector3(0, 2, 0)), outerColorHex, 28);
            }
          }
        }
      }
    });
  }

  // --- KI BLAST BARRAGE ---
  spawnBarrage(attacker, target, fwd, skill, dmgScale) {
    const count = skill.count || 6;
    for (let i = 0; i < count; i++) {
      setTimeout(() => {
        if (attacker.hp <= 0) return;
        window.AnimeArena.sound.play('barrage');
        const spread = (i - (count - 1) / 2) * 0.1;
        const dir = new THREE.Vector3(Math.sin(attacker.yaw + spread), 0, Math.cos(attacker.yaw + spread)).normalize();
        const mesh = new THREE.Mesh(
          new THREE.SphereGeometry(0.65, 10, 10),
          new THREE.MeshBasicMaterial({ color: new THREE.Color(skill.color) })
        );
        mesh.position.copy(attacker.pos).add(new THREE.Vector3(dir.x * 1.5, 2.1 + (Math.random() - 0.5) * 0.5, dir.z * 1.5));
        this.scene.add(mesh);
        this.projectiles.push({
          mesh,
          owner: attacker,
          target,
          vel: dir.multiplyScalar(42),
          homing: 3.4,
          radius: 1.4,
          damage: skill.damage * dmgScale,
          color: skill.color,
          life: 1.7,
          kbForce: 6
        });
      }, i * 75);
    }
  }

  // --- DASH STRIKES (Dragon Fist / Mana Burst) ---
  doDashStrike(attacker, target, fwd, skill, dmgScale, isDragon) {
    attacker.anim = 'skill';
    attacker.animTimer = 0.65;
    attacker.vel.x = fwd.x * 36;
    attacker.vel.z = fwd.z * 36;
    this.spawnLimbTrail(attacker, { color: skill.color, radius: isDragon ? 2.9 : 2.5, tiltZ: 0.16, duration: 0.16, isFinisher: isDragon });

    // Dragon energy cone or golden aura
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(isDragon ? 2.2 : 1.7, isDragon ? 7.5 : 5.0, 10, 1, true),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(skill.color),
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide
      })
    );
    cone.rotation.x = Math.PI / 2;
    this.scene.add(cone);

    let hitDone = false;
    this.effects.push({
      mesh: cone,
      life: 0.52,
      maxLife: 0.52,
      update: (e) => {
        cone.position.copy(attacker.pos).add(new THREE.Vector3(fwd.x * 2, 2.0, fwd.z * 2));
        cone.rotation.y = attacker.yaw;
        cone.rotation.z += 0.25;
        cone.material.opacity = (e.life / e.maxLife) * 0.78;
        if (!hitDone && target && target.hp > 0 && attacker.pos.distanceTo(target.pos) < 5.5) {
          hitDone = true;
          const kb = fwd.clone().multiplyScalar(22);
          kb.y = 9.5;
          this.applyDamage(attacker, target, skill.damage * dmgScale, kb, 0.75, true);
          this.spawnBurst(target.pos.clone().add(new THREE.Vector3(0, 2, 0)), skill.color, 30);
          this.game.addShake(0.65);
        }
      }
    });
  }

  // --- SUNG JIN-WOO: DAGGER RUSH (MUTILATE) ---
  doDaggerRush(attacker, target, fwd, skill, dmgScale) {
    attacker.anim = 'attack';
    attacker.animTimer = 0.65;
    attacker.vel.x = fwd.x * 28;
    attacker.vel.z = fwd.z * 28;

    // Spawn 5 rapid double X-cross slashes + shadow afterimage rings
    for (let i = 0; i < 5; i++) {
      setTimeout(() => {
        if (attacker.hp <= 0) return;
        window.AnimeArena.sound.play('slash');
        this.spawnLimbTrail(attacker, {
          color: i % 2 === 0 ? '#a855f7' : '#38bdf8',
          radius: i === 4 ? 2.75 : 2.25,
          mirror: i % 2 === 1,
          tiltZ: i % 2 === 0 ? 0.52 : -0.52,
          duration: 0.15,
          isFinisher: i === 4
        });
        const center = attacker.pos.clone().add(new THREE.Vector3(fwd.x * 2.2, 1.9, fwd.z * 2.2));
        [0, 1].forEach((pair) => {
          const slash = new THREE.Mesh(
            new THREE.RingGeometry(1.35 + pair * 0.25, 2.35 + pair * 0.15, 20, 1, 0, Math.PI * 1.18),
            new THREE.MeshBasicMaterial({
              color: (i + pair) % 2 === 0 ? 0xa855f7 : 0x38bdf8,
              transparent: true,
              opacity: 0.94,
              blending: THREE.AdditiveBlending,
              depthWrite: false,
              side: THREE.DoubleSide
            })
          );
          slash.position.copy(center);
          slash.rotation.set((pair === 0 ? 0.55 : -0.55) + (Math.random() - 0.5) * 0.4, attacker.yaw, (pair === 0 ? 0.78 : -0.78));
          this.scene.add(slash);
          this.effects.push({
            mesh: slash,
            life: 0.25,
            maxLife: 0.25,
            update: (e) => {
              const t = e.life / e.maxLife;
              e.mesh.material.opacity = t * 0.94;
              e.mesh.scale.setScalar(1.0 + (1 - t) * 0.35);
            }
          });
        });
        this.spawnBurst(attacker.pos.clone().add(new THREE.Vector3(0, 1.3, 0)), i % 2 === 0 ? '#7c3aed' : '#38bdf8', 5);
        if (target && target.hp > 0 && attacker.pos.distanceTo(target.pos) < 8.5) {
          this.applyDamage(attacker, target, (skill.damage / 5) * dmgScale, fwd.clone().multiplyScalar(5), 0.18, i === 4);
        }
      }, i * 85);
    }
  }

  // --- SUNG JIN-WOO: RULER'S AUTHORITY (TELEKINETIC PULL + CRUSH) ---
  doRulersAuthority(attacker, target, skill, dmgScale) {
    attacker.anim = 'skill';
    attacker.animTimer = 0.65;
    const center = target ? target.pos.clone() : attacker.pos.clone().add(new THREE.Vector3(Math.sin(attacker.yaw) * 12, 0, Math.cos(attacker.yaw) * 12));
    this.spawnRingWave(center.clone().add(new THREE.Vector3(0, 1.5, 0)), 0x38bdf8, 10, 0.55);
    this.spawnRingWave(center.clone().add(new THREE.Vector3(0, 2.3, 0)), 0x8b5cf6, 7.5, 0.42);

    if (target && target.hp > 0 && attacker.pos.distanceTo(target.pos) <= skill.range) {
      const pullDir = new THREE.Vector3().subVectors(attacker.pos, target.pos);
      pullDir.y = 0;
      const dist = pullDir.length();
      if (dist > 3.5) {
        pullDir.normalize();
        target.vel.x = pullDir.x * 26;
        target.vel.z = pullDir.z * 26;
        target.vel.y = 5.5;
      }
      this.applyDamage(attacker, target, skill.damage * dmgScale, new THREE.Vector3(0, -8, 0), 0.85, true);
      this.game.addShake(0.5);
    }
  }

  // --- SUNG JIN-WOO: DOMAIN OF THE MONARCH ---
  doMonarchDomain(attacker, target, skill, dmgScale) {
    attacker.anim = 'skill';
    attacker.animTimer = 0.7;
    attacker.buffTimer = 8.0;

    const grp = new THREE.Group();
    grp.position.set(attacker.pos.x, 0.12, attacker.pos.z);

    // Canvas-drawn gothic Shadow Monarch magic circle on the arena floor
    const mc = document.createElement('canvas'); mc.width = 512; mc.height = 512;
    const mctx = mc.getContext('2d');
    const g = mctx.createRadialGradient(256, 256, 20, 256, 256, 252);
    g.addColorStop(0, 'rgba(30, 10, 62, 0.88)');
    g.addColorStop(0.65, 'rgba(76, 29, 149, 0.56)');
    g.addColorStop(1, 'rgba(56, 189, 248, 0.08)');
    mctx.fillStyle = g; mctx.beginPath(); mctx.arc(256, 256, 250, 0, Math.PI * 2); mctx.fill();
    mctx.strokeStyle = '#c084fc'; mctx.lineWidth = 8;
    mctx.beginPath(); mctx.arc(256, 256, 240, 0, Math.PI * 2); mctx.stroke();
    mctx.strokeStyle = '#38bdf8'; mctx.lineWidth = 5;
    mctx.beginPath(); mctx.arc(256, 256, 198, 0, Math.PI * 2); mctx.stroke();
    mctx.beginPath();
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2, a2 = ((k + 2) / 6) * Math.PI * 2;
      mctx.moveTo(256 + Math.cos(a) * 195, 256 + Math.sin(a) * 195);
      mctx.lineTo(256 + Math.cos(a2) * 195, 256 + Math.sin(a2) * 195);
    }
    mctx.stroke();
    const runeTex = new THREE.CanvasTexture(mc); runeTex.needsUpdate = true;

    const disk = new THREE.Mesh(
      new THREE.CircleGeometry(skill.range, 40),
      new THREE.MeshBasicMaterial({ map: runeTex, transparent: true, opacity: 0.92, side: THREE.DoubleSide, depthWrite: false })
    );
    disk.rotation.x = -Math.PI / 2;
    grp.add(disk);

    const border = new THREE.Mesh(
      new THREE.RingGeometry(skill.range - 0.55, skill.range, 48),
      new THREE.MeshBasicMaterial({ color: 0xa855f7, transparent: true, opacity: 0.92, side: THREE.DoubleSide })
    );
    border.rotation.x = -Math.PI / 2;
    grp.add(border);

    // Erupting shadow spikes inside domain
    const spikeMat = new THREE.MeshBasicMaterial({ color: 0x1e1b4b, transparent: true, opacity: 0.9 });
    for (let i = 0; i < 14; i++) {
      const ang = (i / 14) * Math.PI * 2;
      const r = 4 + Math.random() * (skill.range - 5);
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.75, 5.5, 5), spikeMat);
      spike.position.set(Math.cos(ang) * r, 2.6, Math.sin(ang) * r);
      grp.add(spike);
    }
    this.scene.add(grp);

    if (target && target.hp > 0 && attacker.pos.distanceTo(target.pos) <= skill.range) {
      this.applyDamage(attacker, target, skill.damage * dmgScale, new THREE.Vector3(0, 12, 0), 0.7, true);
      this.game.addShake(0.6);
    }

    this.effects.push({
      mesh: grp,
      life: 2.2,
      maxLife: 2.2,
      update: (e, dt) => {
        grp.rotation.y += dt * 0.9;
        disk.material.opacity = (e.life / e.maxLife) * 0.45;
        border.material.opacity = (e.life / e.maxLife) * 0.85;
      }
    });
  }

  // =========================================================================
  // ENVIRONMENTAL VFX TOOLKIT: CRATERS, SMOKE CLOUDS, FLYING ROCKS,
  // SKY LIGHTNING, AFTERIMAGES, & 3D SCULPTED SHENRON DRAGON!
  // =========================================================================
  spawnCrater(pos, radius = 5.5, glowHex = 0xf97316) {
    const grp = new THREE.Group();
    grp.position.set(pos.x, 0.09, pos.z);
    const scorch = new THREE.Mesh(
      new THREE.CircleGeometry(radius, 24),
      new THREE.MeshBasicMaterial({ color: 0x18100d, transparent: true, opacity: 0.72, depthWrite: false })
    );
    scorch.rotation.x = -Math.PI / 2;
    grp.add(scorch);

    const rim = new THREE.Mesh(
      new THREE.RingGeometry(radius * 0.72, radius * 1.05, 16),
      new THREE.MeshBasicMaterial({ color: glowHex, transparent: true, opacity: 0.65, side: THREE.DoubleSide })
    );
    rim.rotation.x = -Math.PI / 2;
    rim.position.y = 0.02;
    grp.add(rim);

    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2 + Math.random() * 0.25;
      const crack = new THREE.Mesh(
        new THREE.PlaneGeometry(0.18, radius * 1.25),
        new THREE.MeshBasicMaterial({ color: glowHex, transparent: true, opacity: 0.7, side: THREE.DoubleSide })
      );
      crack.rotation.x = -Math.PI / 2;
      crack.rotation.z = ang;
      crack.position.set(Math.cos(ang) * radius * 0.45, 0.03, Math.sin(ang) * radius * 0.45);
      grp.add(crack);
    }

    this.scene.add(grp);
    this.effects.push({
      mesh: grp,
      life: 4.0,
      maxLife: 4.0,
      update: (e) => {
        const alpha = Math.min(1, e.life / 1.5);
        scorch.material.opacity = alpha * 0.72;
        rim.material.opacity = alpha * 0.65;
      }
    });
  }

  spawnRockDebris(pos, count = 12, speed = 15) {
    const grp = new THREE.Group();
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x57534e, roughness: 0.92, flatShading: true });
    const rocks = [];
    for (let i = 0; i < count; i++) {
      const sz = 0.22 + Math.random() * 0.45;
      const m = new THREE.Mesh(new THREE.DodecahedronGeometry(sz, 0), rockMat);
      m.position.set(pos.x + (Math.random() - 0.5) * 2.4, 0.35, pos.z + (Math.random() - 0.5) * 2.4);
      const ang = Math.random() * Math.PI * 2;
      const spd = speed * (0.45 + Math.random() * 0.75);
      const v = new THREE.Vector3(Math.cos(ang) * spd, speed * (0.65 + Math.random() * 0.7), Math.sin(ang) * spd);
      grp.add(m);
      rocks.push({ m, v, rx: (Math.random() - 0.5) * 10, rz: (Math.random() - 0.5) * 10 });
    }
    this.scene.add(grp);
    this.effects.push({
      mesh: grp,
      life: 1.5,
      maxLife: 1.5,
      update: (e, dt) => {
        for (const r of rocks) {
          r.v.y -= 34 * dt;
          r.m.position.addScaledVector(r.v, dt);
          if (r.m.position.y < 0.15) {
            r.m.position.y = 0.15;
            r.v.y *= -0.35;
            r.v.x *= 0.65;
            r.v.z *= 0.65;
          }
          r.m.rotation.x += r.rx * dt;
          r.m.rotation.z += r.rz * dt;
          if (e.life < 0.4) r.m.scale.setScalar(Math.max(0.01, e.life / 0.4));
        }
      }
    });
  }

  spawnSmokeCloud(pos, count = 10, spread = 3.2, colorHex = 0xd6d3d1) {
    if (this.vfxPool) {
      this.vfxPool.spawnDustBurst(pos, count, {
        spread,
        speed: 4.5 + spread * 1.1,
        colorHex,
        scale: 1.05,
        opacity: 0.56,
        duration: 0.78
      });
      return;
    }
    const grp = new THREE.Group();
    const puffs = [];
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.65 + Math.random() * 0.85, 1),
        new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.55 })
      );
      const ang = Math.random() * Math.PI * 2;
      const r = Math.random() * spread;
      m.position.set(pos.x + Math.cos(ang) * r, 0.5 + Math.random() * 0.9, pos.z + Math.sin(ang) * r);
      const v = new THREE.Vector3(Math.cos(ang) * (2.5 + Math.random() * 4), 2.2 + Math.random() * 3.5, Math.sin(ang) * (2.5 + Math.random() * 4));
      grp.add(m);
      puffs.push({ m, v });
    }
    this.scene.add(grp);
    this.effects.push({
      mesh: grp,
      life: 1.05,
      maxLife: 1.05,
      update: (e, dt) => {
        const ratio = e.life / e.maxLife;
        for (const p of puffs) {
          p.m.position.addScaledVector(p.v, dt);
          p.m.scale.multiplyScalar(1 + dt * 1.4);
          p.m.material.opacity = ratio * 0.55;
        }
      }
    });
  }

  spawnSkyLightning(pos, colorHex = 0x7dd3fc) {
    const grp = new THREE.Group();
    const pts = [];
    let cx = pos.x, cz = pos.z;
    for (let i = 0; i <= 12; i++) {
      const y = 44 * (1 - i / 12);
      const jitter = i === 0 || i === 12 ? 0 : 1.85;
      pts.push(new THREE.Vector3(cx + (Math.random() - 0.5) * jitter, y, cz + (Math.random() - 0.5) * jitter));
    }
    const tube = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.36, 6, false),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.98 })
    );
    const outerTube = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.85, 6, false),
      new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.55 })
    );
    grp.add(tube, outerTube);
    this.scene.add(grp);
    this.spawnRingWave(new THREE.Vector3(pos.x, 0.16, pos.z), colorHex, 9, 0.45);
    this.spawnSmokeCloud(pos, 6, 2.2, 0xcbd5e1);
    this.effects.push({
      mesh: grp,
      life: 0.38,
      maxLife: 0.38,
      update: (e) => {
        const r = e.life / e.maxLife;
        tube.material.opacity = r;
        outerTube.material.opacity = r * 0.55;
      }
    });
  }

  spawnAfterimage(fighter, colorHex = 0x38bdf8) {
    const ghost = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.58 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.0, 0.48), mat);
    body.position.y = 1.45;
    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.55, 12), mat);
    head.position.y = 2.25;
    const legs = new THREE.Mesh(new THREE.BoxGeometry(0.92, 1.0, 0.46), mat);
    legs.position.y = 0.5;
    ghost.add(body, head, legs);
    ghost.position.copy(fighter.pos);
    ghost.rotation.y = fighter.yaw;
    this.scene.add(ghost);
    this.effects.push({
      mesh: ghost,
      life: 0.42,
      maxLife: 0.42,
      update: (e) => {
        mat.opacity = (e.life / e.maxLife) * 0.58;
      }
    });
  }

  spawnChargeVFX(fighter) {
    const form = window.AnimeArena.getFighterFormData(fighter.charId, fighter.formIndex);
    const colHex = new THREE.Color(form.auraColor || '#fde047').getHex();
    this.spawnRingWave(new THREE.Vector3(fighter.pos.x, 0.14, fighter.pos.z), colHex, 7.5, 0.42);
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x78716c, roughness: 0.9, flatShading: true });
    const grp = new THREE.Group();
    const stones = [];
    for (let i = 0; i < 4; i++) {
      const ang = Math.random() * Math.PI * 2;
      const rad = 1.6 + Math.random() * 2.2;
      const st = new THREE.Mesh(new THREE.DodecahedronGeometry(0.14 + Math.random() * 0.16, 0), rockMat);
      st.position.set(fighter.pos.x + Math.cos(ang) * rad, 0.25, fighter.pos.z + Math.sin(ang) * rad);
      grp.add(st);
      stones.push({ st, vy: 2.2 + Math.random() * 2.8, rot: (Math.random() - 0.5) * 6 });
    }
    this.scene.add(grp);
    this.effects.push({
      mesh: grp,
      life: 0.65,
      maxLife: 0.65,
      update: (e, dt) => {
        for (const s of stones) {
          s.st.position.y += s.vy * dt;
          s.st.rotation.y += s.rot * dt;
          s.st.scale.setScalar(Math.max(0.05, e.life / e.maxLife));
        }
      }
    });
  }

  // Zero-allocation pooled [Q] Dash VFX (60 FPS safe)
  spawnDashVFX(fighter, dashDir) {
    if (!fighter) return;
    const form = window.AnimeArena.getFighterFormData(fighter.charId, fighter.formIndex);
    const col = (form && form.auraColor) || (fighter.config && fighter.config.themeColor) || '#38bdf8';
    const dir = (dashDir && dashDir.lengthSq() > 0.0001)
      ? dashDir.clone().normalize()
      : new THREE.Vector3(Math.sin(fighter.yaw || 0), 0, Math.cos(fighter.yaw || 0));
    const footPos = new THREE.Vector3(fighter.pos.x, fighter.pos.y + 0.15, fighter.pos.z);
    const midPos = new THREE.Vector3(fighter.pos.x, fighter.pos.y + 1.55, fighter.pos.z);
    const backDir = dir.clone().negate();

    if (this.vfxPool) {
      this.vfxPool.spawnDustBurst(footPos, 9, { spread: 0.9, speed: 8.5, scale: 0.85, duration: 0.42 });
      this.vfxPool.spawnShockwaveRing(midPos, col, 4.4, 0.24, dir);
      this.vfxPool.spawnHitSparks(midPos, backDir, col, 14, 0.82);
      this.vfxPool.spawnRibbon(midPos, fighter.yaw, col, { radius: 1.95, duration: 0.16, tiltX: 0.08, tiltZ: 0.14, opacity: 0.88 });
    }

    if (window.AnimeArena && window.AnimeArena.sound) {
      window.AnimeArena.sound.play('swing');
      window.AnimeArena.sound.playTone(520, 170, 0.15, 'triangle', 0.24);
    }
  }

  // =========================================================================
  // BESPOKE GOKU FORM SKILLS (EACH FORM PLAYS & LOOKS COMPLETELY DIFFERENT!)
  // =========================================================================
  doKameCharged(attacker, target, fwd, skill, dmgScale) {
    const isSSJ4 = attacker.formIndex === 4;
    const isSSJ3 = attacker.formIndex === 3;
    const isSSJ2 = attacker.formIndex === 2;
    this.game.showSkillBanner(`${attacker.config.name}: ${skill.name.toUpperCase()}!`, skill.color);
    attacker.anim = 'cast_beam';
    attacker.animTimer = 1.25;
    window.AnimeArena.sound.play('transform');

    const colHex = new THREE.Color(skill.color).getHex();
    const chargeOrb = new THREE.Mesh(
      new THREE.SphereGeometry(0.75, 14, 14),
      new THREE.MeshBasicMaterial({ color: colHex, transparent: true, opacity: 0.9 })
    );
    chargeOrb.position.copy(attacker.pos).add(new THREE.Vector3(fwd.x * 1.1, 1.85, fwd.z * 1.1));
    this.scene.add(chargeOrb);
    this.effects.push({
      mesh: chargeOrb,
      life: 0.34,
      maxLife: 0.34,
      update: (e) => {
        const s = 0.5 + (1 - e.life / e.maxLife) * 1.3;
        chargeOrb.scale.setScalar(s);
        chargeOrb.position.copy(attacker.pos).add(new THREE.Vector3(fwd.x * 1.1, 1.85, fwd.z * 1.1));
      }
    });
    this.spawnRingWave(new THREE.Vector3(attacker.pos.x, 0.16, attacker.pos.z), colHex, 8, 0.35);

    setTimeout(() => {
      if (attacker.hp <= 0) return;
      window.AnimeArena.sound.play('beam');
      const liveFwd = new THREE.Vector3(Math.sin(attacker.yaw), 0, Math.cos(attacker.yaw)).normalize();
      const radius = isSSJ4 ? 2.4 : (isSSJ3 ? 2.1 : (isSSJ2 ? 1.75 : 1.45));
      this.spawnBeam(attacker, target, liveFwd, skill.color, isSSJ4 ? 0xfef08a : 0xffffff, skill.range, radius, skill.damage * dmgScale, 1.05);
      this.game.addShake(isSSJ4 || isSSJ3 ? 0.95 : 0.55);

      for (let d = 5; d <= 25; d += 7) {
        const p = attacker.pos.clone().addScaledVector(liveFwd, d);
        this.spawnSmokeCloud(p, 4, 1.8, isSSJ4 ? 0x7f1d1d : 0xd6d3d1);
        if (isSSJ3 || isSSJ4 || d === 12) this.spawnRockDebris(p, 5, 11);
      }
      if (isSSJ2 || isSSJ3 || isSSJ4) {
        this.spawnSkyLightning(attacker.pos.clone().addScaledVector(liveFwd, 12), isSSJ4 ? 0xef4444 : 0x7dd3fc);
      }
    }, 320);
  }

  doKaiokenSlam(attacker, target, fwd, skill, dmgScale) {
    window.AnimeArena.sound.play('transform');
    this.game.showSkillBanner('KAIOKEN x4 ĐỘT KÍCH!', '#ef4444');
    attacker.anim = 'skill';
    attacker.animTimer = 0.65;
    for (let i = 0; i < 3; i++) {
      setTimeout(() => {
        if (attacker.hp <= 0) return;
        this.spawnAfterimage(attacker, 0xef4444);
        attacker.pos.addScaledVector(fwd, 4.8);
      }, i * 70);
    }
    setTimeout(() => {
      if (attacker.hp <= 0) return;
      const slamPos = target && attacker.pos.distanceTo(target.pos) < 12 ? target.pos.clone() : attacker.pos.clone();
      this.spawnCrater(slamPos, 6.2, 0xef4444);
      this.spawnRockDebris(slamPos, 14, 16);
      this.spawnSmokeCloud(slamPos, 10, 3.2, 0xe7e5e4);
      window.AnimeArena.sound.play('explosion');
      this.game.addShake(0.8);
      if (target && target.hp > 0 && attacker.pos.distanceTo(target.pos) <= 10.5) {
        this.applyDamage(attacker, target, skill.damage * dmgScale, fwd.clone().multiplyScalar(20).setY(10), 0.7, true);
      }
    }, 240);
  }

  doSpiritBombCharge(attacker, target, fwd, skill, dmgScale) {
    window.AnimeArena.sound.play('transform');
    this.game.showSkillBanner(`${attacker.config.name}: ${skill.name.toUpperCase()}!`, skill.color);
    attacker.anim = 'ultimate';
    attacker.animTimer = 1.4;
    const colHex = new THREE.Color(skill.color).getHex();

    const orbPos = attacker.pos.clone().add(new THREE.Vector3(0, 6.2, 0));
    const chargeSphere = new THREE.Mesh(
      new THREE.SphereGeometry(0.6, 18, 18),
      new THREE.MeshBasicMaterial({ color: colHex, transparent: true, opacity: 0.78 })
    );
    chargeSphere.position.copy(orbPos);
    this.scene.add(chargeSphere);

    const moteGrp = new THREE.Group();
    const motes = [];
    for (let i = 0; i < 26; i++) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.22, 6, 6), new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? 0xffffff : colHex }));
      const ang = Math.random() * Math.PI * 2;
      const dist = 12 + Math.random() * 14;
      m.position.set(orbPos.x + Math.cos(ang) * dist, orbPos.y + (Math.random() - 0.3) * 14, orbPos.z + Math.sin(ang) * dist);
      moteGrp.add(m);
      motes.push(m);
    }
    this.scene.add(moteGrp);

    this.effects.push({
      mesh: chargeSphere,
      life: 0.68,
      maxLife: 0.68,
      update: (e) => {
        const p = 1 - e.life / e.maxLife;
        chargeSphere.scale.setScalar(1 + p * 4.8);
      }
    });
    this.effects.push({
      mesh: moteGrp,
      life: 0.68,
      maxLife: 0.68,
      update: (e, dt) => {
        for (const m of motes) m.position.lerp(orbPos, Math.min(1, dt * 6.5));
      }
    });

    setTimeout(() => {
      if (attacker.hp <= 0) return;
      const liveFwd = new THREE.Vector3(Math.sin(attacker.yaw), 0, Math.cos(attacker.yaw)).normalize();
      this.spawnGiantOrb(attacker, target, liveFwd, colHex, 0xffffff, 4.0, skill.damage * dmgScale, 28);
      this.game.addShake(0.9);
    }, 680);
  }

  doAngryCone(attacker, target, fwd, skill, dmgScale) {
    window.AnimeArena.sound.play('beam');
    this.game.showSkillBanner(`${attacker.config.name}: ${skill.name.toUpperCase()}!`, skill.color);
    attacker.anim = 'skill';
    attacker.animTimer = 0.68;
    const colHex = new THREE.Color(skill.color).getHex();

    const coneGeo = new THREE.ConeGeometry(6.5, skill.range * 0.72, 20, 1, true);
    coneGeo.rotateX(-Math.PI / 2);
    coneGeo.translate(0, 0, skill.range * 0.36);
    const cone = new THREE.Mesh(
      coneGeo,
      new THREE.MeshBasicMaterial({ color: colHex, transparent: true, opacity: 0.72, side: THREE.DoubleSide })
    );
    cone.position.copy(attacker.pos).add(new THREE.Vector3(fwd.x * 1.4, 1.85, fwd.z * 1.4));
    cone.rotation.y = attacker.yaw;
    this.scene.add(cone);

    this.spawnSmokeCloud(attacker.pos.clone().addScaledVector(fwd, 6), 9, 3.8, 0xe7e5e4);
    this.spawnRockDebris(attacker.pos.clone().addScaledVector(fwd, 5), 10, 14);
    this.game.addShake(0.65);

    if (target && target.hp > 0) {
      const toT = new THREE.Vector3().subVectors(target.pos, attacker.pos);
      const dist = toT.length();
      toT.y = 0;
      const dot = dist > 0.1 ? toT.normalize().dot(fwd) : 1;
      if (dist <= skill.range * 0.85 && dot > 0.35) {
        this.applyDamage(attacker, target, skill.damage * dmgScale, fwd.clone().multiplyScalar(28).setY(8), 0.55, true);
        this.spawnCrater(target.pos, 5.2, colHex);
      }
    }

    this.effects.push({
      mesh: cone,
      life: 0.52,
      maxLife: 0.52,
      update: (e) => {
        const p = 1 - e.life / e.maxLife;
        cone.scale.set(0.5 + p * 1.15, 0.5 + p * 1.15, 0.7 + p * 0.45);
        cone.material.opacity = (1 - p) * 0.75;
      }
    });
  }

  doGoldenNova(attacker, target, skill, dmgScale) {
    window.AnimeArena.sound.play('explosion');
    this.game.showSkillBanner('SIÊU SAIYAN BỘC KHÍ!', '#facc15');
    attacker.anim = 'ultimate';
    attacker.animTimer = 0.75;
    const pillar = new THREE.Mesh(
      new THREE.CylinderGeometry(5.5, 7.2, 32, 20, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.65, side: THREE.DoubleSide })
    );
    pillar.position.set(attacker.pos.x, 16, attacker.pos.z);
    this.scene.add(pillar);
    this.spawnCrater(attacker.pos, 8.5, 0xfacc15);
    this.spawnRockDebris(attacker.pos, 18, 19);
    this.spawnSmokeCloud(attacker.pos, 14, 5.5, 0xfef3c7);
    this.spawnRingWave(attacker.pos.clone().add(new THREE.Vector3(0, 0.2, 0)), 0xfde047, 20, 0.65);
    this.game.addShake(0.95);

    if (target && target.hp > 0 && attacker.pos.distanceTo(target.pos) <= skill.range) {
      const push = new THREE.Vector3().subVectors(target.pos, attacker.pos).setY(0).normalize();
      this.applyDamage(attacker, target, skill.damage * dmgScale, push.multiplyScalar(25).setY(12), 0.7, true);
    }
    this.effects.push({
      mesh: pillar,
      life: 0.68,
      maxLife: 0.68,
      update: (e) => {
        const r = e.life / e.maxLife;
        pillar.scale.set(1 + (1 - r) * 0.9, 1, 1 + (1 - r) * 0.9);
        pillar.material.opacity = r * 0.65;
      }
    });
  }

  doSkyLightningStrike(attacker, target, skill, dmgScale) {
    this.game.showSkillBanner('LÔI PHẠT THIÊN GIÁNG!', '#60a5fa');
    attacker.anim = 'skill';
    attacker.animTimer = 0.7;
    const basePos = target && target.hp > 0
      ? target.pos.clone()
      : attacker.pos.clone().add(new THREE.Vector3(Math.sin(attacker.yaw) * 16, 0, Math.cos(attacker.yaw) * 16));

    for (let i = 0; i < 3; i++) {
      setTimeout(() => {
        if (attacker.hp <= 0) return;
        window.AnimeArena.sound.play('explosion');
        const strikePos = i === 0 ? basePos.clone() : (target && target.hp > 0 ? target.pos.clone() : basePos.clone()).add(new THREE.Vector3((Math.random() - 0.5) * 3.5, 0, (Math.random() - 0.5) * 3.5));
        this.spawnSkyLightning(strikePos, 0x60a5fa);
        this.spawnCrater(strikePos, 4.8, 0x38bdf8);
        this.spawnRockDebris(strikePos, 8, 13);
        this.game.addShake(0.65);
        if (target && target.hp > 0 && target.pos.distanceTo(strikePos) <= 8.5) {
          this.applyDamage(attacker, target, (skill.damage / 3) * dmgScale, new THREE.Vector3(0, 7, 0), 0.55, i === 2);
        }
      }, i * 210);
    }
  }

  doVanishBlitz(attacker, target, skill, dmgScale) {
    this.game.showSkillBanner(`${attacker.config.name}: ${skill.name.toUpperCase()}!`, skill.color);
    const colHex = new THREE.Color(skill.color).getHex();
    const offsets = [[3.2, 0], [-3.2, 0], [0, -3.2], [2.4, 2.4], [0, 3.0]];
    offsets.forEach(([ox, oz], idx) => {
      setTimeout(() => {
        if (attacker.hp <= 0) return;
        const isFinisher = idx === offsets.length - 1;
        this.spawnAfterimage(attacker, colHex);
        if (target && target.hp > 0) {
          attacker.pos.set(target.pos.x + ox, target.pos.y + (isFinisher ? 2.4 : 0), target.pos.z + oz);
          attacker.yaw = Math.atan2(target.pos.x - attacker.pos.x, target.pos.z - attacker.pos.z);
        }
        attacker.anim = 'attack';
        attacker.animTimer = 0.25;
        attacker.comboStep = idx + 1;
        window.AnimeArena.sound.play(isFinisher ? 'explosion' : 'teleport');
        this.spawnLimbTrail(attacker, { comboStep: (idx % 4) + 1, color: skill.color, radius: isFinisher ? 2.8 : 2.15, duration: 0.15, isFinisher });
        this.spawnBurst(attacker.pos.clone().add(new THREE.Vector3(0, 1.5, 0)), skill.color, isFinisher ? 28 : 12);

        if (isFinisher) {
          const hitPos = target ? target.pos.clone() : attacker.pos.clone();
          this.spawnCrater(hitPos, 6.8, colHex);
          this.spawnRockDebris(hitPos, 14, 17);
          this.spawnSmokeCloud(hitPos, 10, 3.6, 0xe7e5e4);
          this.game.addShake(0.85);
        }
        if (target && target.hp > 0 && attacker.pos.distanceTo(target.pos) < 8.5) {
          const fwd = new THREE.Vector3(Math.sin(attacker.yaw), 0, Math.cos(attacker.yaw));
          const kb = isFinisher ? fwd.multiplyScalar(24).setY(10) : new THREE.Vector3(0, 2.2, 0);
          this.applyDamage(attacker, target, (skill.damage / offsets.length) * dmgScale, kb, isFinisher ? 0.75 : 0.3, isFinisher);
        }
      }, idx * 125);
    });
  }

  doHelixWaves(attacker, target, fwd, skill, dmgScale) {
    window.AnimeArena.sound.play('rasengan');
    attacker.anim = 'skill';
    attacker.animTimer = 0.55;
    const grp = new THREE.Group();
    const orb1 = new THREE.Mesh(new THREE.SphereGeometry(0.85, 12, 12), new THREE.MeshBasicMaterial({ color: 0xfde047 }));
    const orb2 = new THREE.Mesh(new THREE.SphereGeometry(0.85, 12, 12), new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
    orb1.position.x = 1.4;
    orb2.position.x = -1.4;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.4, 0.14, 6, 18), new THREE.MeshBasicMaterial({ color: 0x60a5fa, transparent: true, opacity: 0.8 }));
    grp.add(orb1, orb2, ring);
    grp.position.copy(attacker.pos).add(new THREE.Vector3(fwd.x * 2, 1.8, fwd.z * 2));
    grp.rotation.y = attacker.yaw;
    this.scene.add(grp);

    this.projectiles.push({
      mesh: grp,
      owner: attacker,
      target,
      vel: fwd.clone().multiplyScalar(36),
      homing: 2.5,
      radius: 2.6,
      damage: skill.damage * dmgScale,
      color: '#38bdf8',
      life: 1.65,
      kbForce: 18,
      spinZ: 24,
      giantExplosion: 6.5
    });
  }

  doFlankBarrage(attacker, target, fwd, skill, dmgScale) {
    const count = skill.count || 8;
    for (let i = 0; i < count; i++) {
      setTimeout(() => {
        if (attacker.hp <= 0) return;
        window.AnimeArena.sound.play('barrage');
        const side = i % 2 === 0 ? 1 : -1;
        const ang = attacker.yaw + side * (0.65 - Math.floor(i / 2) * 0.08);
        const dir = new THREE.Vector3(Math.sin(ang), 0, Math.cos(ang)).normalize();
        const mesh = new THREE.Mesh(
          new THREE.SphereGeometry(0.62, 10, 10),
          new THREE.MeshBasicMaterial({ color: side > 0 ? 0xfde047 : 0x60a5fa })
        );
        mesh.position.copy(attacker.pos).add(new THREE.Vector3(dir.x * 1.8, 1.95, dir.z * 1.8));
        this.scene.add(mesh);
        this.projectiles.push({
          mesh,
          owner: attacker,
          target,
          vel: dir.multiplyScalar(38),
          homing: 5.2,
          radius: 1.5,
          damage: skill.damage * dmgScale,
          color: '#60a5fa',
          life: 1.8,
          kbForce: 8
        });
      }, i * 65);
    }
  }

  build3DDragonMesh(bodyHex, accentHex, scale = 1.0) {
    const dragon = new THREE.Group();
    const bodyMat = new THREE.MeshBasicMaterial({ color: bodyHex, transparent: true, opacity: 0.92 });
    const glowMat = new THREE.MeshBasicMaterial({ color: accentHex });

    const head = new THREE.Group();
    const snout = new THREE.Mesh(new THREE.ConeGeometry(0.95 * scale, 2.5 * scale, 6), bodyMat);
    snout.rotation.x = Math.PI / 2;
    head.add(snout);
    [-0.55, 0.55].forEach((sx) => {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.18 * scale, 1.5 * scale, 5), glowMat);
      horn.position.set(sx * scale, 0.75 * scale, -0.8 * scale);
      horn.rotation.x = -0.6;
      horn.rotation.z = sx < 0 ? 0.35 : -0.35;
      head.add(horn);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.22 * scale, 8, 8), new THREE.MeshBasicMaterial({ color: 0xff2222 }));
      eye.position.set(sx * 0.65 * scale, 0.25 * scale, 0.35 * scale);
      head.add(eye);
      const whisker = new THREE.Mesh(new THREE.CylinderGeometry(0.05 * scale, 0.02 * scale, 2.2 * scale, 5), glowMat);
      whisker.position.set(sx * 0.9 * scale, -0.1 * scale, 0.5 * scale);
      whisker.rotation.z = sx < 0 ? 1.1 : -1.1;
      head.add(whisker);
    });
    dragon.add(head);

    const segments = [];
    for (let s = 1; s <= 14; s++) {
      const r = Math.max(0.22, (0.88 - s * 0.045)) * scale;
      const seg = new THREE.Mesh(new THREE.SphereGeometry(r, 8, 8), s % 2 === 0 ? bodyMat : glowMat);
      seg.position.set(0, 0, -s * 0.78 * scale);
      dragon.add(seg);
      segments.push(seg);
    }
    dragon.userData.segments = segments;
    return dragon;
  }

  doShenronDragon3D(attacker, target, fwd, skill, dmgScale) {
    window.AnimeArena.sound.play('excalibur');
    this.game.showSkillBanner(`${attacker.config.name}: ${skill.name.toUpperCase()}!`, skill.color);
    attacker.anim = 'skill';
    attacker.animTimer = 0.85;
    attacker.vel.x = fwd.x * 26;
    attacker.vel.z = fwd.z * 26;

    const isCrimson = attacker.formIndex === 4;
    const dragon = this.build3DDragonMesh(isCrimson ? 0xef4444 : 0xfacc15, isCrimson ? 0xfde047 : 0xffffff, isCrimson ? 1.35 : 1.15);
    dragon.position.copy(attacker.pos).add(new THREE.Vector3(fwd.x * 2, 2.0, fwd.z * 2));
    dragon.rotation.y = attacker.yaw;
    this.scene.add(dragon);
    this.spawnSmokeCloud(attacker.pos, 10, 3.0, isCrimson ? 0xfca5a5 : 0xfef3c7);
    this.spawnRockDebris(attacker.pos, 10, 14);
    this.game.addShake(0.85);

    this.projectiles.push({
      mesh: dragon,
      owner: attacker,
      target,
      vel: fwd.clone().multiplyScalar(36),
      homing: 3.4,
      radius: 3.5,
      damage: skill.damage * dmgScale,
      color: skill.color,
      life: 1.75,
      kbForce: 28,
      giantExplosion: 10.5,
      dragonUndulate: true
    });
  }

  doTwinDragons(attacker, target, fwd, skill, dmgScale) {
    window.AnimeArena.sound.play('transform');
    this.game.showSkillBanner('SONG LONG XUNG THIÊN!', '#f59e0b');
    attacker.anim = 'skill';
    attacker.animTimer = 0.65;
    [-0.45, 0.45].forEach((offset) => {
      const ang = attacker.yaw + offset;
      const dir = new THREE.Vector3(Math.sin(ang), 0, Math.cos(ang)).normalize();
      const d = this.build3DDragonMesh(0xf59e0b, 0xfef08a, 0.78);
      d.position.copy(attacker.pos).add(new THREE.Vector3(dir.x * 2.2, 1.9, dir.z * 2.2));
      d.rotation.y = ang;
      this.scene.add(d);
      this.projectiles.push({
        mesh: d,
        owner: attacker,
        target,
        vel: dir.multiplyScalar(34),
        homing: 4.5,
        radius: 2.6,
        damage: (skill.damage / 2) * dmgScale,
        color: '#f59e0b',
        life: 1.7,
        kbForce: 18,
        giantExplosion: 6.5,
        dragonUndulate: true
      });
    });
  }

  doDimensionScream(attacker, target, skill, dmgScale) {
    window.AnimeArena.sound.play('excalibur');
    this.game.showSkillBanner(`${attacker.config.name}: ${skill.name.toUpperCase()}!`, skill.color);
    attacker.anim = 'ultimate';
    attacker.animTimer = 1.2;
    const colHex = new THREE.Color(skill.color).getHex();

    for (let w = 0; w < 3; w++) {
      setTimeout(() => {
        if (attacker.hp <= 0) return;
        window.AnimeArena.sound.play('explosion');
        this.spawnExplosionDome(attacker.pos.clone().add(new THREE.Vector3(0, 1.6, 0)), skill.color, 10 + w * 6);
        this.spawnRockDebris(attacker.pos, 14, 18);
        this.spawnSmokeCloud(attacker.pos, 12, 6, 0xe7e5e4);
        this.game.addShake(1.1);
        for (let b = 0; b < 2; b++) {
          const ang = Math.random() * Math.PI * 2;
          const dist = 6 + Math.random() * 14;
          this.spawnSkyLightning(new THREE.Vector3(attacker.pos.x + Math.cos(ang) * dist, 0, attacker.pos.z + Math.sin(ang) * dist), colHex);
        }
        if (w === 1) this.spawnCrater(attacker.pos, 11, colHex);
        if (target && target.hp > 0 && attacker.pos.distanceTo(target.pos) <= skill.range * 0.72) {
          const push = new THREE.Vector3().subVectors(target.pos, attacker.pos).setY(0).normalize();
          this.applyDamage(attacker, target, (skill.damage / 3) * dmgScale, push.multiplyScalar(18).setY(10), 0.7, true);
        }
      }, w * 280);
    }
  }

  // --- ULTRA GOKU [1]: THẦN KÍCH VÔ THANH (8 silver air-pressure shock blades!) ---
  doUIUnseenStrikes(attacker, target, fwd, skill, dmgScale) {
    attacker.anim = 'attack';
    attacker.animTimer = 0.65;
    const count = skill.count || 8;
    for (let i = 0; i < count; i++) {
      setTimeout(() => {
        if (attacker.hp <= 0) return;
        window.AnimeArena.sound.play('slash');
        const ang = attacker.yaw + (Math.random() - 0.5) * 0.28;
        const dir = new THREE.Vector3(Math.sin(ang), 0, Math.cos(ang)).normalize();
        const blade = new THREE.Mesh(
          new THREE.RingGeometry(1.1, 1.85, 16, 1, 0, Math.PI * 0.9),
          new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? 0xf8fafc : 0x7dd3fc, transparent: true, opacity: 0.92, side: THREE.DoubleSide })
        );
        blade.position.copy(attacker.pos).add(new THREE.Vector3(dir.x * 1.8, 1.5 + (Math.random() - 0.5) * 1.1, dir.z * 1.8));
        blade.rotation.set((Math.random() - 0.5) * 1.2, ang + Math.PI / 2, (Math.random() - 0.5) * 1.2);
        this.scene.add(blade);
        this.projectiles.push({
          mesh: blade,
          owner: attacker,
          target,
          vel: dir.multiplyScalar(54),
          homing: 3.8,
          radius: 1.9,
          damage: skill.damage * dmgScale,
          color: '#e0f2fe',
          life: 1.2,
          kbForce: 8
        });
      }, i * 60);
    }
  }

  // --- ULTRA GOKU [4]: ÁP LỰC HƯ KHÔNG (Silver-Blue Galaxy Impact Dome + Silver Sky Lightning!) ---
  doUIGalaxyImpact(attacker, target, skill, dmgScale) {
    window.AnimeArena.sound.play('excalibur');
    this.game.showSkillBanner('ULTRA GOKU: ÁP LỰC HƯ KHÔNG!', '#e0f2fe');
    attacker.anim = 'ultimate';
    attacker.animTimer = 0.85;
    this.spawnExplosionDome(attacker.pos.clone().add(new THREE.Vector3(0, 1.8, 0)), '#bae6fd', 15);
    this.spawnCrater(attacker.pos, 10, 0x38bdf8);
    this.spawnRockDebris(attacker.pos, 18, 19);
    this.spawnSmokeCloud(attacker.pos, 14, 5.5, 0xe0f2fe);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      this.spawnSkyLightning(new THREE.Vector3(attacker.pos.x + Math.cos(a) * 9, 0, attacker.pos.z + Math.sin(a) * 9), 0xe0f2fe);
    }
    this.game.addShake(1.0);
    if (target && target.hp > 0 && attacker.pos.distanceTo(target.pos) <= skill.range * 0.75) {
      const push = new THREE.Vector3().subVectors(target.pos, attacker.pos).setY(0).normalize();
      this.applyDamage(attacker, target, skill.damage * dmgScale, push.multiplyScalar(28).setY(11), 0.8, true);
    }
  }

  // --- ULTRA GOKU [6]: SUPREME KAMEHAMEHA (Cosmic Silver-Blue Beam + Sky Lightning!) ---
  doUISupremeKame(attacker, target, fwd, skill, dmgScale) {
    window.AnimeArena.sound.play('transform');
    this.game.showSkillBanner('SUPREME KAMEHAMEHA — BẢN NĂNG VÔ CỰC!', '#e0f2fe');
    attacker.anim = 'cast_beam';
    attacker.animTimer = 1.45;
    this.spawnRingWave(new THREE.Vector3(attacker.pos.x, 0.16, attacker.pos.z), 0xe0f2fe, 14, 0.45);
    this.spawnSkyLightning(attacker.pos.clone(), 0x7dd3fc);

    setTimeout(() => {
      if (attacker.hp <= 0) return;
      window.AnimeArena.sound.play('excalibur');
      const liveFwd = new THREE.Vector3(Math.sin(attacker.yaw), 0, Math.cos(attacker.yaw)).normalize();
      this.spawnBeam(attacker, target, liveFwd, '#38bdf8', 0xffffff, skill.range, 2.85, skill.damage * dmgScale, 1.3);
      this.game.addShake(1.15);
      for (let d = 6; d <= 30; d += 8) {
        const p = attacker.pos.clone().addScaledVector(liveFwd, d);
        this.spawnSmokeCloud(p, 5, 2.5, 0xe0f2fe);
        this.spawnRockDebris(p, 6, 14);
        this.spawnSkyLightning(p, 0xe0f2fe);
      }
    }, 340);
  }

  // =========================================================================
  // BESPOKE LUFFY GEAR VFX (STRETCHING FISTS, ELEPHANT SLAM, BAJRANG GUN, KAMINARI!)
  // =========================================================================
  doLuffyStretchFist(attacker, target, fwd, skill, dmgScale) {
    window.AnimeArena.sound.play('swing');
    attacker.anim = 'attack';
    attacker.animTimer = 0.52;
    this.spawnLimbTrail(attacker, { color: skill.color || '#ef4444', radius: 2.35, tiltZ: 0.18, duration: 0.15 });
    const isHaki = attacker.formIndex >= 1 && attacker.formIndex <= 3;
    const isG5 = attacker.formIndex === 4;
    const fistScale = attacker.formIndex === 1 ? 2.2 : (attacker.formIndex === 2 ? 1.75 : 1.0);
    const armCol = isG5 ? 0xffffff : (isHaki ? 0x18181b : 0xf3c396);
    const glowCol = isG5 ? 0xfef08a : (isHaki ? 0xdc2626 : 0xef4444);

    // 3D Stretching Rubber Arm + Fist shooting forward!
    const grp = new THREE.Group();
    const armLen = skill.range * 0.65;
    const armGeo = new THREE.CylinderGeometry(0.22 * fistScale, 0.18 * fistScale, armLen, 8);
    armGeo.rotateX(Math.PI / 2);
    armGeo.translate(0, 0, armLen / 2);
    const armMesh = new THREE.Mesh(armGeo, new THREE.MeshToonMaterial({ color: armCol }));
    const fistMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.62 * fistScale, 0.62 * fistScale, 0.72 * fistScale),
      new THREE.MeshStandardMaterial({ color: armCol, emissive: glowCol, emissiveIntensity: 0.45 })
    );
    fistMesh.position.z = armLen;
    grp.add(armMesh, fistMesh);
    grp.position.copy(attacker.pos).add(new THREE.Vector3(fwd.x * 1.0, 1.75, fwd.z * 1.0));
    grp.rotation.y = attacker.yaw;
    this.scene.add(grp);

    this.spawnSmokeCloud(attacker.pos.clone().addScaledVector(fwd, 4), 6, 2.2, 0xe7e5e4);
    let hitDone = false;
    this.effects.push({
      mesh: grp,
      life: 0.42,
      maxLife: 0.42,
      update: (e) => {
        const p = 1 - e.life / e.maxLife;
        const ext = p < 0.55 ? (p / 0.55) : (1 - (p - 0.55) / 0.45);
        grp.scale.set(1, 1, Math.max(0.08, ext));
        if (!hitDone && p > 0.25 && target && target.hp > 0) {
          const toT = new THREE.Vector3().subVectors(target.pos, attacker.pos);
          const dist = toT.length();
          toT.y = 0;
          const dot = dist > 0.1 ? toT.normalize().dot(fwd) : 1;
          if (dist <= armLen + 3.2 && dot > 0.35) {
            hitDone = true;
            this.applyDamage(attacker, target, skill.damage * dmgScale, fwd.clone().multiplyScalar(24).setY(7), 0.5, true);
            this.spawnCrater(target.pos, 4.5, glowCol);
            this.spawnRockDebris(target.pos, 10, 14);
            this.game.addShake(0.65);
          }
        }
      }
    });
  }

  // PURE RUBBER GATLING: Rapid flurry of 12-14 stretching 3D rubber arms & fists (ZERO energy balls!)
  doLuffyGatlingArms(attacker, target, fwd, skill, dmgScale) {
    attacker.anim = 'attack';
    attacker.animTimer = 0.85;
    const isHaki = attacker.formIndex >= 1 && attacker.formIndex <= 3;
    const isG5 = attacker.formIndex === 4;
    const armCol = isG5 ? 0xffffff : (isHaki ? 0x18181b : 0xf3c396);
    const rimCol = isG5 ? 0xfef08a : (isHaki ? 0xdc2626 : 0xef4444);
    const fScale = attacker.formIndex === 1 ? 1.85 : (attacker.formIndex === 2 ? 1.65 : 1.0);
    const count = skill.count || 10;
    const right = new THREE.Vector3(Math.cos(attacker.yaw), 0, -Math.sin(attacker.yaw));

    for (let i = 0; i < count; i++) {
      setTimeout(() => {
        if (attacker.hp <= 0) return;
        window.AnimeArena.sound.play('swing');
        const ox = (Math.random() - 0.5) * 2.2;
        const oy = 1.3 + Math.random() * 1.2;
        const reach = (skill.range * 0.52) * (0.75 + Math.random() * 0.35);

        const grp = new THREE.Group();
        const armGeo = new THREE.CylinderGeometry(0.18 * fScale, 0.14 * fScale, reach, 6);
        armGeo.rotateX(Math.PI / 2);
        armGeo.translate(0, 0, reach / 2);
        const arm = new THREE.Mesh(armGeo, new THREE.MeshToonMaterial({ color: armCol }));
        const fist = new THREE.Mesh(
          new THREE.BoxGeometry(0.54 * fScale, 0.54 * fScale, 0.62 * fScale),
          new THREE.MeshStandardMaterial({ color: armCol, emissive: rimCol, emissiveIntensity: 0.4 })
        );
        fist.position.z = reach;
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(0.4 * fScale, 0.75 * fScale, 12),
          new THREE.MeshBasicMaterial({ color: rimCol, transparent: true, opacity: 0.75, side: THREE.DoubleSide })
        );
        ring.position.z = reach * 0.9;
        grp.add(arm, fist, ring);
        grp.position.copy(attacker.pos).addScaledVector(right, ox).add(new THREE.Vector3(0, oy, 0));
        grp.rotation.y = attacker.yaw + (Math.random() - 0.5) * 0.18;
        this.scene.add(grp);

        this.effects.push({
          mesh: grp,
          life: 0.18,
          maxLife: 0.18,
          update: (e) => {
            const p = 1 - e.life / e.maxLife;
            grp.scale.set(1, 1, p < 0.5 ? p * 2 : (1 - p) * 2);
          }
        });

        if (target && target.hp > 0) {
          const toT = new THREE.Vector3().subVectors(target.pos, attacker.pos);
          const dist = toT.length();
          toT.y = 0;
          const dot = dist > 0.1 ? toT.normalize().dot(fwd) : 1;
          if (dist <= reach + 3.8 && dot > 0.25) {
            this.applyDamage(attacker, target, skill.damage * dmgScale, fwd.clone().multiplyScalar(5.5).setY(1.2), 0.16, i === count - 1);
            if (i % 3 === 0) this.spawnSmokeCloud(target.pos, 3, 1.5, 0xe7e5e4);
          }
        }
      }, i * 65);
    }
  }

  // PURE RUBBER TWIN PALMS (Bazooka / Grizzly Magnum / Kong Organ — BOTH arms stretch forward together!)
  doLuffyTwinPalms(attacker, target, fwd, skill, dmgScale) {
    window.AnimeArena.sound.play('heavy_hit');
    this.game.showSkillBanner(`${attacker.config.name}: ${skill.name.toUpperCase()}!`, skill.color);
    attacker.anim = 'cast_beam';
    attacker.animTimer = 0.58;
    const isHaki = attacker.formIndex >= 1;
    const fScale = attacker.formIndex === 1 ? 2.3 : (attacker.formIndex === 2 ? 2.0 : 1.15);
    const armCol = isHaki ? 0x18181b : 0xf3c396;
    const rimCol = isHaki ? 0xdc2626 : 0xef4444;
    const right = new THREE.Vector3(Math.cos(attacker.yaw), 0, -Math.sin(attacker.yaw));
    const reach = skill.range * 0.65;

    const grp = new THREE.Group();
    [-0.9 * (fScale > 1.5 ? 1.4 : 1), 0.9 * (fScale > 1.5 ? 1.4 : 1)].forEach((sideX) => {
      const armGeo = new THREE.CylinderGeometry(0.24 * fScale, 0.18 * fScale, reach, 8);
      armGeo.rotateX(Math.PI / 2);
      armGeo.translate(0, 0, reach / 2);
      const arm = new THREE.Mesh(armGeo, new THREE.MeshToonMaterial({ color: armCol }));
      arm.position.x = sideX;
      const palm = new THREE.Mesh(
        new THREE.BoxGeometry(0.82 * fScale, 0.85 * fScale, 0.45 * fScale),
        new THREE.MeshStandardMaterial({ color: armCol, emissive: rimCol, emissiveIntensity: 0.45 })
      );
      palm.position.set(sideX, 0, reach);
      grp.add(arm, palm);
    });
    grp.position.copy(attacker.pos).add(new THREE.Vector3(0, 1.75, 0));
    grp.rotation.y = attacker.yaw;
    this.scene.add(grp);
    this.spawnSmokeCloud(attacker.pos.clone().addScaledVector(fwd, 5), 10, 3.2, 0xe7e5e4);
    this.spawnRockDebris(attacker.pos.clone().addScaledVector(fwd, 5), 10, 14);
    this.game.addShake(0.75);

    let hitDone = false;
    this.effects.push({
      mesh: grp,
      life: 0.48,
      maxLife: 0.48,
      update: (e) => {
        const p = 1 - e.life / e.maxLife;
        grp.scale.set(1, 1, p < 0.5 ? p * 2 : (1 - p) * 2);
        if (!hitDone && p > 0.25 && target && target.hp > 0) {
          const toT = new THREE.Vector3().subVectors(target.pos, attacker.pos);
          const dist = toT.length();
          toT.y = 0;
          if (dist <= reach + 4.2 && (dist < 3 || toT.normalize().dot(fwd) > 0.3)) {
            hitDone = true;
            this.applyDamage(attacker, target, skill.damage * dmgScale, fwd.clone().multiplyScalar(32).setY(9), 0.65, true);
            this.spawnCrater(target.pos, 6.2, rimCol);
            this.spawnRockDebris(target.pos, 12, 16);
          }
        }
      }
    });
  }

  // BENDING ZIG-ZAG RUBBER HAKI ARMS (Culverin / Jet Culverin / Black Mamba / King Cobra / Hydra!)
  doLuffyBendingCulverin(attacker, target, fwd, skill, dmgScale) {
    this.game.showSkillBanner(`${attacker.config.name}: ${skill.name.toUpperCase()}!`, skill.color);
    attacker.anim = 'attack';
    attacker.animTimer = 0.75;
    const count = skill.count || 1;
    const isGiantCobra = skill.id === 'king_cobra' || skill.id === 'cobra_overdrive';
    const right = new THREE.Vector3(Math.cos(attacker.yaw), 0, -Math.sin(attacker.yaw));

    for (let i = 0; i < count; i++) {
      setTimeout(() => {
        if (attacker.hp <= 0) return;
        window.AnimeArena.sound.play(isGiantCobra ? 'heavy_hit' : 'swing');
        const start = attacker.pos.clone().add(new THREE.Vector3(0, 1.8, 0));
        const end = target && target.hp > 0
          ? target.pos.clone().add(new THREE.Vector3(0, 1.6, 0))
          : start.clone().addScaledVector(fwd, skill.range * 0.65);

        // Create authentic mid-air sharp 90° bend elbow(s)!
        const side = i % 2 === 0 ? 1 : -1;
        const bendOut = (4.5 + (i % 3) * 2.4) * side;
        const bendUp = 1.6 + (i % 3) * 1.4;
        const mid1 = start.clone().lerp(end, 0.38).addScaledVector(right, bendOut).add(new THREE.Vector3(0, bendUp, 0));
        const mid2 = start.clone().lerp(end, 0.72).addScaledVector(right, -bendOut * 0.55).add(new THREE.Vector3(0, bendUp * 0.6, 0));
        const pts = isGiantCobra ? [start, mid1, mid2, end] : [start, mid1, end];

        const grp = new THREE.Group();
        const radius = isGiantCobra ? 0.42 : 0.24;
        const tube = new THREE.Mesh(
          new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 18, radius, 8, false),
          new THREE.MeshStandardMaterial({ color: 0x18181b, emissive: 0xdc2626, emissiveIntensity: 0.48 })
        );
        const fistSize = isGiantCobra ? 1.85 : 0.85;
        const fist = new THREE.Mesh(
          new THREE.BoxGeometry(fistSize, fistSize, fistSize * 1.15),
          new THREE.MeshStandardMaterial({ color: 0x18181b, emissive: 0xef4444, emissiveIntensity: 0.65 })
        );
        fist.position.copy(end);
        // Sonic snap ring right at the sharp mid-air bend point!
        const snapRing = new THREE.Mesh(
          new THREE.RingGeometry(0.65, 1.25, 16),
          new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, side: THREE.DoubleSide })
        );
        snapRing.position.copy(mid1);
        snapRing.lookAt(end);
        grp.add(tube, fist, snapRing);
        this.scene.add(grp);

        this.effects.push({
          mesh: grp,
          life: isGiantCobra ? 0.52 : 0.30,
          maxLife: isGiantCobra ? 0.52 : 0.30,
          update: (e) => {
            const r = e.life / e.maxLife;
            snapRing.scale.setScalar(1 + (1 - r) * 1.8);
            snapRing.material.opacity = r * 0.85;
          }
        });

        if (target && target.hp > 0 && attacker.pos.distanceTo(target.pos) <= skill.range) {
          const hitDir = new THREE.Vector3().subVectors(end, mid1).setY(0).normalize();
          const dmgEach = count > 1 ? skill.damage * dmgScale : skill.damage * dmgScale;
          this.applyDamage(attacker, target, dmgEach, hitDir.multiplyScalar(isGiantCobra ? 28 : 9).setY(isGiantCobra ? 9 : 2.5), isGiantCobra ? 0.7 : 0.25, isGiantCobra || i === count - 1);
          if (isGiantCobra || i === count - 1) {
            this.spawnCrater(target.pos, isGiantCobra ? 7.5 : 4.2, 0xef4444);
            this.spawnRockDebris(target.pos, isGiantCobra ? 14 : 6, 15);
            this.spawnSmokeCloud(target.pos, 8, 2.8, 0xe7e5e4);
            this.game.addShake(isGiantCobra ? 0.95 : 0.45);
          }
        }
      }, i * 90);
    }
  }

  // STRETCHING RUBBER LEG WHIP / RHINO SCHNEIDER (Sweeping giant rubber leg OR twin jet-kick!)
  doLuffyLegWhip(attacker, target, fwd, skill, dmgScale) {
    window.AnimeArena.sound.play('heavy_hit');
    this.game.showSkillBanner(`${attacker.config.name}: ${skill.name.toUpperCase()}!`, skill.color);
    attacker.anim = 'attack';
    attacker.animTimer = 0.6;
    this.spawnLimbTrail(attacker, { color: skill.color || '#ef4444', radius: 3.1, height: 1.4, tiltZ: 0.08, duration: 0.18, isFinisher: true });
    const isG5 = attacker.formIndex === 4;
    const legCol = isG5 ? 0xffffff : 0x18181b;
    const rimCol = isG5 ? 0xfef08a : 0xef4444;
    const legLen = skill.range * 0.58;

    const pivot = new THREE.Group();
    pivot.position.copy(attacker.pos).add(new THREE.Vector3(0, 1.4, 0));
    pivot.rotation.y = attacker.yaw - 1.3;

    const legGeo = new THREE.CylinderGeometry(0.45, 0.28, legLen, 10);
    legGeo.rotateX(Math.PI / 2);
    legGeo.translate(0, 0, legLen / 2);
    const legMesh = new THREE.Mesh(legGeo, new THREE.MeshStandardMaterial({ color: legCol, emissive: rimCol, emissiveIntensity: 0.35 }));
    const footMesh = new THREE.Mesh(
      new THREE.BoxGeometry(1.15, 0.72, 1.85),
      new THREE.MeshStandardMaterial({ color: isG5 ? 0xf3c396 : 0x18181b, emissive: rimCol, emissiveIntensity: 0.5 })
    );
    footMesh.position.z = legLen;
    pivot.add(legMesh, footMesh);
    this.scene.add(pivot);

    this.spawnSmokeCloud(attacker.pos, 10, 4.0, isG5 ? 0xffffff : 0xd6d3d1);
    this.spawnRockDebris(attacker.pos, 10, 14);
    this.game.addShake(0.75);

    let hitDone = false;
    this.effects.push({
      mesh: pivot,
      life: 0.42,
      maxLife: 0.42,
      update: (e, dt) => {
        pivot.rotation.y += dt * 6.8;
        if (!hitDone && target && target.hp > 0 && attacker.pos.distanceTo(target.pos) <= legLen + 3.2) {
          hitDone = true;
          const push = new THREE.Vector3().subVectors(target.pos, attacker.pos).setY(0).normalize();
          this.applyDamage(attacker, target, skill.damage * dmgScale, push.multiplyScalar(28).setY(9), 0.65, true);
          this.spawnCrater(target.pos, 5.5, rimCol);
        }
      }
    });
  }

  // RED HAWK / RED ROC: Stretching flaming Haki punch exploding on impact!
  doLuffyRedHawk(attacker, target, fwd, skill, dmgScale) {
    window.AnimeArena.sound.play('explosion');
    this.game.showSkillBanner(`${attacker.config.name}: ${skill.name.toUpperCase()}!`, '#f97316');
    attacker.anim = 'attack';
    attacker.animTimer = 0.68;
    this.spawnLimbTrail(attacker, { color: '#f97316', radius: 2.75, tiltZ: 0.12, duration: 0.16, isFinisher: true });
    const isGiant = skill.id === 'red_roc';
    const fScale = isGiant ? 2.6 : 1.25;
    const reach = skill.range * 0.68;

    const grp = new THREE.Group();
    const armGeo = new THREE.CylinderGeometry(0.22 * fScale, 0.16 * fScale, reach, 8);
    armGeo.rotateX(Math.PI / 2);
    armGeo.translate(0, 0, reach / 2);
    const arm = new THREE.Mesh(armGeo, new THREE.MeshStandardMaterial({ color: 0x18181b, emissive: 0xea580c, emissiveIntensity: 0.55 }));
    const fist = new THREE.Mesh(
      new THREE.BoxGeometry(0.75 * fScale, 0.75 * fScale, 0.85 * fScale),
      new THREE.MeshStandardMaterial({ color: 0x18181b, emissive: 0xf97316, emissiveIntensity: 0.95 })
    );
    fist.position.z = reach;
    const fireShell = new THREE.Mesh(
      new THREE.SphereGeometry(0.95 * fScale, 12, 12),
      new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.68 })
    );
    fireShell.position.z = reach;
    grp.add(arm, fist, fireShell);
    grp.position.copy(attacker.pos).add(new THREE.Vector3(0, 1.8, 0));
    grp.rotation.y = attacker.yaw;
    this.scene.add(grp);

    this.spawnSmokeCloud(attacker.pos.clone().addScaledVector(fwd, 5), 10, 3.2, 0xfdba74);
    let hitDone = false;
    this.effects.push({
      mesh: grp,
      life: 0.52,
      maxLife: 0.52,
      update: (e) => {
        const p = 1 - e.life / e.maxLife;
        grp.scale.set(1, 1, p < 0.55 ? p / 0.55 : (1 - p) / 0.45);
        if (!hitDone && p > 0.3 && target && target.hp > 0) {
          const toT = new THREE.Vector3().subVectors(target.pos, attacker.pos);
          const dist = toT.length();
          toT.y = 0;
          if (dist <= reach + 4.5 && (dist < 3.5 || toT.normalize().dot(fwd) > 0.3)) {
            hitDone = true;
            this.applyDamage(attacker, target, skill.damage * dmgScale, fwd.clone().multiplyScalar(28).setY(10), 0.75, true);
            this.spawnExplosionDome(target.pos.clone().add(new THREE.Vector3(0, 1.8, 0)), '#f97316', isGiant ? 12 : 8);
            this.game.addShake(0.95);
          }
        }
      }
    });
  }

  doLuffyGiantSlam(attacker, target, fwd, skill, dmgScale) {
    window.AnimeArena.sound.play('explosion');
    this.game.showSkillBanner(`${attacker.config.name}: ${skill.name.toUpperCase()}!`, skill.color);
    attacker.anim = 'skill';
    attacker.animTimer = 0.72;
    const hitPos = target && target.hp > 0 && attacker.pos.distanceTo(target.pos) < skill.range
      ? target.pos.clone()
      : attacker.pos.clone().addScaledVector(fwd, 12);

    // Colossal Glossy Black-Crimson Armament Haki Fist dropping from above!
    const fist = new THREE.Mesh(
      new THREE.BoxGeometry(3.8, 4.2, 3.8),
      new THREE.MeshStandardMaterial({ color: 0x18181b, emissive: 0xdc2626, emissiveIntensity: 0.55, roughness: 0.2, metalness: 0.5 })
    );
    fist.position.set(hitPos.x, 18, hitPos.z);
    this.scene.add(fist);

    let slammed = false;
    this.effects.push({
      mesh: fist,
      life: 0.65,
      maxLife: 0.65,
      update: (e) => {
        const p = 1 - e.life / e.maxLife;
        if (p < 0.45) {
          fist.position.y = 18 * (1 - p / 0.45) + 2.0;
        } else if (!slammed) {
          slammed = true;
          fist.position.y = 2.0;
          this.spawnCrater(hitPos, 8.5, 0xdc2626);
          this.spawnRockDebris(hitPos, 18, 19);
          this.spawnSmokeCloud(hitPos, 14, 5.2, 0xd6d3d1);
          this.spawnRingWave(new THREE.Vector3(hitPos.x, 0.18, hitPos.z), 0xdc2626, 18, 0.55);
          this.game.addShake(1.0);
          if (target && target.hp > 0 && target.pos.distanceTo(hitPos) <= 10.5) {
            this.applyDamage(attacker, target, skill.damage * dmgScale, new THREE.Vector3(0, 12, 0), 0.85, true);
          }
        } else {
          fist.material.opacity = Math.max(0, 1 - (p - 0.45) / 0.55);
          fist.material.transparent = true;
        }
      }
    });
  }

  // GEAR 5 [1] & [6]: ISLAND-SIZED BAJRANG GUN WITH CONQUEROR HAKI BLACK-RED LIGHTNING!
  doLuffyBajrangGun(attacker, target, fwd, skill, dmgScale) {
    window.AnimeArena.sound.play('excalibur');
    this.game.showSkillBanner('GEAR 5: GOMU GOMU NO BAJRANG GUN!!', '#fef08a');
    attacker.anim = 'ultimate';
    attacker.animTimer = 1.25;
    const hitPos = target && target.hp > 0 ? target.pos.clone() : attacker.pos.clone().addScaledVector(fwd, 16);

    const fistGrp = new THREE.Group();
    const giantFist = new THREE.Mesh(
      new THREE.BoxGeometry(7.2, 7.6, 7.2),
      new THREE.MeshStandardMaterial({ color: 0x18181b, emissive: 0xef4444, emissiveIntensity: 0.72, roughness: 0.2 })
    );
    const whiteHalo = new THREE.Mesh(
      new THREE.TorusGeometry(5.6, 0.45, 8, 24),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.82 })
    );
    whiteHalo.rotation.x = Math.PI / 2;
    fistGrp.add(giantFist, whiteHalo);
    fistGrp.position.set(hitPos.x, 30, hitPos.z);
    this.scene.add(fistGrp);

    // Conqueror's Haki Crimson-Black Sky Lightning Bolts!
    this.spawnSkyLightning(hitPos, 0xef4444);
    this.spawnSkyLightning(hitPos.clone().add(new THREE.Vector3(5, 0, -4)), 0xfde047);

    let impacted = false;
    this.effects.push({
      mesh: fistGrp,
      life: 1.05,
      maxLife: 1.05,
      update: (e) => {
        const p = 1 - e.life / e.maxLife;
        if (p < 0.52) {
          fistGrp.position.y = 30 * (1 - p / 0.52) + 3.6;
          whiteHalo.rotation.z += 0.15;
        } else if (!impacted) {
          impacted = true;
          fistGrp.position.y = 3.6;
          this.spawnExplosionDome(hitPos.clone().add(new THREE.Vector3(0, 2, 0)), '#fef08a', 17);
          this.spawnCrater(hitPos, 13, 0xef4444);
          this.spawnRockDebris(hitPos, 24, 22);
          this.spawnSmokeCloud(hitPos, 18, 7.5, 0xffffff);
          this.spawnSkyLightning(hitPos.clone().add(new THREE.Vector3(-5, 0, 5)), 0xef4444);
          this.game.addShake(1.35);
          if (target && target.hp > 0 && target.pos.distanceTo(hitPos) <= 16) {
            this.applyDamage(attacker, target, skill.damage * dmgScale, new THREE.Vector3(0, 15, 0), 1.0, true);
          }
        } else {
          fistGrp.scale.multiplyScalar(0.95);
        }
      }
    });
  }

  // GEAR 5 [4]: GOMU GOMU NO KAMINARI (Grabs golden sky lightning & hurls a giant thunder spear!)
  doLuffyKaminari(attacker, target, fwd, skill, dmgScale) {
    window.AnimeArena.sound.play('excalibur');
    this.game.showSkillBanner('GEAR 5: GOMU GOMU NO KAMINARI (BẮT SÉT)!', '#fde047');
    attacker.anim = 'cast_beam';
    attacker.animTimer = 0.9;
    this.spawnSkyLightning(attacker.pos.clone(), 0xfde047);
    this.game.addShake(0.85);

    setTimeout(() => {
      if (attacker.hp <= 0) return;
      const liveFwd = new THREE.Vector3(Math.sin(attacker.yaw), 0, Math.cos(attacker.yaw)).normalize();
      this.spawnBeam(attacker, target, liveFwd, '#fde047', 0xffffff, skill.range, 2.2, skill.damage * dmgScale, 0.95);
      for (let d = 8; d <= 28; d += 10) {
        const p = attacker.pos.clone().addScaledVector(liveFwd, d);
        this.spawnSkyLightning(p, 0xfde047);
        this.spawnRockDebris(p, 6, 13);
      }
    }, 220);
  }

  // =========================================================================
  // ANIME BATTLE ARENA (ABA) GILGAMESH HYPER-ACCURATE MOVESET & ORNATE VFX!
  // Reference: https://animebattlearenaaba.fandom.com/wiki/Gilgamesh
  // =========================================================================

  // Helper: Cached trailing energy streak texture for flying Noble Phantasms
  getWeaponTrailTexture() {
    if (this._wepTrailTex) return this._wepTrailTex;
    const c = document.createElement('canvas');
    c.width = 64; c.height = 128;
    const ctx = c.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, 0, 128);
    g.addColorStop(0.0, 'rgba(255, 247, 204, 0.95)');
    g.addColorStop(0.28, 'rgba(245, 158, 11, 0.82)');
    g.addColorStop(0.65, 'rgba(220, 38, 38, 0.45)');
    g.addColorStop(1.0, 'rgba(153, 27, 27, 0.0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(32, 0);
    ctx.lineTo(60, 26);
    ctx.lineTo(44, 128);
    ctx.lineTo(20, 128);
    ctx.lineTo(4, 26);
    ctx.closePath();
    ctx.fill();
    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    this._wepTrailTex = tex;
    return tex;
  }

  // Helper: Build ornate varied 3D Noble Phantasm weapon (Royal Greatsword, Crimson War Lance, Imperial Halberd, Winged Sabre)
  buildABANoblePhantasm(variant = 0, isAwakened = false) {
    const wep = new THREE.Group();
    const royalGoldMat = new THREE.MeshStandardMaterial({
      color: 0xeab308,
      emissive: 0xb45309,
      emissiveIntensity: 0.58,
      metalness: 0.72,
      roughness: 0.18
    });
    const obsidianMat = new THREE.MeshStandardMaterial({
      color: 0x1e1b2e,
      emissive: isAwakened ? 0x991b1b : 0x78350f,
      emissiveIntensity: 0.45,
      metalness: 0.82,
      roughness: 0.22
    });
    const edgeColor = variant % 4 === 0
      ? 0xfef08a
      : (variant % 4 === 1 ? 0xdc2626 : (variant % 4 === 2 ? 0xf59e0b : 0xfb7185));
    const bladeEdgeMat = new THREE.MeshBasicMaterial({ color: edgeColor, toneMapped: false });
    const gemColor = variant % 2 === 0 ? 0xdc2626 : 0x1d4ed8;
    const gemMat = new THREE.MeshStandardMaterial({
      color: gemColor,
      emissive: gemColor,
      emissiveIntensity: 1.15,
      metalness: 0.25,
      roughness: 0.15
    });

    const archetype = variant % 4;
    if (archetype === 0) {
      // Broad Imperial Greatsword with fuller groove, winged crossguard & ruby pommel
      const coreBlade = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.10, 2.55), obsidianMat);
      coreBlade.position.z = 0.28;
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.06, 2.5), royalGoldMat);
      blade.position.z = 0.28;
      const edgeTrim = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.03, 2.42), bladeEdgeMat);
      edgeTrim.position.z = 0.30;
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.92, 4), bladeEdgeMat);
      tip.rotation.x = Math.PI / 2; tip.position.z = 1.98;
      const guard = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.16, 0.18), royalGoldMat);
      guard.position.z = -0.98;
      const guardWingL = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.42, 4), royalGoldMat);
      guardWingL.rotation.z = Math.PI / 2 - 0.35; guardWingL.position.set(-0.56, 0, -0.88);
      const guardWingR = guardWingL.clone();
      guardWingR.rotation.z = -(Math.PI / 2 - 0.35); guardWingR.position.x = 0.56;
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.13, 0), gemMat);
      gem.position.set(0, 0, -0.98);
      const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.055, 0.72, 6), obsidianMat);
      hilt.rotation.x = Math.PI / 2; hilt.position.z = -1.38;
      const pommel = new THREE.Mesh(new THREE.OctahedronGeometry(0.12, 0), royalGoldMat);
      pommel.position.z = -1.78;
      wep.add(coreBlade, blade, edgeTrim, tip, guard, guardWingL, guardWingR, gem, hilt, pommel);
    } else if (archetype === 1) {
      // Ornate Crimson-Gold War Lance (Gae Bolg / Babylonian Spear)
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.055, 2.85, 8), obsidianMat);
      shaft.rotation.x = Math.PI / 2; shaft.position.z = -0.22;
      const goldBand = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.42, 8), royalGoldMat);
      goldBand.rotation.x = Math.PI / 2; goldBand.position.z = 0.85;
      const head = new THREE.Mesh(new THREE.ConeGeometry(0.24, 1.45, 4), bladeEdgeMat);
      head.rotation.x = Math.PI / 2; head.position.z = 1.85;
      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.20, 0.055, 6, 12), royalGoldMat);
      collar.position.z = 1.12;
      const jewel = new THREE.Mesh(new THREE.OctahedronGeometry(0.13, 0), gemMat);
      jewel.position.z = 1.12;
      wep.add(shaft, goldBand, head, collar, jewel);
    } else if (archetype === 2) {
      // Imperial Twin-Crest Halberd / Axe-Lance
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 2.65, 8), royalGoldMat);
      shaft.rotation.x = Math.PI / 2;
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.20, 1.05, 4), bladeEdgeMat);
      spike.rotation.x = Math.PI / 2; spike.position.z = 1.72;
      const axeBlade = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.08, 0.72), obsidianMat);
      axeBlade.position.set(0.32, 0, 0.92);
      const axeEdge = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.09, 0.78), bladeEdgeMat);
      axeEdge.position.set(0.68, 0, 0.92);
      const counterSpike = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.55, 4), royalGoldMat);
      counterSpike.rotation.z = Math.PI / 2; counterSpike.position.set(-0.28, 0, 0.92);
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.13, 0), gemMat);
      gem.position.set(0, 0, 0.92);
      wep.add(shaft, spike, axeBlade, axeEdge, counterSpike, gem);
    } else {
      // Royal Winged Twin-Edge Babylonian Sabre
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.07, 2.35), obsidianMat);
      blade.position.z = 0.25;
      const goldSpine = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.11, 2.3), royalGoldMat);
      goldSpine.position.z = 0.25;
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.85, 4), bladeEdgeMat);
      tip.rotation.x = Math.PI / 2; tip.position.z = 1.82;
      const ringGuard = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.055, 6, 14), royalGoldMat);
      ringGuard.rotation.y = Math.PI / 2; ringGuard.position.z = -0.92;
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.12, 0), gemMat);
      gem.position.z = -0.92;
      const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.62, 6), royalGoldMat);
      hilt.rotation.x = Math.PI / 2; hilt.position.z = -1.3;
      wep.add(blade, goldSpine, tip, ringGuard, gem, hilt);
    }

    // Blazing Deep-Gold & Crimson-Amber Trailing Energy Ribbons attached behind weapon!
    const trailMat = new THREE.MeshBasicMaterial({
      map: this.getWeaponTrailTexture(),
      color: isAwakened ? 0xf97316 : 0xf59e0b,
      transparent: true,
      opacity: isAwakened ? 0.92 : 0.82,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false
    });
    const trailGeo = new THREE.PlaneGeometry(isAwakened ? 0.95 : 0.78, isAwakened ? 3.8 : 3.0);
    const trailH = new THREE.Mesh(trailGeo, trailMat);
    trailH.rotation.x = Math.PI / 2;
    trailH.position.z = -1.65;
    const trailV = new THREE.Mesh(trailGeo, trailMat);
    trailV.rotation.x = Math.PI / 2;
    trailV.rotation.y = Math.PI / 2;
    trailV.position.z = -1.65;
    wep.add(trailH, trailV);

    return wep;
  }

  // Helper: Draw intricate Babylonian cuneiform wedges around a circle
  _drawBabylonCuneiformBand(ctx, cx, cy, rInner, rOuter, count, strokeStyle, fillStyle) {
    ctx.save();
    ctx.strokeStyle = strokeStyle;
    ctx.fillStyle = fillStyle;
    ctx.lineWidth = 2.2;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      const rMid = (rInner + rOuter) * 0.5;
      const h = (rOuter - rInner) * 0.42;
      ctx.save();
      ctx.translate(cx + Math.cos(a) * rMid, cy + Math.sin(a) * rMid);
      ctx.rotate(a + Math.PI / 2);
      // Authentic Sumerian wedge glyphs (alternating double-wedge, chevron, triple-nail)
      const gType = i % 3;
      if (gType === 0) {
        ctx.beginPath();
        ctx.moveTo(0, -h);
        ctx.lineTo(5.5, -h * 0.35);
        ctx.lineTo(1.2, h);
        ctx.lineTo(-1.2, h);
        ctx.lineTo(-5.5, -h * 0.35);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(-7, 2);
        ctx.lineTo(7, 2);
        ctx.stroke();
      } else if (gType === 1) {
        ctx.beginPath();
        ctx.moveTo(-6, -h * 0.85);
        ctx.lineTo(0, 0);
        ctx.lineTo(-6, h * 0.85);
        ctx.moveTo(2, -h * 0.85);
        ctx.lineTo(8, 0);
        ctx.lineTo(2, h * 0.85);
        ctx.stroke();
      } else {
        for (let k = -1; k <= 1; k++) {
          ctx.beginPath();
          ctx.moveTo(k * 5.2, -h * 0.85);
          ctx.lineTo(k * 5.2 + 2.2, -h * 0.25);
          ctx.lineTo(k * 5.2, h * 0.85);
          ctx.lineTo(k * 5.2 - 2.2, -h * 0.25);
          ctx.closePath();
          ctx.fill();
        }
      }
      ctx.restore();
    }
    ctx.restore();
  }

  // Helper: Draw 8-Point Ancient Ishtar Star geometry
  _drawIshtarStar(ctx, cx, cy, outerR, innerR, strokeCol, fillCol, lineW = 3.5) {
    ctx.save();
    ctx.translate(cx, cy);
    // Two interlocking sacred squares (octagram)
    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = lineW * 0.85;
    for (let s = 0; s < 2; s++) {
      ctx.save();
      ctx.rotate(s * (Math.PI / 4));
      const side = outerR * 1.18;
      ctx.strokeRect(-side * 0.5, -side * 0.5, side, side);
      ctx.restore();
    }
    // Sharp 8-point radiant Ishtar Star
    ctx.beginPath();
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 - Math.PI / 2;
      const r = i % 2 === 0 ? outerR : innerR;
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    if (fillCol) {
      ctx.fillStyle = fillCol;
      ctx.fill();
    }
    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = lineW;
    ctx.stroke();
    ctx.restore();
  }

  // Helper: Cached Ornate Deep Molten-Gold / Royal Crimson-Gold Babylonian Gate Portal Texture (512x512!)
  getABAPortalTexture(crimsonVariant = false) {
    if (!crimsonVariant && this._abaPortalTex) return this._abaPortalTex;
    if (crimsonVariant && this._abaPortalCrimsonTex) return this._abaPortalCrimsonTex;

    const c = document.createElement('canvas');
    c.width = 512; c.height = 512;
    const ctx = c.getContext('2d');
    const cx = 256, cy = 256;

    // 1. Rich Molten Imperial Gold -> Burnt Amber -> Deep Burnished Gold -> Bronze/Crimson Halo
    const g = ctx.createRadialGradient(cx, cy, 12, cx, cy, 248);
    if (crimsonVariant) {
      g.addColorStop(0.0, 'rgba(255, 247, 204, 1.0)');
      g.addColorStop(0.20, 'rgba(245, 158, 11, 0.98)');
      g.addColorStop(0.45, 'rgba(217, 119, 6, 0.92)');
      g.addColorStop(0.68, 'rgba(185, 28, 28, 0.78)');
      g.addColorStop(0.86, 'rgba(127, 29, 29, 0.42)');
      g.addColorStop(1.0, 'rgba(127, 29, 29, 0.0)');
    } else {
      g.addColorStop(0.0, 'rgba(255, 247, 204, 1.0)');
      g.addColorStop(0.24, 'rgba(245, 158, 11, 0.98)');
      g.addColorStop(0.52, 'rgba(217, 119, 6, 0.90)');
      g.addColorStop(0.76, 'rgba(146, 64, 14, 0.62)');
      g.addColorStop(0.90, 'rgba(120, 53, 15, 0.25)');
      g.addColorStop(1.0, 'rgba(120, 53, 15, 0.0)');
    }
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 512);

    // 2. Swirling liquid golden ripple arcs inside the spatial rift
    ctx.save();
    for (let r = 52; r <= 122; r += 22) {
      ctx.strokeStyle = crimsonVariant ? 'rgba(255, 230, 150, 0.45)' : 'rgba(255, 247, 204, 0.52)';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(cx, cy, r, (r * 0.04), (r * 0.04) + Math.PI * 1.45);
      ctx.stroke();
    }
    ctx.restore();

    // 3. 8-Point Ancient Ishtar Star geometry
    this._drawIshtarStar(
      ctx, cx, cy, 142, 62,
      crimsonVariant ? 'rgba(255, 243, 176, 0.92)' : 'rgba(255, 250, 210, 0.95)',
      crimsonVariant ? 'rgba(220, 38, 38, 0.22)' : 'rgba(245, 158, 11, 0.20)',
      3.5
    );

    // 4. Concentric engraved imperial gold rings
    const ringSpecs = [
      [108, 4.5, 'rgba(255, 247, 204, 0.92)'],
      [146, 5.5, crimsonVariant ? 'rgba(254, 215, 102, 0.95)' : 'rgba(255, 243, 176, 0.96)'],
      [190, 5.0, crimsonVariant ? 'rgba(239, 68, 68, 0.90)' : 'rgba(245, 158, 11, 0.92)'],
      [204, 2.5, 'rgba(255, 247, 204, 0.72)']
    ];
    for (let i = 0; i < ringSpecs.length; i++) {
      const [rad, lw, col] = ringSpecs[i];
      ctx.strokeStyle = col;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 5. 24 Painted Babylonian cuneiform glyphs in the sacred rune band
    this._drawBabylonCuneiformBand(
      ctx, cx, cy, 150, 186, 24,
      crimsonVariant ? 'rgba(255, 238, 170, 0.95)' : 'rgba(255, 250, 220, 0.96)',
      crimsonVariant ? 'rgba(254, 215, 102, 0.95)' : 'rgba(255, 247, 204, 0.96)'
    );

    // 6. Blazing jewel nodes on the 8 cardinal star tips
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      const jx = cx + Math.cos(a) * 146;
      const jy = cy + Math.sin(a) * 146;
      ctx.fillStyle = crimsonVariant ? '#ef4444' : '#fff7cc';
      ctx.beginPath();
      ctx.arc(jx, jy, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    if (crimsonVariant) this._abaPortalCrimsonTex = tex;
    else this._abaPortalTex = tex;
    return tex;
  }

  // Helper: Cached Counter-Rotating Thin Ornate Babylonian Filigree Rune Ring Texture
  getBabylonRuneRingTexture(crimsonVariant = false) {
    if (!crimsonVariant && this._babylonRingTex) return this._babylonRingTex;
    if (crimsonVariant && this._babylonRingCrimsonTex) return this._babylonRingCrimsonTex;

    const c = document.createElement('canvas');
    c.width = 512; c.height = 512;
    const ctx = c.getContext('2d');
    const cx = 256, cy = 256;
    ctx.clearRect(0, 0, 512, 512);

    const primary = crimsonVariant ? 'rgba(248, 113, 113, 0.95)' : 'rgba(251, 191, 36, 0.95)';
    const bright = 'rgba(255, 247, 204, 0.98)';

    // Thin double outer filigree rings
    ctx.strokeStyle = primary;
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(cx, cy, 232, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = bright;
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(cx, cy, 218, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy, 186, 0, Math.PI * 2); ctx.stroke();

    // 16 Ornate golden diamond studs & cuneiform notches along outer perimeter
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      ctx.save();
      ctx.translate(cx + Math.cos(a) * 202, cy + Math.sin(a) * 202);
      ctx.rotate(a + Math.PI / 2);
      ctx.fillStyle = i % 2 === 0 ? bright : primary;
      ctx.beginPath();
      ctx.moveTo(0, -13);
      ctx.lineTo(7, 0);
      ctx.lineTo(0, 13);
      ctx.lineTo(-7, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    this._drawBabylonCuneiformBand(ctx, cx, cy, 218, 244, 16, bright, primary);

    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    if (crimsonVariant) this._babylonRingCrimsonTex = tex;
    else this._babylonRingTex = tex;
    return tex;
  }

  // Helper: Cached Ornate Babylonian Ground / Axis Magic Seal ('gold' | 'imperial' | 'emerald' | 'enuma')
  getBabylonSealTexture(theme = 'gold') {
    this._babylonSealCache = this._babylonSealCache || {};
    if (this._babylonSealCache[theme]) return this._babylonSealCache[theme];

    const c = document.createElement('canvas');
    c.width = 512; c.height = 512;
    const ctx = c.getContext('2d');
    const cx = 256, cy = 256;
    ctx.clearRect(0, 0, 512, 512);

    const palettes = {
      gold: {
        c0: 'rgba(255, 247, 204, 0.52)',
        c1: 'rgba(245, 158, 11, 0.36)',
        c2: 'rgba(180, 83, 9, 0.16)',
        ring: '#fbbf24',
        bright: '#fff7cc',
        accent: '#ea580c'
      },
      imperial: {
        c0: 'rgba(255, 243, 176, 0.55)',
        c1: 'rgba(220, 38, 38, 0.38)',
        c2: 'rgba(146, 64, 14, 0.20)',
        ring: '#f59e0b',
        bright: '#fff7cc',
        accent: '#dc2626'
      },
      emerald: {
        c0: 'rgba(236, 253, 245, 0.56)',
        c1: 'rgba(16, 185, 129, 0.42)',
        c2: 'rgba(217, 119, 6, 0.20)',
        ring: '#34d399',
        bright: '#fef08a',
        accent: '#f59e0b'
      },
      enuma: {
        c0: 'rgba(255, 243, 176, 0.48)',
        c1: 'rgba(185, 28, 28, 0.52)',
        c2: 'rgba(69, 10, 10, 0.34)',
        ring: '#ef4444',
        bright: '#fde047',
        accent: '#991b1b'
      }
    };
    const pal = palettes[theme] || palettes.gold;

    // Soft glowing radial field
    const g = ctx.createRadialGradient(cx, cy, 18, cx, cy, 246);
    g.addColorStop(0.0, pal.c0);
    g.addColorStop(0.55, pal.c1);
    g.addColorStop(0.84, pal.c2);
    g.addColorStop(1.0, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(cx, cy, 246, 0, Math.PI * 2); ctx.fill();

    // Outer & inner engraved concentric circles
    [[240, 6, pal.ring], [228, 3, pal.bright], [188, 5, pal.accent], [176, 2.5, pal.bright], [116, 4, pal.ring], [68, 3, pal.bright]].forEach(([rad, lw, col]) => {
      ctx.strokeStyle = col;
      ctx.lineWidth = lw;
      ctx.beginPath(); ctx.arc(cx, cy, rad, 0, Math.PI * 2); ctx.stroke();
    });

    // 32 Babylonian cuneiform wedges in outer band
    this._drawBabylonCuneiformBand(ctx, cx, cy, 192, 224, 32, pal.bright, pal.ring);

    // 8-Point Ishtar Star + Octagram inside
    this._drawIshtarStar(ctx, cx, cy, 174, 78, pal.bright, 'rgba(245, 158, 11, 0.14)', 4.0);
    this._drawIshtarStar(ctx, cx, cy, 114, 52, pal.accent, null, 2.6);

    // 16 Radial solar spokes & jewel studs
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      ctx.strokeStyle = i % 2 === 0 ? pal.bright : pal.ring;
      ctx.lineWidth = i % 2 === 0 ? 3 : 1.8;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 68, cy + Math.sin(a) * 68);
      ctx.lineTo(cx + Math.cos(a) * 176, cy + Math.sin(a) * 176);
      ctx.stroke();

      if (i % 2 === 0) {
        const jx = cx + Math.cos(a) * 182;
        const jy = cy + Math.sin(a) * 182;
        ctx.fillStyle = pal.accent;
        ctx.beginPath(); ctx.arc(jx, jy, 8.5, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = pal.bright;
        ctx.lineWidth = 2.5;
        ctx.stroke();
      }
    }

    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    this._babylonSealCache[theme] = tex;
    return tex;
  }

  // Helper: Spawn Ornate Molten-Gold / Crimson-Rimmed Babylonian Gate Portal + Counter-Rotating Rune Ring + Pooled Embers!
  spawnBabylonPortal(pos, lookAtPos, scale = 1.0, duration = 0.85, opts = {}) {
    const isCrimson = !!opts.crimson;
    const portalGrp = new THREE.Group();
    portalGrp.position.copy(pos);
    if (lookAtPos) portalGrp.lookAt(lookAtPos);

    const discMat = new THREE.MeshBasicMaterial({
      map: this.getABAPortalTexture(isCrimson),
      transparent: true,
      opacity: 0.98,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false
    });
    const disc = new THREE.Mesh(new THREE.PlaneGeometry(2.55 * scale, 2.55 * scale), discMat);

    const ringMat = new THREE.MeshBasicMaterial({
      map: this.getBabylonRuneRingTexture(isCrimson),
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false
    });
    const runeRing = new THREE.Mesh(new THREE.PlaneGeometry(2.92 * scale, 2.92 * scale), ringMat);
    runeRing.position.z = 0.04;

    portalGrp.add(disc, runeRing);
    this.scene.add(portalGrp);

    // Subtle burst of pooled golden/crimson ember sparks when each Gate opens!
    if (this.vfxPool && !opts.skipEmbers) {
      this.vfxPool.spawnRadialSparks(pos, isCrimson ? '#f97316' : '#f59e0b', opts.emberCount || 4, 0.52);
    }

    this.effects.push({
      mesh: portalGrp,
      life: duration,
      maxLife: duration,
      update: (e, dt) => {
        const p = 1 - e.life / e.maxLife;
        const sc = p < 0.14 ? (p / 0.14) : (p > 0.78 ? Math.max(0.01, (1 - p) / 0.22) : 1.0);
        portalGrp.scale.setScalar(sc);
        disc.rotation.z += dt * 4.2;
        runeRing.rotation.z -= dt * 6.4;
        const fade = p > 0.78 ? Math.max(0, (1 - p) / 0.22) : 1.0;
        discMat.opacity = 0.98 * fade;
        ringMat.opacity = 0.92 * fade;
      }
    });
    return portalGrp;
  }

  // 1. PINPOINT SHOT (EXACT 16 GATES in Wide Semicircle Arc) & AWAKENING GATES OF BABYLON (EXACT 37 GATES 360° Sky Constellation!)
  doABAGatesBarrage(attacker, target, fwd, skill, dmgScale) {
    const count = skill.count || 16;
    const isWall = count >= 24;
    this.game.showSkillBanner(isWall ? 'GATES OF BABYLON — 37 CỔNG VƯƠNG KHỐ!' : 'PINPOINT SHOT — 16 CỔNG BABYLON!', isWall ? '#f97316' : '#f59e0b');
    attacker.anim = 'skill';
    attacker.animTimer = isWall ? 1.55 : 0.95;
    window.AnimeArena.sound.play('arise');
    const basePos = attacker.pos.clone();
    const baseYaw = attacker.yaw;

    // Form 2 (37 Gates): Imperial Sky Constellation Halo + Ground Babylonian Seal!
    if (isWall) {
      const skySeal = new THREE.Mesh(
        new THREE.PlaneGeometry(16.5, 16.5),
        new THREE.MeshBasicMaterial({
          map: this.getBabylonSealTexture('imperial'),
          transparent: true,
          opacity: 0.85,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
          toneMapped: false
        })
      );
      skySeal.rotation.x = -Math.PI / 2;
      skySeal.position.set(basePos.x, 7.6, basePos.z);
      const groundSeal = new THREE.Mesh(
        new THREE.PlaneGeometry(12.0, 12.0),
        new THREE.MeshBasicMaterial({
          map: this.getBabylonSealTexture('imperial'),
          transparent: true,
          opacity: 0.72,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
          toneMapped: false
        })
      );
      groundSeal.rotation.x = -Math.PI / 2;
      groundSeal.position.set(basePos.x, 0.14, basePos.z);
      const grpHalo = new THREE.Group();
      grpHalo.add(skySeal, groundSeal);
      this.scene.add(grpHalo);
      this.effects.push({
        mesh: grpHalo,
        life: 1.75,
        maxLife: 1.75,
        update: (e, dt) => {
          const p = 1 - e.life / e.maxLife;
          const fade = p > 0.78 ? Math.max(0, (1 - p) / 0.22) : 1.0;
          skySeal.rotation.z += dt * 1.6;
          groundSeal.rotation.z -= dt * 2.1;
          skySeal.material.opacity = 0.85 * fade;
          groundSeal.material.opacity = 0.72 * fade;
        }
      });
    }

    const portals = [];
    for (let i = 0; i < count; i++) {
      let origin;
      if (!isWall) {
        const tier = i < 10 ? 0 : 1;
        const idxInTier = tier === 0 ? i : (i - 10);
        const totalInTier = tier === 0 ? 10 : (count - 10);
        const frac = totalInTier > 1 ? (idxInTier / (totalInTier - 1) - 0.5) : 0;
        const ang = baseYaw + Math.PI + frac * (Math.PI * 1.35);
        const rad = tier === 0 ? 5.2 : 3.8;
        const oy = tier === 0 ? (2.3 + Math.cos(frac * Math.PI) * 1.4) : (4.8 + Math.cos(frac * Math.PI) * 1.2);
        origin = new THREE.Vector3(basePos.x + Math.sin(ang) * rad, oy, basePos.z + Math.cos(ang) * rad);
      } else {
        const tier = i < 15 ? 0 : (i < 28 ? 1 : 2);
        const idxInTier = tier === 0 ? i : (tier === 1 ? i - 15 : i - 28);
        const totalInTier = tier === 0 ? 15 : (tier === 1 ? 13 : (count - 28));
        const ang = baseYaw + (idxInTier / totalInTier) * Math.PI * 2 + tier * 0.25;
        const rad = tier === 0 ? 7.4 : (tier === 1 ? 5.6 : 3.8);
        const oy = tier === 0 ? 2.4 : (tier === 1 ? 4.6 : 6.6);
        origin = new THREE.Vector3(basePos.x + Math.sin(ang) * rad, oy, basePos.z + Math.cos(ang) * rad);
      }

      const aim = target && target.hp > 0
        ? target.pos.clone().add(new THREE.Vector3(0, 1.6, 0))
        : basePos.clone().addScaledVector(fwd, 28).add(new THREE.Vector3(0, 1.6, 0));

      this.spawnBabylonPortal(origin, aim, isWall ? 1.18 : 1.08, isWall ? 1.85 : 1.25, {
        crimson: isWall && (i % 2 === 0),
        skipEmbers: isWall ? (i % 3 !== 0) : (i % 2 !== 0),
        emberCount: 4
      });
      portals.push({ origin, i });
    }

    portals.forEach(({ origin, i }) => {
      const delay = 140 + i * (isWall ? 28 : 42);
      setTimeout(() => {
        if (attacker.hp <= 0) return;
        if (i % 2 === 0) window.AnimeArena.sound.play('slash');
        const wep = this.buildABANoblePhantasm(i, isWall);
        wep.position.copy(origin);
        const dir = fwd.clone();
        if (target && target.hp > 0) {
          dir.subVectors(
            target.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 1.1, 1.5 + (Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 1.1)),
            origin
          ).normalize();
        }
        wep.lookAt(origin.clone().add(dir));
        this.scene.add(wep);

        // Staggered glowing launch rings from the Gate mouth!
        if (this.vfxPool && (isWall ? (i % 4 === 0) : (i % 3 === 0))) {
          this.vfxPool.spawnShockwaveRing(origin, isWall ? 0xdc2626 : 0xf59e0b, 2.4, 0.24, dir);
        }

        this.projectiles.push({
          mesh: wep,
          owner: attacker,
          target,
          vel: dir.multiplyScalar(isWall ? 60 : 55),
          homing: 2.6,
          radius: 1.55,
          damage: skill.damage * dmgScale,
          color: isWall ? '#f97316' : '#f59e0b',
          impactAccent: isWall ? '#dc2626' : '#fbbf24',
          ringColor: isWall ? 0xdc2626 : 0xf59e0b,
          babylonImpact: true,
          groundDetonate: isWall,
          life: 1.45,
          kbForce: 4.5
        });
      }, delay);
    });
  }

  // 2. EXTERMINATE (Rich Amber-Gold & Crimson-Orange Blast + Double Concentric Babylonian Ground Seals + Bursting Rune Shards!)
  doABAExterminate(attacker, target, fwd, skill, dmgScale) {
    this.game.showSkillBanner('GILGAMESH: EXTERMINATE! (PHÁ GIÁP)', '#ea580c');
    attacker.anim = 'gil_point_away';
    attacker.animTimer = 1.1;
    window.AnimeArena.sound.play('arise');
    const center = attacker.pos.clone().addScaledVector(fwd, 7.2);

    const extermGrp = new THREE.Group();
    extermGrp.position.set(center.x, 0.12, center.z);

    // Double Concentric Engraved Babylonian Ground Magic Circles!
    const outerSealMat = new THREE.MeshBasicMaterial({
      map: this.getBabylonSealTexture('gold'),
      transparent: true,
      opacity: 0.94,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false
    });
    const outerSeal = new THREE.Mesh(new THREE.PlaneGeometry(14.8, 14.8), outerSealMat);
    outerSeal.rotation.x = -Math.PI / 2;

    const innerSealMat = new THREE.MeshBasicMaterial({
      map: this.getBabylonSealTexture('imperial'),
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false
    });
    const innerSeal = new THREE.Mesh(new THREE.PlaneGeometry(9.4, 9.4), innerSealMat);
    innerSeal.rotation.x = -Math.PI / 2;
    innerSeal.position.y = 0.04;

    // Layered Hemispherical Blast Dome: Fiery Crimson-Orange Outer + Deep Amber-Gold Mid + Crisp Golden-White Shockwave Rim!
    const crimsonDomeMat = new THREE.MeshBasicMaterial({
      color: 0xea580c,
      transparent: true,
      opacity: 0.44,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false
    });
    const crimsonDome = new THREE.Mesh(new THREE.SphereGeometry(6.8, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2), crimsonDomeMat);

    const goldWhiteDomeMat = new THREE.MeshBasicMaterial({
      color: 0xfff7cc,
      transparent: true,
      opacity: 0.46,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false
    });
    const goldWhiteDome = new THREE.Mesh(new THREE.SphereGeometry(5.6, 22, 12, 0, Math.PI * 2, 0, Math.PI / 2), goldWhiteDomeMat);

    const shockRimMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false
    });
    const shockRim = new THREE.Mesh(new THREE.RingGeometry(6.2, 6.95, 36), shockRimMat);
    shockRim.rotation.x = -Math.PI / 2;
    shockRim.position.y = 0.06;

    // 8 Glowing Babylonian Rune Shards bursting outward from the blast!
    const shards = [];
    const shardGeo = new THREE.OctahedronGeometry(0.45, 0);
    shardGeo.scale(0.48, 2.2, 0.48);
    for (let si = 0; si < 8; si++) {
      const sa = (si / 8) * Math.PI * 2 + 0.2;
      const sm = new THREE.Mesh(
        shardGeo,
        new THREE.MeshBasicMaterial({
          color: si % 2 === 0 ? 0xf59e0b : 0xdc2626,
          transparent: true,
          opacity: 0.95,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          toneMapped: false
        })
      );
      sm.position.set(Math.cos(sa) * 1.4, 0.8, Math.sin(sa) * 1.4);
      extermGrp.add(sm);
      shards.push({
        mesh: sm,
        vel: new THREE.Vector3(Math.cos(sa) * 9.5, 4.2 + (si % 3) * 1.6, Math.sin(sa) * 9.5)
      });
    }

    extermGrp.add(outerSeal, innerSeal, crimsonDome, goldWhiteDome, shockRim);
    this.scene.add(extermGrp);
    this.effects.push({
      mesh: extermGrp,
      life: 1.15,
      maxLife: 1.15,
      update: (e, dt) => {
        const r = e.life / e.maxLife;
        const p = 1 - r;
        outerSeal.rotation.z += dt * 1.8;
        innerSeal.rotation.z -= dt * 3.1;
        outerSealMat.opacity = r * 0.94;
        innerSealMat.opacity = r * 0.92;
        crimsonDomeMat.opacity = r * 0.46;
        goldWhiteDomeMat.opacity = r * 0.44;
        shockRimMat.opacity = r * 0.95;
        crimsonDome.scale.setScalar(0.84 + p * 0.34);
        goldWhiteDome.scale.setScalar(0.82 + p * 0.28);
        shockRim.scale.setScalar(0.85 + p * 0.42);
        for (let k = 0; k < shards.length; k++) {
          const sh = shards[k];
          sh.mesh.position.addScaledVector(sh.vel, dt);
          sh.vel.multiplyScalar(Math.max(0, 1 - dt * 1.8));
          sh.mesh.rotation.x += dt * 7.5;
          sh.mesh.rotation.y += dt * 6.0;
          sh.mesh.material.opacity = r * 0.95;
          sh.mesh.scale.setScalar(0.55 + r * 0.65);
        }
      }
    });

    if (this.vfxPool) {
      this.vfxPool.spawnShockwaveRing(new THREE.Vector3(center.x, 0.2, center.z), 0xdc2626, 13.5, 0.55);
      this.vfxPool.spawnRadialSparks(center.clone().add(new THREE.Vector3(0, 1.5, 0)), '#f59e0b', 18, 1.1);
    }

    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const ringRad = i < 7 ? 4.6 : 2.3;
      const ringY = i < 7 ? 3.8 : 5.6;
      const pPos = new THREE.Vector3(center.x + Math.cos(a) * ringRad, ringY, center.z + Math.sin(a) * ringRad);
      this.spawnBabylonPortal(pPos, center.clone().add(new THREE.Vector3(0, 0.5, 0)), 1.38, 1.2, {
        crimson: i % 2 === 1,
        skipEmbers: i % 2 === 1
      });

      setTimeout(() => {
        if (attacker.hp <= 0) return;
        window.AnimeArena.sound.play('slash');
        const strikePt = center.clone().add(new THREE.Vector3((Math.random() - 0.5) * 4.8, 0.4, (Math.random() - 0.5) * 4.8));
        this.spawnExplosionDome(strikePt.clone().add(new THREE.Vector3(0, 0.6, 0)), i % 2 === 0 ? '#f59e0b' : '#dc2626', 5.8);
        if (this.vfxPool) {
          this.vfxPool.spawnRadialSparks(strikePt.clone().add(new THREE.Vector3(0, 1.2, 0)), i % 2 === 0 ? '#fbbf24' : '#ea580c', 8, 1.0);
        }
        if (i % 3 === 0) {
          this.spawnCrater(strikePt, 4.6, 0xea580c);
          this.spawnSmokeCloud(strikePt, 4, 2.2, 0x7c2d12);
        }
        if (target && target.hp > 0 && target.pos.distanceTo(center) <= 10.5) {
          target.blocking = false;
          target.vel.y = -22;
          this.applyDamage(attacker, target, (skill.damage / 5.5) * dmgScale, new THREE.Vector3(0, -14, 0), 0.38, i >= 9);
        }
      }, 100 + i * 72);
    }
  }

  // 3. RAPID FIRE (Rotating Ornate Golden Clockwork Magic Circle behind 6 Deep-Gold Portals firing Crimson-Gold Blades!)
  doABARapidFire(attacker, target, fwd, skill, dmgScale) {
    this.game.showSkillBanner('GILGAMESH: RAPID FIRE! (6 CỔNG XOAY)', '#f59e0b');
    attacker.anim = 'gil_point_away';
    attacker.animTimer = 1.45;
    window.AnimeArena.sound.play('arise');

    const wheelGrp = new THREE.Group();
    const clockSealMat = new THREE.MeshBasicMaterial({
      map: this.getBabylonSealTexture('gold'),
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false
    });
    const clockSeal = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 5.6), clockSealMat);
    clockSeal.position.z = -0.14;

    const clockRingMat = new THREE.MeshBasicMaterial({
      map: this.getBabylonRuneRingTexture(false),
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false
    });
    const clockOuterRing = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 6.4), clockRingMat);
    clockOuterRing.position.z = -0.10;

    // 12 Gilded Clockwork Gear Teeth around the rotating circle
    const gearGrp = new THREE.Group();
    const gearMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    for (let gi = 0; gi < 12; gi++) {
      const ga = (gi / 12) * Math.PI * 2;
      const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.42, 0.04), gearMat);
      tooth.position.set(Math.cos(ga) * 2.55, Math.sin(ga) * 2.55, -0.08);
      tooth.rotation.z = ga + Math.PI / 2;
      gearGrp.add(tooth);
    }

    const portalCluster = new THREE.Group();
    const pMat = new THREE.MeshBasicMaterial({
      map: this.getABAPortalTexture(false),
      transparent: true,
      opacity: 0.98,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false
    });
    const pRingMat = new THREE.MeshBasicMaterial({
      map: this.getBabylonRuneRingTexture(true),
      transparent: true,
      opacity: 0.86,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false
    });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const disc = new THREE.Mesh(new THREE.PlaneGeometry(1.92, 1.92), pMat);
      disc.position.set(Math.cos(a) * 1.42, Math.sin(a) * 1.42, 0);
      const miniRing = new THREE.Mesh(new THREE.PlaneGeometry(2.15, 2.15), pRingMat);
      miniRing.position.set(Math.cos(a) * 1.42, Math.sin(a) * 1.42, 0.03);
      portalCluster.add(disc, miniRing);
    }
    wheelGrp.add(clockSeal, clockOuterRing, gearGrp, portalCluster);
    this.scene.add(wheelGrp);
    this.effects.push({
      mesh: wheelGrp,
      life: 1.68,
      maxLife: 1.68,
      update: (e, dt) => {
        const p = 1 - e.life / e.maxLife;
        const fade = p > 0.82 ? Math.max(0, (1 - p) / 0.18) : 1.0;
        const liveFwd = new THREE.Vector3(Math.sin(attacker.yaw), 0, Math.cos(attacker.yaw)).normalize();
        wheelGrp.position.copy(attacker.pos).addScaledVector(liveFwd, 2.25).add(new THREE.Vector3(0, 2.38, 0));
        wheelGrp.rotation.y = attacker.yaw;
        portalCluster.rotation.z += dt * 6.5;
        clockSeal.rotation.z -= dt * 3.2;
        clockOuterRing.rotation.z += dt * 4.4;
        gearGrp.rotation.z -= dt * 5.0;
        clockSealMat.opacity = 0.92 * fade;
        clockRingMat.opacity = 0.95 * fade;
        pMat.opacity = 0.98 * fade;
        pRingMat.opacity = 0.86 * fade;
        gearMat.opacity = 0.85 * fade;
      }
    });

    const count = 18;
    for (let i = 0; i < count; i++) {
      setTimeout(() => {
        if (attacker.hp <= 0) return;
        window.AnimeArena.sound.play('slash');
        const liveFwd = new THREE.Vector3(Math.sin(attacker.yaw), 0, Math.cos(attacker.yaw)).normalize();
        const right = new THREE.Vector3(Math.cos(attacker.yaw), 0, -Math.sin(attacker.yaw));
        const ang = (i / 6) * Math.PI * 2 + i * 0.5;
        const origin = attacker.pos.clone()
          .addScaledVector(liveFwd, 2.25)
          .addScaledVector(right, Math.cos(ang) * 1.32)
          .add(new THREE.Vector3(0, 2.38 + Math.sin(ang) * 1.32, 0));

        const wep = this.buildABANoblePhantasm(i, i % 3 === 0);
        wep.position.copy(origin);
        const dir = target && target.hp > 0
          ? new THREE.Vector3().subVectors(target.pos.clone().add(new THREE.Vector3(0, 1.55, 0)), origin).normalize()
          : liveFwd.clone();
        wep.lookAt(origin.clone().add(dir));
        this.scene.add(wep);
        if (this.vfxPool && i % 2 === 0) {
          this.vfxPool.spawnRadialSparks(origin, i % 4 === 0 ? '#dc2626' : '#f59e0b', 4, 0.55);
        }
        this.projectiles.push({
          mesh: wep,
          owner: attacker,
          target,
          vel: dir.multiplyScalar(58),
          homing: 2.3,
          radius: 1.45,
          damage: (skill.damage * 0.72) * dmgScale,
          color: '#f59e0b',
          impactAccent: '#dc2626',
          ringColor: 0xf59e0b,
          babylonImpact: true,
          life: 1.35,
          kbForce: 3.5
        });
      }, 100 + i * 74);
    }
  }

  // 4. ZASSHU! (Intricate Rotating Babylonian Ground Seal + 4 Rising Golden Rune Light Pillars + Deep Gold-Crimson Counter Burst!)
  doABAZasshuCounter(attacker, target, skill, dmgScale) {
    window.AnimeArena.sound.play('ui');
    this.game.showSkillBanner('GILGAMESH: "ZASSHU!!" (TẠP CHỦNG — PHẢN ĐÒN)', '#f59e0b');
    this.game.spawnDamagePopup(attacker.pos.clone().add(new THREE.Vector3(0, 2.6, 0)), '👑 "ZASSHU!!"', '#f59e0b');
    attacker.anim = 'gil_zasshu_turn';
    attacker.animTimer = 2.4;
    attacker.zasshuCounterTimer = 2.4;
    attacker.zasshuSkill = skill;
    attacker.zasshuDmgScale = dmgScale;

    const sealGrp = new THREE.Group();
    const groundSealMat = new THREE.MeshBasicMaterial({
      map: this.getBabylonSealTexture('gold'),
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false
    });
    const groundSeal = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 7.2), groundSealMat);
    groundSeal.rotation.x = -Math.PI / 2;

    const outerRuneMat = new THREE.MeshBasicMaterial({
      map: this.getBabylonRuneRingTexture(true),
      transparent: true,
      opacity: 0.90,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false
    });
    const outerRune = new THREE.Mesh(new THREE.PlaneGeometry(8.4, 8.4), outerRuneMat);
    outerRune.rotation.x = -Math.PI / 2;
    outerRune.position.y = 0.04;

    // 4 Rising Golden Rune Light Pillars orbiting around Gilgamesh!
    const pillarRing = new THREE.Group();
    const pillarMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.48,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false
    });
    const pillarCoreMat = new THREE.MeshBasicMaterial({
      color: 0xfff7cc,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false
    });
    const pillarBases = [];
    for (let pi = 0; pi < 4; pi++) {
      const pa = (pi / 4) * Math.PI * 2;
      const px = Math.cos(pa) * 3.1;
      const pz = Math.sin(pa) * 3.1;
      const pOuter = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.36, 6.2, 8, 1, true), pillarMat);
      pOuter.position.set(px, 3.1, pz);
      const pCore = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.14, 6.2, 6, 1, true), pillarCoreMat);
      pCore.position.set(px, 3.1, pz);
      const pBase = new THREE.Mesh(
        new THREE.PlaneGeometry(1.5, 1.5),
        new THREE.MeshBasicMaterial({
          map: this.getBabylonRuneRingTexture(false),
          transparent: true,
          opacity: 0.9,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
          toneMapped: false
        })
      );
      pBase.rotation.x = -Math.PI / 2;
      pBase.position.set(px, 0.06, pz);
      pillarRing.add(pOuter, pCore, pBase);
      pillarBases.push(pBase);
    }

    sealGrp.add(groundSeal, outerRune, pillarRing);
    this.scene.add(sealGrp);

    if (this.vfxPool) {
      this.vfxPool.spawnShockwaveRing(attacker.pos.clone().add(new THREE.Vector3(0, 0.18, 0)), 0xf59e0b, 8.2, 0.42);
      this.vfxPool.spawnRadialSparks(attacker.pos.clone().add(new THREE.Vector3(0, 1.5, 0)), '#f59e0b', 12, 0.85);
    }

    let sparkAccum = 0;
    this.effects.push({
      mesh: sealGrp,
      life: 2.4,
      maxLife: 2.4,
      update: (e, dt) => {
        sealGrp.position.set(attacker.pos.x, attacker.pos.y + 0.14, attacker.pos.z);
        groundSeal.rotation.z += dt * 2.4;
        outerRune.rotation.z -= dt * 3.6;
        pillarRing.rotation.y += dt * 1.4;
        for (let k = 0; k < pillarBases.length; k++) pillarBases[k].rotation.z += dt * 4.5;
        sparkAccum += dt;
        if (sparkAccum >= 0.14 && this.vfxPool) {
          sparkAccum = 0;
          this.vfxPool.spawnRadialSparks(
            attacker.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 3.5, 0.6 + Math.random() * 2.2, (Math.random() - 0.5) * 3.5)),
            Math.random() < 0.35 ? '#dc2626' : '#f59e0b',
            4,
            0.55
          );
        }
        if (attacker.zasshuCounterTimer <= 0) e.life = 0;
      }
    });

    if (target && target.isDummy) {
      setTimeout(() => {
        if (attacker.zasshuCounterTimer > 0) {
          attacker.zasshuCounterTimer = 0;
          attacker.anim = 'skill';
          attacker.animTimer = 0.65;
          if (this.vfxPool) {
            const cPt = attacker.pos.clone().add(new THREE.Vector3(0, 1.85, 0));
            this.vfxPool.spawnShockwaveRing(attacker.pos.clone().add(new THREE.Vector3(0, 0.2, 0)), 0xdc2626, 12.0, 0.45);
            this.vfxPool.spawnShockwaveRing(attacker.pos.clone().add(new THREE.Vector3(0, 0.25, 0)), 0xf59e0b, 8.6, 0.36);
            this.vfxPool.spawnRadialSparks(cPt, '#f59e0b', 16, 1.1);
            this.vfxPool.spawnRadialSparks(cPt, '#dc2626', 12, 1.0);
            this.vfxPool.spawnImpactFlash(cPt, 0xffd166, true);
          }
          this.doABAEnkiduPierce(attacker, target, skill, dmgScale);
        }
      }, 650);
    }
  }

  // 5. AWAKENING ENUMA ELISH — DEEP ANTI-WORLD REALITY CRACKS, 3 PULSING BABYLONIAN SEALS, 4-LAYER CRIMSON-GOLD BLAST & HELICAL LIGHTNING!
  doABAEnumaElishAir(attacker, target, fwd, skill, dmgScale) {
    window.AnimeArena.sound.play('arise');
    this.game.showSkillBanner('ENUMA ELISH!! — THIÊN ĐỊA KHAI TỊCH!', '#dc2626');
    attacker.anim = 'skill';
    attacker.animTimer = 2.15;
    attacker.invulnerable = Math.max(attacker.invulnerable, 1.95);

    // Ornate anti-world Babylonian Ground Seal beneath Gilgamesh during ascension
    const chargeSealGrp = new THREE.Group();
    chargeSealGrp.position.set(attacker.pos.x, 0.14, attacker.pos.z);
    const groundSeal = new THREE.Mesh(
      new THREE.PlaneGeometry(16.0, 16.0),
      new THREE.MeshBasicMaterial({
        map: this.getBabylonSealTexture('enuma'),
        transparent: true,
        opacity: 0.96,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false
      })
    );
    groundSeal.rotation.x = -Math.PI / 2;
    const groundHalo = new THREE.Mesh(
      new THREE.PlaneGeometry(18.2, 18.2),
      new THREE.MeshBasicMaterial({
        map: this.getBabylonRuneRingTexture(true),
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false
      })
    );
    groundHalo.rotation.x = -Math.PI / 2;
    groundHalo.position.y = 0.04;
    chargeSealGrp.add(groundSeal, groundHalo);
    this.scene.add(chargeSealGrp);
    this.effects.push({
      mesh: chargeSealGrp,
      life: 1.45,
      maxLife: 1.45,
      update: (e, dt) => {
        const r = e.life / e.maxLife;
        groundSeal.rotation.z += dt * 2.2;
        groundHalo.rotation.z -= dt * 3.4;
        groundSeal.material.opacity = Math.min(1, r * 1.4) * 0.96;
        groundHalo.material.opacity = Math.min(1, r * 1.4) * 0.92;
      }
    });

    const giantEa = new THREE.Group();
    const eaGold = new THREE.MeshStandardMaterial({ color: 0xeab308, emissive: 0xb45309, emissiveIntensity: 0.72, metalness: 0.75, roughness: 0.18 });
    const eaCylMat = new THREE.MeshStandardMaterial({ color: 0x09050a, emissive: 0xdc2626, emissiveIntensity: 1.45, metalness: 0.6, roughness: 0.22 });
    const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.78, 8), eaGold);
    const guard = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.09, 8, 16), eaGold);
    guard.position.y = 0.38;
    giantEa.add(hilt, guard);
    const eaCyls = [];
    for (let s = 0; s < 3; s++) {
      const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.26 - s * 0.025, 0.28 - s * 0.025, 0.88, 8), eaCylMat);
      seg.position.y = 0.96 + s * 0.90;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.31 - s * 0.02, 0.055, 6, 14), eaGold);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.96 + s * 0.90;
      giantEa.add(seg, ring);
      eaCyls.push(seg);
    }

    // Dark Crimson-Black Reality-Tearing Space Cracks swirling around Gilgamesh & Ea during charge!
    const cracksGrp = new THREE.Group();
    const cracks = [];
    for (let ci = 0; ci < 8; ci++) {
      const ca = (ci / 8) * Math.PI * 2;
      const cRad = 2.6 + (ci % 3) * 1.1;
      const crackHolder = new THREE.Group();
      const voidCore = new THREE.Mesh(
        new THREE.ConeGeometry(0.18, 2.8 + (ci % 2) * 0.9, 3),
        new THREE.MeshBasicMaterial({ color: 0x060108, side: THREE.DoubleSide })
      );
      const crimsonRim = new THREE.Mesh(
        new THREE.ConeGeometry(0.32, 3.25 + (ci % 2) * 0.9, 3),
        new THREE.MeshBasicMaterial({
          color: ci % 2 === 0 ? 0xdc2626 : 0x991b1b,
          transparent: true,
          opacity: 0.92,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
          toneMapped: false
        })
      );
      crackHolder.add(crimsonRim, voidCore);
      crackHolder.position.set(Math.cos(ca) * cRad, 1.4 + (ci % 3) * 1.2, Math.sin(ca) * cRad);
      crackHolder.rotation.set((Math.random() - 0.5) * 1.4, ca, (Math.random() - 0.5) * 1.4);
      cracksGrp.add(crackHolder);
      cracks.push(crackHolder);
    }
    giantEa.add(cracksGrp);

    const tipOrb = new THREE.Group();
    const orbVoid = new THREE.Mesh(new THREE.SphereGeometry(0.82, 16, 16), new THREE.MeshBasicMaterial({ color: 0x1a0308 }));
    const orbCore = new THREE.Mesh(new THREE.SphereGeometry(1.02, 16, 16), new THREE.MeshBasicMaterial({ color: 0xfff7cc, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    const orbMid = new THREE.Mesh(new THREE.SphereGeometry(1.48, 16, 16), new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.82, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    const orbOuter = new THREE.Mesh(new THREE.SphereGeometry(2.05, 16, 16), new THREE.MeshBasicMaterial({ color: 0x991b1b, transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    tipOrb.add(orbVoid, orbCore, orbMid, orbOuter);
    tipOrb.position.y = 3.6;
    tipOrb.scale.setScalar(0.05);
    giantEa.add(tipOrb);
    this.scene.add(giantEa);

    let tAcc = 0;
    this.effects.push({
      mesh: giantEa,
      life: 1.15,
      maxLife: 1.15,
      update: (e, dt) => {
        tAcc += dt;
        const liveFwd = new THREE.Vector3(Math.sin(attacker.yaw), 0, Math.cos(attacker.yaw)).normalize();
        if (tAcc < 0.32) {
          const p = tAcc / 0.32;
          giantEa.position.set(attacker.pos.x + liveFwd.x * 1.1, -1.2 + p * 3.4, attacker.pos.z + liveFwd.z * 1.1);
          giantEa.rotation.set(0, attacker.yaw, 0);
          cracksGrp.scale.setScalar(0.15 + p * 0.85);
        } else {
          const p = (tAcc - 0.32) / 0.83;
          attacker.anim = 'gil_enuma_charge';
          attacker.pos.y = THREE.MathUtils.lerp(attacker.pos.y, 6.4, Math.min(1, dt * 8));
          attacker.vel.set(0, 0, 0);
          giantEa.position.set(attacker.pos.x, attacker.pos.y + 3.45, attacker.pos.z);
          giantEa.rotation.set(0, attacker.yaw, 0);
          eaCyls.forEach((cyl, ci) => { cyl.rotation.y += dt * (ci % 2 === 0 ? 24 : -24); });
          cracksGrp.rotation.y += dt * 4.8;
          for (let ci = 0; ci < cracks.length; ci++) {
            cracks[ci].rotation.z += dt * (ci % 2 === 0 ? 6.5 : -6.5);
            cracks[ci].scale.setScalar(0.75 + Math.sin(tAcc * 26 + ci) * 0.35 + p * 0.4);
          }
          tipOrb.scale.setScalar(0.24 + p * 1.65);
          if (Math.random() < 0.45 && this.vfxPool) {
            this.vfxPool.spawnRadialSparks(
              giantEa.position.clone().add(new THREE.Vector3(0, 3.2, 0)),
              Math.random() < 0.6 ? '#dc2626' : '#f59e0b',
              5,
              1.05
            );
          }
        }
      }
    });
    this.spawnSkyLightning(attacker.pos.clone(), 0xdc2626);

    setTimeout(() => {
      if (attacker.hp <= 0) return;
      window.AnimeArena.sound.play('excalibur');
      attacker.anim = 'ultimate';
      attacker.animTimer = 1.0;
      const liveFwd = new THREE.Vector3(Math.sin(attacker.yaw), 0, Math.cos(attacker.yaw)).normalize();
      if (target && target.hp > 0) target.blocking = false;

      const blastLen = Math.min(skill.range || 54, 44);
      const blastGrp = new THREE.Group();
      const origin = attacker.pos.clone().add(new THREE.Vector3(0, 1.85, 0)).addScaledVector(liveFwd, 2.0);
      blastGrp.position.copy(origin);
      blastGrp.lookAt(origin.clone().add(liveFwd));

      const makeTeardropLayer = (rx, ry, len, col, op, additive = false) => {
        const g = new THREE.SphereGeometry(1, 24, 16);
        const pos = g.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
          const t = (z + 1) * 0.5;
          const swell = Math.pow(Math.sin(Math.pow(t, 0.70) * Math.PI), 0.72);
          pos.setXYZ(i, x * rx * swell, y * ry * swell, t * len);
        }
        g.computeVertexNormals();
        return new THREE.Mesh(
          g,
          new THREE.MeshBasicMaterial({
            color: col,
            transparent: true,
            opacity: op,
            side: THREE.DoubleSide,
            blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
            depthWrite: !additive,
            toneMapped: false
          })
        );
      };

      // 4-Layer Deep Anti-World Tapered Blast: Deep Blood-Crimson -> Intense Scarlet -> Molten Orange-Gold -> Blinding White-Gold Core!
      const voidCrimson = makeTeardropLayer(7.6, 5.9, blastLen * 1.02, 0x991b1b, 0.84, false);
      const scarletMid = makeTeardropLayer(5.9, 4.5, blastLen * 0.97, 0xdc2626, 0.88, true);
      const moltenGold = makeTeardropLayer(4.3, 3.2, blastLen * 0.91, 0xf59e0b, 0.92, true);
      const whiteGoldCore = makeTeardropLayer(2.7, 2.0, blastLen * 0.84, 0xfff7cc, 0.98, true);
      blastGrp.add(voidCrimson, scarletMid, moltenGold, whiteGoldCore);

      // 3 Pulsing Engraved Crimson-Gold Babylonian Seal Rings arrayed along the firing axis!
      const axisSeals = [];
      const sealDistances = [2.4, 9.6, 18.8];
      const sealSizes = [8.2, 11.4, 13.6];
      for (let si = 0; si < 3; si++) {
        const sHolder = new THREE.Group();
        sHolder.position.z = sealDistances[si];
        const sDisc = new THREE.Mesh(
          new THREE.PlaneGeometry(sealSizes[si], sealSizes[si]),
          new THREE.MeshBasicMaterial({
            map: this.getBabylonSealTexture('enuma'),
            transparent: true,
            opacity: 0.94,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            side: THREE.DoubleSide,
            toneMapped: false
          })
        );
        const sHalo = new THREE.Mesh(
          new THREE.PlaneGeometry(sealSizes[si] * 1.18, sealSizes[si] * 1.18),
          new THREE.MeshBasicMaterial({
            map: this.getBabylonRuneRingTexture(true),
            transparent: true,
            opacity: 0.92,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            side: THREE.DoubleSide,
            toneMapped: false
          })
        );
        sHalo.position.z = 0.08;
        sHolder.add(sDisc, sHalo);
        blastGrp.add(sHolder);
        axisSeals.push({ holder: sHolder, disc: sDisc, halo: sHalo, idx: si });
      }

      // 4 Jagged Dark-Crimson & Molten-Gold Helical Lightning Arcs spiraling around the beam!
      const boltGrp = new THREE.Group();
      for (let bi = 0; bi < 4; bi++) {
        const pts = [];
        const baseAng = (bi / 4) * Math.PI * 2;
        for (let k = 0; k <= 18; k++) {
          const t = k / 18;
          const swell = Math.pow(Math.sin(Math.pow(t, 0.72) * Math.PI), 0.75);
          const rad = (2.6 + swell * 5.6) + (Math.random() - 0.5) * 1.1;
          const ang = baseAng + t * Math.PI * 4.5;
          pts.push(new THREE.Vector3(Math.cos(ang) * rad, Math.sin(ang) * rad * 0.78, t * blastLen * 0.96));
        }
        const boltMesh = new THREE.Mesh(
          new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 28, bi % 2 === 0 ? 0.24 : 0.18, 5, false),
          new THREE.MeshBasicMaterial({
            color: bi % 2 === 0 ? 0xdc2626 : 0xf59e0b,
            transparent: true,
            opacity: 0.94,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            toneMapped: false
          })
        );
        boltGrp.add(boltMesh);
      }
      blastGrp.add(boltGrp);
      this.scene.add(blastGrp);

      let hitTick = 0;
      this.effects.push({
        mesh: blastGrp,
        life: 1.4,
        maxLife: 1.4,
        update: (e, dt) => {
          const p = 1 - e.life / e.maxLife;
          const sc = p < 0.12 ? (p / 0.12) : (p > 0.78 ? Math.max(0.05, (1 - p) / 0.22) : 1.0);
          blastGrp.scale.set(sc, sc, p < 0.15 ? (p / 0.15) : 1.0);
          voidCrimson.rotation.z += dt * 7.5;
          scarletMid.rotation.z -= dt * 11.0;
          moltenGold.rotation.z += dt * 14.0;
          boltGrp.rotation.z -= dt * 15.0;
          for (let si = 0; si < axisSeals.length; si++) {
            const as = axisSeals[si];
            as.disc.rotation.z += dt * (as.idx % 2 === 0 ? 4.8 : -4.8);
            as.halo.rotation.z -= dt * (as.idx % 2 === 0 ? 7.2 : -7.2);
            const pulse = 1.0 + Math.sin(p * 26 + as.idx * 1.4) * 0.14;
            as.holder.scale.setScalar(pulse);
          }

          hitTick += dt;
          if (hitTick >= 0.18 && target && target.hp > 0) {
            hitTick = 0;
            const toT = new THREE.Vector3().subVectors(target.pos, origin);
            const proj = toT.dot(liveFwd);
            if (proj > -2 && proj <= blastLen + 4) {
              const perp = toT.clone().addScaledVector(liveFwd, -proj).length();
              if (perp <= 7.8) {
                target.blocking = false;
                this.applyDamage(attacker, target, (skill.damage / 5.5) * dmgScale, liveFwd.clone().multiplyScalar(18).add(new THREE.Vector3(0, 6, 0)), 0.45, true);
              }
            }
          }
        }
      });

      this.game.addShake(1.4);
      for (let d = 6; d <= 38; d += 8) {
        const p = new THREE.Vector3(attacker.pos.x + liveFwd.x * d, 0, attacker.pos.z + liveFwd.z * d);
        this.spawnCrater(p, 8.6, 0xdc2626);
        this.spawnRockDebris(p, 10, 18);
        this.spawnSmokeCloud(p, 8, 4.2, 0x450a0a);
        if (this.vfxPool) {
          this.vfxPool.spawnShockwaveRing(new THREE.Vector3(p.x, 0.18, p.z), 0xdc2626, 16.5, 0.58);
          this.vfxPool.spawnShockwaveRing(new THREE.Vector3(p.x, 0.24, p.z), 0xf59e0b, 11.2, 0.45);
          this.vfxPool.spawnRadialSparks(new THREE.Vector3(p.x, 1.4, p.z), '#dc2626', 10, 1.25);
        }
        if (d % 16 === 6) this.spawnSkyLightning(p, 0xdc2626);
      }
    }, 1150);
  }

  // 6. HEAVEN'S THRONE (Burnished Gold + Royal Sapphire Vimana, Emerald-Gold Wingtip Trails & Underside Rune Emitter, Fiery Raining Swords!)
  doABAHeavensThrone(attacker, target, fwd, skill, dmgScale) {
    window.AnimeArena.sound.play('transform');
    this.game.showSkillBanner('HEAVEN\'S THRONE — VIMANA OANH TẠC!', '#f59e0b');
    attacker.anim = 'ultimate';
    attacker.animTimer = 1.75;
    attacker.invulnerable = Math.max(attacker.invulnerable, 1.55);

    const vimana = new THREE.Group();
    const goldMat = new THREE.MeshPhysicalMaterial({ color: 0xeab308, emissive: 0xb45309, emissiveIntensity: 0.52, metalness: 0.72, roughness: 0.18, clearcoat: 0.9 });
    const brightGoldMat = new THREE.MeshStandardMaterial({ color: 0xfde047, emissive: 0xf59e0b, emissiveIntensity: 0.65, metalness: 0.6, roughness: 0.15 });
    const sapphireMat = new THREE.MeshStandardMaterial({ color: 0x1e3a8a, emissive: 0x1d4ed8, emissiveIntensity: 0.55, metalness: 0.38, roughness: 0.22 });
    const crimsonVelvetMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, emissive: 0x450a0a, emissiveIntensity: 0.4, roughness: 0.55 });
    const emeraldBeamMat = new THREE.MeshBasicMaterial({ color: 0x10b981, transparent: true, opacity: 0.82, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    const wingTrailMat = new THREE.MeshBasicMaterial({
      map: this.getWeaponTrailTexture(),
      color: 0x34d399,
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false
    });

    const hull = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.58, 5.8), goldMat);
    const hullSapphireDeck = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.62, 4.9), sapphireMat);
    const throneSeat = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.45, 1.35), crimsonVelvetMat);
    throneSeat.position.set(0, 0.46, -0.4);
    const prow = new THREE.Mesh(new THREE.ConeGeometry(1.62, 3.6, 4), goldMat);
    prow.rotation.x = Math.PI / 2;
    prow.position.z = 4.35;
    const prowJewel = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), new THREE.MeshBasicMaterial({ color: 0x34d399, toneMapped: false }));
    prowJewel.position.set(0, 0.25, 3.15);

    const buildLongWing = (side) => {
      const wGrp = new THREE.Group();
      wGrp.position.set(side * 1.38, 0.18, 0.2);

      const mainSpar = new THREE.Mesh(new THREE.BoxGeometry(7.0, 0.24, 1.72), goldMat);
      mainSpar.position.set(side * 3.5, 0.15, -0.55);
      mainSpar.rotation.y = -side * 0.26;
      const sapphireInlay = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.28, 0.62), sapphireMat);
      sapphireInlay.position.set(side * 3.2, 0.16, -0.55);
      sapphireInlay.rotation.y = -side * 0.26;
      wGrp.add(mainSpar, sapphireInlay);

      const feathers = [
        [2.2, -1.1, 3.9, 0.68, -0.22],
        [3.6, -1.35, 4.9, 0.62, -0.26],
        [5.0, -1.55, 5.9, 0.56, -0.30],
        [6.3, -1.75, 6.6, 0.48, -0.34],
        [7.5, -1.95, 5.8, 0.38, -0.38]
      ];
      feathers.forEach(([fx, fz, flen, fw, sweep], fi) => {
        const fMesh = new THREE.Mesh(new THREE.ConeGeometry(fw, flen, 4), fi >= 3 ? brightGoldMat : goldMat);
        fMesh.scale.set(1.0, 1.0, 0.24);
        fMesh.position.set(side * fx, 0.12 + fi * 0.06, fz);
        fMesh.rotation.z = -side * (Math.PI / 2 - 0.12);
        fMesh.rotation.y = side * sweep;
        wGrp.add(fMesh);
      });

      // Ornate Wingtip Emerald-Gold Energy Ribbon Trails!
      const tipTrail = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 6.8), wingTrailMat);
      tipTrail.rotation.x = Math.PI / 2;
      tipTrail.position.set(side * 7.6, 0.35, -5.2);
      const tipTrailGold = new THREE.Mesh(
        new THREE.PlaneGeometry(0.65, 5.6),
        new THREE.MeshBasicMaterial({
          map: this.getWeaponTrailTexture(),
          color: 0xfbbf24,
          transparent: true,
          opacity: 0.92,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
          toneMapped: false
        })
      );
      tipTrailGold.rotation.x = Math.PI / 2;
      tipTrailGold.position.set(side * 7.6, 0.38, -4.6);
      wGrp.add(tipTrail, tipTrailGold);
      return wGrp;
    };

    const wingL = buildLongWing(-1);
    const wingR = buildLongWing(1);

    // Glowing Emerald-Gold Underside Babylonian Rune Emitter Circle!
    const underSeal = new THREE.Mesh(
      new THREE.PlaneGeometry(6.8, 6.8),
      new THREE.MeshBasicMaterial({
        map: this.getBabylonSealTexture('emerald'),
        transparent: true,
        opacity: 0.94,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false
      })
    );
    underSeal.rotation.x = Math.PI / 2;
    underSeal.position.set(0, -0.42, 0.2);

    [-1.4, 0, 1.4].forEach((bx) => {
      const ray = new THREE.Mesh(new THREE.ConeGeometry(0.52, 7.6, 8), emeraldBeamMat);
      ray.position.set(bx, -3.7, 0.4);
      ray.rotation.z = bx * -0.18;
      vimana.add(ray);
    });

    const tailGrp = new THREE.Group();
    [-0.32, 0, 0.32].forEach((ang, ti) => {
      const tf = new THREE.Mesh(new THREE.ConeGeometry(0.58, ti === 1 ? 4.0 : 3.2, 4), ti === 1 ? brightGoldMat : goldMat);
      tf.scale.set(1.0, 1.0, 0.25);
      tf.rotation.x = -Math.PI / 2;
      tf.rotation.z = ang;
      tf.position.set(Math.sin(ang) * 1.45, 0.1, -4.0);
      tailGrp.add(tf);
    });
    vimana.add(hull, hullSapphireDeck, throneSeat, prow, prowJewel, wingL, wingR, underSeal, tailGrp);
    this.scene.add(vimana);

    attacker.pos.y = 6.2;
    let bombTick = 0;
    let flapTime = 0;
    let swordIdx = 0;

    this.effects.push({
      mesh: vimana,
      life: 1.65,
      maxLife: 1.65,
      update: (e, dt) => {
        flapTime += dt;
        attacker.pos.y = 6.2;
        attacker.vel.y = 0;
        attacker.pos.addScaledVector(fwd, 24 * dt);
        vimana.position.set(attacker.pos.x, attacker.pos.y - 0.55, attacker.pos.z);
        vimana.rotation.y = attacker.yaw;
        const flap = Math.sin(flapTime * 8.5) * 0.22;
        wingL.rotation.z = -flap;
        wingR.rotation.z = flap;
        underSeal.rotation.z += dt * 4.5;

        bombTick += dt;
        if (bombTick >= 0.14) {
          bombTick = 0;
          swordIdx++;
          window.AnimeArena.sound.play('slash');
          const underPos = new THREE.Vector3(
            attacker.pos.x + (Math.random() - 0.5) * 3.4,
            attacker.pos.y - 1.15,
            attacker.pos.z + (Math.random() - 0.5) * 3.4
          );
          const dropPos = new THREE.Vector3(underPos.x + fwd.x * 2.2, 0.2, underPos.z + fwd.z * 2.2);
          this.spawnBabylonPortal(underPos, dropPos, 1.08, 0.52, { crimson: swordIdx % 2 === 0, skipEmbers: true });
          const fallingWep = this.buildABANoblePhantasm(swordIdx, true);
          fallingWep.position.copy(underPos);
          fallingWep.lookAt(dropPos);
          this.scene.add(fallingWep);
          this.effects.push({
            mesh: fallingWep,
            life: 0.16,
            maxLife: 0.16,
            update: (fe) => { fallingWep.position.lerpVectors(underPos, dropPos, 1 - fe.life / fe.maxLife); }
          });

          // Emerald-gold wingtip sparkles during Vimana flight
          if (this.vfxPool) {
            const sideRight = new THREE.Vector3(Math.cos(attacker.yaw), 0, -Math.sin(attacker.yaw));
            this.vfxPool.spawnRadialSparks(attacker.pos.clone().addScaledVector(sideRight, 6.2), '#34d399', 3, 0.55);
            this.vfxPool.spawnRadialSparks(attacker.pos.clone().addScaledVector(sideRight, -6.2), '#fbbf24', 3, 0.55);
          }

          setTimeout(() => {
            this.spawnExplosionDome(dropPos.clone().add(new THREE.Vector3(0, 0.5, 0)), swordIdx % 2 === 0 ? '#ea580c' : '#f59e0b', 5.6);
            if (this.vfxPool) {
              this.vfxPool.spawnShockwaveRing(new THREE.Vector3(dropPos.x, 0.18, dropPos.z), swordIdx % 2 === 0 ? 0xdc2626 : 0xf59e0b, 8.2, 0.38);
            }
            if (swordIdx % 2 === 0) this.spawnCrater(dropPos, 4.5, 0xea580c);
            if (target && target.hp > 0 && target.pos.distanceTo(dropPos) <= 9.5) {
              target.blocking = false;
              this.applyDamage(attacker, target, (skill.damage / 5.5) * dmgScale, new THREE.Vector3(0, 5.5, 0), 0.35, true);
            }
          }, 130);
        }
      }
    });
  }

  // 7. ENKIDU: CHAINS OF HEAVEN (Ornate Deep-Gold Portals, Antique-Gold & White-Hot Chains, Rotating Babylonian Binding Seals & Crimson-Gold Spears!)
  doABAEnkiduPierce(attacker, target, skill, dmgScale) {
    window.AnimeArena.sound.play('arise');
    this.game.showSkillBanner('ENKIDU: THIÊN CHI TỎA! (XUYÊN CHẶN)', '#f59e0b');
    attacker.anim = 'skill';
    attacker.animTimer = 0.75;
    const center = target && target.hp > 0
      ? target.pos.clone()
      : attacker.pos.clone().add(new THREE.Vector3(Math.sin(attacker.yaw) * 14, 0, Math.cos(attacker.yaw) * 14));

    const antiqueGoldChainMat = new THREE.MeshStandardMaterial({
      color: 0xeab308,
      emissive: 0xb45309,
      emissiveIntensity: 0.78,
      metalness: 0.76,
      roughness: 0.18
    });
    const whiteHotChainMat = new THREE.MeshBasicMaterial({ color: 0xfff7cc, toneMapped: false });
    const bindGrp = new THREE.Group();
    bindGrp.position.copy(center).add(new THREE.Vector3(0, 1.5, 0));

    // Rotating Babylonian Binding Seal on the ground + 2 Tilted Locking Rune Rings around target!
    const groundBindSeal = new THREE.Mesh(
      new THREE.PlaneGeometry(7.2, 7.2),
      new THREE.MeshBasicMaterial({
        map: this.getBabylonSealTexture('gold'),
        transparent: true,
        opacity: 0.94,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false
      })
    );
    groundBindSeal.rotation.x = -Math.PI / 2;
    groundBindSeal.position.y = -1.36;

    const lockRingA = new THREE.Mesh(
      new THREE.PlaneGeometry(4.4, 4.4),
      new THREE.MeshBasicMaterial({
        map: this.getBabylonRuneRingTexture(true),
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false
      })
    );
    lockRingA.rotation.set(Math.PI / 2 + 0.38, 0, 0);

    const lockRingB = new THREE.Mesh(
      new THREE.PlaneGeometry(3.8, 3.8),
      new THREE.MeshBasicMaterial({
        map: this.getBabylonRuneRingTexture(false),
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false
      })
    );
    lockRingB.rotation.set(Math.PI / 2 - 0.42, 0.5, 0);
    bindGrp.add(groundBindSeal, lockRingA, lockRingB);

    const coreFlash = this.spawnBabylonPortal(center.clone().add(new THREE.Vector3(0, 1.6, 0)), attacker.pos.clone().add(new THREE.Vector3(0, 2, 0)), 1.48, 2.0, { crimson: false });
    coreFlash.scale.setScalar(1.1);

    for (let c = 0; c < 4; c++) {
      const cy = -0.78 + c * 0.54;
      for (let li = 0; li < 12; li++) {
        const a = (li / 12) * Math.PI * 2;
        const link = new THREE.Mesh(
          new THREE.TorusGeometry(0.15, 0.048, 6, 10),
          (li + c) % 3 === 0 ? whiteHotChainMat : antiqueGoldChainMat
        );
        link.position.set(Math.cos(a) * 1.12, cy, Math.sin(a) * 1.12);
        link.rotation.y = -a + Math.PI / 2;
        link.rotation.x = li % 2 === 0 ? 0.3 : (Math.PI / 2 + 0.3);
        bindGrp.add(link);
      }
    }

    const anchorDirs = [
      [-5.4, 0.6, 0.0],
      [5.4, 0.6, 0.0],
      [-3.2, 5.2, -3.2],
      [3.2, 5.2, -3.2],
      [0.0, 6.2, 0.2]
    ];
    anchorDirs.forEach(([ax, ay, az], idx) => {
      const pPos = center.clone().add(new THREE.Vector3(ax, ay + 1.4, az));
      this.spawnBabylonPortal(pPos, center.clone().add(new THREE.Vector3(0, 1.5, 0)), 1.22, 2.0, { crimson: idx % 2 === 1 });
      const vec = new THREE.Vector3(ax, ay, az);
      const len = vec.length();
      const tether = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, len, 6), antiqueGoldChainMat);
      tether.position.copy(vec.clone().multiplyScalar(0.5));
      tether.lookAt(vec);
      tether.rotateX(Math.PI / 2);
      const tetherCore = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, len, 5), whiteHotChainMat);
      tetherCore.position.copy(tether.position);
      tetherCore.quaternion.copy(tether.quaternion);
      bindGrp.add(tether, tetherCore);
    });
    this.scene.add(bindGrp);
    this.effects.push({
      mesh: bindGrp,
      life: 2.0,
      maxLife: 2.0,
      update: (e, dt) => {
        if (target && target.hp > 0) bindGrp.position.copy(target.pos).add(new THREE.Vector3(0, 1.45, 0));
        groundBindSeal.rotation.z += dt * 2.5;
        lockRingA.rotation.z += dt * 5.2;
        lockRingB.rotation.z -= dt * 6.4;
      }
    });

    if (target && target.hp > 0 && attacker.pos.distanceTo(target.pos) <= (skill.range || 44)) {
      target.blocking = false;
      target.stunTimer = Math.max(target.stunTimer, 2.0);
      this.game.spawnDamagePopup(target.pos, '⛓️ ENKIDU TRÓI CHẶT!', '#f59e0b');

      for (let i = 0; i < 6; i++) {
        setTimeout(() => {
          if (attacker.hp <= 0 || target.hp <= 0) return;
          window.AnimeArena.sound.play('slash');
          const a = (i / 6) * Math.PI * 2;
          const pPos = target.pos.clone().add(new THREE.Vector3(Math.cos(a) * 5.6, 2.7, Math.sin(a) * 5.6));
          const hitPt = target.pos.clone().add(new THREE.Vector3(0, 1.6, 0));
          this.spawnBabylonPortal(pPos, hitPt, 1.05, 0.48, { crimson: true, skipEmbers: true });
          const spear = this.buildABANoblePhantasm(i + 1, true);
          spear.position.copy(pPos);
          spear.lookAt(hitPt);
          this.scene.add(spear);
          this.effects.push({
            mesh: spear,
            life: 0.14,
            maxLife: 0.14,
            update: (se) => { spear.position.lerpVectors(pPos, hitPt, 1 - se.life / se.maxLife); }
          });
          if (this.vfxPool) {
            const pierceDir = new THREE.Vector3().subVectors(hitPt, pPos).normalize();
            this.vfxPool.spawnHitSparks(hitPt, pierceDir, i % 2 === 0 ? '#dc2626' : '#f59e0b', 12, 1.05);
            this.vfxPool.spawnShockwaveRing(hitPt, i % 2 === 0 ? 0xdc2626 : 0xf59e0b, 3.8, 0.26, pierceDir);
          } else {
            this.spawnBurst(hitPt, '#f59e0b', 12);
          }
          this.applyDamage(attacker, target, (skill.damage / 6) * dmgScale, new THREE.Vector3(0, 1, 0), 0.4, i === 5);
        }, 180 + i * 115);
      }
    }
  }

  // 8. GILGAMESH ABA M1: SHOOT ANTIQUE-GOLD & CRIMSON-EDGED ENKIDU CHAINS FROM ORNATE BABYLONIAN RUNE PORTALS!
  doABAChainM1(attacker, target, skill, fwd, dmgScale) {
    attacker.comboStep = ((attacker.comboStep || 0) % 4) + 1;
    attacker.anim = 'attack';
    attacker.animTimer = 0.28;
    const step = attacker.comboStep;
    const isFinisher = step === 4;
    const isAwakened = (attacker.formIndex || 0) >= 1;

    window.AnimeArena.sound.play(isFinisher ? 'arise' : 'slash');
    this.spawnLimbTrail(attacker, {
      comboStep: step,
      color: isAwakened ? '#dc2626' : '#f59e0b',
      radius: isFinisher ? 2.55 : 1.9,
      duration: 0.15,
      isFinisher
    });
    if (isFinisher) {
      this.triggerHeavyAttackGroundVFX(attacker, isAwakened ? 0xdc2626 : 0xf59e0b, 1.08);
    }

    const right = new THREE.Vector3(fwd.z, 0, -fwd.x).normalize();
    const reach = (skill.range || 12.5) + (isFinisher ? 2.2 : 0);

    // Determine exact target aim point if enemy is within frontal cone, else straight forward
    let aimPoint = attacker.pos.clone().add(new THREE.Vector3(fwd.x * reach, 1.85, fwd.z * reach));
    let canHit = false;
    if (target && target.hp > 0) {
      const toTarget = new THREE.Vector3().subVectors(target.pos, attacker.pos);
      const dist = toTarget.length();
      const horiz = new THREE.Vector3(toTarget.x, 0, toTarget.z);
      const facingDot = horiz.length() > 0.01 ? horiz.normalize().dot(fwd) : 1;
      if (dist <= reach + 1.5 && (dist < 2.8 || facingDot > 0.25)) {
        canHit = true;
        aimPoint = target.pos.clone().add(new THREE.Vector3(0, 1.75, 0));
      }
    }

    // Spawn 1 spatial portal + chain on hits 1-3, or TWIN crossed portals + chains on Hit 4 Finisher!
    const portalConfigs = isFinisher
      ? [
          { side: -1.75, up: 2.35, back: -0.35 },
          { side: 1.75, up: 2.35, back: -0.35 }
        ]
      : step === 1
        ? [{ side: 1.65, up: 2.15, back: -0.25 }]
        : step === 2
          ? [{ side: -1.65, up: 2.05, back: -0.25 }]
          : [{ side: 0.45, up: 3.15, back: -0.45 }];

    const chainColor = isAwakened ? 0xeab308 : 0xd97706;
    const coreColor = isAwakened ? 0xdc2626 : 0xf59e0b;

    portalConfigs.forEach((cfg) => {
      const origin = attacker.pos.clone()
        .addScaledVector(right, cfg.side)
        .addScaledVector(fwd, cfg.back)
        .add(new THREE.Vector3(0, cfg.up, 0));

      const dirVec = new THREE.Vector3().subVectors(aimPoint, origin);
      const chainLen = Math.max(3.5, Math.min(reach + 1.5, dirVec.length() + 1.2));
      const chainDir = dirVec.clone().normalize();

      // Root container oriented from spatial portal straight toward aimPoint (+Z)
      const rootGrp = new THREE.Group();
      rootGrp.position.copy(origin);
      rootGrp.lookAt(aimPoint);

      // 1. Ornate Rune-Etched Deep-Gold Gate of Babylon Spatial Portal + Counter-Rotating Filigree Ring!
      const portalGrp = new THREE.Group();
      const portalDisc = new THREE.Mesh(
        new THREE.PlaneGeometry(2.35, 2.35),
        new THREE.MeshBasicMaterial({
          map: this.getABAPortalTexture(isAwakened),
          transparent: true,
          opacity: 0.98,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
          toneMapped: false
        })
      );
      const innerRuneRing = new THREE.Mesh(
        new THREE.PlaneGeometry(2.68, 2.68),
        new THREE.MeshBasicMaterial({
          map: this.getBabylonRuneRingTexture(isAwakened),
          transparent: true,
          opacity: 0.92,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
          toneMapped: false
        })
      );
      innerRuneRing.position.z = 0.04;
      portalGrp.add(portalDisc, innerRuneRing);
      rootGrp.add(portalGrp);

      // 2. 3D Interlocking Antique-Gold & Crimson-Edged Metallic Chain shooting out of the portal (+Z)!
      const chainGrp = new THREE.Group();
      const linkMat = new THREE.MeshStandardMaterial({
        color: chainColor,
        emissive: isAwakened ? 0xb91c1c : 0xb45309,
        emissiveIntensity: 0.72,
        metalness: 0.76,
        roughness: 0.18
      });
      const crimsonAccentMat = new THREE.MeshStandardMaterial({
        color: 0x991b1b,
        emissive: 0xdc2626,
        emissiveIntensity: 0.85,
        metalness: 0.65,
        roughness: 0.22
      });
      const tipMat = new THREE.MeshBasicMaterial({ color: isAwakened ? 0xfef08a : 0xfff7cc, toneMapped: false });

      const linkCount = Math.max(8, Math.floor(chainLen * 1.45));
      const spacing = (chainLen - 0.85) / linkCount;
      for (let i = 0; i < linkCount; i++) {
        const link = new THREE.Mesh(
          new THREE.TorusGeometry(0.19, 0.058, 6, 10),
          (isAwakened && i % 4 === 0) ? crimsonAccentMat : linkMat
        );
        link.position.z = 0.25 + i * spacing;
        link.scale.set(0.75, 1.38, 1.0);
        // Alternate 90-degree orientation so links visibly interlock like a real chain!
        link.rotation.y = Math.PI / 2;
        if (i % 2 === 1) link.rotation.z = Math.PI / 2;
        chainGrp.add(link);
      }
      // Razor-sharp Ornate Enkidu Spearhead Tip + Crimson Collar at front of chain!
      const spearTip = new THREE.Mesh(new THREE.ConeGeometry(0.26, 1.15, 4), tipMat);
      spearTip.rotation.x = Math.PI / 2;
      spearTip.position.z = chainLen;
      const tipCollar = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.055, 6, 12), crimsonAccentMat);
      tipCollar.position.z = chainLen - 0.52;
      chainGrp.add(spearTip, tipCollar);

      // Glowing golden-crimson energy streak core along chain path
      const streak = new THREE.Mesh(
        new THREE.CylinderGeometry(0.075, 0.055, chainLen, 6),
        new THREE.MeshBasicMaterial({
          color: coreColor,
          transparent: true,
          opacity: 0.72,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          toneMapped: false
        })
      );
      streak.rotation.x = Math.PI / 2;
      streak.position.z = chainLen * 0.5;
      chainGrp.add(streak);

      chainGrp.scale.set(1, 1, 0.05);
      rootGrp.add(chainGrp);
      this.scene.add(rootGrp);

      // Pooled Golden-Crimson Spark Bursts along the chain exit & midpoint!
      if (this.vfxPool) {
        this.vfxPool.spawnHitSparks(origin, chainDir, isAwakened ? '#dc2626' : '#f59e0b', 5, 0.72);
        const midPt = origin.clone().addScaledVector(chainDir, chainLen * 0.52);
        this.vfxPool.spawnHitSparks(midPt, chainDir, '#fbbf24', 5, 0.65);
      }

      this.effects.push({
        mesh: rootGrp,
        life: isFinisher ? 0.38 : 0.30,
        maxLife: isFinisher ? 0.38 : 0.30,
        update: (e, dt) => {
          const p = 1 - e.life / e.maxLife;
          // Portal pops open, counter-rotates rapidly, then closes
          const portalScale = p < 0.18 ? (p / 0.18) : (p > 0.78 ? Math.max(0.01, (1 - p) / 0.22) : 1.0);
          portalGrp.scale.setScalar(portalScale * (isFinisher ? 1.24 : 1.04));
          portalDisc.rotation.z += dt * 7.5;
          innerRuneRing.rotation.z -= dt * 11.0;

          // Chain shoots straight out in first 25%, holds pierce flash, then snaps cleanly back into portal!
          let ext;
          if (p < 0.24) ext = 0.08 + (p / 0.24) * 0.96;
          else if (p < 0.58) ext = 1.04;
          else ext = Math.max(0.02, 1.04 * (1 - (p - 0.58) / 0.42));
          chainGrp.scale.set(1, 1, ext);
        }
      });
    });

    // Apply Hit Damage + Deep Golden-Crimson Chain Impact Sparks + Energy Regen!
    if (canHit) {
      const dmg = skill.damage * (isFinisher ? 1.45 : 1.0) * dmgScale;
      const kb = fwd.clone().multiplyScalar(isFinisher ? 18 : 6.5);
      kb.y = isFinisher ? 7.0 : 1.8;
      this.applyDamage(attacker, target, dmg, kb, isFinisher ? 0.35 : 0.12, isFinisher);
      this.spawnBurst(aimPoint, isAwakened ? '#dc2626' : '#f59e0b', isFinisher ? 18 : 10);
      if (isFinisher) {
        this.spawnRingWave(aimPoint, isAwakened ? 0xdc2626 : 0xf59e0b, 8.2, 0.38);
        this.game.addShake(0.35);
      }
      attacker.energy = Math.min(attacker.maxEnergy, attacker.energy + 9);
    }
  }

  // --- SCULPTED ARTICULATED ROBLOX R6 SHADOW SOLDIERS (IGRIS, BERU, KNIGHT) ---
  buildShadowSoldierMesh(who) {
    const grp = new THREE.Group();
    const parts = { lLeg: null, rLeg: null, lArm: null, rArm: null, wings: [], plume: null };

    const obsidian = new THREE.MeshStandardMaterial({
      color: 0x090517, emissive: who === 'igris' ? 0x450a0a : 0x3b0764,
      emissiveIntensity: 0.72, metalness: 0.55, roughness: 0.28
    });
    const darkArmor = new THREE.MeshStandardMaterial({
      color: 0x110a24, emissive: who === 'beru' ? 0x0c4a6e : 0x4c1d95,
      emissiveIntensity: 0.62, metalness: 0.65, roughness: 0.24
    });
    const glowCyan = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    const glowViolet = new THREE.MeshBasicMaterial({ color: 0xa855f7 });
    const glowCrimson = new THREE.MeshBasicMaterial({ color: 0xe11d48 });
    const accentGlow = who === 'igris' ? glowCrimson : (who === 'beru' ? glowCyan : glowViolet);

    // Shadow aura portal disc under feet
    const footRing = new THREE.Mesh(
      new THREE.RingGeometry(0.68, 1.05, 24),
      new THREE.MeshBasicMaterial({
        color: who === 'igris' ? 0xdc2626 : (who === 'beru' ? 0x38bdf8 : 0x8b5cf6),
        transparent: true, opacity: 0.78, side: THREE.DoubleSide, depthWrite: false
      })
    );
    footRing.rotation.x = -Math.PI / 2;
    footRing.position.y = 0.05;
    grp.add(footRing);

    const rig = new THREE.Group();
    rig.scale.setScalar(who === 'igris' ? 1.16 : (who === 'beru' ? 1.10 : 1.04));
    grp.add(rig);

    const hips = new THREE.Group();
    hips.position.y = 1.06;
    rig.add(hips);
    const torso = new THREE.Group();
    hips.add(torso);

    // Flush R6 legs (animated stride!)
    const makeLeg = (sx) => {
      const lg = new THREE.Group(); lg.position.set(sx, 0, 0);
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.46, 1.06, 0.46), obsidian);
      m.position.y = -0.53; m.castShadow = true;
      lg.add(m);
      const shin = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.10, 0.48), accentGlow);
      shin.position.y = -0.78;
      lg.add(shin);
      hips.add(lg);
      return lg;
    };
    parts.lLeg = makeLeg(-0.25);
    parts.rLeg = makeLeg(0.25);

    // Flush R6 Torso
    const chest = new THREE.Mesh(new THREE.BoxGeometry(0.98, 1.04, 0.50), darkArmor);
    chest.position.y = 0.52; chest.castShadow = true;
    torso.add(chest);

    const makeArm = (sx) => {
      const ag = new THREE.Group(); ag.position.set(sx, 0.96, 0);
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.44, 1.02, 0.44), obsidian);
      m.position.y = -0.49; m.castShadow = true;
      ag.add(m);
      torso.add(ag);
      return ag;
    };
    parts.lArm = makeArm(-0.72);
    parts.rArm = makeArm(0.72);

    const head = new THREE.Group();
    head.position.set(0, 1.08, 0);
    torso.add(head);

    if (who === 'igris') {
      // BLOOD-RED COMMANDER IGRIS: Armored Knight + Glowing Crimson Seams + Pauldrons + Billowing Plume + Greatsword!
      [-0.26, 0.26].forEach((tx) => {
        const seam = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.88, 0.52), glowCrimson);
        seam.position.set(tx, 0.52, 0); torso.add(seam);
      });
      const chestCore = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.26, 0.53), glowCrimson);
      chestCore.position.set(0, 0.64, 0); chestCore.rotation.z = Math.PI / 4; torso.add(chestCore);

      // Swept armored shoulder pauldrons
      [-1, 1].forEach((s) => {
        const armGrp = s < 0 ? parts.lArm : parts.rArm;
        const p = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.64, 5), darkArmor);
        p.position.set(s * 0.16, 0.08, 0); p.rotation.z = -s * 0.72;
        armGrp.add(p);
        const rim = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.07, 0.48), glowCrimson);
        rim.position.y = -0.02; armGrp.add(rim);
      });

      // Tattered shadow cape sweeping behind
      const cape = new THREE.Mesh(new THREE.BoxGeometry(0.96, 1.68, 0.08), obsidian);
      cape.position.set(0, 0.02, -0.34); cape.rotation.x = 0.22; torso.add(cape);

      // Sculpted dark knight helm + crimson visor crest + eyes
      const helmBase = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.66, 0.66), obsidian);
      helmBase.position.y = 0.33; head.add(helmBase);
      const crest = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.68, 4), darkArmor);
      crest.position.set(0, 0.78, -0.04); crest.rotation.x = -0.18; head.add(crest);
      [-1, 1].forEach((s) => {
        const horn = new THREE.Mesh(new THREE.ConeGeometry(0.10, 0.56, 4), darkArmor);
        horn.position.set(s * 0.34, 0.58, 0.04); horn.rotation.z = -s * 0.52; head.add(horn);
        const eye = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.055, 0.05), glowCrimson);
        eye.position.set(s * 0.16, 0.34, 0.34); eye.rotation.z = -s * 0.18; head.add(eye);
      });

      // Iconic multi-segment billowing blood-red helmet plume!
      const plumeGrp = new THREE.Group();
      plumeGrp.position.set(0, 0.90, -0.16);
      for (let i = 0; i < 4; i++) {
        const seg = new THREE.Mesh(new THREE.ConeGeometry(0.22 - i * 0.032, 0.78, 5), glowCrimson);
        seg.position.set(0, -i * 0.18, -0.20 - i * 0.32);
        seg.rotation.x = -1.25 - i * 0.12;
        plumeGrp.add(seg);
      }
      head.add(plumeGrp);
      parts.plume = plumeGrp;

      // Demon King's Longsword / Crimson-Violet Greatsword in right hand!
      const sw = new THREE.Group();
      sw.add(new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 0.62, 6), obsidian));
      const guard = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.14, 0.16), glowCrimson);
      guard.position.y = 0.32; sw.add(guard);
      const blade = new THREE.Mesh(
        new THREE.BoxGeometry(0.24, 2.75, 0.07),
        new THREE.MeshStandardMaterial({ color: 0xa855f7, emissive: 0xdc2626, emissiveIntensity: 0.95, metalness: 0.78, roughness: 0.18 })
      );
      blade.position.y = 1.72; sw.add(blade);
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.56, 4), glowCrimson);
      tip.scale.set(1.0, 1.0, 0.35); tip.position.y = 3.36; sw.add(tip);
      sw.rotation.x = Math.PI * 0.46;
      sw.position.set(0, -0.96, 0.25);
      parts.rArm.add(sw);
    } else if (who === 'beru') {
      // ANT KING BERU: Sleek Shadow Insect King + Glowing Cyan Ribs + Mandibles + Flapping Wings + Razor Claws!
      [0.30, 0.52, 0.74].forEach((ry) => {
        const rib = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.08, 0.54), glowCyan);
        rib.position.y = ry; torso.add(rib);
      });
      // Royal jagged insect neck ruff
      for (let k = -2; k <= 2; k++) {
        const sp = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.44, 4), darkArmor);
        sp.position.set(k * 0.22, 1.12, -0.18); sp.rotation.x = -0.55; torso.add(sp);
      }
      // Sculpted Ant King head + curved mandibles + sweeping antennae + cyan eyes
      const aHead = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.80, 6), obsidian);
      aHead.position.set(0, 0.38, 0.08); aHead.rotation.x = Math.PI * 0.22; head.add(aHead);
      [-1, 1].forEach((s) => {
        const mand = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.46, 4), glowCyan);
        mand.position.set(s * 0.20, 0.14, 0.34); mand.rotation.x = 1.15; mand.rotation.z = s * 0.55; head.add(mand);
        const ant = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.72, 4), darkArmor);
        ant.position.set(s * 0.24, 0.78, -0.10); ant.rotation.x = -0.65; ant.rotation.z = -s * 0.42; head.add(ant);
        const eye = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.08, 0.06), glowCyan);
        eye.position.set(s * 0.17, 0.36, 0.34); eye.rotation.z = -s * 0.26; head.add(eye);
      });
      // Double pair of translucent glowing cyan-violet insect wings (animated flap!)
      const wingMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8, transparent: true, opacity: 0.58, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
      });
      [-1, 1].forEach((s) => {
        const wUpper = new THREE.Group(); wUpper.position.set(s * 0.24, 0.84, -0.26);
        const pU = new THREE.Mesh(new THREE.PlaneGeometry(1.75, 0.62), wingMat);
        pU.position.set(s * 0.82, 0.18, -0.10); pU.rotation.z = s * 0.28; wUpper.add(pU);
        torso.add(wUpper); parts.wings.push({ grp: wUpper, side: s, phase: 0 });

        const wLower = new THREE.Group(); wLower.position.set(s * 0.22, 0.54, -0.28);
        const pL = new THREE.Mesh(new THREE.PlaneGeometry(1.30, 0.46), wingMat);
        pL.position.set(s * 0.62, -0.05, -0.08); pL.rotation.z = -s * 0.14; wLower.add(pL);
        torso.add(wLower); parts.wings.push({ grp: wLower, side: s, phase: 0.6 });
      });
      // Twin curved razor claws
      [parts.lArm, parts.rArm].forEach((armGrp) => {
        [-0.12, 0, 0.12].forEach((cx) => {
          const claw = new THREE.Mesh(new THREE.ConeGeometry(0.065, 1.02, 4), glowCyan);
          claw.rotation.x = Math.PI * 0.55;
          claw.position.set(cx, -0.98, 0.38);
          armGrp.add(claw);
        });
      });
    } else if (who === 'tank') {
      // SHADOW BEAR TANK: Massive hunched obsidian grizzly with glowing violet claws, eyes & armored shoulders!
      rig.scale.setScalar(1.42);
      const glowFur = new THREE.MeshBasicMaterial({ color: 0xa855f7 });
      chest.scale.set(1.38, 1.18, 1.38);
      const hump = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.44, 0.80), obsidian);
      hump.position.set(0, 1.02, -0.06); torso.add(hump);
      const snout = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.34, 0.56), darkArmor);
      snout.position.set(0, 0.24, 0.46); head.add(snout);
      const bearHead = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.64, 0.72), obsidian);
      bearHead.position.y = 0.32; head.add(bearHead);
      [-1, 1].forEach((s) => {
        const ear = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.22, 0.14), darkArmor);
        ear.position.set(s * 0.32, 0.68, -0.02); head.add(ear);
        const eye = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.07, 0.05), glowFur);
        eye.position.set(s * 0.18, 0.36, 0.38); head.add(eye);
      });
      [parts.lArm, parts.rArm].forEach((armGrp) => {
        armGrp.scale.set(1.22, 1.08, 1.22);
        [-0.12, 0, 0.12].forEach((cx) => {
          const claw = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.56, 4), glowFur);
          claw.rotation.x = Math.PI * 0.55; claw.position.set(cx, -0.96, 0.30); armGrp.add(claw);
        });
      });
      footRing.material.color.setHex(0x9333ea);
    } else if (who === 'mage') {
      // SHADOW MAGE: Hooded dark robe + glowing cyan-violet floating orb staff (shoots blockable fireballs!)
      const mageGlow = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
      const robe = new THREE.Mesh(new THREE.ConeGeometry(0.78, 1.56, 6), obsidian);
      robe.position.y = -0.30; torso.add(robe);
      const hood = new THREE.Mesh(new THREE.ConeGeometry(0.56, 0.92, 6), darkArmor);
      hood.position.set(0, 0.44, -0.05); hood.rotation.x = -0.15; head.add(hood);
      [-1, 1].forEach((s) => {
        const eye = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.07, 0.05), mageGlow);
        eye.position.set(s * 0.14, 0.30, 0.30); head.add(eye);
      });
      const staff = new THREE.Group();
      staff.add(new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 2.35, 6), darkArmor));
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), mageGlow);
      orb.position.y = 1.28; staff.add(orb);
      staff.position.set(0.10, -0.42, 0.32);
      parts.rArm.add(staff);
      footRing.material.color.setHex(0x38bdf8);
    } else if (who === 'healer') {
      // SHADOW HEALER: Floating emerald-cyan support mage spirit following Jin-Woo & healing HP/s!
      const healGlow = new THREE.MeshBasicMaterial({ color: 0x4ade80 });
      const mantle = new THREE.Mesh(new THREE.ConeGeometry(0.72, 1.48, 6), obsidian);
      mantle.position.y = -0.26; torso.add(mantle);
      const halo = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.055, 8, 20), healGlow);
      halo.position.set(0, 0.95, -0.05); halo.rotation.x = Math.PI / 2; head.add(halo);
      [-1, 1].forEach((s) => {
        const eye = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.07, 0.05), healGlow);
        eye.position.set(s * 0.14, 0.30, 0.30); head.add(eye);
      });
      const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.24), healGlow);
      orb.position.set(0, -0.60, 0.38); parts.rArm.add(orb);
      footRing.material.color.setHex(0x4ade80);
    } else {
      // ARMORED SHADOW KNIGHT: Horned Helm + Kite Shield + Violet Greatsword!
      const chestV = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.10, 0.52), glowViolet);
      chestV.position.set(0, 0.62, 0); torso.add(chestV);
      const helm = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.64, 0.62), obsidian);
      helm.position.y = 0.32; head.add(helm);
      [-1, 1].forEach((s) => {
        const horn = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.54, 4), darkArmor);
        horn.position.set(s * 0.32, 0.66, 0); horn.rotation.z = -s * 0.45; head.add(horn);
        const eye = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.06, 0.05), glowCyan);
        eye.position.set(s * 0.15, 0.34, 0.32); head.add(eye);
      });
      // Shadow kite shield on left arm
      const shield = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.24, 0.88), darkArmor);
      shield.position.set(-0.30, -0.58, 0.18); parts.lArm.add(shield);
      const sTrim = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.90, 0.10), glowViolet);
      sTrim.position.set(-0.30, -0.58, 0.18); parts.lArm.add(sTrim);
      // Violet greatsword on right arm
      const sw = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.35, 0.08), glowViolet);
      sw.rotation.x = Math.PI * 0.46; sw.position.set(0, -0.92, 0.56);
      parts.rArm.add(sw);
    }

    return { grp, parts };
  }

  // --- SUNG JIN-WOO [F]: SUMMON NAMED SHADOW COMMANDERS (IGRIS & BERU!) ---
  summonNamedShadow(attacker, target, step) {
    window.AnimeArena.sound.play('arise');
    this.spawnRingWave(attacker.pos.clone().add(new THREE.Vector3(0, 0.25, 0)), 0x7c3aed, 18, 0.85);
    this.game.addShake(0.65);

    const spawnOne = (who, sideOffset) => {
      const built = this.buildShadowSoldierMesh(who);
      const grp = built.grp;
      const sx = attacker.pos.x + Math.sin(attacker.yaw + sideOffset) * 4.4;
      const sz = attacker.pos.z + Math.cos(attacker.yaw + sideOffset) * 4.4;
      grp.position.set(sx, -2.4, sz); // rises smoothly out of the shadow portal!
      this.scene.add(grp);
      const fxCol = who === 'igris' ? '#dc2626' : (who === 'beru' ? '#38bdf8' : '#a855f7');
      this.spawnRingWave(new THREE.Vector3(sx, 0.16, sz), who === 'igris' ? 0xdc2626 : 0x38bdf8, 6.5, 0.65);
      this.spawnBurst(new THREE.Vector3(sx, 1.5, sz), fxCol, 22);

      this.summons.push({
        mesh: grp,
        who,
        parts: built.parts,
        spawnRise: 1.0,
        swingTimer: 0,
        owner: attacker,
        target,
        speed: who === 'beru' ? 23.5 : 19.5,
        damage: who === 'beru' ? 88 : 98,
        hitCooldown: 0,
        hitsLeft: 4,
        life: 14,
        color: fxCol
      });
    };

    const mod = step % 3;
    if (mod === 1) {
      this.game.showSkillBanner('"TRỖI DẬY!" — HUYẾT HỒNG KỴ SĨ IGRIS!', '#dc2626');
      spawnOne('igris', 0.4);
    } else if (mod === 2) {
      this.game.showSkillBanner('"TRỖI DẬY!" — KIẾN VƯƠNG BERU!', '#38bdf8');
      spawnOne('beru', -0.4);
    } else {
      this.game.showSkillBanner('"TRỖI DẬY!" — SONG TƯỚNG IGRIS & BERU!', '#a855f7');
      spawnOne('igris', -0.65);
      spawnOne('beru', 0.65);
    }
  }

  // --- GOKU: INSTANT KAMEHAMEHA / INSTANT 10x KAMEHAMEHA ---
  doInstantKamehameha(attacker, target, skill, dmgScale) {
    this.spawnBurst(attacker.pos.clone().add(new THREE.Vector3(0, 1.6, 0)), skill.color, 20);
    if (target && target.hp > 0) {
      // Teleport directly in front of opponent at point-blank range!
      const fx = target.pos.x + Math.sin(target.yaw) * 5.2;
      const fz = target.pos.z + Math.cos(target.yaw) * 5.2;
      attacker.pos.set(fx, target.pos.y, fz);
      attacker.yaw = Math.atan2(target.pos.x - attacker.pos.x, target.pos.z - attacker.pos.z);
    }
    this.spawnBurst(attacker.pos.clone().add(new THREE.Vector3(0, 1.6, 0)), skill.color, 24);
    const fwd = new THREE.Vector3(Math.sin(attacker.yaw), 0, Math.cos(attacker.yaw)).normalize();
    attacker.anim = 'cast_beam';
    attacker.animTimer = 0.85;
    window.AnimeArena.sound.play('beam');
    this.spawnBeam(attacker, target, fwd, skill.color, 0xffffff, skill.range, 1.65, skill.damage * dmgScale, 0.88);
    this.game.addShake(0.6);
  }

  // --- GOKU: METEOR COMBINATION / RAPID MOVEMENT ASSAULT ---
  doMeteorCombination(attacker, target, skill, dmgScale) {
    if (target && target.hp > 0) {
      const bx = target.pos.x - Math.sin(target.yaw) * 2.8;
      const bz = target.pos.z - Math.cos(target.yaw) * 2.8;
      attacker.pos.set(bx, target.pos.y, bz);
      attacker.yaw = Math.atan2(target.pos.x - attacker.pos.x, target.pos.z - attacker.pos.z);
    }
    const fwd = new THREE.Vector3(Math.sin(attacker.yaw), 0, Math.cos(attacker.yaw)).normalize();
    attacker.anim = 'attack';
    attacker.animTimer = 0.72;
    for (let i = 0; i < 4; i++) {
      setTimeout(() => {
        if (attacker.hp <= 0) return;
        const isFinalBlast = i === 3;
        window.AnimeArena.sound.play(isFinalBlast ? 'explosion' : 'hit');
        this.spawnBurst(attacker.pos.clone().add(new THREE.Vector3(fwd.x * 2, 1.6, fwd.z * 2)), skill.color, isFinalBlast ? 26 : 12);
        if (target && target.hp > 0 && attacker.pos.distanceTo(target.pos) < 8.5) {
          const kb = fwd.clone().multiplyScalar(isFinalBlast ? 24 : 5).setY(isFinalBlast ? 9 : 2);
          this.applyDamage(attacker, target, (skill.damage / 4) * dmgScale, kb, isFinalBlast ? 0.6 : 0.2, isFinalBlast);
        }
      }, i * 110);
    }
  }

  // --- NARUTO KCM2: KURAMA AVATAR (GOLDEN CHAKRA NINE-TAILS HEAD LUNGE!) ---
  spawnKuramaAvatar(attacker, target, fwd, skill, dmgScale) {
    const fox = new THREE.Group();
    const chakraGold = new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.65 });
    const headMesh = new THREE.Mesh(new THREE.ConeGeometry(2.6, 5.2, 6), chakraGold);
    headMesh.rotation.x = Math.PI / 2;
    fox.add(headMesh);
    [-1.4, 1.4].forEach((ex) => {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.75, 2.8, 4), chakraGold);
      ear.position.set(ex, 1.9, -1.2);
      ear.rotation.z = ex < 0 ? 0.35 : -0.35;
      fox.add(ear);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 8), new THREE.MeshBasicMaterial({ color: 0xef4444 }));
      eye.position.set(ex * 0.55, 0.5, 0.8);
      fox.add(eye);
    });
    fox.position.copy(attacker.pos).add(new THREE.Vector3(fwd.x * 2.5, 2.4, fwd.z * 2.5));
    fox.rotation.y = attacker.yaw;
    this.scene.add(fox);

    this.projectiles.push({
      mesh: fox,
      owner: attacker,
      target,
      vel: fwd.clone().multiplyScalar(36),
      homing: 2.6,
      radius: 3.6,
      damage: skill.damage * dmgScale,
      color: '#facc15',
      life: 1.7,
      kbForce: 26,
      giantExplosion: 10
    });
  }

  // --- GILGAMESH: ENKIDU CHAINS OF HEAVEN (GOLDEN BINDING COILS!) ---
  doEnkiduBind(attacker, target, skill, dmgScale) {
    attacker.anim = 'skill';
    attacker.animTimer = 0.65;
    const center = target ? target.pos.clone() : attacker.pos.clone().add(new THREE.Vector3(Math.sin(attacker.yaw) * 14, 0, Math.cos(attacker.yaw) * 14));

    // Visual Golden Chains wrapping around target!
    const chainGrp = new THREE.Group();
    chainGrp.position.copy(center).add(new THREE.Vector3(0, 1.5, 0));
    const goldMat = new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.92 });
    for (let i = 0; i < 4; i++) {
      const coil = new THREE.Mesh(new THREE.TorusGeometry(1.55, 0.12, 8, 22), goldMat);
      coil.rotation.set(i * 0.65, i * 0.8, i * 0.5);
      chainGrp.add(coil);
    }
    this.scene.add(chainGrp);
    this.effects.push({
      mesh: chainGrp,
      life: 1.6,
      maxLife: 1.6,
      update: (e, dt) => {
        if (target) chainGrp.position.copy(target.pos).add(new THREE.Vector3(0, 1.4, 0));
        chainGrp.rotation.y += dt * 3.5;
      }
    });

    if (target && target.hp > 0 && attacker.pos.distanceTo(target.pos) <= skill.range) {
      const pull = new THREE.Vector3().subVectors(attacker.pos, target.pos).setY(0);
      if (pull.length() > 5) {
        pull.normalize();
        target.vel.x = pull.x * 18;
        target.vel.z = pull.z * 18;
      }
      this.applyDamage(attacker, target, skill.damage * dmgScale, new THREE.Vector3(0, 2, 0), 1.6, true);
      this.game.spawnDamagePopup(target.pos, '⛓️ BỊ TRÓI ENKIDU!', '#fde047');
    }
  }

  // --- GILGAMESH: SHA NAQBA IMURU (CLAIRVOYANCE EVASION + +35% DAMAGE BUFF!) ---
  doShaNaqbaImuru(attacker, target, skill, dmgScale) {
    attacker.invulnerable = 3.5;
    attacker.buffTimer = 8.0;
    this.spawnRingWave(attacker.pos.clone().add(new THREE.Vector3(0, 0.2, 0)), 0xfde047, 14, 0.7);
    this.game.spawnDamagePopup(attacker.pos, '👁️ THẤU THỊ +35% ATK!', '#fde047');

    // Golden target halo over opponent showing clairvoyant prediction
    if (target && target.hp > 0) {
      const mark = new THREE.Mesh(
        new THREE.RingGeometry(1.4, 1.7, 24),
        new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.9, side: THREE.DoubleSide })
      );
      mark.rotation.x = -Math.PI / 2;
      this.scene.add(mark);
      this.effects.push({
        mesh: mark,
        life: 4.5,
        maxLife: 4.5,
        update: (e, dt) => {
          mark.position.set(target.pos.x, target.pos.y + 0.14, target.pos.z);
          mark.rotation.z += dt * 4;
        }
      });
      if (attacker.pos.distanceTo(target.pos) <= 14) {
        const push = new THREE.Vector3().subVectors(target.pos, attacker.pos).setY(0).normalize();
        this.applyDamage(attacker, target, skill.damage * dmgScale, push.multiplyScalar(16).setY(5), 0.4, false);
      }
    }
  }

  // =========================================================================
  // SOLO LEVELING SUNG JIN-WOO HIGH-CONTRAST CACHED TEXTURES & PORTAL HELPERS
  // =========================================================================

  // Cached 512/1024px Razor-Sharp Gothic Solo Leveling Shadow Monarch Magic Circle
  getSjRuneCircleTexture(theme = 'violet', size = 512) {
    this._sjRuneCache = this._sjRuneCache || {};
    const key = `${theme}_${size}`;
    if (this._sjRuneCache[key]) return this._sjRuneCache[key];

    const c = document.createElement('canvas');
    c.width = size; c.height = size;
    const ctx = c.getContext('2d');
    const cx = size * 0.5, cy = size * 0.5;
    const s = size / 512;
    ctx.clearRect(0, 0, size, size);

    const palettes = {
      violet: {
        core: 'rgba(10, 4, 24, 0.94)',
        mid: 'rgba(76, 29, 149, 0.62)',
        edge: 'rgba(147, 51, 234, 0.22)',
        primary: '#a855f7',
        hot: '#f5d0fe',
        accent: '#38bdf8'
      },
      cyan: {
        core: 'rgba(4, 14, 30, 0.92)',
        mid: 'rgba(14, 116, 144, 0.58)',
        edge: 'rgba(56, 189, 248, 0.24)',
        primary: '#38bdf8',
        hot: '#e0f2fe',
        accent: '#a855f7'
      },
      crimson: {
        core: 'rgba(22, 3, 10, 0.94)',
        mid: 'rgba(153, 27, 27, 0.62)',
        edge: 'rgba(225, 29, 72, 0.26)',
        primary: '#e11d48',
        hot: '#ffe4e6',
        accent: '#a855f7'
      }
    };
    const pal = palettes[theme] || palettes.violet;

    // Dark Abyssal Void Core fading to glowing arcane edge
    const g = ctx.createRadialGradient(cx, cy, 12 * s, cx, cy, 248 * s);
    g.addColorStop(0.0, pal.core);
    g.addColorStop(0.56, pal.mid);
    g.addColorStop(0.84, pal.edge);
    g.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(cx, cy, 248 * s, 0, Math.PI * 2); ctx.fill();

    // Nested Gothic Runic Concentric Rings
    const rings = [
      [240, 5.5, pal.primary],
      [226, 2.6, pal.hot],
      [188, 4.5, pal.accent],
      [176, 2.2, pal.hot],
      [122, 3.8, pal.primary],
      [66, 3.0, pal.hot]
    ];
    for (let i = 0; i < rings.length; i++) {
      const [rad, lw, col] = rings[i];
      ctx.strokeStyle = col;
      ctx.lineWidth = lw * s;
      ctx.beginPath(); ctx.arc(cx, cy, rad * s, 0, Math.PI * 2); ctx.stroke();
    }

    // Hexagonal Arcane Sigil (Twin Interlocking Gothic Triangles + Outer Hexagon)
    const drawPoly = (sides, rad, rot, col, lw) => {
      ctx.strokeStyle = col;
      ctx.lineWidth = lw * s;
      ctx.beginPath();
      for (let i = 0; i <= sides; i++) {
        const a = rot + (i / sides) * Math.PI * 2;
        const x = cx + Math.cos(a) * rad * s;
        const y = cy + Math.sin(a) * rad * s;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.stroke();
    };
    drawPoly(6, 176, 0, pal.primary, 3.2);
    drawPoly(3, 174, -Math.PI / 2, pal.hot, 3.8);
    drawPoly(3, 174, Math.PI / 2, pal.accent, 3.4);
    drawPoly(6, 120, Math.PI / 6, pal.hot, 2.4);

    // 24 Sharp Gothic Arcane Rune Glyphs & Diamond Ticks in the Outer Ring Band
    ctx.save();
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const rMid = 207 * s;
      ctx.save();
      ctx.translate(cx + Math.cos(a) * rMid, cy + Math.sin(a) * rMid);
      ctx.rotate(a + Math.PI / 2);
      ctx.strokeStyle = i % 2 === 0 ? pal.hot : pal.primary;
      ctx.fillStyle = i % 3 === 0 ? pal.accent : pal.hot;
      ctx.lineWidth = 2.4 * s;
      if (i % 2 === 0) {
        ctx.beginPath();
        ctx.moveTo(0, -13 * s);
        ctx.lineTo(6 * s, 0);
        ctx.lineTo(0, 13 * s);
        ctx.lineTo(-6 * s, 0);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.moveTo(-6 * s, -11 * s);
        ctx.lineTo(0, -4 * s);
        ctx.lineTo(6 * s, -11 * s);
        ctx.moveTo(0, -11 * s);
        ctx.lineTo(0, 12 * s);
        ctx.moveTo(-5 * s, 5 * s);
        ctx.lineTo(5 * s, 5 * s);
        ctx.stroke();
      }
      ctx.restore();
    }
    ctx.restore();

    // 6 Luminous Cardinal Node Orbs at Hexagram Vertices
    for (let k = 0; k < 6; k++) {
      const a = -Math.PI / 2 + (k / 6) * Math.PI * 2;
      const nx = cx + Math.cos(a) * 176 * s;
      const ny = cy + Math.sin(a) * 176 * s;
      ctx.fillStyle = pal.hot;
      ctx.beginPath(); ctx.arc(nx, ny, 7.5 * s, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = pal.primary;
      ctx.lineWidth = 3 * s;
      ctx.stroke();
    }

    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    this._sjRuneCache[key] = tex;
    return tex;
  }

  // Cached 512x128 Razor Crescent Energy Blade Texture (White-Hot Edge + Vibrant Aura + Pitch-Black Shadow Ink Streak!)
  getSjSlashBladeTexture(coreHex = '#f5d0fe', edgeHex = '#9333ea') {
    this._sjBladeTexCache = this._sjBladeTexCache || {};
    const key = `${coreHex}_${edgeHex}`;
    if (this._sjBladeTexCache[key]) return this._sjBladeTexCache[key];

    const c = document.createElement('canvas');
    c.width = 512; c.height = 128;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 512, 128);

    const coreCol = new THREE.Color(coreHex);
    const edgeCol = new THREE.Color(edgeHex);
    const img = ctx.createImageData(512, 128);
    const d = img.data;
    for (let y = 0; y < 128; y++) {
      const v = y / 127; // 0 = trailing outer shadow ink, 1 = razor white-hot cutting edge
      const hotPeak = Math.exp(-Math.pow((v - 0.88) / 0.08, 2));
      const midAura = Math.exp(-Math.pow((v - 0.56) / 0.24, 2));
      const inkStreak = Math.exp(-Math.pow((v - 0.22) / 0.14, 2));
      for (let x = 0; x < 512; x++) {
        const u = x / 511;
        const arcEnv = Math.pow(Math.sin(u * Math.PI), 0.50);
        const speedLine = 0.78 + 0.22 * Math.sin(u * 48 + v * 18) * Math.cos(u * 23 - v * 11);
        const alpha = Math.min(1, (hotPeak * 1.15 + midAura * 0.92 + inkStreak * 0.58) * arcEnv * speedLine);
        const r = Math.min(1, edgeCol.r * midAura * 1.05 + coreCol.r * hotPeak * 1.35 + 0.05 * inkStreak);
        const g = Math.min(1, edgeCol.g * midAura * 1.05 + coreCol.g * hotPeak * 1.35 + 0.01 * inkStreak);
        const b = Math.min(1, edgeCol.b * midAura * 1.05 + coreCol.b * hotPeak * 1.35 + 0.12 * inkStreak);
        const idx = (y * 512 + x) * 4;
        d[idx] = Math.round(r * 255);
        d[idx + 1] = Math.round(g * 255);
        d[idx + 2] = Math.round(b * 255);
        d[idx + 3] = Math.round(alpha * 255);
      }
    }
    ctx.putImageData(img, 0, 0);

    // Razor-sharp white-hot anime leading cutting seam
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.96)';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(18, 114);
    ctx.quadraticCurveTo(256, 106, 494, 114);
    ctx.stroke();

    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    this._sjBladeTexCache[key] = tex;
    return tex;
  }

  // Cached 512x512 Swirling Black-Hole Accretion Disc Texture for Endless Eclipse!
  getSjEclipseAccretionTexture() {
    if (this._sjEclipseTex) return this._sjEclipseTex;
    const c = document.createElement('canvas');
    c.width = 512; c.height = 512;
    const ctx = c.getContext('2d');
    const cx = 256, cy = 256;
    ctx.clearRect(0, 0, 512, 512);

    // Blazing photon ring + swirling royal-violet / cyan accretion field
    const g = ctx.createRadialGradient(cx, cy, 42, cx, cy, 248);
    g.addColorStop(0.0, 'rgba(0, 0, 0, 0)');
    g.addColorStop(0.22, 'rgba(6, 2, 16, 0.96)');
    g.addColorStop(0.32, 'rgba(245, 224, 255, 1.0)');
    g.addColorStop(0.42, 'rgba(168, 85, 247, 0.92)');
    g.addColorStop(0.62, 'rgba(91, 33, 182, 0.65)');
    g.addColorStop(0.82, 'rgba(56, 189, 248, 0.34)');
    g.addColorStop(1.0, 'rgba(15, 5, 34, 0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(cx, cy, 248, 0, Math.PI * 2); ctx.fill();

    // Spiral plasma vortex arms
    ctx.save();
    ctx.translate(cx, cy);
    for (let arm = 0; arm < 10; arm++) {
      const baseA = (arm / 10) * Math.PI * 2;
      ctx.strokeStyle = arm % 3 === 0 ? 'rgba(245, 208, 254, 0.85)' : (arm % 3 === 1 ? 'rgba(168, 85, 247, 0.78)' : 'rgba(56, 189, 248, 0.68)');
      ctx.lineWidth = (arm % 2 === 0 ? 5.5 : 3.2);
      ctx.beginPath();
      for (let t = 0; t <= 28; t++) {
        const f = t / 28;
        const r = 74 + f * 165;
        const a = baseA + f * 2.55;
        const x = Math.cos(a) * r;
        const y = Math.sin(a) * r;
        if (t === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.restore();

    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    this._sjEclipseTex = tex;
    return tex;
  }

  // Helper: Glowing Rotating Runic Shadow Portal + Rising Shadow-Flame Veil + Pooled Dust/Sparks!
  spawnSjShadowPortal(pos, radius = 3.8, colorHex = 0x9333ea, duration = 1.25, theme = 'violet') {
    const portalGrp = new THREE.Group();
    portalGrp.position.set(pos.x, Math.max(0.14, (pos.y || 0) + 0.14), pos.z);

    const runeMat = new THREE.MeshBasicMaterial({
      map: this.getSjRuneCircleTexture(theme, 512),
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false
    });
    const runeDisc = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2.1, radius * 2.1), runeMat);
    runeDisc.rotation.x = -Math.PI / 2;

    const voidMat = new THREE.MeshBasicMaterial({
      color: 0x070212,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const voidDisk = new THREE.Mesh(new THREE.CircleGeometry(radius * 0.78, 28), voidMat);
    voidDisk.rotation.x = -Math.PI / 2;
    voidDisk.position.y = -0.02;

    // Rising vertical shadow-flame veil
    const veilMat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.56,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false
    });
    const veil = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.62, radius * 0.95, radius * 2.2, 16, 1, true), veilMat);
    veil.position.y = radius * 1.05;

    const darkVeilMat = new THREE.MeshBasicMaterial({
      color: 0x090218,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const darkVeil = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.45, radius * 0.82, radius * 1.85, 14, 1, true), darkVeilMat);
    darkVeil.position.y = radius * 0.92;

    portalGrp.add(voidDisk, runeDisc, darkVeil, veil);
    this.scene.add(portalGrp);

    if (this.vfxPool) {
      const colStr = '#' + new THREE.Color(colorHex).getHexString();
      this.vfxPool.spawnShockwaveRing(portalGrp.position, colorHex, radius * 2.2, 0.48);
      this.vfxPool.spawnDustBurst(portalGrp.position, 8, { spread: radius * 0.55, speed: 7.5, colorHex: 0x4c1d95, scale: 0.9, duration: 0.55 });
      this.vfxPool.spawnRadialSparks(portalGrp.position.clone().add(new THREE.Vector3(0, 1.2, 0)), colStr, 14, 1.05);
    }

    this.effects.push({
      mesh: portalGrp,
      life: duration,
      maxLife: duration,
      update: (e, dt) => {
        const p = 1 - e.life / e.maxLife;
        const pop = p < 0.14 ? (p / 0.14) : (p > 0.75 ? Math.max(0.02, (1 - p) / 0.25) : 1.0);
        runeDisc.rotation.z += dt * 3.2;
        veil.rotation.y -= dt * 4.5;
        darkVeil.rotation.y += dt * 3.0;
        portalGrp.scale.set(pop, 0.65 + pop * 0.45, pop);
        const fade = p > 0.72 ? Math.max(0, (1 - p) / 0.28) : 1.0;
        runeMat.opacity = 0.96 * fade;
        voidMat.opacity = 0.92 * fade;
        veilMat.opacity = 0.56 * fade;
        darkVeilMat.opacity = 0.62 * fade;
      }
    });
    return portalGrp;
  }

  // Helper: Forged Sculpted Shadow Dagger (Obsidian Blade + Blazing Edge + Winged Crossguard + Energy Trail)
  buildSjForgedShadowDagger(accentHex = 0x38bdf8) {
    const dag = new THREE.Group();
    const obsMat = new THREE.MeshStandardMaterial({
      color: 0x0b0718,
      emissive: accentHex,
      emissiveIntensity: 0.45,
      metalness: 0.82,
      roughness: 0.18
    });
    const edgeMat = new THREE.MeshBasicMaterial({ color: 0xf5f0ff, toneMapped: false });
    const auraMat = new THREE.MeshBasicMaterial({
      color: accentHex,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false
    });

    const bladeCore = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.06, 2.05), obsMat);
    bladeCore.position.z = 0.35;
    const bladeEdge = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.025, 2.0), edgeMat);
    bladeEdge.position.z = 0.38;
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.82, 4), edgeMat);
    tip.rotation.x = Math.PI / 2;
    tip.position.z = 1.78;
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.12, 0.14), obsMat);
    guard.position.z = -0.68;
    const jewel = new THREE.Mesh(new THREE.OctahedronGeometry(0.12, 0), new THREE.MeshBasicMaterial({ color: accentHex, toneMapped: false }));
    jewel.position.z = -0.68;
    const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.05, 0.62, 6), obsMat);
    hilt.rotation.x = Math.PI / 2;
    hilt.position.z = -1.04;

    // Crossed glowing plasma sheath/wake planes trailing behind the dagger
    const trailGeo = new THREE.PlaneGeometry(0.72, 3.2);
    const trailH = new THREE.Mesh(trailGeo, auraMat);
    trailH.rotation.x = Math.PI / 2;
    trailH.position.z = -1.2;
    const trailV = new THREE.Mesh(trailGeo, auraMat);
    trailV.rotation.x = Math.PI / 2;
    trailV.rotation.y = Math.PI / 2;
    trailV.position.z = -1.2;

    dag.add(bladeCore, bladeEdge, tip, guard, jewel, hilt, trailH, trailV);
    return dag;
  }

  // --- SUNG JIN-WOO ULTIMATE: ARISE! SHADOW ARMY (Gothic Monarch Magic Circle + Twin Igris/Beru Sky Pillars!) ---
  spawnShadowArmy(attacker, target, totalDamage) {
    // Huge Expanding Gothic Shadow Monarch Magic Circle on the arena floor!
    const ariseGrp = new THREE.Group();
    ariseGrp.position.set(attacker.pos.x, 0.15, attacker.pos.z);

    const floorSealMat = new THREE.MeshBasicMaterial({
      map: this.getSjRuneCircleTexture('violet', 1024),
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false
    });
    const floorSeal = new THREE.Mesh(new THREE.PlaneGeometry(24, 24), floorSealMat);
    floorSeal.rotation.x = -Math.PI / 2;

    const counterSealMat = new THREE.MeshBasicMaterial({
      map: this.getSjRuneCircleTexture('cyan', 512),
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false
    });
    const counterSeal = new THREE.Mesh(new THREE.PlaneGeometry(27, 27), counterSealMat);
    counterSeal.rotation.x = -Math.PI / 2;
    counterSeal.position.y = 0.04;

    // Central Blazing Violet Monarch Sky-Pillar
    const mainPillarMat = new THREE.MeshBasicMaterial({
      color: 0x7e22ce,
      transparent: true,
      opacity: 0.58,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false
    });
    const mainPillar = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 3.2, 38, 16, 1, true), mainPillarMat);
    mainPillar.position.y = 19;

    ariseGrp.add(floorSeal, counterSeal, mainPillar);
    this.scene.add(ariseGrp);
    this.effects.push({
      mesh: ariseGrp,
      life: 1.75,
      maxLife: 1.75,
      update: (e, dt) => {
        const p = 1 - e.life / e.maxLife;
        const sc = p < 0.18 ? (0.3 + (p / 0.18) * 0.75) : (1.05 + p * 0.14);
        const fade = p > 0.72 ? Math.max(0, (1 - p) / 0.28) : 1.0;
        floorSeal.rotation.z += dt * 1.8;
        counterSeal.rotation.z -= dt * 2.6;
        floorSeal.scale.setScalar(sc);
        counterSeal.scale.setScalar(sc);
        mainPillar.scale.set(1 + p * 0.7, 1, 1 + p * 0.7);
        floorSealMat.opacity = 0.96 * fade;
        counterSealMat.opacity = 0.72 * fade;
        mainPillarMat.opacity = 0.58 * (1 - p);
      }
    });

    if (this.vfxPool) {
      this.vfxPool.spawnShockwaveRing(attacker.pos.clone().add(new THREE.Vector3(0, 0.2, 0)), 0x7e22ce, 24, 0.85);
      this.vfxPool.spawnShockwaveRing(attacker.pos.clone().add(new THREE.Vector3(0, 0.25, 0)), 0xc084fc, 16, 0.65);
      this.vfxPool.spawnDustBurst(attacker.pos, 16, { spread: 3.4, speed: 12, colorHex: 0x3b0764, scale: 1.25, duration: 0.72 });
    }
    this.game.addShake(0.95);

    const lineup = [
      { who: 'beru',   angle: -0.78, color: '#38bdf8', ring: 0x38bdf8, theme: 'cyan',    speed: 22.5 },
      { who: 'igris',  angle:  0.0,  color: '#dc2626', ring: 0xdc2626, theme: 'crimson', speed: 19.5 },
      { who: 'knight', angle:  0.78, color: '#a855f7', ring: 0x8b5cf6, theme: 'violet',  speed: 18.0 }
    ];
    lineup.forEach((entry, idx) => {
      const built = this.buildShadowSoldierMesh(entry.who);
      const knight = built.grp;
      const spawnX = attacker.pos.x + Math.sin(attacker.yaw + entry.angle) * 4.8;
      const spawnZ = attacker.pos.z + Math.cos(attacker.yaw + entry.angle) * 4.8;
      const spawnPos = new THREE.Vector3(spawnX, 0, spawnZ);
      knight.position.set(spawnX, -2.6, spawnZ);
      this.scene.add(knight);

      // Ornate Gothic Shadow Portal + Towering Twin Crimson (Igris) & Cyan (Beru) Sky-Pillars + Lightning!
      this.spawnSjShadowPortal(spawnPos, entry.who === 'knight' ? 3.4 : 4.4, entry.ring, 1.45, entry.theme);
      if (entry.who === 'beru' || entry.who === 'igris') {
        this.spawnSkyLightning(spawnPos, entry.ring);
        const cmdPillarMat = new THREE.MeshBasicMaterial({
          color: entry.ring,
          transparent: true,
          opacity: 0.72,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
          toneMapped: false
        });
        const cmdPillar = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.85, 34, 14, 1, true), cmdPillarMat);
        cmdPillar.position.set(spawnX, 17, spawnZ);
        this.scene.add(cmdPillar);
        this.effects.push({
          mesh: cmdPillar,
          life: 0.85,
          maxLife: 0.85,
          update: (pe) => {
            const pr = pe.life / pe.maxLife;
            cmdPillar.scale.set(0.75 + (1 - pr) * 0.9, 1, 0.75 + (1 - pr) * 0.9);
            cmdPillarMat.opacity = pr * 0.72;
          }
        });
      }

      this.summons.push({
        mesh: knight,
        who: entry.who,
        parts: built.parts,
        spawnRise: 1.0,
        swingTimer: 0,
        owner: attacker,
        target,
        speed: entry.speed + idx * 0.4,
        damage: totalDamage / 3,
        hitCooldown: 0,
        hitsLeft: 2,
        life: 9.5,
        color: entry.color
      });
    });
  }

  // =========================================================================
  // ABA WIKI SUNG JIN-WOO FULL 7-STAGE SKILL HANDLERS
  // =========================================================================
  enforceSummonCap(maxCount = 22) {
    while (this.summons.length > maxCount) {
      const oldest = this.summons.shift();
      this.disposeObj(oldest.mesh);
    }
  }

  spawnSingleShadowSoldier(attacker, target, who, angleOffset, dist, opts = {}) {
    const built = this.buildShadowSoldierMesh(who);
    const grp = built.grp;
    const sx = attacker.pos.x + Math.sin(attacker.yaw + angleOffset) * dist;
    const sz = attacker.pos.z + Math.cos(attacker.yaw + angleOffset) * dist;
    grp.position.set(sx, -2.4, sz);
    this.scene.add(grp);
    const colMap = { igris: '#dc2626', beru: '#38bdf8', tank: '#9333ea', mage: '#38bdf8', healer: '#4ade80', knight: '#a855f7' };
    const hexMap = { igris: 0xdc2626, beru: 0x38bdf8, tank: 0x9333ea, mage: 0x38bdf8, healer: 0x4ade80, knight: 0x8b5cf6 };
    const fxCol = colMap[who] || '#a855f7';
    if (!opts.quiet) {
      this.spawnRingWave(new THREE.Vector3(sx, 0.16, sz), hexMap[who] || 0x8b5cf6, who === 'tank' ? 7.8 : 5.2, 0.55);
      this.spawnBurst(new THREE.Vector3(sx, 1.4, sz), fxCol, 12);
    }
    this.summons.push({
      mesh: grp,
      who,
      parts: built.parts,
      spawnRise: 1.0,
      swingTimer: 0,
      owner: attacker,
      target,
      speed: opts.speed || (who === 'beru' ? 25 : (who === 'tank' ? 22 : (who === 'healer' ? 18 : 17))),
      damage: opts.damage || 60,
      hitCooldown: 0,
      healTimer: 0.4,
      hitsLeft: opts.hitsLeft || (who === 'mage' ? 4 : (who === 'healer' ? 99 : 3)),
      life: opts.life || 11,
      color: fxCol,
      heavyKB: !!opts.heavyKB
    });
    this.enforceSummonCap(22);
  }

  // Cached procedural texture for Sung Jin-Woo's 3-layer Deep-Violet Spatial Rift Slash
  _getSpatialSlashTexture() {
    if (this._sjSpatialTex) return this._sjSpatialTex;
    const c = document.createElement('canvas');
    c.width = 256; c.height = 128;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 256, 128);
    const img = ctx.createImageData(256, 128);
    const d = img.data;
    for (let y = 0; y < 128; y++) {
      const v = y / 127; // 0 = inner trailing edge, 1 = outer razor cutting edge
      const coreBand = Math.exp(-Math.pow((v - 0.84) / 0.10, 2));
      const bodyBand = Math.pow(Math.sin(Math.min(1, v) * Math.PI), 0.65) * (0.25 + 0.75 * v);
      for (let x = 0; x < 256; x++) {
        const u = x / 255; // 0..1 across crescent arc tips
        const arcEnv = Math.pow(Math.sin(u * Math.PI), 0.58);
        // Subtle jagged spatial void streaks along arc
        const ripple = 0.82 + 0.18 * Math.sin(u * 38 + v * 14) * Math.cos(u * 21 - v * 9);
        const alpha = Math.min(1, (bodyBand * 0.84 + coreBand * 0.78) * arcEnv * ripple);
        const hot = Math.min(1, 0.62 + coreBand * 0.38);
        const idx = (y * 256 + x) * 4;
        d[idx] = Math.round(255 * hot);
        d[idx + 1] = Math.round(255 * (0.45 + coreBand * 0.55));
        d[idx + 2] = 255;
        d[idx + 3] = Math.round(alpha * 255);
      }
    }
    ctx.putImageData(img, 0, 0);
    // Paint crisp white-lavender razor edge & subtle void crack lines
    ctx.strokeStyle = 'rgba(233, 213, 255, 0.92)';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(14, 108);
    ctx.quadraticCurveTo(128, 100, 242, 108);
    ctx.stroke();
    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    this._sjSpatialTex = tex;
    return tex;
  }

  // Cached unit curved tapered crescent geometry for Jin-Woo's Spatial Slash (zero per-swing allocation)
  _getSpatialSlashGeometry() {
    if (this._sjSpatialGeo) return this._sjSpatialGeo;
    const segs = 24;
    const arcSpan = Math.PI * 0.96;
    const halfArc = arcSpan * 0.5;
    const positions = new Float32Array((segs + 1) * 2 * 3);
    const uvs = new Float32Array((segs + 1) * 2 * 2);
    const indices = [];
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const theta = -halfArc + t * arcSpan;
      const sinT = Math.sin(theta);
      const cosT = Math.cos(theta);
      const rOut = 1.0;
      const thickness = 0.035 + Math.pow(Math.sin(t * Math.PI), 0.78) * 0.46;
      const rIn = Math.max(0.28, rOut - thickness);
      const yCurve = Math.sin(t * Math.PI) * 0.06;

      const vIdx = i * 2;
      positions[vIdx * 3] = sinT * rIn;
      positions[vIdx * 3 + 1] = 0;
      positions[vIdx * 3 + 2] = cosT * rIn;
      uvs[vIdx * 2] = t;
      uvs[vIdx * 2 + 1] = 0;

      positions[(vIdx + 1) * 3] = sinT * rOut;
      positions[(vIdx + 1) * 3 + 1] = yCurve;
      positions[(vIdx + 1) * 3 + 2] = cosT * rOut;
      uvs[(vIdx + 1) * 2] = t;
      uvs[(vIdx + 1) * 2 + 1] = 1;

      if (i < segs) {
        const a = vIdx, b = vIdx + 1, c = vIdx + 2, d = vIdx + 3;
        indices.push(a, b, c, b, d, c);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    geo.userData._shared = true;
    this._sjSpatialGeo = geo;
    return geo;
  }

  // Spawn a Razor-Sharp 3-Layer Dimensional Spatial Rift Crescent tearing across full reach + floating crack shards!
  spawnSpatialRiftArc(origin, yaw, fwd, reach, opts = {}) {
    const slashGeo = this._getSpatialSlashGeometry();
    const formIdx = opts.formIdx || 0;
    const isFinisher = !!opts.isFinisher;
    const tiltZ = opts.tiltZ !== undefined ? opts.tiltZ : 0.45;
    const tiltX = opts.tiltX !== undefined ? opts.tiltX : 0.08;
    const mirror = opts.mirror ? -1 : 1;
    const baseWidth = opts.width || (isFinisher ? 5.8 : 4.5);
    const duration = opts.duration || (isFinisher ? 0.36 : 0.28);
    const edgeColorStr = opts.edgeColor || (formIdx >= 2 ? '#a855f7' : (formIdx === 1 ? '#9333ea' : '#7e22ce'));
    const coreColorStr = opts.coreColor || (formIdx >= 2 ? '#fdf4ff' : '#f5d0fe');
    const slashTex = this.getSjSlashBladeTexture(coreColorStr, edgeColorStr);

    const riftGrp = new THREE.Group();
    riftGrp.position.copy(origin);
    riftGrp.rotation.set(tiltX, yaw, tiltZ, 'YXZ');

    // Layer 1: High-Contrast Pitch-Black Obsidian Outer Tear Silhouette (#090214)
    const voidMat = new THREE.MeshBasicMaterial({
      color: 0x090214,
      transparent: true,
      opacity: 0.96,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const voidMesh = new THREE.Mesh(slashGeo, voidMat);
    voidMesh.scale.set(mirror * baseWidth * 1.15, 1.0, baseWidth * 0.76);
    voidMesh.position.y = -0.05;

    // Layer 2: Rich Saturated Electric Violet / Crimson / Cyan Plasma Blade Body
    const violetMat = new THREE.MeshBasicMaterial({
      map: slashTex,
      color: new THREE.Color(edgeColorStr).multiplyScalar(1.6),
      transparent: true,
      opacity: 0.98,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false
    });
    const violetMesh = new THREE.Mesh(slashGeo, violetMat);
    violetMesh.scale.set(mirror * baseWidth, 1.0, baseWidth * 0.66);

    // Layer 3: Blazing White-Hot Razor Leading Core Seam (catches UnrealBloomPass crisply!)
    const coreMat = new THREE.MeshBasicMaterial({
      map: slashTex,
      color: new THREE.Color(coreColorStr).multiplyScalar(1.85),
      transparent: true,
      opacity: 1.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false
    });
    const coreMesh = new THREE.Mesh(slashGeo, coreMat);
    coreMesh.scale.set(mirror * baseWidth * 0.94, 1.0, baseWidth * 0.54);
    coreMesh.position.set(0, 0.04, 0.30);

    riftGrp.add(voidMesh, violetMesh, coreMesh);
    this.scene.add(riftGrp);

    // Tear forward across the full ~12u extended spatial reach!
    const travelDist = Math.max(6.0, reach - 1.4);
    const startPos = origin.clone();
    this.effects.push({
      mesh: riftGrp,
      life: duration,
      maxLife: duration,
      update: (e, dt) => {
        const p = 1 - e.life / e.maxLife;
        const ease = 1 - Math.pow(1 - p, 2.35);
        riftGrp.position.copy(startPos).addScaledVector(fwd, travelDist * ease);
        const expand = 0.72 + ease * (isFinisher ? 0.68 : 0.52);
        riftGrp.scale.set(expand, 1.0, 0.85 + ease * 0.45);
        const fade = p < 0.2 ? 1.0 : Math.pow(1 - (p - 0.2) / 0.8, 1.35);
        voidMat.opacity = 0.96 * fade;
        violetMat.opacity = 0.98 * fade;
        coreMat.opacity = 1.0 * fade;
      }
    });

    // Floating Dark-Obsidian & Neon-Violet Dimensional Glass Shards lingering along the slash line!
    if (!this._sjShardGeo) {
      this._sjShardGeo = new THREE.OctahedronGeometry(0.24, 0);
      this._sjShardGeo.scale(0.24, 3.4, 0.20);
      this._sjShardGeo.userData._shared = true;
    }
    const shardCount = opts.shardCount || (isFinisher ? 10 : 7);
    const shardGrp = new THREE.Group();
    const shards = [];
    const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    const darkShardMat = new THREE.MeshBasicMaterial({
      color: 0x090214,
      transparent: true,
      opacity: 0.96,
      depthWrite: false
    });
    const glowShardMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(edgeColorStr).multiplyScalar(1.7),
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false
    });

    for (let i = 0; i < shardCount; i++) {
      const frac = (i + 0.5) / shardCount;
      const distOut = 2.0 + frac * (reach - 1.6);
      const lat = ((i % 2 === 0 ? 1 : -1) * (0.4 + Math.sin(frac * Math.PI) * 2.4)) * mirror;
      const vert = Math.sin(tiltZ) * lat * 0.65 + (Math.random() - 0.5) * 0.7;

      const pair = new THREE.Group();
      const sDark = new THREE.Mesh(this._sjShardGeo, darkShardMat);
      const sGlow = new THREE.Mesh(this._sjShardGeo, glowShardMat);
      sGlow.scale.set(1.55, 1.12, 1.55);
      pair.add(sGlow, sDark);
      pair.position.copy(origin)
        .addScaledVector(fwd, distOut)
        .addScaledVector(right, lat)
        .add(new THREE.Vector3(0, vert, 0));
      pair.rotation.set(
        (Math.random() - 0.5) * 1.4,
        yaw + (Math.random() - 0.5) * 1.2,
        tiltZ + (Math.random() - 0.5) * 0.8
      );
      const sc = (0.65 + Math.random() * 0.75) * (isFinisher ? 1.2 : 1.0);
      pair.scale.setScalar(sc);
      shardGrp.add(pair);
      shards.push({
        mesh: pair,
        basePos: pair.position.clone(),
        baseScale: sc,
        phase: Math.random() * Math.PI * 2
      });
    }
    this.scene.add(shardGrp);
    this.effects.push({
      mesh: shardGrp,
      life: 0.36,
      maxLife: 0.36,
      update: (e, dt) => {
        const p = 1 - e.life / e.maxLife;
        const shrink = p > 0.62 ? Math.max(0.02, 1 - (p - 0.62) / 0.38) : 1.0;
        darkShardMat.opacity = 0.96 * shrink;
        glowShardMat.opacity = 0.95 * shrink;
        for (let k = 0; k < shards.length; k++) {
          const sh = shards[k];
          sh.mesh.position.y = sh.basePos.y + Math.sin(p * 18 + sh.phase) * 0.12 + p * 0.45;
          sh.mesh.rotation.y += dt * 4.2;
          sh.mesh.scale.setScalar(sh.baseScale * shrink);
        }
      }
    });
  }

  // NEW SUNG JIN-WOO M1: +200% EXTENDED DEEP-VIOLET SPATIAL SLASH (4-HIT ALTERNATING RIFT COMBO!)
  doJinWooSpatialSlashM1(attacker, target, skill, fwd, dmgScale) {
    attacker.comboStep = ((attacker.comboStep || 0) % 4) + 1;
    const step = attacker.comboStep;
    const isFinisher = step === 4;
    const formIdx = attacker.formIndex || 0;

    attacker.anim = 'attack';
    attacker.animTimer = isFinisher ? 0.38 : 0.30;
    attacker.vel.x += fwd.x * (isFinisher ? 10.5 : 5.8);
    attacker.vel.z += fwd.z * (isFinisher ? 10.5 : 5.8);

    window.AnimeArena.sound.play(isFinisher ? 'arise' : 'slash');

    const reach = (skill.range || 12.2) + (isFinisher ? 1.8 : 0);
    const origin = attacker.pos.clone().add(new THREE.Vector3(fwd.x * 1.15, 1.85, fwd.z * 1.15));
    const trailCol = formIdx >= 2 ? '#c084fc' : (formIdx === 1 ? '#9333ea' : '#7e22ce');

    // Close-range dark-violet dagger ribbon trail around Jin-Woo's arms
    this.spawnLimbTrail(attacker, {
      comboStep: step,
      color: trailCol,
      radius: isFinisher ? 3.1 : 2.45,
      tiltZ: step === 1 ? 0.48 : (step === 2 ? -0.48 : (step === 3 ? 0.05 : 0.60)),
      mirror: step === 2,
      duration: 0.16,
      isFinisher
    });

    // 4-Hit Alternating Deep-Violet Spatial Rift Crescents tearing across full ~12u reach!
    if (step === 1) {
      // Hit 1: Right-to-left diagonal spatial rift crescent
      this.spawnSpatialRiftArc(origin, attacker.yaw, fwd, reach, {
        tiltZ: 0.50, tiltX: 0.08, mirror: false, width: 4.5, formIdx
      });
    } else if (step === 2) {
      // Hit 2: Left-to-right opposite diagonal spatial rift crescent
      this.spawnSpatialRiftArc(origin, attacker.yaw, fwd, reach, {
        tiltZ: -0.50, tiltX: 0.10, mirror: true, width: 4.6, formIdx
      });
    } else if (step === 3) {
      // Hit 3: Wide razor horizontal void slash tearing forward
      this.spawnSpatialRiftArc(origin, attacker.yaw, fwd, reach, {
        tiltZ: 0.04, tiltX: 0.05, mirror: false, width: 5.4, formIdx
      });
    } else {
      // Hit 4 (Finisher): MASSIVE CROSSED X-SHAPED DEEP-VIOLET DIMENSIONAL RIFT SLASH!
      this.spawnSpatialRiftArc(origin, attacker.yaw, fwd, reach, {
        tiltZ: 0.64, tiltX: 0.08, mirror: false, width: 5.8, duration: 0.36, isFinisher: true, formIdx, shardCount: 8
      });
      this.spawnSpatialRiftArc(origin, attacker.yaw, fwd, reach, {
        tiltZ: -0.64, tiltX: 0.08, mirror: true, width: 5.8, duration: 0.36, isFinisher: true, formIdx, shardCount: 6
      });
      this.triggerHeavyAttackGroundVFX(attacker, 0x7e22ce, 1.2);
      if (this.vfxPool) {
        this.vfxPool.spawnShockwaveRing(
          attacker.pos.clone().add(new THREE.Vector3(fwd.x * (reach * 0.55), 0.22, fwd.z * (reach * 0.55))),
          0x9333ea,
          10.5,
          0.42
        );
      }
    }

    // +200% Extended Spatial Hitbox Check (slices targets from ~12-13.5+ units away!)
    if (target && target.hp > 0) {
      const toTarget = new THREE.Vector3().subVectors(target.pos, attacker.pos);
      const horiz = new THREE.Vector3(toTarget.x, 0, toTarget.z);
      const dist = horiz.length();
      const verticalDelta = Math.abs(toTarget.y);
      const facingDot = dist > 0.01 ? horiz.clone().normalize().dot(fwd) : 1;

      if (dist <= reach + 1.5 && verticalDelta <= 6.5 && (dist < 3.0 || facingDot > 0.20)) {
        const dmg = (skill.damage || 58) * (isFinisher ? 1.48 : 1.0) * dmgScale;
        const kb = fwd.clone().multiplyScalar(isFinisher ? 20 : 7.5);
        kb.y = isFinisher ? 7.8 : 2.2;
        const impactPt = target.pos.clone().add(new THREE.Vector3(0, 1.85, 0));

        this.applyDamage(attacker, target, dmg, kb, isFinisher ? 0.42 : 0.16, isFinisher);

        // Signature Deep-Purple & White-Violet Spatial Impact Sparks + Flash Star!
        if (this.vfxPool) {
          this.vfxPool.spawnHitSparks(impactPt, fwd, '#7e22ce', isFinisher ? 16 : 12, isFinisher ? 1.3 : 1.05);
          this.vfxPool.spawnHitSparks(impactPt, fwd, '#e9d5ff', isFinisher ? 8 : 6, isFinisher ? 1.1 : 0.9);
          this.vfxPool.spawnImpactFlash(impactPt, 0xe9d5ff, isFinisher);
          if (isFinisher) {
            this.vfxPool.spawnShockwaveRing(impactPt, 0xc084fc, 7.2, 0.34, fwd);
          }
        }
        attacker.energy = Math.min(attacker.maxEnergy, attacker.energy + 10);
      }
    }
  }

  doSjSlashArc(pos, yaw, colorHex, scale = 1.0, tiltZ = 0.2) {
    if (this.vfxPool) {
      this.vfxPool.spawnRibbon(pos, yaw, colorHex, {
        radius: 2.15 * scale,
        tiltZ,
        tiltX: 0.12,
        duration: 0.16,
        spinRate: 4.8,
        hdrBoost: 1.7
      });
      return;
    }
    const arc = new THREE.Mesh(
      new THREE.TorusGeometry(2.1 * scale, 0.16 * scale, 6, 20, Math.PI * 1.15),
      new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.94, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })
    );
    arc.position.copy(pos);
    arc.rotation.set(Math.PI / 2 + 0.12, yaw - Math.PI * 0.55, tiltZ);
    this.scene.add(arc);
    this.effects.push({
      mesh: arc, life: 0.28, maxLife: 0.28,
      update: (e) => {
        const t = e.life / e.maxLife;
        arc.material.opacity = t * 0.94;
        arc.scale.setScalar(1 + (1 - t) * 0.38);
      }
    });
  }

  // 1. E Rank / Underdog: Dagger Slash
  doSjDaggerSlash(attacker, target, fwd, skill, dmgScale) {
    window.AnimeArena.sound.play('slash');
    attacker.anim = 'attack';
    attacker.animTimer = 0.36;
    attacker.pos.addScaledVector(fwd, 3.2);
    this.doSjSlashArc(attacker.pos.clone().add(new THREE.Vector3(fwd.x * 1.8, 1.5, fwd.z * 1.8)), attacker.yaw, new THREE.Color(skill.color || '#94a3b8').getHex(), 1.15, 0.35);
    this.spawnBurst(attacker.pos.clone().add(new THREE.Vector3(fwd.x * 2, 1.5, fwd.z * 2)), skill.color || '#cbd5e1', 12);
    if (target && target.hp > 0 && attacker.pos.distanceTo(target.pos) <= skill.range) {
      this.applyDamage(attacker, target, skill.damage * dmgScale, fwd.clone().multiplyScalar(10).setY(3), 0.38, false);
    }
  }

  // 2. E Rank / Underdog: Dodge Roll (i-frames!)
  doSjDodgeRoll(attacker, fwd, skill) {
    window.AnimeArena.sound.play('teleport');
    attacker.invulnerable = Math.max(attacker.invulnerable, 0.72);
    attacker.anim = 'dash';
    attacker.animTimer = 0.42;
    this.spawnAfterimage(attacker, 0x38bdf8);
    attacker.pos.addScaledVector(fwd, skill.range || 10.5);
    attacker.pos.x = Math.max(-52, Math.min(52, attacker.pos.x));
    attacker.pos.z = Math.max(-52, Math.min(52, attacker.pos.z));
    this.spawnRingWave(new THREE.Vector3(attacker.pos.x, 0.18, attacker.pos.z), 0x38bdf8, 5.5, 0.4);
    this.game.spawnDamagePopup(attacker.pos, 'DODGE ROLL (I-FRAME)!', '#38bdf8');
  }

  // 3. E Rank / Underdog: Weak Strike / Piercing Lunge (Guard Break dash stab)
  doSjWeakStrike(attacker, target, fwd, skill, dmgScale) {
    window.AnimeArena.sound.play('slash');
    attacker.anim = 'attack';
    attacker.animTimer = 0.44;
    this.spawnAfterimage(attacker, 0x60a5fa);
    this.spawnLimbTrail(attacker, { color: '#60a5fa', radius: 2.5, tiltZ: 0.18, duration: 0.15, isFinisher: true });
    attacker.pos.addScaledVector(fwd, Math.min(12, skill.range * 0.65));
    this.spawnRingWave(attacker.pos.clone().add(new THREE.Vector3(0, 1.4, 0)), 0x60a5fa, 6.2, 0.38);
    if (target && target.hp > 0 && attacker.pos.distanceTo(target.pos) <= 10.5) {
      const wasBlocking = target.blocking;
      target.blocking = false; // Guard Break!
      if (wasBlocking) this.game.spawnDamagePopup(target.pos, 'GUARD BREAK!', '#f87171');
      this.applyDamage(attacker, target, skill.damage * dmgScale, fwd.clone().multiplyScalar(18).setY(5), 0.62, true);
    }
  }

  // 4. E Rank: Hunter's Desperation
  doSjHuntersDesperation(attacker, target, fwd, skill, dmgScale) {
    window.AnimeArena.sound.play('heavy_hit');
    attacker.anim = 'skill';
    attacker.animTimer = 0.52;
    this.game.showSkillBanner("HUNTER'S DESPERATION!", '#f87171');
    this.spawnAfterimage(attacker, 0xf87171);
    if (target && target.hp > 0 && attacker.pos.distanceTo(target.pos) <= skill.range * 1.2) {
      const dir = new THREE.Vector3().subVectors(target.pos, attacker.pos).setY(0).normalize();
      attacker.pos.copy(target.pos).addScaledVector(dir, -2.6);
      attacker.yaw = Math.atan2(dir.x, dir.z);
    } else {
      attacker.pos.addScaledVector(fwd, 9.5);
    }
    this.doSjSlashArc(attacker.pos.clone().add(new THREE.Vector3(0, 1.5, 0)), attacker.yaw, 0xf87171, 1.45, -0.45);
    if (target && target.hp > 0 && attacker.pos.distanceTo(target.pos) <= 8.5) {
      target.blocking = false;
      this.applyDamage(attacker, target, skill.damage * dmgScale, fwd.clone().multiplyScalar(14).setY(8), 0.72, true);
      this.game.addShake(0.45);
    }
  }

  // 5. Underdog: Assassin's Step (teleport behind enemy & slam down)
  doSjAssassinsStep(attacker, target, skill, dmgScale) {
    window.AnimeArena.sound.play('teleport');
    attacker.anim = 'attack';
    attacker.animTimer = 0.5;
    this.spawnAfterimage(attacker, 0x6366f1);
    if (target && target.hp > 0 && attacker.pos.distanceTo(target.pos) <= skill.range) {
      const bx = target.pos.x - Math.sin(target.yaw) * 3.0;
      const bz = target.pos.z - Math.cos(target.yaw) * 3.0;
      attacker.pos.set(bx, target.pos.y, bz);
      attacker.yaw = Math.atan2(target.pos.x - attacker.pos.x, target.pos.z - attacker.pos.z);
      this.spawnRingWave(attacker.pos.clone().add(new THREE.Vector3(0, 0.25, 0)), 0x6366f1, 7.5, 0.45);
      this.doSjSlashArc(target.pos.clone().add(new THREE.Vector3(0, 1.6, 0)), attacker.yaw, 0x6366f1, 1.35, 0.8);
      this.applyDamage(attacker, target, skill.damage * dmgScale, new THREE.Vector3(0, -10, 0), 0.75, true);
      this.game.addShake(0.5);
    } else {
      const fwd = new THREE.Vector3(Math.sin(attacker.yaw), 0, Math.cos(attacker.yaw));
      attacker.pos.addScaledVector(fwd, 12);
    }
  }

  // 6. Ant Killer [1]: Ruler's Hand — Telekinetic Runic Obsidian Meteor with Counter-Rotating Energy Bands & Orbiting Shards!
  doSjRulersHand(attacker, target, fwd, skill, dmgScale) {
    window.AnimeArena.sound.play('arise');
    attacker.anim = 'skill';
    attacker.animTimer = 0.45;
    const origin = attacker.pos.clone().add(new THREE.Vector3(fwd.x * 2.0, 2.25, fwd.z * 2.0));

    // Glowing cyan-violet telekinetic rune ring orbiting launching hand
    const handRing = new THREE.Mesh(
      new THREE.PlaneGeometry(3.2, 3.2),
      new THREE.MeshBasicMaterial({
        map: this.getSjRuneCircleTexture('cyan', 512),
        transparent: true,
        opacity: 0.96,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false
      })
    );
    handRing.position.copy(origin);
    handRing.rotation.y = attacker.yaw;
    this.scene.add(handRing);
    this.effects.push({
      mesh: handRing,
      life: 0.42,
      maxLife: 0.42,
      update: (e, dt) => {
        const r = e.life / e.maxLife;
        handRing.rotation.z += dt * 9.5;
        handRing.scale.setScalar(0.75 + (1 - r) * 0.65);
        handRing.material.opacity = r * 0.96;
      }
    });

    // Sculpted Fractured Obsidian Meteor wrapped in 2 Counter-Rotating Telekinetic Bands + 5 Orbiting Sharp Shards!
    const meteorGrp = new THREE.Group();
    const obsMat = new THREE.MeshStandardMaterial({
      color: 0x0b0816,
      emissive: 0x3b0764,
      emissiveIntensity: 0.75,
      roughness: 0.42,
      metalness: 0.55,
      flatShading: true
    });
    const coreRock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.95, 0), obsMat);
    const fissureGlow = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.99, 0),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, wireframe: true, transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })
    );
    const bandA = new THREE.Mesh(
      new THREE.TorusGeometry(1.38, 0.085, 8, 24),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })
    );
    bandA.rotation.x = 0.75;
    const bandB = new THREE.Mesh(
      new THREE.TorusGeometry(1.56, 0.065, 8, 24),
      new THREE.MeshBasicMaterial({ color: 0xa855f7, transparent: true, opacity: 0.90, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })
    );
    bandB.rotation.set(-0.65, 0.9, 0.4);
    const shardRing = new THREE.Group();
    const shardGeo = new THREE.OctahedronGeometry(0.26, 0);
    shardGeo.scale(0.55, 1.8, 0.55);
    const shardMat = new THREE.MeshStandardMaterial({ color: 0x110a24, emissive: 0x38bdf8, emissiveIntensity: 0.85, flatShading: true });
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const sh = new THREE.Mesh(shardGeo, shardMat);
      sh.position.set(Math.cos(a) * 1.65, Math.sin(a * 2) * 0.45, Math.sin(a) * 1.65);
      sh.rotation.set(a, a * 0.7, 0.6);
      shardRing.add(sh);
    }
    meteorGrp.add(coreRock, fissureGlow, bandA, bandB, shardRing);
    meteorGrp.userData.sjMeteorParts = { bandA, bandB, shardRing };
    meteorGrp.position.copy(origin);
    this.scene.add(meteorGrp);

    if (this.vfxPool) {
      this.vfxPool.spawnShockwaveRing(origin, 0x38bdf8, 4.2, 0.28, fwd);
      this.vfxPool.spawnHitSparks(origin, fwd, '#38bdf8', 10, 0.85);
    }

    const dir = fwd.clone();
    if (target && target.hp > 0) dir.subVectors(target.pos.clone().add(new THREE.Vector3(0, 1.6, 0)), origin).normalize();
    this.projectiles.push({
      mesh: meteorGrp, owner: attacker, target,
      vel: dir.multiplyScalar(42), homing: 1.8, radius: 1.9,
      damage: skill.damage * dmgScale, color: '#38bdf8', life: 1.5, kbForce: 14,
      spinY: 7, spinZ: 5,
      sjTrail: '#38bdf8', sjTrailAccent: '#a855f7', sjMeteorImpact: true
    });
  }

  // 7. Ant Killer [2]: Void Step — 3-Afterimage Flash-Slash Dash + Spatial Cut Line + Twin Crossed Rift Slashes!
  doSjVoidStep(attacker, target, fwd, skill, dmgScale) {
    window.AnimeArena.sound.play('teleport');
    attacker.anim = 'dash';
    attacker.animTimer = 0.52;
    this.game.showSkillBanner('VOID STEP!', '#9333ea');
    const startPos = attacker.pos.clone();
    const dashLen = Math.min(18, skill.range * 0.72);
    const destX = Math.max(-52, Math.min(52, startPos.x + fwd.x * dashLen));
    const destZ = Math.max(-52, Math.min(52, startPos.z + fwd.z * dashLen));
    const endPos = new THREE.Vector3(destX, startPos.y, destZ);

    // 3 Evenly Spaced Violet Shadow Afterimages along the flash-step path!
    for (let k = 0; k < 3; k++) {
      const frac = k * 0.34;
      const ghostFighter = {
        pos: new THREE.Vector3().lerpVectors(startPos, endPos, frac),
        yaw: attacker.yaw
      };
      this.spawnAfterimage(ghostFighter, k === 2 ? 0xc084fc : 0x6b21a8);
    }

    // Glowing Violet-Black Lightning Streak & Razor White-Violet Spatial Cut Line along ENTIRE dash path!
    const pathVec = new THREE.Vector3().subVectors(endPos, startPos);
    const actualLen = Math.max(2.0, pathVec.length());
    const pathGrp = new THREE.Group();
    const pts = [];
    for (let i = 0; i <= 10; i++) {
      const t = i / 10;
      const jitter = (i === 0 || i === 10) ? 0 : 0.65;
      pts.push(new THREE.Vector3(
        THREE.MathUtils.lerp(startPos.x, endPos.x, t) + (Math.random() - 0.5) * jitter,
        1.75 + (Math.random() - 0.5) * jitter * 0.7,
        THREE.MathUtils.lerp(startPos.z, endPos.z, t) + (Math.random() - 0.5) * jitter
      ));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const voidBolt = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 18, 0.34, 6, false),
      new THREE.MeshBasicMaterial({ color: 0x0b021a, transparent: true, opacity: 0.92, depthWrite: false })
    );
    const violetBolt = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 18, 0.22, 6, false),
      new THREE.MeshBasicMaterial({ color: 0xa855f7, transparent: true, opacity: 0.96, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })
    );
    const cutCore = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 18, 0.08, 5, false),
      new THREE.MeshBasicMaterial({ color: 0xf5f0ff, transparent: true, opacity: 1.0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })
    );
    pathGrp.add(voidBolt, violetBolt, cutCore);
    this.scene.add(pathGrp);
    this.effects.push({
      mesh: pathGrp,
      life: 0.42,
      maxLife: 0.42,
      update: (e) => {
        const r = e.life / e.maxLife;
        voidBolt.material.opacity = r * 0.92;
        violetBolt.material.opacity = r * 0.96;
        cutCore.material.opacity = r;
      }
    });

    attacker.pos.x = destX;
    attacker.pos.z = destZ;

    // Twin Crossed Dimensional Crescent Slashes + Multi-Ring Dark-Violet Detonation Shockwave!
    const slashOrigin = attacker.pos.clone().add(new THREE.Vector3(fwd.x * 0.8, 1.85, fwd.z * 0.8));
    this.spawnSpatialRiftArc(slashOrigin, attacker.yaw, fwd, 9.5, {
      tiltZ: 0.56, mirror: false, width: 5.2, duration: 0.34, isFinisher: true, edgeColor: '#9333ea', coreColor: '#f5d0fe', shardCount: 6
    });
    this.spawnSpatialRiftArc(slashOrigin, attacker.yaw, fwd, 9.5, {
      tiltZ: -0.56, mirror: true, width: 5.2, duration: 0.34, isFinisher: true, edgeColor: '#7e22ce', coreColor: '#e0f2fe', shardCount: 6
    });
    if (this.vfxPool) {
      const foot = new THREE.Vector3(attacker.pos.x, 0.18, attacker.pos.z);
      this.vfxPool.spawnShockwaveRing(foot, 0x6b21a8, 11.5, 0.44);
      this.vfxPool.spawnShockwaveRing(foot.clone().add(new THREE.Vector3(0, 0.06, 0)), 0xe9d5ff, 7.6, 0.32);
      this.vfxPool.spawnDustBurst(foot, 12, { spread: 1.8, speed: 10.5, colorHex: 0x3b0764, scale: 1.05, duration: 0.56 });
      this.vfxPool.spawnHitSparks(slashOrigin, fwd, '#a855f7', 18, 1.2);
      this.vfxPool.spawnImpactFlash(slashOrigin, 0xf5d0fe, true);
    }
    this.game.addShake(0.68);

    if (target && target.hp > 0) {
      const seg = new THREE.Line3(startPos, attacker.pos);
      const closest = new THREE.Vector3();
      seg.closestPointToPoint(target.pos, true, closest);
      if (closest.distanceTo(target.pos) < 5.5 || attacker.pos.distanceTo(target.pos) < 7.5) {
        this.applyDamage(attacker, target, skill.damage * dmgScale, fwd.clone().multiplyScalar(20).setY(6), 0.58, true);
      }
    }
  }

  // 8. Necromancer: Summon: Tank (charging Shadow Bear!)
  doSjSummonTank(attacker, target, skill, dmgScale) {
    window.AnimeArena.sound.play('arise');
    this.game.showSkillBanner('"ARISE!" — SHADOW BEAR TANK!', '#9333ea');
    attacker.anim = 'skill';
    attacker.animTimer = 0.45;
    this.spawnSingleShadowSoldier(attacker, target, 'tank', 0, 3.8, {
      speed: 24, damage: skill.damage * dmgScale * 0.55, hitsLeft: 2, life: 9, heavyKB: true
    });
  }

  // 9. Necromancer: Shadow Rain (5 dark daggers raining forward)
  doSjShadowRain(attacker, target, fwd, skill, dmgScale) {
    attacker.anim = 'skill';
    attacker.animTimer = 0.55;
    const count = 5;
    for (let i = 0; i < count; i++) {
      setTimeout(() => {
        if (attacker.hp <= 0) return;
        window.AnimeArena.sound.play('slash');
        const right = new THREE.Vector3(Math.cos(attacker.yaw), 0, -Math.sin(attacker.yaw));
        const origin = attacker.pos.clone().addScaledVector(right, (i - 2) * 1.1).add(new THREE.Vector3(0, 5.2, 0));
        const dag = this.buildSjForgedShadowDagger(i % 2 === 0 ? 0xa855f7 : 0x38bdf8);
        dag.position.copy(origin);
        let dir = fwd.clone().add(new THREE.Vector3(0, -0.25, 0)).normalize();
        if (target && target.hp > 0) dir = new THREE.Vector3().subVectors(target.pos.clone().add(new THREE.Vector3(0, 1.5, 0)), origin).normalize();
        dag.lookAt(origin.clone().add(dir));
        this.scene.add(dag);
        this.projectiles.push({
          mesh: dag, owner: attacker, target,
          vel: dir.multiplyScalar(48), homing: 2.2, radius: 1.8,
          damage: (skill.damage / count) * dmgScale, color: '#c084fc', life: 1.4, kbForce: 8,
          sjTrail: '#c084fc', sjDaggerImpact: true
        });
      }, i * 75);
    }
  }

  // 10. Ant Killer [3]: Summon: Beru — Abyssal Cyan-Violet Shadow Portal + Cyan Lightning + Razor X-Claw Ribbons!
  doSjSummonBeru(attacker, target, skill, dmgScale) {
    window.AnimeArena.sound.play('arise');
    this.game.showSkillBanner('"ARISE!" — ANT KING BERU!', '#38bdf8');
    attacker.anim = 'skill';
    attacker.animTimer = 0.48;
    const sx = attacker.pos.x + Math.sin(attacker.yaw + 0.35) * 3.6;
    const sz = attacker.pos.z + Math.cos(attacker.yaw + 0.35) * 3.6;
    const portalPos = new THREE.Vector3(sx, 0, sz);

    this.spawnSjShadowPortal(portalPos, 4.4, 0x38bdf8, 1.4, 'cyan');
    this.spawnSkyLightning(portalPos, 0x38bdf8);
    if (this.vfxPool) {
      const clawCenter = new THREE.Vector3(sx, 1.9, sz);
      this.vfxPool.spawnRibbon(clawCenter, attacker.yaw, '#38bdf8', { radius: 3.1, tiltZ: 0.64, mirror: false, duration: 0.24, spinRate: 5.5, hdrBoost: 1.8 });
      this.vfxPool.spawnRibbon(clawCenter, attacker.yaw, '#e0f2fe', { radius: 3.1, tiltZ: -0.64, mirror: true, duration: 0.24, spinRate: 5.5, hdrBoost: 1.9 });
    }
    this.game.addShake(0.52);

    this.spawnSingleShadowSoldier(attacker, target, 'beru', 0.35, 3.6, {
      speed: 28, damage: skill.damage * dmgScale / 3, hitsLeft: 3, life: 10, heavyKB: true
    });
  }

  // 11. Ant Killer [4]: Dark Claw — Sculpted 5-Bladed Shadow Beast Claw X-Cleave + Cracked Fissure Ring & Dust Eruption!
  doSjDarkClaw(attacker, target, fwd, skill, dmgScale) {
    window.AnimeArena.sound.play('heavy_hit');
    attacker.anim = 'attack';
    attacker.animTimer = 0.50;
    attacker.pos.addScaledVector(fwd, 4.0);
    const center = attacker.pos.clone().add(new THREE.Vector3(fwd.x * 2.4, 1.9, fwd.z * 2.4));
    const right = new THREE.Vector3(Math.cos(attacker.yaw), 0, -Math.sin(attacker.yaw));

    // 5 Parallel Curved Razor Violet-White-Black Shadow Beast Claw Arcs tearing in a ferocious X-Cross!
    const slashGeo = this._getSpatialSlashGeometry();
    const clawTex = this.getSjSlashBladeTexture('#f5d0fe', '#9333ea');
    const cyanClawTex = this.getSjSlashBladeTexture('#e0f2fe', '#38bdf8');
    const clawGrp = new THREE.Group();
    const clawMats = [];

    const clawDefs = [
      { lat: -0.78, up:  0.48, tiltZ:  0.76, mirror:  1, tex: clawTex,     col: 0x9333ea },
      { lat:  0.00, up:  0.12, tiltZ:  0.74, mirror:  1, tex: clawTex,     col: 0xc084fc },
      { lat:  0.78, up: -0.24, tiltZ:  0.72, mirror:  1, tex: cyanClawTex, col: 0x38bdf8 },
      { lat: -0.42, up:  0.32, tiltZ: -0.76, mirror: -1, tex: clawTex,     col: 0xa855f7 },
      { lat:  0.42, up: -0.14, tiltZ: -0.74, mirror: -1, tex: cyanClawTex, col: 0x38bdf8 }
    ];
    clawDefs.forEach((cd, idx) => {
      const sub = new THREE.Group();
      sub.position.copy(center).addScaledVector(right, cd.lat).add(new THREE.Vector3(0, cd.up, 0));
      sub.rotation.set(0.16, attacker.yaw, cd.tiltZ, 'YXZ');

      const inkMat = new THREE.MeshBasicMaterial({ color: 0x090214, transparent: true, opacity: 0.96, depthWrite: false, side: THREE.DoubleSide });
      const inkMesh = new THREE.Mesh(slashGeo, inkMat);
      inkMesh.scale.set(cd.mirror * 3.85, 1.0, 2.75);
      inkMesh.position.y = -0.04;

      const glowMat = new THREE.MeshBasicMaterial({
        map: cd.tex,
        color: new THREE.Color(cd.col).multiplyScalar(1.65),
        transparent: true,
        opacity: 0.98,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false
      });
      const glowMesh = new THREE.Mesh(slashGeo, glowMat);
      glowMesh.scale.set(cd.mirror * 3.45, 1.0, 2.45);
      sub.add(inkMesh, glowMesh);
      clawGrp.add(sub);
      clawMats.push(inkMat, glowMat);
    });
    this.scene.add(clawGrp);
    this.effects.push({
      mesh: clawGrp,
      life: 0.34,
      maxLife: 0.34,
      update: (e, dt) => {
        const p = 1 - e.life / e.maxLife;
        clawGrp.position.addScaledVector(fwd, dt * 14);
        clawGrp.position.y -= dt * 3.2;
        const fade = p < 0.22 ? 1.0 : Math.pow(1 - (p - 0.22) / 0.78, 1.4);
        for (let m = 0; m < clawMats.length; m++) clawMats[m].opacity = fade * 0.96;
      }
    });

    // Cracked Glowing Fissure Ring + Pooled Ground Dust Eruption!
    const impactGround = attacker.pos.clone().addScaledVector(fwd, 3.2);
    this.spawnCrater(impactGround, 5.2, 0x9333ea);
    if (this.vfxPool) {
      this.vfxPool.spawnShockwaveRing(new THREE.Vector3(impactGround.x, 0.18, impactGround.z), 0x9333ea, 10.5, 0.42);
      this.vfxPool.spawnShockwaveRing(new THREE.Vector3(impactGround.x, 0.22, impactGround.z), 0x38bdf8, 6.8, 0.32);
      this.vfxPool.spawnDustBurst(impactGround, 14, { spread: 2.2, speed: 11.5, colorHex: 0x3b0764, scale: 1.12, duration: 0.58 });
      this.vfxPool.spawnHitSparks(center, fwd, '#c084fc', 20, 1.25);
      this.vfxPool.spawnImpactFlash(center, 0xf5d0fe, true);
    }
    this.game.addShake(0.66);

    if (target && target.hp > 0 && attacker.pos.distanceTo(target.pos) <= skill.range) {
      target.blocking = false;
      this.applyDamage(attacker, target, skill.damage * dmgScale, new THREE.Vector3(0, -12, 0), 0.72, true);
      this.game.addShake(0.68);
    }
  }

  // 12. Shadow Monarch [1]: Ruler's Authority — 4 Forged Shadow Daggers in Heroic Halo with Rotating Lock-On Runes!
  doSjRulersAuthority(attacker, target, fwd, skill, dmgScale) {
    window.AnimeArena.sound.play('arise');
    attacker.anim = 'skill';
    attacker.animTimer = 0.62;
    const count = skill.count || 4;
    const right = new THREE.Vector3(Math.cos(attacker.yaw), 0, -Math.sin(attacker.yaw));

    for (let i = 0; i < count; i++) {
      const frac = count > 1 ? (i / (count - 1) - 0.5) : 0;
      const arcAng = frac * 1.45;
      const hoverPos = attacker.pos.clone()
        .addScaledVector(right, Math.sin(arcAng) * 3.1)
        .addScaledVector(fwd, -0.75 + Math.cos(arcAng) * 0.5)
        .add(new THREE.Vector3(0, 2.85 + Math.cos(arcAng) * 1.15, 0));

      const accentHex = i % 2 === 0 ? 0x38bdf8 : 0xa855f7;
      const accentStr = i % 2 === 0 ? '#38bdf8' : '#a855f7';

      // Rotating Runic Lock-On Ring behind each forged shadow dagger!
      const lockRing = new THREE.Mesh(
        new THREE.PlaneGeometry(2.25, 2.25),
        new THREE.MeshBasicMaterial({
          map: this.getSjRuneCircleTexture(i % 2 === 0 ? 'cyan' : 'violet', 512),
          transparent: true,
          opacity: 0.96,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
          toneMapped: false
        })
      );
      lockRing.position.copy(hoverPos);
      lockRing.rotation.y = attacker.yaw;
      this.scene.add(lockRing);
      const ringLife = 0.24 + i * 0.085;
      this.effects.push({
        mesh: lockRing,
        life: ringLife,
        maxLife: ringLife,
        update: (e, dt) => {
          const r = e.life / e.maxLife;
          lockRing.rotation.z += dt * (i % 2 === 0 ? 8.5 : -8.5);
          lockRing.scale.setScalar(0.85 + (1 - r) * 0.45);
          lockRing.material.opacity = Math.min(1, r * 2.2) * 0.96;
        }
      });

      // Brief heroic hover before sequential rocket launch!
      const dag = this.buildSjForgedShadowDagger(accentHex);
      dag.position.copy(hoverPos);
      const initAim = (target && target.hp > 0)
        ? target.pos.clone().add(new THREE.Vector3(0, 1.55, 0))
        : hoverPos.clone().addScaledVector(fwd, 25);
      dag.lookAt(initAim);
      this.scene.add(dag);

      const launchDelay = 135 + i * 82;
      setTimeout(() => {
        if (!this.game || !this.game.inMatch || attacker.hp <= 0) {
          this.disposeObj(dag);
          return;
        }
        window.AnimeArena.sound.play('slash');
        let dir = fwd.clone();
        if (target && target.hp > 0) {
          dir = new THREE.Vector3().subVectors(target.pos.clone().add(new THREE.Vector3(0, 1.55, 0)), dag.position).normalize();
        }
        dag.lookAt(dag.position.clone().add(dir));
        if (this.vfxPool) {
          this.vfxPool.spawnShockwaveRing(dag.position, accentHex, 2.6, 0.22, dir);
          this.vfxPool.spawnHitSparks(dag.position, dir, accentStr, 7, 0.8);
        }
        this.projectiles.push({
          mesh: dag, owner: attacker, target,
          vel: dir.multiplyScalar(52), homing: 2.6, radius: 2.1,
          damage: (skill.damage / count) * dmgScale, color: accentStr, life: 1.5, kbForce: 10,
          sjTrail: accentStr, sjTrailAccent: '#f5d0fe', sjDaggerImpact: true
        });
      }, launchDelay);
    }
  }

  // 13. Shadow Monarch [2]: Monarch's Domain — 1024px Gothic Runic Circle + 8 Translucent Violet-Obsidian Holo Pillars!
  doSjMonarchDomain(attacker, target, skill, dmgScale) {
    attacker.anim = 'skill';
    attacker.animTimer = 0.7;
    const radius = skill.range || 20;
    const duration = 10.0;
    const cx = attacker.pos.x, cz = attacker.pos.z;

    const grp = new THREE.Group();
    grp.position.set(cx, 0.16, cz);

    // 1024px Ultra-Crisp Gothic Runic Magic Circle (cached!)
    const diskMat = new THREE.MeshBasicMaterial({
      map: this.getSjRuneCircleTexture('violet', 1024),
      transparent: true,
      opacity: 0.94,
      side: THREE.DoubleSide,
      depthWrite: false,
      toneMapped: false
    });
    const disk = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2.05, radius * 2.05), diskMat);
    disk.rotation.x = -Math.PI / 2;
    grp.add(disk);

    // Counter-Rotating Outer Arcane Energy Ring!
    const outerRingMat = new THREE.MeshBasicMaterial({
      map: this.getSjRuneCircleTexture('cyan', 512),
      transparent: true,
      opacity: 0.56,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false
    });
    const outerRing = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2.24, radius * 2.24), outerRingMat);
    outerRing.rotation.x = -Math.PI / 2;
    outerRing.position.y = 0.04;
    grp.add(outerRing);

    const borderMat = new THREE.MeshBasicMaterial({
      color: 0xc084fc,
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false
    });
    const border = new THREE.Mesh(new THREE.RingGeometry(radius - 0.55, radius + 0.15, 64), borderMat);
    border.rotation.x = -Math.PI / 2;
    border.position.y = 0.06;
    grp.add(border);

    // 8 Rising Translucent Violet-Obsidian Holo Rune Pillars around perimeter!
    const pillarCoreMat = new THREE.MeshStandardMaterial({
      color: 0x090416,
      emissive: 0x6b21a8,
      emissiveIntensity: 0.85,
      roughness: 0.25,
      metalness: 0.65,
      transparent: true,
      opacity: 0.88
    });
    const pillarSheathMat = new THREE.MeshBasicMaterial({
      color: 0xa855f7,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false
    });
    const pillarGrp = new THREE.Group();
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2;
      const px = Math.cos(ang) * (radius * 0.92);
      const pz = Math.sin(ang) * (radius * 0.92);
      const obelisk = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.72, 7.8, 6), pillarCoreMat);
      obelisk.position.set(px, 3.9, pz);
      const sheath = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 1.05, 8.6, 8, 1, true), pillarSheathMat);
      sheath.position.set(px, 4.3, pz);
      const baseSigil = new THREE.Mesh(
        new THREE.PlaneGeometry(3.4, 3.4),
        new THREE.MeshBasicMaterial({
          map: this.getSjRuneCircleTexture('violet', 512),
          transparent: true,
          opacity: 0.82,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
          toneMapped: false
        })
      );
      baseSigil.rotation.x = -Math.PI / 2;
      baseSigil.position.set(px, 0.08, pz);
      pillarGrp.add(obelisk, sheath, baseSigil);
    }
    grp.add(pillarGrp);
    this.scene.add(grp);

    // Dramatic Ground Shockwave Eruption on cast!
    if (this.vfxPool) {
      this.vfxPool.spawnShockwaveRing(new THREE.Vector3(cx, 0.2, cz), 0x7e22ce, radius * 1.45, 0.68);
      this.vfxPool.spawnShockwaveRing(new THREE.Vector3(cx, 0.25, cz), 0xc084fc, radius * 1.05, 0.52);
      this.vfxPool.spawnDustBurst(new THREE.Vector3(cx, 0.2, cz), 18, { spread: radius * 0.35, speed: 14, colorHex: 0x3b0764, scale: 1.35, duration: 0.75 });
      this.vfxPool.spawnRadialSparks(new THREE.Vector3(cx, 1.8, cz), '#c084fc', 22, 1.2);
    }
    this.game.addShake(0.75);

    const zone = { owner: attacker, x: cx, z: cz, radius };
    this.domainZones.push(zone);

    if (target && target.hp > 0 && attacker.pos.distanceTo(target.pos) <= radius) {
      this.applyDamage(attacker, target, skill.damage * dmgScale, new THREE.Vector3(0, 10, 0), 0.65, true);
      this.game.addShake(0.6);
    }

    let emberTick = 0;
    this.effects.push({
      mesh: grp, life: duration, maxLife: duration,
      update: (e, dt) => {
        const p = 1 - e.life / e.maxLife;
        const rise = p < 0.06 ? (p / 0.06) : 1.0;
        pillarGrp.scale.y = Math.max(0.05, rise);
        disk.rotation.z += dt * 0.45;
        outerRing.rotation.z -= dt * 0.72;
        pillarGrp.rotation.y += dt * 0.16;
        const fade = Math.min(1, e.life / 1.5);
        diskMat.opacity = fade * 0.92;
        outerRingMat.opacity = fade * 0.56;
        borderMat.opacity = fade * 0.96;
        pillarCoreMat.opacity = fade * 0.88;
        pillarSheathMat.opacity = fade * (0.36 + Math.sin(e.life * 6) * 0.08);
        emberTick += dt;
        if (emberTick >= 0.22 && this.vfxPool) {
          emberTick = 0;
          const ea = Math.random() * Math.PI * 2;
          const er = Math.random() * radius * 0.85;
          this.vfxPool.spawnRadialSparks(
            new THREE.Vector3(cx + Math.cos(ea) * er, 0.6 + Math.random() * 2.2, cz + Math.sin(ea) * er),
            Math.random() < 0.35 ? '#38bdf8' : '#a855f7',
            3,
            0.55
          );
        }
        if (e.life <= dt * 1.5) {
          const idx = this.domainZones.indexOf(zone);
          if (idx >= 0) this.domainZones.splice(idx, 1);
        }
      }
    });
  }

  // 14. Giant Killer: Shadow Surge (ambush behind opponent!)
  doSjShadowSurge(attacker, target, skill, dmgScale) {
    window.AnimeArena.sound.play('arise');
    attacker.anim = 'skill';
    attacker.animTimer = 0.45;
    if (target && target.hp > 0 && attacker.pos.distanceTo(target.pos) <= skill.range) {
      this.spawnSjShadowPortal(target.pos, 3.4, 0xa855f7, 0.9, 'violet');
      const bx = target.pos.x - Math.sin(target.yaw) * 3.2;
      const bz = target.pos.z - Math.cos(target.yaw) * 3.2;
      const savedPos = attacker.pos.clone();
      attacker.pos.set(bx, 0, bz);
      this.spawnSingleShadowSoldier(attacker, target, 'knight', 0, 0.5, { speed: 26, damage: skill.damage * dmgScale, hitsLeft: 1, life: 3.5, heavyKB: true });
      attacker.pos.copy(savedPos);
    } else {
      this.spawnSingleShadowSoldier(attacker, target, 'knight', 0, 4.5, { speed: 26, damage: skill.damage * dmgScale, hitsLeft: 1, life: 5 });
    }
  }

  // 15. Shadow Monarch [3]: Summon: Igris — Towering Crimson-Obsidian Shadow Portal + Crimson Lightning + Greatsword Slash!
  doSjSummonIgris(attacker, target, skill, dmgScale) {
    window.AnimeArena.sound.play('arise');
    this.game.showSkillBanner('"ARISE!" — BLOOD-RED IGRIS!', '#dc2626');
    attacker.anim = 'skill';
    attacker.animTimer = 0.48;
    const sx = attacker.pos.x + Math.sin(attacker.yaw - 0.3) * 3.8;
    const sz = attacker.pos.z + Math.cos(attacker.yaw - 0.3) * 3.8;
    const portalPos = new THREE.Vector3(sx, 0, sz);

    this.spawnSjShadowPortal(portalPos, 4.8, 0xdc2626, 1.45, 'crimson');
    this.spawnSkyLightning(portalPos, 0xdc2626);
    const fwd = new THREE.Vector3(Math.sin(attacker.yaw), 0, Math.cos(attacker.yaw));
    this.spawnSpatialRiftArc(new THREE.Vector3(sx, 2.0, sz), attacker.yaw, fwd, 8.5, {
      tiltZ: 0.22, width: 4.8, duration: 0.34, isFinisher: true, edgeColor: '#e11d48', coreColor: '#ffe4e6', shardCount: 6
    });
    if (this.vfxPool) {
      this.vfxPool.spawnRibbon(new THREE.Vector3(sx, 2.0, sz), attacker.yaw, '#dc2626', { radius: 3.6, tiltZ: 0.22, duration: 0.25, spinRate: 5.2, hdrBoost: 1.85 });
    }
    this.game.addShake(0.62);

    this.spawnSingleShadowSoldier(attacker, target, 'igris', -0.3, 3.8, {
      speed: 24, damage: skill.damage * dmgScale * 0.52, hitsLeft: 2, life: 10, heavyKB: true
    });
  }

  // 16. Shadow Monarch [5 Ult] & Form 2 [2]: ARMY OF SHADOWS / ARISE! (Eclipse Floor Wave + Double Gothic Circle + Sky-Beam!)
  doSjArmy(attacker, target, skill, dmgScale, count, bannerText) {
    window.AnimeArena.sound.play('arise');
    this.game.showSkillBanner(bannerText, '#a855f7');
    const isBig = count >= 12;
    const maxR = isBig ? 26 : 18;

    // Expanding Violet-Black Eclipse Floor Wave + Double Counter-Rotating Gothic ARISE Runic Circle + Blazing Violet Sky-Beam!
    const armyVfx = new THREE.Group();
    armyVfx.position.set(attacker.pos.x, 0.14, attacker.pos.z);

    const eclipsePoolMat = new THREE.MeshBasicMaterial({
      color: 0x080214,
      transparent: true,
      opacity: 0.90,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const eclipsePool = new THREE.Mesh(new THREE.CircleGeometry(1.0, 40), eclipsePoolMat);
    eclipsePool.rotation.x = -Math.PI / 2;

    const rimMat = new THREE.MeshBasicMaterial({
      color: 0xa855f7,
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false
    });
    const eclipseRim = new THREE.Mesh(new THREE.RingGeometry(0.92, 1.04, 48), rimMat);
    eclipseRim.rotation.x = -Math.PI / 2;
    eclipseRim.position.y = 0.03;

    const innerSealMat = new THREE.MeshBasicMaterial({
      map: this.getSjRuneCircleTexture('violet', 1024),
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false
    });
    const innerSeal = new THREE.Mesh(new THREE.PlaneGeometry(maxR * 1.45, maxR * 1.45), innerSealMat);
    innerSeal.rotation.x = -Math.PI / 2;
    innerSeal.position.y = 0.05;

    const outerSealMat = new THREE.MeshBasicMaterial({
      map: this.getSjRuneCircleTexture('cyan', 512),
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false
    });
    const outerSeal = new THREE.Mesh(new THREE.PlaneGeometry(maxR * 1.72, maxR * 1.72), outerSealMat);
    outerSeal.rotation.x = -Math.PI / 2;
    outerSeal.position.y = 0.08;

    const skyBeamMat = new THREE.MeshBasicMaterial({
      color: 0x9333ea,
      transparent: true,
      opacity: 0.68,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false
    });
    const skyBeam = new THREE.Mesh(new THREE.CylinderGeometry(isBig ? 2.4 : 1.7, isBig ? 4.2 : 3.0, 44, 18, 1, true), skyBeamMat);
    skyBeam.position.y = 22;

    const skyCoreMat = new THREE.MeshBasicMaterial({
      color: 0xf5d0fe,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false
    });
    const skyCore = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 1.4, 44, 12, 1, true), skyCoreMat);
    skyCore.position.y = 22;

    armyVfx.add(eclipsePool, eclipseRim, innerSeal, outerSeal, skyBeam, skyCore);
    this.scene.add(armyVfx);
    this.effects.push({
      mesh: armyVfx,
      life: 1.9,
      maxLife: 1.9,
      update: (e, dt) => {
        const p = 1 - e.life / e.maxLife;
        const spread = Math.min(1, p / 0.24);
        const rNow = 1.5 + (maxR - 1.5) * (1 - Math.pow(1 - spread, 2.5));
        eclipsePool.scale.setScalar(rNow);
        eclipseRim.scale.setScalar(rNow);
        innerSeal.rotation.z += dt * 1.9;
        outerSeal.rotation.z -= dt * 2.8;
        const fade = p > 0.7 ? Math.max(0, (1 - p) / 0.3) : 1.0;
        eclipsePoolMat.opacity = 0.90 * fade;
        rimMat.opacity = 0.96 * fade;
        innerSealMat.opacity = 0.96 * fade;
        outerSealMat.opacity = 0.72 * fade;
        skyBeamMat.opacity = 0.68 * Math.max(0, 1 - p * 1.4);
        skyCoreMat.opacity = 0.85 * Math.max(0, 1 - p * 1.6);
        skyBeam.scale.set(1 + p * 0.9, 1, 1 + p * 0.9);
      }
    });

    if (this.vfxPool) {
      this.vfxPool.spawnShockwaveRing(attacker.pos.clone().add(new THREE.Vector3(0, 0.2, 0)), 0x7e22ce, maxR * 1.15, 0.85);
      this.vfxPool.spawnShockwaveRing(attacker.pos.clone().add(new THREE.Vector3(0, 0.26, 0)), 0xf5d0fe, maxR * 0.75, 0.62);
      this.vfxPool.spawnDustBurst(attacker.pos, 18, { spread: 4.5, speed: 15, colorHex: 0x3b0764, scale: 1.35, duration: 0.78 });
      this.vfxPool.spawnRadialSparks(attacker.pos.clone().add(new THREE.Vector3(0, 2.2, 0)), '#c084fc', 26, 1.3);
    }
    this.game.addShake(isBig ? 1.05 : 0.72);
    attacker.anim = 'ultimate';
    attacker.animTimer = 0.75;

    const pool = ['knight', 'knight', 'mage', 'healer'];
    for (let i = 0; i < count; i++) {
      const who = i === 0 ? 'knight' : (i === 1 ? 'mage' : (i === 2 ? 'healer' : pool[Math.floor(Math.random() * pool.length)]));
      const ang = (i / count) * Math.PI * 2;
      const dist = isBig ? (4.5 + (i % 3) * 2.6) : (3.8 + (i % 2) * 1.4);
      const sx = attacker.pos.x + Math.sin(attacker.yaw + ang) * dist;
      const sz = attacker.pos.z + Math.cos(attacker.yaw + ang) * dist;
      if (i < (isBig ? 6 : 4)) {
        this.spawnSjShadowPortal(new THREE.Vector3(sx, 0, sz), 2.6, who === 'mage' ? 0x38bdf8 : 0x9333ea, 1.05, who === 'mage' ? 'cyan' : 'violet');
      }
      this.spawnSingleShadowSoldier(attacker, target, who, ang, dist, {
        quiet: isBig && i > 4,
        damage: (skill.damage || 60) * dmgScale * (isBig ? 0.52 : 0.85),
        hitsLeft: who === 'mage' ? 3 : (who === 'healer' ? 99 : 2),
        life: isBig ? 13 : 11
      });
    }
  }

  // 17. Shadow Monarch [4]: Eternal Darkness Slash — Twin Towering Forged Crimson-Obsidian & White-Violet Crescent Waves!
  doSjEternalSlash(attacker, target, fwd, skill, dmgScale) {
    window.AnimeArena.sound.play('heavy_hit');
    this.game.showSkillBanner('ETERNAL DARKNESS SLASH!', '#e11d48');
    attacker.anim = 'ultimate';
    attacker.animTimer = 0.68;

    const origin = attacker.pos.clone().add(new THREE.Vector3(fwd.x * 2.2, 2.2, fwd.z * 2.2));
    const slashRange = Math.max(14, skill.range || 20);
    const slashGeo = this._getSpatialSlashGeometry();
    const crimsonTex = this.getSjSlashBladeTexture('#ffe4e6', '#e11d48');
    const violetTex = this.getSjSlashBladeTexture('#f5d0fe', '#9333ea');

    // Twin Towering Crescent Waves (1 Crimson-Obsidian + 1 White-Violet Cross-Wave) sweeping along the ground!
    const waveGrp = new THREE.Group();
    waveGrp.position.copy(origin);
    waveGrp.rotation.y = attacker.yaw;

    const buildToweringCrescent = (tex, edgeHex, coreHex, tiltZ, wScale, hScale, zOff) => {
      const holder = new THREE.Group();
      holder.rotation.z = tiltZ;
      holder.position.z = zOff;
      const obsMat = new THREE.MeshBasicMaterial({ color: 0x0a0210, transparent: true, opacity: 0.96, depthWrite: false, side: THREE.DoubleSide });
      const obsMesh = new THREE.Mesh(slashGeo, obsMat);
      obsMesh.scale.set(wScale * 1.14, hScale, wScale * 0.88);
      obsMesh.position.y = -0.06;

      const edgeMat = new THREE.MeshBasicMaterial({
        map: tex,
        color: new THREE.Color(edgeHex).multiplyScalar(1.75),
        transparent: true,
        opacity: 0.98,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false
      });
      const edgeMesh = new THREE.Mesh(slashGeo, edgeMat);
      edgeMesh.scale.set(wScale, hScale, wScale * 0.78);

      const coreMat = new THREE.MeshBasicMaterial({
        map: tex,
        color: new THREE.Color(coreHex).multiplyScalar(1.9),
        transparent: true,
        opacity: 1.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false
      });
      const coreMesh = new THREE.Mesh(slashGeo, coreMat);
      coreMesh.scale.set(wScale * 0.92, hScale, wScale * 0.64);
      coreMesh.position.z = 0.36;

      holder.add(obsMesh, edgeMesh, coreMesh);
      return { holder, mats: [obsMat, edgeMat, coreMat] };
    };

    const waveA = buildToweringCrescent(crimsonTex, 0xe11d48, 0xffe4e6, 0.36, 5.8, 1.35, 0.4);
    const waveB = buildToweringCrescent(violetTex, 0x9333ea, 0xf5d0fe, -0.34, 5.2, 1.25, -0.8);
    waveGrp.add(waveA.holder, waveB.holder);
    this.scene.add(waveGrp);

    // Glowing Crimson-Violet Ground Fissure Trail along the slash path!
    const fissureGrp = new THREE.Group();
    const fissureLen = Math.min(slashRange, 22);
    const fisOuterMat = new THREE.MeshBasicMaterial({
      color: 0xe11d48,
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false
    });
    const fisInnerMat = new THREE.MeshBasicMaterial({
      color: 0xf5d0fe,
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false
    });
    const fisOuter = new THREE.Mesh(new THREE.PlaneGeometry(1.45, fissureLen), fisOuterMat);
    fisOuter.rotation.x = -Math.PI / 2;
    fisOuter.position.set(0, 0.14, fissureLen * 0.5);
    const fisInner = new THREE.Mesh(new THREE.PlaneGeometry(0.45, fissureLen), fisInnerMat);
    fisInner.rotation.x = -Math.PI / 2;
    fisInner.position.set(0, 0.17, fissureLen * 0.5);
    fissureGrp.add(fisOuter, fisInner);
    fissureGrp.position.set(attacker.pos.x, 0, attacker.pos.z);
    fissureGrp.rotation.y = attacker.yaw;
    this.scene.add(fissureGrp);
    this.effects.push({
      mesh: fissureGrp,
      life: 0.95,
      maxLife: 0.95,
      update: (e) => {
        const r = e.life / e.maxLife;
        fisOuterMat.opacity = r * 0.88;
        fisInnerMat.opacity = r * 0.96;
      }
    });

    const startWave = origin.clone();
    let wakeAccum = 0;
    this.effects.push({
      mesh: waveGrp,
      life: 0.46,
      maxLife: 0.46,
      update: (e, dt) => {
        const p = 1 - e.life / e.maxLife;
        const ease = 1 - Math.pow(1 - p, 2.1);
        waveGrp.position.copy(startWave).addScaledVector(fwd, fissureLen * ease);
        waveGrp.scale.setScalar(0.85 + ease * 0.55);
        const fade = p < 0.25 ? 1.0 : Math.pow(1 - (p - 0.25) / 0.75, 1.3);
        waveA.mats.forEach((m) => { m.opacity = fade * 0.96; });
        waveB.mats.forEach((m) => { m.opacity = fade * 0.96; });
        wakeAccum += dt;
        if (wakeAccum >= 0.06 && this.vfxPool) {
          wakeAccum = 0;
          const groundPt = new THREE.Vector3(waveGrp.position.x, 0.22, waveGrp.position.z);
          this.vfxPool.spawnDustBurst(groundPt, 4, { spread: 1.8, speed: 7.5, colorHex: 0x4c0519, scale: 0.95, duration: 0.45 });
          this.vfxPool.spawnHitSparks(waveGrp.position, fwd, Math.random() < 0.5 ? '#e11d48' : '#c084fc', 6, 1.05);
        }
      }
    });

    if (this.vfxPool) {
      this.vfxPool.spawnShockwaveRing(origin, 0xe11d48, 8.8, 0.36, fwd);
      this.vfxPool.spawnHitSparks(origin, fwd, '#e11d48', 20, 1.3);
      this.vfxPool.spawnImpactFlash(origin, 0xffe4e6, true);
    }
    this.game.addShake(0.82);

    if (target && target.hp > 0 && attacker.pos.distanceTo(target.pos) <= skill.range) {
      target.blocking = false;
      this.applyDamage(attacker, target, skill.damage * dmgScale, fwd.clone().multiplyScalar(28).setY(8), 0.78, true);
    }
  }

  // Helper: Razor-Sharp Vertical Cracked Spatial-Time Rift Gate for Temporal Rift!
  spawnVerticalTemporalRift(pos, yaw, accentHex = 0x38bdf8) {
    const grp = new THREE.Group();
    grp.position.set(pos.x, 2.25, pos.z);
    grp.rotation.y = yaw;

    // Jagged Pitch-Black Vertical Dimensional Tear Core + Blazing Cyan-White Inner Halo!
    const tearGeo = new THREE.OctahedronGeometry(1.0, 0);
    tearGeo.scale(0.42, 2.95, 0.14);
    const tearCore = new THREE.Mesh(tearGeo, new THREE.MeshBasicMaterial({ color: 0x05020c, transparent: true, opacity: 0.98 }));
    const tearHalo = new THREE.Mesh(
      tearGeo,
      new THREE.MeshBasicMaterial({
        color: accentHex,
        transparent: true,
        opacity: 0.94,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false
      })
    );
    tearHalo.scale.set(1.55, 1.12, 1.4);
    const tearSeam = new THREE.Mesh(
      tearGeo,
      new THREE.MeshBasicMaterial({
        color: 0xe0f2fe,
        transparent: true,
        opacity: 0.98,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false
      })
    );
    tearSeam.scale.set(0.28, 1.04, 1.8);

    // Spinning Vertical Arcane Rune Ring behind the dimensional crack!
    const runeDisc = new THREE.Mesh(
      new THREE.PlaneGeometry(5.2, 5.2),
      new THREE.MeshBasicMaterial({
        map: this.getSjRuneCircleTexture(accentHex === 0x38bdf8 ? 'cyan' : 'violet', 512),
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false
      })
    );
    runeDisc.position.z = -0.15;

    grp.add(runeDisc, tearHalo, tearCore, tearSeam);
    this.scene.add(grp);

    if (this.vfxPool) {
      const colStr = '#' + new THREE.Color(accentHex).getHexString();
      this.vfxPool.spawnShockwaveRing(grp.position, accentHex, 6.2, 0.34, new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)));
      this.vfxPool.spawnRadialSparks(grp.position, colStr, 14, 1.05);
      this.vfxPool.spawnImpactFlash(grp.position, 0xe0f2fe, true);
    }

    this.effects.push({
      mesh: grp,
      life: 0.56,
      maxLife: 0.56,
      update: (e, dt) => {
        const p = 1 - e.life / e.maxLife;
        const open = p < 0.16 ? (p / 0.16) : (p > 0.72 ? Math.max(0.02, (1 - p) / 0.28) : 1.0);
        runeDisc.rotation.z += dt * 7.5;
        grp.scale.set(open, 0.85 + open * 0.22, 1.0);
        const fade = p > 0.7 ? Math.max(0, (1 - p) / 0.3) : 1.0;
        runeDisc.material.opacity = 0.92 * fade;
        tearHalo.material.opacity = 0.94 * fade;
        tearCore.material.opacity = 0.98 * fade;
        tearSeam.material.opacity = 0.98 * fade;
      }
    });
  }

  // 18. Form 2 [1]: Temporal Rift — Vertical Cracked Spatial-Time Rift Gate at Departure & Arrival + Instant Crossed Cleave!
  doSjTemporalRift(attacker, target, fwd, skill, dmgScale) {
    window.AnimeArena.sound.play('teleport');
    this.game.showSkillBanner('TEMPORAL RIFT!', '#38bdf8');
    const mySummons = this.summons.filter((s) => s.owner === attacker && s.life > 0.5);
    let dest = null;
    if (mySummons.length > 0) {
      // Pick the summon closest to the enemy for aggressive swap!
      let best = mySummons[0];
      if (target && target.hp > 0) {
        let bestD = Infinity;
        mySummons.forEach((s) => {
          const d = s.mesh.position.distanceTo(target.pos);
          if (d < bestD) { bestD = d; best = s; }
        });
      }
      dest = new THREE.Vector3(best.mesh.position.x, 0, best.mesh.position.z);
    } else if (target && target.hp > 0 && attacker.pos.distanceTo(target.pos) <= skill.range) {
      dest = new THREE.Vector3(target.pos.x - Math.sin(target.yaw) * 3.4, 0, target.pos.z - Math.cos(target.yaw) * 3.4);
    } else {
      dest = attacker.pos.clone().addScaledVector(fwd, 18);
    }

    // Vertical Spatial-Time Rift Gate at Departure!
    this.spawnVerticalTemporalRift(attacker.pos.clone(), attacker.yaw, 0x38bdf8);

    attacker.pos.set(Math.max(-52, Math.min(52, dest.x)), 0, Math.max(-52, Math.min(52, dest.z)));
    if (target && target.hp > 0) {
      attacker.yaw = Math.atan2(target.pos.x - attacker.pos.x, target.pos.z - attacker.pos.z);
    }
    const arriveFwd = new THREE.Vector3(Math.sin(attacker.yaw), 0, Math.cos(attacker.yaw)).normalize();

    // Vertical Spatial-Time Rift Gate at Arrival + Instant Crossed Spatial Slash Cleave!
    this.spawnVerticalTemporalRift(attacker.pos.clone(), attacker.yaw, 0xa855f7);
    const cleaveOrigin = attacker.pos.clone().add(new THREE.Vector3(arriveFwd.x * 0.9, 1.9, arriveFwd.z * 0.9));
    this.spawnSpatialRiftArc(cleaveOrigin, attacker.yaw, arriveFwd, 9.2, {
      tiltZ: 0.60, mirror: false, width: 4.8, duration: 0.30, isFinisher: true, edgeColor: '#38bdf8', coreColor: '#e0f2fe', shardCount: 6
    });
    this.spawnSpatialRiftArc(cleaveOrigin, attacker.yaw, arriveFwd, 9.2, {
      tiltZ: -0.60, mirror: true, width: 4.8, duration: 0.30, isFinisher: true, edgeColor: '#a855f7', coreColor: '#f5d0fe', shardCount: 6
    });
    this.game.addShake(0.45);

    if (target && target.hp > 0) {
      if (attacker.pos.distanceTo(target.pos) <= 9) {
        this.applyDamage(attacker, target, skill.damage * dmgScale, new THREE.Vector3(0, 4, 0), 0.35, false);
      }
    }
  }

  // 19. Form 2 [3]: Monarch's Wrath — Colossal Abyssal Shadow-Dragon Energy Cannon with Double-Helix Ribbons & 4 Launch Rings!
  doSjMonarchWrath(attacker, target, fwd, skill, dmgScale) {
    window.AnimeArena.sound.play('beam');
    this.game.showSkillBanner("MONARCH'S WRATH!", '#a855f7');
    attacker.anim = 'cast_beam';
    attacker.animTimer = 0.85;

    const length = skill.range || 48;
    const radius = 2.35;
    const duration = 0.88;
    const start = attacker.pos.clone().add(new THREE.Vector3(fwd.x * 1.6, 2.25, fwd.z * 1.6));
    const cannonGrp = new THREE.Group();
    cannonGrp.position.copy(start);
    cannonGrp.rotation.y = attacker.yaw;

    // 1. Dark Obsidian-Purple Outer Void Sheath
    const outerGeo = new THREE.CylinderGeometry(radius * 1.38, radius * 1.15, length, 18, 1, true);
    outerGeo.rotateX(Math.PI / 2);
    outerGeo.translate(0, 0, length * 0.5);
    const outerSheath = new THREE.Mesh(
      outerGeo,
      new THREE.MeshBasicMaterial({ color: 0x16052c, transparent: true, opacity: 0.72, side: THREE.DoubleSide, depthWrite: false })
    );

    // 2. Electric Royal-Violet Mid Torrent
    const midGeo = new THREE.CylinderGeometry(radius * 0.96, radius * 0.82, length, 16, 1, true);
    midGeo.rotateX(Math.PI / 2);
    midGeo.translate(0, 0, length * 0.5);
    const midTorrent = new THREE.Mesh(
      midGeo,
      new THREE.MeshBasicMaterial({ color: 0x9333ea, transparent: true, opacity: 0.88, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false, toneMapped: false })
    );

    // 3. Blistering White-Violet Singularity Core Beam
    const coreGeo = new THREE.CylinderGeometry(radius * 0.44, radius * 0.36, length, 12);
    coreGeo.rotateX(Math.PI / 2);
    coreGeo.translate(0, 0, length * 0.5);
    const coreBeam = new THREE.Mesh(
      coreGeo,
      new THREE.MeshBasicMaterial({ color: 0xf5f0ff, transparent: true, opacity: 0.98, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })
    );

    // 4. Spiraling Double-Helix Energy Ribbons wrapping the full cannon!
    const helixGrp = new THREE.Group();
    for (let h = 0; h < 2; h++) {
      const hPts = [];
      const basePhase = h * Math.PI;
      for (let k = 0; k <= 24; k++) {
        const t = k / 24;
        const ang = basePhase + t * Math.PI * 6.5;
        const hr = radius * (1.28 + Math.sin(t * Math.PI) * 0.32);
        hPts.push(new THREE.Vector3(Math.cos(ang) * hr, Math.sin(ang) * hr, t * length));
      }
      const hMesh = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(hPts), 36, 0.24, 6, false),
        new THREE.MeshBasicMaterial({
          color: h === 0 ? 0xc084fc : 0x38bdf8,
          transparent: true,
          opacity: 0.95,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          toneMapped: false
        })
      );
      helixGrp.add(hMesh);
    }

    // 5. 4 Expanding Launch Rune Rings at the muzzle!
    const launchRings = [];
    for (let r = 0; r < 4; r++) {
      const lRing = new THREE.Mesh(
        new THREE.PlaneGeometry((3.8 + r * 1.45), (3.8 + r * 1.45)),
        new THREE.MeshBasicMaterial({
          map: this.getSjRuneCircleTexture(r % 2 === 0 ? 'violet' : 'cyan', 512),
          transparent: true,
          opacity: 0.94,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
          toneMapped: false
        })
      );
      lRing.position.z = 0.4 + r * 2.8;
      cannonGrp.add(lRing);
      launchRings.push(lRing);
    }

    cannonGrp.add(outerSheath, midTorrent, coreBeam, helixGrp);
    this.scene.add(cannonGrp);

    let hitApplied = false;
    let wakeTick = 0;
    this.effects.push({
      mesh: cannonGrp,
      life: duration,
      maxLife: duration,
      update: (e, dt) => {
        const ratio = e.life / e.maxLife;
        const p = 1 - ratio;
        const pulse = 0.88 + Math.sin(e.life * 44) * 0.15;
        const widthScale = pulse * Math.min(1, ratio * 2.4);
        cannonGrp.scale.set(widthScale, widthScale, p < 0.1 ? (p / 0.1) : 1.0);
        helixGrp.rotation.z += dt * 16;
        for (let ri = 0; ri < launchRings.length; ri++) {
          launchRings[ri].rotation.z += dt * (ri % 2 === 0 ? 6.5 : -6.5);
          launchRings[ri].scale.setScalar(0.85 + p * 0.55);
        }

        // Continuous ground dust & spark wake along the beam!
        wakeTick += dt;
        if (wakeTick >= 0.09 && this.vfxPool) {
          wakeTick = 0;
          const dWalk = 4 + Math.random() * Math.min(34, length - 4);
          const wakePos = new THREE.Vector3(start.x + fwd.x * dWalk, 0.24, start.z + fwd.z * dWalk);
          this.vfxPool.spawnDustBurst(wakePos, 4, { spread: 1.9, speed: 9.0, colorHex: 0x3b0764, scale: 1.0, duration: 0.46 });
          this.vfxPool.spawnHitSparks(wakePos.clone().add(new THREE.Vector3(0, 1.8, 0)), fwd, Math.random() < 0.5 ? '#c084fc' : '#38bdf8', 6, 1.15);
        }

        // Ray-distance check against target while cannon active
        if (!hitApplied && target && target.hp > 0) {
          const toT = new THREE.Vector3().subVectors(target.pos, start);
          const proj = toT.dot(fwd);
          if (proj > 0 && proj <= length) {
            const perp = toT.clone().addScaledVector(fwd, -proj);
            perp.y *= 0.6;
            if (perp.length() <= radius + 2.3) {
              hitApplied = true;
              const kb = fwd.clone().multiplyScalar(24);
              kb.y = 7.5;
              this.applyDamage(attacker, target, skill.damage * dmgScale, kb, 0.65, true);
              if (this.vfxPool) {
                const hitPt = target.pos.clone().add(new THREE.Vector3(0, 2.0, 0));
                this.vfxPool.spawnShockwaveRing(hitPt, 0xc084fc, 9.5, 0.4, fwd);
                this.vfxPool.spawnHitSparks(hitPt, fwd, '#c084fc', 24, 1.35);
                this.vfxPool.spawnImpactFlash(hitPt, 0xf5f0ff, true);
              }
            }
          }
        }
      }
    });
    if (this.vfxPool) {
      this.vfxPool.spawnShockwaveRing(start, 0x9333ea, 7.5, 0.36, fwd);
      this.vfxPool.spawnDustBurst(attacker.pos, 12, { spread: 2.0, speed: 11, colorHex: 0x3b0764, scale: 1.1, duration: 0.55 });
    }
    this.game.addShake(0.88);
  }

  // 20. Form 2 [4] & [5 Ult]: Endless Eclipse — Solo Leveling Black-Hole Singularity -> Cataclysmic Eclipse Supernova!
  doSjEndlessEclipse(attacker, target, fwd, skill, dmgScale) {
    window.AnimeArena.sound.play('arise');
    this.game.showSkillBanner('ENDLESS ECLIPSE!!', '#c084fc');
    attacker.anim = 'ultimate';
    attacker.animTimer = 0.95;
    const center = (target && target.hp > 0 && attacker.pos.distanceTo(target.pos) <= skill.range)
      ? target.pos.clone().add(new THREE.Vector3(0, 2.6, 0))
      : attacker.pos.clone().addScaledVector(fwd, 12).add(new THREE.Vector3(0, 2.6, 0));

    const vortex = new THREE.Group();
    vortex.position.copy(center);

    // 1. Pitch-Black Event Horizon Core + Blazing White-Violet Photon Halo
    const eventHorizon = new THREE.Mesh(
      new THREE.SphereGeometry(2.05, 24, 18),
      new THREE.MeshBasicMaterial({ color: 0x030108 })
    );
    const photonHalo = new THREE.Mesh(
      new THREE.SphereGeometry(2.38, 22, 16),
      new THREE.MeshBasicMaterial({
        color: 0xf5d0fe,
        transparent: true,
        opacity: 0.52,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.BackSide,
        toneMapped: false
      })
    );
    const photonRing = new THREE.Mesh(
      new THREE.TorusGeometry(2.22, 0.14, 10, 36),
      new THREE.MeshBasicMaterial({ color: 0xf5f0ff, transparent: true, opacity: 0.96, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })
    );

    // 2. Tilted Swirling Luminous Accretion Disc (512px procedural spiral texture!) + Gravitational Lensing Ring!
    const accDisc = new THREE.Mesh(
      new THREE.PlaneGeometry(12.2, 12.2),
      new THREE.MeshBasicMaterial({
        map: this.getSjEclipseAccretionTexture(),
        transparent: true,
        opacity: 0.96,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false
      })
    );
    accDisc.rotation.set(Math.PI / 2 - 0.38, 0.25, 0);

    const lensRing = new THREE.Mesh(
      new THREE.PlaneGeometry(9.4, 9.4),
      new THREE.MeshBasicMaterial({
        map: this.getSjRuneCircleTexture('violet', 512),
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false
      })
    );
    lensRing.rotation.set(0.28, 0, 0);

    // 3. 10 Orbiting Jagged Obsidian Debris Shards spiraling tightly around the singularity!
    const debrisGrp = new THREE.Group();
    const debMat = new THREE.MeshStandardMaterial({
      color: 0x0b0518,
      emissive: 0x9333ea,
      emissiveIntensity: 0.95,
      flatShading: true
    });
    const debGeo = new THREE.OctahedronGeometry(0.42, 0);
    debGeo.scale(0.55, 1.85, 0.55);
    const debrisItems = [];
    for (let di = 0; di < 10; di++) {
      const ang = (di / 10) * Math.PI * 2;
      const rad = 3.8 + (di % 3) * 1.4;
      const sh = new THREE.Mesh(debGeo, debMat);
      sh.position.set(Math.cos(ang) * rad, (di % 3 - 1) * 1.15, Math.sin(ang) * rad);
      sh.rotation.set(di, di * 0.7, 0.5);
      debrisGrp.add(sh);
      debrisItems.push({ mesh: sh, ang, rad, yOff: (di % 3 - 1) * 1.15 });
    }

    // Ground shadow distortion rune underneath the black hole
    const groundShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(16, 16),
      new THREE.MeshBasicMaterial({
        map: this.getSjRuneCircleTexture('violet', 512),
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false
      })
    );
    groundShadow.rotation.x = -Math.PI / 2;
    groundShadow.position.y = -center.y + 0.16;

    vortex.add(eventHorizon, photonHalo, photonRing, accDisc, lensRing, debrisGrp, groundShadow);
    this.scene.add(vortex);

    let detonated = false;
    let suckTick = 0;
    this.effects.push({
      mesh: vortex, life: 1.45, maxLife: 1.45,
      update: (e, dt) => {
        const p = 1 - e.life / e.maxLife;
        accDisc.rotation.z += dt * 7.8;
        lensRing.rotation.z -= dt * 5.6;
        photonRing.rotation.y += dt * 6.5;
        photonRing.rotation.x += dt * 4.2;
        groundShadow.rotation.z += dt * 2.8;

        // Spiral debris inward as singularity builds -> collapses rapidly before detonation!
        const collapseT = e.life > 0.32 && e.life < 0.50 ? (0.50 - e.life) / 0.18 : 0;
        const sc = collapseT > 0
          ? Math.max(0.18, (1.28 - collapseT * 1.1))
          : (0.62 + Math.min(1, p / 0.65) * 0.68);
        if (!detonated) vortex.scale.setScalar(sc);

        for (let di = 0; di < debrisItems.length; di++) {
          const item = debrisItems[di];
          item.ang += dt * (4.2 + p * 6.0);
          const curR = item.rad * (1 - collapseT * 0.72);
          item.mesh.position.set(Math.cos(item.ang) * curR, item.yOff * (1 - collapseT * 0.7), Math.sin(item.ang) * curR);
          item.mesh.rotation.x += dt * 7;
          item.mesh.rotation.y += dt * 5;
        }

        // Continuous inward violet suction streaks pulling toward event horizon!
        suckTick += dt;
        if (!detonated && suckTick >= 0.08 && this.vfxPool) {
          suckTick = 0;
          const sa = Math.random() * Math.PI * 2;
          const sr = 7.5 + Math.random() * 4.5;
          const startPt = new THREE.Vector3(center.x + Math.cos(sa) * sr, center.y + (Math.random() - 0.5) * 4.2, center.z + Math.sin(sa) * sr);
          const inDir = new THREE.Vector3().subVectors(center, startPt).normalize();
          this.vfxPool.spawnHitSparks(startPt, inDir, Math.random() < 0.4 ? '#38bdf8' : '#a855f7', 4, 0.85);
        }

        if (target && target.hp > 0 && target.pos.distanceTo(center) < 22 && e.life > 0.35) {
          const pull = new THREE.Vector3().subVectors(center, target.pos).setY(0).normalize();
          target.pos.addScaledVector(pull, dt * 16);
        }

        // CATACLYSMIC ECLIPSE SUPERNOVA!
        if (!detonated && e.life <= 0.32) {
          detonated = true;
          vortex.visible = false;
          window.AnimeArena.sound.play('explosion');
          this.spawnExplosionDome(center, '#7e22ce', 12.0);
          this.spawnCrater(new THREE.Vector3(center.x, 0, center.z), 11.5, 0x9333ea);
          this.spawnRockDebris(new THREE.Vector3(center.x, 0, center.z), 16, 20);

          // Towering Vertical Abyssal Violet-Black Sky-Pillar!
          const pillarGrp = new THREE.Group();
          pillarGrp.position.set(center.x, 0, center.z);
          const pOuterMat = new THREE.MeshBasicMaterial({ color: 0x0b021a, transparent: true, opacity: 0.88, side: THREE.DoubleSide, depthWrite: false });
          const pMidMat = new THREE.MeshBasicMaterial({ color: 0x9333ea, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false, toneMapped: false });
          const pCoreMat = new THREE.MeshBasicMaterial({ color: 0xf5f0ff, transparent: true, opacity: 0.96, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false, toneMapped: false });
          const pOuter = new THREE.Mesh(new THREE.CylinderGeometry(4.8, 6.2, 48, 20, 1, true), pOuterMat);
          pOuter.position.y = 24;
          const pMid = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 4.4, 48, 18, 1, true), pMidMat);
          pMid.position.y = 24;
          const pCore = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 2.2, 48, 14, 1, true), pCoreMat);
          pCore.position.y = 24;
          pillarGrp.add(pOuter, pMid, pCore);
          this.scene.add(pillarGrp);
          this.effects.push({
            mesh: pillarGrp,
            life: 0.82,
            maxLife: 0.82,
            update: (pe) => {
              const pr = pe.life / pe.maxLife;
              const grow = 0.85 + (1 - pr) * 1.15;
              pillarGrp.scale.set(grow, 1, grow);
              pOuterMat.opacity = pr * 0.88;
              pMidMat.opacity = pr * 0.85;
              pCoreMat.opacity = pr * 0.96;
            }
          });

          // Triple Concentric Shockwave Rings + Massive Pooled Supernova Sparks + Wide Dust Wave!
          if (this.vfxPool) {
            const gPt = new THREE.Vector3(center.x, 0.2, center.z);
            this.vfxPool.spawnShockwaveRing(gPt, 0x7e22ce, 24.0, 0.72);
            this.vfxPool.spawnShockwaveRing(gPt.clone().add(new THREE.Vector3(0, 0.08, 0)), 0xc084fc, 18.0, 0.56);
            this.vfxPool.spawnShockwaveRing(gPt.clone().add(new THREE.Vector3(0, 0.16, 0)), 0x38bdf8, 13.0, 0.44);
            this.vfxPool.spawnRadialSparks(center, '#c084fc', 28, 1.45);
            this.vfxPool.spawnRadialSparks(center, '#38bdf8', 16, 1.3);
            this.vfxPool.spawnImpactFlash(center, 0xf5f0ff, true);
            this.vfxPool.spawnDustBurst(gPt, 20, { spread: 4.5, speed: 18, colorHex: 0x3b0764, scale: 1.45, duration: 0.85 });
          }
          this.game.addShake(1.28);

          if (target && target.hp > 0 && target.pos.distanceTo(center) < 18) {
            target.blocking = false;
            const out = new THREE.Vector3().subVectors(target.pos, center).setY(0).normalize();
            this.applyDamage(attacker, target, skill.damage * dmgScale, out.multiplyScalar(24).setY(12), 0.95, true);
          }
        }
      }
    });
  }

  // =========================================================================
  // KAIDO — KING OF THE BEASTS (3-FORM ABA MOVESET & CINEMATIC VFX!)
  // Form 0: Base Yonko | Form 1: Hybrid Azure | Form 2: Giant Azure Dragon
  // =========================================================================

  // Helper: Authentic One Piece Black-Crimson Conqueror's Haki Jagged Lightning Bolt!
  spawnConquerorLightning(startPos, endPos, opts = {}) {
    const color = opts.color !== undefined ? opts.color : 0xdc2626;
    const thickness = opts.thickness || 0.22;
    const life = opts.life || 0.36;
    const segs = opts.segs || 9;
    const jitter = opts.jitter !== undefined ? opts.jitter : 1.1;

    const pts = [];
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const j = (i === 0 || i === segs) ? 0 : jitter;
      pts.push(new THREE.Vector3(
        THREE.MathUtils.lerp(startPos.x, endPos.x, t) + (Math.random() - 0.5) * j,
        THREE.MathUtils.lerp(startPos.y, endPos.y, t) + (Math.random() - 0.5) * j,
        THREE.MathUtils.lerp(startPos.z, endPos.z, t) + (Math.random() - 0.5) * j
      ));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const grp = new THREE.Group();
    const glowBolt = new THREE.Mesh(
      new THREE.TubeGeometry(curve, segs * 2, thickness * 1.45, 5, false),
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false
      })
    );
    const blackCore = new THREE.Mesh(
      new THREE.TubeGeometry(curve, segs * 2, thickness * 0.65, 5, false),
      new THREE.MeshBasicMaterial({ color: 0x07010a, transparent: true, opacity: 0.96, depthWrite: false })
    );
    grp.add(glowBolt, blackCore);
    this.scene.add(grp);
    this.effects.push({
      mesh: grp,
      life,
      maxLife: life,
      update: (e) => {
        const r = e.life / e.maxLife;
        glowBolt.material.opacity = r * 0.95;
        blackCore.material.opacity = r * 0.96;
      }
    });
  }

  // Helper: Swirling Orange-Gold Homuragumo Flame Cloud Ring (One Piece Azure Dragon clouds!)
  spawnHomuragumoCloudRing(pos, radius = 5.5, count = 10, duration = 1.2) {
    const grp = new THREE.Group();
    grp.position.copy(pos);
    const puffs = [];
    const cloudMatA = new THREE.MeshBasicMaterial({
      color: 0xf97316,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false
    });
    const cloudMatB = new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0.82,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false
    });
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(0.75 + (i % 3) * 0.25, 1), i % 2 === 0 ? cloudMatA : cloudMatB);
      puff.position.set(Math.cos(a) * radius, Math.sin(a * 2) * 0.65, Math.sin(a) * radius);
      puff.scale.set(1.4, 0.72, 1.4);
      grp.add(puff);
      puffs.push(puff);
    }
    this.scene.add(grp);
    this.effects.push({
      mesh: grp,
      life: duration,
      maxLife: duration,
      update: (e, dt) => {
        const r = e.life / e.maxLife;
        grp.rotation.y += dt * 2.8;
        grp.position.y += dt * 1.4;
        const sc = 0.75 + (1 - r) * 0.65;
        grp.scale.setScalar(sc);
        cloudMatA.opacity = r * 0.72;
        cloudMatB.opacity = r * 0.82;
      }
    });
  }

  // Helper: Emerald-Cyan Crescent Wind-Slash Projectile (Demolition Gust & Kaifu Wind Scythes!)
  spawnKaidoWindCrescent(origin, dir, attacker, target, damage, opts = {}) {
    const scale = opts.scale || 2.8;
    const speed = opts.speed || 48;
    const tiltZ = opts.tiltZ !== undefined ? opts.tiltZ : 0.25;
    const slashGeo = this._getSpatialSlashGeometry();
    const windTex = this.getSjSlashBladeTexture('#e0f2fe', '#10b981');

    const bladeGrp = new THREE.Group();
    const darkMesh = new THREE.Mesh(
      slashGeo,
      new THREE.MeshBasicMaterial({ color: 0x064e3b, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide })
    );
    darkMesh.scale.set(scale * 1.12, 1.0, scale * 0.75);
    const windMesh = new THREE.Mesh(
      slashGeo,
      new THREE.MeshBasicMaterial({
        map: windTex,
        color: new THREE.Color(0x10b981).multiplyScalar(1.65),
        transparent: true,
        opacity: 0.98,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false
      })
    );
    windMesh.scale.set(scale, 1.0, scale * 0.68);
    const coreMesh = new THREE.Mesh(
      slashGeo,
      new THREE.MeshBasicMaterial({
        map: windTex,
        color: new THREE.Color(0xe0f2fe).multiplyScalar(1.85),
        transparent: true,
        opacity: 1.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false
      })
    );
    coreMesh.scale.set(scale * 0.9, 1.0, scale * 0.56);
    coreMesh.position.z = 0.22;

    const innerTilt = new THREE.Group();
    innerTilt.rotation.z = tiltZ;
    innerTilt.add(darkMesh, windMesh, coreMesh);
    bladeGrp.add(innerTilt);
    bladeGrp.position.copy(origin);
    bladeGrp.lookAt(origin.clone().add(dir));
    this.scene.add(bladeGrp);

    this.projectiles.push({
      mesh: bladeGrp,
      owner: attacker,
      target,
      vel: dir.clone().normalize().multiplyScalar(speed),
      homing: opts.homing !== undefined ? opts.homing : 1.6,
      radius: opts.radius || (scale * 0.9),
      damage,
      color: '#10b981',
      life: opts.life || 1.45,
      kbForce: opts.kbForce || 14,
      sjTrail: '#10b981',
      sjDaggerImpact: true
    });
  }

  // Helper: Towering Swirling Azure-Emerald Tornado Cyclone (pulls & shreds enemies!)
  spawnKaidoCyclone(origin, target, attacker, opts = {}) {
    const radius = opts.radius || 6.5;
    const height = opts.height || 18;
    const duration = opts.duration || 2.1;
    const moveVel = opts.moveVel || new THREE.Vector3();
    const tickDmg = opts.tickDmg || 42;
    const spawnWindScythes = !!opts.spawnWindScythes;

    const grp = new THREE.Group();
    grp.position.set(origin.x, 0.12, origin.z);

    const outerConeMat = new THREE.MeshBasicMaterial({
      color: 0x0ea5e9,
      transparent: true,
      opacity: 0.44,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
      toneMapped: false
    });
    const innerConeMat = new THREE.MeshBasicMaterial({
      color: 0x10b981,
      transparent: true,
      opacity: 0.52,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
      toneMapped: false
    });
    const coreConeMat = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
      toneMapped: false
    });

    const outerCone = new THREE.Mesh(new THREE.CylinderGeometry(radius * 1.15, radius * 0.34, height, 18, 1, true), outerConeMat);
    outerCone.position.y = height * 0.5;
    const innerCone = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.78, radius * 0.22, height * 0.96, 16, 1, true), innerConeMat);
    innerCone.position.y = height * 0.48;
    const coreCone = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.32, radius * 0.10, height * 0.92, 12, 1, true), coreConeMat);
    coreCone.position.y = height * 0.46;

    // 6 Orbiting Wind-Blade Rings spiraling around the tornado
    const ringGrp = new THREE.Group();
    for (let i = 0; i < 6; i++) {
      const f = i / 6;
      const rBand = radius * (0.36 + f * 0.85);
      const band = new THREE.Mesh(
        new THREE.TorusGeometry(rBand, 0.16, 6, 24, Math.PI * 1.45),
        new THREE.MeshBasicMaterial({
          color: i % 2 === 0 ? 0x38bdf8 : 0x34d399,
          transparent: true,
          opacity: 0.88,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          toneMapped: false
        })
      );
      band.rotation.x = Math.PI / 2 + (i % 2 === 0 ? 0.18 : -0.18);
      band.position.y = 1.4 + f * (height * 0.82);
      ringGrp.add(band);
    }
    grp.add(outerCone, innerCone, coreCone, ringGrp);
    this.scene.add(grp);

    let tickAcc = 0;
    let dustAcc = 0;
    let scytheAcc = 0;
    this.effects.push({
      mesh: grp,
      life: duration,
      maxLife: duration,
      update: (e, dt) => {
        const r = e.life / e.maxLife;
        const p = 1 - r;
        grp.position.addScaledVector(moveVel, dt);
        grp.position.x = Math.max(-52, Math.min(52, grp.position.x));
        grp.position.z = Math.max(-52, Math.min(52, grp.position.z));
        outerCone.rotation.y += dt * 7.5;
        innerCone.rotation.y -= dt * 11.0;
        ringGrp.rotation.y += dt * 14.0;
        const pop = p < 0.1 ? (p / 0.1) : (r < 0.2 ? r / 0.2 : 1.0);
        grp.scale.set(pop, 0.7 + pop * 0.3, pop);

        dustAcc += dt;
        if (dustAcc >= 0.12 && this.vfxPool) {
          dustAcc = 0;
          this.vfxPool.spawnDustBurst(grp.position, 4, { spread: radius * 0.5, speed: 9.0, colorHex: 0x0c4a6e, scale: 1.0, duration: 0.45 });
        }

        if (spawnWindScythes) {
          scytheAcc += dt;
          if (scytheAcc >= 0.55 && target && target.hp > 0) {
            scytheAcc = 0;
            const sOrigin = grp.position.clone().add(new THREE.Vector3(0, 3.2, 0));
            const sDir = new THREE.Vector3().subVectors(target.pos.clone().add(new THREE.Vector3(0, 1.8, 0)), sOrigin).normalize();
            this.spawnKaidoWindCrescent(sOrigin, sDir, attacker, target, tickDmg * 0.65, { scale: 2.2, speed: 50, life: 1.1 });
          }
        }

        if (target && target.hp > 0) {
          const toC = new THREE.Vector3().subVectors(grp.position, target.pos);
          toC.y = 0;
          const dist = toC.length();
          if (dist < radius * 2.15 && dist > 1.2) {
            target.pos.addScaledVector(toC.normalize(), dt * 12.5);
          }
          tickAcc += dt;
          if (tickAcc >= 0.32 && dist <= radius * 1.45) {
            tickAcc = 0;
            const kb = new THREE.Vector3((Math.random() - 0.5) * 6, 6.5, (Math.random() - 0.5) * 6);
            this.applyDamage(attacker, target, tickDmg, kb, 0.28, e.life < 0.45);
          }
        }
      }
    });
  }

  // --- FORM 0 & FORM 1 M1: HASSAIKAI KANABO 4-HIT CONQUEROR'S HAKI SMASH ---
  doKaidoKanaboM1(attacker, target, skill, fwd, dmgScale) {
    attacker.comboStep = ((attacker.comboStep || 0) % 4) + 1;
    const step = attacker.comboStep;
    const isFinisher = step === 4;
    const isHybrid = (attacker.formIndex || 0) >= 1;

    attacker.anim = 'attack';
    attacker.animTimer = isFinisher ? 0.44 : 0.34;
    attacker.vel.x += fwd.x * (isFinisher ? 11.5 : 6.2);
    attacker.vel.z += fwd.z * (isFinisher ? 11.5 : 6.2);

    window.AnimeArena.sound.play(isFinisher ? 'heavy_hit' : 'swing');

    const reach = (skill.range || (isHybrid ? 11.2 : 9.2)) + (isFinisher ? 1.8 : 0);
    const trailCol = isFinisher ? '#dc2626' : (isHybrid ? '#0ea5e9' : '#9333ea');
    const clubHeight = isHybrid ? 3.2 : 2.3;

    // Heavy Conqueror's Haki Kanabo Swing Ribbon Arc!
    this.spawnLimbTrail(attacker, {
      comboStep: step,
      color: trailCol,
      radius: isFinisher ? (isHybrid ? 4.4 : 3.5) : (isHybrid ? 3.4 : 2.7),
      height: clubHeight,
      fwdOffset: isHybrid ? 1.5 : 1.1,
      duration: 0.17,
      isFinisher
    });

    // Crackling Black-Crimson Conqueror's Haki arc along the club sweep!
    const right = new THREE.Vector3(Math.cos(attacker.yaw), 0, -Math.sin(attacker.yaw));
    const sweepStart = attacker.pos.clone().addScaledVector(right, step % 2 === 0 ? -3.0 : 3.0).addScaledVector(fwd, 2.2).add(new THREE.Vector3(0, clubHeight, 0));
    const sweepEnd = attacker.pos.clone().addScaledVector(right, step % 2 === 0 ? 3.0 : -3.0).addScaledVector(fwd, reach * 0.65).add(new THREE.Vector3(0, clubHeight - 0.5, 0));
    this.spawnConquerorLightning(sweepStart, sweepEnd, { color: isFinisher ? 0xdc2626 : (isHybrid ? 0x0ea5e9 : 0x9333ea), thickness: isFinisher ? 0.28 : 0.18, life: 0.24 });

    if (isFinisher) {
      this.triggerHeavyAttackGroundVFX(attacker, isHybrid ? 0x0ea5e9 : 0xdc2626, isHybrid ? 1.45 : 1.2);
    }

    if (target && target.hp > 0) {
      const toTarget = new THREE.Vector3().subVectors(target.pos, attacker.pos);
      const horiz = new THREE.Vector3(toTarget.x, 0, toTarget.z);
      const dist = horiz.length();
      const facingDot = dist > 0.01 ? horiz.clone().normalize().dot(fwd) : 1;
      if (dist <= reach + 1.6 && Math.abs(toTarget.y) <= 7.0 && (dist < 3.4 || facingDot > 0.18)) {
        const dmg = (skill.damage || 64) * (isFinisher ? 1.52 : 1.0) * dmgScale;
        const kb = fwd.clone().multiplyScalar(isFinisher ? 24 : 9.5);
        kb.y = isFinisher ? 8.5 : 2.6;
        const hitPt = target.pos.clone().add(new THREE.Vector3(0, 1.9, 0));
        this.applyDamage(attacker, target, dmg, kb, isFinisher ? 0.48 : 0.18, isFinisher);
        if (this.vfxPool) {
          this.vfxPool.spawnHitSparks(hitPt, fwd, isFinisher ? '#dc2626' : trailCol, isFinisher ? 22 : 16, isFinisher ? 1.35 : 1.05);
          this.vfxPool.spawnImpactFlash(hitPt, isFinisher ? 0xfca5a5 : 0xe9d5ff, isFinisher);
          if (isFinisher) {
            this.vfxPool.spawnShockwaveRing(hitPt, 0xdc2626, 8.2, 0.34, fwd);
          }
        }
        attacker.energy = Math.min(attacker.maxEnergy, attacker.energy + 10);
      }
    }
  }

  // --- FORM 0 [1]: THUNDER BAGUA (Blinding High-Speed Conqueror's Lightning Blitz Dash + Horizontal Smash!) ---
  doKaidoThunderBagua(attacker, target, fwd, skill, dmgScale) {
    window.AnimeArena.sound.play('teleport');
    this.game.showSkillBanner('KAIDO: THUNDER BAGUA — LÔI MINH BÁT QUÁI!', '#9333ea');
    attacker.anim = 'dash';
    attacker.animTimer = 0.52;
    const startPos = attacker.pos.clone();
    const dashDist = Math.min(22, (skill.range || 28) * 0.78);
    const destX = Math.max(-52, Math.min(52, startPos.x + fwd.x * dashDist));
    const destZ = Math.max(-52, Math.min(52, startPos.z + fwd.z * dashDist));
    const endPos = new THREE.Vector3(destX, startPos.y, destZ);

    // 3 Dark-Violet / Crimson Conqueror's Afterimages along dash path
    for (let k = 0; k < 3; k++) {
      this.spawnAfterimage({ pos: new THREE.Vector3().lerpVectors(startPos, endPos, k * 0.34), yaw: attacker.yaw }, k === 2 ? 0xdc2626 : 0x7c3aed);
    }

    // Twin Jagged Black-Crimson Conqueror's Lightning Bolts spanning entire dash path!
    this.spawnConquerorLightning(startPos.clone().add(new THREE.Vector3(0, 2.2, 0)), endPos.clone().add(new THREE.Vector3(0, 2.2, 0)), { color: 0xdc2626, thickness: 0.32, life: 0.46, segs: 12, jitter: 1.5 });
    this.spawnConquerorLightning(startPos.clone().add(new THREE.Vector3(0, 1.4, 0)), endPos.clone().add(new THREE.Vector3(0, 2.8, 0)), { color: 0x9333ea, thickness: 0.24, life: 0.42, segs: 12, jitter: 1.4 });

    attacker.pos.x = destX;
    attacker.pos.z = destZ;

    // Massive Guard-Breaking Horizontal Kanabo Shockwave Smash!
    const smashPt = endPos.clone().add(new THREE.Vector3(fwd.x * 2.2, 2.1, fwd.z * 2.2));
    this.spawnLimbTrail(attacker, { color: '#dc2626', radius: 4.5, height: 2.3, tiltZ: 0.08, duration: 0.20, isFinisher: true });
    if (this.vfxPool) {
      this.vfxPool.spawnShockwaveRing(smashPt, 0xdc2626, 11.5, 0.38, fwd);
      this.vfxPool.spawnShockwaveRing(new THREE.Vector3(endPos.x, 0.2, endPos.z), 0x9333ea, 13.0, 0.45);
      this.vfxPool.spawnDustBurst(endPos, 14, { spread: 2.2, speed: 12, colorHex: 0x4c1d95, scale: 1.15, duration: 0.56 });
      this.vfxPool.spawnHitSparks(smashPt, fwd, '#dc2626', 22, 1.3);
      this.vfxPool.spawnImpactFlash(smashPt, 0xfef08a, true);
    }
    this.game.addShake(0.85);

    if (target && target.hp > 0) {
      const seg = new THREE.Line3(startPos, endPos);
      const closest = new THREE.Vector3();
      seg.closestPointToPoint(target.pos, true, closest);
      if (closest.distanceTo(target.pos) < 6.2 || endPos.distanceTo(target.pos) < 8.5) {
        target.blocking = false;
        this.applyDamage(attacker, target, skill.damage * dmgScale, fwd.clone().multiplyScalar(28).setY(8), 0.72, true);
      }
    }
  }

  // --- FORM 0 [2]: DEMOLITION GUST (Ground Stomp + 3 Giant Emerald-Cyan Wind-Slash Crescents!) ---
  doKaidoDemolitionGust(attacker, target, fwd, skill, dmgScale) {
    window.AnimeArena.sound.play('rasengan');
    this.game.showSkillBanner('KAIDO: DEMOLITION GUST — HOẠI PHONG!', '#10b981');
    attacker.anim = 'attack';
    attacker.animTimer = 0.55;

    if (this.vfxPool) {
      this.vfxPool.spawnShockwaveRing(new THREE.Vector3(attacker.pos.x, 0.18, attacker.pos.z), 0x10b981, 11.5, 0.42);
      this.vfxPool.spawnDustBurst(attacker.pos, 12, { spread: 2.0, speed: 11.5, colorHex: 0x065f46, scale: 1.1, duration: 0.54 });
    }
    this.spawnLimbTrail(attacker, { color: '#10b981', radius: 3.8, height: 2.2, tiltZ: 0.12, duration: 0.18, isFinisher: true });
    this.game.addShake(0.45);

    [-0.22, 0, 0.22].forEach((offset, idx) => {
      const ang = attacker.yaw + offset;
      const dir = new THREE.Vector3(Math.sin(ang), 0, Math.cos(ang)).normalize();
      const origin = attacker.pos.clone().addScaledVector(dir, 2.6).add(new THREE.Vector3(0, 2.2, 0));
      this.spawnKaidoWindCrescent(origin, dir, attacker, target, (skill.damage * 0.52) * dmgScale, {
        scale: idx === 1 ? 3.4 : 2.8,
        speed: 46,
        tiltZ: (idx - 1) * 0.35,
        homing: 1.2,
        kbForce: 15
      });
    });
  }

  // --- FORM 0 [3]: BELLOWING THUNDER (Double Ground Stomp Shockwaves -> Upward Crimson-Black Kanabo Launch!) ---
  doKaidoBellowingThunder(attacker, target, fwd, skill, dmgScale) {
    window.AnimeArena.sound.play('heavy_hit');
    this.game.showSkillBanner('KAIDO: BELLOWING THUNDER — LÔI GẦM!', '#dc2626');
    attacker.anim = 'skill';
    attacker.animTimer = 0.68;

    // Stomp 1 & Stomp 2 shockwaves shaking the arena floor!
    const stompGround = new THREE.Vector3(attacker.pos.x, 0.18, attacker.pos.z);
    if (this.vfxPool) {
      this.vfxPool.spawnShockwaveRing(stompGround, 0xdc2626, 12.5, 0.45);
      this.vfxPool.spawnDustBurst(stompGround, 12, { spread: 2.2, speed: 12, colorHex: 0x450a0a, scale: 1.15, duration: 0.56 });
    }
    this.game.addShake(0.65);

    setTimeout(() => {
      if (attacker.hp <= 0) return;
      window.AnimeArena.sound.play('explosion');
      attacker.anim = 'attack';
      attacker.animTimer = 0.42;
      const hitCenter = attacker.pos.clone().addScaledVector(fwd, 4.2);
      this.spawnCrater(hitCenter, 6.2, 0xdc2626);
      this.spawnRockDebris(hitCenter, 12, 16);
      this.spawnLimbTrail(attacker, { color: '#dc2626', radius: 4.2, height: 2.5, tiltZ: 1.22, tiltX: -0.35, duration: 0.20, isFinisher: true });
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        this.spawnConquerorLightning(
          hitCenter.clone().add(new THREE.Vector3(Math.cos(a) * 2.5, 0.3, Math.sin(a) * 2.5)),
          hitCenter.clone().add(new THREE.Vector3(Math.cos(a) * 4.5, 11.5, Math.sin(a) * 4.5)),
          { color: i % 2 === 0 ? 0xdc2626 : 0x9333ea, thickness: 0.26, life: 0.42 }
        );
      }
      if (this.vfxPool) {
        this.vfxPool.spawnShockwaveRing(new THREE.Vector3(hitCenter.x, 0.2, hitCenter.z), 0xdc2626, 15.0, 0.48);
        this.vfxPool.spawnShockwaveRing(new THREE.Vector3(hitCenter.x, 0.26, hitCenter.z), 0x9333ea, 10.5, 0.36);
        this.vfxPool.spawnHitSparks(hitCenter.clone().add(new THREE.Vector3(0, 2.0, 0)), new THREE.Vector3(0, 1, 0), '#dc2626', 22, 1.35);
      }
      this.game.addShake(0.92);
      if (target && target.hp > 0 && attacker.pos.distanceTo(target.pos) <= (skill.range || 20)) {
        target.blocking = false;
        this.applyDamage(attacker, target, skill.damage * dmgScale, fwd.clone().multiplyScalar(14).setY(16.5), 0.78, true);
      }
    }, 220);
  }

  // --- FORM 0 [4]: CONQUEROR'S HAKI BURST (Towering Black-Crimson Haki Dome + 12 Crackling Lightning Bolts!) ---
  doKaidoConquerorSlam(attacker, target, skill, dmgScale) {
    window.AnimeArena.sound.play('arise');
    this.game.showSkillBanner("CONQUEROR'S HAKI — BÁ VƯƠNG KHÍ!!", '#e11d48');
    attacker.anim = 'ultimate';
    attacker.animTimer = 0.82;
    const center = attacker.pos.clone();
    const radius = skill.range || 22;

    const domeGrp = new THREE.Group();
    domeGrp.position.set(center.x, 0.15, center.z);
    const outerDome = new THREE.Mesh(
      new THREE.SphereGeometry(1, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xe11d48, transparent: true, opacity: 0.62, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false, toneMapped: false })
    );
    const voidDome = new THREE.Mesh(
      new THREE.SphereGeometry(0.86, 20, 14, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0x09010b, transparent: true, opacity: 0.78, side: THREE.DoubleSide, depthWrite: false })
    );
    domeGrp.add(voidDome, outerDome);
    this.scene.add(domeGrp);
    this.effects.push({
      mesh: domeGrp,
      life: 0.72,
      maxLife: 0.72,
      update: (e) => {
        const p = 1 - e.life / e.maxLife;
        const sc = 2.0 + (1 - Math.pow(1 - p, 2.2)) * (radius * 0.85);
        domeGrp.scale.setScalar(sc);
        outerDome.material.opacity = (1 - p) * 0.62;
        voidDome.material.opacity = (1 - p) * 0.78;
      }
    });

    // 12 Crackling Jagged Black-Crimson Conqueror's Lightning Bolts radiating outward!
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const dist = radius * (0.65 + (i % 3) * 0.18);
      this.spawnConquerorLightning(
        center.clone().add(new THREE.Vector3(0, 2.4, 0)),
        center.clone().add(new THREE.Vector3(Math.cos(a) * dist, 0.5 + (i % 4) * 2.4, Math.sin(a) * dist)),
        { color: i % 2 === 0 ? 0xe11d48 : 0x7c3aed, thickness: 0.25, life: 0.55, segs: 10, jitter: 1.5 }
      );
    }

    if (this.vfxPool) {
      const fPt = new THREE.Vector3(center.x, 0.2, center.z);
      this.vfxPool.spawnShockwaveRing(fPt, 0xe11d48, radius * 1.25, 0.58);
      this.vfxPool.spawnShockwaveRing(fPt.clone().add(new THREE.Vector3(0, 0.08, 0)), 0x9333ea, radius * 0.9, 0.44);
      this.vfxPool.spawnDustBurst(fPt, 18, { spread: 3.6, speed: 16, colorHex: 0x450a0a, scale: 1.35, duration: 0.72 });
      this.vfxPool.spawnRadialSparks(center.clone().add(new THREE.Vector3(0, 2.4, 0)), '#e11d48', 26, 1.35);
    }
    this.game.addShake(0.95);

    if (target && target.hp > 0 && center.distanceTo(target.pos) <= radius) {
      target.blocking = false;
      const push = new THREE.Vector3().subVectors(target.pos, center).setY(0);
      if (push.lengthSq() < 0.01) push.set(0, 0, 1);
      push.normalize();
      this.applyDamage(attacker, target, skill.damage * dmgScale, push.multiplyScalar(26).setY(10), 1.05, true);
    }
  }

  // --- FORM 0 [5 Ult]: KOSANZE RAGNARAKU! (Airborne Spinning Leap -> Meteor Conqueror's Kanabo Slam + Sky Pillar!) ---
  doKaidoRagnarok(attacker, target, fwd, skill, dmgScale) {
    window.AnimeArena.sound.play('transform');
    this.game.showSkillBanner('KOSANZE RAGNARAKU — HÀNG TAM THẾ DẪN NẠI LẠC!!', '#dc2626');
    attacker.anim = 'ultimate';
    attacker.animTimer = 1.25;
    attacker.invulnerable = Math.max(attacker.invulnerable || 0, 0.72);

    const slamPos = (target && target.hp > 0 && attacker.pos.distanceTo(target.pos) <= (skill.range || 32))
      ? target.pos.clone()
      : attacker.pos.clone().addScaledVector(fwd, 14);
    slamPos.x = Math.max(-50, Math.min(50, slamPos.x));
    slamPos.z = Math.max(-50, Math.min(50, slamPos.z));

    const startPos = attacker.pos.clone();
    // Leap arc spinning in blinding Conqueror's Haki lightning!
    const leapTracker = new THREE.Group();
    const spinHalo = new THREE.Mesh(
      new THREE.TorusGeometry(3.2, 0.24, 8, 28),
      new THREE.MeshBasicMaterial({ color: 0xdc2626, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })
    );
    leapTracker.add(spinHalo);
    this.scene.add(leapTracker);

    let slammed = false;
    this.effects.push({
      mesh: leapTracker,
      life: 0.62,
      maxLife: 0.62,
      update: (e, dt) => {
        const p = 1 - e.life / e.maxLife;
        if (p < 0.76) {
          const t = p / 0.76;
          attacker.pos.x = THREE.MathUtils.lerp(startPos.x, slamPos.x, t);
          attacker.pos.z = THREE.MathUtils.lerp(startPos.z, slamPos.z, t);
          attacker.pos.y = Math.sin(t * Math.PI) * 11.5;
          attacker.vel.set(0, 0, 0);
          leapTracker.position.copy(attacker.pos).add(new THREE.Vector3(0, 2.2, 0));
          spinHalo.rotation.x += dt * 18;
          spinHalo.rotation.y += dt * 14;
        } else if (!slammed) {
          slammed = true;
          attacker.pos.set(slamPos.x, 0, slamPos.z);
          attacker.vel.set(0, 0, 0);
          window.AnimeArena.sound.play('explosion');
          this.spawnCrater(slamPos, 11.5, 0xdc2626);
          this.spawnRockDebris(slamPos, 20, 22);
          this.spawnExplosionDome(slamPos.clone().add(new THREE.Vector3(0, 1.0, 0)), '#dc2626', 11.0);

          // Towering Vertical Conqueror's Haki Sky-Pillar!
          const pillarGrp = new THREE.Group();
          pillarGrp.position.set(slamPos.x, 0, slamPos.z);
          const pOuter = new THREE.Mesh(
            new THREE.CylinderGeometry(4.2, 5.8, 46, 18, 1, true),
            new THREE.MeshBasicMaterial({ color: 0xdc2626, transparent: true, opacity: 0.78, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false, toneMapped: false })
          );
          pOuter.position.y = 23;
          const pCore = new THREE.Mesh(
            new THREE.CylinderGeometry(1.5, 2.6, 46, 12, 1, true),
            new THREE.MeshBasicMaterial({ color: 0x09010b, transparent: true, opacity: 0.88, side: THREE.DoubleSide, depthWrite: false })
          );
          pCore.position.y = 23;
          pillarGrp.add(pCore, pOuter);
          this.scene.add(pillarGrp);
          this.effects.push({
            mesh: pillarGrp,
            life: 0.85,
            maxLife: 0.85,
            update: (pe) => {
              const pr = pe.life / pe.maxLife;
              pillarGrp.scale.set(0.85 + (1 - pr) * 1.1, 1, 0.85 + (1 - pr) * 1.1);
              pOuter.material.opacity = pr * 0.78;
              pCore.material.opacity = pr * 0.88;
            }
          });

          for (let li = 0; li < 6; li++) {
            const la = (li / 6) * Math.PI * 2;
            this.spawnConquerorLightning(
              slamPos.clone().add(new THREE.Vector3(0, 2.0, 0)),
              slamPos.clone().add(new THREE.Vector3(Math.cos(la) * 14, 6 + (li % 3) * 4, Math.sin(la) * 14)),
              { color: li % 2 === 0 ? 0xdc2626 : 0x9333ea, thickness: 0.30, life: 0.55 }
            );
          }
          if (this.vfxPool) {
            const gPt = new THREE.Vector3(slamPos.x, 0.22, slamPos.z);
            this.vfxPool.spawnShockwaveRing(gPt, 0xdc2626, 22.0, 0.68);
            this.vfxPool.spawnShockwaveRing(gPt.clone().add(new THREE.Vector3(0, 0.08, 0)), 0xf97316, 16.0, 0.52);
            this.vfxPool.spawnDustBurst(gPt, 20, { spread: 4.5, speed: 18, colorHex: 0x450a0a, scale: 1.45, duration: 0.82 });
            this.vfxPool.spawnRadialSparks(slamPos.clone().add(new THREE.Vector3(0, 2.0, 0)), '#dc2626', 28, 1.45);
            this.vfxPool.spawnImpactFlash(slamPos.clone().add(new THREE.Vector3(0, 2.0, 0)), 0xfef08a, true);
          }
          this.game.addShake(1.3);

          if (target && target.hp > 0 && target.pos.distanceTo(slamPos) <= 13.5) {
            target.blocking = false;
            const out = new THREE.Vector3().subVectors(target.pos, slamPos).setY(0);
            if (out.lengthSq() < 0.01) out.copy(fwd);
            else out.normalize();
            this.applyDamage(attacker, target, skill.damage * dmgScale, out.multiplyScalar(28).setY(14), 1.05, true);
          }
        }
      }
    });
  }

  // --- FORM 1 [1]: DEATH DESTROYER THUNDER BAGUA (Hyper-Velocity Azure-Crimson Blitz + Delayed Thunder Detonation!) ---
  doKaidoDeathDestroyer(attacker, target, fwd, skill, dmgScale) {
    window.AnimeArena.sound.play('teleport');
    this.game.showSkillBanner('DEATH DESTROYER THUNDER BAGUA — ĐẠI OAI ĐỨC!!', '#dc2626');
    attacker.anim = 'dash';
    attacker.animTimer = 0.60;
    const startPos = attacker.pos.clone();
    const dashDist = Math.min(28, (skill.range || 34) * 0.82);
    const destX = Math.max(-52, Math.min(52, startPos.x + fwd.x * dashDist));
    const destZ = Math.max(-52, Math.min(52, startPos.z + fwd.z * dashDist));
    const endPos = new THREE.Vector3(destX, startPos.y, destZ);

    // 4 Glowing Azure Afterimages
    for (let k = 0; k < 4; k++) {
      this.spawnAfterimage({ pos: new THREE.Vector3().lerpVectors(startPos, endPos, k * 0.28), yaw: attacker.yaw }, k % 2 === 0 ? 0x0ea5e9 : 0xdc2626);
    }

    // Twin Crossed Black-Crimson & Azure Conqueror's Lightning Bolts!
    this.spawnConquerorLightning(startPos.clone().add(new THREE.Vector3(0, 3.0, 0)), endPos.clone().add(new THREE.Vector3(0, 2.2, 0)), { color: 0xdc2626, thickness: 0.36, life: 0.56, segs: 14, jitter: 1.8 });
    this.spawnConquerorLightning(startPos.clone().add(new THREE.Vector3(0, 1.5, 0)), endPos.clone().add(new THREE.Vector3(0, 3.6, 0)), { color: 0x0ea5e9, thickness: 0.28, life: 0.52, segs: 14, jitter: 1.6 });

    attacker.pos.x = destX;
    attacker.pos.z = destZ;

    const hitMid = new THREE.Vector3().lerpVectors(startPos, endPos, 0.55);
    this.spawnLimbTrail(attacker, { color: '#dc2626', radius: 5.0, height: 3.1, tiltZ: 0.14, duration: 0.22, isFinisher: true });
    if (this.vfxPool) {
      this.vfxPool.spawnShockwaveRing(endPos.clone().add(new THREE.Vector3(0, 2.8, 0)), 0xdc2626, 13.5, 0.42, fwd);
      this.vfxPool.spawnDustBurst(endPos, 16, { spread: 2.8, speed: 14, colorHex: 0x0369a1, scale: 1.25, duration: 0.62 });
    }
    this.game.addShake(1.0);

    let hitEnemy = false;
    if (target && target.hp > 0) {
      const seg = new THREE.Line3(startPos, endPos);
      const closest = new THREE.Vector3();
      seg.closestPointToPoint(target.pos, true, closest);
      if (closest.distanceTo(target.pos) < 7.2 || endPos.distanceTo(target.pos) < 9.5) {
        hitEnemy = true;
        target.blocking = false;
        this.applyDamage(attacker, target, (skill.damage * 0.55) * dmgScale, fwd.clone().multiplyScalar(18).setY(5), 0.55, true);
      }
    }

    // Delayed Thunder Detonation!
    const detPos = hitEnemy && target ? target.pos.clone() : hitMid;
    setTimeout(() => {
      window.AnimeArena.sound.play('explosion');
      this.spawnSkyLightning(detPos, 0xdc2626);
      this.spawnExplosionDome(detPos.clone().add(new THREE.Vector3(0, 1.5, 0)), '#dc2626', 8.5);
      if (this.vfxPool) {
        this.vfxPool.spawnShockwaveRing(new THREE.Vector3(detPos.x, 0.2, detPos.z), 0x0ea5e9, 16.0, 0.48);
        this.vfxPool.spawnRadialSparks(detPos.clone().add(new THREE.Vector3(0, 2.0, 0)), '#dc2626', 24, 1.35);
      }
      this.game.addShake(0.95);
      if (target && target.hp > 0 && target.pos.distanceTo(detPos) <= 12.0) {
        target.blocking = false;
        this.applyDamage(attacker, target, (skill.damage * 0.50) * dmgScale, fwd.clone().multiplyScalar(28).setY(10), 0.72, true);
      }
    }, 260);
  }

  // --- FORM 1 [2] & FORM 2 [1]: HYBRID BORO BREATH / GIANT AZURE DRAGON BORO BREATH! ---
  doKaidoBoroBreath(attacker, target, fwd, skill, dmgScale, isGiantDragon = false) {
    window.AnimeArena.sound.play('transform');
    this.game.showSkillBanner(isGiantDragon ? 'BORO BREATH — LONG TỨC HỦY DIỆT!!' : 'HYBRID BORO BREATH — NHIỆT TỨC!', '#f97316');
    attacker.anim = 'cast_beam';
    attacker.animTimer = isGiantDragon ? 1.25 : 0.95;

    const mouthOffsetFwd = isGiantDragon ? 8.5 : 2.2;
    const mouthHeight = isGiantDragon ? 4.6 : 3.6;
    const chargeOrigin = attacker.pos.clone().add(new THREE.Vector3(fwd.x * mouthOffsetFwd, mouthHeight, fwd.z * mouthOffsetFwd));

    // Phase 1: Blazing Fiery Orange-Gold Mouth Charge Orb (0.22s)!
    const chargeOrb = new THREE.Group();
    chargeOrb.position.copy(chargeOrigin);
    const orbCore = new THREE.Mesh(
      new THREE.SphereGeometry(isGiantDragon ? 1.85 : 1.05, 16, 14),
      new THREE.MeshBasicMaterial({ color: 0xfffbeb, toneMapped: false })
    );
    const orbOuter = new THREE.Mesh(
      new THREE.SphereGeometry(isGiantDragon ? 2.75 : 1.55, 16, 14),
      new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.78, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })
    );
    chargeOrb.add(orbCore, orbOuter);
    this.scene.add(chargeOrb);
    this.effects.push({
      mesh: chargeOrb,
      life: 0.24,
      maxLife: 0.24,
      update: (e) => {
        const p = 1 - e.life / e.maxLife;
        chargeOrb.scale.setScalar(0.25 + p * 1.15);
      }
    });
    if (this.vfxPool) {
      this.vfxPool.spawnRadialSparks(chargeOrigin, '#f97316', 14, 0.9);
    }

    // Phase 2: Roaring Multi-Layered Fire Plasma Dragon Cannon!
    setTimeout(() => {
      if (attacker.hp <= 0) return;
      window.AnimeArena.sound.play('beam');
      const liveFwd = new THREE.Vector3(Math.sin(attacker.yaw), 0, Math.cos(attacker.yaw)).normalize();
      const origin = attacker.pos.clone().add(new THREE.Vector3(liveFwd.x * mouthOffsetFwd, mouthHeight, liveFwd.z * mouthOffsetFwd));
      const length = skill.range || (isGiantDragon ? 58 : 46);
      const radius = isGiantDragon ? 3.2 : 1.95;
      const duration = isGiantDragon ? 1.12 : 0.88;

      const beamGrp = new THREE.Group();
      beamGrp.position.copy(origin);
      beamGrp.rotation.y = attacker.yaw;

      const outerGeo = new THREE.CylinderGeometry(radius * 1.32, radius * 1.08, length, 18, 1, true);
      outerGeo.rotateX(Math.PI / 2);
      outerGeo.translate(0, 0, length * 0.5);
      const outerFlame = new THREE.Mesh(
        outerGeo,
        new THREE.MeshBasicMaterial({ color: 0xdc2626, transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false, toneMapped: false })
      );

      const midGeo = new THREE.CylinderGeometry(radius * 0.94, radius * 0.78, length, 16, 1, true);
      midGeo.rotateX(Math.PI / 2);
      midGeo.translate(0, 0, length * 0.5);
      const midFlame = new THREE.Mesh(
        midGeo,
        new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.90, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false, toneMapped: false })
      );

      const coreGeo = new THREE.CylinderGeometry(radius * 0.48, radius * 0.38, length, 12);
      coreGeo.rotateX(Math.PI / 2);
      coreGeo.translate(0, 0, length * 0.5);
      const coreBeam = new THREE.Mesh(
        coreGeo,
        new THREE.MeshBasicMaterial({ color: 0xfffbeb, transparent: true, opacity: 0.98, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })
      );

      // Spiraling Flame-Helix Ribbons
      const helixGrp = new THREE.Group();
      for (let h = 0; h < 2; h++) {
        const pts = [];
        for (let k = 0; k <= 24; k++) {
          const t = k / 24;
          const a = h * Math.PI + t * Math.PI * 6.0;
          const hr = radius * (1.26 + Math.sin(t * Math.PI) * 0.35);
          pts.push(new THREE.Vector3(Math.cos(a) * hr, Math.sin(a) * hr, t * length));
        }
        helixGrp.add(new THREE.Mesh(
          new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 32, isGiantDragon ? 0.36 : 0.22, 6, false),
          new THREE.MeshBasicMaterial({ color: h === 0 ? 0xfde047 : 0xea580c, transparent: true, opacity: 0.94, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })
        ));
      }

      // 3 (Hybrid) or 5 (Giant Dragon) Expanding Fire Muzzle Rings!
      const ringCount = isGiantDragon ? 5 : 3;
      const rings = [];
      for (let r = 0; r < ringCount; r++) {
        const rMesh = new THREE.Mesh(
          new THREE.TorusGeometry(radius * (1.15 + r * 0.32), isGiantDragon ? 0.24 : 0.15, 8, 28),
          new THREE.MeshBasicMaterial({ color: r % 2 === 0 ? 0xfde047 : 0xf97316, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })
        );
        rMesh.position.z = 0.6 + r * (isGiantDragon ? 3.2 : 2.6);
        beamGrp.add(rMesh);
        rings.push(rMesh);
      }

      beamGrp.add(outerFlame, midFlame, coreBeam, helixGrp);
      this.scene.add(beamGrp);

      let hitApplied = false;
      let wakeAcc = 0;
      this.effects.push({
        mesh: beamGrp,
        life: duration,
        maxLife: duration,
        update: (e, dt) => {
          const ratio = e.life / e.maxLife;
          const p = 1 - ratio;
          const pulse = 0.88 + Math.sin(e.life * 42) * 0.16;
          const wSc = pulse * Math.min(1, ratio * 2.3);
          beamGrp.scale.set(wSc, wSc, p < 0.1 ? (p / 0.1) : 1.0);
          helixGrp.rotation.z += dt * 15;
          for (let ri = 0; ri < rings.length; ri++) {
            rings[ri].scale.setScalar(0.85 + p * 0.65);
          }

          wakeAcc += dt;
          if (wakeAcc >= 0.09 && this.vfxPool) {
            wakeAcc = 0;
            const dStep = 6 + Math.random() * Math.min(38, length - 6);
            const gPt = new THREE.Vector3(origin.x + liveFwd.x * dStep, 0.24, origin.z + liveFwd.z * dStep);
            this.vfxPool.spawnDustBurst(gPt, 4, { spread: 2.2, speed: 10, colorHex: 0x7c2d12, scale: isGiantDragon ? 1.3 : 1.0, duration: 0.5 });
            this.vfxPool.spawnHitSparks(gPt.clone().add(new THREE.Vector3(0, 2.2, 0)), liveFwd, '#f97316', 7, 1.2);
          }

          if (!hitApplied && target && target.hp > 0) {
            const toT = new THREE.Vector3().subVectors(target.pos, origin);
            const proj = toT.dot(liveFwd);
            if (proj > -2 && proj <= length + 2) {
              const perp = toT.clone().addScaledVector(liveFwd, -proj);
              perp.y *= 0.55;
              if (perp.length() <= radius + 2.8) {
                hitApplied = true;
                target.blocking = false;
                const kb = liveFwd.clone().multiplyScalar(isGiantDragon ? 32 : 24).setY(isGiantDragon ? 11 : 7.5);
                this.applyDamage(attacker, target, skill.damage * dmgScale, kb, isGiantDragon ? 0.88 : 0.68, true);
                const expPt = target.pos.clone().add(new THREE.Vector3(0, 2.2, 0));
                this.spawnExplosionDome(expPt, '#f97316', isGiantDragon ? 12.5 : 8.5);
                if (this.vfxPool) {
                  this.vfxPool.spawnShockwaveRing(new THREE.Vector3(expPt.x, 0.22, expPt.z), 0xf97316, isGiantDragon ? 20 : 13, 0.55);
                }
              }
            }
          }
        }
      });
      if (this.vfxPool) {
        this.vfxPool.spawnShockwaveRing(origin, 0xf97316, isGiantDragon ? 11.0 : 7.0, 0.38, liveFwd);
      }
      this.game.addShake(isGiantDragon ? 1.25 : 0.85);
    }, 220);
  }

  // --- FORM 1 [3]: ROARING THUNDER RAGNAROK (Rapid Twin Azure-Crimson Swings -> Overhead Lightning Meteor Slam!) ---
  doKaidoRoaringRagnarok(attacker, target, fwd, skill, dmgScale) {
    window.AnimeArena.sound.play('slash');
    this.game.showSkillBanner('ROARING THUNDER RAGNAROK — CUỒNG LÔI!!', '#7c3aed');
    attacker.anim = 'attack';
    attacker.animTimer = 0.85;

    // Rapid Twin Azure-Crimson Haki Swings!
    [0, 1].forEach((sw) => {
      setTimeout(() => {
        if (attacker.hp <= 0) return;
        window.AnimeArena.sound.play('slash');
        attacker.pos.addScaledVector(fwd, 3.2);
        this.spawnLimbTrail(attacker, {
          color: sw === 0 ? '#0ea5e9' : '#dc2626',
          radius: 4.5,
          height: 3.1,
          tiltZ: sw === 0 ? 0.45 : -0.45,
          mirror: sw === 1,
          duration: 0.18,
          isFinisher: true
        });
        if (target && target.hp > 0 && attacker.pos.distanceTo(target.pos) <= 12.5) {
          this.applyDamage(attacker, target, (skill.damage * 0.24) * dmgScale, fwd.clone().multiplyScalar(6).setY(3), 0.28, false);
        }
      }, sw * 165);
    });

    // Overhead Lightning Meteor Kanabo Slam!
    setTimeout(() => {
      if (attacker.hp <= 0) return;
      window.AnimeArena.sound.play('explosion');
      attacker.anim = 'ultimate';
      attacker.animTimer = 0.55;
      const slamPt = attacker.pos.clone().addScaledVector(fwd, 5.5);
      this.spawnSkyLightning(slamPt, 0x0ea5e9);
      this.spawnSkyLightning(slamPt.clone().add(new THREE.Vector3(1.2, 0, -1.2)), 0xdc2626);
      this.spawnCrater(slamPt, 9.5, 0x7c3aed);
      this.spawnRockDebris(slamPt, 16, 20);
      if (this.vfxPool) {
        const gPt = new THREE.Vector3(slamPt.x, 0.2, slamPt.z);
        this.vfxPool.spawnShockwaveRing(gPt, 0x7c3aed, 18.0, 0.55);
        this.vfxPool.spawnShockwaveRing(gPt.clone().add(new THREE.Vector3(0, 0.08, 0)), 0x0ea5e9, 13.0, 0.42);
        this.vfxPool.spawnDustBurst(gPt, 18, { spread: 3.5, speed: 15, colorHex: 0x3b0764, scale: 1.35, duration: 0.7 });
        this.vfxPool.spawnRadialSparks(slamPt.clone().add(new THREE.Vector3(0, 2.2, 0)), '#dc2626', 24, 1.35);
        this.vfxPool.spawnImpactFlash(slamPt.clone().add(new THREE.Vector3(0, 2.2, 0)), 0xfef08a, true);
      }
      this.game.addShake(1.1);
      if (target && target.hp > 0 && target.pos.distanceTo(slamPt) <= 13.0) {
        target.blocking = false;
        this.applyDamage(attacker, target, (skill.damage * 0.56) * dmgScale, fwd.clone().multiplyScalar(26).setY(12), 0.85, true);
      }
    }, 380);
  }

  // --- FORM 1 [4] & FORM 2 [2]: DRAGON TWISTER DEMOLITION / TRIPLE DRAGON TWISTER! ---
  doKaidoDragonTwister(attacker, target, fwd, skill, dmgScale, isTriple = false) {
    window.AnimeArena.sound.play('rasengan');
    this.game.showSkillBanner(isTriple ? 'TRIPLE DRAGON TWISTER — TAM LONG QUYỂN!!' : 'DRAGON TWISTER — LONG QUYỂN PHONG!', '#0ea5e9');
    attacker.anim = 'skill';
    attacker.animTimer = 0.85;
    this.game.addShake(isTriple ? 0.95 : 0.68);

    if (!isTriple) {
      const center = (target && target.hp > 0 && attacker.pos.distanceTo(target.pos) <= (skill.range || 26))
        ? target.pos.clone()
        : attacker.pos.clone().addScaledVector(fwd, 9.5);
      this.spawnKaidoCyclone(center, target, attacker, {
        radius: 6.8,
        height: 19,
        duration: 2.15,
        moveVel: fwd.clone().multiplyScalar(4.5),
        tickDmg: (skill.damage / 4.2) * dmgScale,
        spawnWindScythes: true
      });
    } else {
      // 3 Massive Towering Azure-Emerald Tornadoes sweeping toward the enemy & firing wind-scythes!
      [-0.48, 0, 0.48].forEach((angOff, idx) => {
        const dir = new THREE.Vector3(Math.sin(attacker.yaw + angOff), 0, Math.cos(attacker.yaw + angOff)).normalize();
        const origin = attacker.pos.clone().addScaledVector(dir, 8.5 + idx * 1.2);
        this.spawnKaidoCyclone(origin, target, attacker, {
          radius: 7.4,
          height: 24,
          duration: 2.45,
          moveVel: dir.multiplyScalar(11.5),
          tickDmg: (skill.damage / 5.5) * dmgScale,
          spawnWindScythes: idx === 1
        });
      });
    }
  }

  // --- FORM 1 [5 Ult]: SKY-SPLITTING BAGUA! (Overhead Sky-Splitting Haki Fissure + Triple Zig-Zag Lightning Blitz -> Supernova!) ---
  doKaidoConquerorSkySplit(attacker, target, fwd, skill, dmgScale) {
    window.AnimeArena.sound.play('arise');
    this.game.showSkillBanner('SKY-SPLITTING BAGUA — HÁO KHÍ XÉ TOẠC BẦU TRỜI!!', '#ef4444');
    attacker.anim = 'ultimate';
    attacker.animTimer = 1.4;
    attacker.invulnerable = Math.max(attacker.invulnerable || 0, 1.05);

    const anchor = (target && target.hp > 0 && attacker.pos.distanceTo(target.pos) <= (skill.range || 40))
      ? target.pos.clone()
      : attacker.pos.clone().addScaledVector(fwd, 16);

    // Colossal Overhead Sky-Splitting Black-Crimson Haki Fissure in the sky!
    const skyFissure = new THREE.Group();
    skyFissure.position.set(anchor.x, 18.5, anchor.z);
    skyFissure.rotation.y = attacker.yaw;
    const fisCore = new THREE.Mesh(
      new THREE.PlaneGeometry(3.2, 48),
      new THREE.MeshBasicMaterial({ color: 0x07010a, transparent: true, opacity: 0.94, side: THREE.DoubleSide, depthWrite: false })
    );
    fisCore.rotation.x = Math.PI / 2;
    const fisGlow = new THREE.Mesh(
      new THREE.PlaneGeometry(7.2, 52),
      new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false, toneMapped: false })
    );
    fisGlow.rotation.x = Math.PI / 2;
    fisGlow.position.y = -0.1;
    skyFissure.add(fisGlow, fisCore);
    this.scene.add(skyFissure);
    this.effects.push({
      mesh: skyFissure,
      life: 1.5,
      maxLife: 1.5,
      update: (e) => {
        const r = e.life / e.maxLife;
        fisCore.material.opacity = r * 0.94;
        fisGlow.material.opacity = r * 0.85;
        skyFissure.scale.set(0.6 + (1 - r) * 0.9, 1, 1);
      }
    });

    // Triple Zig-Zag Conqueror's Lightning Dashes crashing into a Blinding Crimson-Azure Supernova!
    const zigPoints = [
      anchor.clone().add(new THREE.Vector3(-8.5, 0, -5.0)),
      anchor.clone().add(new THREE.Vector3(8.5, 0, 2.0)),
      anchor.clone().add(new THREE.Vector3(0, 0, -3.5))
    ];
    zigPoints.forEach((pt, idx) => {
      setTimeout(() => {
        if (attacker.hp <= 0) return;
        const prev = attacker.pos.clone();
        const nextX = Math.max(-50, Math.min(50, pt.x));
        const nextZ = Math.max(-50, Math.min(50, pt.z));
        const nextPt = new THREE.Vector3(nextX, 0, nextZ);
        this.spawnAfterimage(attacker, idx % 2 === 0 ? 0xef4444 : 0x0ea5e9);
        this.spawnConquerorLightning(prev.clone().add(new THREE.Vector3(0, 3.0, 0)), nextPt.clone().add(new THREE.Vector3(0, 3.0, 0)), {
          color: idx % 2 === 0 ? 0xef4444 : 0x0ea5e9,
          thickness: 0.36,
          life: 0.55,
          segs: 12,
          jitter: 1.8
        });
        attacker.pos.copy(nextPt);
        if (target && target.hp > 0) {
          attacker.yaw = Math.atan2(target.pos.x - attacker.pos.x, target.pos.z - attacker.pos.z);
        }
        window.AnimeArena.sound.play(idx === 2 ? 'explosion' : 'teleport');

        if (idx < 2) {
          if (target && target.hp > 0 && attacker.pos.distanceTo(target.pos) <= 15) {
            this.applyDamage(attacker, target, (skill.damage * 0.22) * dmgScale, new THREE.Vector3(0, 4, 0), 0.45, false);
          }
        } else {
          // Final Blinding Crimson-Azure Supernova Impact!
          const blastPt = target && target.hp > 0 ? target.pos.clone() : anchor;
          this.spawnExplosionDome(blastPt.clone().add(new THREE.Vector3(0, 2.0, 0)), '#ef4444', 13.5);
          this.spawnCrater(blastPt, 12.0, 0xef4444);
          this.spawnSkyLightning(blastPt, 0xef4444);
          this.spawnSkyLightning(blastPt.clone().add(new THREE.Vector3(2.2, 0, 1.5)), 0x0ea5e9);
          if (this.vfxPool) {
            const gPt = new THREE.Vector3(blastPt.x, 0.22, blastPt.z);
            this.vfxPool.spawnShockwaveRing(gPt, 0xef4444, 24.0, 0.70);
            this.vfxPool.spawnShockwaveRing(gPt.clone().add(new THREE.Vector3(0, 0.08, 0)), 0x0ea5e9, 18.0, 0.55);
            this.vfxPool.spawnDustBurst(gPt, 20, { spread: 4.8, speed: 18, colorHex: 0x7f1d1d, scale: 1.5, duration: 0.85 });
            this.vfxPool.spawnRadialSparks(blastPt.clone().add(new THREE.Vector3(0, 2.4, 0)), '#ef4444', 28, 1.45);
            this.vfxPool.spawnImpactFlash(blastPt.clone().add(new THREE.Vector3(0, 2.4, 0)), 0xfff7cc, true);
          }
          this.game.addShake(1.38);
          if (target && target.hp > 0 && target.pos.distanceTo(blastPt) <= 16.0) {
            target.blocking = false;
            const out = new THREE.Vector3().subVectors(target.pos, attacker.pos).setY(0);
            if (out.lengthSq() < 0.01) out.copy(fwd); else out.normalize();
            this.applyDamage(attacker, target, (skill.damage * 0.62) * dmgScale, out.multiplyScalar(32).setY(14), 1.1, true);
          }
        }
      }, idx * 210);
    });
  }

  // --- FORM 2 M1: LONG TRẢO & CUỒNG VĨ (Giant Azure Dragon Claw & Lightning Jaw-Snap Arcs!) ---
  doKaidoDragonBiteM1(attacker, target, skill, fwd, dmgScale) {
    attacker.comboStep = ((attacker.comboStep || 0) % 4) + 1;
    const step = attacker.comboStep;
    const isFinisher = step === 4;

    attacker.anim = 'attack';
    attacker.animTimer = isFinisher ? 0.48 : 0.36;
    attacker.vel.x += fwd.x * (isFinisher ? 13 : 7);
    attacker.vel.z += fwd.z * (isFinisher ? 13 : 7);
    window.AnimeArena.sound.play(isFinisher ? 'explosion' : 'heavy_hit');

    const reach = (skill.range || 14.5) + (isFinisher ? 2.5 : 0);
    const snoutOrigin = attacker.pos.clone().add(new THREE.Vector3(fwd.x * 7.2, 3.8, fwd.z * 7.2));

    // Giant Azure-Flame Claw / Tail-Whip Spatial Slash Arc!
    this.spawnSpatialRiftArc(snoutOrigin, attacker.yaw, fwd, reach * 0.72, {
      tiltZ: step === 1 ? 0.55 : (step === 2 ? -0.55 : (step === 3 ? 0.06 : 0.62)),
      mirror: step === 2,
      width: isFinisher ? 6.8 : 5.4,
      duration: 0.32,
      isFinisher,
      edgeColor: isFinisher ? '#f97316' : '#0ea5e9',
      coreColor: isFinisher ? '#fef08a' : '#e0f2fe',
      shardCount: 6
    });
    if (isFinisher) {
      this.spawnSpatialRiftArc(snoutOrigin, attacker.yaw, fwd, reach * 0.72, {
        tiltZ: -0.62, mirror: true, width: 6.8, duration: 0.32, isFinisher: true, edgeColor: '#38bdf8', coreColor: '#fffbeb', shardCount: 6
      });
      this.triggerHeavyAttackGroundVFX(attacker, 0x38bdf8, 1.5);
    }
    if (this.vfxPool) {
      this.vfxPool.spawnShockwaveRing(snoutOrigin, isFinisher ? 0xf97316 : 0x38bdf8, isFinisher ? 9.5 : 6.2, 0.30, fwd);
      this.vfxPool.spawnRadialSparks(snoutOrigin, isFinisher ? '#f97316' : '#38bdf8', isFinisher ? 20 : 12, 1.2);
    }

    if (target && target.hp > 0) {
      const toT = new THREE.Vector3().subVectors(target.pos, attacker.pos);
      const horiz = new THREE.Vector3(toT.x, 0, toT.z);
      const dist = horiz.length();
      const dot = dist > 0.01 ? horiz.clone().normalize().dot(fwd) : 1;
      if (dist <= reach + 2.0 && (dist < 6.0 || dot > 0.15)) {
        const dmg = (skill.damage || 92) * (isFinisher ? 1.5 : 1.0) * dmgScale;
        const kb = fwd.clone().multiplyScalar(isFinisher ? 28 : 12).setY(isFinisher ? 10 : 3.5);
        this.applyDamage(attacker, target, dmg, kb, isFinisher ? 0.55 : 0.22, isFinisher);
        attacker.energy = Math.min(attacker.maxEnergy, attacker.energy + 10);
      }
    }
  }

  // --- FORM 2 [3]: KAIFU — WIND SCYTHE STORM (Rapid-Fire 7 Razor Emerald-Cyan Wind Blades from Dragon's Jaws!) ---
  doKaidoKaifuBarrage(attacker, target, fwd, skill, dmgScale) {
    this.game.showSkillBanner('KAIFU — BÃO LIỀM PHONG THANH LONG!', '#10b981');
    attacker.anim = 'skill';
    attacker.animTimer = 0.85;
    const count = 7;
    for (let i = 0; i < count; i++) {
      setTimeout(() => {
        if (attacker.hp <= 0) return;
        window.AnimeArena.sound.play('slash');
        const liveFwd = new THREE.Vector3(Math.sin(attacker.yaw), 0, Math.cos(attacker.yaw)).normalize();
        const origin = attacker.pos.clone().add(new THREE.Vector3(liveFwd.x * 8.2, 4.4 + (Math.random() - 0.5) * 1.4, liveFwd.z * 8.2));
        const spread = (i - (count - 1) / 2) * 0.08;
        let dir = new THREE.Vector3(Math.sin(attacker.yaw + spread), -0.06, Math.cos(attacker.yaw + spread)).normalize();
        if (target && target.hp > 0) {
          dir = new THREE.Vector3().subVectors(
            target.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 1.4, 1.8, (Math.random() - 0.5) * 1.4)),
            origin
          ).normalize();
        }
        this.spawnKaidoWindCrescent(origin, dir, attacker, target, (skill.damage / 4.2) * dmgScale, {
          scale: 2.9,
          speed: 58,
          tiltZ: (i % 2 === 0 ? 0.45 : -0.45) + (Math.random() - 0.5) * 0.4,
          homing: 1.9,
          kbForce: 10
        });
      }, i * 85);
    }
  }

  // --- FORM 2 [4]: DRAGON METEOR COIL (Surges Forward Wrapped in Blazing Homuragumo Flame Clouds + Azure Sky-Lightning!) ---
  doKaidoFlameCloudsCrash(attacker, target, fwd, skill, dmgScale) {
    window.AnimeArena.sound.play('transform');
    this.game.showSkillBanner('DRAGON METEOR COIL — THIÊN LONG GIÁNG LÂM!', '#fb923c');
    attacker.anim = 'dash';
    attacker.animTimer = 0.82;
    attacker.invulnerable = Math.max(attacker.invulnerable || 0, 0.55);

    const startPos = attacker.pos.clone();
    const dashDist = Math.min(26, (skill.range || 38) * 0.72);
    const endPos = new THREE.Vector3(
      Math.max(-46, Math.min(46, startPos.x + fwd.x * dashDist)),
      0,
      Math.max(-46, Math.min(46, startPos.z + fwd.z * dashDist))
    );

    // Blazing Homuragumo Flame Cloud Aura & Sky Lightning wrapping the charging Giant Dragon!
    this.spawnHomuragumoCloudRing(startPos.clone().add(new THREE.Vector3(0, 4.2, 0)), 8.5, 12, 1.0);
    const surgeAura = new THREE.Mesh(
      new THREE.ConeGeometry(5.6, 15.0, 14, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.62, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false, toneMapped: false })
    );
    surgeAura.rotation.x = Math.PI / 2;
    const surgeGrp = new THREE.Group();
    surgeGrp.add(surgeAura);
    this.scene.add(surgeGrp);

    let hitDone = false;
    this.effects.push({
      mesh: surgeGrp,
      life: 0.58,
      maxLife: 0.58,
      update: (e, dt) => {
        const p = 1 - e.life / e.maxLife;
        attacker.pos.lerpVectors(startPos, endPos, Math.min(1, p * 1.15));
        surgeGrp.position.copy(attacker.pos).add(new THREE.Vector3(fwd.x * 6, 4.0, fwd.z * 6));
        surgeGrp.rotation.y = attacker.yaw;
        surgeAura.rotation.y += dt * 12;
        surgeAura.material.opacity = (1 - p) * 0.65;

        if (!hitDone && target && target.hp > 0 && attacker.pos.distanceTo(target.pos) <= 12.5) {
          hitDone = true;
          target.blocking = false;
          this.applyDamage(attacker, target, skill.damage * dmgScale, fwd.clone().multiplyScalar(30).setY(12), 0.85, true);
          this.spawnExplosionDome(target.pos.clone().add(new THREE.Vector3(0, 2.0, 0)), '#f97316', 11.0);
          this.spawnSkyLightning(target.pos.clone(), 0x38bdf8);
          this.game.addShake(1.15);
        }
      }
    });

    setTimeout(() => {
      this.spawnHomuragumoCloudRing(endPos.clone().add(new THREE.Vector3(0, 3.6, 0)), 9.2, 12, 1.1);
      this.spawnSkyLightning(endPos, 0x38bdf8);
      if (this.vfxPool) {
        const gPt = new THREE.Vector3(endPos.x, 0.22, endPos.z);
        this.vfxPool.spawnShockwaveRing(gPt, 0xf97316, 18.0, 0.55);
        this.vfxPool.spawnShockwaveRing(gPt.clone().add(new THREE.Vector3(0, 0.08, 0)), 0x38bdf8, 13.5, 0.42);
        this.vfxPool.spawnDustBurst(gPt, 18, { spread: 4.2, speed: 16, colorHex: 0x7c2d12, scale: 1.4, duration: 0.72 });
      }
    }, 360);
  }

  // --- FORM 2 [5 Ult]: KAEN DAIKO — FLAME DRAGON TORCH!! (Blazing Magma-Gold Flame Dragon Charge -> Cataclysmic Supernova!) ---
  doKaidoFlameBagua(attacker, target, fwd, skill, dmgScale) {
    window.AnimeArena.sound.play('excalibur');
    this.game.showSkillBanner('KAEN DAIKO — HỎA LONG ĐẠI CỰ!!', '#ea580c');
    attacker.anim = 'ultimate';
    attacker.animTimer = 1.45;
    attacker.invulnerable = Math.max(attacker.invulnerable || 0, 1.15);

    const startPos = attacker.pos.clone();
    const targetPos = (target && target.hp > 0 && attacker.pos.distanceTo(target.pos) <= (skill.range || 56))
      ? target.pos.clone()
      : startPos.clone().addScaledVector(fwd, 28);
    targetPos.x = Math.max(-44, Math.min(44, targetPos.x));
    targetPos.z = Math.max(-44, Math.min(44, targetPos.z));

    // Blazing Magma-Gold Flame Dragon Torch Aura wrapping the Giant Azure Dragon!
    const flameDragon = new THREE.Group();
    const outerTorch = new THREE.Mesh(
      new THREE.SphereGeometry(8.5, 22, 16),
      new THREE.MeshBasicMaterial({ color: 0xea580c, transparent: true, opacity: 0.62, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false, toneMapped: false })
    );
    outerTorch.scale.set(0.92, 0.82, 1.95);
    const coreTorch = new THREE.Mesh(
      new THREE.SphereGeometry(5.6, 18, 14),
      new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.78, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })
    );
    coreTorch.scale.set(0.85, 0.75, 1.75);
    const flareRing = new THREE.Mesh(
      new THREE.TorusGeometry(8.2, 0.55, 10, 32),
      new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })
    );
    flameDragon.add(outerTorch, coreTorch, flareRing);
    this.scene.add(flameDragon);

    let detonated = false;
    let sparkAcc = 0;
    this.effects.push({
      mesh: flameDragon,
      life: 0.92,
      maxLife: 0.92,
      update: (e, dt) => {
        const p = 1 - e.life / e.maxLife;
        if (p < 0.72) {
          const t = p / 0.72;
          attacker.pos.lerpVectors(startPos, targetPos, t);
          flameDragon.position.copy(attacker.pos).add(new THREE.Vector3(fwd.x * 2.5, 4.8, fwd.z * 2.5));
          flameDragon.rotation.y = attacker.yaw;
          flareRing.rotation.z += dt * 10;
          sparkAcc += dt;
          if (sparkAcc >= 0.07 && this.vfxPool) {
            sparkAcc = 0;
            this.vfxPool.spawnRadialSparks(flameDragon.position, '#f97316', 10, 1.35);
            this.vfxPool.spawnDustBurst(attacker.pos, 5, { spread: 3.5, speed: 12, colorHex: 0x7c2d12, scale: 1.3, duration: 0.5 });
          }
        } else if (!detonated) {
          detonated = true;
          flameDragon.visible = false;
          window.AnimeArena.sound.play('explosion');
          const expCenter = targetPos.clone();
          this.spawnExplosionDome(expCenter.clone().add(new THREE.Vector3(0, 2.5, 0)), '#ea580c', 16.5);
          this.spawnCrater(expCenter, 14.5, 0xea580c);
          this.spawnRockDebris(expCenter, 22, 24);
          this.spawnHomuragumoCloudRing(expCenter.clone().add(new THREE.Vector3(0, 6.0, 0)), 14.0, 14, 1.5);

          // Towering Volcanic Sky-Pillar!
          const vPillarGrp = new THREE.Group();
          vPillarGrp.position.set(expCenter.x, 0, expCenter.z);
          const vOuter = new THREE.Mesh(
            new THREE.CylinderGeometry(6.5, 8.8, 54, 22, 1, true),
            new THREE.MeshBasicMaterial({ color: 0xdc2626, transparent: true, opacity: 0.78, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false, toneMapped: false })
          );
          vOuter.position.y = 27;
          const vMid = new THREE.Mesh(
            new THREE.CylinderGeometry(4.2, 5.8, 54, 18, 1, true),
            new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.88, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false, toneMapped: false })
          );
          vMid.position.y = 27;
          const vCore = new THREE.Mesh(
            new THREE.CylinderGeometry(2.0, 3.0, 54, 14, 1, true),
            new THREE.MeshBasicMaterial({ color: 0xfffbeb, transparent: true, opacity: 0.96, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false, toneMapped: false })
          );
          vCore.position.y = 27;
          vPillarGrp.add(vOuter, vMid, vCore);
          this.scene.add(vPillarGrp);
          this.effects.push({
            mesh: vPillarGrp,
            life: 1.0,
            maxLife: 1.0,
            update: (pe) => {
              const pr = pe.life / pe.maxLife;
              const grow = 0.85 + (1 - pr) * 1.25;
              vPillarGrp.scale.set(grow, 1, grow);
              vOuter.material.opacity = pr * 0.78;
              vMid.material.opacity = pr * 0.88;
              vCore.material.opacity = pr * 0.96;
            }
          });

          // Triple Expanding Lava-Orange Shockwave Rings + Fiery Meteor Sparks!
          if (this.vfxPool) {
            const gPt = new THREE.Vector3(expCenter.x, 0.24, expCenter.z);
            this.vfxPool.spawnShockwaveRing(gPt, 0xdc2626, 30.0, 0.82);
            this.vfxPool.spawnShockwaveRing(gPt.clone().add(new THREE.Vector3(0, 0.1, 0)), 0xf97316, 23.0, 0.65);
            this.vfxPool.spawnShockwaveRing(gPt.clone().add(new THREE.Vector3(0, 0.18, 0)), 0xfde047, 16.0, 0.50);
            this.vfxPool.spawnRadialSparks(expCenter.clone().add(new THREE.Vector3(0, 3.2, 0)), '#f97316', 32, 1.6);
            this.vfxPool.spawnRadialSparks(expCenter.clone().add(new THREE.Vector3(0, 3.2, 0)), '#fde047', 20, 1.45);
            this.vfxPool.spawnImpactFlash(expCenter.clone().add(new THREE.Vector3(0, 3.2, 0)), 0xfffbeb, true);
            this.vfxPool.spawnDustBurst(gPt, 20, { spread: 6.0, speed: 22, colorHex: 0x7c2d12, scale: 1.6, duration: 0.92 });
          }
          this.game.addShake(1.5);

          if (target && target.hp > 0 && target.pos.distanceTo(expCenter) <= 22.0) {
            target.blocking = false;
            const out = new THREE.Vector3().subVectors(target.pos, expCenter).setY(0);
            if (out.lengthSq() < 0.01) out.copy(fwd); else out.normalize();
            this.applyDamage(attacker, target, skill.damage * dmgScale, out.multiplyScalar(36).setY(16), 1.25, true);
          }
        }
      }
    });
  }

  // =========================================================================
  // ASTA — BLACK CLOVER (2-FORM ABA ANTI-MAGIC MOVESET & PASSIVE!)
  // Form 0: Base Asta (Demon-Slayer) | Form 1: Black Asta — Devil Berserk
  // =========================================================================

  // Anti-Magic Passive: Drains enemy energy on hit (half on block) + crisp red popup on heavy drains!
  drainAntiMagicEnergy(target, amount, showPopup = false) {
    if (!target || target.hp <= 0 || !amount || amount <= 0) return 0;
    const drain = target.blocking ? Math.max(1, Math.round(amount * 0.5)) : Math.round(amount);
    const before = typeof target.energy === 'number' ? target.energy : 0;
    const actual = Math.min(before, drain);
    target.energy = Math.max(0, before - drain);
    if (showPopup && drain >= 6 && this.game && typeof this.game.spawnDamagePopup === 'function') {
      this.game.spawnDamagePopup(
        target.pos.clone().add(new THREE.Vector3(0, 0.9, 0)),
        `-${drain} EN (ANTI-MAGIC)`,
        '#ef4444'
      );
    }
    return actual;
  }

  // Cached 512x512 5-Leaf Grimoire Crimson-Black Anti-Magic Ground Seal Texture!
  getAstaFiveLeafSealTexture() {
    if (this._astaFiveLeafTex) return this._astaFiveLeafTex;
    const c = document.createElement('canvas');
    c.width = 512; c.height = 512;
    const ctx = c.getContext('2d');
    const cx = 256, cy = 256;
    ctx.clearRect(0, 0, 512, 512);

    // Abyssal pitch-black void core fading into blazing crimson-red halo
    const g = ctx.createRadialGradient(cx, cy, 16, cx, cy, 248);
    g.addColorStop(0.0, 'rgba(8, 2, 10, 0.96)');
    g.addColorStop(0.54, 'rgba(127, 29, 29, 0.72)');
    g.addColorStop(0.82, 'rgba(220, 38, 38, 0.36)');
    g.addColorStop(1.0, 'rgba(220, 38, 38, 0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(cx, cy, 248, 0, Math.PI * 2); ctx.fill();

    // Nested jagged crimson-black devil rings
    [[240, 6, '#dc2626'], [226, 2.5, '#fca5a5'], [190, 5, '#ef4444'], [178, 2, '#ffffff'], [120, 3.5, '#dc2626']].forEach(([rad, lw, col]) => {
      ctx.strokeStyle = col;
      ctx.lineWidth = lw;
      ctx.beginPath(); ctx.arc(cx, cy, rad, 0, Math.PI * 2); ctx.stroke();
    });

    // 5-Pointed Devil Star Pentagram inside the ring
    ctx.strokeStyle = '#fca5a5';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    for (let i = 0; i <= 5; i++) {
      const idx = (i * 2) % 5;
      const a = -Math.PI / 2 + (idx / 5) * Math.PI * 2;
      const x = cx + Math.cos(a) * 175;
      const y = cy + Math.sin(a) * 175;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // Stylized Black Clover 5-Leaf Clover Emblem in the center (pitch-black petals with blazing crimson outline!)
    for (let k = 0; k < 5; k++) {
      const a = -Math.PI / 2 + (k / 5) * Math.PI * 2;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(a);
      ctx.fillStyle = '#09020b';
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(-34, -36, -42, -96, 0, -108);
      ctx.bezierCurveTo(42, -96, 34, -36, 0, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // 20 Sharp Anti-Magic Rune Ticks around outer border
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2;
      ctx.save();
      ctx.translate(cx + Math.cos(a) * 208, cy + Math.sin(a) * 208);
      ctx.rotate(a + Math.PI / 2);
      ctx.fillStyle = i % 2 === 0 ? '#fca5a5' : '#dc2626';
      ctx.beginPath();
      ctx.moveTo(0, -14);
      ctx.lineTo(6, 0);
      ctx.lineTo(0, 14);
      ctx.lineTo(-6, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    this._astaFiveLeafTex = tex;
    return tex;
  }

  // Helper: Razor-Sharp 3-Layer Pitch-Black + Blazing Crimson + White-Hot Anti-Magic Slash Wave!
  spawnAntiMagicSlashWave(origin, yaw, fwd, reach, opts = {}) {
    const slashGeo = this._getSpatialSlashGeometry();
    const slashTex = this.getSjSlashBladeTexture('#ffffff', '#dc2626');
    const tiltZ = opts.tiltZ !== undefined ? opts.tiltZ : 0.35;
    const tiltX = opts.tiltX !== undefined ? opts.tiltX : 0.06;
    const mirror = opts.mirror ? -1 : 1;
    const width = opts.width || 4.8;
    const duration = opts.duration || 0.32;

    const grp = new THREE.Group();
    grp.position.copy(origin);
    grp.rotation.set(tiltX, yaw, tiltZ, 'YXZ');

    // Layer 1: Pitch-Black Anti-Magic Void Core
    const voidMat = new THREE.MeshBasicMaterial({
      color: 0x050107,
      transparent: true,
      opacity: 0.96,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const voidMesh = new THREE.Mesh(slashGeo, voidMat);
    voidMesh.scale.set(mirror * width * 1.16, 1.0, width * 0.78);
    voidMesh.position.y = -0.05;

    // Layer 2: Blazing Crimson-Red Anti-Magic Plasma Edge
    const crimsonMat = new THREE.MeshBasicMaterial({
      map: slashTex,
      color: new THREE.Color(0xdc2626).multiplyScalar(1.75),
      transparent: true,
      opacity: 0.98,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false
    });
    const crimsonMesh = new THREE.Mesh(slashGeo, crimsonMat);
    crimsonMesh.scale.set(mirror * width, 1.0, width * 0.66);

    // Layer 3: White-Hot Razor Inner Cutting Seam
    const seamMat = new THREE.MeshBasicMaterial({
      map: slashTex,
      color: new THREE.Color(0xfff1f2).multiplyScalar(1.9),
      transparent: true,
      opacity: 1.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false
    });
    const seamMesh = new THREE.Mesh(slashGeo, seamMat);
    seamMesh.scale.set(mirror * width * 0.92, 1.0, width * 0.52);
    seamMesh.position.set(0, 0.04, 0.28);

    grp.add(voidMesh, crimsonMesh, seamMesh);
    this.scene.add(grp);

    const startPos = origin.clone();
    const travel = Math.max(4.5, reach - 1.2);
    this.effects.push({
      mesh: grp,
      life: duration,
      maxLife: duration,
      update: (e) => {
        const p = 1 - e.life / e.maxLife;
        const ease = 1 - Math.pow(1 - p, 2.2);
        grp.position.copy(startPos).addScaledVector(fwd, travel * ease);
        grp.scale.set(0.76 + ease * 0.62, 1.0, 0.85 + ease * 0.45);
        const fade = p < 0.22 ? 1.0 : Math.pow(1 - (p - 0.22) / 0.78, 1.35);
        voidMat.opacity = 0.96 * fade;
        crimsonMat.opacity = 0.98 * fade;
        seamMat.opacity = fade;
      }
    });

    if (this.vfxPool) {
      this.vfxPool.spawnHitSparks(origin, fwd, '#dc2626', opts.sparks || 10, 1.05);
    }
  }

  // Helper: Multi-Layered Spinning Black-Crimson Anti-Magic Tornado (follows fighter if followTarget passed!)
  spawnAntiMagicTornado(pos, radius = 6.5, height = 13.5, duration = 1.2, isEX = false, followFighter = null) {
    const grp = new THREE.Group();
    grp.position.set(pos.x, 0.14, pos.z);

    const blackConeMat = new THREE.MeshBasicMaterial({
      color: 0x07010a,
      transparent: true,
      opacity: 0.86,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const crimsonConeMat = new THREE.MeshBasicMaterial({
      color: isEX ? 0xef4444 : 0xdc2626,
      transparent: true,
      opacity: 0.62,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
      toneMapped: false
    });
    const innerCone = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.76, radius * 0.24, height, 18, 1, true), blackConeMat);
    innerCone.position.y = height * 0.5;
    const outerCone = new THREE.Mesh(new THREE.CylinderGeometry(radius * 1.12, radius * 0.36, height * 1.04, 18, 1, true), crimsonConeMat);
    outerCone.position.y = height * 0.52;

    const ringGrp = new THREE.Group();
    const ringCount = isEX ? 6 : 4;
    for (let i = 0; i < ringCount; i++) {
      const f = i / ringCount;
      const band = new THREE.Mesh(
        new THREE.TorusGeometry(radius * (0.36 + f * 0.82), isEX ? 0.20 : 0.14, 6, 24, Math.PI * 1.45),
        new THREE.MeshBasicMaterial({
          color: i % 2 === 0 ? 0xef4444 : 0x09020b,
          transparent: true,
          opacity: 0.92,
          blending: i % 2 === 0 ? THREE.AdditiveBlending : THREE.NormalBlending,
          depthWrite: false,
          toneMapped: false
        })
      );
      band.rotation.x = Math.PI / 2 + (i % 2 === 0 ? 0.22 : -0.22);
      band.position.y = 1.2 + f * (height * 0.82);
      ringGrp.add(band);
    }

    const baseSeal = new THREE.Mesh(
      new THREE.PlaneGeometry(radius * 2.4, radius * 2.4),
      new THREE.MeshBasicMaterial({
        map: this.getAstaFiveLeafSealTexture(),
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false
      })
    );
    baseSeal.rotation.x = -Math.PI / 2;
    baseSeal.position.y = 0.06;

    grp.add(innerCone, outerCone, ringGrp, baseSeal);
    this.scene.add(grp);

    let fxTick = 0;
    this.effects.push({
      mesh: grp,
      life: duration,
      maxLife: duration,
      update: (e, dt) => {
        const r = e.life / e.maxLife;
        const p = 1 - r;
        if (followFighter && followFighter.hp > 0) {
          grp.position.set(followFighter.pos.x, 0.14, followFighter.pos.z);
        }
        innerCone.rotation.y += dt * 11.0;
        outerCone.rotation.y -= dt * 14.0;
        ringGrp.rotation.y += dt * 18.0;
        baseSeal.rotation.z -= dt * 5.0;
        const pop = p < 0.12 ? (p / 0.12) : (r < 0.2 ? r / 0.2 : 1.0);
        grp.scale.set(pop, 0.72 + pop * 0.28, pop);
        fxTick += dt;
        if (fxTick >= 0.10 && this.vfxPool) {
          fxTick = 0;
          this.vfxPool.spawnDustBurst(grp.position, 5, { spread: radius * 0.55, speed: 10.5, colorHex: 0x450a0a, scale: 1.05, duration: 0.44 });
          this.vfxPool.spawnRadialSparks(grp.position.clone().add(new THREE.Vector3(0, 2.2, 0)), '#ef4444', 6, 1.15);
          if (isEX && Math.random() < 0.55) {
            const ba = Math.random() * Math.PI * 2;
            this.spawnConquerorLightning(
              grp.position.clone().add(new THREE.Vector3(0, 1.8, 0)),
              grp.position.clone().add(new THREE.Vector3(Math.cos(ba) * radius * 1.15, 2.0 + Math.random() * 6.5, Math.sin(ba) * radius * 1.15)),
              { color: 0xef4444, thickness: 0.22, life: 0.26, segs: 8, jitter: 1.2 }
            );
          }
        }
      }
    });
  }

  // --- FORM 0 & FORM 1 M1: DEMON-SLAYER / BLACK ANTI-MAGIC 4-HIT GREATSWORD SLASH ---
  doAstaSwordM1(attacker, target, skill, fwd, dmgScale) {
    attacker.comboStep = ((attacker.comboStep || 0) % 4) + 1;
    const step = attacker.comboStep;
    const isFinisher = step === 4;
    const isBlackAsta = (attacker.formIndex || 0) >= 1;

    attacker.anim = 'attack';
    attacker.animTimer = isFinisher ? 0.42 : 0.32;
    attacker.vel.x += fwd.x * (isFinisher ? 11.5 : 6.8);
    attacker.vel.z += fwd.z * (isFinisher ? 11.5 : 6.8);
    window.AnimeArena.sound.play(isFinisher ? 'heavy_hit' : 'slash');

    const reach = (skill.range || (isBlackAsta ? 11.4 : 8.6)) + (isFinisher ? 1.8 : 0);
    const origin = attacker.pos.clone().add(new THREE.Vector3(fwd.x * 1.25, 1.85, fwd.z * 1.25));

    // Sweeping Crimson-Black Anti-Magic Greatsword Ribbon Arc!
    this.spawnLimbTrail(attacker, {
      comboStep: step,
      color: isBlackAsta ? '#ef4444' : '#dc2626',
      radius: isFinisher ? (isBlackAsta ? 3.8 : 3.2) : (isBlackAsta ? 3.0 : 2.55),
      tiltZ: step === 1 ? 0.45 : (step === 2 ? -0.45 : (step === 3 ? 0.08 : 0.62)),
      mirror: step === 2,
      duration: 0.16,
      isFinisher
    });

    // Form 1 (Black Asta) launches a roaring Anti-Magic slash wave on EVERY M1 (+40% reach!); Form 0 fires on Finisher!
    if (isBlackAsta || isFinisher) {
      this.spawnAntiMagicSlashWave(origin, attacker.yaw, fwd, reach, {
        tiltZ: step === 1 ? 0.46 : (step === 2 ? -0.46 : (step === 3 ? 0.06 : 0.62)),
        mirror: step === 2,
        width: isFinisher ? 5.6 : 4.4,
        duration: isFinisher ? 0.34 : 0.26,
        sparks: isFinisher ? 16 : 10
      });
      if (isFinisher) {
        this.spawnAntiMagicSlashWave(origin, attacker.yaw, fwd, reach, {
          tiltZ: -0.62, mirror: true, width: 5.4, duration: 0.34, sparks: 8
        });
        this.triggerHeavyAttackGroundVFX(attacker, 0xdc2626, isBlackAsta ? 1.3 : 1.05);
      }
    }

    if (target && target.hp > 0) {
      const toT = new THREE.Vector3().subVectors(target.pos, attacker.pos);
      const horiz = new THREE.Vector3(toT.x, 0, toT.z);
      const dist = horiz.length();
      const dot = dist > 0.01 ? horiz.clone().normalize().dot(fwd) : 1;
      if (dist <= reach + 1.5 && Math.abs(toT.y) <= 6.5 && (dist < 3.0 || dot > 0.18)) {
        const dmg = (skill.damage || (isBlackAsta ? 76 : 58)) * (isFinisher ? 1.48 : 1.0) * dmgScale;
        const kb = fwd.clone().multiplyScalar(isFinisher ? 22 : 8.5);
        kb.y = isFinisher ? 8.2 : 2.2;
        const hitPt = target.pos.clone().add(new THREE.Vector3(0, 1.85, 0));
        this.applyDamage(attacker, target, dmg, kb, isFinisher ? 0.44 : 0.18, isFinisher);
        this.drainAntiMagicEnergy(target, isBlackAsta ? 5 : 3, isFinisher);
        if (this.vfxPool) {
          this.vfxPool.spawnHitSparks(hitPt, fwd, '#dc2626', isFinisher ? 20 : 14, isFinisher ? 1.28 : 1.0);
          this.vfxPool.spawnImpactFlash(hitPt, 0xfff1f2, isFinisher);
        }
        attacker.energy = Math.min(attacker.maxEnergy, attacker.energy + 10);
      }
    }
  }

  // --- FORM 0 [1]: BULL THRUST (Blistering Piercing Lunge + Anti-Magic Drill Aura + Guard Break + -8 EN!) ---
  doAstaBullThrust(attacker, target, fwd, skill, dmgScale) {
    window.AnimeArena.sound.play('teleport');
    this.game.showSkillBanner('ASTA: BULL THRUST — HẮC NGƯU XUNG!', '#ef4444');
    attacker.anim = 'dash';
    attacker.animTimer = 0.56;

    const startPos = attacker.pos.clone();
    const dashDist = Math.min(20, (skill.range || 26) * 0.74);
    const destX = Math.max(-52, Math.min(52, startPos.x + fwd.x * dashDist));
    const destZ = Math.max(-52, Math.min(52, startPos.z + fwd.z * dashDist));
    const endPos = new THREE.Vector3(destX, startPos.y, destZ);

    // 3 Black-Crimson Afterimages + Jagged Anti-Magic Trail!
    for (let k = 0; k < 3; k++) {
      this.spawnAfterimage({ pos: new THREE.Vector3().lerpVectors(startPos, endPos, k * 0.34), yaw: attacker.yaw }, k === 2 ? 0xef4444 : 0x18050a);
    }
    this.spawnConquerorLightning(startPos.clone().add(new THREE.Vector3(0, 1.8, 0)), endPos.clone().add(new THREE.Vector3(0, 1.8, 0)), { color: 0xdc2626, thickness: 0.26, life: 0.42, segs: 10, jitter: 1.2 });

    // Conical Crimson-Black Anti-Magic Drill Aura around Demon-Slayer blade!
    const drillGrp = new THREE.Group();
    const outerDrill = new THREE.Mesh(
      new THREE.ConeGeometry(1.9, 6.2, 12, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xdc2626, transparent: true, opacity: 0.76, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false, toneMapped: false })
    );
    outerDrill.rotation.x = Math.PI / 2;
    const blackDrill = new THREE.Mesh(
      new THREE.ConeGeometry(1.2, 5.8, 10, 1, true),
      new THREE.MeshBasicMaterial({ color: 0x07010a, transparent: true, opacity: 0.88, side: THREE.DoubleSide, depthWrite: false })
    );
    blackDrill.rotation.x = Math.PI / 2;
    drillGrp.add(blackDrill, outerDrill);
    drillGrp.position.copy(endPos).add(new THREE.Vector3(fwd.x * 2.0, 1.85, fwd.z * 2.0));
    drillGrp.rotation.y = attacker.yaw;
    this.scene.add(drillGrp);
    this.effects.push({
      mesh: drillGrp,
      life: 0.38,
      maxLife: 0.38,
      update: (e, dt) => {
        const r = e.life / e.maxLife;
        outerDrill.rotation.y += dt * 18;
        blackDrill.rotation.y -= dt * 14;
        outerDrill.material.opacity = r * 0.76;
        blackDrill.material.opacity = r * 0.88;
        drillGrp.scale.set(0.9 + (1 - r) * 0.5, 0.9 + (1 - r) * 0.5, 1.0);
      }
    });

    attacker.pos.x = destX;
    attacker.pos.z = destZ;

    if (this.vfxPool) {
      const hitPt = endPos.clone().add(new THREE.Vector3(fwd.x * 2.0, 1.85, fwd.z * 2.0));
      this.vfxPool.spawnShockwaveRing(hitPt, 0xef4444, 9.5, 0.36, fwd);
      this.vfxPool.spawnDustBurst(endPos, 12, { spread: 2.0, speed: 11.5, colorHex: 0x450a0a, scale: 1.1, duration: 0.52 });
      this.vfxPool.spawnHitSparks(hitPt, fwd, '#ef4444', 20, 1.25);
      this.vfxPool.spawnImpactFlash(hitPt, 0xfff1f2, true);
    }
    this.game.addShake(0.75);

    if (target && target.hp > 0) {
      const seg = new THREE.Line3(startPos, endPos);
      const closest = new THREE.Vector3();
      seg.closestPointToPoint(target.pos, true, closest);
      if (closest.distanceTo(target.pos) < 5.8 || endPos.distanceTo(target.pos) < 8.0) {
        target.blocking = false;
        this.applyDamage(attacker, target, skill.damage * dmgScale, fwd.clone().multiplyScalar(25).setY(10.5), 0.72, true);
        this.drainAntiMagicEnergy(target, 8, true);
      }
    }
  }

  // --- FORM 0 [2] (3x) & FORM 1 [2] (5x Homing): BLACK SLASH / BLACK SLASH BARRAGE! ---
  doAstaBlackSlash(attacker, target, fwd, skill, dmgScale) {
    const isBlackAsta = (attacker.formIndex || 0) >= 1;
    const count = skill.count || (isBlackAsta ? 5 : 3);
    this.game.showSkillBanner(isBlackAsta ? 'BLACK SLASH BARRAGE — LIÊN HẮC TRẢM!' : 'ASTA: BLACK SLASH — HẮC TRẢM!', '#dc2626');
    attacker.anim = 'attack';
    attacker.animTimer = 0.62;

    const slashGeo = this._getSpatialSlashGeometry();
    const slashTex = this.getSjSlashBladeTexture('#ffffff', '#dc2626');

    for (let i = 0; i < count; i++) {
      setTimeout(() => {
        if (!this.game || !this.game.inMatch || attacker.hp <= 0) return;
        window.AnimeArena.sound.play('slash');
        const liveFwd = new THREE.Vector3(Math.sin(attacker.yaw), 0, Math.cos(attacker.yaw)).normalize();
        const spread = (i - (count - 1) / 2) * (isBlackAsta ? 0.14 : 0.18);
        let dir = new THREE.Vector3(Math.sin(attacker.yaw + spread), 0, Math.cos(attacker.yaw + spread)).normalize();
        const origin = attacker.pos.clone().addScaledVector(liveFwd, 2.0).add(new THREE.Vector3(0, 1.9 + (i % 2) * 0.35, 0));
        if (isBlackAsta && target && target.hp > 0) {
          dir = new THREE.Vector3().subVectors(target.pos.clone().add(new THREE.Vector3(0, 1.75, 0)), origin).normalize();
        }

        const scale = isBlackAsta ? 3.5 : 2.85;
        const projGrp = new THREE.Group();
        const tiltHolder = new THREE.Group();
        tiltHolder.rotation.z = (i % 2 === 0 ? 0.42 : -0.42);
        const voidArc = new THREE.Mesh(
          slashGeo,
          new THREE.MeshBasicMaterial({ color: 0x050107, transparent: true, opacity: 0.96, depthWrite: false, side: THREE.DoubleSide })
        );
        voidArc.scale.set(scale * 1.15, 1.0, scale * 0.78);
        const redArc = new THREE.Mesh(
          slashGeo,
          new THREE.MeshBasicMaterial({
            map: slashTex,
            color: new THREE.Color(0xdc2626).multiplyScalar(1.8),
            transparent: true,
            opacity: 0.98,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            side: THREE.DoubleSide,
            toneMapped: false
          })
        );
        redArc.scale.set(scale, 1.0, scale * 0.66);
        const coreArc = new THREE.Mesh(
          slashGeo,
          new THREE.MeshBasicMaterial({
            map: slashTex,
            color: new THREE.Color(0xfff1f2).multiplyScalar(1.9),
            transparent: true,
            opacity: 1.0,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            side: THREE.DoubleSide,
            toneMapped: false
          })
        );
        coreArc.scale.set(scale * 0.9, 1.0, scale * 0.54);
        coreArc.position.z = 0.24;
        tiltHolder.add(voidArc, redArc, coreArc);
        projGrp.add(tiltHolder);
        projGrp.position.copy(origin);
        projGrp.lookAt(origin.clone().add(dir));
        this.scene.add(projGrp);

        this.spawnLimbTrail(attacker, { color: '#dc2626', radius: 2.8, tiltZ: i % 2 === 0 ? 0.42 : -0.42, mirror: i % 2 === 1, duration: 0.14 });
        this.projectiles.push({
          mesh: projGrp,
          owner: attacker,
          target,
          vel: dir.multiplyScalar(isBlackAsta ? 56 : 48),
          homing: isBlackAsta ? 2.8 : 0.9,
          radius: scale * 0.85,
          damage: (skill.damage / (isBlackAsta ? 3.2 : 2.1)) * dmgScale,
          color: '#dc2626',
          life: 1.5,
          kbForce: 11,
          sjTrail: '#dc2626',
          sjDaggerImpact: true,
          astaDrainEn: 6
        });
      }, i * 88);
    }
  }

  // --- FORM 0 [3]: ANTI-MAGIC COUNTER (Causality Break — 1.4s Barrier + Counter Blast + -12 EN!) ---
  doAstaCounter(attacker, target, skill, dmgScale) {
    window.AnimeArena.sound.play('arise');
    this.game.showSkillBanner('ASTA: ANTI-MAGIC COUNTER — PHẢN MA PHÁP!', '#dc2626');
    this.game.spawnDamagePopup(attacker.pos.clone().add(new THREE.Vector3(0, 2.5, 0)), '⚔️ PHẢN MA PHÁP!', '#ef4444');
    attacker.anim = 'skill';
    attacker.animTimer = 1.4;
    attacker.astaCounterTimer = 1.4;
    attacker.invulnerable = Math.max(attacker.invulnerable || 0, 0.6);
    attacker.astaCounterSkill = skill;
    attacker.astaCounterDmgScale = dmgScale;

    // Crimson-Black 5-Leaf Anti-Magic Barrier Dome + Rotating Ground Seal!
    const barrierGrp = new THREE.Group();
    const domeMat = new THREE.MeshBasicMaterial({
      color: 0xdc2626,
      transparent: true,
      opacity: 0.36,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
      toneMapped: false
    });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(2.6, 20, 14), domeMat);
    dome.position.y = 1.85;
    const wireMat = new THREE.MeshBasicMaterial({
      color: 0x09020b,
      wireframe: true,
      transparent: true,
      opacity: 0.72
    });
    const wireDome = new THREE.Mesh(new THREE.IcosahedronGeometry(2.72, 1), wireMat);
    wireDome.position.y = 1.85;
    const sealMat = new THREE.MeshBasicMaterial({
      map: this.getAstaFiveLeafSealTexture(),
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false
    });
    const seal = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 7.2), sealMat);
    seal.rotation.x = -Math.PI / 2;
    seal.position.y = 0.14;
    barrierGrp.add(dome, wireDome, seal);
    this.scene.add(barrierGrp);

    this.effects.push({
      mesh: barrierGrp,
      life: 1.4,
      maxLife: 1.4,
      update: (e, dt) => {
        barrierGrp.position.set(attacker.pos.x, attacker.pos.y, attacker.pos.z);
        seal.rotation.z += dt * 3.6;
        wireDome.rotation.y -= dt * 3.2;
        if ((attacker.astaCounterTimer || 0) <= 0) e.life = 0;
      }
    });

    // Immediate point-blank Anti-Magic pulse if enemy is already right on top of Asta (or dummy auto-proc)!
    if (target && target.hp > 0 && attacker.pos.distanceTo(target.pos) <= 9.5) {
      this.triggerAstaCounterExplosion(attacker, target, skill, dmgScale);
      attacker.astaCounterTimer = 0;
    } else if (target && target.isDummy) {
      setTimeout(() => {
        if ((attacker.astaCounterTimer || 0) > 0 && attacker.hp > 0) {
          attacker.astaCounterTimer = 0;
          this.triggerAstaCounterExplosion(attacker, target, skill, dmgScale);
        }
      }, 550);
    }
  }

  // Helper: Executes Asta's Anti-Magic Counter Explosion (on counter proc or point-blank release)
  triggerAstaCounterExplosion(asta, enemy, skill, dmgScale) {
    window.AnimeArena.sound.play('explosion');
    this.game.spawnDamagePopup(asta.pos.clone().add(new THREE.Vector3(0, 2.6, 0)), '⚔️ ANTI-MAGIC COUNTER!!', '#ef4444');
    const center = (enemy && enemy.hp > 0 && asta.pos.distanceTo(enemy.pos) <= 22)
      ? enemy.pos.clone()
      : asta.pos.clone();
    if (enemy && enemy.hp > 0 && asta.pos.distanceTo(enemy.pos) > 5.5 && asta.pos.distanceTo(enemy.pos) <= 22) {
      const toE = new THREE.Vector3().subVectors(enemy.pos, asta.pos).setY(0).normalize();
      asta.pos.copy(enemy.pos).addScaledVector(toE, -3.2);
      asta.yaw = Math.atan2(toE.x, toE.z);
    }

    const blastPt = center.clone().add(new THREE.Vector3(0, 1.85, 0));
    this.spawnExplosionDome(blastPt, '#dc2626', 8.5);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      this.spawnConquerorLightning(
        blastPt,
        blastPt.clone().add(new THREE.Vector3(Math.cos(a) * 9.5, (i % 3 - 1) * 2.5, Math.sin(a) * 9.5)),
        { color: 0xef4444, thickness: 0.25, life: 0.42 }
      );
    }
    if (this.vfxPool) {
      this.vfxPool.spawnShockwaveRing(new THREE.Vector3(center.x, 0.2, center.z), 0xdc2626, 14.5, 0.48);
      this.vfxPool.spawnRadialSparks(blastPt, '#ef4444', 24, 1.35);
      this.vfxPool.spawnImpactFlash(blastPt, 0xfff1f2, true);
    }
    this.game.addShake(0.88);

    if (enemy && enemy.hp > 0 && asta.pos.distanceTo(enemy.pos) <= (skill.range || 16) + 2) {
      enemy.blocking = false;
      const out = new THREE.Vector3().subVectors(enemy.pos, asta.pos).setY(0);
      if (out.lengthSq() < 0.01) out.set(Math.sin(asta.yaw), 0, Math.cos(asta.yaw));
      else out.normalize();
      this.applyDamage(asta, enemy, (skill.damage || 155) * dmgScale, out.multiplyScalar(26).setY(9.5), 0.92, true);
      this.drainAntiMagicEnergy(enemy, 12, true);
    }
  }

  // --- FORM 0 [4] & FORM 1 [3]: BLACK HURRICANE / BLACK HURRICANE EX! ---
  doAstaBlackHurricane(attacker, target, fwd, skill, dmgScale) {
    const isEX = (attacker.formIndex || 0) >= 1;
    window.AnimeArena.sound.play('rasengan');
    this.game.showSkillBanner(isEX ? 'BLACK HURRICANE EX — BÃO PHẢN MA PHÁP!!' : 'ASTA: BLACK HURRICANE — HẮC TOÀN PHONG!', '#dc2626');
    attacker.anim = 'skill';
    attacker.animTimer = 1.25;
    attacker.invulnerable = Math.max(attacker.invulnerable || 0, 0.5);

    const radius = isEX ? 9.5 : 7.0;
    this.spawnAntiMagicTornado(attacker.pos.clone(), radius, isEX ? 18.0 : 13.0, 1.25, isEX, attacker);
    this.game.addShake(isEX ? 0.85 : 0.58);

    // 4 Rapid Multi-Hit Spinning Anti-Magic Slashes pulling nearby enemies inward (-10 EN total)!
    for (let i = 0; i < 4; i++) {
      setTimeout(() => {
        if (!this.game || !this.game.inMatch || attacker.hp <= 0) return;
        window.AnimeArena.sound.play('slash');
        attacker.pos.addScaledVector(fwd, 2.2);
        attacker.pos.x = Math.max(-52, Math.min(52, attacker.pos.x));
        attacker.pos.z = Math.max(-52, Math.min(52, attacker.pos.z));
        this.spawnLimbTrail(attacker, {
          color: '#dc2626',
          radius: isEX ? 4.4 : 3.4,
          tiltZ: i % 2 === 0 ? 0.18 : -0.18,
          mirror: i % 2 === 1,
          duration: 0.16,
          isFinisher: i === 3
        });

        if (target && target.hp > 0) {
          const dist = attacker.pos.distanceTo(target.pos);
          if (dist <= (skill.range || 22) && dist > 2.4 && i < 3) {
            const pull = new THREE.Vector3().subVectors(attacker.pos, target.pos).setY(0).normalize();
            target.pos.addScaledVector(pull, isEX ? 4.8 : 3.5);
          }
          if (attacker.pos.distanceTo(target.pos) <= radius + 3.2) {
            const isLast = i === 3;
            if (isLast) target.blocking = false;
            const kb = isLast
              ? new THREE.Vector3().subVectors(target.pos, attacker.pos).setY(0).normalize().multiplyScalar(24).setY(10)
              : new THREE.Vector3(0, 2.8, 0);
            this.applyDamage(attacker, target, (skill.damage / 4) * dmgScale, kb, isLast ? 0.65 : 0.25, isLast);
            this.drainAntiMagicEnergy(target, isLast ? 4 : 2, isLast);
          }
        }
      }, 120 + i * 240);
    }
  }

  // --- FORM 0 [5 Ult]: DEMON-DESTROYER: FATE RELEASE! (Plunge -> Anti-Magic Domain Dome + 5-Leaf Seal + 10 Pillars + -25 EN!) ---
  doAstaFateRelease(attacker, target, skill, dmgScale) {
    window.AnimeArena.sound.play('excalibur');
    this.game.showSkillBanner('DEMON-DESTROYER: FATE RELEASE — ĐOẠN MỆNH!!', '#dc2626');
    attacker.anim = 'ultimate';
    attacker.animTimer = 1.25;
    attacker.invulnerable = Math.max(attacker.invulnerable || 0, 0.75);

    const center = attacker.pos.clone();
    const radius = skill.range || 30;

    const fateGrp = new THREE.Group();
    fateGrp.position.set(center.x, 0.14, center.z);

    // Giant 5-Leaf Grimoire Ground Seal!
    const sealMat = new THREE.MeshBasicMaterial({
      map: this.getAstaFiveLeafSealTexture(),
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false
    });
    const sealDisc = new THREE.Mesh(new THREE.PlaneGeometry(radius * 1.65, radius * 1.65), sealMat);
    sealDisc.rotation.x = -Math.PI / 2;

    // Massive Expanding Crimson-Black Anti-Magic Domain Dome!
    const domeOuterMat = new THREE.MeshBasicMaterial({
      color: 0xdc2626,
      transparent: true,
      opacity: 0.56,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
      toneMapped: false
    });
    const domeVoidMat = new THREE.MeshBasicMaterial({
      color: 0x07010a,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const domeOuter = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2), domeOuterMat);
    const domeVoid = new THREE.Mesh(new THREE.SphereGeometry(0.88, 22, 14, 0, Math.PI * 2, 0, Math.PI / 2), domeVoidMat);

    // 10 Radial Black-Crimson Lightning Pillars around the perimeter!
    const pillarRing = new THREE.Group();
    const pRedMat = new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.76, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false, toneMapped: false });
    const pBlkMat = new THREE.MeshBasicMaterial({ color: 0x07010a, transparent: true, opacity: 0.88, side: THREE.DoubleSide, depthWrite: false });
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const pr = radius * 0.52;
      const px = Math.cos(a) * pr, pz = Math.sin(a) * pr;
      const pR = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 1.25, 28, 10, 1, true), pRedMat);
      pR.position.set(px, 14, pz);
      const pB = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.62, 28, 8, 1, true), pBlkMat);
      pB.position.set(px, 14, pz);
      pillarRing.add(pR, pB);
    }

    fateGrp.add(sealDisc, domeVoid, domeOuter, pillarRing);
    this.scene.add(fateGrp);
    this.effects.push({
      mesh: fateGrp,
      life: 1.35,
      maxLife: 1.35,
      update: (e, dt) => {
        const r = e.life / e.maxLife;
        const p = 1 - r;
        const sc = 2.5 + (1 - Math.pow(1 - Math.min(1, p / 0.35), 2.2)) * (radius * 0.75);
        domeOuter.scale.setScalar(sc);
        domeVoid.scale.setScalar(sc);
        sealDisc.rotation.z += dt * 2.2;
        pillarRing.rotation.y -= dt * 0.8;
        const fade = p > 0.65 ? Math.max(0, (1 - p) / 0.35) : 1.0;
        sealMat.opacity = 0.96 * fade;
        domeOuterMat.opacity = 0.56 * r;
        domeVoidMat.opacity = 0.72 * r;
        pRedMat.opacity = 0.76 * fade;
        pBlkMat.opacity = 0.88 * fade;
      }
    });

    this.spawnCrater(center, 11.0, 0xdc2626);
    if (this.vfxPool) {
      const gPt = new THREE.Vector3(center.x, 0.22, center.z);
      this.vfxPool.spawnShockwaveRing(gPt, 0xdc2626, radius * 1.15, 0.72);
      this.vfxPool.spawnShockwaveRing(gPt.clone().add(new THREE.Vector3(0, 0.08, 0)), 0xef4444, radius * 0.8, 0.54);
      this.vfxPool.spawnDustBurst(gPt, 20, { spread: 4.5, speed: 18, colorHex: 0x450a0a, scale: 1.45, duration: 0.85 });
      this.vfxPool.spawnRadialSparks(center.clone().add(new THREE.Vector3(0, 2.2, 0)), '#ef4444', 28, 1.45);
      this.vfxPool.spawnImpactFlash(center.clone().add(new THREE.Vector3(0, 2.2, 0)), 0xfff1f2, true);
    }
    this.game.addShake(1.22);

    if (target && target.hp > 0 && center.distanceTo(target.pos) <= radius) {
      target.blocking = false;
      const out = new THREE.Vector3().subVectors(target.pos, center).setY(0);
      if (out.lengthSq() < 0.01) out.set(Math.sin(attacker.yaw), 0, Math.cos(attacker.yaw));
      else out.normalize();
      this.applyDamage(attacker, target, skill.damage * dmgScale, out.multiplyScalar(28).setY(12), 0.95, true);
      this.drainAntiMagicEnergy(target, 25, true);
    }
  }

  // --- FORM 1 [1]: BLACK METEORITE (Homing Anti-Magic Comet Rocket Dash up to 34u + Violent Detonation + -12 EN!) ---
  doAstaBlackMeteorite(attacker, target, fwd, skill, dmgScale) {
    window.AnimeArena.sound.play('teleport');
    this.game.showSkillBanner('BLACK ASTA: BLACK METEORITE — HẮC THIÊN THẠCH!!', '#dc2626');
    attacker.anim = 'dash';
    attacker.animTimer = 0.65;
    attacker.invulnerable = Math.max(attacker.invulnerable || 0, 0.42);

    const startPos = attacker.pos.clone();
    let endPos;
    if (target && target.hp > 0 && startPos.distanceTo(target.pos) <= (skill.range || 38)) {
      const toT = new THREE.Vector3().subVectors(target.pos, startPos).setY(0);
      const dist = Math.min(34, toT.length() + 2.5);
      const dir = toT.lengthSq() > 0.01 ? toT.normalize() : fwd.clone();
      attacker.yaw = Math.atan2(dir.x, dir.z);
      endPos = startPos.clone().addScaledVector(dir, dist);
    } else {
      endPos = startPos.clone().addScaledVector(fwd, 30);
    }
    endPos.x = Math.max(-52, Math.min(52, endPos.x));
    endPos.z = Math.max(-52, Math.min(52, endPos.z));
    const dashDir = new THREE.Vector3().subVectors(endPos, startPos).setY(0);
    if (dashDir.lengthSq() > 0.01) dashDir.normalize(); else dashDir.copy(fwd);

    // 5 Pitch-Black / Crimson Comet Afterimages + Twin Lightning Bolts!
    for (let k = 0; k < 5; k++) {
      this.spawnAfterimage({ pos: new THREE.Vector3().lerpVectors(startPos, endPos, k * 0.22), yaw: attacker.yaw }, k % 2 === 0 ? 0x09020b : 0xef4444);
    }
    this.spawnConquerorLightning(startPos.clone().add(new THREE.Vector3(0, 2.2, 0)), endPos.clone().add(new THREE.Vector3(0, 2.2, 0)), { color: 0xef4444, thickness: 0.34, life: 0.52, segs: 14, jitter: 1.6 });
    this.spawnConquerorLightning(startPos.clone().add(new THREE.Vector3(0, 1.4, 0)), endPos.clone().add(new THREE.Vector3(0, 2.8, 0)), { color: 0xdc2626, thickness: 0.24, life: 0.46, segs: 14, jitter: 1.4 });

    // Blazing Black-Crimson Comet Aura Cone streaking across!
    const cometGrp = new THREE.Group();
    const cometOuter = new THREE.Mesh(
      new THREE.ConeGeometry(2.6, 8.2, 14, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xdc2626, transparent: true, opacity: 0.78, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false, toneMapped: false })
    );
    cometOuter.rotation.x = Math.PI / 2;
    const cometCore = new THREE.Mesh(
      new THREE.ConeGeometry(1.5, 7.6, 12, 1, true),
      new THREE.MeshBasicMaterial({ color: 0x050107, transparent: true, opacity: 0.92, side: THREE.DoubleSide, depthWrite: false })
    );
    cometCore.rotation.x = Math.PI / 2;
    cometGrp.add(cometCore, cometOuter);
    this.scene.add(cometGrp);

    let impacted = false;
    this.effects.push({
      mesh: cometGrp,
      life: 0.34,
      maxLife: 0.34,
      update: (e, dt) => {
        const p = 1 - e.life / e.maxLife;
        attacker.pos.lerpVectors(startPos, endPos, Math.min(1, p * 1.45));
        cometGrp.position.copy(attacker.pos).add(new THREE.Vector3(0, 2.0, 0));
        cometGrp.rotation.y = attacker.yaw;
        cometOuter.rotation.y += dt * 16;
        if (!impacted && p >= 0.62) {
          impacted = true;
          window.AnimeArena.sound.play('explosion');
          const detPt = attacker.pos.clone();
          this.spawnExplosionDome(detPt.clone().add(new THREE.Vector3(0, 1.8, 0)), '#dc2626', 8.8);
          this.spawnAntiMagicSlashWave(detPt.clone().add(new THREE.Vector3(0, 2.0, 0)), attacker.yaw, dashDir, 10.5, { tiltZ: 0.55, width: 5.4, sparks: 18 });
          if (this.vfxPool) {
            this.vfxPool.spawnShockwaveRing(new THREE.Vector3(detPt.x, 0.2, detPt.z), 0xef4444, 14.5, 0.45);
            this.vfxPool.spawnDustBurst(detPt, 14, { spread: 2.5, speed: 13, colorHex: 0x450a0a, scale: 1.2, duration: 0.58 });
          }
          this.game.addShake(0.95);
          if (target && target.hp > 0) {
            const seg = new THREE.Line3(startPos, endPos);
            const closest = new THREE.Vector3();
            seg.closestPointToPoint(target.pos, true, closest);
            if (closest.distanceTo(target.pos) < 6.8 || detPt.distanceTo(target.pos) < 9.5) {
              target.blocking = false;
              this.applyDamage(attacker, target, skill.damage * dmgScale, dashDir.clone().multiplyScalar(28).setY(10), 0.78, true);
              this.drainAntiMagicEnergy(target, 12, true);
            }
          }
        }
      }
    });
  }

  // --- FORM 1 [4]: BLACK DIVIDER! (2.5x Colossal Sword + 9u Energy Blade Slam + Blazing Floor Fissure + -15 EN!) ---
  doAstaBlackDivider(attacker, target, fwd, skill, dmgScale) {
    window.AnimeArena.sound.play('arise');
    this.game.showSkillBanner('BLACK DIVIDER — HẮC PHÂN KÍCH!!', '#b91c1c');
    attacker.anim = 'ultimate';
    attacker.animTimer = 1.15;
    attacker.astaDividerTimer = 1.15; // Enlarges real Demon-Slayer Sword to 2.5x in models.js!

    const reach = skill.range || 34;

    // Towering 9-Unit Pitch-Black & Blazing Crimson Energy Greatsword Manifestation swinging vertically downward!
    const bladePivot = new THREE.Group();
    bladePivot.position.set(attacker.pos.x, attacker.pos.y + 2.2, attacker.pos.z);
    bladePivot.rotation.y = attacker.yaw;

    const bladeVoid = new THREE.Mesh(
      new THREE.BoxGeometry(1.15, 9.6, 0.26),
      new THREE.MeshBasicMaterial({ color: 0x050107, transparent: true, opacity: 0.96 })
    );
    bladeVoid.position.y = 5.2;
    const bladeEdge = new THREE.Mesh(
      new THREE.BoxGeometry(1.65, 10.2, 0.16),
      new THREE.MeshBasicMaterial({ color: 0xdc2626, transparent: true, opacity: 0.88, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })
    );
    bladeEdge.position.y = 5.3;
    const bladeTip = new THREE.Mesh(
      new THREE.ConeGeometry(0.95, 2.4, 4),
      new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.94, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })
    );
    bladeTip.position.y = 11.4;
    bladePivot.add(bladeEdge, bladeVoid, bladeTip);
    bladePivot.rotation.x = -0.55;
    this.scene.add(bladePivot);

    let slammed = false;
    this.effects.push({
      mesh: bladePivot,
      life: 0.95,
      maxLife: 0.95,
      update: (e) => {
        const p = 1 - e.life / e.maxLife;
        bladePivot.position.set(attacker.pos.x, attacker.pos.y + 2.2, attacker.pos.z);
        bladePivot.rotation.y = attacker.yaw;
        if (p < 0.34) {
          // Raise colossal Black Divider high overhead!
          bladePivot.rotation.x = -0.55 - (p / 0.34) * 0.45;
          bladePivot.scale.setScalar(0.55 + (p / 0.34) * 0.75);
        } else if (p < 0.54) {
          // Lightning-fast vertical cleave slamming straight into the floor!
          const t = (p - 0.34) / 0.20;
          bladePivot.rotation.x = -1.0 + t * 2.58;
          bladePivot.scale.setScalar(1.3);
        } else {
          bladePivot.rotation.x = 1.58;
          const fade = Math.max(0, 1 - (p - 0.54) / 0.46);
          bladeVoid.material.opacity = 0.96 * fade;
          bladeEdge.material.opacity = 0.88 * fade;
          bladeTip.material.opacity = 0.94 * fade;
        }

        if (!slammed && p >= 0.50) {
          slammed = true;
          window.AnimeArena.sound.play('explosion');
          const liveFwd = new THREE.Vector3(Math.sin(attacker.yaw), 0, Math.cos(attacker.yaw)).normalize();

          // Blazing Crimson-Black Ground Splitting Fissure extending full 34u!
          const fisGrp = new THREE.Group();
          fisGrp.position.set(attacker.pos.x, 0.14, attacker.pos.z);
          fisGrp.rotation.y = attacker.yaw;
          const fisGlow = new THREE.Mesh(
            new THREE.PlaneGeometry(3.4, reach),
            new THREE.MeshBasicMaterial({ color: 0xdc2626, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false, toneMapped: false })
          );
          fisGlow.rotation.x = -Math.PI / 2;
          fisGlow.position.z = reach * 0.5;
          const fisCore = new THREE.Mesh(
            new THREE.PlaneGeometry(1.15, reach),
            new THREE.MeshBasicMaterial({ color: 0x050107, transparent: true, opacity: 0.96, side: THREE.DoubleSide, depthWrite: false })
          );
          fisCore.rotation.x = -Math.PI / 2;
          fisCore.position.set(0, 0.03, reach * 0.5);
          fisGrp.add(fisGlow, fisCore);
          this.scene.add(fisGrp);
          this.effects.push({
            mesh: fisGrp,
            life: 1.25,
            maxLife: 1.25,
            update: (fe) => {
              const fr = fe.life / fe.maxLife;
              fisGlow.material.opacity = fr * 0.92;
              fisCore.material.opacity = fr * 0.96;
            }
          });

          // Vertical Anti-Magic Slash Wave tearing down the fissure!
          this.spawnAntiMagicSlashWave(attacker.pos.clone().add(new THREE.Vector3(liveFwd.x * 2, 2.8, liveFwd.z * 2)), attacker.yaw, liveFwd, reach, {
            tiltZ: Math.PI / 2, width: 6.8, duration: 0.42, sparks: 22
          });

          for (let d = 6; d <= Math.min(30, reach); d += 8) {
            const pPt = attacker.pos.clone().addScaledVector(liveFwd, d);
            this.spawnCrater(pPt, 6.2, 0xdc2626);
            this.spawnRockDebris(pPt, 8, 17);
            if (this.vfxPool) {
              this.vfxPool.spawnShockwaveRing(new THREE.Vector3(pPt.x, 0.2, pPt.z), 0xdc2626, 12.5, 0.45);
              this.vfxPool.spawnDustBurst(pPt, 8, { spread: 2.4, speed: 12, colorHex: 0x450a0a, scale: 1.2, duration: 0.6 });
            }
          }
          this.game.addShake(1.25);

          if (target && target.hp > 0) {
            const toT = new THREE.Vector3().subVectors(target.pos, attacker.pos);
            const proj = toT.dot(liveFwd);
            if (proj > -2 && proj <= reach + 3) {
              const perp = toT.clone().addScaledVector(liveFwd, -proj);
              perp.y *= 0.5;
              if (perp.length() <= 6.2) {
                target.blocking = false; // Absolute Guard Break!
                this.applyDamage(attacker, target, skill.damage * dmgScale, liveFwd.clone().multiplyScalar(28).setY(13), 0.95, true);
                this.drainAntiMagicEnergy(target, 15, true);
              }
            }
          }
        }
      }
    });
  }

  // --- FORM 1 [5 Ult]: INFINITE SLASH EQUINOX!! (Colossal Crossed Reality-Cleaving Anti-Magic Wave across 56u + -30 EN!) ---
  doAstaInfiniteSlash(attacker, target, fwd, skill, dmgScale) {
    window.AnimeArena.sound.play('excalibur');
    this.game.showSkillBanner('INFINITE SLASH EQUINOX — VÔ CỰC PHẢN MA TRẢM!!', '#ef4444');
    attacker.anim = 'ultimate';
    attacker.animTimer = 1.45;
    attacker.astaDividerTimer = 1.35;
    attacker.invulnerable = Math.max(attacker.invulnerable || 0, 1.1);

    const range = skill.range || 56;
    const origin = attacker.pos.clone().add(new THREE.Vector3(0, 2.6, 0));

    // Blinding Devil Union Charge Seal & Sky-Lightning Pillars!
    const chargeSeal = new THREE.Mesh(
      new THREE.PlaneGeometry(18, 18),
      new THREE.MeshBasicMaterial({
        map: this.getAstaFiveLeafSealTexture(),
        transparent: true,
        opacity: 0.96,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false
      })
    );
    chargeSeal.rotation.x = -Math.PI / 2;
    chargeSeal.position.set(attacker.pos.x, 0.16, attacker.pos.z);
    this.scene.add(chargeSeal);
    this.effects.push({
      mesh: chargeSeal,
      life: 1.45,
      maxLife: 1.45,
      update: (e, dt) => {
        const r = e.life / e.maxLife;
        chargeSeal.rotation.z += dt * 3.8;
        chargeSeal.material.opacity = r * 0.96;
      }
    });
    this.spawnSkyLightning(attacker.pos.clone(), 0xef4444);

    setTimeout(() => {
      if (!this.game || !this.game.inMatch || attacker.hp <= 0) return;
      window.AnimeArena.sound.play('explosion');
      const liveFwd = new THREE.Vector3(Math.sin(attacker.yaw), 0, Math.cos(attacker.yaw)).normalize();
      const slashOrigin = attacker.pos.clone().add(new THREE.Vector3(liveFwd.x * 2.5, 2.8, liveFwd.z * 2.5));

      // Colossal Vertical + Horizontal Crossed Reality-Cleaving Crimson-Black Anti-Magic Crescent Waves!
      this.spawnAntiMagicSlashWave(slashOrigin, attacker.yaw, liveFwd, range, { tiltZ: 0.04, width: 12.5, duration: 0.72, sparks: 24 });
      this.spawnAntiMagicSlashWave(slashOrigin, attacker.yaw, liveFwd, range, { tiltZ: Math.PI / 2, width: 11.5, duration: 0.72, sparks: 20 });
      this.spawnAntiMagicSlashWave(slashOrigin, attacker.yaw, liveFwd, range * 0.92, { tiltZ: 0.78, mirror: true, width: 10.2, duration: 0.65, sparks: 14 });
      this.spawnAntiMagicSlashWave(slashOrigin, attacker.yaw, liveFwd, range * 0.92, { tiltZ: -0.78, mirror: false, width: 10.2, duration: 0.65, sparks: 14 });

      // Twin Glowing Obsidian-Crimson Floor Fissures stretching across the entire arena!
      const fisGrp = new THREE.Group();
      fisGrp.position.set(attacker.pos.x, 0.15, attacker.pos.z);
      fisGrp.rotation.y = attacker.yaw;
      [-2.2, 2.2].forEach((lat) => {
        const fOuter = new THREE.Mesh(
          new THREE.PlaneGeometry(2.6, range),
          new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false, toneMapped: false })
        );
        fOuter.rotation.x = -Math.PI / 2;
        fOuter.position.set(lat, 0, range * 0.5);
        const fCore = new THREE.Mesh(
          new THREE.PlaneGeometry(0.95, range),
          new THREE.MeshBasicMaterial({ color: 0x050107, transparent: true, opacity: 0.96, side: THREE.DoubleSide, depthWrite: false })
        );
        fCore.rotation.x = -Math.PI / 2;
        fCore.position.set(lat, 0.03, range * 0.5);
        fisGrp.add(fOuter, fCore);
      });
      this.scene.add(fisGrp);
      this.effects.push({
        mesh: fisGrp,
        life: 1.5,
        maxLife: 1.5,
        update: (fe) => {
          const fr = fe.life / fe.maxLife;
          fisGrp.children.forEach((ch) => { if (ch.material) ch.material.opacity = fr * 0.94; });
        }
      });

      // Triple Shockwave Rings + Lightning Sky-Pillars down the path!
      if (this.vfxPool) {
        const gPt = new THREE.Vector3(attacker.pos.x, 0.22, attacker.pos.z);
        this.vfxPool.spawnShockwaveRing(gPt, 0xdc2626, 28.0, 0.80);
        this.vfxPool.spawnShockwaveRing(gPt.clone().add(new THREE.Vector3(0, 0.1, 0)), 0xef4444, 20.0, 0.62);
        this.vfxPool.spawnShockwaveRing(gPt.clone().add(new THREE.Vector3(0, 0.18, 0)), 0xfff1f2, 13.0, 0.45);
        this.vfxPool.spawnDustBurst(gPt, 20, { spread: 5.5, speed: 20, colorHex: 0x450a0a, scale: 1.5, duration: 0.88 });
      }
      for (let d = 10; d <= Math.min(48, range); d += 12) {
        const pPt = attacker.pos.clone().addScaledVector(liveFwd, d);
        this.spawnCrater(pPt, 8.2, 0xef4444);
        this.spawnSkyLightning(pPt, 0xef4444);
      }
      this.game.addShake(1.48);

      if (target && target.hp > 0) {
        const toT = new THREE.Vector3().subVectors(target.pos, attacker.pos);
        const proj = toT.dot(liveFwd);
        if (proj > -3 && proj <= range + 4) {
          const perp = toT.clone().addScaledVector(liveFwd, -proj);
          perp.y *= 0.45;
          if (perp.length() <= 10.5) {
            target.blocking = false;
            this.applyDamage(attacker, target, skill.damage * dmgScale, liveFwd.clone().multiplyScalar(36).setY(15), 1.25, true);
            this.drainAntiMagicEnergy(target, 30, true);
          }
        }
      }
    }, 320);
  }

  // =========================================================================
  // LEVI ACKERMAN — ATTACK ON TITAN (ODM GEAR, BEYBLADE, NAPE DASH, THUNDER SPEARS)
  // =========================================================================
  spawnLeviCableLine(fromPos, toPos, colorHex = 0xe2e8f0, life = 0.28) {
    const dir = new THREE.Vector3().subVectors(toPos, fromPos);
    const len = Math.max(0.2, dir.length());
    const cable = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.032, len, 6),
      new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.92, toneMapped: false })
    );
    cable.position.copy(fromPos).addScaledVector(dir, 0.5);
    cable.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
    this.scene.add(cable);
    this.effects.push({
      mesh: cable,
      life,
      maxLife: life,
      update: (e) => { if (cable.material) cable.material.opacity = (e.life / e.maxLife) * 0.92; }
    });
  }

  spawnLeviXSlash(center, colorHex = 0xf8fafc, scale = 1.0) {
    const grp = new THREE.Group();
    grp.position.copy(center);
    grp.rotation.y = Math.random() * Math.PI * 2;
    [-0.65, 0.65].forEach((rz) => {
      const bladeArc = new THREE.Mesh(
        new THREE.PlaneGeometry(5.8 * scale, 0.44 * scale),
        new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.96, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false, toneMapped: false })
      );
      bladeArc.rotation.z = rz;
      grp.add(bladeArc);
    });
    this.scene.add(grp);
    this.effects.push({
      mesh: grp,
      life: 0.28,
      maxLife: 0.28,
      update: (e) => {
        const r = e.life / e.maxLife;
        const s = 1 + (1 - r) * 0.55;
        grp.scale.set(s, s, s);
        grp.children.forEach((c) => { if (c.material) c.material.opacity = r * 0.96; });
      }
    });
  }

  doLeviBladeM1(attacker, target, skill, fwd, dmgScale) {
    const sfx = window.AnimeArena.sound;
    sfx.play('slash');
    const isF1 = (attacker.formIndex || 0) >= 1;
    attacker.comboStep = ((attacker.comboStep || 0) + 1) % 4;
    attacker.anim = 'attack';
    attacker.animTimer = 0.22;
    const isFinisher = attacker.comboStep === 3;
    const col = isF1 ? '#38bdf8' : '#e2e8f0';
    this.spawnLimbTrail(attacker, { color: col, radius: isF1 ? 3.2 : 2.5, tiltZ: attacker.comboStep % 2 === 0 ? 0.55 : -0.55, duration: 0.14, isFinisher });

    if (target && target.hp > 0) {
      const toT = new THREE.Vector3().subVectors(target.pos, attacker.pos);
      if (toT.length() <= (skill.range || 8.4) + 1.5) {
        const dmg = skill.damage * dmgScale * (isFinisher ? 1.35 : 1.0);
        const kb = fwd.clone().multiplyScalar(isFinisher ? 18 : 6).setY(isFinisher ? 5.5 : 1.2);
        this.applyDamage(attacker, target, dmg, kb, isFinisher ? 0.34 : 0.11, isFinisher);
        this.spawnLeviXSlash(target.pos.clone().add(new THREE.Vector3(0, 1.8, 0)), isF1 ? 0x7dd3fc : 0xf8fafc, isFinisher ? 0.95 : 0.58);
      }
    }
  }

  doLeviGrapple(attacker, target, fwd, skill, dmgScale) {
    const sfx = window.AnimeArena.sound;
    sfx.play('teleport');
    const isF1 = (attacker.formIndex || 0) >= 1;
    attacker.anim = 'skill';
    attacker.animTimer = 0.50;
    const startPos = attacker.pos.clone().add(new THREE.Vector3(0, 1.5, 0));
    const goalPos = (target && target.hp > 0)
      ? target.pos.clone()
      : attacker.pos.clone().addScaledVector(fwd, Math.min(28, skill.range || 30));
    const cableCol = isF1 ? 0x38bdf8 : 0xe2e8f0;
    this.spawnLeviCableLine(startPos.clone().add(new THREE.Vector3(-0.4, 0, 0)), goalPos.clone().add(new THREE.Vector3(-0.8, 1.8, 0)), cableCol, 0.34);
    this.spawnLeviCableLine(startPos.clone().add(new THREE.Vector3(0.4, 0, 0)), goalPos.clone().add(new THREE.Vector3(0.8, 1.8, 0)), cableCol, 0.34);
    this.spawnRingWave(new THREE.Vector3(attacker.pos.x, 1.2, attacker.pos.z), 0xe2e8f0, 7.5, 0.32);

    const dir = new THREE.Vector3().subVectors(goalPos, attacker.pos);
    const dist = Math.max(0.1, dir.length());
    dir.normalize();
    const stopDist = Math.max(0, Math.min(skill.range || 36, dist - 2.2));
    attacker.pos.addScaledVector(dir, stopDist);
    attacker.yaw = Math.atan2(dir.x, dir.z);

    if (this.vfxPool) {
      this.vfxPool.spawnDustBurst(attacker.pos.clone().add(new THREE.Vector3(0, 0.3, 0)), 14, { spread: 2.2, speed: 11, colorHex: 0xe2e8f0, scale: 0.9, duration: 0.42 });
    }
    this.spawnLeviXSlash(attacker.pos.clone().addScaledVector(dir, 2.2).add(new THREE.Vector3(0, 1.8, 0)), isF1 ? 0x38bdf8 : 0xffffff, 1.25);
    this.game.addShake(0.65);

    if (target && target.hp > 0 && attacker.pos.distanceTo(target.pos) <= 9.5) {
      sfx.play('slash');
      this.applyDamage(attacker, target, skill.damage * dmgScale, dir.clone().multiplyScalar(22).setY(8.5), 0.55, true);
    }
  }

  doLeviBeyblade(attacker, target, skill, dmgScale) {
    const sfx = window.AnimeArena.sound;
    sfx.play('slash');
    const isF1 = (attacker.formIndex || 0) >= 1;
    const hits = skill.count || 5;
    attacker.anim = 'skill';
    attacker.animTimer = 0.78;
    attacker.leviSpinTimer = 0.76;
    const r = skill.range || 16;

    for (let i = 0; i < hits; i++) {
      setTimeout(() => {
        if (!attacker || attacker.hp <= 0) return;
        const col = (i % 2 === 0) ? (isF1 ? 0x38bdf8 : 0xf8fafc) : (isF1 ? 0x93c5fd : 0xef4444);
        this.spawnRingWave(attacker.pos.clone().add(new THREE.Vector3(0, 1.45 + (i % 3) * 0.35, 0)), col, r * 0.85, 0.24);
        this.spawnLeviXSlash(attacker.pos.clone().add(new THREE.Vector3(0, 1.7, 0)), col, 1.05 + (isF1 ? 0.25 : 0));
        if (i % 2 === 0) sfx.play('slash');
        if (target && target.hp > 0 && attacker.pos.distanceTo(target.pos) <= r + 2.5) {
          const push = new THREE.Vector3().subVectors(target.pos, attacker.pos).normalize();
          if (i === hits - 1) target.blocking = false;
          this.applyDamage(attacker, target, (skill.damage / hits) * dmgScale, push.multiplyScalar(i === hits - 1 ? 24 : 5).setY(i === hits - 1 ? 9 : 2), i === hits - 1 ? 0.6 : 0.14, i === hits - 1);
        }
      }, i * 115);
    }
  }

  doLeviNapeDash(attacker, target, fwd, skill, dmgScale) {
    const sfx = window.AnimeArena.sound;
    sfx.play('teleport');
    const isF1 = (attacker.formIndex || 0) >= 1;
    attacker.anim = 'skill';
    attacker.animTimer = 0.42;
    this.spawnRingWave(new THREE.Vector3(attacker.pos.x, 1.0, attacker.pos.z), 0xe2e8f0, 6.5, 0.28);

    if (target && target.hp > 0) {
      const tFwd = new THREE.Vector3(Math.sin(target.yaw || 0), 0, Math.cos(target.yaw || 0));
      attacker.pos.copy(target.pos).addScaledVector(tFwd, -2.9);
      attacker.pos.y = target.pos.y;
      const toT = new THREE.Vector3().subVectors(target.pos, attacker.pos).normalize();
      attacker.yaw = Math.atan2(toT.x, toT.z);
    } else {
      attacker.pos.addScaledVector(fwd, Math.min(20, skill.range || 24));
    }

    sfx.play('slash');
    this.spawnLeviXSlash(attacker.pos.clone().add(new THREE.Vector3(Math.sin(attacker.yaw) * 2.4, 1.9, Math.cos(attacker.yaw) * 2.4)), isF1 ? 0xef4444 : 0xf87171, 1.55);
    this.game.addShake(0.85);

    if (target && target.hp > 0 && attacker.pos.distanceTo(target.pos) <= 9.5) {
      target.blocking = false; // Guard Break nape execution!
      const hitDir = new THREE.Vector3().subVectors(target.pos, attacker.pos).normalize();
      this.applyDamage(attacker, target, skill.damage * dmgScale, hitDir.multiplyScalar(28).setY(10), 0.72, true);
    }
  }

  doLeviThunderSpear(attacker, target, fwd, skill, dmgScale) {
    const sfx = window.AnimeArena.sound;
    sfx.play('rasengan');
    const count = skill.count || 2;
    attacker.anim = 'skill';
    attacker.animTimer = 0.45;
    for (let i = 0; i < count; i++) {
      const spread = (i - (count - 1) * 0.5) * 0.16;
      const dir = new THREE.Vector3(Math.sin(attacker.yaw + spread), 0, Math.cos(attacker.yaw + spread)).normalize();
      const spear = new THREE.Group();
      const shaft = new THREE.Mesh(
        new THREE.CylinderGeometry(0.11, 0.08, 2.2, 8),
        new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7, roughness: 0.35 })
      );
      shaft.rotation.x = Math.PI * 0.5;
      const warhead = new THREE.Mesh(
        new THREE.ConeGeometry(0.22, 0.58, 8),
        new THREE.MeshBasicMaterial({ color: 0xf97316, toneMapped: false })
      );
      warhead.rotation.x = Math.PI * 0.5;
      warhead.position.z = 1.25;
      spear.add(shaft, warhead);
      spear.position.copy(attacker.pos).add(new THREE.Vector3(dir.x * 1.8 + (i % 2 === 0 ? -0.8 : 0.8), 2.1, dir.z * 1.8));
      spear.rotation.y = Math.atan2(dir.x, dir.z);
      this.scene.add(spear);

      this.projectiles.push({
        mesh: spear,
        owner: attacker,
        target,
        vel: dir.clone().multiplyScalar(42),
        homing: 2.6,
        radius: 2.4,
        damage: (skill.damage / count) * dmgScale,
        color: '#f97316',
        life: 1.5,
        kbForce: 26,
        explodeRadius: 6.5
      });
    }
  }

  doLeviHumanityStrongest(attacker, target, fwd, skill, dmgScale, isAwakenedUlt = false) {
    const sfx = window.AnimeArena.sound;
    sfx.play('excalibur');
    this.game.showSkillBanner(isAwakenedUlt ? 'ACKERMAN — VÔ SONG TRẢM!!' : 'CHIẾN THẦN TRINH SÁT!!', '#38bdf8');
    attacker.anim = 'ultimate';
    attacker.animTimer = 1.35;
    attacker.leviSpinTimer = 1.25;
    const slashes = isAwakenedUlt ? 10 : 8;
    const center = (target && target.hp > 0) ? target.pos.clone() : attacker.pos.clone().addScaledVector(fwd, 12);

    this.spawnRingWave(new THREE.Vector3(center.x, 0.25, center.z), 0x38bdf8, isAwakenedUlt ? 24 : 18, 0.9);
    for (let i = 0; i < slashes; i++) {
      setTimeout(() => {
        if (!attacker || attacker.hp <= 0) return;
        const ang = (i / slashes) * Math.PI * 2;
        const rad = i === slashes - 1 ? 2.0 : 5.8;
        const pt = center.clone().add(new THREE.Vector3(Math.cos(ang) * rad, 1.4 + (i % 3) * 1.1, Math.sin(ang) * rad));
        this.spawnLeviCableLine(pt, center.clone().add(new THREE.Vector3(0, 1.8, 0)), i % 2 === 0 ? 0x38bdf8 : 0xf8fafc, 0.25);
        this.spawnLeviXSlash(center.clone().add(new THREE.Vector3(0, 1.8, 0)), i === slashes - 1 ? 0xef4444 : (i % 2 === 0 ? 0x38bdf8 : 0xffffff), i === slashes - 1 ? 2.2 : 1.15);
        sfx.play('slash');
        attacker.pos.set(pt.x, Math.max(0, pt.y - 1.2), pt.z);
        attacker.yaw = Math.atan2(center.x - pt.x, center.z - pt.z);

        const isLast = i === slashes - 1;
        if (target && target.hp > 0 && attacker.pos.distanceTo(target.pos) <= (isAwakenedUlt ? 18 : 14)) {
          if (isLast) target.blocking = false;
          this.applyDamage(
            attacker,
            target,
            (skill.damage / slashes) * dmgScale,
            isLast ? new THREE.Vector3(0, 13, 0) : new THREE.Vector3(0, 2.5, 0),
            isLast ? 1.0 : 0.14,
            isLast
          );
        }
        if (isLast) {
          this.spawnExplosionDome(center.clone().add(new THREE.Vector3(0, 1.8, 0)), isAwakenedUlt ? '#38bdf8' : '#e2e8f0', isAwakenedUlt ? 16 : 12);
          this.game.addShake(1.45);
          attacker.pos.y = 0;
        }
      }, i * 105);
    }
  }

  // --- SABER: STRIKE AIR WIND WAVE ---
  spawnWindWave(attacker, target, fwd, skill, dmgScale) {
    const grp = new THREE.Group();
    for (let i = 0; i < 3; i++) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(1.5 + i * 0.75, 0.18, 8, 20),
        new THREE.MeshBasicMaterial({ color: i === 1 ? 0xfef08a : 0x7dd3fc, transparent: true, opacity: 0.78 })
      );
      ring.position.z = i * 1.1;
      grp.add(ring);
    }
    grp.position.copy(attacker.pos).add(new THREE.Vector3(fwd.x * 2, 2.0, fwd.z * 2));
    grp.rotation.y = attacker.yaw;
    this.scene.add(grp);

    this.projectiles.push({
      mesh: grp,
      owner: attacker,
      target,
      vel: fwd.clone().multiplyScalar(32),
      homing: 1.5,
      radius: 3.1,
      damage: skill.damage * dmgScale,
      color: skill.color,
      life: 1.4,
      kbForce: 22,
      spinZ: 9
    });
  }

  // --- SABER: GOLDEN CRESCENT SWORD WAVES ---
  spawnCrescentWaves(attacker, target, fwd, skill, dmgScale) {
    this.spawnLimbTrail(attacker, { color: '#facc15', radius: 2.8, tiltZ: 0.15, duration: 0.16, isFinisher: true });
    [-0.24, 0, 0.24].forEach((angOffset) => {
      const dir = new THREE.Vector3(Math.sin(attacker.yaw + angOffset), 0, Math.cos(attacker.yaw + angOffset)).normalize();
      const wave = new THREE.Mesh(
        new THREE.TorusGeometry(2.0, 0.2, 6, 18, Math.PI * 0.85),
        new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.92 })
      );
      wave.position.copy(attacker.pos).add(new THREE.Vector3(dir.x * 2, 2.0, dir.z * 2));
      wave.rotation.y = attacker.yaw + angOffset + Math.PI / 2;
      this.scene.add(wave);
      this.projectiles.push({
        mesh: wave,
        owner: attacker,
        target,
        vel: dir.multiplyScalar(36),
        homing: 1.0,
        radius: 2.2,
        damage: skill.damage * dmgScale,
        color: '#facc15',
        life: 1.35,
        kbForce: 10
      });
    });
  }

  // --- SABER: AVALON HEAL & BARRIER ---
  doAvalonBarrier(attacker, target, skill, dmgScale) {
    attacker.hp = Math.min(attacker.maxHp, attacker.hp + 145);
    attacker.invulnerable = 2.6;
    this.game.spawnDamagePopup(attacker.pos, '+145 HP', '#4ade80');

    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(3.4, 20, 16),
      new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.35, wireframe: true })
    );
    this.scene.add(dome);
    this.effects.push({
      mesh: dome,
      life: 2.6,
      maxLife: 2.6,
      update: (e, dt) => {
        dome.position.copy(attacker.pos).add(new THREE.Vector3(0, 2.0, 0));
        dome.rotation.y += dt * 2.2;
        dome.material.opacity = (e.life / e.maxLife) * 0.42;
      }
    });

    if (target && target.hp > 0 && attacker.pos.distanceTo(target.pos) <= skill.range) {
      const push = new THREE.Vector3().subVectors(target.pos, attacker.pos).setY(0).normalize();
      this.applyDamage(attacker, target, skill.damage * dmgScale, push.multiplyScalar(22).setY(6), 0.4, false);
    }
  }

  // --- NARUTO: RASENGAN DASH ---
  doRasenganDash(attacker, target, fwd, skill, dmgScale) {
    attacker.anim = 'skill';
    attacker.animTimer = 0.6;
    attacker.vel.x = fwd.x * 34;
    attacker.vel.z = fwd.z * 34;
    this.spawnLimbTrail(attacker, { color: '#38bdf8', radius: 2.55, tiltZ: -0.22, duration: 0.16, isFinisher: true });

    const grp = new THREE.Group();
    const core = new THREE.Mesh(
      new THREE.SphereGeometry(1.05, 16, 16),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.88 })
    );
    const shell = new THREE.Mesh(
      new THREE.TorusGeometry(1.35, 0.14, 8, 22),
      new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.9 })
    );
    grp.add(core, shell);
    this.scene.add(grp);

    let hitDone = false;
    this.effects.push({
      mesh: grp,
      life: 0.55,
      maxLife: 0.55,
      update: (e, dt) => {
        grp.position.copy(attacker.pos).add(new THREE.Vector3(fwd.x * 2.0, 2.0, fwd.z * 2.0));
        shell.rotation.x += dt * 24;
        shell.rotation.y += dt * 18;
        if (!hitDone && target && target.hp > 0 && attacker.pos.distanceTo(target.pos) < 5.2) {
          hitDone = true;
          const kb = fwd.clone().multiplyScalar(24);
          kb.y = 8;
          this.applyDamage(attacker, target, skill.damage * dmgScale, kb, 0.65, true);
          this.spawnBurst(target.pos.clone().add(new THREE.Vector3(0, 2, 0)), '#38bdf8', 30);
          this.game.addShake(0.65);
        }
      }
    });
  }

  // --- NARUTO: SHADOW CLONES ---
  spawnNarutoClones(attacker, target, totalDamage) {
    [-0.9, 0.9].forEach((side) => {
      const clone = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.85, 1.9, 0.5), new THREE.MeshToonMaterial({ color: 0xf97316 }));
      body.position.y = 1.4;
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 10), new THREE.MeshToonMaterial({ color: 0xfacc15 }));
      head.position.y = 2.7;
      clone.add(body, head);

      const sx = attacker.pos.x + Math.sin(attacker.yaw + side) * 4.2;
      const sz = attacker.pos.z + Math.cos(attacker.yaw + side) * 4.2;
      clone.position.set(sx, 0, sz);
      this.scene.add(clone);
      this.spawnBurst(clone.position.clone().add(new THREE.Vector3(0, 1.5, 0)), '#f8fafc', 12);

      this.summons.push({
        mesh: clone,
        owner: attacker,
        target,
        speed: 19,
        damage: totalDamage / 2,
        hitCooldown: 0,
        hitsLeft: 1,
        life: 6.5,
        color: '#fb923c'
      });
    });
  }

  // --- NARUTO: EXPLOSIVE KUNAI FAN ---
  spawnKunaiFan(attacker, target, fwd, skill, dmgScale) {
    for (let i = -2; i <= 2; i++) {
      const ang = attacker.yaw + i * 0.14;
      const dir = new THREE.Vector3(Math.sin(ang), 0, Math.cos(ang)).normalize();
      const kunai = new THREE.Group();
      const blade = new THREE.Mesh(new THREE.ConeGeometry(0.18, 1.3, 4), new THREE.MeshStandardMaterial({ color: 0xd4d4d8, metalness: 0.8 }));
      blade.rotation.x = Math.PI / 2;
      const tag = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.55), new THREE.MeshBasicMaterial({ color: 0xef4444 }));
      tag.position.z = -0.5;
      kunai.add(blade, tag);
      kunai.position.copy(attacker.pos).add(new THREE.Vector3(dir.x * 1.5, 2.2, dir.z * 1.5));
      kunai.rotation.y = ang;
      this.scene.add(kunai);

      this.projectiles.push({
        mesh: kunai,
        owner: attacker,
        target,
        vel: dir.multiplyScalar(44),
        homing: 1.8,
        radius: 1.5,
        damage: skill.damage * dmgScale,
        color: '#ef4444',
        life: 1.35,
        kbForce: 8,
        explodeOnHit: true
      });
    }
  }

  // --- NARUTO: WIND STYLE RASENSHURIKEN ---
  spawnRasenshuriken(attacker, target, fwd, damage) {
    const grp = new THREE.Group();
    const core = new THREE.Mesh(new THREE.SphereGeometry(1.0, 14, 14), new THREE.MeshBasicMaterial({ color: 0xe0f2fe }));
    grp.add(core);
    for (let i = 0; i < 4; i++) {
      const blade = new THREE.Mesh(
        new THREE.ConeGeometry(0.95, 3.6, 4),
        new THREE.MeshBasicMaterial({ color: 0x67e8f9, transparent: true, opacity: 0.82 })
      );
      blade.rotation.z = (i * Math.PI) / 2;
      blade.rotation.x = Math.PI / 2;
      blade.position.set(Math.cos((i * Math.PI) / 2) * 1.8, 0, Math.sin((i * Math.PI) / 2) * 1.8);
      grp.add(blade);
    }
    grp.position.copy(attacker.pos).add(new THREE.Vector3(fwd.x * 2, 2.5, fwd.z * 2));
    this.scene.add(grp);

    this.projectiles.push({
      mesh: grp,
      owner: attacker,
      target,
      vel: fwd.clone().multiplyScalar(32),
      homing: 2.2,
      radius: 3.0,
      damage,
      color: '#67e8f9',
      life: 1.9,
      kbForce: 20,
      spinY: 22,
      giantExplosion: 9.5
    });
  }

  // --- GIANT ULTIMATE ORB (Spirit Bomb / Tailed Beast Bomb) ---
  spawnGiantOrb(attacker, target, fwd, colorHex, coreHex, radius, damage, speed) {
    const grp = new THREE.Group();
    const core = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.72, 18, 18), new THREE.MeshBasicMaterial({ color: coreHex }));
    const outer = new THREE.Mesh(
      new THREE.SphereGeometry(radius, 18, 18),
      new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.58 })
    );
    grp.add(core, outer);
    grp.position.copy(attacker.pos).add(new THREE.Vector3(fwd.x * 2.5, 4.6, fwd.z * 2.5));
    this.scene.add(grp);

    const dir = fwd.clone();
    if (target && target.hp > 0) {
      dir.subVectors(target.pos.clone().add(new THREE.Vector3(0, 1.8, 0)), grp.position).normalize();
    }
    this.projectiles.push({
      mesh: grp,
      owner: attacker,
      target,
      vel: dir.multiplyScalar(speed),
      homing: 2.6,
      radius: radius + 1.6,
      damage,
      color: '#' + new THREE.Color(colorHex).getHexString(),
      life: 2.8,
      kbForce: 28,
      giantExplosion: 13
    });
  }

  // --- VFX HELPERS (ZERO-ALLOCATION POOLED!) ---
  spawnRingWave(pos, colorHex, maxRadius, duration) {
    if (this.vfxPool) {
      this.vfxPool.spawnShockwaveRing(pos, colorHex, maxRadius, duration);
      return;
    }
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.6, 1.4, 32),
      new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.85, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.copy(pos);
    this.scene.add(ring);
    this.effects.push({
      mesh: ring,
      life: duration,
      maxLife: duration,
      update: (e) => {
        const p = 1 - e.life / e.maxLife;
        const s = 1 + p * maxRadius;
        ring.scale.set(s, s, 1);
        ring.material.opacity = (1 - p) * 0.85;
      }
    });
  }

  spawnBurst(pos, colorStr, count = 16) {
    if (this.vfxPool) {
      this.vfxPool.spawnRadialSparks(pos, colorStr, count, 1.0);
      return;
    }
    const grp = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(colorStr), transparent: true, opacity: 0.95 });
    const particles = [];
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.18 + Math.random() * 0.25, 6, 6), mat.clone());
      m.position.copy(pos);
      const v = new THREE.Vector3(
        (Math.random() - 0.5) * 20,
        (Math.random() - 0.2) * 18,
        (Math.random() - 0.5) * 20
      );
      grp.add(m);
      particles.push({ m, v });
    }
    this.scene.add(grp);
    this.effects.push({
      mesh: grp,
      life: 0.45,
      maxLife: 0.45,
      update: (e, dt) => {
        const alpha = e.life / e.maxLife;
        for (const pt of particles) {
          pt.m.position.addScaledVector(pt.v, dt);
          pt.v.y -= 18 * dt;
          pt.m.material.opacity = alpha;
          pt.m.scale.setScalar(Math.max(0.05, alpha));
        }
      }
    });
  }

  spawnExplosionDome(pos, colorStr, radius) {
    window.AnimeArena.sound.play('explosion');
    this.game.addShake(0.75);
    const colHex = new THREE.Color(colorStr).getHex();
    this.spawnCrater(pos, Math.min(12, radius * 0.75), colHex);
    this.spawnRockDebris(pos, 12, 16);
    this.spawnSmokeCloud(pos, 10, radius * 0.45, 0xd6d3d1);
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(1, 20, 16),
      new THREE.MeshBasicMaterial({ color: colHex, transparent: true, opacity: 0.72 })
    );
    dome.position.copy(pos);
    this.scene.add(dome);
    this.effects.push({
      mesh: dome,
      life: 0.6,
      maxLife: 0.6,
      update: (e) => {
        const p = 1 - e.life / e.maxLife;
        dome.scale.setScalar(1 + p * radius);
        dome.material.opacity = (1 - p) * 0.72;
      }
    });
    this.spawnRingWave(new THREE.Vector3(pos.x, 0.15, pos.z), colHex, radius * 1.4, 0.55);
  }

  // --- GILGAMESH: GATE OF BABYLON GOLDEN WEAPON HAILSTORM ---
  spawnGateOfBabylon(attacker, target, fwd, skill, dmgScale) {
    const count = skill.count || 8;
    const right = new THREE.Vector3(Math.cos(attacker.yaw), 0, -Math.sin(attacker.yaw));
    for (let i = 0; i < count; i++) {
      setTimeout(() => {
        if (attacker.hp <= 0) return;
        window.AnimeArena.sound.play('slash');
        const offsetX = (i - (count - 1) / 2) * 0.9;
        const offsetY = 2.4 + (i % 3) * 0.95;
        const origin = attacker.pos.clone()
          .addScaledVector(right, offsetX)
          .addScaledVector(fwd, -0.8)
          .add(new THREE.Vector3(0, offsetY, 0));

        // Glowing golden ripple portal
        const portal = new THREE.Mesh(
          new THREE.RingGeometry(0.45, 0.72, 16),
          new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.9, side: THREE.DoubleSide })
        );
        portal.position.copy(origin);
        portal.rotation.y = attacker.yaw;
        this.scene.add(portal);
        this.effects.push({
          mesh: portal,
          life: 0.55,
          maxLife: 0.55,
          update: (e) => {
            portal.rotation.z += 0.18;
            portal.material.opacity = e.life / e.maxLife;
          }
        });

        // Golden Noble Phantasm Spear/Sword launching from portal!
        const sword = new THREE.Group();
        const blade = new THREE.Mesh(
          new THREE.ConeGeometry(0.22, 2.5, 4),
          new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? 0xfacc15 : 0xfef08a })
        );
        blade.rotation.x = Math.PI / 2;
        const guard = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.14, 0.14), new THREE.MeshBasicMaterial({ color: 0xef4444 }));
        guard.position.z = -0.9;
        sword.add(blade, guard);
        sword.position.copy(origin);

        const dir = fwd.clone();
        if (target && target.hp > 0) {
          dir.subVectors(target.pos.clone().add(new THREE.Vector3(0, 1.8, 0)), origin).normalize();
        }
        sword.lookAt(origin.clone().add(dir));
        this.scene.add(sword);

        this.projectiles.push({
          mesh: sword,
          owner: attacker,
          target,
          vel: dir.multiplyScalar(48),
          homing: 2.8,
          radius: 1.7,
          damage: skill.damage * dmgScale,
          color: '#facc15',
          life: 1.6,
          kbForce: 8
        });
      }, i * 75);
    }
  }

  // --- APPLY DAMAGE, KNOCKBACK & GILGAMESH IMMORTAL / ONE-SHOT PASSIVE ---
  applyDamage(attacker, target, rawDamage, knockbackVec, stunSec = 0.2, isHeavy = false, fromNetwork = false) {
    if (!target || target.hp <= 0) return;

    // Check Gilgamesh One-Shot Kill (Tất Sát) when his 10s Immortal Passive is active!
    const isOneShot = !!(attacker && (attacker.gilgameshImmortalTimer || 0) > 0);
    const effectiveRaw = isOneShot ? 9999 : rawDamage;

    // In Online Mode, attacker's client is authoritative for its own hits to prevent HP desync
    if (this.game.mode === 'online' && !fromNetwork) {
      if (attacker && !attacker.isLocal) return;
      if (attacker && attacker.isLocal) {
        this.game.net.sendHit(effectiveRaw, knockbackVec, stunSec, isHeavy || isOneShot);
      }
    }

    // GILGAMESH ZASSHU COUNTER CHECK!
    if ((target.zasshuCounterTimer || 0) > 0 && attacker && attacker !== target) {
      target.zasshuCounterTimer = 0;
      this.game.spawnDamagePopup(target.pos, '👑 ZASSHU!! PHẢN ĐÒN!', '#f59e0b');
      if (this.vfxPool) {
        const counterPt = target.pos.clone().add(new THREE.Vector3(0, 1.85, 0));
        this.vfxPool.spawnShockwaveRing(target.pos.clone().add(new THREE.Vector3(0, 0.2, 0)), 0xdc2626, 12.5, 0.45);
        this.vfxPool.spawnShockwaveRing(target.pos.clone().add(new THREE.Vector3(0, 0.25, 0)), 0xf59e0b, 8.8, 0.36);
        this.vfxPool.spawnRadialSparks(counterPt, '#f59e0b', 18, 1.15);
        this.vfxPool.spawnRadialSparks(counterPt, '#dc2626', 12, 1.0);
        this.vfxPool.spawnImpactFlash(counterPt, 0xffd166, true);
      }
      this.doABAEnkiduPierce(target, attacker, target.zasshuSkill || { damage: 165, range: 50 }, target.zasshuDmgScale || 1.0);
      return;
    }

    // ASTA ANTI-MAGIC COUNTER CHECK (CAUSALITY BREAK)!
    if ((target.astaCounterTimer || 0) > 0 && attacker && attacker !== target) {
      target.astaCounterTimer = 0;
      this.triggerAstaCounterExplosion(target, attacker, target.astaCounterSkill || { damage: 155, range: 16 }, target.astaCounterDmgScale || 1.0);
      return;
    }

    // Gilgamesh 10-Second Complete Immortality check!
    if ((target.gilgameshImmortalTimer || 0) > 0) {
      this.game.spawnDamagePopup(target.pos, '👑 BẤT TỬ!', '#fde047');
      window.AnimeArena.sound.play('block');
      return;
    }

    // ULTRA GOKU AUTONOMOUS ULTRA INSTINCT AUTO-DODGE (50% chance to dodge ANY enemy skill/hit!)
    const targetForm = window.AnimeArena.getFighterFormData(target.charId, target.formIndex);
    if (targetForm.dodgeChance && targetForm.dodgeChance > 0 && Math.random() < targetForm.dodgeChance) {
      this.spawnAfterimage(target, 0xe0f2fe);
      const side = Math.random() < 0.5 ? 1 : -1;
      const rightX = Math.cos(target.yaw) * side;
      const rightZ = -Math.sin(target.yaw) * side;
      target.pos.x += rightX * 3.8;
      target.pos.z += rightZ * 3.8;
      this.spawnRingWave(new THREE.Vector3(target.pos.x, 0.16, target.pos.z), 0xe0f2fe, 7, 0.35);
      this.game.spawnDamagePopup(target.pos, '⚡ BẢN NĂNG VÔ CỰC: NÉ!', '#e0f2fe');
      window.AnimeArena.sound.play('teleport');
      return;
    }

    if (target.invulnerable > 0) {
      this.game.spawnDamagePopup(target.pos, 'MIỄN NHIỄM!', '#fde047');
      window.AnimeArena.sound.play('block');
      return;
    }

    let finalDmg = isOneShot ? 9999 : effectiveRaw * (1 - (target.config.stats.defense || 0));
    if (!isOneShot && this.isInDomain(target)) {
      finalDmg *= 0.85; // Monarch's Domain +15% DEF!
    }
    let blocked = false;
    if (target.blocking && !isOneShot) {
      finalDmg *= 0.25;
      blocked = true;
      window.AnimeArena.sound.play('block');
    } else {
      window.AnimeArena.sound.play(isHeavy || isOneShot ? 'heavy_hit' : 'hit');
    }

    finalDmg = Math.max(4, Math.round(finalDmg));
    target.hp = Math.max(0, target.hp - finalDmg);
    target.energy = Math.min(target.maxEnergy, target.energy + 7);

    // TRIGGER GILGAMESH PASSIVE AT <= 30% HP: 10s IMMORTALITY + ONE-SHOT KILL!
    if (target.config.passive === 'gilgamesh_immortal_oneshot' && !target.gilgameshPassiveUsed && target.hp <= target.maxHp * 0.30) {
      target.gilgameshPassiveUsed = true;
      target.hp = Math.max(Math.ceil(target.maxHp * 0.15), target.hp); // Survives lethal blow & stands immortal!
      target.gilgameshImmortalTimer = 10.0;
      window.AnimeArena.sound.play('excalibur');
      this.spawnRingWave(target.pos.clone().add(new THREE.Vector3(0, 0.25, 0)), 0xfacc15, 22, 0.9);
      this.spawnBurst(target.pos.clone().add(new THREE.Vector3(0, 2.0, 0)), '#ef4444', 36);
      this.game.addShake(0.95);
      this.game.showSkillBanner('👑 GILGAMESH: BẤT TỬ 10 GIÂY — CHIÊU THỨC TẤT SÁT!', '#fde047');
    }

    // Compute visceral impact point & directional hit vector (biased along strike knockback)
    const kbMag = knockbackVec ? knockbackVec.length() : 0;
    const hitDir = new THREE.Vector3();
    if (kbMag > 0.05) {
      hitDir.copy(knockbackVec).multiplyScalar(1 / kbMag);
    } else if (attacker && attacker.pos) {
      hitDir.subVectors(target.pos, attacker.pos);
      hitDir.y = 0.25;
      if (hitDir.lengthSq() > 0.0001) hitDir.normalize();
      else hitDir.set(0, 0.3, 1);
    } else {
      hitDir.set(0, 0.3, 1);
    }
    const impactPos = target.pos.clone().add(new THREE.Vector3(0, 1.85, 0));
    if (attacker && attacker.pos) {
      const toAtk = new THREE.Vector3().subVectors(attacker.pos, target.pos);
      toAtk.y = 0;
      if (toAtk.lengthSq() > 0.01) {
        impactPos.addScaledVector(toAtk.normalize(), 0.55);
      }
    }

    if (!blocked) {
      target.vel.add(knockbackVec);
      target.stunTimer = Math.max(target.stunTimer, stunSec);
      target.anim = target.hp <= 0 ? 'ko' : 'hit';
      target.animTimer = target.hp <= 0 ? 99 : Math.max(0.28, stunSec);

      // 1. Directional Hit Sparks (15-20+) + Crisp White-Gold Impact Flash Star (ZERO per-hit allocations!)
      const sparkColor = isOneShot
        ? '#ff3b3b'
        : (isHeavy ? '#ffe066' : this.getFighterVFXColor(attacker, '#fff3b0'));
      const sparkCount = isOneShot ? 24 : (isHeavy ? 20 : 16);
      if (this.vfxPool) {
        this.vfxPool.spawnHitSparks(impactPos, hitDir, sparkColor, sparkCount, isHeavy || isOneShot ? 1.25 : 1.0);
        this.vfxPool.spawnImpactFlash(impactPos, isOneShot ? 0xffa066 : 0xfff5c8, isHeavy || isOneShot);
        if (isHeavy || isOneShot) {
          this.vfxPool.spawnShockwaveRing(impactPos, isOneShot ? 0xef4444 : new THREE.Color(sparkColor).getHex(), isOneShot ? 8.5 : 5.2, 0.28, hitDir);
          if (target.pos.y <= 1.2) {
            this.vfxPool.spawnDustBurst(target.pos, isOneShot ? 12 : 7, { spread: 1.1, speed: 7.5, scale: 0.85, duration: 0.48 });
          }
        }
      } else {
        this.spawnBurst(impactPos, sparkColor, sparkCount);
      }

      // 2. 2-Frame Bright White Hit Flash on struck fighter
      if (target && target.visual && typeof target.visual.setHitFlash === 'function') {
        target.hitFlashFrames = 2;
        target.visual.setHitFlash(true);
      }

      // 3. Automatic Facial Expression ('hurt' for 0.40s on damage taken)
      this.setFighterExpression(target, 'hurt', 0.40);

      // 4. Hitstop: 0.06s solid melee/skill hits, 0.088-0.10s Heavy/Special/Finisher/Ultimate (skip tiny rapid DoT ticks)
      const nowMs = (typeof performance !== 'undefined' ? performance.now() : Date.now());
      const sinceLastStop = nowMs - (this._lastHitstopAt || 0);
      const isTinyDoT = !isHeavy && !isOneShot && (rawDamage < 28 || (stunSec <= 0.18 && sinceLastStop < 160));
      if (!isTinyDoT && (isOneShot || sinceLastStop >= 150)) {
        const stopDur = (isOneShot || rawDamage >= 175)
          ? 0.10
          : ((isHeavy || rawDamage >= 95 || kbMag >= 18) ? 0.088 : 0.06);
        if (this.game && typeof this.game.triggerHitstop === 'function') {
          this.game.triggerHitstop(stopDur);
        }
        this._lastHitstopAt = nowMs;
      }

      // 5. Force-Scaled Camera Shake
      const shakeAmt = isOneShot
        ? 0.95
        : (isHeavy
          ? Math.min(0.85, 0.36 + kbMag * 0.016 + finalDmg * 0.0014)
          : Math.min(0.42, 0.16 + kbMag * 0.012 + finalDmg * 0.001));
      if (this.game && typeof this.game.addShake === 'function') {
        this.game.addShake(shakeAmt);
      }
    } else {
      target.vel.addScaledVector(knockbackVec, 0.28);
      if (this.vfxPool) {
        this.vfxPool.spawnHitSparks(impactPos, hitDir, '#93c5fd', 10, 0.8);
        this.vfxPool.spawnImpactFlash(impactPos, 0xbae6fd, false);
      }
      if (isHeavy && this.game && typeof this.game.addShake === 'function') {
        this.game.addShake(0.16);
      }
    }

    if (attacker) {
      attacker.hitCombo = (attacker.hitCombo || 0) + 1;
      attacker.hitComboReset = 2.6;
    }

    this.game.spawnDamagePopup(
      target.pos,
      isOneShot ? '⚡ TẤT SÁT -9999!!' : (blocked ? `CHẶN -${finalDmg}` : (isHeavy ? `-${finalDmg}!` : `-${finalDmg}`)),
      isOneShot ? '#ef4444' : (blocked ? '#93c5fd' : (isHeavy ? '#fde047' : '#f87171'))
    );

    if (target.isDummy) {
      target.dummyRegenDelay = 3.5;
      this.game.recordDummyDamage(finalDmg);
      if (target.hp <= 0) {
        target.hp = target.maxHp;
        this.spawnSmokeCloud(target.pos, 8, 2.2, 0xfef3c7);
        this.game.spawnDamagePopup(target.pos, '🔄 NGƯỜI RƠM HỒI ĐẦY MÁU!', '#4ade80');
      }
      return;
    }

    if (target.hp <= 0) {
      this.game.onFighterKO(attacker, target);
    }
  }

  // Update pooled VFX independently (convenience helper for hitstop frames)
  updateVFX(dt) {
    if (this.vfxPool) this.vfxPool.update(dt);
  }

  // --- UPDATE PROJECTILES, SUMMONS & VFX ---
  update(dt) {
    // Tick zero-allocation pooled Hit Sparks, Flash Stars, Dust Puffs, Shockwave Rings & Ribbon Trails
    if (this.vfxPool) this.vfxPool.update(dt);

    // Update projectiles
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;

      if (p.homing && p.target && p.target.hp > 0) {
        const desired = new THREE.Vector3()
          .subVectors(p.target.pos.clone().add(new THREE.Vector3(0, 1.9, 0)), p.mesh.position)
          .normalize()
          .multiplyScalar(p.vel.length());
        p.vel.lerp(desired, Math.min(1, dt * p.homing));
      }

      p.mesh.position.addScaledVector(p.vel, dt);
      if ((p.babylonImpact || p.sjDaggerImpact) && p.vel.lengthSq() > 0.01) {
        p.mesh.lookAt(p.mesh.position.x + p.vel.x, p.mesh.position.y + p.vel.y, p.mesh.position.z + p.vel.z);
      }
      if (p.mesh.userData && p.mesh.userData.sjMeteorParts) {
        const mp = p.mesh.userData.sjMeteorParts;
        mp.bandA.rotation.z += dt * 11;
        mp.bandB.rotation.x -= dt * 13;
        mp.shardRing.rotation.y += dt * 9;
      }
      if (p.sjTrail && this.vfxPool) {
        p.trailAcc = (p.trailAcc || 0) + dt;
        if (p.trailAcc >= 0.032) {
          p.trailAcc = 0;
          const rev = p.vel.clone().normalize().negate();
          this.vfxPool.spawnHitSparks(p.mesh.position, rev, p.sjTrail, 2, 0.72);
        }
      }
      if (p.spinY) p.mesh.rotation.y += dt * p.spinY;
      if (p.spinZ) p.mesh.rotation.z += dt * p.spinZ;
      if (p.dragonUndulate && p.mesh.userData && p.mesh.userData.segments) {
        p.mesh.rotation.y = Math.atan2(p.vel.x, p.vel.z);
        p.mesh.userData.segments.forEach((seg, idx) => {
          seg.position.x = Math.sin(p.life * 16 + idx * 0.65) * 0.62;
          seg.position.y = Math.cos(p.life * 14 + idx * 0.55) * 0.42;
        });
      }

      let hit = false;
      if (p.target && p.target.hp > 0) {
        const tCenter = p.target.pos.clone().add(new THREE.Vector3(0, 1.9, 0));
        if (p.mesh.position.distanceTo(tCenter) <= p.radius + 1.2) {
          hit = true;
          const kb = p.vel.clone().setY(0).normalize().multiplyScalar(p.kbForce || 10);
          kb.y = p.giantExplosion ? 10 : 4;
          this.applyDamage(p.owner, p.target, p.damage, kb, p.giantExplosion ? 0.8 : 0.25, !!p.giantExplosion);
          if (p.astaDrainEn) {
            this.drainAntiMagicEnergy(p.target, p.astaDrainEn, true);
          }
        }
      }

      const groundHit = (p.babylonImpact || p.sjMeteorImpact) && p.mesh.position.y < 0.28;
      if (hit || groundHit || p.life <= 0 || p.mesh.position.y < -0.5) {
        if (p.giantExplosion) {
          this.spawnExplosionDome(p.mesh.position.clone(), p.color, p.giantExplosion);
        } else if (p.sjMeteorImpact && (hit || groundHit)) {
          const hitPt = p.mesh.position.clone();
          if (this.vfxPool) {
            const gPt = new THREE.Vector3(hitPt.x, 0.2, hitPt.z);
            this.vfxPool.spawnShockwaveRing(hitPt, 0x38bdf8, 6.8, 0.36, groundHit ? null : p.vel);
            this.vfxPool.spawnShockwaveRing(gPt, 0xa855f7, 8.2, 0.42);
            this.vfxPool.spawnRadialSparks(hitPt, '#38bdf8', 16, 1.15);
            this.vfxPool.spawnRadialSparks(hitPt, '#c084fc', 10, 1.0);
            this.vfxPool.spawnImpactFlash(hitPt, 0xe0f2fe, true);
            this.vfxPool.spawnDustBurst(gPt, 10, { spread: 1.8, speed: 9.5, colorHex: 0x3b0764, scale: 1.0, duration: 0.52 });
          } else {
            this.spawnBurst(hitPt, '#38bdf8', 18);
          }
          this.game.addShake(0.45);
        } else if (p.sjDaggerImpact && hit) {
          const hitPt = p.mesh.position.clone();
          if (this.vfxPool) {
            this.vfxPool.spawnShockwaveRing(hitPt, new THREE.Color(p.color || '#38bdf8').getHex(), 4.2, 0.28, p.vel);
            this.vfxPool.spawnRadialSparks(hitPt, p.color || '#38bdf8', 14, 1.05);
            this.vfxPool.spawnImpactFlash(hitPt, 0xf5f0ff, true);
          } else {
            this.spawnBurst(hitPt, p.color || '#38bdf8', 14);
          }
        } else if (p.babylonImpact && (hit || groundHit)) {
          const hitPt = p.mesh.position.clone();
          if (this.vfxPool) {
            this.vfxPool.spawnRadialSparks(hitPt, p.color || '#f59e0b', 8, 0.92);
            this.vfxPool.spawnRadialSparks(hitPt, p.impactAccent || '#dc2626', 6, 0.85);
            const ringPt = groundHit ? new THREE.Vector3(hitPt.x, 0.16, hitPt.z) : hitPt;
            this.vfxPool.spawnShockwaveRing(
              ringPt,
              p.ringColor || 0xf59e0b,
              p.groundDetonate ? 4.6 : 2.9,
              p.groundDetonate ? 0.34 : 0.24,
              groundHit ? null : p.vel
            );
            if (p.groundDetonate && groundHit) {
              this.vfxPool.spawnDustBurst(ringPt, 4, { spread: 0.9, speed: 6.2, colorHex: 0xb45309, scale: 0.72, duration: 0.42 });
            }
          } else {
            this.spawnBurst(hitPt, p.color || '#f59e0b', 12);
          }
        } else if (hit || p.explodeOnHit) {
          this.spawnBurst(p.mesh.position.clone(), p.color, 14);
        }
        this.disposeObj(p.mesh);
        this.projectiles.splice(i, 1);
      }
    }

    // Update summons (Shadow Army Knights & Naruto Shadow Clones)
    for (let i = this.summons.length - 1; i >= 0; i--) {
      const s = this.summons[i];
      s.life -= dt;
      s.hitCooldown = Math.max(0, s.hitCooldown - dt);
      if (s.swingTimer > 0) s.swingTimer = Math.max(0, s.swingTimer - dt);

      // Rising smoothly out of shadow portal on spawn
      if (s.spawnRise && s.spawnRise > 0) {
        s.spawnRise = Math.max(0, s.spawnRise - dt * 2.4);
        s.mesh.position.y = -s.spawnRise * s.spawnRise * 2.4;
      }

      let isMoving = false;
      if (s.who === 'healer' && s.owner && s.owner.hp > 0) {
        // SHADOW HEALER: Follows Jin-Woo & heals +14 HP/s when nearby!
        const toO = new THREE.Vector3().subVectors(s.owner.pos, s.mesh.position);
        toO.y = 0;
        const distO = toO.length();
        if (distO > 0.1) s.mesh.rotation.y = Math.atan2(toO.x, toO.z);
        if (distO > 4.2 && (!s.spawnRise || s.spawnRise < 0.35)) {
          toO.normalize();
          s.mesh.position.addScaledVector(toO, s.speed * dt);
          isMoving = true;
        }
        if (!s.spawnRise || s.spawnRise <= 0) {
          s.mesh.position.y = 0.55 + Math.sin(s.life * 6.5) * 0.28;
        }
        s.healTimer = (s.healTimer || 0) - dt;
        if (distO <= 9.5 && s.healTimer <= 0 && (!s.spawnRise || s.spawnRise <= 0.1)) {
          s.healTimer = 1.0;
          if (s.owner.hp < s.owner.maxHp) {
            const hAmt = 14;
            s.owner.hp = Math.min(s.owner.maxHp, s.owner.hp + hAmt);
            this.spawnBurst(s.owner.pos.clone().add(new THREE.Vector3(0, 1.8, 0)), '#4ade80', 6);
            this.game.spawnDamagePopup(s.owner.pos, `+${hAmt} HP`, '#4ade80');
          }
        }
      } else if (s.who === 'mage' && s.target && s.target.hp > 0) {
        // SHADOW MAGE: Keeps ranged distance (~13-22) & fires blockable cyan-violet fireballs!
        const toT = new THREE.Vector3().subVectors(s.target.pos, s.mesh.position);
        toT.y = 0;
        const dist = toT.length();
        if (dist > 0.1) s.mesh.rotation.y = Math.atan2(toT.x, toT.z);
        if (dist > 19 && (!s.spawnRise || s.spawnRise < 0.35)) {
          toT.normalize();
          s.mesh.position.addScaledVector(toT, s.speed * 0.72 * dt);
          isMoving = true;
        } else if (dist < 10 && (!s.spawnRise || s.spawnRise < 0.35)) {
          toT.normalize();
          s.mesh.position.addScaledVector(toT, -s.speed * 0.5 * dt);
          isMoving = true;
        }
        if (dist <= 30 && s.hitCooldown <= 0 && (!s.spawnRise || s.spawnRise <= 0.1)) {
          s.hitCooldown = 2.0;
          s.swingTimer = 0.35;
          s.hitsLeft -= 1;
          const origin = s.mesh.position.clone().add(new THREE.Vector3(0, 2.1, 0));
          const dir = new THREE.Vector3().subVectors(s.target.pos.clone().add(new THREE.Vector3(0, 1.5, 0)), origin).normalize();
          const orb = new THREE.Mesh(
            new THREE.SphereGeometry(0.46, 10, 8),
            new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
          );
          orb.position.copy(origin);
          this.scene.add(orb);
          this.projectiles.push({
            mesh: orb, owner: s.owner, target: s.target,
            vel: dir.multiplyScalar(28), homing: 0.6, radius: 1.4,
            damage: Math.max(12, s.damage * 0.7), color: '#38bdf8', life: 2.0, kbForce: 6
          });
          this.spawnBurst(origin, '#38bdf8', 6);
        }
      } else if (s.target && s.target.hp > 0) {
        const toT = new THREE.Vector3().subVectors(s.target.pos, s.mesh.position);
        toT.y = 0;
        const dist = toT.length();
        const atkDist = s.who === 'tank' ? 3.5 : 2.6;
        if (dist > 0.1) {
          s.mesh.rotation.y = Math.atan2(toT.x, toT.z);
        }
        if (dist > atkDist && (!s.spawnRise || s.spawnRise < 0.35)) {
          toT.normalize();
          s.mesh.position.addScaledVector(toT, s.speed * dt);
          isMoving = true;
          if (!s.spawnRise || s.spawnRise <= 0) {
            s.mesh.position.y = s.who === 'beru'
              ? 0.45 + Math.sin(s.life * 10) * 0.25
              : Math.abs(Math.sin(s.life * 14)) * 0.22;
          }
        } else if (dist <= atkDist && s.hitCooldown <= 0 && (!s.spawnRise || s.spawnRise <= 0.1)) {
          s.hitCooldown = s.who === 'beru' ? 0.38 : 0.82;
          s.swingTimer = s.who === 'beru' ? 0.24 : 0.35;
          s.hitsLeft -= 1;
          const kbDir = dist > 0.05 ? toT.clone().normalize() : new THREE.Vector3(0, 0, 1);
          const isHeavy = s.heavyKB || s.who === 'tank' || (s.who === 'beru' && s.hitsLeft === 0);
          if (isHeavy) s.target.blocking = false;
          const kb = kbDir.multiplyScalar(s.who === 'tank' ? 22 : 11).setY(s.who === 'tank' ? 9 : 4);
          this.applyDamage(s.owner, s.target, s.damage, kb, s.who === 'tank' ? 0.65 : 0.35, isHeavy);
          this.spawnBurst(s.mesh.position.clone().add(new THREE.Vector3(0, 1.8, 0)), s.color, 12);
        }
      }

      // Animate articulated R6 Shadow Soldier joints!
      if (s.parts) {
        const cyc = s.life * 14;
        if (s.parts.lLeg && s.parts.rLeg) {
          s.parts.lLeg.rotation.x = isMoving ? Math.sin(cyc) * 0.75 : 0.08;
          s.parts.rLeg.rotation.x = isMoving ? -Math.sin(cyc) * 0.75 : -0.08;
        }
        if (s.parts.lArm && s.parts.rArm) {
          if (s.swingTimer > 0) {
            const p = Math.sin((s.swingTimer / 0.35) * Math.PI);
            s.parts.rArm.rotation.x = -1.9 + p * 2.1;
            s.parts.lArm.rotation.x = s.who === 'beru' ? (-1.7 + p * 1.9) : -0.45;
          } else {
            s.parts.rArm.rotation.x = isMoving ? -0.55 + Math.sin(cyc) * 0.3 : -0.35;
            s.parts.lArm.rotation.x = isMoving ? -Math.sin(cyc) * 0.45 : -0.22;
          }
        }
        if (s.parts.plume) {
          s.parts.plume.rotation.x = Math.sin(s.life * 9) * 0.16;
          s.parts.plume.rotation.y = Math.cos(s.life * 6.5) * 0.18;
        }
        if (s.parts.wings && s.parts.wings.length) {
          s.parts.wings.forEach((w) => {
            w.grp.rotation.y = w.side * (0.25 + Math.sin(s.life * 28 + w.phase) * 0.45);
          });
        }
      }

      if (s.life <= 0 || s.hitsLeft <= 0) {
        this.spawnBurst(s.mesh.position.clone().add(new THREE.Vector3(0, 1.6, 0)), s.color, 12);
        this.disposeObj(s.mesh);
        this.summons.splice(i, 1);
      }
    }

    // Update timed VFX
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const e = this.effects[i];
      e.life -= dt;
      if (e.life <= 0) {
        this.disposeObj(e.mesh);
        this.effects.splice(i, 1);
      } else if (e.update) {
        e.update(e, dt);
      }
    }
  }
}

window.AnimeArena.CombatEngine = CombatEngine;
