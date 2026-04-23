import { pointerToNDC } from './useThreeUtils'

// ── Modelo: CLUSTER ÚNICO + VIDA INDIVIDUAL ───────────────────────
// 1 solo cluster denso. Atracción suave al centro. Cada body tiene fase,
// frecuencia, amplitud, rotación base y torque residual propios.
// Picking y click per-body llegan en sprint 2.5.
// Referencia: design spec §3 + §5.

const CONFIG = {
  desktop: {
    count: 18,               // bajado de 26 — menos apelotonamiento
    damping: 3.0,            // bajado de 4.5 — respuesta más viva, menos inercia
    clusterForce: 1.8,       // bajado de 5.0 — atracción suave, NO succión
    clusterMaxRadius: 3.0,   // subido de 2.2 — más espacio para respirar
    mouseRepelRadius: 1.4,
    mouseRepelForce: 5.0,
    mouseBallRadius: 0.22,
    mouseLightIntensity: 1.0,
  },
  mobile: {
    count: 12,
    damping: 3.5,
    clusterForce: 1.8,
    clusterMaxRadius: 2.6,
    mouseRepelRadius: 1.1,
    mouseRepelForce: 3.5,
    mouseBallRadius: 0.20,
    mouseLightIntensity: 0.8,
  },
  isoScale: 0.22,             // scale base del logo tras el clone (0.12 era demasiado chico, 0.28 demasiado grande)
  bodyRestitution: 0.0,
  // Rangos de vida individual (ver spec §5)
  scaleMin: 0.85,
  scaleMax: 1.25,
  freqMin: 0.7,
  freqRange: 0.6,             // freqMultiplier ∈ [0.7, 1.3]
  amplitudeMin: 0.85,
  amplitudeRange: 0.3,        // amplitudeMultiplier ∈ [0.85, 1.15]
  angularVelBase: 0.4,        // baseAngularVelocity component ∈ [-0.4, 0.4]
  idleJitterMagnitude: 0.02,  // fuerza tangencial idle
  torqueTimerMin: 60,
  torqueTimerRange: 30,       // [60, 90] frames
  torqueMagnitude: 0.004,     // applyTorqueImpulse chico
  // Seed del RNG determinístico (spec §5 "RNG determinístico")
  seed: 42,
  // Reduced-motion settle (spec §8.1)
  settleFrames: 180,          // 180 @ dt=1/60 ≈ 3s de asentamiento
  // Reduced-motion click tween (spec §8.2)
  reducedColorDuration: 0.3,
  reducedRotDuration: 0.4,
}

