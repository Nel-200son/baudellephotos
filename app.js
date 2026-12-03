import { EXHIBITION_ROOMS, GALLERY_WORKS } from './gallery-data.js';
import { initBaudelle3DEngine } from './baudelle-3d-engine.js';
import { initTunnel3D } from './baudelle-tunnel-3d.js';

const root = document.documentElement;
const heroCanvas = document.getElementById('hero-3d-canvas');
const tunnelCanvas = document.getElementById('tunnel-3d-canvas');
const flyRunwayEl = document.getElementById('fly-runway');

const shutterFlash = document.getElementById('shutter-flash');
const shutterTriggerBtn = document.getElementById('shutter-trigger-btn');
const heroShotCounter = document.getElementById('hero-shot-counter');

const wallToggleBtn = document.getElementById('wall-toggle');
const wallToggleLabel = document.getElementById('wall-toggle-label');
const soundToggleBtn = document.getElementById('sound-toggle');

const roomsFilterEl = document.getElementById('rooms-filter');

// Tunnel 3D HUD elements
const tunnelDepthEl = document.getElementById('tunnel-depth');
const tunnelCounterEl = document.getElementById('tunnel-counter');
const tunnelRoomEl = document.getElementById('tunnel-room');
const tunnelWorkTitleEl = document.getElementById('tunnel-work-title');
const tunnelOpenLbBtn = document.getElementById('tunnel-open-lb');
const tunnelZFillEl = document.getElementById('tunnel-z-fill');

// Lightbox elements
const lightbox = document.getElementById('lightbox');
const lbStage = document.getElementById('lb-stage');
const lbImg = document.getElementById('lb-img');
const lbCounter = document.getElementById('lb-counter');
const lbRoomMeta = document.getElementById('lb-room-meta');
const lbTitle = document.getElementById('lb-title');
const lbDims = document.getElementById('lb-dims');
const lbClose = document.getElementById('lb-close');
const lbPrev = document.getElementById('lb-prev');
const lbNext = document.getElementById('lb-next');
const lbBookBtn = document.getElementById('lb-book-btn');

// Booking form
const bookingForm = document.getElementById('booking-form');
const projectTypeSelect = document.getElementById('project-type');

let activeRoom = 'selection';
let displayedWorks = [];
let activeLightboxIndex = 0;
let currentTunnelWork = null;
let shotRawCount = 1;

// ---------------------------------------------------------------------------
// 1. WEBAUDIO STUDIO STROBE & REFLEX SYNTHESIZER
// ---------------------------------------------------------------------------
let audioCtx = null;
let soundEnabled = localStorage.getItem('baudelle-sound') !== 'disabled';

function getAudioContext() {
  if (!audioCtx) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (Ctx) audioCtx = new Ctx();
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

const SFX = {
  strobeShutter() {
    if (!soundEnabled) return;
    try {
      const ctx = getAudioContext();
      if (!ctx) return;
      const now = ctx.currentTime;

      const thumpOsc = ctx.createOscillator();
      const thumpGain = ctx.createGain();
      thumpOsc.type = 'sine';
      thumpOsc.frequency.setValueAtTime(165, now);
      thumpOsc.frequency.exponentialRampToValueAtTime(46, now + 0.08);
      thumpGain.gain.setValueAtTime(0.20, now);
      thumpGain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
      thumpOsc.connect(thumpGain);
      thumpGain.connect(ctx.destination);
      thumpOsc.start(now);
      thumpOsc.stop(now + 0.09);

      const bufferSize = Math.floor(ctx.sampleRate * 0.045);
      const noiseBuf = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const out = noiseBuf.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) out[i] = Math.random() * 2 - 1;

      [0, 0.068].forEach((offset, idx) => {
        const src = ctx.createBufferSource();
        src.buffer = noiseBuf;
        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.value = idx === 0 ? 2600 : 1900;
        filter.Q.value = 1.5;
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(idx === 0 ? 0.16 : 0.12, now + offset);
        gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.042);
        src.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);
        src.start(now + offset);
      });

      const capOsc = ctx.createOscillator();
      const capGain = ctx.createGain();
      capOsc.type = 'sine';
      capOsc.frequency.setValueAtTime(920, now + 0.09);
      capOsc.frequency.exponentialRampToValueAtTime(3200, now + 0.52);
      capGain.gain.setValueAtTime(0.001, now + 0.09);
      capGain.gain.linearRampToValueAtTime(0.022, now + 0.18);
      capGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.54);
      capOsc.connect(capGain);
      capGain.connect(ctx.destination);
      capOsc.start(now + 0.09);
      capOsc.stop(now + 0.55);
    } catch (_) {}
  },
  tick() {
    if (!soundEnabled) return;
    try {
      const ctx = getAudioContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(980, now);
      osc.frequency.exponentialRampToValueAtTime(420, now + 0.032);
      gain.gain.setValueAtTime(0.042, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.034);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.035);
    } catch (_) {}
  }
};

