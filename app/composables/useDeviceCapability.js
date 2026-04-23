// ── Detección de dispositivo y capacidades ────────────────────────

// Umbrales de ancho para clasificar dispositivos
const MOBILE_BREAKPOINT = 768
const TABLET_BREAKPOINT = 1024

// Cantidad de objetos 3D por tipo de dispositivo
const OBJECT_COUNT = {
  mobile: 6,
  tablet: 10,
  desktop: 15,
}

export function useDeviceCapability() {
  const canWebGL = ref(false)
  const isMobile = ref(false)
  const isTablet = ref(false)
  const isDesktop = ref(true)
  const isLandscape = ref(false)
  const isLowEnd = ref(false)
  const objectCount = ref(OBJECT_COUNT.desktop)

  function update() {
    const w = window.innerWidth
    const h = window.innerHeight

    isLandscape.value = w > h

    // Un iPad landscape (1024px+) sigue siendo tablet si la pantalla es táctil
    const hasTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0

    isMobile.value = w < MOBILE_BREAKPOINT
    isTablet.value = (w >= MOBILE_BREAKPOINT && w < TABLET_BREAKPOINT)
      || (w >= TABLET_BREAKPOINT && hasTouch && isLandscape.value)
    isDesktop.value = w >= TABLET_BREAKPOINT && !isTablet.value

    if (isMobile.value) objectCount.value = OBJECT_COUNT.mobile
    else if (isTablet.value) objectCount.value = OBJECT_COUNT.tablet
    else objectCount.value = OBJECT_COUNT.desktop
  }

  function checkWebGL() {
    try {
      const canvas = document.createElement('canvas')
      const gl = canvas.getContext('webgl2') || canvas.getContext('webgl')
      canWebGL.value = !!gl

      // Detectar GPU low-end para degradar materiales
      if (gl) {
        const debugExt = gl.getExtension('WEBGL_debug_renderer_info')
        if (debugExt) {
          const gpuRenderer = gl.getParameter(debugExt.UNMASKED_RENDERER_WEBGL).toLowerCase()
          // GPUs integradas o mobile de gama baja
          const lowEndPatterns = ['mali-4', 'mali-t', 'adreno 3', 'adreno 4', 'powervr', 'sgx']
          isLowEnd.value = lowEndPatterns.some((p) => gpuRenderer.includes(p))
        }
      }
    } catch {
      canWebGL.value = false
    }
  }

  // Escuchar cambios de orientación además de resize
  let orientationQuery = null

  onMounted(() => {
    checkWebGL()
    update()
    window.addEventListener('resize', update)
    orientationQuery = window.matchMedia('(orientation: landscape)')
    orientationQuery.addEventListener('change', update)
  })

  onUnmounted(() => {
    window.removeEventListener('resize', update)
    if (orientationQuery) orientationQuery.removeEventListener('change', update)
  })

  return { canWebGL, isMobile, isTablet, isDesktop, isLandscape, isLowEnd, objectCount }
}
