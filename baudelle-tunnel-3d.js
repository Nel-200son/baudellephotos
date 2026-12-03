import * as THREE from 'three';

function createTunnelHorizonGlowTexture(isIvory) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(128, 128, 6, 128, 128, 126);
  if (isIvory) {
    g.addColorStop(0, 'rgba(147, 51, 234, 0.16)');
    g.addColorStop(0.50, 'rgba(192, 132, 252, 0.06)');
    g.addColorStop(1, 'rgba(244, 239, 250, 0)');
  } else {
    g.addColorStop(0, 'rgba(130, 14, 198, 0.52)');
    g.addColorStop(0.45, 'rgba(67, 0, 102, 0.26)');
    g.addColorStop(1, 'rgba(25, 1, 40, 0)');
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(c);
}

// Custom GLSL Shader for Museum Corridor Prints (clean pure-white cotton mat, fast 1-tap at rest)
const TUNNEL_ART_VERTEX = /* glsl */ `
  uniform float uTime;
  uniform float uWarp;
  uniform float uHover;

  varying vec2 vUv;
  varying float vSilk;

  void main() {
    vUv = uv;
    vec3 pos = position;

    // Gentle silk ripple when hovered (zero wasted sin/cos when calm)
    float silk = 0.0;
    if (uHover > 0.005) {
      silk = sin(uv.x * 4.8 + uTime * 2.2) * cos(uv.y * 3.8 - uTime * 1.6) * (uHover * 0.048);
      pos.z += silk + uHover * 0.24;
    }
    vSilk = silk;

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);

    // Smooth optical wide-angle warp driven by Z flight speed
    if (abs(uWarp) > 0.002) {
      float radial2 = dot(mvPos.xy, mvPos.xy) * 0.026;
      mvPos.z -= radial2 * uWarp * 1.15;
      mvPos.xy *= 1.0 + radial2 * abs(uWarp) * 0.04;
    }

    gl_Position = projectionMatrix * mvPos;
  }
`;

