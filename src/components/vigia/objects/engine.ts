import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { BUILD } from "./models";

/** Objetos realistas do painel. Cada área tem o seu e o nível/quantidade vem do registro do usuário. */
export type ObjectKind =
  | "glass"
  | "mug"
  | "milk"
  | "wine"
  | "jar"
  | "pills"
  | "supplement"
  | "dumbbell"
  | "heart"
  | "moon"
  | "mannequin"
  | "thermometer"
  | "scale"
  | "balance"
  | "meal"
  | "clock"
  | "rings"
  | "salt"
  | "sugar"
  | "bread"
  | "oil"
  | "eggs";

export type Weigh = {
  /** Inclinação em radianos: positiva pende para a comida. */
  turn: number;
  /** Kcal gastas: viram pesinhos de aço no prato da esquerda. */
  burn: number;
  items: { key: string; src: string | null; kcal: number }[];
  /** Refeição em destaque. */
  pick?: string | null;
};

export type ObjectState = {
  /** 0 a 1: quanto da meta (nível do líquido, fase da lua, anéis). */
  level: number;
  color: string;
  /** Texto do visor (balança) ou quantidade de itens. */
  text?: string;
  /** Batimentos por minuto do coração. */
  bpm?: number;
  /** Balança de dois pratos do peso ao vivo. */
  weigh?: Weigh;
  /** Altura da fita no manequim, 0 (quadril) a 1 (pescoço). */
  at?: number;
};

export type Model = {
  root: THREE.Object3D;
  /** Distância da câmera e altura do olhar. */
  view: {
    dist: number;
    y: number;
    look?: number;
    /** Largura do objeto em relação à altura: um objeto fino não precisa de quadro quadrado. */
    slim?: number;
  };
  /** Movimento contínuo (batimento, ponteiros, vapor). Sem isto o objeto descansa parado. */
  alive?: boolean;
  /** `tilt` é a inclinação da superfície do líquido, em radianos. */
  update: (s: ObjectState, t: number, dt: number, tilt: THREE.Vector2, tap: number) => void;
};

type Shared = {
  renderer: THREE.WebGLRenderer;
  env: THREE.Texture;
};
let shared: Shared | null | undefined;

/** Um contexto WebGL para o app inteiro: cada quadro é copiado para o canvas do objeto. */
export function getShared(): Shared | null {
  if (shared !== undefined) return shared;
  try {
    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      premultipliedAlpha: true,
      powerPreference: "low-power",
    });
    renderer.setPixelRatio(1);
    renderer.setClearColor(0x000000, 0);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.8;
    renderer.localClippingEnabled = true;
    const pmrem = new THREE.PMREMGenerator(renderer);
    const env = pmrem.fromScene(new RoomEnvironment(), 0.03).texture;
    pmrem.dispose();
    renderer.domElement.addEventListener("webglcontextlost", () => {
      shared = undefined;
    });
    shared = { renderer, env };
  } catch {
    shared = null;
  }
  return shared;
}

function release(root: THREE.Object3D) {
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    mesh.geometry?.dispose();
    const mats = mesh.material ? [mesh.material].flat() : [];
    for (const m of mats) {
      for (const v of Object.values(m)) if (v instanceof THREE.Texture) v.dispose();
      m.dispose();
    }
  });
}

const REST_MS = 5000;

