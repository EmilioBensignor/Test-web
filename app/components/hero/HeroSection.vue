<template>
  <!-- Layout estilo lusion: header + titular + caja con canvas -->
  <div class="hero">
    <!-- Barra superior -->
    <header class="hero__header" ref="headerRef">
      <a href="/" class="hero__brand">MOTIX</a>
      <nav class="hero__nav" aria-label="Principal">
        <button type="button" class="hero__nav-pill hero__nav-pill--ghost" aria-label="Contacto rápido">
          <span class="hero__nav-dot" />
        </button>
        <a href="#contacto" class="hero__nav-pill hero__nav-pill--primary">
          Hablemos<span class="hero__nav-dot hero__nav-dot--light" />
        </a>
        <button type="button" class="hero__nav-pill hero__nav-pill--ghost">
          Menú<span class="hero__nav-dots">··</span>
        </button>
      </nav>
    </header>

    <!-- Titular + subtítulo + micro-line + CTA (copy lockeado spec §3) -->
    <div class="hero__headline">
      <h1 ref="headlineRef">
        <span class="hero__line">La comunicación ya no es solo un mensaje. Es una <span class="hero-accent">experiencia</span>.</span>
      </h1>
      <p class="hero__sub">Motix convierte ideas en sistemas visuales con dirección, forma y motivo.</p>
      <p class="hero__micro">No hacemos piezas sueltas. Diseñamos decisiones que se sienten.</p>
      <a href="#como-trabajamos" class="hero__cta">Ver cómo trabajamos</a>
    </div>

    <!-- Caja con canvas 3D acotado.
         Canvas se monta lazy post-idle callback. Mientras tanto, fondo #000
         sólido (el ::before del .hero aporta el patrón diagonal). -->
    <div class="hero__stage" ref="stageRef">
      <!-- Wrapper de fade: canvas entra con opacity 0→1 al disparar motix:ready -->
      <div
        v-if="canWebGL && canvasShouldMount && !canvasTimedOut"
        class="hero__canvas-wrap"
        :class="{ 'is-ready': canvasReady }"
      >
        <HeroCanvas
          ref="heroCanvasRef"
          :object-count="objectCount"
          :is-mobile="isMobile"
          :is-low-end="isLowEnd"
        />
        <HeroCursor
          v-if="canvasEl"
          :target="canvasEl"
        />
      </div>
      <HeroFallback v-if="!canWebGL || canvasTimedOut" />
    </div>

    <!-- Footer fino estilo lusion — marquee infinito -->
    <div class="hero__footnote" ref="footnoteRef" aria-hidden="true">
      <div class="hero__marquee">
        <div class="hero__marquee-track">
          <!-- Se repite dos veces para loop sin corte -->
          <span v-for="n in 2" :key="n" class="hero__marquee-group">
            <span class="hero__scroll">SCROLL PARA EXPLORAR</span>
            <span class="hero__plus">+</span>
            <span class="hero__scroll">SCROLL PARA EXPLORAR</span>
            <span class="hero__plus">+</span>
            <span class="hero__scroll">SCROLL PARA EXPLORAR</span>
            <span class="hero__plus">+</span>
            <span class="hero__scroll">SCROLL PARA EXPLORAR</span>
            <span class="hero__plus">+</span>
          </span>
        </div>
      </div>
    </div>
    <!-- Screen-reader only: texto de scroll real -->
    <span class="sr-only">Hacé scroll para explorar el sitio.</span>
  </div>
</template>

<script setup>
const { canWebGL, isMobile, isLowEnd, objectCount } = useDeviceCapability()

// Ref al HeroCanvas (async/client-only) y resolvemos el DOM canvas real
const heroCanvasRef = ref(null)
const canvasEl = ref(null)

// Refs de DOM para la intro
const headerRef = ref(null)
const headlineRef = ref(null)
const stageRef = ref(null)
const footnoteRef = ref(null)

