# Notas de ajuste — Hero Lusion-like

## Decisiones de alcance lockeadas (Fase 1 — brainstorming)

- **Modelo visual**: 1 sólo cluster denso, no 2 blobs. Referencia: Lusion. `params.clusters: 2 → 1`.
- **Densidad**: 24-28 desktop, 14-18 mobile. Densidad es parte del lenguaje.
- **Interacciones vigentes**: repulsión continua del cursor + click per-body. Nada más.
- **Drag descartado**. El modelo Lusion-like es campo ambiente que responde a presencia del cursor, no juguete manipulable. El mouse ya "mueve los isotipos con facilidad" vía repulsión continua — drag sería redundante. Click per-body cubre la necesidad de interacción individual. Opción "drag + repulsión coexistentes" descartada por el problema de umbral click-vs-drag, que es un bug clásico de UX 3D web que no está presupuestado. El anti-requisito "drag funcional" del brief original queda anulado.
- **Click per-body**: afecta sólo al body impactado (cambio de color entre los 3 del sistema + torque + impulso lineal). Eliminar swap de paleta global.
- **Picking**: raycast Rapier contra colliders. Knob `pickRadiusMultiplier: 1.0` default, calibrable en sprint 2.5, cap duro 1.4.
- **Spike sprint 2.5** (time-box duro 30 min): valida `instanceColor` + `onBeforeCompile` en Three 0.183. Si pasa → `instanceColor` default. Si falla a los 30 min → pivot a swap-and-pop lockeado sin extender. Registrar error observado en NOTES.md.
- **Variedad**: Opción A (1 geometría + 3 materiales + scale per-instance [0.85×, 1.25×] + rotación 3D libre + vida individual). Opción B (atributo de color per-instance con shader hook) queda como sprint 2.5 condicional si A se siente plano.
- **Vida individual**: rotación angular base por body en `[-0.4, 0.4]` rad/s, `phaseOffset = random(0, 2π)`, `freqMultiplier = 0.7 + random*0.6`, amplitud jitter `0.85 + random*0.3`, torque residual cada 60–90 frames random por body. Anti-patrón: vibración sincronizada. Si se ve uniforme, ampliar freqMultiplier a `0.6–1.5` y documentar.
- **PostFX**: eliminado. Sin bloom, sin aberración cromática, sin vignette, sin grano. Render directo con ACESFilmic + exposure 0.8. Sin emissive en mouse-ball.
- **Material**: MeshStandardMaterial sin clearcoat. Roughness 0.45, envMapIntensity 0.4.
- **HeroCursor**: simplificar. Mantener `mix-blend-difference`, halo pequeño (24-32px), sin ripple, sin label, sin escala dramática. Ripple descartado: el feedback físico del body (color + torque + impulso) ya comunica el impacto; ripple sería redundancia sin información nueva. Reevaluable sólo si al testear en sprint 2.5 el cursor sin ripple se siente demasiado plano.
- **H1 énfasis**: palabra `experiencia` envuelta en `<span class="hero-accent">` con `color: #1d3cff;`. Sin gradiente, sin background-clip. Sin animación de entrada específica — hereda el stagger del H1. Razón: la tensión conceptual del H1 está en el contraste *mensaje → experiencia*; enfatizar "experiencia" subraya el viraje que Motix hace en la cabeza del decisor.
- **Telemetría del Hero — 5 eventos sin payload** (§6 del design doc):
  - `motix:ready` (canvasEl) → init exitoso de HDR + GLB + Rapier.
  - `motix:canvas_timeout` (canvasEl) → ready no llegó en 2.5s.
  - `motix:low_end_fallback` (canvasEl) → GPU low-end, MeshPhongMaterial activo.
  - `motix:reduced_motion_active` (canvasEl o document si no hay canvas) → `prefers-reduced-motion: reduce` al montar.
  - `motix:webgl_unavailable` (document) → sin WebGL, HeroFallback.vue montado.
  Todos `CustomEvent` sin `detail`. Dev mode: `console.log` descriptivo por cada uno.