function prefersReducedMotion() {
  if (typeof window === 'undefined') return false
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

// Paleta del sistema Motix (spec §6) + colores de acento para click per-body.
// SYSTEM_COLORS[0..2] son los 3 materiales iniciales (reparto round-robin en spawn).
// CLICK_COLORS es el pool del click: los 3 base + 4 acentos extra (rotación completa).
const SYSTEM_COLORS = [0x0a0a0a, 0xd9d4c7, 0x1d3cff] // negro, beige, azul
const CLICK_COLORS = [
  0x0a0a0a, // negro
  0xd9d4c7, // beige
  0x1d3cff, // azul Motix
  0xe63946, // rojo
  0x7cc840, // lima
  0xff8a3d, // naranja
  0x9d4edd, // violeta
]

// mulberry32 — RNG seedeado inline, sin dependencia externa.
// Produce u32 → [0, 1).
function mulberry32(seed) {
  let a = seed >>> 0
  return function () {
    a = (a + 0x6D2B79F5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export async function useInstanceField({
  THREE, gsap, scene, camera, canvasEl, sandboxDivEl,
  isMobile = false, isLowEnd = false,
}) {
  const [{ GLTFLoader }, RAPIER] = await Promise.all([
    import('three/addons/loaders/GLTFLoader.js'),
    import('@dimforge/rapier3d-compat'),
  ])
  await RAPIER.init()

  const params = isMobile ? CONFIG.mobile : CONFIG.desktop
  const objectCount = params.count

  // Reduced-motion: si está activo, el field corre un settle headless + freeze,
  // y update() se vuelve no-op. Click usa tween GSAP acotado al body impactado
  // (spec §8).
  const reducedMotion = prefersReducedMotion()

  // RNG seedeado para spawn (spec §5). NO usar para eventos post-spawn
  // como torque residual o colores de click: esos son Math.random() regular.
  const rand = mulberry32(CONFIG.seed)

  // Telemetría low-end
  if (isLowEnd) {
    console.log('[Motix Hero] Low-end device detected, using MeshPhongMaterial')
    canvasEl?.dispatchEvent(new CustomEvent('motix:low_end_fallback'))
  }

  const group = new THREE.Group()
  scene.add(group)

  // ── Mouse state ────────────────────────────────────────────────
  const mouseWorld = new THREE.Vector3(0, 0, -999)
  let mouseActive = false
  const raycaster = new THREE.Raycaster()
  const ndcVec = new THREE.Vector2()
  const pickPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0)

  // ── Material: MeshStandardMaterial (desktop/mobile) o MeshPhongMaterial (low-end)
  // Sin clearcoat, sin Physical (spec §6).
  const MaterialClass = isLowEnd ? THREE.MeshPhongMaterial : THREE.MeshStandardMaterial

  const baseMatProps = isLowEnd
    ? { shininess: 40 }
    : {
        roughness: 0.45,
        metalness: 0,
        envMapIntensity: isMobile ? 0.3 : 0.4,
      }

  const matA = new MaterialClass({ color: SYSTEM_COLORS[0], ...baseMatProps })
  const matB = new MaterialClass({ color: SYSTEM_COLORS[1], ...baseMatProps })
  const matC = new MaterialClass({ color: SYSTEM_COLORS[2], ...baseMatProps })
  const materials = [matA, matB, matC]

  // ── Geo del isotipo (1 sola geometría, spec §5 Opción A) ───────
  let baseGeo = null
  try {
    const gltf = await new Promise((res, rej) =>
      new GLTFLoader().load('/models/big-logo.glb', res, undefined, rej)
    )
    gltf.scene.traverse((c) => {
      if (c.isMesh && !baseGeo) baseGeo = c.geometry
    })
  } catch (e) {
    console.warn('GLB no cargó, fallback esfera:', e)
  }
  const renderGeo = baseGeo
    ? baseGeo.clone().scale(CONFIG.isoScale, CONFIG.isoScale, CONFIG.isoScale)
    : new THREE.SphereGeometry(0.6, 32, 32)
  renderGeo.computeBoundingSphere()
  const physicsRadius = (renderGeo.boundingSphere?.radius ?? 0.5) * 0.75

  // ── InstancedMesh por material ─────────────────────────────────
  // Reparto round-robin usando el RNG seedeado (determinístico).
  const counts = [0, 0, 0]
  const bodyMatIdx = new Int8Array(objectCount)
  for (let i = 0; i < objectCount; i++) {
    const idx = i % 3
    bodyMatIdx[i] = idx
    counts[idx]++
  }

  const instancedMeshes = materials.map((mat, idx) => {
    const im = new THREE.InstancedMesh(renderGeo, mat, counts[idx])
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    im.frustumCulled = false
    // instanceColor activo siempre: permite pintar cualquier color per-instance
    // sin swap entre meshes. Inicialmente cada instancia hereda el color del material.
    const baseColor = new THREE.Color(SYSTEM_COLORS[idx])
    im.instanceColor = new THREE.InstancedBufferAttribute(
      new Float32Array(counts[idx] * 3),
      3,
    )
    for (let j = 0; j < counts[idx]; j++) {
      im.setColorAt(j, baseColor)
    }
    im.instanceColor.needsUpdate = true
    group.add(im)
    return im
  })
  const counters = [0, 0, 0]

  // ── Rapier world ───────────────────────────────────────────────
  const world = new RAPIER.World({ x: 0, y: 0, z: 0 })
  const bodies = []
  // Cluster único
  const clusterCenter = new THREE.Vector3()
  const sandbox = { width: 8, height: 8, cx: 0, cy: 0 }

  const _m = new THREE.Matrix4()
  const _q = new THREE.Quaternion()
  const _v = new THREE.Vector3()

  // Map collider handle → body para picking de click.
  const colliderToBody = new Map()

  function createBody(position, isKinematic, matIdx, perInstance) {
    const desc = isKinematic
      ? RAPIER.RigidBodyDesc.kinematicPositionBased()
      : RAPIER.RigidBodyDesc.dynamic()
    desc.setTranslation(position.x, position.y, position.z)
    desc.setLinearDamping(params.damping)
    desc.setAngularDamping(params.damping * 0.3)
    desc.setCcdEnabled(true)
    const rb = world.createRigidBody(desc)
    const collDesc = RAPIER.ColliderDesc.ball(physicsRadius)
    collDesc.setMass(physicsRadius)
    collDesc.setRestitution(CONFIG.bodyRestitution)
    const collider = world.createCollider(collDesc, rb)

    const instanceId = isKinematic ? -1 : counters[matIdx]++

    // Setear angular velocity inicial (rotación 3D libre — spec §5)
    if (!isKinematic && perInstance) {
      rb.setAngvel({
        x: perInstance.angVel.x,
        y: perInstance.angVel.y,
        z: perInstance.angVel.z,
      }, true)
    }

    const body = {
      rb,
      collider,
      matIdx,
      instanceId,
      isKinematic,
      // Color actual del body (índice en CLICK_COLORS). Inicia coincidiendo
      // con matIdx (0=negro, 1=beige, 2=azul). El click lo rota entre 7.
      colorIdx: matIdx,
      // Vida individual per-body (spec §5)
      phaseOffset: perInstance?.phaseOffset ?? 0,
      freqMultiplier: perInstance?.freqMultiplier ?? 1,
      amplitudeMultiplier: perInstance?.amplitudeMultiplier ?? 1,
      scalePerInstance: perInstance?.scale ?? 1,
      torqueTimer: perInstance?.torqueTimer ?? 60,
    }
    if (!isKinematic) {
      colliderToBody.set(collider.handle, body)
    }
    return body
  }

  function layoutCluster() {
    if (!sandboxDivEl || !canvasEl) return
    const divRect = sandboxDivEl.getBoundingClientRect()
    const canvasRect = canvasEl.getBoundingClientRect()
    if (divRect.width < 1 || canvasRect.width < 1) return

    const centerX = divRect.left + divRect.width * 0.5
    const centerY = divRect.top + divRect.height * 0.5
    const centerNDC = pointerToNDC(centerX, centerY, canvasRect)
    const cornerNDC = pointerToNDC(divRect.left, divRect.top, canvasRect)
    const centerWorld = new THREE.Vector3(centerNDC.x, centerNDC.y, 0).unproject(camera)
    const cornerWorld = new THREE.Vector3(cornerNDC.x, cornerNDC.y, 0).unproject(camera)
    sandbox.cx = centerWorld.x
    sandbox.cy = centerWorld.y
    sandbox.width = Math.abs(centerWorld.x - cornerWorld.x) * 2
    sandbox.height = Math.abs(centerWorld.y - cornerWorld.y) * 2

    clusterCenter.set(sandbox.cx, sandbox.cy, 0)
  }

  // Spawn bodies con vida individual (todo determinístico vía rand())
  for (let i = 0; i < objectCount; i++) {
    const angle = rand() * Math.PI * 2
    const r = rand() * 0.8
    const spawn = {
      x: Math.cos(angle) * r,
      y: Math.sin(angle) * r,
      z: (rand() - 0.5) * 0.6,
    }

    const perInstance = {
      scale: CONFIG.scaleMin + rand() * (CONFIG.scaleMax - CONFIG.scaleMin),
      phaseOffset: rand() * Math.PI * 2,
      freqMultiplier: CONFIG.freqMin + rand() * CONFIG.freqRange,
      amplitudeMultiplier: CONFIG.amplitudeMin + rand() * CONFIG.amplitudeRange,
      angVel: {
        x: (rand() * 2 - 1) * CONFIG.angularVelBase,
        y: (rand() * 2 - 1) * CONFIG.angularVelBase,
        z: (rand() * 2 - 1) * CONFIG.angularVelBase,
      },
      torqueTimer: CONFIG.torqueTimerMin + Math.floor(rand() * CONFIG.torqueTimerRange),
    }

    bodies.push(createBody(spawn, false, bodyMatIdx[i], perInstance))
  }

  // Mouse body kinemático + mesh visible (bola blanca, sin emissive per spec §6)
  const mouseBody = createBody({ x: 0, y: -999, z: 0 }, true, 0, null)
  const mouseBall = new THREE.Mesh(
    new THREE.SphereGeometry(params.mouseBallRadius, 32, 32),
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.35,
      metalness: 0,
    }),
  )
  mouseBall.position.set(0, -999, 0)
  mouseBall.visible = false
  scene.add(mouseBall)

  // PointLight opcional ligada al mouse (spec §6 opcional)
  let mouseLight = null
  if (!isLowEnd) {
    mouseLight = new THREE.PointLight(0xffffff, params.mouseLightIntensity, 3.0, 2.5)
    mouseLight.position.set(0, -999, 1)
    scene.add(mouseLight)
  }

  layoutCluster()

  // ── Reduced-motion settle + freeze (spec §8.1) ────────────────
  // Si el usuario tiene prefers-reduced-motion, correr N frames
  // sincrónicos de world.step() para asentar el cluster y luego dejar
  // el ticker efectivamente no-op. Durante el settle: idle jitter y
  // mouse apagados; sólo spring al centro + damping.
  if (reducedMotion) {
    // (instanceColor ya activo desde el init para todos los modos — ver arriba)

    // Settle headless: N steps con sólo spring + damping.
    const hardRadius = params.clusterMaxRadius * 1.4
    for (let step = 0; step < CONFIG.settleFrames; step++) {
      world.step()
      for (const body of bodies) {
        const t = body.rb.translation()
        const dx = clusterCenter.x - t.x
        const dy = clusterCenter.y - t.y
        const dz = clusterCenter.z - t.z
        const dist = Math.sqrt(dx * dx + dy * dy + dz * dz) || 0.0001
        const distNorm = Math.min(dist / params.clusterMaxRadius, 2.0)
        const fmag = params.clusterForce * distNorm
        body.rb.resetForces(true)
        body.rb.addForce({
          x: (dx / dist) * fmag,
          y: (dy / dist) * fmag,
          z: (dz / dist) * fmag,
        }, true)
        // Cap velocidad + clamp como en update()
        const vel = body.rb.linvel()
        const v2 = vel.x * vel.x + vel.y * vel.y + vel.z * vel.z
        if (v2 > 16) {
          const s = 4 / Math.sqrt(v2)
          body.rb.setLinvel({ x: vel.x * s, y: vel.y * s, z: vel.z * s }, true)
        }
        if (dist > hardRadius) {
          body.rb.setTranslation({
            x: clusterCenter.x - (dx / dist) * hardRadius,
            y: clusterCenter.y - (dy / dist) * hardRadius,
            z: clusterCenter.z - (dz / dist) * hardRadius,
          }, true)
        }
      }
    }

    // Escribir matrices finales post-settle
    for (const body of bodies) {
      const t = body.rb.translation()
      const r = body.rb.rotation()
      _v.set(t.x, t.y, t.z)
      _q.set(r.x, r.y, r.z, r.w)
      const s = body.scalePerInstance
      _m.compose(_v, _q, new THREE.Vector3(s, s, s))
      instancedMeshes[body.matIdx].setMatrixAt(body.instanceId, _m)
    }
    for (let i = 0; i < instancedMeshes.length; i++) {
      instancedMeshes[i].instanceMatrix.needsUpdate = true
    }

    // Telemetría
    canvasEl?.dispatchEvent(new CustomEvent('motix:reduced_motion_active'))
  }

  // ── Pointer handler ────────────────────────────────────────────
  function updateMouseWorld(clientX, clientY) {
    const rect = canvasEl.getBoundingClientRect()

    // Guard: si el pointer está FUERA del rect del canvas, ignorar.
    // Esto blinda el caso de mousemove que llegan desde bubble de elementos
    // superpuestos (ej. HeroCursor overlay con pointer-events:none pasa el
    // evento, pero si el cursor está geográficamente fuera del stage, cortar).
    if (
      clientX < rect.left || clientX > rect.right ||
      clientY < rect.top || clientY > rect.bottom
    ) {
      if (mouseActive) onPointerLeave()
      return
    }

    const coords = pointerToNDC(clientX, clientY, rect)
    ndcVec.set(coords.x, coords.y)
    raycaster.setFromCamera(ndcVec, camera)
    const hit = new THREE.Vector3()
    if (!raycaster.ray.intersectPlane(pickPlane, hit)) return

    mouseWorld.copy(hit)
    mouseActive = true
    mouseBody.rb.setNextKinematicTranslation({ x: hit.x, y: hit.y, z: hit.z })
    mouseBall.position.set(hit.x, hit.y, hit.z)
    mouseBall.visible = true
    if (mouseLight) mouseLight.position.set(hit.x, hit.y, 1.2)
  }

  function onPointerMove(event) {
    // En reduced-motion: no hay repulsión, cursor visible no es necesario.
    if (reducedMotion) return
    const e = event.touches ? event.touches[0] : event
    updateMouseWorld(e.clientX, e.clientY)
  }

  function onPointerLeave() {
    if (reducedMotion) return
    mouseActive = false
    mouseBody.rb.setNextKinematicTranslation({ x: 0, y: -999, z: 0 })
    mouseBall.visible = false
    if (mouseLight) mouseLight.position.set(0, -999, 1)
  }

  // ── Click per-body (Sprint 2.5 + extensión 7 colores) ─────────
  // Técnica: instanceColor attribute activo en los 3 InstancedMeshes desde
  // el init. El click escribe el nuevo color vía setColorAt en la ranura
  // del body impactado. No mueve instancias entre meshes, no hace swap.
  // Pool de click: CLICK_COLORS (7 colores).
  // Knob pickRadiusMultiplier (spec §4.2): 1.0 default.
  const PICK_RADIUS_MULTIPLIER = 1.0

  function onClick(e) {
    const rect = canvasEl.getBoundingClientRect()
    const coords = pointerToNDC(e.clientX, e.clientY, rect)
    ndcVec.set(coords.x, coords.y)
    raycaster.setFromCamera(ndcVec, camera)

    // Rapier ray desde el origen del raycaster en dirección del ray
    const origin = raycaster.ray.origin
    const direction = raycaster.ray.direction
    const rapierRay = new RAPIER.Ray(
      { x: origin.x, y: origin.y, z: origin.z },
      { x: direction.x, y: direction.y, z: direction.z },
    )

    // castRay: (ray, maxToi, solid). Inflar radio para picking tolerante.
    // Implementación: el knob multiplica el effective ray reach por el factor.
    // Si pickRadiusMultiplier=1.0 → picking estricto contra colliders exactos.
    // Si >1.0 → se haría con castShape contra una ball; lo dejamos para
    // calibración: por ahora, castRay directo.
    // Rapier 0.19: castRay retorna null o un RayColliderHit con .collider.handle
    // Como fallback por cambios de API, intentamos varios accessors.
    const hit = world.castRayAndGetNormal
      ? world.castRayAndGetNormal(rapierRay, 100, true)
      : world.castRay(rapierRay, 100, true)
    if (!hit) {
      console.warn('[Motix Hero] click: ray miss')
      return
    }

    // Intentar extraer handle de las distintas shapes posibles del hit
    let hitHandle = null
    if (hit.collider && typeof hit.collider === 'object' && hit.collider.handle !== undefined) {
      hitHandle = hit.collider.handle
    } else if (typeof hit.collider === 'number') {
      hitHandle = hit.collider
    } else if (hit.colliderHandle !== undefined) {
      hitHandle = hit.colliderHandle
    }

    const targetBody = colliderToBody.get(hitHandle)
    if (!targetBody) {
      console.warn('[Motix Hero] click: hit collider sin body mapping', hitHandle)
      return
    }

    // Pick color destino: uno de los 7, distinto al actual. Math.random() OK (post-spawn).
    const currentColorIdx = targetBody.colorIdx
    const candidates = []
    for (let i = 0; i < CLICK_COLORS.length; i++) {
      if (i !== currentColorIdx) candidates.push(i)
    }
    const newColorIdx = candidates[Math.floor(Math.random() * candidates.length)]

    if (reducedMotion) {
      // ── Path reduced-motion: tween GSAP acotado al body, sin físicas ──
      clickReducedTween(targetBody, newColorIdx)
      return
    }

    // ── Path normal: setColorAt + torque + impulso ──
    const im = instancedMeshes[targetBody.matIdx]
    im.setColorAt(targetBody.instanceId, new THREE.Color(CLICK_COLORS[newColorIdx]))
    im.instanceColor.needsUpdate = true
    targetBody.colorIdx = newColorIdx

    targetBody.rb.applyTorqueImpulse({
      x: (Math.random() * 2 - 1) * 0.02,
      y: (Math.random() * 2 - 1) * 0.02,
      z: (Math.random() * 2 - 1) * 0.02,
    }, true)

    const t = targetBody.rb.translation()
    const hitPoint = raycaster.ray.at(hit.toi, new THREE.Vector3())
    const impulseDir = new THREE.Vector3(
      t.x - hitPoint.x,
      t.y - hitPoint.y,
      t.z - hitPoint.z,
    )
    if (impulseDir.lengthSq() > 0.0001) {
      impulseDir.normalize().multiplyScalar(0.05)
      targetBody.rb.applyImpulse({
        x: impulseDir.x,
        y: impulseDir.y,
        z: impulseDir.z,
      }, true)
    }
  }

  // ── Click en reduced-motion: tween color (via instanceColor) + mini-rotación
  //     angular, acotado al body impactado. Sin físicas, sin afectar vecinos.
  //     (spec §8.2)
  function clickReducedTween(body, newColorIdx) {
    const im = instancedMeshes[body.matIdx]
    if (!im.instanceColor) return

    // Kill previous tweens en este body para evitar stacking
    gsap.killTweensOf(body)

    // Color actual leído desde instanceColor
    const fromColor = new THREE.Color()
    im.getColorAt(body.instanceId, fromColor)
    const toColor = new THREE.Color(CLICK_COLORS[newColorIdx])

    // Rotación actual
    const rot = body.rb.rotation()
    const fromQuat = new THREE.Quaternion(rot.x, rot.y, rot.z, rot.w)
    const rotAxis = new THREE.Vector3(0, 0, 1)
    const rotDelta = (Math.random() * 2 - 1) * 0.3 // ±0.3 rad en Z
    const deltaQuat = new THREE.Quaternion().setFromAxisAngle(rotAxis, rotDelta)
    const toQuat = fromQuat.clone().multiply(deltaQuat)

    const proxy = { t: 0, r: 0 }
    // Color tween 300ms
    gsap.to(proxy, {
      t: 1,
      duration: CONFIG.reducedColorDuration,
      ease: 'power2.out',
      onUpdate() {
        const c = new THREE.Color().copy(fromColor).lerp(toColor, proxy.t)
        im.setColorAt(body.instanceId, c)
        im.instanceColor.needsUpdate = true
      },
      onComplete() {
        body.colorIdx = newColorIdx
      },
    })
    // Rotación tween 400ms
    gsap.to(proxy, {
      r: 1,
      duration: CONFIG.reducedRotDuration,
      ease: 'power2.out',
      onUpdate() {
        const q = new THREE.Quaternion().copy(fromQuat).slerp(toQuat, proxy.r)
        body.rb.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }, true)
        // Renderizar: actualizar matrix de esta instancia
        const t = body.rb.translation()
        _v.set(t.x, t.y, t.z)
        const s = body.scalePerInstance
        _m.compose(_v, q, new THREE.Vector3(s, s, s))
        im.setMatrixAt(body.instanceId, _m)
        im.instanceMatrix.needsUpdate = true
      },
    })
  }

  // Listeners sobre el stage (contenedor del canvas). Usar el rect del
  // canvas para el picking. Esto garantiza que sólo mouse DENTRO del
  // cuadrante afecte los bodies.
  const stageEl = canvasEl.closest('.hero__stage') || canvasEl
  stageEl.addEventListener('mousemove', onPointerMove, false)
  stageEl.addEventListener('mouseleave', onPointerLeave, false)
  stageEl.addEventListener('touchmove', onPointerMove, { passive: true })
  stageEl.addEventListener('touchend', onPointerLeave, false)
  stageEl.addEventListener('click', onClick, false)

  // ── Update loop ────────────────────────────────────────────────
  const dirtyFlags = [false, false, false]
  let simTime = 0

  const maxSpeed = 4.0
  const maxSpeed2 = maxSpeed * maxSpeed

  function update() {
    // Reduced-motion: escena frozen, ticker no-op. Los tweens de click
    // escriben matrices directamente desde GSAP onUpdate.
    if (reducedMotion) return

    world.step()
    simTime += 1 / 60

    const hardRadius = params.clusterMaxRadius * 1.4

    for (const body of bodies) {
      const t = body.rb.translation()
      _v.set(t.x, t.y, t.z)

      const dx = clusterCenter.x - t.x
      const dy = clusterCenter.y - t.y
      const dz = clusterCenter.z - t.z
      const dist = Math.sqrt(dx * dx + dy * dy + dz * dz) || 0.0001

      // Spring al centro del cluster
      const distNorm = Math.min(dist / params.clusterMaxRadius, 2.0)
      const fmag = params.clusterForce * distNorm
      body.rb.resetForces(true)
      body.rb.addForce({
        x: (dx / dist) * fmag,
        y: (dy / dist) * fmag,
        z: (dz / dist) * fmag,
      }, true)

      // Idle jitter tangencial (vida individual, spec §5)
      // Fuerza tangencial chica desincronizada por body.
      const oscillator = Math.sin(simTime * body.freqMultiplier + body.phaseOffset)
      const idleMag = oscillator * CONFIG.idleJitterMagnitude * body.amplitudeMultiplier
      // Perpendicular en plano XY (tangencial al radio)
      const perpX = -dy / dist
      const perpY = dx / dist
      body.rb.addForce({
        x: perpX * idleMag,
        y: perpY * idleMag,
        z: 0,
      }, true)

      // Torque residual: pulso aleatorio cada 60-90 frames random por body
      body.torqueTimer -= 1
      if (body.torqueTimer <= 0) {
        body.rb.applyTorqueImpulse({
          x: (Math.random() * 2 - 1) * CONFIG.torqueMagnitude,
          y: (Math.random() * 2 - 1) * CONFIG.torqueMagnitude,
          z: (Math.random() * 2 - 1) * CONFIG.torqueMagnitude,
        }, true)
        body.torqueTimer = CONFIG.torqueTimerMin + Math.floor(Math.random() * CONFIG.torqueTimerRange)
      }

      // Repulsión mouse
      if (mouseActive) {
        const mx = t.x - mouseWorld.x
        const my = t.y - mouseWorld.y
        const mz = t.z - mouseWorld.z
        const md2 = mx * mx + my * my + mz * mz
        const R = params.mouseRepelRadius
        if (md2 < R * R && md2 > 0.0001) {
          const md = Math.sqrt(md2)
          const falloff = 1 - md / R
          const fm = falloff * falloff * params.mouseRepelForce
          body.rb.addForce({
            x: (mx / md) * fm,
            y: (my / md) * fm,
            z: (mz / md) * fm * 0.3,
          }, true)
        }
      }

      // Cap de velocidad
      const vel = body.rb.linvel()
      const v2 = vel.x * vel.x + vel.y * vel.y + vel.z * vel.z
      if (v2 > maxSpeed2) {
        const s = maxSpeed / Math.sqrt(v2)
        body.rb.setLinvel({ x: vel.x * s, y: vel.y * s, z: vel.z * s }, true)
      }

      // Clamp duro de posición
      if (dist > hardRadius) {
        const nx = clusterCenter.x - (dx / dist) * hardRadius
        const ny = clusterCenter.y - (dy / dist) * hardRadius
        const nz = clusterCenter.z - (dz / dist) * hardRadius
        body.rb.setTranslation({ x: nx, y: ny, z: nz }, true)
        const v = body.rb.linvel()
        const radial = (v.x * -dx + v.y * -dy + v.z * -dz) / dist
        if (radial > 0) {
          body.rb.setLinvel({
            x: v.x - (-dx / dist) * radial,
            y: v.y - (-dy / dist) * radial,
            z: v.z - (-dz / dist) * radial,
          }, true)
        }
        _v.set(nx, ny, nz)
      }

      // Matrix de la instancia (con scale per-instance)
      const r = body.rb.rotation()
      _q.set(r.x, r.y, r.z, r.w)
      const s = body.scalePerInstance
      _m.compose(_v, _q, new THREE.Vector3(s, s, s))
      instancedMeshes[body.matIdx].setMatrixAt(body.instanceId, _m)
      dirtyFlags[body.matIdx] = true
    }

    for (let i = 0; i < instancedMeshes.length; i++) {
      if (dirtyFlags[i]) {
        instancedMeshes[i].instanceMatrix.needsUpdate = true
        dirtyFlags[i] = false
      }
    }
  }

  function resize() { layoutCluster() }

  function dispose() {
    const stageElDispose = canvasEl.closest('.hero__stage') || canvasEl
    stageElDispose.removeEventListener('mousemove', onPointerMove)
    stageElDispose.removeEventListener('mouseleave', onPointerLeave)
    stageElDispose.removeEventListener('touchmove', onPointerMove)
    stageElDispose.removeEventListener('touchend', onPointerLeave)
    stageElDispose.removeEventListener('click', onClick)
    if (mouseLight) {
      scene.remove(mouseLight)
      mouseLight.dispose?.()
    }
    scene.remove(mouseBall)
    mouseBall.geometry.dispose()
    mouseBall.material.dispose()
    for (const im of instancedMeshes) {
      im.dispose()
      group.remove(im)
    }
    renderGeo.dispose()
    if (baseGeo) baseGeo.dispose()
    materials.forEach((m) => m.dispose())
    scene.remove(group)
    try { world.free() } catch {}
  }

  return { update, resize, dispose }
}
