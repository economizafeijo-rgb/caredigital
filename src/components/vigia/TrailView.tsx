import { useEffect, useRef } from "react";

/** Metros mostrados na tela, atualizados a cada quadro por `useOdometer`. */
export type Odometer = { meters: number; speed: number };

type Scene = {
  src: string;
  size: [number, number];
  /** Ponto de fuga da foto, de 0 a 1. */
  vp: [number, number];
  /** Distância até as laterais e altura do que fica acima (m). Céu aberto = valor alto. */
  side: number;
  top: number;
  /** De quantos em quantos metros há marca pintada no chão. */
  mark: number;
  gate: number;
};
const SCENES: Record<string, Scene> = {
  caminhada: {
    src: "/images/cenas/trilha-caminhada.webp",
    size: [1700, 1134],
    vp: [0.453, 0.575],
    side: 4,
    top: 9,
    mark: 10,
    gate: 100,
  },
  corrida: {
    src: "/images/cenas/trilha-corrida.webp",
    size: [1267, 1900],
    vp: [0.447, 0.572],
    side: 6,
    top: 60,
    mark: 10,
    gate: 100,
  },
  ciclismo: {
    src: "/images/cenas/trilha-ciclismo.webp",
    size: [1700, 1275],
    vp: [0.578, 0.645],
    side: 9,
    top: 400,
    mark: 25,
    gate: 250,
  },
};
const EYE = 1.6;

const VERT = `#version 300 es
in vec2 p;void main(){gl_Position=vec4(p,0.,1.);}`;
/* A foto vira um corredor em perspectiva: cada ponto tem uma profundidade em metros e, ao andar,
   mostra o que estava mais à frente. Duas fases se alternam para o caminho nunca acabar. */
const FRAG = `#version 300 es
precision highp float;
uniform sampler2D tex;uniform vec2 vpS,vpI,ratio;uniform float scale,dist,side,top,blur,live,dim,time,h;
out vec4 o;
vec3 at(vec2 p,float d){
  float m=p.y>0.?p.y/${EYE}:-p.y/top;
  m=max(m,abs(p.x)/side);
  vec3 c=vec3(0.);
  for(int i=0;i<4;i++){float k=1./(1.+(d+blur*float(i))*m);c+=texture(tex,(vpI+p*k)*ratio).rgb;}
  return c*.25;
}
void main(){
  vec2 s=vec2(gl_FragCoord.x,h-gl_FragCoord.y);
  vec2 p=(s-vpS)/scale;
  float P=4.5,f=fract(dist/P),g=fract(f+.5);
  vec3 c=mix(at(p,f*P),at(p,g*P),abs(2.*f-1.));
  float l=dot(c,vec3(.299,.587,.114));
  c=mix(mix(vec3(l),vec3(.55,.75,1.)*l,.5)*.62,mix(vec3(l),c,1.12),live);
  float v=smoothstep(1.25,.2,length(p*vec2(.8,1.)));
  o=vec4(c*mix(.45,1.,v)*dim,1.);
}`;

function program(gl: WebGL2RenderingContext) {
  const pr = gl.createProgram();
  for (const [type, src] of [
    [gl.VERTEX_SHADER, VERT],
    [gl.FRAGMENT_SHADER, FRAG],
  ] as const) {
    const sh = gl.createShader(type);
    if (!sh) return null;
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    gl.attachShader(pr, sh);
  }
  gl.linkProgram(pr);
  return gl.getProgramParameter(pr, gl.LINK_STATUS) ? pr : null;
}