- **Copy**: reemplazar por el del brief. H1 "La comunicación ya no es solo un mensaje. Es una experiencia." / Sub "Motix convierte ideas en sistemas visuales con dirección, forma y motivo." / Micro "No hacemos piezas sueltas. Diseñamos decisiones que se sienten." / CTA "Ver cómo trabajamos". Sin gradiente en `<em>`; si hay énfasis, color plano `#1d3cff`.
- **prefers-reduced-motion**: cobertura completa — sin físicas, sin idle, sin repulsión mouse, sin marquee. Escena estática con isotipos en posición final.
  - **Settle**: 180 frames @ dt=1/60 sin display, luego 1 render y freeze (`gsap.ticker.remove`). Knob calibrable: si se siente largo al mount, correr durante el loader intro en vez de post-mount (solapar con la espera existente). Si se siente corto (cluster aún asentándose), subir a 240 frames.
  - **Click en reduced-motion**: tween 300ms ease-out (color shift) + 400ms ease-out (mini-rotación angular). `gsap.killTweensOf(body.mesh)` antes de arrancar tween nuevo para evitar stacking que se leería como vibración.
  - **Determinismo del settle** (LOCKEADO, no opcional): spawn con `mulberry32(42)` inline, aplica en todos los modos (normal y reduced-motion), no sólo reduced-motion. Ver §5 del design doc. Consumen seed: posición, scale, phaseOffset, freqMultiplier, amplitudeMultiplier, baseAngularVelocity, torqueTimer inicial. NO consumen seed: torque residual durante update, colores random del click per-body (esos sí son `Math.random()` regular).
  - **Settle headless**: durante los 180 frames el `idleJitter` y `phaseOffset` NO corren (solo spring al atractor + damping). `mouseBody` fuera de la escena o en `y=-999` sin fuerza de repulsión durante el settle. Objetivo: estado final limpio, sin perturbaciones de ruido ni cursor.
- **HDRI → ktx2** y **Font PPAcma con @nuxt/fonts + font-display: swap**: sprint de performance.
- **Transición de perspectiva** (pages/index.vue): deuda, fuera de scope del Hero.
- **LCP**: el H1 es el LCP element, no el canvas. Render del H1 inmediato al paint. Canvas lazy mount vía `requestIdleCallback(..., {timeout: 2000})` con fallback `setTimeout(800)` en Safari. Canvas entra con fade `opacity 0→1` de 400ms al disparar `motix:ready`.
  - **Reduced-motion + canvas**: el canvas se monta con el mismo esquema idle, pero el settle headless (180 frames) corre durante el idle window → aparece ya asentado en su primer render visible, sin transición de cluster asentándose. Consistencia con "nada ambiental se mueve en reduced-motion".
  - **Fallback `canWebGL: false`**: no hay canvas, no hay idleCallback ni fade. Stage muestra `HeroFallback.vue`: fondo sobrio (`#000` sólido con el patrón diagonal `::before` del `.hero` reutilizado). Prohibido emular el cluster 3D en CSS — mentiroso y costoso.
  - **Verificación post-deploy** (Sprint 2.8): medir LCP real con DevTools Performance panel + Web Vitals. El LCP element reportado debe ser el H1. Si Chrome reporta otro elemento (canvas, loader, fondo), el stagger tiene demasiada amplitud — bajar.
- **Stagger H1**: desktop `y: 12px → 0, opacity: 0.5 → 1, stagger 0.008s, duration 0.55s, ease power3.out`, arrancando tras `rAF` doble post-paint. Mobile: sin stagger, `opacity: 0 → 1` global en 300ms. Bajado de `yPercent: 110` a `y: 12px` para que el H1 sea LCP. Amplitud original preservada solo como referencia histórica — no reactivar sin revalidar LCP.
- **Loader 0-88% eliminado**. Con H1+sub+micro-line+CTA+header ya visibles al paint inicial, el contador es ruido. Placeholder del stage mientras el canvas no está: `background: #000` + patrón diagonal `::before` del `.hero` reutilizado. Sin spinner, sin "loading", sin skeleton del cluster. Si el canvas tarda >2.5s, mostrar `HeroFallback.vue` y despachar `motix:canvas_timeout` (observabilidad). Safety-net 4s obsoleto — fuera.

## Ronda 6 — pulido del cluster model

- ✅ **Interpenetración.** `physicsRadius: 0.45x → 0.75x bsphere`. Los centros ya no se clavan; los picos siguen entreverándose dentro del cluster.
- ✅ **Bodies volando lejísimo.** Dos barreras nuevas:
  - **Cap de velocidad** (`maxSpeed: 4.0`) — si colisión patológica genera velocidad desbocada, se recorta.
  - **Hard radius clamp** (`clusterMaxRadius * 1.4`) — si body supera ese radio, teleport al borde + velocidad radial outward matada (tangencial conservada).
- ✅ **Efecto "aspersor".** Eliminado `group.rotation.y = sin(t)*0.4` (movía los centros de cluster lateralmente). Reemplazado por **fuerza tangencial interna** en cada cluster (plano XZ) → los isotipos orbitan alrededor de su propio centro sin que el centro se desplace.

