<template>
  <!-- Overlay absoluto sobre el stage. pointer-events: none → no bloquea el canvas.
       Spec §6: halo chico 24-32px, mix-blend-difference, sin label, sin ripple, sin escala dramática. -->
  <div ref="layer" class="hero-cursor-layer" aria-hidden="true">
    <div ref="halo" class="hero-cursor-halo" />
  </div>
</template>

<script setup>
const props = defineProps({
  target: { type: Object, required: true }, // ref al canvasEl (para escuchar eventos)
})

const layer = ref(null)
const halo = ref(null)

// Pos objetivo (mouse) vs pos visual (lerp) para movimiento suave
const targetPos = { x: -1000, y: -1000 }
const visualPos = { x: -1000, y: -1000 }
let rafId = null

function onMove(e) {
  const rect = layer.value?.getBoundingClientRect()
  if (!rect) return
  const t = e.touches ? e.touches[0] : e
  targetPos.x = t.clientX - rect.left
  targetPos.y = t.clientY - rect.top
}

function onLeave() {
  targetPos.x = -1000
  targetPos.y = -1000
}

function tick() {
  // Lerp suave: 0.16 da la sensación de "arrastre"
  visualPos.x += (targetPos.x - visualPos.x) * 0.16
  visualPos.y += (targetPos.y - visualPos.y) * 0.16
  if (halo.value) {
    halo.value.style.transform = `translate3d(${visualPos.x}px, ${visualPos.y}px, 0) translate(-50%, -50%)`
  }
  rafId = requestAnimationFrame(tick)
}

onMounted(() => {
  const el = props.target?.value || props.target
  if (!el) return
  el.addEventListener('mousemove', onMove, { passive: true })
  el.addEventListener('touchmove', onMove, { passive: true })
  el.addEventListener('mouseleave', onLeave, { passive: true })
  rafId = requestAnimationFrame(tick)
})

onUnmounted(() => {
  const el = props.target?.value || props.target
  if (el) {
    el.removeEventListener('mousemove', onMove)
    el.removeEventListener('touchmove', onMove)
    el.removeEventListener('mouseleave', onLeave)
  }
  if (rafId) cancelAnimationFrame(rafId)
})
</script>

<style scoped>
.hero-cursor-layer {
  position: absolute;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
  /* mix-blend-difference sobre el stage oscuro → el halo se ve blanco
     sobre negro y negro sobre acento (spec §6). */
  mix-blend-mode: difference;
  z-index: 2;
}

/* Halo simplificado (spec §6): 28px, sin escala en hover, sin label, sin ripple. */
.hero-cursor-halo {
  position: absolute;
  top: 0;
  left: 0;
  width: 28px;
  height: 28px;
  border-radius: 50%;
  background: #fff;
  will-change: transform;
  opacity: 0.9;
}

/* Ocultar en dispositivos sin puntero fino (touch) */
@media (hover: none), (pointer: coarse) {
  .hero-cursor-layer { display: none; }
}
</style>
