import * as THREE from 'three';

/**
 * BAUDELLE PHOTOS : STUDIO VIOLET 3D ORBITAL HERO ENGINE (v6.0)
 * ---------------------------------------------------------------------------
 * 1. Silky-smooth Royal Violet (#430066 -> #27023E -> #11001C) / Ivory studio
 *    cyclorama with ZERO restless noise blobs.
 * 2. Sculptural 6-Print 3D Elliptical Showcase Orbit: dynamic curved gallery
 *    arc with front hero spotlight, flanking depth prints, smooth auto-orbit,
 *    click-to-focus on any side print, horizontal drag-spin inertia, and
 *    interactive silk drape + studio strobe flash.
 * 3. Glossy mirror floor reflections & soft studio drop shadow.
 * 4. High-FPS optimized: shared unit geometries, DPR <= 1.5, anisotropy <= 4,
 *    throttled rAF raycasting, visibility culling when scrolled away, and
 *    automatic tab-visibility pause.
 */

const CYCLORAMA_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const CYCLORAMA_FRAGMENT = /* glsl */ `
  uniform vec2 uPointer;
  uniform float uFlash;
  uniform float uIsIvory;

  varying vec2 vUv;

  void main() {
    vec2 center = vec2(0.68 + uPointer.x * 0.03, 0.52 - uPointer.y * 0.025);
    vec2 p = vUv - center;
    p.x *= 1.18;
    float d = length(p);

    // Sampled directly from Baudelle's portrait backdrop (#430066 -> #27023E -> #11001C)
    vec3 vHalo   = vec3(0.39, 0.02, 0.59);
    vec3 vCore   = vec3(0.263, 0.0, 0.400);
    vec3 vMid    = vec3(0.153, 0.008, 0.243);
    vec3 vEdge   = vec3(0.067, 0.0, 0.110);

    vec3 iHalo   = vec3(1.0, 1.0, 1.0);
    vec3 iCore   = vec3(0.968, 0.949, 0.992);
    vec3 iMid    = vec3(0.925, 0.890, 0.972);
    vec3 iEdge   = vec3(0.875, 0.824, 0.945);

    vec3 cHalo = mix(vHalo, iHalo, uIsIvory);
    vec3 cCore = mix(vCore, iCore, uIsIvory);
    vec3 cMid  = mix(vMid,  iMid,  uIsIvory);
    vec3 cEdge = mix(vEdge, iEdge, uIsIvory);

    vec3 col = mix(cHalo, cCore, smoothstep(0.0, 0.40, d));
    col = mix(col, cMid, smoothstep(0.32, 0.78, d));
    col = mix(col, cEdge, smoothstep(0.68, 1.25, d));

    // Subtle studio cyclorama floor glow
    float floorFade = smoothstep(0.34, 0.0, vUv.y);
    col = mix(col, cEdge * (1.0 - 0.14 * (1.0 - uIsIvory)), floorFade * 0.34);

    // Crisp strobe illumination burst
    col += mix(vec3(0.55, 0.28, 0.78), vec3(0.20, 0.16, 0.24), uIsIvory) * uFlash * 0.36;

    gl_FragColor = vec4(col, 1.0);
  }
`;