/** Marca no chão ou pórtico, desenhados na mesma perspectiva da foto. */
function drawMark(
  c: CanvasRenderingContext2D,
  m: number,
  z: number,
  gate: boolean,
  vx: number,
  vy: number,
  f: number,
  roof: number,
) {
  const km = m % 1000 === 0;
  const s = f / z; // px por metro naquela distância
  const y = vy + EYE * s;
  const fade = Math.min(1, (z - 2.2) / 1.2) * Math.min(1, Math.max(0, (70 - z) / 25));
  if (fade <= 0) return;
  const label = km ? `${m / 1000} km` : `${m.toLocaleString("pt-BR")} m`;
  c.textAlign = "center";
  c.textBaseline = "middle";
  // Perto demais, o pórtico some para não cobrir os números.
  const clear = Math.max(0, Math.min(1, (vy - 1.1 * s - roof) / 30));
  if (gate && clear > 0) {
    const w = 2.7 * s;
    const top = vy - 1.1 * s;
    const color = km ? "#fbbf24" : "#34d399";
    c.globalAlpha = fade * clear;
    c.strokeStyle = color;
    c.lineWidth = Math.max(1, 0.09 * s);
    c.shadowColor = color;
    c.shadowBlur = Math.min(26, 0.5 * s);
    c.beginPath();
    c.moveTo(vx - w, y);
    c.lineTo(vx - w, top);
    c.lineTo(vx + w, top);
    c.lineTo(vx + w, y);
    c.stroke();
    c.shadowBlur = 0;
    const bw = 1.35 * s;
    const bh = 0.62 * s;
    c.fillStyle = km ? "#78350f" : "#064e3b";
    c.beginPath();
    c.roundRect(vx - bw, top - bh / 2, bw * 2, bh, bh * 0.25);
    c.fill();
    c.fillStyle = "#fff";
    c.font = `800 ${0.42 * s}px "Plus Jakarta Sans",Inter,sans-serif`;
    c.fillText(label, vx, top + 0.02 * s);
  }
  c.globalAlpha = fade * (gate ? 0.9 : 0.75);
  c.fillStyle = gate ? (km ? "#fde68a" : "#a7f3d0") : "#fff";
  const y2 = vy + (EYE * f) / (z + 0.16);
  const s2 = f / (z + 0.16);
  c.beginPath();
  c.moveTo(vx - 1.5 * s, y);
  c.lineTo(vx + 1.5 * s, y);
  c.lineTo(vx + 1.5 * s2, y2);
  c.lineTo(vx - 1.5 * s2, y2);
  c.fill();
  if (!gate && z < 26) {
    const flat = Math.max(0.16, (EYE / z) * 1.15);
    c.save();
    c.translate(vx, vy + (EYE * f) / (z + 0.62));
    c.scale(1, flat);
    c.font = `800 ${0.62 * s}px "Plus Jakarta Sans",Inter,sans-serif`;
    c.fillText(label, 0, 0);
    c.restore();
  }
  c.globalAlpha = 1;
}

/**
 * Caminho em primeira pessoa. Cada metro do GPS avança um metro na imagem; parado, a cena para,
 * perde a cor e só "respira".
 */