// Estado del canvas lazy
const canvasShouldMount = ref(false)
const canvasReady = ref(false)
const canvasTimedOut = ref(false)

// El canvas recién existe cuando HeroCanvas.client se monta (post hidratación).
// Observamos el ref hasta obtener el elemento para montar el cursor.
watchEffect(() => {
  const inner = heroCanvasRef.value?.canvas
  canvasEl.value = inner?.value ?? inner ?? null
})

// Detecta prefers-reduced-motion (para decidir si correr stagger del H1)
function prefersReducedMotion() {
  if (!import.meta.client) return false
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

// ── Client-only: lazy mount + stagger sub-perceptual ────────────────
if (import.meta.client) {
  let introCtx = null
  let readyTimeoutId = null
  let canvasReadyListener = null

  function splitIntoChars(el) {
    // Split recursivo preservando nodos intermedios (ej. <span class="hero-accent">).
    // Walk DOM, para cada text node leaf reemplazar por N spans.hero__char.
    const lines = el.querySelectorAll('.hero__line')
    lines.forEach((line) => wrapTextNodes(line))
    return el.querySelectorAll('.hero__char')
  }

  function wrapTextNodes(node) {
    const children = Array.from(node.childNodes)
    for (const child of children) {
      if (child.nodeType === Node.TEXT_NODE) {
        const text = child.textContent
        const frag = document.createDocumentFragment()
        for (const ch of text) {
          const span = document.createElement('span')
          span.className = 'hero__char'
          span.textContent = ch === ' ' ? '\u00A0' : ch
          frag.appendChild(span)
        }
        node.replaceChild(frag, child)
      } else if (child.nodeType === Node.ELEMENT_NODE) {
        wrapTextNodes(child)
      }
    }
  }

  function scheduleCanvasMount() {
    // Lazy mount del canvas: idle window post-LCP.
    // Safari no implementa requestIdleCallback de forma consistente → fallback.
    if (typeof window.requestIdleCallback === 'function') {
      window.requestIdleCallback(() => { canvasShouldMount.value = true }, { timeout: 2000 })
    } else {
      setTimeout(() => { canvasShouldMount.value = true }, 800)
    }
  }

  function emitWebglUnavailable() {
    document.dispatchEvent(new CustomEvent('motix:webgl_unavailable'))
  }

  function emitReducedMotionActive() {
    const target = canvasEl.value || document
    target.dispatchEvent(new CustomEvent('motix:reduced_motion_active'))
  }

  function attachCanvasReadyListener() {
    // Cuando el canvasEl existe, enganchamos 'motix:ready'.
    const stop = watch(canvasEl, (el) => {
      if (!el) return
      canvasReadyListener = () => {
        canvasReady.value = true
        if (readyTimeoutId) { clearTimeout(readyTimeoutId); readyTimeoutId = null }
      }
      el.addEventListener('motix:ready', canvasReadyListener, { once: true })

      // Timeout 2.5s: si 'motix:ready' no llega, mostrar fallback + emitir evento
      readyTimeoutId = setTimeout(() => {
        if (!canvasReady.value) {
          canvasTimedOut.value = true
          el.dispatchEvent(new CustomEvent('motix:canvas_timeout'))
        }
      }, 2500)

      stop()
    }, { immediate: true })
  }

  function runHeadlineStagger() {
    // Stagger sub-perceptual post-paint: y:12px→0, opacity:0.5→1, stagger 0.008s
    // (desktop). Mobile: opacity 0→1 en 300ms global.
    const reduced = prefersReducedMotion()
    if (reduced) {
      // Sin animación de entrada del H1 (spec §8.3)
      return
    }

    const mobile = isMobile.value
    if (!headlineRef.value) return

    import('gsap').then(({ gsap }) => {
      const chars = splitIntoChars(headlineRef.value)
      if (mobile) {
        gsap.set(chars, { opacity: 0 })
        gsap.to(chars, { opacity: 1, duration: 0.3, ease: 'none' })
      } else {
        gsap.set(chars, { y: 12, opacity: 0.5 })
        gsap.to(chars, {
          y: 0,
          opacity: 1,
          duration: 0.55,
          stagger: 0.008,
          ease: 'power3.out',
        })
      }
    })
  }

  onMounted(() => {
    // Flags de telemetría
    if (!canWebGL.value) emitWebglUnavailable()
    if (prefersReducedMotion()) emitReducedMotionActive()

    // Canvas lazy mount + ready listener (sólo si hay WebGL)
    if (canWebGL.value) {
      scheduleCanvasMount()
      attachCanvasReadyListener()
    }

    // Stagger del H1 post-paint (rAF doble para asegurar paint real antes de animar)
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        runHeadlineStagger()
      })
    })
  })

  onUnmounted(() => {
    introCtx?.revert()
    if (readyTimeoutId) clearTimeout(readyTimeoutId)
    if (canvasReadyListener && canvasEl.value) {
      canvasEl.value.removeEventListener('motix:ready', canvasReadyListener)
    }
  })
}
</script>