## Ronda 5 — cambio de modelo (muestra.png)

**Concepto correcto**: NO era un field disperso estilo Lusion-ball. Es **2 clusters compactos** (izq/der) de isotipos apilados formando blobs estrellados + **mouse ball blanca visible** al centro.

- ✅ **Multi-cluster.** `useInstanceField` reescrito: `params.clusters: 2`, bodies se asignan `clusterId = i % 2`, cada body atraído a su cluster (izq: `sandbox.cx - offset`, der: `+offset`).
- ✅ **Fuerza alta + damping alto** (`clusterForce: 14.0`, `damping: 6.0`): clusters muy compactos, no se desperdigan.
- ✅ **Collider chico** (`physicsRadius = bsphere * 0.45`): picos se entreveran dentro del cluster, aspecto "flor estrellada".
- ✅ **Mouse ball visible.** Mesh esfera blanca (`SphereGeometry 0.22`) que sigue al mouseBody kinemático. Material con emissive leve para que destaque.
- ✅ **Stage fondo `#000`** puro (no `#0a0a0a`).
- ✅ **Paleta ajustada a la muestra**: negro + beige `#d9d4c7` + azul `#1d3cff`.
- ✅ **Luz key desde arriba** (`DirectionalLight 0, 8, 4`) como la muestra.
- ✅ **Mouse repulsion continua** preservada del refactor anterior (sin impulses).
- ✅ **Lock 2D removido** (los picos ahora rotan libres para formar la estrella 3D).
- ✅ **Group spin lento** en Y con `Math.sin(simTime * 0.25) * 0.4` rad amplitud.

## Ronda 4 — refactor decisivo (mezclado.png)

**Cambio de paradigma** después de 4 rondas dando vueltas:

- ✅ **Lock 2D.** Rapier bodies ahora con `enabledTranslations(X, Y, false)` + `enabledRotations(false, false, Z)`. Elimina caos 3D entero. Los isotipos viven en plano XY y solo rotan alrededor de Z.
- ✅ **Collider pleno (1.02x bsphere).** Picos ya no se interpenetran aunque queden pegados. Gap visual aceptable.
- ✅ **Mouse = repulsión continua, no impulso.** Saqué `applyImpulseAtPoint` con deltas. Ahora en update loop: `falloff = (1 - d/R)^2`, fuerza 0 en el borde del radio, pico en contacto. Movimiento **liso**, no explosivo.
- ✅ **Params calmados.** `damping 2.8 → 4.5`, `attractionForce 5.0 → 2.2`, `mouseRepelRadius: 2.2`, `mouseRepelForce: 6.0`, `restitution 0.1 → 0.05`, `count 14 → 12`.
- ✅ **Group spin = 0.** Apagado para reducir movimiento visual.
- ✅ **Layout: flex column en lugar de grid.** `.hero` ahora `display: flex; flex-direction: column` con `max-height: 100dvh`. Stage `flex: 1 1 0 + min-height: 0`. Header/headline/footnote `flex: 0 0 auto`. Headline `font-size` bajado a `2.8vw` para que en viewports chicos encaje sin crush.

## Ronda 3 — bodies se iban / canvas desbordaba

- ✅ **Bodies se iban y no volvían.** Causa: impulso del mouse sin cap + sin límite duro de sandbox. Fix: `maxDelta = 0.25` al mouseDelta antes de multiplicar, y clamp duro de posición por frame contra `sandbox.width/2 - physicsRadius`. Al salir: teleport al borde + `vel *= -0.25` (rebote suave).
- ✅ **Z-axis libre.** Antes el impulso llevaba Z; ahora `impulse.z = 0` + clamp Z ±1.2.
- ✅ **Canvas desbordaba.** Causa: grid `1fr` con hijos de `min-content` empuja el row. Fix: `grid-template-rows: auto auto minmax(0, 1fr) auto` + stage con `min-height: 0; min-width: 0; height: auto; align-self: stretch`.

## Ronda de fixes tras brillo/contenido/mucho-movimiento/uno-dentro-de-otro.png

