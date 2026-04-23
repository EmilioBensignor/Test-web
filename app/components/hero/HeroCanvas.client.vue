<script setup>
const props = defineProps({
  objectCount: { type: Number, default: 18 },
  isMobile: { type: Boolean, default: false },
  isLowEnd: { type: Boolean, default: false },
})

const canvas = ref(null)
const sandboxDiv = ref(null)

// Exponemos el canvas al padre para que HeroCursor pueda escuchar eventos
defineExpose({ canvas })

const { dispose } = useHeroScene(
  canvas,
  sandboxDiv,
  toRef(props, 'objectCount'),
  toRef(props, 'isMobile'),
  toRef(props, 'isLowEnd')
)

onUnmounted(() => dispose())
</script>

<template>
  <canvas
    ref="canvas"
    class="hero-canvas"
    role="button"
    tabindex="0"
    aria-label="Animación 3D interactiva — mové el mouse y hacé click"
  />
  <!-- El sandbox div define el área donde se distribuyen los objetos. -->
  <div
    ref="sandboxDiv"
    class="hero-sandbox"
    aria-hidden="true"
  />
</template>

<style scoped>
.hero-canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  display: block;
  cursor: pointer;
  touch-action: pan-y;
}
.hero-sandbox {
  position: absolute;
  /* Margen interno dentro del stage — deja aire para que los objetos no toquen bordes */
  inset: 6% 8%;
  pointer-events: none;
}
</style>