<style scoped>
.hero {
  position: relative;
  width: 100%;
  height: 100vh;
  height: 100dvh;
  max-height: 100vh;
  max-height: 100dvh;
  /* Flex column — más predecible que grid 1fr con canvas absolute */
  display: flex;
  flex-direction: column;
  padding: clamp(0.75rem, 1.6vw, 1.5rem);
  gap: clamp(0.5rem, 1vw, 1rem);
  color: #0a0a0a;
  background: #eceaf1;
  overflow: hidden;
  box-sizing: border-box;
}

/* Fondo rayado — patrón diagonal sutil detrás de todo.
   Se ve por los márgenes del stage y durante la transición de perspectiva
   hacia la siguiente sección (el stage se escala y deja ver atrás). */
.hero::before {
  content: '';
  position: absolute;
  inset: 0;
  z-index: 0;
  background: repeating-linear-gradient(
    135deg,
    rgba(10, 10, 10, 0.045) 0 1px,
    transparent 1px 14px
  );
  pointer-events: none;
}
/* Todo el contenido del hero va encima del rayado */
.hero > * {
  position: relative;
  z-index: 1;
}

/* ── Header ───────────────────────────── */
.hero__header {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  padding: 0 clamp(0.5rem, 2vw, 2rem);
}
.hero__brand {
  font-size: 1.25rem;
  font-weight: 700;
  letter-spacing: 0.02em;
  color: inherit;
  text-decoration: none;
}
.hero__nav {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}
.hero__nav-pill {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.75rem 1.25rem;
  border-radius: 999px;
  font-size: 0.9rem;
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  border: none;
  cursor: pointer;
  color: inherit;
  text-decoration: none;
  transition: transform 0.2s ease, background 0.2s ease;
}
.hero__nav-pill--ghost {
  background: rgba(10, 10, 10, 0.06);
}
.hero__nav-pill--ghost:hover {
  background: rgba(10, 10, 10, 0.12);
}
.hero__nav-pill--primary {
  background: #0a0a0a;
  color: #f0f0f0;
}
.hero__nav-pill--primary:hover {
  transform: scale(1.03);
}
.hero__nav-dot {
  width: 0.4rem;
  height: 0.4rem;
  border-radius: 50%;
  background: #0a0a0a;
  display: inline-block;
}
.hero__nav-dot--light {
  background: #f0f0f0;
}
.hero__nav-dots {
  letter-spacing: -0.2em;
}