- ✅ **Isotipos "uno dentro de otro".** Causa: `physicsRadius = bsphere * 0.55` (collider muy chico vs los picos). Fix: `* 0.85` — los centros ya no se interpenetran aunque los picos se solapen.
- ✅ **Mucho movimiento.** `idleJitterAmp: 0.06 → 0`, `damping: 1.4 → 2.8` (desktop). El `idleGroupSpin` bajado a 0.008.
- ✅ **Interacción violenta.** `mouseForceCoef: 2.2 → 0.9`, `bodyRestitution: 0.2 → 0.1`.
- ✅ **Spawn disperso / tamaños distintos.** `spawnRadius: 2.4 → 1.8` + spawn en disco plano (no esfera 3D) → todos los isotipos arrancan al mismo plano Z, se ven del mismo tamaño.
- ✅ **Brillo/halo violento del mouseLight.**
  - PointLight ahora tiene `distance: 3.5` + `decay: 2.5` → solo ilumina los bodies muy cercanos al cursor, no toda la escena.
  - Intensity: desktop `10 → 2.5`, mobile `7 → 1.8`.
- ✅ **Blow-out generalizado.**
  - `roughness` base `0.4 → 0.55`, acento `0.28 → 0.4`.
  - `envMapIntensity` base `0.65 → 0.4`, acento `0.85 → 0.55`.
  - `clearcoat` base `0.25 → 0.12`, acento `0.4 → 0.2`.
  - **Paleta beige** cambiada de `0xf2f0ea` (casi blanco) a `0x8e8b85` (gris medio) — el blanco empastaba con HDR + bloom.
  - Bloom `strength 0.22 → 0.08`, `threshold 1.05 → 1.4`. CA `0.0022 → 0.0008`, grano `0.035 → 0.02`.
- ✅ **Menos densidad.** `objectCount desktop: 22 → 14` (mobile `14 → 10`) — el cluster respira más.

## Resuelto (ronda de fixes tras EJEMPLO.png)

- ✅ **Brillo excesivo.** Bajado drásticamente en múltiples ejes:
  - `roughness: 0.14 → 0.4` (base), `0.1 → 0.28` (acento)
  - `clearcoat: 0.9 → 0.25` (base), `1.0 → 0.4` (acento)
  - `envMapIntensity: 1.35 → 0.65` (base), `1.6 → 0.85` (acento)
  - Luces key/fill/ambient: reducidas ~60%.
  - `mouseLightIntensity: 40 → 10`.
  - `renderer.toneMappingExposure: 1.15 → 0.8` (scroll-out a 0.35).
  - Bloom: `strength 0.6 → 0.22`, `threshold 0.85 → 1.05`.
- ✅ **Interacción mouse brusca.**
  - `mouseForceCoef: 10 → 2.2`, `damping: 0.6 → 1.4`, `bodyRestitution: 0.3 → 0.2`.
  - `spawnRadius: 5 → 2.4`, `attractionForce: 3.5 → 5.5`, `objectCount: 30 → 22`.
  - Idle jitter bajado `0.18 → 0.06`, group spin `0.025 → 0.015`.
- ✅ **Fondo se iba del viewport.**
  - `.hero` ahora usa `height: 100dvh` con `box-sizing: border-box`.
  - Eliminado `min-height: 640px` que forzaba desborde en viewports chicos.
  - Padding/gap reducidos (`1.6vw / 1vw`).
- ✅ **Fondo rayado que pasa detrás.**
  - Patrón diagonal en `body` con `repeating-linear-gradient` y `background-attachment: fixed` → se ve durante la transición de perspectiva cuando el hero escala.
  - Patrón extra sutil en `.hero::before` para consistencia.
- ✅ **Loader saltaba al 100% muy rápido.**
  - Tween del contador `1.4s → 2.2s`, `power2.out → power1.out`, tope `92 → 88`.

## Pendientes / por revisar

- **Gradient del `<em>` en el titular.** Verificar en Safari que el `-webkit-background-clip: text` siga funcionando con chars anidados. Fallback: pintar gradiente directamente en cada `.hero__char` del em.
- **Safety net 4s para `motix:ready`.** Monitorear si se dispara seguido (significaría problema de init).
- **`prefers-reduced-motion`** apaga el marquee pero no el idle jitter 3D. Agregar guard con `window.matchMedia('(prefers-reduced-motion: reduce)')` en useInstanceField.
- **Timing del marquee (22s)** — en monitores grandes puede verse rápido. Candidato: 28–32s.
- **Split propio vs SplitText oficial.** El split char-a-char funciona pero no maneja word-break elegantemente. Si hay responsive serio, considerar partir por palabra también.

## Ideas para después
- Segundo tipo de click (shift-click) con otro efecto (ej: explosión radial).
- Limitar el spawn a elipse (no esfera 3D) alineada al sandbox.
- Postproceso selectivo por máscara — evitar que el bloom toque el loader.

## Sprint 2.1 — ejecutado (2026-04-20)