function syncSoundBtnUI() {
  soundToggleBtn.classList.toggle('is-sound-on', soundEnabled);
  soundToggleBtn.setAttribute('aria-pressed', soundEnabled ? 'true' : 'false');
}
syncSoundBtnUI();

soundToggleBtn.addEventListener('click', () => {
  soundEnabled = !soundEnabled;
  localStorage.setItem('baudelle-sound', soundEnabled ? 'enabled' : 'disabled');
  syncSoundBtnUI();
  if (soundEnabled) SFX.tick();
});

// ---------------------------------------------------------------------------
// 2. INITIALIZE HERO 3D STAGE & SYMMETRIC Z-AXIS TUNNEL
// ---------------------------------------------------------------------------
const showcaseWorks = ['studio', 'soirees', 'defiles', 'soutenances', 'sport']
  .map((cat) => GALLERY_WORKS.find((w) => w.category === cat && w.featured) || GALLERY_WORKS.find((w) => w.category === cat))
  .filter(Boolean)
  .map((w) => ({
    src: w.src,
    w: w.w,
    h: w.h
  }));

const hero3D = initBaudelle3DEngine(heroCanvas, showcaseWorks);

const tunnel3D = initTunnel3D(tunnelCanvas, {
  onFocusChange(work, idx, total, depthMeters) {
    if (!work) return;
    currentTunnelWork = work;
    tunnelDepthEl.textContent = `AXE Z : -${String(depthMeters).padStart(4, '0')}m`;
    tunnelCounterEl.textContent = `${String(idx + 1).padStart(2, '0')} / ${String(total).padStart(2, '0')}`;
    tunnelRoomEl.textContent = work.roomLabel;
    tunnelWorkTitleEl.textContent = work.seriesTitle;
  },
  onSelectWork(work) {
    const idx = displayedWorks.findIndex((w) => w.id === work.id);
    SFX.tick();
    openLightbox(idx >= 0 ? idx : 0);
  }
});

// ---------------------------------------------------------------------------
// 3. STUDIO FLASH TRIGGER & THEME SWITCH
// ---------------------------------------------------------------------------
function fireStudioFlash() {
  shutterFlash.classList.remove('is-flashing');
  void shutterFlash.offsetWidth;
  shutterFlash.classList.add('is-flashing');

  hero3D.triggerShutter(true);
  SFX.strobeShutter();

  shotRawCount += 1;
  heroShotCounter.textContent = `PRISE_${String(shotRawCount).padStart(3, '0')}.RAW`;
}

window.__baudelleFireFlash = fireStudioFlash;
shutterTriggerBtn.addEventListener('click', fireStudioFlash);

function setWallMode(mode) {
  const safeMode = mode === 'ivory' ? 'ivory' : 'violet';
  root.setAttribute('data-wall', safeMode);
  wallToggleLabel.textContent = safeMode === 'violet' ? 'Galerie Claire' : 'Studio Violet';
  hero3D.setTheme(safeMode);
  tunnel3D.setTheme(safeMode);
}

wallToggleBtn.addEventListener('click', () => {
  const next = root.getAttribute('data-wall') === 'ivory' ? 'violet' : 'ivory';
  setWallMode(next);
  SFX.tick();
});

// ---------------------------------------------------------------------------
// 4. SCROLL CHOREOGRAPHY (HERO FADES CLEANLY INTO MANIFESTE -> TUNNEL 3D)
// ---------------------------------------------------------------------------
const DESKTOP_POSES = {
  hero: { x: 2.22, y: 0.04, scale: 0.96, rotY: -0.06, rotX: 0.02, canvasOpacity: 1.0 },
  manifeste: { x: 2.25, y: -0.06, scale: 0.84, rotY: -0.20, rotX: 0.04, canvasOpacity: 0.0 },
  exposition: { x: 2.25, y: -0.06, scale: 0.84, rotY: -0.20, rotX: 0.04, canvasOpacity: 0.0 },
  photographe: { x: 2.25, y: -0.06, scale: 0.84, rotY: -0.20, rotX: 0.04, canvasOpacity: 0.0 },
  reserver: { x: 2.25, y: -0.06, scale: 0.84, rotY: -0.20, rotX: 0.04, canvasOpacity: 0.0 }
};

