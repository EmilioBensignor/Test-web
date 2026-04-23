# Hero Motix — Design Spec (Fase 1)

**Fecha:** 2026-04-20
**Autor:** Lio (CEO Motix) + Claude Code
**Estado:** Propuesta final, pendiente review del usuario antes de `writing-plans`
**Scope:** Hero principal de motix.com.ar. Reemplaza el Hero actual del repo `PerspectiveTransition`, que se convertirá en la versión de producción.

---

## 1. Contexto

Motix es una agencia de comunicación y desarrollo de productos digitales posicionada como partner estratégico, no como proveedor de servicios. La web filtra proyectos: atrae los alineados, descarta los incorrectos, e inicia conversaciones estratégicas con founders/decisores que enfrentan problemas complejos y necesitan pensar antes de ejecutar.

**WHY LOCK:** Motix existe para que comunicar deje de ser producir piezas y pase a ser tomar decisiones que convierten productos en experiencias.

**Criterio visual no negociable:** Orden > Caos · Razón > Emoción · Sistema > Expresión. Tono neutral, minimal, contemporáneo, confiable. La tecnología provee soporte, no espectáculo.

El Hero es el primer filtro y la primera comunicación sistémica. Tiene que leerse como decisión, no como decoración.

---

## 2. Baseline heredado (ronda 6 de iteración previa)

El repo ya tiene 6 rondas documentadas en `NOTES.md`. Lo que funciona se conserva; lo que falla o contradice el criterio se reemplaza.

**Conservamos:**

- Stack vanilla Three.js + `@dimforge/rapier3d-compat` + GSAP + Lenis. **No TresJS** (la mención en briefs anteriores era ruido).
- Composable structure: `useHeroScene`, `useInstanceField`, `useThreeUtils`, `useDeviceCapability`.
- Asset set: `public/models/big-logo.glb` (141 KB), `public/hdri/quarry_01_1k.hdr` (1.48 MB → KTX2 en sprint 2.8), `public/font/PPAcma-Book.ttf` (162 KB).
- Físicas: lock por Rapier para cap de velocidad, hard radius clamp con teleport + kill radial outward, CCD habilitado, damping alto.
- Paleta (negro `#0a0a0a` / beige `#d9d4c7` / azul `#1d3cff`), tone mapping ACESFilmic con exposure `0.8` (no 1.15).
- Materiales roughness alto (`≥0.45`) sin blow-out, sin clearcoat agresivo.

**Descartamos:**

- **2 clusters** (`params.clusters: 2`): vuelve a `1`. El target visual es un campo denso único tipo Lusion, no dos blobs separados.
- **Swap de paleta global al click**: reemplazado por click per-body (cambio de color del body impactado + torque + impulso).
- **`usePostFX.js` completo**: sin bloom, sin aberración cromática, sin vignette, sin grano animado. Render directo `renderer.render(scene, camera)`.
- **Emissive de la mouse-ball**: color blanco puro con iluminación PBR alcanza.
- **Clearcoat** en `MeshPhysicalMaterial`: baja a `MeshStandardMaterial` sin clearcoat.
- **Gradiente linear con `-webkit-background-clip: text`** sobre cualquier fragmento del H1 (tanto `<em>` como `<span>`): color plano `#1d3cff` sobre la palabra *experiencia* vía `<span class="hero-accent">` (ver §7.3 para markup literal).
- **Loader 0-88% visible** + safety-net 4s: obsoletos bajo el nuevo modelo de carga.
- **Cursor custom dramático** (escala a 86px, label "CLICK", ripple de 420px): simplificado.
- **Drag de isotipos individuales**: anti-requisito del brief original anulado (ver §4).

---

## 3. Concepto del Hero

**Hero full-bleed 100dvh.** Texto (H1 + sub + micro-line + CTA + header + marquee footer) y canvas 3D conviven en la misma escena, no son dos bloques separados. El texto es la voz; el 3D es el ambiente.

**Ambiente:** campo denso único de N isotipos flotando alrededor de un centro de atracción suave. Cada isotipo tiene vida individual: rotación propia, frecuencia propia, fase propia. El cursor es presencia ambiente que desplaza bodies con facilidad (repulsión continua con falloff cuadrático). Un click individual sobre un isotipo cambia su color (rota entre los 3 del sistema) y lo perturba con torque + impulso.

