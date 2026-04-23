<template>
  <div>
    <template v-for="(section, i) in sections" :key="section.id">
      <!--
        Si esta sección tiene transición hacia la siguiente:
        bloque de 200vh con sticky (sale) + relative (entra)
      -->
      <div
        v-if="section.transition && i < sections.length - 1"
        :ref="el => setTransitionRef(el, i)"
        class="transition-block relative h-[200vh]"
      >
        <!-- Sección que sale -->
        <section
          class="section-outgoing sticky top-0 h-screen"
          :class="section.class"
        >
          <component :is="section.component" />
        </section>
        <!-- Sección que entra -->
        <section
          class="section-incoming relative h-screen"
          :class="sections[i + 1].class"
        >
          <component :is="sections[i + 1].component" />
        </section>
      </div>

      <!--
        Si NO tiene transición Y la anterior tampoco la tenía
        (evita duplicar secciones que ya aparecieron como "incoming")
      -->
      <section
        v-else-if="i === 0 || !sections[i - 1].transition"
        class="min-h-screen"
        :class="section.class"
      >
        <component :is="section.component" />
      </section>
    </template>
  </div>
</template>

<script setup>
// ── Componentes de contenido de cada sección ──
// Cada uno es un render function simple. Acá va tu contenido.

// Hero 3D real (Nuxt auto-importa HeroSection desde app/components/hero/)
const HeroContent = () => h(resolveComponent('HeroSection'))

const MotixEsContent = () =>
  h('div', { class: 'h-screen flex flex-col items-center justify-center px-[10vw]' }, [
    h('h2', { class: 'text-[4vw] font-bold mb-8' }, 'MOTIX ES:'),
    h('p', { class: 'text-[1.5vw] max-w-3xl text-center leading-relaxed' },
      'Un estudio de diseño y desarrollo que transforma ideas en productos digitales memorables.'),
  ])

const ComoTrabajamosContent = () =>
  h('div', { class: 'h-screen flex flex-col items-center justify-center' }, [
    h('h2', { class: 'text-[4vw] font-bold mb-8' }, 'CÓMO TRABAJAMOS'),
    h('p', { class: 'text-[1.5vw] opacity-60' }, 'Un proceso claro en 4 pasos'),
  ])

const ProyectosContent = () =>
  h('div', { class: 'h-screen flex flex-col items-center justify-center' }, [
    h('h2', { class: 'text-[4vw] font-bold mb-8' }, 'PROYECTOS'),
    h('p', { class: 'text-[1.5vw] opacity-60' }, 'Trabajo seleccionado'),
  ])

const QuienesSomosContent = () =>
  h('div', { class: 'h-screen flex flex-col items-center justify-center px-[10vw]' }, [
    h('h2', { class: 'text-[4vw] font-bold mb-8' }, 'QUIÉNES SOMOS'),
    h('p', { class: 'text-[1.5vw] max-w-3xl text-center leading-relaxed' },
      'Somos un equipo multidisciplinario apasionado por crear productos digitales que importan.'),
  ])

const ContactoContent = () =>
  h('div', { class: 'h-screen flex flex-col items-center justify-center' }, [
    h('h2', { class: 'text-[4vw] font-bold mb-8' }, 'CONTACTO'),
    h('p', { class: 'text-[1.5vw] opacity-60 mb-12' }, 'Hablemos de tu próximo proyecto'),
    h('a', {
      href: '#',
      class: 'text-[1.5vw] border-2 border-current px-12 py-4 rounded-full hover:bg-black hover:text-white transition-colors',
    }, 'hola@motix.com'),
  ])

// ── Definición de secciones ──
// transition: true = hace el efecto de perspectiva hacia la siguiente sección
// transition: false = corte directo, sin animación
const sections = [
  { id: 'hero',       component: HeroContent,           class: 'bg-[#eceaf1]', transition: true },
  { id: 'motix-es',   component: MotixEsContent,        class: 'bg-[#B0FFB0]', transition: true },
  { id: 'como',       component: ComoTrabajamosContent,  class: 'bg-[#B0B0FF]', transition: true },
  { id: 'proyectos',  component: ProyectosContent,       class: 'bg-[#FFB0E0]', transition: true },
  { id: 'quienes',    component: QuienesSomosContent,    class: 'bg-[#FFFFE0]', transition: true },
  { id: 'contacto',   component: ContactoContent,        class: 'bg-[#FFCFB0]', transition: false },
]

// ── Refs y animaciones ──
const transitionRefs = ref({})

function setTransitionRef(el, index) {
  if (el) transitionRefs.value[index] = el
}

let lenis = null
let ctx = null

onMounted(async () => {
  const { gsap } = await import('gsap')
  const { ScrollTrigger } = await import('gsap/ScrollTrigger')
  const Lenis = (await import('lenis')).default

  gsap.registerPlugin(ScrollTrigger)

  // Inicializar Lenis sincronizado con GSAP
  lenis = new Lenis()
  lenis.on('scroll', ScrollTrigger.update)
  gsap.ticker.add((time) => lenis.raf(time * 1000))
  gsap.ticker.lagSmoothing(0)

  ctx = gsap.context(() => {
    // Animar cada bloque de transición
    Object.values(transitionRefs.value).forEach((block) => {
      const outgoing = block.querySelector('.section-outgoing')
      const incoming = block.querySelector('.section-incoming')

      // Sección que sale: scale 1→0.8, rotate 0→-5
      gsap.to(outgoing, {
        scale: 0.8,
        rotate: -5,
        ease: 'none',
        scrollTrigger: {
          trigger: block,
          start: 'top top',
          end: 'bottom bottom',
          scrub: true,
        },
      })

      // Sección que entra: scale 0.8→1, rotate 5→0
      gsap.fromTo(incoming,
        { scale: 0.8, rotate: 5 },
        {
          scale: 1,
          rotate: 0,
          ease: 'none',
          scrollTrigger: {
            trigger: block,
            start: 'top top',
            end: 'bottom bottom',
            scrub: true,
          },
        }
      )
    })
  })
})

onUnmounted(() => {
  ctx?.revert()
  lenis?.destroy()
})
</script>
