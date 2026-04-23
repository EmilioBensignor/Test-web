// ── Pipeline de postproceso estilo lusion.co ───────────────────────
// Bloom (el mouseLight brilla sobre los isotipos) + aberración cromática
// leve + vignette + grano animado. Se salta en mobile/lowEnd.

export async function usePostFX({ THREE, renderer, scene, camera, width, height }) {
  const [
    { EffectComposer },
    { RenderPass },
    { UnrealBloomPass },
    { ShaderPass },
    { OutputPass },
  ] = await Promise.all([
    import('three/addons/postprocessing/EffectComposer.js'),
    import('three/addons/postprocessing/RenderPass.js'),
    import('three/addons/postprocessing/UnrealBloomPass.js'),
    import('three/addons/postprocessing/ShaderPass.js'),
    import('three/addons/postprocessing/OutputPass.js'),
  ])

  // El composer trabaja a resolución nativa (ya limitamos DPR en el renderer)
  const composer = new EffectComposer(renderer)
  composer.setSize(width, height)

  // ── Pase 1: scene render ──────────────────────────────────────
  composer.addPass(new RenderPass(scene, camera))

  // ── Pase 2: bloom selectivo (mouseLight + reflejos fuertes) ───
  // resolution a la mitad para ahorrar GPU sin perder halo perceptible
  const bloomResolution = new THREE.Vector2(
    Math.max(1, Math.floor(width * 0.5)),
    Math.max(1, Math.floor(height * 0.5)),
  )
  const bloomPass = new UnrealBloomPass(
    bloomResolution,
    0.08,  // strength — apenas un halo perceptible
    0.3,   // radius
    1.4,   // threshold — casi nada pasa; solo especular puro
  )
  composer.addPass(bloomPass)

  // ── Pase 3: grading final — CA + vignette + grano ─────────────
  const finalShader = {
    uniforms: {
      tDiffuse: { value: null },
      uTime: { value: 0 },
      uCAOffset: { value: 0.0008 },
      uVignette: { value: 0.35 },
      uGrain: { value: 0.02 },
      uResolution: { value: new THREE.Vector2(width, height) },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D tDiffuse;
      uniform float uTime;
      uniform float uCAOffset;
      uniform float uVignette;
      uniform float uGrain;
      uniform vec2 uResolution;
      varying vec2 vUv;

      // Hash pseudo-aleatorio para grano
      float hash(vec2 p) {
        p = fract(p * vec2(443.897, 441.423));
        p += dot(p, p.yx + 19.19);
        return fract((p.x + p.y) * p.x);
      }

      void main() {
        vec2 uv = vUv;
        vec2 center = uv - 0.5;
        float dist = length(center);

        // Aberración cromática radial — crece hacia los bordes
        vec2 caDir = center * uCAOffset * (1.0 + dist * 2.0);
        float r = texture2D(tDiffuse, uv + caDir).r;
        float g = texture2D(tDiffuse, uv).g;
        float b = texture2D(tDiffuse, uv - caDir).b;
        float a = texture2D(tDiffuse, uv).a;
        vec3 color = vec3(r, g, b);

        // Vignette suave
        float vig = smoothstep(0.9, 0.2, dist);
        color *= mix(1.0 - uVignette, 1.0, vig);

        // Grano animado
        float n = hash(uv * uResolution + uTime * 60.0) - 0.5;
        color += n * uGrain;

        gl_FragColor = vec4(color, a);
      }
    `,
  }
  const finalPass = new ShaderPass(finalShader)
  composer.addPass(finalPass)

  // ── OutputPass: sRGB + tone mapping correcto al final ─────────
  composer.addPass(new OutputPass())

  function setSize(w, h) {
    composer.setSize(w, h)
    bloomPass.setSize(Math.floor(w * 0.5), Math.floor(h * 0.5))
    finalPass.uniforms.uResolution.value.set(w, h)
  }

  function render(elapsed) {
    finalPass.uniforms.uTime.value = elapsed
    composer.render()
  }

  function dispose() {
    composer.passes.forEach((p) => p.dispose?.())
    composer.renderTarget1?.dispose()
    composer.renderTarget2?.dispose()
  }

  return { composer, render, setSize, dispose, bloomPass, finalPass }
}