**Copy lockeado:**

```
H1:    La comunicación ya no es solo un mensaje. Es una experiencia.
       (palabra "experiencia" en color #1d3cff, sin gradiente, sin animación propia)
Sub:   Motix convierte ideas en sistemas visuales con dirección, forma y motivo.
Micro: No hacemos piezas sueltas. Diseñamos decisiones que se sienten.
CTA:   Ver cómo trabajamos
```

La tensión conceptual del H1 está en el contraste *mensaje → experiencia*. Enfatizar "experiencia" subraya el viraje que Motix hace en la cabeza del decisor.

### 3.1 Layout interno del Hero (qué entra en los 100dvh)

El Hero es **un único bloque `100dvh`** con flex column. Todo lo siguiente vive adentro:

1. **Header**: logo "MOTIX" + nav pills + CTA "Hablemos" (flex top).
2. **Headline block**: H1 + sub + micro-line + CTA "Ver cómo trabajamos" (flex, jerarquía vertical).
3. **Stage**: caja con `border-radius`, fondo `#000`, contiene el canvas 3D (flex-grow, toma el alto libre).
4. **Marquee footer**: banda horizontal fina con texto infinito "SCROLL PARA EXPLORAR + SCROLL PARA EXPLORAR + …" (flex bottom).

El marquee footer está **in-scope del Hero**. Velocidad ajustada a `28s` por ciclo (de `22s` actual — pendiente registrado en NOTES.md resuelto). Animación CSS pausada bajo `prefers-reduced-motion: reduce` (ya implementado, se conserva).

Nada fuera de este bloque es Hero. La transición de perspectiva a la siguiente sección ocurre **después** del Hero en el scroll y queda fuera de scope (ver §14).

---

## 4. Modelo de interacción

Dos interacciones únicas, no hay más.

### 4.1 Repulsión continua del cursor

- Mouse-ball visible (esfera blanca `0.22r`, `MeshStandardMaterial`, **sin emissive**) que sigue al pointer via raycast sobre `pickPlane` en `z=0`.
- `mouseBody` kinemático en Rapier cuya posición se sincroniza con el mouse-ball.
- Para cada body dinámico, por frame: si `distance(body, mouse) < mouseRepelRadius`, aplicar fuerza con falloff cuadrático `(1 - d/R)^2` escalada por `mouseRepelForce`.
- Valores calibrados: `mouseRepelRadius: 1.8 / 1.5` (desktop/mobile), `mouseRepelForce: 10.0 / 7.5`. Target: el cursor empuja bodies con facilidad (peso bajo, respuesta inmediata) y el retorno es perceptible (600-900ms al cluster, sin flash).
- Al sacar el cursor del stage (`mouseleave`), `mouseBody` se teleporta a `y=-999` y los bodies vuelven al cluster por el spring al atractor + damping.

### 4.2 Click per-body

- **Picking**: `world.castRay(rapierRay, 100, true)` contra los colliders esféricos de Rapier (`bsphere * 0.75`). Coherencia "lo que toco = lo que empujo": el hit-test usa la misma representación espacial que la física.
- Knob `pickRadiusMultiplier: 1.0` default, calibrable a 1.15 → 1.25 en sprint 2.5 si se siente exigente. Cap duro `1.4` (más allá es tramposo).
- Si hay hit, sobre ese body:
  - **Cambio de color**: pickea uno de los 3 colores del sistema (`#0a0a0a`, `#d9d4c7`, `#1d3cff`) distinto al actual. Implementación default: **swap-and-pop entre InstancedMeshes** (mover instancia del mesh origen al destino; actualizar `body.matIdx` y `body.instanceId`). Técnica alternativa: **`instanceColor` attribute** con `onBeforeCompile` hook — no requiere mover instancias, sólo reescribe el color de la ranura actual. El sprint 2.5 valida ambas con un spike inicial y elige (ver tabla §11 y R5 en §13).
  - **Torque**: `body.rb.applyTorqueImpulse({x: ±r1, y: ±r2, z: ±r3})` con magnitudes chicas aleatorias.
  - **Impulso lineal**: `body.rb.applyImpulse(radialOutwardFromHit, ...)` con magnitud chica.
