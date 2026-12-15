import { useEffect, useRef } from "react";
import { cssVar } from "../prefs";

/**
 * Fondo WebGL animado de QUANTUM.
 * Modos: 0 aurora (fbm bands) · 1 mesh (domain warp) · 2 grid (rejilla + horizonte) · 3 minimal.
 * Uniformes desde el tema activo (acentos/fondo), intensidad del usuario y ratón suavizado.
 * Renderiza a resolución reducida (suave por diseño) y se pausa en segundo plano.
 * Si WebGL no está disponible, no monta nada y queda el fallback CSS de capas.
 */

const VERT = `attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }`;
const FRAG = `
precision highp float;
uniform vec2 uRes;
uniform float uTime;
uniform float uIntensity;
uniform float uMode;
uniform vec3 uAccent;
uniform vec3 uAccent2;
uniform vec3 uBg;
uniform vec2 uMouse;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
             mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p){
  float v = 0.0, a = 0.5;
  for(int i = 0; i < 5; i++){ v += a * noise(p); p = p * 2.03 + vec2(17.3, 9.1); a *= 0.5; }
  return v;
}
float grid2(vec2 g){
  vec2 q = abs(fract(g) - 0.5);
  return 1.0 - smoothstep(0.40, 0.5, max(q.x, q.y));
}
void main(){
  vec2 uv = gl_FragCoord.xy / uRes;
  vec2 asp = vec2(uRes.x / uRes.y, 1.0);
  vec2 p = uv * asp + (uMouse - 0.5) * 0.35;
  float t = uTime * 0.12;
  vec3 col = uBg;

  if (uMode < 0.5) {
    // AURORA: bandas de fbm en capas cruzadas
    float warp = fbm(p * 2.0 + t * 0.7);
    float n1 = fbm(vec2(p.x * 2.4 + t * 0.8, p.y * 3.1 - t * 0.45 + warp * 2.2));
    float n2 = fbm(vec2(p.x * 1.7 - t * 0.55 + 7.0, p.y * 2.6 + t * 0.35 + warp * 1.5));
    vec3 glow = uAccent * pow(smoothstep(0.34, 0.80, n1), 1.7) * 0.95
              + uAccent2 * pow(smoothstep(0.42, 0.88, n2), 2.0) * 0.75;
    float top = exp(-pow((uv.y - 0.88) * 2.1, 2.0)) * 0.22;
    col += (glow + uAccent * top) * uIntensity;
    // estrellas tenues sobre la aurora
    vec2 cell = floor(p * 230.0);
    float star = step(0.9985, hash(cell));
    float tw = 0.5 + 0.5 * sin(uTime * 2.0 + hash(cell + 4.0) * 40.0);
    col += vec3(star * tw * 0.5) * uIntensity * smoothstep(0.35, 0.95, uv.y);
  } else if (uMode < 1.5) {
    // MESH: domain warping estilo gradient-mesh fluido
    vec2 q = vec2(fbm(p * 2.1 + vec2(t * 0.6, t * 0.4)),
                  fbm(p * 2.1 + vec2(5.2, 1.3) - vec2(t * 0.4, t * 0.6)));
    vec2 r = vec2(fbm(p * 2.1 + 2.4 * q + vec2(1.7, 9.2) + t * 0.5),
                  fbm(p * 2.1 + 2.4 * q + vec2(8.3, 2.8) - t * 0.45));
    float f = fbm(p * 2.1 + 2.2 * r);
    vec3 glow = mix(uAccent, uAccent2, clamp(f * 1.5, 0.0, 1.0)) * pow(clamp(f * f * 2.3, 0.0, 1.0), 1.4);
    col += glow * uIntensity * 0.92;
  } else if (uMode < 2.5) {
    // GRID: plano técnico + suelo en perspectiva + horizonte luminoso
    float hor = 0.62;
    float top = exp(-pow((uv.y - 1.05) * 2.0, 2.0)) * 0.20;
    col += uAccent * top * uIntensity;
    float above = grid2(p * vec2(15.0, 24.0)) * smoothstep(hor - 0.02, hor + 0.10, uv.y) * 0.55;
    float floorLines = 0.0;
    if (uv.y < hor) {
      float fy = hor - uv.y;
      vec2 fuv = vec2(uv.x / (0.10 + fy * 1.7), log(1.0 + fy * 7.0) * 2.0);
      floorLines = grid2(fuv * vec2(1.6, 1.4)) * smoothstep(0.0, 0.22, fy);
    }
    float horizon = exp(-abs(uv.y - hor) * 42.0) * (0.72 + 0.28 * sin(uTime * 0.9));
    vec3 hcol = mix(uAccent, uAccent2, smoothstep(0.0, 1.0, uv.x));
    col += (uAccent * (above * 0.75 + floorLines * 0.40) + hcol * horizon) * uIntensity;
    vec2 cell = floor(p * 260.0);
    float star = step(0.9985, hash(cell));
    col += vec3(star * 0.35) * uIntensity * smoothstep(hor + 0.05, 1.0, uv.y);
  } else {
    // MINIMAL: un solo resplandor suave arriba a la izquierda, casi estático
    vec2 d = uv - vec2(0.14, 0.94);
    float g = exp(-dot(d, d) * 3.4);
    col = mix(uBg, uBg * 1.05 + uAccent * 0.06, uv.y) + uAccent * g * 0.38 * uIntensity;
  }

  // Viñeta + grano fino
  float vig = 1.0 - pow(length((uv - 0.5) * vec2(1.12, 1.28)), 2.2) * 0.36;
  col *= vig;
  col += (hash(gl_FragCoord.xy + fract(uTime) * 371.0) - 0.5) * 0.016 * uIntensity;
  gl_FragColor = vec4(col, 1.0);
}`;