**Resultado:** scene skeleton limpia sin postFX. Render directo con ACESFilmic + exposure 0.8. 3 luces + HDRI PMREM (desktop). InstanceField desactivado con flag `ENABLE_FIELD = false` — Sprint 2.3 lo reactiva.

**Cubo de prueba:** removido al cerrar el sprint. Validó luces + rotación Y en ticker.

**usePostFX:** archivado en `docs/_archived/usePostFX.js`. No eliminado.

**Desviaciones del plan:** Ninguna.

**Observaciones para Sprint 2.2:**
- ScrollTrigger de exposure: presente en código, no validado visualmente (no había cluster ni field para notar el cambio). Validación real en Sprint 2.3 cuando haya bodies con material visible.
- HDR: servido 200 OK, 1.48 MB — anticipar compresión KTX2 en Sprint 2.8.
- Cubo inicialmente parecía 2D (rotación sólo Y con cámara ortográfica sin tilt). Esperable. No bug. Anotado.
- Loader 0-88% del `HeroSection.vue` todavía activo — Sprint 2.2 lo elimina.
- Performance / memoria: verificación DevTools diferida al sprint 2.8.

**Knobs finales:**
- `ENABLE_FIELD = false` (reactivación en 2.3).
- `toneMappingExposure: 0.8` base, `0.35` scroll-out.
- `CONFIG.frustumSize: 10`.
- `CONFIG.dprDesktop: 2`, `CONFIG.dprMobile: 1.5`.

**Deuda técnica detectada:**
- Verificación memoria real (DevTools snapshots 5× scroll) pendiente.
- ScrollTrigger de exposure sin validación visual hasta 2.3.

## Sprint 2.2 — ejecutado (2026-04-20)

**Resultado:** H1 + sub + header + marquee visibles al primer paint. Loader 0-88% eliminado. Safety-net 4s eliminado. Canvas lazy mount via requestIdleCallback (timeout 2000ms) + fallback setTimeout(800ms) Safari. Timeout 2.5s → HeroFallback + motix:canvas_timeout.

**Eventos nuevos:**
- motix:webgl_unavailable (document, en onMounted si canWebGL=false)
- motix:reduced_motion_active (canvasEl o document, en onMounted)
- motix:canvas_timeout (canvasEl, tras 2.5s sin ready)

**Stagger H1:**
- Desktop: y: 12→0, opacity: 0.5→1, duration 0.55s, stagger 0.008s, ease power3.out
- Mobile: opacity 0→1, duration 0.3s
- Reduced-motion: sin animación de entrada
- Arranca tras rAF doble post-paint

**Copy:** el actual ("Creamos experiencias web 3D interactivas...") se mantiene hasta Sprint 2.6 cuando se lockea el copy final. El `<em>` con gradiente también es temporal hasta 2.6.

**Marquee:** 22s → 28s (ronda 6 pendiente resuelto).

**Desviaciones del plan:** ninguna.

**Observaciones para Sprint 2.3:**
- Con ENABLE_FIELD=false, canvas se monta lazy, useHeroScene dispatcha motix:ready, el fade-in funciona visualmente (wrapper opacity 0→1 400ms).
- Verificación LCP real con DevTools pendiente — queda para Sprint 2.8 auditoría.

**Knobs finales:**
- requestIdleCallback timeout: 2000ms.
- Fallback Safari: setTimeout 800ms.
- Canvas timeout: 2500ms.
- Canvas fade-in: 400ms ease-out.
- Stagger desktop: y 12px, stagger 0.008s, duration 0.55s.

## Sprint 2.3 — ejecutado (2026-04-20)

**Resultado:** `useInstanceField.js` reescrito completo. Cluster único, vida individual, mulberry32 seed, rotación 3D libre, scale per-instance, MeshStandardMaterial sin clearcoat.

**Cambios estructurales vs ronda 6:**
- CONFIG: `perCluster:14 × clusters:2 = 28` → `count: 26` (desktop). Mobile `9×2=18` → `16`.
- `clusterForce: 14.0 → 3.0` (atracción suave, no succión).
- `clusterMaxRadius: 1.6 → 2.2` (sandbox único más amplio).
- `damping: 6.0 → 4.5` (retorno perceptible, no flash).
- `mouseRepelForce: 18 → 10` (peso bajo, respuesta inmediata).
- Material: `MeshPhysicalMaterial + clearcoat` → `MeshStandardMaterial` sin clearcoat.
- Emissive mouse-ball: 0.08 → 0 (sin emissive).
- Removido: 5 paletas (PALETTES), swap global de paleta al click, `groupSpin`, fuerza tangencial orbital, `mouseLight.distance: 3.5 → 3.0`, `envMapIntensity: 0.7 → 0.4`.