- Click sobre zona vacía (ray miss): no hace nada. Sin paleta global.

### 4.3 Anti-requisito anulado: drag

El brief original pedía "agarrar un isotipo y arrastrarlo". **Se descarta.** Razón registrada en NOTES.md:

> El modelo Lusion-like es campo ambiente que responde a presencia del cursor, no juguete manipulable. El mouse ya mueve los isotipos con facilidad vía repulsión continua — drag sería redundante. Click per-body cubre la necesidad de interacción individual. Drag + repulsión coexistentes fue descartado por el problema de umbral click-vs-drag, que es un bug clásico de UX 3D web que no está presupuestado.

---

## 5. Vida individual (regla crítica)

Los isotipos **no pueden** vibrar sincronizados. Si en un frame screenshot se ve patrón uniforme, está mal.

Por cada body, en spawn, se asignan (usando el RNG seedeado `mulberry32`, nunca `Math.random()` — ver subsección "RNG determinístico para spawn" más abajo):

- `phaseOffset: rand(0, 2π)` — fase inicial del oscilador idle.
- `freqMultiplier: 0.7 + rand() * 0.6` → rango `[0.7, 1.3]`. Si al calibrar el campo se ve sincrónico, ampliar a `[0.6, 1.5]` y documentar.
- `amplitudeMultiplier: 0.85 + rand() * 0.3` → rango `[0.85, 1.15]`.
- `baseAngularVelocity: Vector3` con cada componente en `[-0.4, 0.4]` rad/s — rotación permanente distinta por body.
- `torqueTimer: rand(60, 90)` frames hasta primer pulso de torque (los pulsos siguientes sí usan `Math.random()` — ver subsección RNG).

(Notación: `rand(a, b)` y `rand()` representan consumos del RNG seedeado, no `Math.random()`.)

En el `update()` loop, por body, se aplican:

- Fuerza tangencial idle chica usando `sin(simTime * freqMultiplier + phaseOffset) * 0.02 * amplitudeMultiplier`.
- Al vencer `torqueTimer`: `body.rb.applyTorqueImpulse({x: r, y: r, z: r})` con valores chicos aleatorios (usando `Math.random()` regular, post-spawn), luego `torqueTimer = 60 + Math.random() * 30`.

**Calibración target:** si mirás el campo fijo 5 segundos, ves rotaciones distintas a velocidades distintas. No enjambre sincronizado.

### Variedad geométrica: Opción A (solo comportamental)

- 1 sola geometría (`big-logo.glb`), 3 InstancedMeshes (uno por material de la paleta).
- Scale per-instance no uniforme en la `Matrix4`, rango `[0.85, 1.25]` asignado en spawn.
- Rotación 3D libre (sin `enabledRotations(false, false, Z)`).
- Técnica de cambio de color al click — ver §4.2 y tabla de sprints §11 para el spike de decisión. La **variedad geométrica** es Opción A en cualquier caso; la técnica de color es independiente (swap-and-pop de Opción A ↔ `instanceColor` como alternativa del mismo modelo de variedad). "Opción B de variedad" (que implicaría un sistema distinto: 1 InstancedMesh único con color por atributo y sin segmentación por material) queda explícitamente **fuera de scope de Fase 2** — evaluable en fase posterior sólo si A + variantes de color se sienten insuficientes.

### RNG determinístico para spawn (regla lockeada)