/** Liga um objeto a um canvas. Devolve `null` quando o aparelho não tem WebGL. */
export function mountObject(canvas: HTMLCanvasElement, kind: ObjectKind, first: ObjectState) {
  const gl = getShared();
  const ctx = canvas.getContext("2d");
  if (!gl || !ctx) return null;
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const scene = new THREE.Scene();
  scene.environment = gl.env;
  scene.environmentIntensity = kind === "moon" ? 0.05 : 0.6;
  const key = new THREE.DirectionalLight(0xffffff, 2.1);
  key.position.set(-2.4, 4, 3.4);
  const rim = new THREE.DirectionalLight(0xbfe9ff, 1.5);
  rim.position.set(3.2, 2.2, -2.6);
  scene.add(key, rim);

  const model = BUILD[kind]();
  if (kind === "moon") {
    rim.intensity = 0;
    key.intensity = 4.2;
  }
  const spin = new THREE.Group();
  spin.add(model.root);
  scene.add(spin);
  const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 40);

  let state = first;
  const shown = { ...first, level: calm ? first.level : 0 };
  let w = 0;
  let h = 0;
  let raf = 0;
  let before = 0;
  let awakeUntil = performance.now() + REST_MS;
  let visible = true;
  let drag: { x: number; y: number; at: number; moved: number } | null = null;
  let vel = 0;
  let angle = calm ? 0 : -0.9;
  let pitch = 0;
  let home = 0;
  let tap = 0;
  let hop = 0;
  let hopV = 0;
  const tilt = new THREE.Vector2();
  const tiltV = new THREE.Vector2();

  const draw = (now: number, dt: number) => {
    if (!w || !h) return;
    const { renderer } = gl;
    model.update(shown, now / 1000, dt, tilt, tap);
    spin.rotation.set(pitch, angle, 0);
    spin.position.y = hop;
    camera.aspect = w / h;
    // Em quadro estreito, afasta para o objeto não ser cortado.
    camera.position.set(
      0,
      model.view.y,
      model.view.dist / Math.min(1, camera.aspect / (model.view.slim ?? 1)),
    );
    camera.lookAt(0, model.view.look ?? 0, 0);
    camera.updateProjectionMatrix();
    const el = renderer.domElement;
    if (el.width < w || el.height < h)
      renderer.setSize(Math.max(el.width, w), Math.max(el.height, h), false);
    renderer.setViewport(0, 0, w, h);
    renderer.setScissor(0, 0, w, h);
    renderer.setScissorTest(true);
    renderer.clear();
    renderer.render(scene, camera);
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(el, 0, el.height - h, w, h, 0, 0, w, h);
  };

  const step = (now: number) => {
    raf = 0;
    const real = before ? (now - before) / 1000 : 0.016;
    const dt = Math.min(0.05, real);
    before = now;
    const k = 1 - Math.exp(-3.2 * dt);
    // O nível segue o relógio, não os quadros: em aparelho lento ele chega ao mesmo valor.
    shown.level += (state.level - shown.level) * (1 - Math.exp(-3.2 * Math.min(0.4, real)));
    if (Math.abs(state.level - shown.level) < 0.002) shown.level = state.level;
    shown.at = (shown.at ?? 0) + ((state.at ?? 0) - (shown.at ?? 0)) * k;
    shown.color = state.color;
    shown.text = state.text;
    shown.bpm = state.bpm;
    shown.weigh = state.weigh;
    const past = vel;
    if (!drag) {
      vel += (home - angle) * 5 * dt;
      vel *= Math.exp(-2.6 * dt);
      angle += vel * dt;
      pitch += (0 - pitch) * k;
    }
    // Líquido: mola amortecida empurrada pela aceleração do giro.
    tiltV.x += (-tilt.x * 70 - tiltV.x * 2.6) * dt + (vel - past) * 0.035;
    tiltV.y += (-tilt.y * 60 - tiltV.y * 2.4) * dt;
    tilt.addScaledVector(tiltV, dt).clampLength(0, 0.3);
    hopV += (-hop * 190 - hopV * 9) * dt;
    hop += hopV * dt;
    tap = Math.max(0, tap - dt * 1.4);
    draw(now, dt);
    if (
      visible &&
      !document.hidden &&
      (model.alive || drag || now < awakeUntil || shown.level !== state.level)
    )
      play();
  };
  function play() {
    if (!raf && !calm) raf = requestAnimationFrame(step);
  }
  const wake = () => {
    awakeUntil = performance.now() + REST_MS;
    if (calm) {
      Object.assign(shown, state);
      draw(0, 0);
      return;
    }
    if (!raf) before = 0;
    play();
  };

  const size = new ResizeObserver(() => {
    const r = canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    w = canvas.width = Math.round(r.width * dpr);
    h = canvas.height = Math.round(r.height * dpr);
    wake();
  });
  size.observe(canvas);
  const seen = new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    if (visible) wake();
  });
  seen.observe(canvas);

  const down = (e: PointerEvent) => {
    drag = { x: e.clientX, y: e.clientY, at: e.timeStamp, moved: 0 };
    canvas.setPointerCapture?.(e.pointerId);
    wake();
  };
  const move = (e: PointerEvent) => {
    if (!drag) return;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    const dt = Math.max(0.008, (e.timeStamp - drag.at) / 1000);
    drag = { x: e.clientX, y: e.clientY, at: e.timeStamp, moved: drag.moved + Math.hypot(dx, dy) };
    angle += dx * 0.014;
    pitch = Math.max(-0.25, Math.min(0.45, pitch + dy * 0.006));
    const v = Math.max(-9, Math.min(9, (dx * 0.014) / dt));
    tiltV.x += (v - vel) * 0.03;
    vel = v;
    wake();
  };
  const react = () => {
    tap = 1;
    hopV = 1.5;
    tiltV.x += 1.5 * (Math.random() < 0.5 ? -1 : 1);
    tiltV.y += 0.9;
    navigator.vibrate?.(8);
    wake();
  };
  const up = () => {
    if (!drag) return;
    const still = drag.moved < 6;
    drag = null;
    // Volta para a frente mais próxima, sem desfazer as voltas dadas.
    home = Math.round((angle + vel * 0.35) / (Math.PI * 2)) * Math.PI * 2;
    if (still) react();
    wake();
  };
  if (!calm) {
    canvas.addEventListener("nv-react", react);
    canvas.addEventListener("pointerdown", down);
    canvas.addEventListener("pointermove", move);
    canvas.addEventListener("pointerup", up);
    canvas.addEventListener("pointercancel", up);
  }
  document.addEventListener("visibilitychange", wake);

  return {
    set(next: ObjectState) {
      if (Math.abs(next.level - state.level) > 0.004) tiltV.x += 0.8;
      state = next;
      wake();
    },
    react,
    destroy() {
      cancelAnimationFrame(raf);
      size.disconnect();
      seen.disconnect();
      canvas.removeEventListener("nv-react", react);
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerup", up);
      canvas.removeEventListener("pointercancel", up);
      document.removeEventListener("visibilitychange", wake);
      release(scene);
    },
  };
}