function hexToRgb(hex: string, fallback: [number, number, number]): [number, number, number] {
  const m = /^#([0-9a-f]{6})$/i.exec((hex || "").trim());
  if (!m) return fallback;
  const n = parseInt(m[1], 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

export default function ShaderBG({ mode, intensity, themeKey, reduceMotion }: {
  mode: number; intensity: number; themeKey: string; reduceMotion: boolean;
}) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const gl = (canvas.getContext("webgl", { antialias: false, alpha: false, powerPreference: "high-performance" }) ||
      canvas.getContext("experimental-webgl")) as WebGLRenderingContext | null;
    if (!gl) { canvas.style.display = "none"; return; }

    const compile = (type: number, src: string) => {
      const sh = gl.createShader(type)!;
      gl.shaderSource(sh, src); gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) { console.warn(`ShaderBG compile ${type === gl.VERTEX_SHADER ? "VERT" : "FRAG"}:`, gl.getShaderInfoLog(sh)); canvas.style.display = "none"; throw new Error(gl.getShaderInfoLog(sh) || "shader"); }
      return sh;
    };
    let prog: WebGLProgram;
    try {
      prog = gl.createProgram()!;
      gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT));
      gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG));
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { console.warn("ShaderBG link:", gl.getProgramInfoLog(prog)); canvas.style.display = "none"; return; }
    } catch { return; }
    gl.useProgram(prog);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, "p");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    const U = (n: string) => gl.getUniformLocation(prog, n);
    const uRes = U("uRes"), uTime = U("uTime"), uInt = U("uIntensity"), uMode = U("uMode");
    const uAccent = U("uAccent"), uAccent2 = U("uAccent2"), uBg = U("uBg"), uMouse = U("uMouse");

    const accent = hexToRgb(cssVar("--q-accent"), [0.43, 0.55, 1.0]);
    const accent2 = hexToRgb(cssVar("--q-accent2"), [0.65, 0.55, 0.98]);
    const bg = hexToRgb(cssVar("--q-bg"), [0.02, 0.04, 0.07]);
    gl.uniform3fv(uAccent, accent); gl.uniform3fv(uAccent2, accent2); gl.uniform3fv(uBg, bg);
    gl.uniform1f(uMode, mode);
    gl.uniform1f(uInt, Math.max(0, Math.min(1, intensity / 100)) * 1.35);

    const resize = () => {
      const s = 0.55;
      canvas.width = Math.max(2, Math.floor(window.innerWidth * s));
      canvas.height = Math.max(2, Math.floor(window.innerHeight * s));
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(uRes, canvas.width, canvas.height);
    };
    resize();
    window.addEventListener("resize", resize);

    let mouse = { x: 0.5, y: 0.5 }, smouse = { x: 0.5, y: 0.5 };
    const onMouse = (e: PointerEvent) => { mouse = { x: e.clientX / window.innerWidth, y: 1 - e.clientY / window.innerHeight }; };
    window.addEventListener("pointermove", onMouse);

    let raf = 0, running = false, start = performance.now();
    const frame = (now: number) => {
      const t = (now - start) / 1000;
      smouse.x += (mouse.x - smouse.x) * 0.045;
      smouse.y += (mouse.y - smouse.y) * 0.045;
      gl.uniform1f(uTime, reduceMotion ? 8.0 : t);
      gl.uniform2f(uMouse, smouse.x, smouse.y);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (!reduceMotion) raf = requestAnimationFrame(frame);
    };
    const play = () => { if (!running) { running = true; start = performance.now() - lastT * 1000; frame(performance.now()); } };
    const stop = () => { running = false; cancelAnimationFrame(raf); };
    let lastT = 0;
    const loop = (now: number) => { lastT = (now - start) / 1000; frame(now); };
    const onVis = () => { if (document.hidden) stop(); else if (!reduceMotion) { running = false; cancelAnimationFrame(raf); start = performance.now() - lastT * 1000; running = true; raf = requestAnimationFrame(loop); } };
    document.addEventListener("visibilitychange", onVis);
    if (reduceMotion) { frame(performance.now()); }
    else { raf = requestAnimationFrame(loop); running = true; }

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onMouse);
      document.removeEventListener("visibilitychange", onVis);
      // OJO: no perder el contexto aquí — en StrictMode el efecto se remontaría sobre el mismo canvas.
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, intensity, themeKey, reduceMotion]);

  return <canvas ref={ref} className="absolute inset-0 h-full w-full" aria-hidden="true" />;
}