export function TrailView({
  type,
  odometer,
  live,
  cadence = 0,
  sleeping = false,
  drift = 0,
  marks = true,
  focus,
}: {
  type: string;
  odometer: { current: Odometer };
  live: boolean;
  cadence?: number;
  /** Tela bloqueada: não desenha nada, para poupar bateria. */
  sleeping?: boolean;
  /** Avanço lento, em m/s, usado antes de começar. */
  drift?: number;
  marks?: boolean;
  /** Onde o caminho some na tela, de 0 a 1. */
  focus?: [number, number];
}) {
  const photo = useRef<HTMLCanvasElement>(null);
  const over = useRef<HTMLCanvasElement>(null);
  const props = useRef({ live, cadence, sleeping, drift, marks, focus });
  props.current = { live, cadence, sleeping, drift, marks, focus };
  const scene = SCENES[type] ?? SCENES.caminhada;

  useEffect(() => {
    const cv = photo.current;
    const ov = over.current;
    const gl = cv?.getContext("webgl2", { antialias: false, powerPreference: "low-power" });
    const c = ov?.getContext("2d");
    if (!cv || !ov || !gl || !c) return undefined;
    const pr = program(gl);
    if (!pr) return undefined;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    gl.useProgram(pr);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(pr, "p");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const u = (n: string) => gl.getUniformLocation(pr, n);
    const U = {
      vpS: u("vpS"),
      vpI: u("vpI"),
      ratio: u("ratio"),
      scale: u("scale"),
      dist: u("dist"),
      side: u("side"),
      top: u("top"),
      blur: u("blur"),
      live: u("live"),
      dim: u("dim"),
      h: u("h"),
    };
    const tex = gl.createTexture();
    const img = new Image();
    let ready = false;
    let gone = false;
    img.onload = () => {
      if (gone) return;
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      ready = true;
    };
    img.src = scene.src;
    // Fora da tela não gasta bateria.
    let seen = true;
    const watch = new IntersectionObserver(([e]) => (seen = e.isIntersecting));
    watch.observe(cv);

    const aspect = scene.size[0] / scene.size[1];
    let frame = 0;
    let last = 0;
    let mix = props.current.live || props.current.drift ? 1 : 0;
    let shown = 0;
    let coast = 0;
    let slow = 0;
    const draw = (now: number) => {
      frame = requestAnimationFrame(draw);
      const q = props.current;
      if (now - last < 30 || !ready || !seen || document.hidden) return;
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (q.sleeping && shown <= 0.01) return;
      const W = cv.clientWidth;
      const H = cv.clientHeight;
      if (!W || !H) return;
      const ratio = Math.min(1.5, window.devicePixelRatio || 1);
      const w = Math.round(W * ratio);
      const h = Math.round(H * ratio);
      if (cv.width !== w || cv.height !== h) {
        cv.width = ov.width = w;
        cv.height = ov.height = h;
      }
      const on = q.live || q.drift > 0;
      mix += ((on ? 1 : 0) - mix) * Math.min(1, dt * 2);
      shown += ((q.sleeping ? 0 : 1) - shown) * Math.min(1, dt * 6);
      const speed = q.live ? odometer.current.speed : 0;
      slow += (speed - slow) * Math.min(1, dt * 2);
      coast += q.drift * dt;
      // Balanço do corpo no ritmo dos passos; parado, uma respiração lenta.
      const hz = (q.cadence || (type === "corrida" ? 165 : type === "ciclismo" ? 0 : 110)) / 60;
      const t = now / 1000;
      const bob = calm ? 0 : Math.min(1, slow / 1.2) * H * (type === "corrida" ? 0.005 : 0.003);
      const breath = calm ? 0 : (1 - mix) * Math.sin(t * 1.1) * H * 0.004;
      const vx =
        (q.focus?.[0] ?? (W >= 900 ? 0.36 : 0.5)) * W + Math.sin(Math.PI * hz * t) * bob * 0.8;
      const vy =
        (q.focus?.[1] ?? (W >= 900 ? 0.56 : 0.42)) * H -
        Math.abs(Math.sin(Math.PI * hz * t)) * bob +
        breath;
      const f = Math.max(
        vx / (scene.vp[0] * aspect),
        (W - vx) / ((1 - scene.vp[0]) * aspect),
        vy / scene.vp[1],
        (H - vy) / (1 - scene.vp[1]),
      );
      const zoom = f * (1.03 + (calm ? 0 : (1 - mix) * Math.sin(t * 1.1) * 0.006));
      const meters = odometer.current.meters;
      gl.viewport(0, 0, w, h);
      gl.uniform2f(U.vpS, vx * ratio, vy * ratio);
      gl.uniform2f(U.vpI, scene.vp[0] * aspect, scene.vp[1]);
      gl.uniform2f(U.ratio, 1 / aspect, 1);
      gl.uniform1f(U.scale, zoom * ratio);
      gl.uniform1f(U.dist, calm ? 0 : meters + coast);
      gl.uniform1f(U.side, scene.side);
      gl.uniform1f(U.top, scene.top);
      gl.uniform1f(U.blur, Math.min(0.16, slow * 0.018));
      gl.uniform1f(U.live, mix);
      gl.uniform1f(U.dim, shown);
      gl.uniform1f(U.h, h);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      c.setTransform(ratio, 0, 0, ratio, 0, 0);
      c.clearRect(0, 0, W, H);
      if (!q.marks) return;
      const first = Math.ceil((meters + 2.2) / scene.mark) * scene.mark;
      for (let m = first + scene.mark * 7; m >= first; m -= scene.mark) {
        const z = m - meters;
        if (m > 0 && z < 70) drawMark(c, m, z, m % scene.gate === 0, vx, vy, zoom, H * 0.36);
      }
      c.globalAlpha = 1;
    };
    frame = requestAnimationFrame(draw);
    return () => {
      gone = true;
      watch.disconnect();
      cancelAnimationFrame(frame);
      gl.deleteTexture(tex);
      gl.deleteBuffer(buf);
      gl.deleteProgram(pr);
    };
  }, [scene, type, odometer]);

  return (
    <div aria-hidden="true" className="nvw-trail" key={scene.src}>
      <img src={scene.src} alt="" />
      <canvas ref={photo} />
      <canvas ref={over} />
    </div>
  );
}
