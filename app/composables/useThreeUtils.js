// ── Utilidades Three.js mínimas para el hero ─────────────────────

// Convierte coordenadas de pointer (clientX/Y) a NDC relativas al canvas
export function pointerToNDC(clientX, clientY, rect) {
  return {
    x: ((clientX - rect.left) / rect.width) * 2 - 1,
    y: -((clientY - rect.top) / rect.height) * 2 + 1,
  }
}

// Cámara ortográfica: ajusta frustum al aspect ratio del canvas
export function updateCameraIntrinsics(camera, frustum, width, height) {
  const aspect = width / height
  const h = frustum * 0.5
  const w = h * aspect
  camera.left = -w
  camera.right = w
  camera.top = h
  camera.bottom = -h
  camera.updateProjectionMatrix()
}

// Distribución pseudo-uniforme con relaxation (Lloyd-like)
// Genera puntos Fibonacci y luego los separa hasta cumplir minDist
export function fibonacciGrid(count, width, height, margin = 0.15, minDist = null) {
  const points = []
  const phi = Math.PI * (3 - Math.sqrt(5))
  const usableW = width * (1 - margin * 2)
  const usableH = height * (1 - margin * 2)
  const halfW = usableW * 0.5
  const halfH = usableH * 0.5

  // Distribución Fibonacci inicial — radial
  for (let i = 0; i < count; i++) {
    const t = (i + 0.5) / count
    const r = Math.sqrt(t) * 0.5
    const angle = i * phi
    points.push({
      x: Math.cos(angle) * r * usableW,
      y: Math.sin(angle) * r * usableH,
    })
  }

  // Relaxation: separar puntos hasta minDist
  // minDist por defecto = ~0.85 * sqrt(area / count) (espaciado uniforme teórico)
  const targetDist = minDist ?? Math.sqrt((usableW * usableH) / count) * 0.85
  const targetSq = targetDist * targetDist
  const ITERATIONS = 60
  const PUSH_STRENGTH = 0.5

  for (let iter = 0; iter < ITERATIONS; iter++) {
    let moved = false
    for (let i = 0; i < count; i++) {
      let dx = 0
      let dy = 0
      for (let j = 0; j < count; j++) {
        if (i === j) continue
        const ax = points[i].x - points[j].x
        const ay = points[i].y - points[j].y
        const dSq = ax * ax + ay * ay
        if (dSq < targetSq && dSq > 0.0001) {
          const d = Math.sqrt(dSq)
          const overlap = (targetDist - d) / targetDist
          dx += (ax / d) * overlap * PUSH_STRENGTH
          dy += (ay / d) * overlap * PUSH_STRENGTH
        }
      }
      if (dx !== 0 || dy !== 0) {
        points[i].x += dx
        points[i].y += dy
        // Clamp a los bordes
        if (points[i].x < -halfW) points[i].x = -halfW
        if (points[i].x > halfW) points[i].x = halfW
        if (points[i].y < -halfH) points[i].y = -halfH
        if (points[i].y > halfH) points[i].y = halfH
        moved = true
      }
    }
    if (!moved) break
  }

  return points
}