- **Todo el spawn usa un RNG seedeado determinístico, no `Math.random()`.** Implementación inline `mulberry32(seed)` — sin dependencia externa, ~10 líneas. Genera `u32 → [0, 1)` por iteración del seed.
- Seed default: `42`. Configurable por un único lugar del composable para facilitar QA visual reproducible.
- **Consumen el RNG seedeado**: posición de spawn (ángulo + radio), asignación de `clusterId`/`matIdx` si aplica, `scale` per-instance, `phaseOffset`, `freqMultiplier`, `amplitudeMultiplier`, `baseAngularVelocity`, `torqueTimer` inicial.
- **NO consumen el RNG seedeado** (usan `Math.random()` regular): valores del torque residual durante `update()`, colores random del click per-body. Razón: son eventos post-spawn que no queremos reproducibles — si el usuario clickea, cada click debe sentirse único dentro de la sesión.
- Aplica **en todos los modos** (normal y reduced-motion), no sólo en reduced-motion. Garantiza que: (a) el cluster asentado post-settle en reduced-motion sea idéntico entre reloads; (b) QA pueda reproducir exactamente el estado inicial del cluster para debugging visual; (c) `baseAngularVelocity` y `phaseOffset` sean los mismos entre sesiones, lo que permite capturar bugs de "rango" vs "seed" con más facilidad.

---

## 6. Materiales e iluminación

**Materiales:**

- Desktop: `MeshStandardMaterial` (no Physical, no clearcoat). Roughness `0.45`, metalness `0`, `envMapIntensity: 0.4`.
- Mobile: igual pero sin env map (`scene.environment` no se setea en mobile).
- Low-end: `MeshPhongMaterial`, shininess `40`.
- 3 materiales (uno por color del sistema): `matA = #0a0a0a`, `matB = #d9d4c7`, `matC = #1d3cff`.
- Mouse-ball: `MeshStandardMaterial` blanco `#ffffff`, roughness `0.35`, sin emissive.

**Luces (idéntico a baseline ronda 6):**

- Key: `DirectionalLight(0xffffff, 1.2)` desde `(0, 8, 4)`.
- Rim: `DirectionalLight(0x8cb8ff, 0.35)` desde `(-4, 2, -5)`.
- Ambient: `AmbientLight(0xffffff, 0.08)`.
- Opcional mouse-point: `PointLight` ligada al cursor con `distance: 3.0, decay: 2.5, intensity: 1.0`. Se activa sólo si su ausencia hace que la mouse-ball se lea muerta.

**Post-procesamiento:** **ninguno**. `usePostFX.js` se elimina del tree. Render directo en el ticker.

**Eventos de telemetría emitidos por el Hero** (sin payload — sólo presencia, contables post-deploy):

| Evento | Target | Cuándo |
|---|---|---|
| `motix:ready` | `canvasEl` | Tras HDR + GLB + Rapier init exitoso; gatilla fade-in del canvas |
| `motix:canvas_timeout` | `canvasEl` | Si `motix:ready` no llega en 2.5s → fallback visual |
| `motix:low_end_fallback` | `canvasEl` | GPU detectada como low-end → MeshPhongMaterial activo |
| `motix:reduced_motion_active` | `canvasEl` (o `document` si no hay canvas) | `prefers-reduced-motion: reduce` detectado al montar |
| `motix:webgl_unavailable` | `document` | `canWebGL: false` → se monta `HeroFallback.vue` en lugar del canvas |

Todos los eventos son `CustomEvent` sin `detail`. Objetivo: medir proporción de visitas afectadas por cada modo degradado, sin exponer datos del usuario. Dev mode adicional: `console.log('[Motix Hero] Low-end device detected, using MeshPhongMaterial')` (y análogos por cada evento) para facilitar debugging local.

---

## 7. Carga, LCP y layout

**El H1 es el LCP element.** No el canvas, no el loader (porque ya no existe), no el fondo.

### 7.1 Secuencia de carga

1. **Paint inicial (SSR/hydration):** H1 + sub + micro-line + CTA + header + marquee footer visibles. Stage con `background: #000` + patrón diagonal `::before` reutilizado. Sin canvas aún.
2. **Post-paint stagger del H1** (opcional por reduced-motion):
   - Desktop: `y: 12px → 0, opacity: 0.5 → 1, stagger 0.008s, duration 0.55s, ease power3.out`. Arranca tras `rAF` doble post-paint.
   - Mobile: `opacity: 0 → 1` global en 300ms.
   - Amplitud intencionalmente sub-perceptual para no mover el LCP element.