const TUNNEL_ART_FRAGMENT = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uHover;
  uniform float uHasTex;
  uniform float uWarp;

  varying vec2 vUv;
  varying float vSilk;

  void main() {
    float padX = 0.056;
    float padY = 0.060;

    bool inImg = (vUv.x > padX && vUv.x < 1.0 - padX && vUv.y > padY && vUv.y < 1.0 - padY);

    vec3 matCol = mix(vec3(0.992, 0.988, 0.998), vec3(1.0, 0.96, 0.82), uHover * 0.35);

    if (!inImg && vUv.x > padX - 0.005 && vUv.x < 1.0 - padX + 0.005 && vUv.y > padY - 0.005 && vUv.y < 1.0 - padY + 0.005) {
      float dx = min(abs(vUv.x - padX), abs(vUv.x - (1.0 - padX)));
      float dy = min(abs(vUv.y - padY), abs(vUv.y - (1.0 - padY)));
      float innerShadow = 1.0 - smoothstep(0.0, 0.004, min(dx, dy));
      matCol = mix(matCol, vec3(0.84, 0.78, 0.88), innerShadow * 0.42);
    }

    vec3 col = matCol;
    if (inImg) {
      vec2 iUv = vec2((vUv.x - padX) / (1.0 - 2.0 * padX), (vUv.y - padY) / (1.0 - 2.0 * padY));
      if (uHasTex > 0.5) {
        float absW = abs(uWarp);
        if (absW > 0.02) {
          float ca = min(absW * 0.008, 0.010);
          float rCh = texture2D(uMap, clamp(iUv + vec2(ca, 0.0), 0.0, 1.0)).r;
          float gCh = texture2D(uMap, clamp(iUv, 0.0, 1.0)).g;
          float bCh = texture2D(uMap, clamp(iUv - vec2(ca, 0.0), 0.0, 1.0)).b;
          col = vec3(rCh, gCh, bCh);
        } else {
          col = texture2D(uMap, clamp(iUv, 0.0, 1.0)).rgb;
        }
      } else {
        col = vec3(0.18, 0.01, 0.28);
      }
      col += vec3(0.97, 0.92, 1.0) * max(0.0, vSilk * 1.4) + vec3(0.06, 0.05, 0.02) * uHover;
    }

    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// Glossy Museum Floor Reflection Shader directly beneath every corridor artwork
const TUNNEL_REFLECTION_VERTEX = /* glsl */ `
  uniform float uWarp;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    if (abs(uWarp) > 0.002) {
      float radial2 = dot(mvPos.xy, mvPos.xy) * 0.026;
      mvPos.z -= radial2 * uWarp * 1.15;
      mvPos.xy *= 1.0 + radial2 * abs(uWarp) * 0.04;
    }
    gl_Position = projectionMatrix * mvPos;
  }
`;

const TUNNEL_REFLECTION_FRAGMENT = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uHasTex;
  uniform float uOpacity;

  varying vec2 vUv;

  void main() {
    float fade = pow(clamp(vUv.y, 0.0, 1.0), 2.8) * uOpacity;
    if (fade < 0.004) discard;

    vec2 rUv = vec2(vUv.x, 1.0 - vUv.y);
    float padX = 0.056;
    float padY = 0.060;

    vec3 col = vec3(0.95, 0.92, 0.98);
    if (rUv.x > padX && rUv.x < 1.0 - padX && rUv.y > padY && rUv.y < 1.0 - padY && uHasTex > 0.5) {
      vec2 iUv = vec2((rUv.x - padX) / (1.0 - 2.0 * padX), (rUv.y - padY) / (1.0 - 2.0 * padY));
      col = texture2D(uMap, clamp(iUv, 0.0, 1.0)).rgb;
    }

    gl_FragColor = vec4(col, fade);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function initTunnel3D(canvasEl, callbacks = {}) {
  const { onFocusChange, onSelectWork } = callbacks;

  const renderer = new THREE.WebGLRenderer({
    canvas: canvasEl,
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance'
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, window.innerWidth < 768 ? 1.35 : 1.5));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  const violetBg = new THREE.Color('#1a012b');
  const ivoryBg = new THREE.Color('#f4effa');
  scene.background = violetBg.clone();
  scene.fog = new THREE.FogExp2('#1a012b', 0.032);

  const camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 80);
  camera.position.set(0, -0.14, 1.4);

  // Pure luminous violet horizon glow down the vanishing point
  const horizonGlowDark = createTunnelHorizonGlowTexture(false);
  const horizonGlowIvory = createTunnelHorizonGlowTexture(true);
  const horizonMat = new THREE.MeshBasicMaterial({
    map: horizonGlowDark,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  const horizonQuad = new THREE.Mesh(new THREE.PlaneGeometry(34, 22), horizonMat);
  scene.add(horizonQuad);

  // Shared unit geometries: never reallocated on room switches (~70% fewer vertices!)
  const sharedArtGeo = new THREE.PlaneGeometry(1, 1, 10, 10);
  const sharedRefGeo = new THREE.PlaneGeometry(1, 1, 4, 2);

  const worksGroup = new THREE.Group();
  scene.add(worksGroup);

  const textureCache = new Map();
  const loader = new THREE.TextureLoader();
  const maxAniso = Math.min(4, renderer.capabilities.getMaxAnisotropy() || 4);

  let currentWorksList = [];
  let workNodes = [];
  const visibleHitMeshes = [];
  let maxTravelZ = 40;
  let scrollProgress01 = 0;
  let manualOffsetZ = 0;
  let currentCamZ = 1.4;
  let targetCamZ = 1.4;
  let zVelocity = 0;
  let focusedIdx = 0;
  let hoveredIdx = -1;
  let isInView = false;
  let isTabHidden = document.hidden;
  let isMobileLayout = false;
  let isIvoryMode = false;
  let needsRender = true;
  let pendingRaycast = false;

  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  const raycaster = new THREE.Raycaster();
  const pointerNDC = new THREE.Vector2(-10, -10);
  let cachedRect = null;

  function wake() {
    needsRender = true;
  }

  function refreshCanvasRect() {
    cachedRect = canvasEl.getBoundingClientRect();
  }

  function ensureTextureLoaded(node) {
    if (node.texRequested) return false;
    node.texRequested = true;
    const src = node.work.src;
    if (textureCache.has(src)) {
      const cached = textureCache.get(src);
      node.uniforms.uMap.value = cached;
      node.uniforms.uHasTex.value = 1.0;
      node.refUniforms.uMap.value = cached;
      node.refUniforms.uHasTex.value = 1.0;
      wake();
      return false;
    }
    const tex = loader.load(src, () => {
      node.uniforms.uHasTex.value = 1.0;
      node.refUniforms.uHasTex.value = 1.0;
      wake();
      if (isInView) renderFrameOnce();
    });
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAniso;
    textureCache.set(src, tex);
    node.uniforms.uMap.value = tex;
    node.refUniforms.uMap.value = tex;
    if (tex.image) {
      node.uniforms.uHasTex.value = 1.0;
      node.refUniforms.uHasTex.value = 1.0;
    }
    return true;
  }

  function clearWorks() {
    while (worksGroup.children.length > 0) {
      const ch = worksGroup.children[0];
      worksGroup.remove(ch);
      ch.traverse((o) => {
        if (o.material && o.material.isShaderMaterial) o.material.dispose();
      });
    }
    workNodes = [];
    visibleHitMeshes.length = 0;
  }

  function layoutAllNodes() {
    if (!workNodes.length) return;
    const eyeY = -0.22;

    if (isMobileLayout) {
      const spacingZ = 5.8;
      for (let i = 0; i < workNodes.length; i++) {
        const node = workNodes[i];
        const zPos = -6.0 - i * spacingZ;
        const xPos = i % 2 === 0 ? -0.18 : 0.18;
        const ry = i % 2 === 0 ? 0.05 : -0.05;
        node.zPos = zPos;
        node.holder.position.set(xPos, eyeY, zPos);
        node.holder.rotation.y = ry;
      }
      maxTravelZ = Math.max(8, (workNodes.length - 1) * spacingZ);
    } else {
      const baySpacingZ = 6.6;
      for (let i = 0; i < workNodes.length; i++) {
        const node = workNodes[i];
        const bayIdx = Math.floor(i / 2);
        const isLeft = i % 2 === 0;
        const zPos = -6.5 - bayIdx * baySpacingZ;
        const xPos = isLeft ? -2.38 : 2.38;
        const ry = isLeft ? 0.25 : -0.25;
        node.zPos = zPos;
        node.holder.position.set(xPos, eyeY, zPos);
        node.holder.rotation.y = ry;
      }
      const bayCount = Math.ceil(workNodes.length / 2);
      maxTravelZ = Math.max(8, (bayCount - 1) * baySpacingZ);
    }

    recomputeTargetZ();
    wake();
  }

  function buildCorridor(worksArray) {
    clearWorks();
    currentWorksList = worksArray || [];
    if (!currentWorksList.length) return;

    for (let i = 0; i < currentWorksList.length; i++) {
      const work = currentWorksList[i];
      const ratio = (work.w || 3) / (work.h || 4);
      const artH = ratio < 1 ? 2.02 : Math.max(1.38, 2.32 / ratio);
      const artW = ratio < 1 ? Math.max(1.26, artH * ratio) : 2.32;

      const holder = new THREE.Group();

      const uniforms = {
        uMap: { value: null },
        uHasTex: { value: 0.0 },
        uTime: { value: 0 },
        uWarp: { value: 0 },
        uHover: { value: 0 }
      };

      const artPlane = new THREE.Mesh(
        sharedArtGeo,
        new THREE.ShaderMaterial({
          uniforms,
          vertexShader: TUNNEL_ART_VERTEX,
          fragmentShader: TUNNEL_ART_FRAGMENT,
          toneMapped: true
        })
      );
      artPlane.scale.set(artW, artH, 1);
      artPlane.userData.workIdx = i;
      holder.add(artPlane);

      const refH = artH * 0.44;
      const refUniforms = {
        uMap: { value: null },
        uHasTex: { value: 0.0 },
        uWarp: { value: 0 },
        uOpacity: { value: isIvoryMode ? 0.11 : 0.17 }
      };
      const refPlane = new THREE.Mesh(
        sharedRefGeo,
        new THREE.ShaderMaterial({
          uniforms: refUniforms,
          vertexShader: TUNNEL_REFLECTION_VERTEX,
          fragmentShader: TUNNEL_REFLECTION_FRAGMENT,
          transparent: true,
          depthWrite: false,
          toneMapped: true
        })
      );
      refPlane.scale.set(artW, refH, 1);
      refPlane.position.set(0, -artH * 0.5 - refH * 0.5 - 0.06, 0);
      holder.add(refPlane);

      worksGroup.add(holder);
      workNodes.push({
        index: i,
        work,
        holder,
        artPlane,
        zPos: -6.5,
        uniforms,
        refUniforms,
        hoverVal: 0,
        texRequested: false
      });
    }

    layoutAllNodes();

    for (let i = 0; i < Math.min(8, workNodes.length); i++) {
      ensureTextureLoaded(workNodes[i]);
    }

    manualOffsetZ = 0;
    hoveredIdx = -1;
    recomputeTargetZ();
    currentCamZ = targetCamZ;
    camera.position.z = currentCamZ;
    if (cachedRect) {
      isInView = cachedRect.bottom > -240 && cachedRect.top < window.innerHeight + 240;
    }
    updateVisibilityAndFocus(true);
    wake();
    renderFrameOnce();
  }

  function recomputeTargetZ() {
    const baseZ = 1.4 - scrollProgress01 * maxTravelZ + manualOffsetZ;
    targetCamZ = Math.max(1.4 - maxTravelZ - 1.5, Math.min(2.2, baseZ));
    wake();
  }

  function setScrollProgress(p01) {
    const clamped = Math.max(0, Math.min(1, p01));
    if (Math.abs(clamped - scrollProgress01) > 0.0001) {
      scrollProgress01 = clamped;
      recomputeTargetZ();
    }
  }

  function setWorks(worksArray, instant = false) {
    if (!worksArray || !worksArray.length) return;
    buildCorridor(worksArray);
    if (!instant) {
      zVelocity = -0.46;
      wake();
    }
  }

  function setTheme(mode) {
    isIvoryMode = mode === 'ivory';
    const bg = isIvoryMode ? ivoryBg : violetBg;
    scene.background.copy(bg);
    scene.fog.color.copy(bg);
    scene.fog.density = isIvoryMode ? 0.028 : 0.032;
    horizonMat.map = isIvoryMode ? horizonGlowIvory : horizonGlowDark;
    horizonMat.blending = isIvoryMode ? THREE.NormalBlending : THREE.AdditiveBlending;
    horizonMat.needsUpdate = true;
    for (let i = 0; i < workNodes.length; i++) {
      workNodes[i].refUniforms.uOpacity.value = isIvoryMode ? 0.11 : 0.17;
    }
    wake();
    renderFrameOnce();
  }

  function updateVisibilityAndFocus(force = false) {
    if (!workNodes.length) return;
    const lookPointZ = currentCamZ - 6.8;
    let bestIdx = 0;
    let bestDist = Infinity;
    let newLoadsThisFrame = 0;
    visibleHitMeshes.length = 0;

    for (let i = 0; i < workNodes.length; i++) {
      const n = workNodes[i];
      const dz = n.zPos - currentCamZ;
      // Strict Z-frustum culling: hide artworks behind camera or deep inside fog
      const isVis = dz > -46 && dz < 6.5;
      n.holder.visible = isVis;
      if (isVis && dz > -34 && dz < 1.5) {
        visibleHitMeshes.push(n.artPlane);
      }

      const d = Math.abs(n.zPos - lookPointZ);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }

      // Throttled lazy texture upload: max 2 new fetches per frame to prevent scroll hitches
      if (!n.texRequested && newLoadsThisFrame < 2 && dz > -44 && dz < 10) {
        if (ensureTextureLoaded(n)) {
          newLoadsThisFrame += 1;
        }
      }
    }

    if (force || bestIdx !== focusedIdx) {
      focusedIdx = bestIdx;
      if (typeof onFocusChange === 'function') {
        const depthMeters = Math.abs(currentCamZ - 1.4).toFixed(1);
        onFocusChange(workNodes[focusedIdx].work, focusedIdx, workNodes.length, depthMeters);
      }
    }
  }

  function resize() {
    refreshCanvasRect();
    const w = Math.max(300, Math.round((cachedRect && cachedRect.width) || canvasEl.clientWidth || window.innerWidth));
    const h = Math.max(320, Math.round((cachedRect && cachedRect.height) || canvasEl.clientHeight || 600));
    const aspect = w / h;

    camera.aspect = aspect;
    camera.fov = aspect < 1.0 ? 50 : 42;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, w < 768 ? 1.35 : 1.5));
    renderer.setSize(w, h, false);

    const nextMobile = aspect < 1.0;
    if (nextMobile !== isMobileLayout || workNodes.length) {
      isMobileLayout = nextMobile;
      layoutAllNodes();
    }
    if (cachedRect) {
      isInView = cachedRect.bottom > -240 && cachedRect.top < window.innerHeight + 240;
    }
    updateVisibilityAndFocus(true);
    wake();
    renderFrameOnce();
  }

  let isDragging = false;
  let dragPointerType = 'mouse';
  let lastY = 0;
  let lastX = 0;
  let dragDist = 0;

  function updateNDC(e) {
    if (!cachedRect || cachedRect.width <= 0) refreshCanvasRect();
    const r = cachedRect;
    pointerNDC.x = ((e.clientX - r.left) / r.width) * 2 - 1;
    pointerNDC.y = -((e.clientY - r.top) / r.height) * 2 + 1;
    if (e.pointerType === 'mouse') {
      pointer.tx = pointerNDC.x;
      pointer.ty = pointerNDC.y;
    }
  }

  function raycastVisibleWorks() {
    if (!visibleHitMeshes.length) return -1;
    raycaster.setFromCamera(pointerNDC, camera);
    const hits = raycaster.intersectObjects(visibleHitMeshes, false);
    return hits.length ? hits[0].object.userData.workIdx : -1;
  }

  canvasEl.addEventListener('pointerenter', refreshCanvasRect, { passive: true });

  canvasEl.addEventListener('pointerdown', (e) => {
    refreshCanvasRect();
    isDragging = true;
    dragPointerType = e.pointerType || 'mouse';
    lastY = e.clientY;
    lastX = e.clientX;
    dragDist = 0;
    if (dragPointerType === 'mouse') {
      canvasEl.setPointerCapture(e.pointerId);
      canvasEl.classList.add('is-grabbing');
    }
    wake();
  }, { passive: true });

  canvasEl.addEventListener('pointermove', (e) => {
    updateNDC(e);
    if (isDragging) {
      const dy = e.clientY - lastY;
      const dx = e.clientX - lastX;
      lastY = e.clientY;
      lastX = e.clientX;
      dragDist += Math.hypot(dx, dy);
      // On touch, native vertical page scroll drives the sticky runway cleanly; avoid fighting it
      if (dragPointerType === 'mouse') {
        manualOffsetZ -= (dy + dx * 0.45) * 0.036;
        recomputeTargetZ();
      }
      wake();
    } else if (e.pointerType === 'mouse') {
      pendingRaycast = true;
      wake();
    }
  }, { passive: true });

  function finishDrag(e) {
    if (!isDragging) return;
    isDragging = false;
    canvasEl.classList.remove('is-grabbing');
    if (dragPointerType === 'mouse') {
      try {
        canvasEl.releasePointerCapture(e.pointerId);
      } catch (_) {}
    }

    if (dragDist < 12) {
      updateNDC(e);
      const hit = raycastVisibleWorks();
      if (hit !== -1 && workNodes[hit] && typeof onSelectWork === 'function') {
        onSelectWork(workNodes[hit].work);
      }
    }
    wake();
  }

  canvasEl.addEventListener('pointerup', finishDrag);
  canvasEl.addEventListener('pointercancel', finishDrag);
  canvasEl.addEventListener('pointerleave', () => {
    hoveredIdx = -1;
    pendingRaycast = false;
    pointer.tx = 0;
    pointer.ty = 0;
    canvasEl.style.cursor = 'grab';
    wake();
  });

  if ('IntersectionObserver' in window) {
    const obs = new IntersectionObserver(
      (entries) => {
        isInView = entries[0].isIntersecting;
        if (isInView) {
          refreshCanvasRect();
          wake();
        }
      },
      { rootMargin: '220px 0px', threshold: 0.01 }
    );
    obs.observe(canvasEl);
  } else {
    isInView = true;
  }

  document.addEventListener('visibilitychange', () => {
    isTabHidden = document.hidden;
    if (!isTabHidden && isInView) wake();
  });

  function renderFrameOnce() {
    horizonQuad.position.set(pointer.x * 0.4, -0.1, currentCamZ - 42);
    renderer.render(scene, camera);
  }

  window.addEventListener('resize', resize);
  resize();

  const clock = new THREE.Clock();
  function animate() {
    requestAnimationFrame(animate);
    if (!isInView || isTabHidden || !workNodes.length) return;

    if (pendingRaycast) {
      pendingRaycast = false;
      const nextHov = raycastVisibleWorks();
      if (nextHov !== hoveredIdx) {
        hoveredIdx = nextHov;
        canvasEl.style.cursor = hoveredIdx !== -1 ? 'pointer' : 'grab';
        wake();
      }
    }

    const camDiff = targetCamZ - currentCamZ;
    const ptrDiff = Math.abs(pointer.tx - pointer.x) + Math.abs(pointer.ty - pointer.y);

    // Check if any visible card still has active hover motion
    let hasHoverActivity = hoveredIdx !== -1;
    if (!hasHoverActivity) {
      for (let i = 0; i < workNodes.length; i++) {
        if (workNodes[i].hoverVal > 0.004) {
          hasHoverActivity = true;
          break;
        }
      }
    }

    // Smart idle sleep: skip GPU draw when camera, pointer, warp, and hover are settled
    if (!needsRender && Math.abs(camDiff) < 0.0015 && Math.abs(zVelocity) < 0.0015 && ptrDiff < 0.0015 && !hasHoverActivity) {
      return;
    }
    needsRender = false;

    const t = clock.getElapsedTime();

    pointer.x += (pointer.tx - pointer.x) * 0.075;
    pointer.y += (pointer.ty - pointer.y) * 0.075;

    const prevZ = currentCamZ;
    currentCamZ += camDiff * 0.11;
    const rawVel = currentCamZ - prevZ;
    zVelocity = zVelocity * 0.82 + rawVel * 0.18;
    if (Math.abs(zVelocity) < 0.0008) zVelocity = 0;

    camera.position.z = currentCamZ;
    camera.position.x = pointer.x * 0.26;
    camera.position.y = -0.14 + pointer.y * 0.14;
    camera.lookAt(pointer.x * 0.12, -0.16 + pointer.y * 0.06, currentCamZ - 10.0);

    horizonQuad.position.set(pointer.x * 0.4, -0.1, currentCamZ - 42);

    const warpUniform = Math.max(-0.8, Math.min(0.8, zVelocity * 2.2));

    updateVisibilityAndFocus(false);

    // Update uniforms ONLY for visible artworks inside the Z-frustum
    for (let i = 0; i < workNodes.length; i++) {
      const n = workNodes[i];
      if (!n.holder.visible) continue;
      const targetHov = hoveredIdx === i ? 1.0 : 0.0;
      n.hoverVal += (targetHov - n.hoverVal) * 0.14;
      if (n.hoverVal < 0.002 && targetHov === 0) n.hoverVal = 0;
      n.uniforms.uTime.value = t + i * 0.5;
      n.uniforms.uWarp.value = warpUniform;
      n.uniforms.uHover.value = n.hoverVal;
      n.refUniforms.uWarp.value = warpUniform;
    }

    renderer.render(scene, camera);
  }
  animate();

  return {
    setWorks,
    setScrollProgress,
    setTheme,
    resize
  };
}