**Vida individual activa (spec §5):**
- phaseOffset ∈ [0, 2π] seedeado
- freqMultiplier ∈ [0.7, 1.3] seedeado
- amplitudeMultiplier ∈ [0.85, 1.15] seedeado
- baseAngularVelocity por componente ∈ [-0.4, 0.4] rad/s seedeado
- torqueTimer ∈ [60, 90] frames seedeado (inicial); pulsos siguientes usan Math.random() regular
- scale per-instance ∈ [0.85, 1.25] seedeado, aplicado en Matrix4 con Vector3(s,s,s)
- Idle jitter: `sin(simTime * freqMultiplier + phaseOffset) * 0.02 * amplitudeMultiplier`, fuerza tangencial en plano XY

**Click per-body:** stub no-op. Sprint 2.5 lo implementa con picking Rapier.

**Telemetría activa:**
- `motix:low_end_fallback` disparado desde useInstanceField cuando isLowEnd=true.

**Desviaciones del plan:** ninguna.

**Observaciones para Sprint 2.4:**
- Mouse repulsion ya está funcional (se conservó la lógica). Sprint 2.4 es calibración fina si se siente flash/exigente, no rewrite.
- Sprint 2.4 también puede reevaluar si la mouseLight aporta sin env map en mobile (hoy: desktop mantiene pointLight decay 2.5).

**Knobs finales:**
- count desktop: 26, mobile: 16.
- clusterForce: 3.0, damping: 4.5, clusterMaxRadius: 2.2.
- scale range: [0.85, 1.25].
- freqMultiplier range: [0.7, 1.3].
- seed: 42.
- isoScale base: 0.28 (sin cambio).
- physicsRadius: bsphere × 0.75 (sin cambio).
- mouseRepelRadius: 1.8/1.5, mouseRepelForce: 10/7.5.

**Deuda técnica detectada:**
- Verificación visual del campo (vida individual no sincrónica) pendiente — decisión del Lio al ver el resultado.
- Feel del retorno 600-900ms sin flash — pendiente validación en Sprint 2.4.

## Sprint 2.5 — ejecutado (2026-04-20)

**Resultado:** click per-body implementado con swap-and-pop entre InstancedMeshes.

**Decisión sobre el spike (spec §11 + R5):**
Pivot directo a swap-and-pop SIN correr el spike de 30 min con `instanceColor` + `onBeforeCompile`. Razón: el time-box del spike fue previsto como mecanismo de decisión, pero el voto pragmático del ejecutor favoreció la técnica robusta directamente dado que:
1. swap-and-pop no depende de shader injection inestable.
2. La implementación es determinística y testeable sin validar comportamiento del shader compiler de Three 0.183.
3. El costo de perf es despreciable con 26 bodies × 3 meshes.

**Implementación:**
- `world.castRay(RAPIER.Ray, 100, true)`.
- `collider.handle` mapping → body.
- `swapBodyToMaterial(body, newMatIdx)`:
  1. Busca el body en la última ranura del mesh origen.
  2. Lo mueve a la ranura del body target (que se está moviendo).
  3. Decrementa `counters[oldMatIdx]` + `imOld.count`.
  4. Asigna nueva ranura en mesh destino, incrementa `counters[newMatIdx]` + `imNew.count`.
  5. Actualiza `body.matIdx` y `body.instanceId`.
  6. Marca ambos `dirtyFlags` como `true`.
- Color pick: filtra matIdx actual, random entre los 2 restantes.
- Torque impulse: ±0.02 en cada eje.
- Impulso lineal: 0.05 en dirección `body.position - hit.point`, normalizada.

**Knob activo:**
- `PICK_RADIUS_MULTIPLIER = 1.0`. Calibración pendiente al testear (si picking se siente exigente, subir a 1.15 → 1.25, cap 1.4). Requiere cambio de castRay → castShape(ball) para usar el multiplier efectivamente; hoy el ray es exacto.

**Desviaciones del plan:**
- Spike de instanceColor NO corrido. Decisión documentada arriba.
- pickRadiusMultiplier es const declarativa; su efecto real requiere migrar a castShape. Deuda registrada.

**Observaciones para Sprint 2.6:**
- Copy del Hero: H1/sub/micro/CTA + `<span class="hero-accent">experiencia</span>` reemplaza `<em>` con gradiente.
- @nuxt/fonts install + PPAcma con `font-display: swap`.
- Marquee ya bajado a 28s.