3. **Canvas mount lazy**: `requestIdleCallback(() => canvasShouldMount.value = true, { timeout: 2000 })` con fallback `setTimeout(..., 800)` si `requestIdleCallback` no existe (Safari).
4. **Canvas fade-in**: `opacity 0 → 1` de 400ms al disparar evento `motix:ready` desde `useHeroScene` tras HDR + GLB + Rapier init.
5. **Timeout 2.5s**: si `motix:ready` no llega, se muestra `HeroFallback.vue` + `dispatchEvent('motix:canvas_timeout')` (observabilidad post-deploy).

### 7.2 Fallback sin WebGL

- `canWebGL: false` → no se importa Three, no hay canvas, no hay `requestIdleCallback`.
- `HeroFallback.vue`: fondo sobrio (`#000` + patrón diagonal del `::before` del `.hero` reutilizado). Texto completo del Hero (H1, sub, micro-line, CTA, header, marquee) conserva su render normal.
- Prohibido emular el cluster 3D en CSS — mentiroso y costoso.

### 7.3 Tipografía

- PPAcma Book registrada vía `@nuxt/fonts` con `@font-face` + `font-display: swap`. Fallback `system-ui, sans-serif`.
- Jerarquía: H1 `clamp(1.4rem, 2.8vw, 2.6rem)`, sub `1.1-1.3rem`, micro `0.85-0.95rem`, CTA botón `#0a0a0a` / texto `#f0f0f0`.

**Markup literal del H1** (lockeado; cualquier variante debe re-aprobarse):

```html
<h1>La comunicación ya no es solo un mensaje. Es una <span class="hero-accent">experiencia</span>.</h1>
```

CSS mínimo asociado:

```css
.hero-accent {
  color: #1d3cff;
}
```

**Reglas obligatorias:**

- El punto final (`.`) está **fuera** del `<span>`. El énfasis es la palabra, no la frase.
- Sin gradiente, sin `-webkit-background-clip: text`, sin `background-image` sobre el span.
- Sin animación de entrada propia para el span — hereda el stagger general del H1 (el span es parte del mismo flow de chars).
- El split char-by-char (sprint 2.2/2.6) debe respetar el límite del span: los chars de "experiencia" heredan `color: #1d3cff;`, el resto hereda el color por default del H1 (`#0a0a0a`).

---

## 8. prefers-reduced-motion

Cobertura completa. Nada ambiental se mueve.

### 8.1 Settle headless + freeze

- En el `requestIdleCallback` del canvas mount (mismo esquema que modo normal para mantener consistencia):
  - Instanciar Rapier world + bodies como siempre.
  - `idleJitter` y `phaseOffset` **apagados**. `mouseBody` en `y=-999` sin fuerza de repulsión durante el settle.
  - Correr 180 frames de `world.step()` con `dt=1/60` sin render (`gsap.ticker.remove` no está conectado aún, o bien un loop sincrónico pelado). Target: 3s de tiempo simulado para asentar el cluster contra el spring + damping.
  - Tras settle: actualizar matrices de las InstancedMeshes, hacer **1** `renderer.render(scene, camera)`, y **no** conectar el ticker continuo.
- Knob `settleFrames: 180`. Si se siente corto (cluster aún asentándose al freeze), subir a 240. Si se siente largo (init perceptible), bajar o solapar enteramente con el idle window del canvas mount.
- **Seed determinístico:** aplica por §5 (RNG seedeado en todos los modos, seed default `42`). Consecuencia aquí: el cluster post-settle es idéntico entre reloads sin trabajo adicional en este sprint.

### 8.2 Click en reduced-motion

Sin físicas, tween GSAP acotado al body impactado:

- **Color shift**: tween 300ms ease-out. En reduced-motion el color del body impactado se escribe vía `InstancedMesh.setColorAt(instanceId, color)` con `instanceColor` attribute activo sobre el mesh del matIdx actual — permite tween continuo del color sin swap entre meshes y mantiene la regla "afecta sólo al body impactado". Si `instanceColor` no está disponible en el material/Three runtime al sprint 2.7, el path alternativo es fade color de la instancia mediante un mesh auxiliar temporal superpuesto por 300ms — nunca tween del material compartido (prohibido: afectaría a otros bodies).
- **Mini-rotación angular**: tween 400ms ease-out, quaternion tween de ±0.3 rad en Z.
- `gsap.killTweensOf(body.mesh)` antes de cada tween nuevo para evitar stacking que se leería como vibración.