// Fine-art baryta print shader with organic silk wave & depth-based atmosphere
const PRINT_VERTEX = /* glsl */ `
  uniform float uTime;
  uniform vec2 uBend;
  uniform float uHover;
  uniform float uShockwave;
  uniform float uFrontFactor;

  varying vec2 vUv;
  varying float vElev;

  void main() {
    vUv = uv;
    vec3 pos = position;

    // Gentle living silk drape on foreground print
    float breathe = sin(uv.x * 3.0 + uTime * 1.15) * cos(uv.y * 2.5 - uTime * 0.8) * (0.008 + uFrontFactor * 0.012);

    // Subtle drag bend & strobe ripple on active front print
    float distCenter = length(uv - vec2(0.5));
    float dragCurve = ((uv.x - 0.5) * uBend.x * 0.22 + (uv.y - 0.5) * uBend.y * 0.18) * (0.35 + uFrontFactor * 0.65);

    float wave = 0.0;
    if (uShockwave > 0.001 && uFrontFactor > 0.5) {
      float ring = abs(distCenter - uShockwave * 0.95);
      wave = exp(-ring * ring * 30.0) * (1.0 - uShockwave) * 0.11;
    }

    float zOff = breathe + dragCurve + wave + uHover * 0.06;
    pos.z += zOff;
    vElev = zOff;

    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

const PRINT_FRAGMENT = /* glsl */ `
  uniform sampler2D uPhotoTex;
  uniform float uImgAspect;
  uniform float uCardAspect;
  uniform float uHover;
  uniform float uStrobeGlow;
  uniform float uDepthDim;
  uniform float uOpacity;
  uniform float uIsIvory;

  varying vec2 vUv;
  varying float vElev;

  void main() {
    if (uOpacity < 0.02) discard;

    float padX = 0.048;
    float padTop = 0.042;
    float padBot = 0.066;

    float inside = step(padX, vUv.x) * step(vUv.x, 1.0 - padX) *
                   step(padBot, vUv.y) * step(vUv.y, 1.0 - padTop);

    // Museum pure cotton passe-partout
    vec3 matCol = vec3(0.992, 0.988, 0.998);
    matCol = mix(matCol, vec3(1.0, 0.968, 0.85), uHover * 0.34);

    // Crisp recessed mat bevel
    float dX = min(abs(vUv.x - padX), abs(vUv.x - (1.0 - padX)));
    float dY = min(abs(vUv.y - padBot), abs(vUv.y - (1.0 - padTop)));
    if (inside < 0.5 && vUv.x > padX - 0.0045 && vUv.x < 1.0 - padX + 0.0045 && vUv.y > padBot - 0.0045 && vUv.y < 1.0 - padTop + 0.0045) {
      float innerEdge = 1.0 - smoothstep(0.0, 0.0038, min(dX, dY));
      matCol = mix(matCol, vec3(0.83, 0.78, 0.88), innerEdge * 0.48);
    }

    vec3 baseCol = matCol;

    if (inside > 0.5) {
      vec2 pUv = vec2(
        (vUv.x - padX) / (1.0 - 2.0 * padX),
        (vUv.y - padBot) / (1.0 - padTop - padBot)
      );

      float winAspect = uCardAspect * (1.0 - 2.0 * padX) / (1.0 - padTop - padBot);
      vec2 sUv = pUv;
      if (uImgAspect > winAspect) {
        float sc = winAspect / uImgAspect;
        sUv.x = (pUv.x - 0.5) * sc + 0.5;
      } else {
        float sc = uImgAspect / winAspect;
        sUv.y = (pUv.y - 0.5) * sc + 0.54;
      }

      baseCol = texture2D(uPhotoTex, clamp(sUv, 0.0, 1.0)).rgb;
    }

    // Subtle atmospheric depth dimming for rear cards in the 3D orbit
    vec3 envTint = mix(vec3(0.16, 0.01, 0.25), vec3(0.95, 0.92, 0.98), uIsIvory);
    float dimMix = clamp(1.0 - uDepthDim - uHover * 0.18, 0.0, 0.65);
    baseCol = mix(baseCol, envTint, dimMix * (uIsIvory > 0.5 ? 0.52 : 0.62));

    // Soft silk sheen & strobe highlight
    float sheen = clamp(vElev * 1.4, -0.02, 0.14) + uHover * 0.05;
    baseCol += vec3(0.97, 0.93, 1.0) * max(0.0, sheen);
    baseCol += vec3(1.0, 0.97, 0.88) * uStrobeGlow * 0.42;

    gl_FragColor = vec4(baseCol, uOpacity);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// Soft Studio Floor Reflection Shader beneath each floating print
const REFLECTION_FRAGMENT = /* glsl */ `
  uniform sampler2D uPhotoTex;
  uniform float uImgAspect;
  uniform float uCardAspect;
  uniform float uOpacity;

  varying vec2 vUv;

  void main() {
    float fade = pow(clamp(vUv.y, 0.0, 1.0), 2.7) * uOpacity;
    if (fade < 0.003) discard;

    vec2 rUv = vec2(vUv.x, 1.0 - vUv.y);
    float padX = 0.048;
    float padTop = 0.042;
    float padBot = 0.066;

    vec3 col = vec3(0.96, 0.94, 0.98);
    if (rUv.x > padX && rUv.x < 1.0 - padX && rUv.y > padBot && rUv.y < 1.0 - padTop) {
      vec2 pUv = vec2((rUv.x - padX) / (1.0 - 2.0 * padX), (rUv.y - padBot) / (1.0 - padTop - padBot));
      float winAspect = uCardAspect * (1.0 - 2.0 * padX) / (1.0 - padTop - padBot);
      vec2 sUv = pUv;
      if (uImgAspect > winAspect) {
        float sc = winAspect / uImgAspect;
        sUv.x = (pUv.x - 0.5) * sc + 0.5;
      } else {
        float sc = uImgAspect / winAspect;
        sUv.y = (pUv.y - 0.5) * sc + 0.54;
      }
      col = texture2D(uPhotoTex, clamp(sUv, 0.0, 1.0)).rgb;
    }

    gl_FragColor = vec4(col, fade);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

function createSoftDropShadowTexture() {
  const c = document.createElement('canvas');
  c.width = 192;
  c.height = 192;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(96, 96, 22, 96, 96, 94);
  g.addColorStop(0, 'rgba(10, 0, 18, 0.58)');
  g.addColorStop(0.55, 'rgba(10, 0, 18, 0.24)');
  g.addColorStop(1, 'rgba(10, 0, 18, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 192, 192);
  return new THREE.CanvasTexture(c);
}

export function initBaudelle3DEngine(canvasEl, showcaseWorks = []) {
  const renderer = new THREE.WebGLRenderer({
    canvas: canvasEl,
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance'
  });
  const initMaxDpr = window.innerWidth < 768 ? 1.35 : 1.5;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, initMaxDpr));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.04;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, window.innerWidth / window.innerHeight, 0.1, 100);
  camera.position.set(0, 0, 9.6);

  // 1. Clean Silk-Smooth Royal Violet / Ivory Studio Cyclorama
  const bgUniforms = {
    uPointer: { value: new THREE.Vector2(0, 0) },
    uFlash: { value: 0 },
    uIsIvory: { value: 0 }
  };
  const bgPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(34, 22),
    new THREE.ShaderMaterial({
      uniforms: bgUniforms,
      vertexShader: CYCLORAMA_VERTEX,
      fragmentShader: CYCLORAMA_FRAGMENT,
      depthWrite: false,
      depthTest: false
    })
  );
  bgPlane.position.z = -12;
  bgPlane.renderOrder = -10;
  scene.add(bgPlane);

  const stageGroup = new THREE.Group();
  scene.add(stageGroup);

  const loader = new THREE.TextureLoader();
  const maxAniso = Math.min(4, renderer.capabilities.getMaxAnisotropy() || 4);

  const pool = [
    { src: './assets/artist_autoportrait.webp', w: 956, h: 1400 },
    ...showcaseWorks
  ].slice(0, 6);
  const N = pool.length;

  const poolTextures = pool.map((item) => {
    const t = loader.load(item.src);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = maxAniso;
    return t;
  });

  // 2. 6-PRINT 3D ELLIPTICAL ORBITAL SHOWCASE (Shared lightweight geometries)
  const cardW = 2.08;
  const cardH = 2.70;
  const cardAspect = cardW / cardH;

  const sharedPrintGeo = new THREE.PlaneGeometry(cardW, cardH, 14, 18);
  const sharedRefGeo = new THREE.PlaneGeometry(cardW, cardH * 0.40, 1, 1);

  // Soft studio shadow behind the spotlight center
  const shadowMat = new THREE.MeshBasicMaterial({
    map: createSoftDropShadowTexture(),
    transparent: true,
    opacity: 0.72,
    depthWrite: false
  });
  const shadowPlane = new THREE.Mesh(new THREE.PlaneGeometry(cardW * 1.55, cardH * 1.40), shadowMat);
  shadowPlane.position.set(0.08, -0.05, 0.25);
  stageGroup.add(shadowPlane);

  const cardNodes = [];
  const hitMeshes = [];
  let isIvoryTheme = false;

  for (let i = 0; i < N; i++) {
    const item = pool[i];
    const tex = poolTextures[i];
    const imgAspect = (item.w || 3) / (item.h || 4);

    const holder = new THREE.Group();

    const uniforms = {
      uPhotoTex: { value: tex },
      uImgAspect: { value: imgAspect },
      uCardAspect: { value: cardAspect },
      uTime: { value: 0 },
      uBend: { value: new THREE.Vector2(0, 0) },
      uHover: { value: 0 },
      uShockwave: { value: 0 },
      uFrontFactor: { value: i === 0 ? 1.0 : 0.0 },
      uStrobeGlow: { value: 0 },
      uDepthDim: { value: 1.0 },
      uOpacity: { value: 1.0 },
      uIsIvory: { value: 0.0 }
    };

    const printMesh = new THREE.Mesh(
      sharedPrintGeo,
      new THREE.ShaderMaterial({
        uniforms,
        vertexShader: PRINT_VERTEX,
        fragmentShader: PRINT_FRAGMENT,
        transparent: true,
        side: THREE.DoubleSide,
        toneMapped: true
      })
    );
    printMesh.userData.cardIdx = i;
    holder.add(printMesh);

    const refUniforms = {
      uPhotoTex: { value: tex },
      uImgAspect: { value: imgAspect },
      uCardAspect: { value: cardAspect },
      uOpacity: { value: 0.18 }
    };
    const refMesh = new THREE.Mesh(
      sharedRefGeo,
      new THREE.ShaderMaterial({
        uniforms: refUniforms,
        vertexShader: CYCLORAMA_VERTEX,
        fragmentShader: REFLECTION_FRAGMENT,
        transparent: true,
        depthWrite: false,
        toneMapped: true
      })
    );
    refMesh.position.set(0, -cardH * 0.5 - cardH * 0.20 - 0.05, -0.01);
    holder.add(refMesh);

    stageGroup.add(holder);
    hitMeshes.push(printMesh);
    cardNodes.push({
      index: i,
      holder,
      printMesh,
      refMesh,
      uniforms,
      refUniforms,
      hoverVal: 0
    });
  }

  // 3. ORBIT STATE, SPRING DRAG-SPIN & AUTO-SHOWCASE
  const scrollPose = {
    x: 2.22,
    y: 0.04,
    scale: 0.96,
    rotY: -0.06,
    rotX: 0.02,
    canvasOpacity: 1.0
  };

  let orbitPos = 0; // continuous floating index
  let orbitTarget = 0;
  let hoveredCardIdx = -1;
  let autoTimer = 0;
  const AUTO_INTERVAL_S = 4.4;

  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();

  const drag = {
    active: false,
    startX: 0,
    startY: 0,
    prevX: 0,
    prevY: 0,
    startOrbit: 0,
    movedPx: 0,
    bendX: 0,
    bendY: 0,
    lastClientX: 0,
    lastClientY: 0,
    pendingRaycast: false
  };

  let lastW = window.innerWidth || 1280;
  let lastH = window.innerHeight || 720;

  function raycastCards(clientX, clientY) {
    ndc.x = (clientX / lastW) * 2 - 1;
    ndc.y = -(clientY / lastH) * 2 + 1;
    raycaster.setFromCamera(ndc, camera);
    const hits = raycaster.intersectObjects(hitMeshes, false);
    if (hits.length > 0) {
      const idx = hits[0].object.userData.cardIdx;
      return typeof idx === 'number' ? idx : -1;
    }
    return -1;
  }

  function stepShortestToIndex(targetCardIdx) {
    const currentMod = ((Math.round(orbitTarget) % N) + N) % N;
    let delta = targetCardIdx - currentMod;
    if (delta > N / 2) delta -= N;
    if (delta < -N / 2) delta += N;
    orbitTarget = Math.round(orbitTarget) + delta;
    autoTimer = 0;
  }

  window.addEventListener(
    'pointermove',
    (e) => {
      if (scrollPose.canvasOpacity <= 0.05) return;
      if (e.pointerType === 'mouse') {
        pointer.tx = (e.clientX / lastW - 0.5) * 2;
        pointer.ty = (e.clientY / lastH - 0.5) * 2;
      }

      if (drag.active) {
        const dx = e.clientX - drag.startX;
        const dy = e.clientY - drag.startY;
        const stepX = e.clientX - drag.prevX;
        const stepY = e.clientY - drag.prevY;
        drag.prevX = e.clientX;
        drag.prevY = e.clientY;
        drag.movedPx = Math.max(drag.movedPx, Math.hypot(dx, dy));

        // On touchscreens, let vertical page scroll win cleanly without spinning the carousel
        if (e.pointerType === 'touch' && Math.abs(dy) > Math.abs(dx) + 8) {
          drag.active = false;
          orbitTarget = Math.round(orbitTarget);
          return;
        }

        orbitTarget = drag.startOrbit - dx / (lastW < 768 ? 145 : 210);
        drag.bendX = Math.max(-1.0, Math.min(1.0, stepX * 0.035));
        drag.bendY = Math.max(-0.6, Math.min(0.6, -stepY * 0.02));
        autoTimer = 0;
      } else if (e.pointerType === 'mouse') {
        drag.lastClientX = e.clientX;
        drag.lastClientY = e.clientY;
        drag.pendingRaycast = true;
      }
    },
    { passive: true }
  );

  window.addEventListener(
    'pointerdown',
    (e) => {
      if (scrollPose.canvasOpacity <= 0.4) return;
      if (e.target && e.target.closest && e.target.closest('a, button, input, select, textarea, .site-header, .fly-sticky-stage, .lightbox')) {
        return;
      }
      const hitIdx = raycastCards(e.clientX, e.clientY);
      if (hitIdx !== -1) {
        drag.active = true;
        drag.startX = e.clientX;
        drag.startY = e.clientY;
        drag.prevX = e.clientX;
        drag.prevY = e.clientY;
        drag.startOrbit = orbitTarget;
        drag.movedPx = 0;
        drag.clickedIdx = hitIdx;
        autoTimer = 0;
      }
    },
    { passive: true }
  );

  function endHeroDrag() {
    if (!drag.active) return;
    const wasClick = drag.movedPx < 10;
    const clickedIdx = drag.clickedIdx;
    drag.active = false;
    if (wasClick) {
      const currentFront = ((Math.round(orbitTarget) % N) + N) % N;
      if (clickedIdx !== currentFront) {
        stepShortestToIndex(clickedIdx);
      } else if (typeof window.__baudelleFireFlash === 'function') {
        window.__baudelleFireFlash();
      }
    } else {
      orbitTarget = Math.round(orbitTarget);
    }
  }
  window.addEventListener('pointerup', endHeroDrag, { passive: true });
  window.addEventListener('pointercancel', () => {
    drag.active = false;
    orbitTarget = Math.round(orbitTarget);
  }, { passive: true });

  function triggerShutter(advancePrint = true) {
    const gsap = window.gsap;
    if (advancePrint && N > 1) {
      orbitTarget = Math.round(orbitTarget) + 1;
    }
    autoTimer = 0;

    const frontIdx = ((Math.round(orbitTarget) % N) + N) % N;
    const frontNode = cardNodes[frontIdx];

    if (!gsap) return frontIdx;

    bgUniforms.uFlash.value = 1.0;
    gsap.to(bgUniforms.uFlash, { value: 0.0, duration: 0.56, ease: 'expo.out' });

    if (frontNode) {
      frontNode.uniforms.uStrobeGlow.value = 1.0;
      gsap.to(frontNode.uniforms.uStrobeGlow, { value: 0.0, duration: 0.52, ease: 'expo.out' });

      frontNode.uniforms.uShockwave.value = 0.001;
      gsap.to(frontNode.uniforms.uShockwave, {
        value: 1.0,
        duration: 0.72,
        ease: 'power2.out',
        onComplete: () => {
          frontNode.uniforms.uShockwave.value = 0.0;
        }
      });
    }

    return frontIdx;
  }

  function setTheme(mode) {
    isIvoryTheme = mode === 'ivory';
    bgUniforms.uIsIvory.value = isIvoryTheme ? 1.0 : 0.0;
    shadowMat.opacity = isIvoryTheme ? 0.24 : 0.72;
    for (let i = 0; i < cardNodes.length; i++) {
      cardNodes[i].uniforms.uIsIvory.value = isIvoryTheme ? 1.0 : 0.0;
    }
  }

  function updateResponsiveScale(force = false) {
    const w = document.documentElement.clientWidth || window.innerWidth;
    const h = window.innerHeight;
    if (!force && w < 980 && w === lastW && Math.abs(h - lastH) < 110) return;
    lastW = w;
    lastH = h;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, w < 768 ? 1.35 : 1.5));
    renderer.setSize(w, h);
    stageGroup.userData.mobileFactor = w < 640 ? 0.58 : w < 980 ? 0.76 : 1.0;
    stageGroup.userData.radiusX = w < 640 ? 1.42 : w < 1280 ? 1.62 : 1.78;
  }
  updateResponsiveScale(true);
  window.addEventListener('resize', () => updateResponsiveScale(false));

  let lastAppliedAlpha = -1;
  let lastHidden = false;
  let isTabHidden = document.hidden;
  const prefersReducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  document.addEventListener('visibilitychange', () => {
    isTabHidden = document.hidden;
  });

  const clock = new THREE.Clock();
  function animate() {
    requestAnimationFrame(animate);
    if (isTabHidden) {
      clock.getDelta();
      return;
    }

    const cAlpha = Math.max(0, Math.min(1, scrollPose.canvasOpacity));
    const shouldHide = cAlpha <= 0.015;
    if (shouldHide !== lastHidden) {
      lastHidden = shouldHide;
      canvasEl.style.visibility = shouldHide ? 'hidden' : 'visible';
    }
    if (Math.abs(cAlpha - lastAppliedAlpha) > 0.002) {
      lastAppliedAlpha = cAlpha;
      canvasEl.style.opacity = cAlpha.toFixed(3);
    }
    if (shouldHide) {
      clock.getDelta();
      return;
    }

    const dt = Math.min(clock.getDelta(), 0.05);
    const t = clock.elapsedTime;

    if (drag.pendingRaycast) {
      drag.pendingRaycast = false;
      hoveredCardIdx = raycastCards(drag.lastClientX, drag.lastClientY);
    }

    // Gentle automatic showcase rotation when user isn't dragging or hovering a print
    if (!prefersReducedMotion && !drag.active && hoveredCardIdx === -1) {
      autoTimer += dt;
      if (autoTimer >= AUTO_INTERVAL_S) {
        autoTimer = 0;
        orbitTarget = Math.round(orbitTarget) + 1;
      }
    }

    // Smooth spring-damped orbit & pointer parallax
    orbitPos += (orbitTarget - orbitPos) * Math.min(1, dt * 6.5);
    pointer.x += (pointer.tx - pointer.x) * 0.07;
    pointer.y += (pointer.ty - pointer.y) * 0.07;
    drag.bendX *= 0.88;
    drag.bendY *= 0.88;

    bgUniforms.uPointer.value.set(pointer.x, pointer.y);

    const mf = stageGroup.userData.mobileFactor || 1.0;
    const radiusX = stageGroup.userData.radiusX || 1.96;
    const radiusZ = 1.25;

    stageGroup.position.x = scrollPose.x;
    stageGroup.position.y = scrollPose.y;
    stageGroup.scale.setScalar(scrollPose.scale * mf);
    stageGroup.rotation.y = scrollPose.rotY + pointer.x * 0.14;
    stageGroup.rotation.x = scrollPose.rotX + pointer.y * 0.06;

    // Position all 6 prints cleanly along the 3D elliptical arc
    const twoPi = Math.PI * 2;
    for (let i = 0; i < N; i++) {
      const node = cardNodes[i];
      const angle = ((i - orbitPos) / N) * twoPi;
      const cosA = Math.cos(angle);
      const sinA = Math.sin(angle);
      const front01 = 0.5 + 0.5 * cosA; // 1.0 at dead front, 0.0 at dead back

      const targetHover = hoveredCardIdx === i ? 1.0 : 0.0;
      node.hoverVal += (targetHover - node.hoverVal) * 0.14;

      const xPos = sinA * radiusX;
      const zPos = cosA * radiusZ - 0.35;
      const floatY = Math.sin(t * 1.05 + i * 1.25) * 0.036;
      const yPos = 0.12 + front01 * 0.10 + floatY + node.hoverVal * 0.06;

      const cardScale = 0.58 + front01 * 0.42 + node.hoverVal * 0.035;
      node.holder.position.set(xPos, yPos, zPos);
      node.holder.rotation.set(0, -sinA * 0.46, -sinA * 0.025);
      node.holder.scale.setScalar(cardScale);

      // Hide the single card directly behind center so it never pokes through
      const cardOpacity = THREE.MathUtils.smoothstep(cosA, -0.86, -0.32);
      const isVisible = cardOpacity > 0.02;
      node.holder.visible = isVisible;

      if (isVisible) {
        node.uniforms.uTime.value = t + i * 0.7;
        node.uniforms.uHover.value = node.hoverVal;
        node.uniforms.uFrontFactor.value = front01;
        node.uniforms.uDepthDim.value = 0.38 + front01 * 0.62;
        node.uniforms.uOpacity.value = cardOpacity;
        node.uniforms.uBend.value.set(drag.bendX + pointer.x * 0.14, drag.bendY - pointer.y * 0.09);

        // Floor reflection fades naturally with depth & theme
        const baseRefOp = isIvoryTheme ? 0.12 : 0.18;
        const refOp = baseRefOp * Math.pow(front01, 1.8) * cardOpacity;
        node.refMesh.visible = refOp > 0.01;
        node.refUniforms.uOpacity.value = refOp;

        // Deterministic front-to-back render order for clean alpha compositing
        node.printMesh.renderOrder = Math.round(front01 * 20);
        node.refMesh.renderOrder = Math.round(front01 * 10) - 2;
      }
    }

    renderer.render(scene, camera);
  }
  animate();

  return {
    scrollPose,
    triggerShutter,
    setTheme
  };
}