/* ── Titular + sub + micro + CTA ───────── */
.hero__headline {
  flex: 0 0 auto;
  padding: 0 clamp(0.5rem, 2vw, 2rem);
  max-width: min(100%, 1100px);
  display: flex;
  flex-direction: column;
  gap: clamp(0.5rem, 1vw, 1rem);
}
.hero__headline h1 {
  font-size: clamp(1.4rem, 2.8vw, 2.6rem);
  font-weight: 500;
  line-height: 1.12;
  letter-spacing: -0.01em;
  margin: 0;
}
.hero__sub {
  font-size: clamp(0.95rem, 1.2vw, 1.2rem);
  line-height: 1.4;
  color: #0a0a0a;
  opacity: 0.85;
  margin: 0;
  max-width: 62ch;
}
.hero__micro {
  font-size: clamp(0.8rem, 0.95vw, 0.95rem);
  line-height: 1.4;
  color: #0a0a0a;
  opacity: 0.65;
  margin: 0;
  max-width: 62ch;
}
.hero__cta {
  align-self: flex-start;
  display: inline-flex;
  align-items: center;
  padding: 0.7rem 1.4rem;
  margin-top: 0.4rem;
  background: #0a0a0a;
  color: #f0f0f0;
  text-decoration: none;
  border-radius: 999px;
  font-size: 0.9rem;
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  transition: transform 0.2s ease;
}
.hero__cta:hover {
  transform: scale(1.03);
}

/* Énfasis H1 — "experiencia" en color plano, sin gradiente (spec §7.3) */
.hero-accent {
  color: #1d3cff;
}

.hero__line {
  display: block;
  padding-bottom: 0.08em;
}
.hero__char {
  display: inline-block;
  will-change: transform, opacity;
}

/* ── Caja del canvas 3D ───────────────── */
.hero__stage {
  position: relative;
  width: 100%;
  flex: 1 1 0;    /* toma todo el espacio libre, shrink permitido */
  min-height: 0;  /* clave: flex items no respetan overflow sin esto */
  min-width: 0;
  border-radius: clamp(14px, 1.2vw, 22px);
  overflow: hidden;
  background: #000;
  isolation: isolate;
}

/* Wrapper del canvas — arranca transparente, fade-in al llegar motix:ready */
.hero__canvas-wrap {
  position: absolute;
  inset: 0;
  opacity: 0;
  transition: opacity 400ms ease-out;
}
.hero__canvas-wrap.is-ready {
  opacity: 1;
}

/* ── Footer marquee ───────────────────── */
.hero__footnote {
  flex: 0 0 auto;
  padding: 0 clamp(0.5rem, 2vw, 2rem);
  font-size: 0.75rem;
  letter-spacing: 0.22em;
  opacity: 0.55;
}
.hero__marquee {
  overflow: hidden;
  mask-image: linear-gradient(
    to right,
    transparent 0,
    #000 6%,
    #000 94%,
    transparent 100%
  );
  -webkit-mask-image: linear-gradient(
    to right,
    transparent 0,
    #000 6%,
    #000 94%,
    transparent 100%
  );
}
.hero__marquee-track {
  display: inline-flex;
  width: max-content;
  /* 28s por ciclo (bajado de 22s, ver NOTES.md / spec §3.1) */
  animation: heroMarquee 28s linear infinite;
  will-change: transform;
}
.hero__marquee-group {
  display: inline-flex;
  align-items: center;
  gap: 2.5rem;
  padding-right: 2.5rem;
  white-space: nowrap;
}
.hero__plus {
  opacity: 0.7;
  font-weight: 600;
}
.hero__scroll {
  font-weight: 600;
}
/* Pausar si el usuario prefiere menos movimiento */
@media (prefers-reduced-motion: reduce) {
  .hero__marquee-track { animation: none; }
}

@keyframes heroMarquee {
  from { transform: translateX(0); }
  /* -50% porque duplicamos el grupo 2 veces: el loop queda continuo */
  to { transform: translateX(-50%); }
}

/* Utilidad: screen-reader only */
.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}

@media (max-width: 640px) {
  .hero__nav-pill {
    padding: 0.6rem 1rem;
    font-size: 0.75rem;
  }
  .hero__headline h1 {
    font-size: clamp(1.6rem, 6vw, 2.4rem);
  }
}
</style>