### 8.3 Otros modos

- Marquee footer: ya tiene su media query CSS apagándolo. Se conserva.
- Mouse repulsion: desactivada. Cursor visible (mouse-ball mesh) pero sin fuerza aplicada a los bodies.
- Stagger del H1: desktop y mobile bajan a render directo sin animación de entrada.

---

## 9. Performance budgets

Todos no negociables.

| Métrica | Budget | Verificación |
|---|---|---|
| Lighthouse Performance desktop | ≥90 | Sprint 2.8 |
| Lighthouse Performance mobile | ≥80 | Sprint 2.8 |
| LCP | <2.5s | DevTools Performance panel, element confirmado = H1 |
| CLS | <0.1 | Lighthouse + manual con fonts swap |
| FPS sostenido desktop | ≥55 | Chrome Performance Monitor, 60s de interacción |
| FPS sostenido mobile | ≥30 | Dispositivo físico o emulador 4× CPU |
| Memoria estable tras navegar | Δ ≤ 5MB | Navegar fuera/volver 10 veces, `console.memory` |

HDRI compression a `.ktx2` (esperado -70%, ~400KB) en sprint 2.8 con fallback a HDR original con brotli si KTX2 falla en Safari.

---

## 10. Arquitectura de componentes

Sin cambios estructurales grandes. Refactor in-place sobre la estructura existente.

```
app/
  components/hero/
    HeroSection.vue         ← wrapper, layout, texto, intro GSAP
    HeroCanvas.client.vue   ← canvas + sandbox div, monta useHeroScene
    HeroFallback.vue        ← fallback sin WebGL
    HeroCursor.vue          ← cursor custom mix-blend-difference simplificado
  composables/
    useHeroScene.js         ← renderer + cámara + luces + HDR + ticker
    useInstanceField.js     ← bodies + Rapier + vida individual + click picking
    useThreeUtils.js        ← helpers puros
    useDeviceCapability.js  ← canWebGL + isMobile + isLowEnd + objectCount
  assets/css/main.css       ← reset + tipografía + tokens
public/
  models/big-logo.glb
  hdri/quarry_01_1k.ktx2    ← migrado en 2.8
  font/PPAcma-Book.ttf
```

**`usePostFX.js` se elimina del árbol de imports.**

---

## 11. Plan de sprints Fase 2

Resumen ejecutivo; el plan de ejecución detallado lo produce `writing-plans`.

| Sprint | Goal | DoD principal | Riesgo |
|---|---|---|---|
| 2.1 | Scene skeleton limpia sin postFX | Canvas negro con luces verificable + usePostFX eliminado | HDR 1.48MB pesado (a resolver en 2.8) |
| 2.2 | Lazy mount + H1 es LCP | DevTools marca H1 como LCP element | `requestIdleCallback` en Safari |
| 2.3 | Cluster único + vida individual | Screenshot frame-a-frame sin patrón sincrónico | Calibración subjetiva de rangos |
| 2.4 | Mouse repulsion continua + mouse-ball | Cursor empuja bodies sin flash, retorno 600-900ms | Calibración desktop vs mobile |
| 2.5 | Click per-body con picking Rapier | Click cambia color/torque/impulso sólo al body impactado | **Prerequisito: spike al inicio del sprint con time-box duro de 30 minutos**, antes de tocar picking o coreografía. El spike valida que `instanceColor` + `onBeforeCompile` sobre `MeshStandardMaterial` en Three 0.183 funciona (escribir color per-instance, leerlo en shader, ver cambio aislado en pantalla sin afectar vecinos) con código mínimo. **Resultado manda la técnica de click**: si el spike pasa dentro de los 30 min, `instanceColor` es la técnica default (más limpia, no mueve instancias); si a los 30 min no muestra color visible cambiando en el body target con código mínimo, **pivot inmediato a swap-and-pop** como técnica lockeada — **sin más investigación, sin extender el time-box**. Registrar en NOTES.md el error o comportamiento observado (stack trace, lo que falló) para referencia futura. Continuar el sprint con el fallback. Razón del time-box: los spikes que "casi funcionan" son los más peligrosos — consumen el presupuesto del sprint debugueando un path que tiene fallback viable y lockeado. Este prerequisito también se refleja en el riesgo R5 de §13. |
| 2.6 | Texto + copy lockeado + tipografía PPAcma | Copy literal al brief, LCP confirmado, fuente con font-display: swap | CLS por font swap |
| 2.7 | prefers-reduced-motion completo + settle | Cluster aparece asentado en reduced-motion, sin movimiento ambiental | Path de click en reduced-motion depende del resultado del spike 2.5: si `instanceColor` pasó, usa esa técnica; si no, fallback a mesh auxiliar temporal (ver §8.2). |
| 2.8 | Auditoría performance + compresión HDR | Todos los budgets cumplidos, LCP element = H1 | KTX2 en Safari 16 |

