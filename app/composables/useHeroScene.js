import { updateCameraIntrinsics } from './useThreeUtils'
import { useInstanceField } from './useInstanceField'

// Flag de sprint: el field se activa en Sprint 2.3 con el nuevo modelo
// (cluster único + vida individual).
const ENABLE_FIELD = true

// ── Configuración ─────────────────────────────────────────────────
const CONFIG = {
  frustumSize: 10,
  dprDesktop: 2,
  dprMobile: 1.5,
}

export function useHeroScene(canvasRef, sandboxDivRef, objectCount, isMobile, isLowEnd) {
  const isReady = ref(false)
  const isLoading = ref(true)

  let renderer = null
  let camera = null
  let scene = null
  let field = null
  let hdrTexture = null
  let envMap = null
  let resizeObserver = null
  let tickerFn = null
  // Tiempo acumulado (Sprint 2.3 lo usa para simTime del field)
  let elapsed = 0
  // ScrollTrigger que anima la exposure del tone mapping
  let exposureTrigger = null

  function getCanvasSize() {
    const el = canvasRef.value
    if (!el) return { width: 1, height: 1 }
    const rect = el.getBoundingClientRect()
    return { width: Math.max(1, rect.width), height: Math.max(1, rect.height) }
  }

  async function init() {
    if (!canvasRef.value || !sandboxDivRef.value) return

    const [THREE, gsapMod] = await Promise.all([
      import('three'),
      import('gsap'),
    ])
    const gsap = gsapMod.gsap || gsapMod.default

    const mobile = isMobile?.value ?? false
    const { width, height } = getCanvasSize()

    // ── Renderer ──────────────────────────────────────────────────
    renderer = new THREE.WebGLRenderer({
      antialias: !mobile,
      canvas: canvasRef.value,
      alpha: true,
      powerPreference: 'high-performance',
    })
    renderer.setPixelRatio(mobile ? CONFIG.dprMobile : Math.min(window.devicePixelRatio, CONFIG.dprDesktop))
    renderer.setSize(width, height, false)
    renderer.setClearColor(0x000000, 0)
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.0
    renderer.outputColorSpace = THREE.SRGBColorSpace

    // ── Cámara ortográfica ────────────────────────────────────────
    camera = new THREE.OrthographicCamera()
    camera.near = 0.1
    camera.far = 100
    camera.position.z = 10
    updateCameraIntrinsics(camera, CONFIG.frustumSize, width, height)

    scene = new THREE.Scene()
    scene.background = null

    // ── Luces: key picada desde arriba (como la muestra) ──────────
    const key = new THREE.DirectionalLight(0xffffff, mobile ? 1.8 : 1.2)
    key.position.set(0, 8, 4)
    scene.add(key)

    const rim = new THREE.DirectionalLight(0x8cb8ff, mobile ? 0.5 : 0.35)
    rim.position.set(-4, 2, -5)
    scene.add(rim)

    const ambient = new THREE.AmbientLight(0xffffff, mobile ? 0.25 : 0.08)
    scene.add(ambient)

    // ── Environment map (PMREM) ───────────────────────────────────
    if (!mobile) {
      let LoaderMod
      try {
        LoaderMod = await import('three/addons/loaders/HDRLoader.js')
      } catch {
        LoaderMod = await import('three/addons/loaders/RGBELoader.js')
      }
      const Loader = LoaderMod.HDRLoader || LoaderMod.RGBELoader
      try {
        hdrTexture = await new Promise((res, rej) =>
          new Loader().load('/hdri/quarry_01_1k.hdr', res, undefined, rej)
        )
        hdrTexture.mapping = THREE.EquirectangularReflectionMapping

        // PMREM para reflejos correctos en MeshPhysicalMaterial
        const pmrem = new THREE.PMREMGenerator(renderer)
        pmrem.compileEquirectangularShader()
        envMap = pmrem.fromEquirectangular(hdrTexture).texture
        scene.environment = envMap
        pmrem.dispose()
        hdrTexture.dispose()
        hdrTexture = null
      } catch (e) {
        console.warn('HDR no cargó:', e)
      }
    }

    // ── Campo de instancias con física Rapier (Sprint 2.3+) ───────
    if (ENABLE_FIELD) {
      field = await useInstanceField({
        THREE,
        gsap,
        scene,
        camera,
        canvasEl: canvasRef.value,
        sandboxDivEl: sandboxDivRef.value,
        isMobile: mobile,
        isLowEnd: isLowEnd?.value ?? false,
      })
    }

    // ── Loop único vía gsap.ticker ────────────────────────────────
    // En reduced-motion: el field ya hizo settle + freeze. El ticker sólo
    // necesita correr cuando hay animaciones GSAP activas (tweens de click).
    // Para simplicidad, dejamos el ticker corriendo pero field.update() es
    // no-op en reduced-motion; renderer.render igual dibuja el estado actual
    // (que puede estar siendo mutado por tween de click per-body).
    const reducedMotion = typeof window !== 'undefined'
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    gsap.ticker.lagSmoothing(0)
    tickerFn = (_time, deltaMs) => {
      elapsed += (deltaMs || 16) / 1000
      if (field) field.update()
      renderer.render(scene, camera)
    }
    gsap.ticker.add(tickerFn)
    disposeTicker = () => gsap.ticker.remove(tickerFn)

    if (reducedMotion) {
      // Render único post-settle: garantiza que la primera frame muestre
      // el cluster asentado aunque el ticker se demore.
      renderer.render(scene, camera)
    }

    // ── Exposure driven por scroll ────────────────────────────────
    // Al salir del hero, baja la exposición → el hero "se apaga" al irse.
    try {
      const { ScrollTrigger } = await import('gsap/ScrollTrigger')
      gsap.registerPlugin(ScrollTrigger)
      const stageEl = canvasRef.value?.closest('.hero__stage') || canvasRef.value
      if (stageEl) {
        exposureTrigger = ScrollTrigger.create({
          trigger: stageEl,
          start: 'top top',
          end: 'bottom top',
          scrub: true,
          onUpdate(self) {
            // 0.8 → 0.35 cuando el hero sale por arriba
            const t = self.progress
            renderer.toneMappingExposure = 0.8 - t * 0.45
          },
        })
      }
    } catch (e) {
      console.warn('ScrollTrigger exposure no pudo registrarse:', e)
    }

    isLoading.value = false
    isReady.value = true

    // Señal al mundo de afuera (HeroSection espera esto para lanzar la intro)
    canvasRef.value?.dispatchEvent(new CustomEvent('motix:ready'))
  }

  let disposeTicker = null

  // ── Resize ──────────────────────────────────────────────────────
  function onResize() {
    if (!renderer || !camera) return
    const { width, height } = getCanvasSize()
    renderer.setSize(width, height, false)
    updateCameraIntrinsics(camera, CONFIG.frustumSize, width, height)
    field?.resize()
  }

  onMounted(async () => {
    // Esperar que el layout esté calculado
    await nextTick()
    await nextTick()
    await new Promise((r) => requestAnimationFrame(r))
    await init()
    if (canvasRef.value) {
      resizeObserver = new ResizeObserver(onResize)
      resizeObserver.observe(canvasRef.value)
    }
    window.addEventListener('resize', onResize)
  })

  function dispose() {
    window.removeEventListener('resize', onResize)
    resizeObserver?.disconnect()
    resizeObserver = null

    disposeTicker?.()
    disposeTicker = null

    field?.dispose()
    field = null

    exposureTrigger?.kill()
    exposureTrigger = null

    if (envMap) {
      envMap.dispose()
      envMap = null
    }
    if (hdrTexture) {
      hdrTexture.dispose()
      hdrTexture = null
    }

    if (renderer) {
      renderer.dispose()
      renderer = null
    }
  }

  onUnmounted(dispose)

  return { isReady, isLoading, dispose }
}