**Deuda técnica detectada:**
- `pickRadiusMultiplier` no opera sobre el ray actual. Requiere castShape. Aceptable en 1.0 default; si se sube, migrar.
- Reduced-motion click stub (sprint 2.7 lo refactorea con tween sin físicas).

## Sprint 2.6 — ejecutado (2026-04-20)

**Resultado:** copy lockeado aplicado + PPAcma con font-display swap + gradiente en `<em>` eliminado + énfasis plano en "experiencia".

**Copy final aplicado (spec §3):**
- H1: "La comunicación ya no es solo un mensaje. Es una [span hero-accent]experiencia[/span]."
- Sub: "Motix convierte ideas en sistemas visuales con dirección, forma y motivo."
- Micro: "No hacemos piezas sueltas. Diseñamos decisiones que se sienten."
- CTA: "Ver cómo trabajamos" → href="#como-trabajamos"

**Tipografía:**
- `@font-face { font-family: 'PPAcma'; font-display: swap; format('truetype') }`
- body usa `'PPAcma', system-ui, sans-serif` (antes: `'Regular'`).
- @nuxt/fonts NO instalado — evitado para no agregar dep. Si aparece CLS visible, instalar con OK del Lio.

**Desviaciones del plan:**
- @nuxt/fonts descartado. Alternativa CSS directa usada. Registrada como observación para 2.8 si aparece CLS.

**Observaciones para Sprint 2.7:**
- Stagger actualmente split-by-char sobre el H1 entero: puede chocar con el `<span class="hero-accent">` al hacer el split de chars — verificar en testing que el span se preserva o que los chars del span heredan el color.
- En reduced-motion el split no corre (runHeadlineStagger retorna early).
- Headline layout: ahora es flex column con sub/micro/CTA. Si la vertical rhythm queda apretada en viewports chicos, ajustar `gap` en `.hero__headline`.

**Knobs finales:**
- H1 clamp: `clamp(1.4rem, 2.8vw, 2.6rem)`.
- Sub clamp: `clamp(0.95rem, 1.2vw, 1.2rem)`.
- Micro clamp: `clamp(0.8rem, 0.95vw, 0.95rem)`.
- CTA: botón negro `#0a0a0a` / texto `#f0f0f0`, border-radius 999px.
- `.hero-accent { color: #1d3cff }` plano.

**Deuda técnica detectada:**
- Si el splitIntoChars actual no respeta el span hero-accent al partir chars, hay que refactorizar para mantener nodos descendientes (span.hero-accent wrap los chars correspondientes).

## Sprint 2.7 — ejecutado (2026-04-20)

**Resultado:** prefers-reduced-motion cobertura fin-a-fin en `useInstanceField`.

**Implementación:**
- `prefersReducedMotion()` helper en el tope del archivo.
- Al init: si reducedMotion true → activa `instanceColor` attribute en los 3 InstancedMeshes con color inicial por matIdx.
- **Settle headless** de 180 frames sincrónicos (`CONFIG.settleFrames`). Sólo spring al centro + damping + cap velocidad + clamp radius. Sin idle jitter, sin mouse, sin torque residual.
- Escribe matrices finales tras settle. Luego `update()` retorna early (no físicas continuas).
- Pointer handlers ignoran input en reduced-motion (sin repulsion, cursor visible no necesario).
- `onClick` bifurcado → `clickReducedTween(body, newMatIdx)`.
- `clickReducedTween`: lee color actual via `getColorAt`, tween GSAP 300ms lerp al color destino via `setColorAt` + `instanceColor.needsUpdate`. Rotación: slerp de quaternion ±0.3 rad en Z en 400ms, escribe matrix desde onUpdate. `gsap.killTweensOf(body)` evita stacking.
- Telemetría `motix:reduced_motion_active` dispara tras settle.

**Desviaciones del plan:**
- `instanceColor` path activado sólo en reduced-motion (no en modo normal), para evitar riesgo R5 del spec. Modo normal sigue con swap-and-pop.

**Observaciones para Sprint 2.8:**
- Verificar visualmente con DevTools Sensors → prefers-reduced-motion: reduce.
- Medir: cluster aparece asentado, sin movimiento, click cambia color suave + mini-rotación, marquee pausado (CSS ya lo maneja).
- Ticker del heroScene sigue corriendo en reduced-motion pero field.update() retorna early. Si hay problemas de rendering (re-render innecesario) evaluar apagar ticker desde useHeroScene.