---

## 12. Riesgos residuales (calibración iterativa, no blockers)

| # | Riesgo | Mitigación |
|---|---|---|
| R1 | Feel de vida individual puede salir uniforme o caótico | Calibrar `freqMultiplier` en sprint 2.3. Si uniforme, `0.6-1.5`. Si caótico, `0.8-1.2`. Documentar en NOTES.md. |
| R2 | `pickRadiusMultiplier: 1.0` puede sentirse exigente con silueta estrellada | Sprint 2.5 testeo manual. Subir 1.0 → 1.15 → 1.25. Cap duro 1.4. |
| R3 | `settleFrames: 180` puede quedar corto o largo según CPU | Sprint 2.7 testea en devices lentos. Solapar con idle window si largo; subir a 240 si corto. |
| R4 | KTX2 puede fallar en Safari 16 | Sprint 2.8 valida. Fallback HDR con brotli. |
| R5 | `instanceColor` + `onBeforeCompile` sobre `MeshStandardMaterial` puede ser frágil en Three 0.183 (API interna cambia entre minors) | **Spike time-boxed a 30 minutos duros al inicio del sprint 2.5** (prerequisito antes de tocar picking o click coreografía): escribir `instanceColor` per-instance, leerlo en shader, verificar cambio aislado en pantalla. Si pasa dentro de los 30 min: técnica default. Si a los 30 min no muestra color visible cambiando con código mínimo: pivot inmediato a **swap-and-pop** lockeado — sin extender el time-box, sin más investigación. Registrar en NOTES.md el error o comportamiento observado para referencia futura. Razón del time-box: los spikes que "casi funcionan" son los más peligrosos; consumen presupuesto del sprint con un path que tiene fallback viable. Este spike también define el path de reduced-motion §8.2 (ese path requiere `instanceColor` o fallback a mesh auxiliar). |
| R6 | `requestIdleCallback` falla consistentemente en iOS Safari | Sprint 2.2 valida fallback `setTimeout(800)`. Telemetría `motix:canvas_timeout` mide frecuencia post-deploy. |
| R7 | `@nuxt/fonts` no instalado hoy; `font-family: 'Regular'` actual está roto | Sprint 2.6 instala. Fallback `system-ui` en CSS. |
| R8 | Transición entre secciones (pages/index.vue) rota secciones a ±5° y escala 0.8 | Deuda registrada, fuera de scope Hero. Sprint separado. |
| R9 | Seed `42` default puede asentar el cluster en una forma particularmente mala (una instancia atrapada en borde, distribución poco estética) | Cambiar seed si el asentamiento por default se ve feo. Criterio: probar 3-5 seeds distintos en sprint 2.3 y elegir el que se vea mejor. Seed elegido registrado en NOTES.md. Regla: una vez elegido, NO cambiarlo sin revalidar QA visual (afecta reducción-motion también). |
| R10 | Si proporción low-end es alta (telemetría `motix:low_end_fallback`), criterio visual de facto es Phong | Medir post-deploy. Si >20%, sprint aparte para rebalancear iluminación y materiales para Phong. |

---

## 13. Anti-patrones lockeados (reversibles sólo con justificación explícita)