const MOBILE_POSES = {
  hero: { x: 0.0, y: 0.98, scale: 0.84, rotY: -0.04, rotX: 0.02, canvasOpacity: 1.0 },
  manifeste: { x: 0.0, y: 0.25, scale: 0.74, rotY: -0.10, rotX: 0.04, canvasOpacity: 0.0 },
  exposition: { x: 0.0, y: 0.0, scale: 0.70, rotY: -0.10, rotX: 0.04, canvasOpacity: 0.0 },
  photographe: { x: 0.0, y: 0.0, scale: 0.70, rotY: -0.10, rotX: 0.04, canvasOpacity: 0.0 },
  reserver: { x: 0.0, y: 0.0, scale: 0.70, rotY: -0.10, rotX: 0.04, canvasOpacity: 0.0 }
};

const headerNavLinks = Array.from(document.querySelectorAll('.header-nav a'));

let cachedRunwayTop = 0;
let cachedRunwayScrollable = 1;
let scrollRafPending = false;

function refreshRunwayMetrics() {
  if (!flyRunwayEl) return;
  const rect = flyRunwayEl.getBoundingClientRect();
  cachedRunwayTop = rect.top + window.scrollY;
  cachedRunwayScrollable = Math.max(1, rect.height - window.innerHeight);
}

function syncRunwayScroll() {
  if (!flyRunwayEl) return;
  const scrolled = window.scrollY - cachedRunwayTop;
  const p = Math.max(0, Math.min(1, scrolled / cachedRunwayScrollable));
  tunnel3D.setScrollProgress(p);
  if (tunnelZFillEl) {
    tunnelZFillEl.style.transform = `scaleX(${(0.06 + p * 0.94).toFixed(4)})`;
  }
}

window.addEventListener(
  'scroll',
  () => {
    if (scrollRafPending) return;
    scrollRafPending = true;
    requestAnimationFrame(() => {
      scrollRafPending = false;
      syncRunwayScroll();
    });
  },
  { passive: true }
);
window.addEventListener('resize', () => {
  refreshRunwayMetrics();
  syncRunwayScroll();
});
window.addEventListener('load', () => {
  refreshRunwayMetrics();
  syncRunwayScroll();
});

if (window.gsap && window.ScrollTrigger) {
  window.gsap.registerPlugin(window.ScrollTrigger);
  const pose = hero3D.scrollPose;
  const mm = window.gsap.matchMedia();

  mm.add('(min-width: 980px)', () => {
    Object.assign(pose, DESKTOP_POSES.hero);

    window.gsap.to(pose, {
      ...DESKTOP_POSES.manifeste,
      ease: 'none',
      scrollTrigger: { trigger: '#manifeste', start: 'top 92%', end: 'top 38%', scrub: 0.5, immediateRender: false }
    });
  });

  mm.add('(max-width: 979px)', () => {
    Object.assign(pose, MOBILE_POSES.hero);

    window.gsap.to(pose, {
      ...MOBILE_POSES.manifeste,
      ease: 'none',
      scrollTrigger: { trigger: '#manifeste', start: 'top 90%', end: 'top 42%', scrub: 0.45, immediateRender: false }
    });
  });

  ['hero', 'manifeste', 'exposition', 'photographe', 'reserver'].forEach((secId) => {
    window.ScrollTrigger.create({
      trigger: `#${secId}`,
      start: 'top 52%',
      end: 'bottom 48%',
      onToggle: (self) => {
        if (self.isActive) {
          headerNavLinks.forEach((a) => {
            a.classList.toggle('is-active', a.dataset.section === secId);
          });
        }
      }
    });
  });
}

// ---------------------------------------------------------------------------
// 5. ROOM FILTERING DIRECTLY INTO THE SYMMETRIC 3D CORRIDOR (ALL 75 PHOTOS)
// ---------------------------------------------------------------------------
let roomChipButtons = [];

function renderRoomFilters() {
  if (!roomChipButtons.length) {
    const selectionCount = GALLERY_WORKS.filter((w) => w.featured).length;
    const tabs = [
      { id: 'selection', num: '00', label: 'Sélection', count: selectionCount },
      ...EXHIBITION_ROOMS,
      { id: 'all', num: '', label: 'Tout voir', count: GALLERY_WORKS.length }
    ];

    roomsFilterEl.innerHTML = tabs
      .map((t) => {
        const prefix = t.num ? `${t.num} · ` : '';
        return `<button type="button" class="room-chip" role="tab" aria-selected="false" data-room="${t.id}">
          <span>${prefix}${t.label}</span>
          <span class="chip-count">${t.count}</span>
        </button>`;
      })
      .join('');

    roomChipButtons = Array.from(roomsFilterEl.querySelectorAll('[data-room]'));
    roomChipButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        setActiveRoom(btn.dataset.room, false);
        SFX.tick();
      });
    });
  }

  roomChipButtons.forEach((btn) => {
    const isAct = btn.dataset.room === activeRoom;
    btn.classList.toggle('is-active', isAct);
    btn.setAttribute('aria-selected', isAct ? 'true' : 'false');
  });
}