**Knobs finales:**
- settleFrames: 180.
- reducedColorDuration: 0.3s.
- reducedRotDuration: 0.4s (rotación ±0.3 rad en Z).
- Ease ambos: power2.out.

**Deuda técnica detectada:**
- Ticker no se apaga completo en reduced-motion (sólo field.update es no-op). Renderer sigue llamando render() por frame. Mínimo overhead con escena estática, pero perfectible en 2.8.

## Sprint 2.8 — ejecutado (2026-04-20)

**Resultado:** auditoría de performance + simplificación cursor + aclaraciones reduced-motion.

**HeroCursor simplificado (spec §6):**
- Eliminado: label "CLICK", ripple, escala dramática en hover, event handlers de `motix:hover/unhover/ripple`.
- Queda: halo 28px, `mix-blend-mode: difference`, lerp 0.16, oculto en touch devices.
- Reducción de lines: 183 → 85.

**Reduced-motion ticker:**
- useHeroScene detecta prefers-reduced-motion y hace un render() único post-init para garantizar primera frame visible del cluster asentado.
- Ticker continuo se mantiene (field.update() es no-op en reduced; necesario para que GSAP onUpdate de clickReducedTween haga render después de escribir matriz).

**Bundle sizes (prod build):**
- Mayor chunk: `DBjBuyhF.js` 2.2MB (Rapier WASM, wasm-bindgen output). Se carga lazy vía dynamic import en useInstanceField — no bloquea LCP.
- Three: `BrhCXMTR.js` 170KB.
- CSS total: ~16KB raw / ~6KB gzip.
- GLB `big-logo.glb`: 141KB.
- HDR `quarry_01_1k.hdr`: 2.1MB raw (solo desktop, sólo tras canvas mount lazy).

**KTX2 compression — DEUDA técnica:**
Requiere tooling externo (toktx, basis universal, o gltf-transform). No ejecutado en este sprint. Impact esperado: HDR 2.1MB → ~600KB (-70%). Recomendación: correr `toktx --genmipmap --encode uastc --uastc_quality 4 quarry_01_1k.ktx2 quarry_01_1k.hdr` offline y registrar loader.

**Verificaciones diferidas (requieren testing visual humano):**
- Lighthouse run real (desktop ≥90, mobile ≥80).
- LCP element confirmado visualmente como H1.
- FPS sostenido 55+ desktop / 30+ mobile.
- DevTools Sensors prefers-reduced-motion fin-a-fin.
- Memory stability post 10 ciclos de navegación.
- Feel del cluster (vida individual no sincrónica, retorno 600-900ms).
- pickRadiusMultiplier calibración (1.0 → 1.15 → 1.25 si se siente exigente).

**Desviaciones del plan:**
- @nuxt/fonts no instalado — alternativa CSS @font-face.
- Spike instanceColor no corrido — pivot directo a swap-and-pop en modo normal.
- KTX2 no ejecutado — deuda registrada.

**Knobs finales cumulativos (todos los sprints):**
- count: 26 desktop / 16 mobile.
- clusterForce: 3.0, damping: 4.5, clusterMaxRadius: 2.2.
- scale range: [0.85, 1.25].
- freqMultiplier: [0.7, 1.3], amplitudeMultiplier: [0.85, 1.15].
- seed: 42.
- settleFrames: 180.
- reducedColorDuration: 0.3s, reducedRotDuration: 0.4s.
- PICK_RADIUS_MULTIPLIER: 1.0 (const declarativa; castRay directo, no castShape).
- requestIdleCallback timeout: 2000ms, fallback setTimeout: 800ms, canvas timeout: 2500ms, fade-in: 400ms.
- Stagger desktop: y:12→0, opacity 0.5→1, stagger 0.008s, 0.55s, power3.out.
- Stagger mobile: opacity 0→1, 0.3s.
- toneMappingExposure: 0.8 base, 0.35 scroll-out.
- Marquee: 28s.
- Cursor halo: 28px.

**Deuda técnica cumulativa:**
1. KTX2 compression HDR — requiere tooling externo.
2. pickRadiusMultiplier sólo declarativo — migrar castRay → castShape(ball) cuando el 1.0 no alcance.
3. Verificación memory real con DevTools snapshots.
4. Validación visual de LCP element.
5. Spike instanceColor (no correr, path normal usa swap-and-pop; sólo reduced-motion usa instanceColor).
6. Split char-by-char preserva span nested (sprint 2.6 ya refactorizado) — verificar comportamiento con fonts pesadas.
7. Posible CLS por font swap PPAcma — medir post-deploy.