- Bloom, aberración cromática, vignette, grano → NO.
- Emissive en cualquier mesh del hero → NO.
- `clearcoat > 0` → NO.
- 2 clusters → NO.
- Swap global de paleta al click → NO.
- Drag/agarre de un isotipo → NO.
- `enabledRotations(false, false, Z)` (lock 2D rotación) → NO.
- Loader 0-88% visible → NO.
- Gradiente o text-fill linear/radial sobre cualquier fragmento del H1 (incluido `<span class="hero-accent">`) → NO.
- Stagger con `yPercent: 110` → NO (rompería LCP).
- Safety-net 4s → NO.
- Placeholder-skeleton CSS emulando el cluster → NO.
- Ripple en HeroCursor al click → NO.
- `usePostFX.js` en el árbol de imports → NO.
- `Math.random()` durante el spawn (viola §5 RNG lockeado: el spawn DEBE usar `mulberry32` seedeado) → NO.
- Tween del color del material compartido en reduced-motion (afectaría a otros bodies) → NO.
- Payload con datos del usuario en los 5 eventos de telemetría § 6 → NO (sin `detail`).

---

## 14. Fuera de scope de esta spec

- Transición entre secciones (scale/rotate en scroll de `pages/index.vue`).
- Secciones posteriores al Hero (MOTIX ES, CÓMO TRABAJAMOS, PROYECTOS, QUIÉNES SOMOS, CONTACTO).
- Páginas internas.
- Sistema de diseño completo (sólo se lockea la porción que toca el Hero: paleta, tipografía, scale tipográfico, cursor custom).
- Analytics full (sólo se dejan 5 eventos puntuales listados en §6: `motix:ready`, `motix:canvas_timeout`, `motix:low_end_fallback`, `motix:reduced_motion_active`, `motix:webgl_unavailable`).

---

## 15. Definition of Done — Hero completo

Los 7 criterios siguientes deben estar todos cumplidos para considerar la Fase 2 cerrada. Ningún subset de 6/7 cuenta como done.

1. **Todos los sprints 2.1–2.8 ejecutados** con sus DoD individuales cumplidos (ver tabla §11).
2. **Performance budgets cumplidos** en producción (no sólo local): Lighthouse desktop ≥90 y mobile ≥80, LCP <2.5s, CLS <0.1, FPS ≥55 desktop / ≥30 mobile sostenidos en 60s de interacción. Reporte adjuntado a NOTES.md.
3. **LCP element confirmado visualmente como el H1** en Chrome DevTools Performance panel, no el canvas ni el loader (que ya no existe). Si Chrome reporta otro elemento, bloquea DoD.
4. **Criterio visual Motix** validado con una pasada del spec §1 + §13: si algún anti-patrón lockeado reapareció (bloom, emissive, clearcoat, ripple, etc.), bloquea DoD hasta reversión. Este check es humano, no automatizable.
5. **Reduced-motion funciona fin-a-fin** en DevTools Sensors → `prefers-reduced-motion: reduce`: cluster aparece ya asentado, sin movimiento ambiental, click responde con tween 300/400ms sin stacking, marquee pausado.
6. **Fallbacks validados**: (a) sin WebGL → `HeroFallback.vue` muestra el texto completo del Hero sobre fondo sobrio, (b) low-end GPU → Phong aplicado y evento `motix:low_end_fallback` emitido, (c) canvas timeout >2.5s → fallback visual + evento `motix:canvas_timeout`.
7. **Sign-off explícito del usuario (Lio) en conversación con Claude**, después de revisar el Hero desplegado en un entorno staging o preview. No basta con CI verde ni tests pasando. La aprobación es conversacional y se registra como entrada final en NOTES.md con fecha.

---

## 16. Definición de listo para pasar a `writing-plans`

Este documento es aprobado por el usuario (Lio). Una vez aprobado:

1. Invocar skill `superpowers:writing-plans` para producir el plan de ejecución detallado de cada sprint.
2. Comenzar Sprint 2.1 sólo cuando el plan de ejecución esté en su lugar.
3. No saltear pasos: design doc → OK usuario → plan ejecución → sprint 2.1.