function setActiveRoom(roomId, instant = false) {
  activeRoom = roomId;
  if (activeRoom === 'selection') {
    displayedWorks = GALLERY_WORKS.filter((w) => w.featured);
  } else if (activeRoom === 'all') {
    displayedWorks = [...GALLERY_WORKS];
  } else {
    displayedWorks = GALLERY_WORKS.filter((w) => w.category === activeRoom);
  }

  // Scale corridor scroll length proportionally to the number of works in this room
  if (flyRunwayEl) {
    const isMob = window.innerWidth < 769;
    const bays = isMob ? displayedWorks.length : Math.ceil(displayedWorks.length / 2);
    const runwayVh = Math.max(260, Math.min(720, 140 + bays * (isMob ? 24 : 36)));
    flyRunwayEl.style.height = `${runwayVh}vh`;
  }

  renderRoomFilters();
  tunnel3D.setWorks(displayedWorks, instant);
  refreshRunwayMetrics();
  syncRunwayScroll();
  if (window.ScrollTrigger) window.ScrollTrigger.refresh();
}

tunnelOpenLbBtn.addEventListener('click', () => {
  if (!currentTunnelWork) return;
  const idx = displayedWorks.findIndex((w) => w.id === currentTunnelWork.id);
  SFX.tick();
  openLightbox(idx >= 0 ? idx : 0);
});

// ---------------------------------------------------------------------------
// 6. FULL-SCREEN LIGHTBOX & WHATSAPP BOOKING (+229 01 66 39 76 17)
// ---------------------------------------------------------------------------
const CATEGORY_TO_BOOKING = {
  studio: 'Séance Portrait Studio',
  soirees: 'Mariage / Soirée / Gala',
  defiles: 'Couronnement Miss / Awards / Défilé',
  soutenances: 'Soutenance / Remise de diplôme',
  communaute: 'Reportage ONG / Campagne / Communautaire',
  sport: 'Couverture Sportive'
};

function updateLightboxSlide() {
  const work = displayedWorks[activeLightboxIndex];
  if (!work) return;
  lbImg.src = work.src;
  lbImg.alt = `${work.seriesTitle} par Baudelle Photos`;
  lbCounter.textContent = `TIRAGE N° ${String(activeLightboxIndex + 1).padStart(2, '0')} / ${String(displayedWorks.length).padStart(2, '0')}`;
  lbRoomMeta.textContent = `${work.roomLabel} · ${work.location}`;
  lbTitle.textContent = work.seriesTitle;
  lbDims.textContent = `COLLECTION N° ${work.num} · FORMAT ORIGINAL ${work.w} × ${work.h}`;
  lbBookBtn.dataset.category = work.category;
}

function openLightbox(idx) {
  if (!displayedWorks.length) return;
  activeLightboxIndex = Math.max(0, Math.min(displayedWorks.length - 1, idx));
  updateLightboxSlide();
  lightbox.hidden = false;
  document.body.style.overflow = 'hidden';
}

function closeLightbox() {
  lightbox.hidden = true;
  document.body.style.overflow = '';
}

function stepLightbox(delta) {
  if (!displayedWorks.length) return;
  activeLightboxIndex = (activeLightboxIndex + delta + displayedWorks.length) % displayedWorks.length;
  updateLightboxSlide();
  SFX.tick();
}

lbClose.addEventListener('click', closeLightbox);
lbPrev.addEventListener('click', () => stepLightbox(-1));
lbNext.addEventListener('click', () => stepLightbox(1));

lightbox.addEventListener('click', (e) => {
  if (e.target === lightbox || e.target === lbStage) closeLightbox();
});

window.addEventListener('keydown', (e) => {
  if (!lightbox.hidden) {
    if (e.key === 'Escape') closeLightbox();
    if (e.key === 'ArrowLeft') stepLightbox(-1);
    if (e.key === 'ArrowRight') stepLightbox(1);
    return;
  }

  if (e.code === 'Space') {
    const tag = document.activeElement ? document.activeElement.tagName : '';
    if (!['INPUT', 'SELECT', 'TEXTAREA', 'BUTTON', 'A'].includes(tag) && window.scrollY < window.innerHeight * 0.7) {
      e.preventDefault();
      fireStudioFlash();
    }
  }
});

let touchStartX = 0;
lbStage.addEventListener(
  'touchstart',
  (e) => {
    touchStartX = e.changedTouches[0].screenX;
  },
  { passive: true }
);
lbStage.addEventListener(
  'touchend',
  (e) => {
    const dx = e.changedTouches[0].screenX - touchStartX;
    if (Math.abs(dx) > 48) stepLightbox(dx < 0 ? 1 : -1);
  },
  { passive: true }
);

lbBookBtn.addEventListener('click', () => {
  const cat = lbBookBtn.dataset.category;
  const optVal = CATEGORY_TO_BOOKING[cat];
  if (optVal && projectTypeSelect) {
    projectTypeSelect.value = optVal;
  }
  closeLightbox();
  document.getElementById('reserver').scrollIntoView({ behavior: 'smooth' });
});

bookingForm.addEventListener('submit', (e) => {
  e.preventDefault();
  SFX.tick();
  const type = document.getElementById('project-type').value;
  const city = document.getElementById('project-city').value;
  const date = document.getElementById('project-date').value;
  const note = document.getElementById('client-name').value.trim();

  const lines = [
    'Bonjour Baudelle Photos,',
    `Je souhaite réserver une prestation : *${type}*`,
    `Ville : ${city}`
  ];
  if (date) lines.push(`Date souhaitée : ${date}`);
  if (note) lines.push(`Nom / Précisions : ${note}`);
  lines.push('Pouvez-vous me confirmer vos disponibilités et tarifs ?');

  window.open(`https://wa.me/2290166397617?text=${encodeURIComponent(lines.join('\n'))}`, '_blank', 'noopener');
});

// ---------------------------------------------------------------------------
// 7. OPENING FLASH & DETERMINISTIC QA URL SUPPORT (?wall=&room=&jump=&fly=)
// ---------------------------------------------------------------------------
const observer = new IntersectionObserver(
  (entries) => {
    entries.forEach((en) => {
      if (en.isIntersecting) {
        en.target.classList.add('is-visible');
        observer.unobserve(en.target);
      }
    });
  },
  { threshold: 0.08 }
);
document.querySelectorAll('.reveal-el').forEach((el) => observer.observe(el));

const params = new URLSearchParams(window.location.search);
const reqWall = params.get('wall');
if (reqWall === 'ivory' || reqWall === 'violet') {
  setWallMode(reqWall);
} else {
  setWallMode('violet');
}

const reqRoom = params.get('room');
if (reqRoom && (reqRoom === 'all' || reqRoom === 'selection' || EXHIBITION_ROOMS.some((r) => r.id === reqRoom))) {
  activeRoom = reqRoom;
}
setActiveRoom(activeRoom, true);

const jumpTarget = params.get('jump');
const flyParam = params.get('fly');

if (jumpTarget) {
  root.style.scrollBehavior = 'auto';
  if (window.ScrollTrigger) {
    window.ScrollTrigger.getAll().forEach((st) => st.kill());
  }
  document.querySelectorAll('.reveal-el').forEach((el) => el.classList.add('is-visible'));

  const isMob = (document.documentElement.clientWidth || window.innerWidth) < 980;
  const poseMap = isMob ? MOBILE_POSES : DESKTOP_POSES;
  if (poseMap[jumpTarget]) {
    Object.assign(hero3D.scrollPose, poseMap[jumpTarget]);
  }

  document.querySelectorAll('.header-nav a').forEach((a) => {
    a.classList.toggle('is-active', a.dataset.section === jumpTarget);
  });

  const applyJump = () => {
    const targetEl = document.getElementById(jumpTarget);
    if (targetEl) {
      let y = targetEl.getBoundingClientRect().top + window.scrollY - (jumpTarget === 'exposition' ? 0 : 76);
      if (jumpTarget === 'exposition' && flyParam) {
        const p = Math.max(0, Math.min(1, parseFloat(flyParam) || 0));
        const runwayScrollable = Math.max(0, flyRunwayEl.offsetHeight - window.innerHeight);
        y += p * runwayScrollable;
      }
      window.scrollTo({ top: Math.max(0, y), behavior: 'instant' });
      refreshRunwayMetrics();
      syncRunwayScroll();
      tunnel3D.resize();
    }
  };
  applyJump();
  requestAnimationFrame(applyJump);
  setTimeout(applyJump, 120);
  window.addEventListener('load', applyJump);
}
