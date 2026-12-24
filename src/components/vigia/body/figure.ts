import * as THREE from "three";
import { edgeTable, triTable } from "three/examples/jsm/objects/MarchingCubes.js";
import {
  buildBody,
  guessSizes,
  nearestMeasure,
  PLACE,
  ringLength,
  shaper,
  stretchOf,
  tapeRing,
  type Sex,
  type Sizes,
} from "@/lib/body-form";
import type { MeasureKey } from "@/lib/body-metrics";
import { getShared } from "../objects/engine";

export type FigureState = {
  sizes: Partial<Sizes>;
  weightKg: number | null;
  heightCm: number | null;
  selected: MeasureKey;
  /** Aproxima da parte escolhida (medição guiada). */
  close: boolean;
  dark: boolean;
};
/** Onde a etiqueta de cada medida cai na tela, em fração da largura e da altura. */
export type Spot = { key: MeasureKey; x: number; y: number; front: boolean };

const KEYS = Object.keys(PLACE) as MeasureKey[];
// A tipagem da biblioteca diz lista de listas; são duas listas de números.
const TABLES = { edgeTable, triTable } as unknown as Parameters<typeof buildBody>[1];
const TAPE_CM = 230;

function tapeTexture() {
  const el = document.createElement("canvas");
  el.width = 4096;
  el.height = 48;
  const g = el.getContext("2d")!;
  const px = el.width / TAPE_CM;
  g.fillStyle = "#facc15";
  g.fillRect(0, 0, el.width, el.height);
  g.fillStyle = "#1f2937";
  for (let i = 0; i < TAPE_CM; i++) {
    const tall = i % 10 === 0 ? 48 : i % 5 === 0 ? 20 : 11;
    g.fillRect(i * px, 0, i % 10 === 0 ? 2.4 : 1.6, tall);
  }
  g.font = "700 27px system-ui, sans-serif";
  g.textBaseline = "bottom";
  for (let i = 0; i < TAPE_CM; i += 10) if (i) g.fillText(String(i), i * px + 6, 49);
  const t = new THREE.CanvasTexture(el);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.generateMipmaps = true;
  return t;
}

/** Pele fosca de manequim com roupa de treino pintada por região, com borda nítida. */
function bodyMaterial(sex: Sex) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.62, metalness: 0 });
  const skin = { value: new THREE.Color("#c9a489") };
  const cloth = { value: new THREE.Color("#12857b") };
  const short = { value: new THREE.Color("#1f2937") };
  m.onBeforeCompile = (s) => {
    s.uniforms.uSkin = skin;
    s.uniforms.uCloth = cloth;
    s.uniforms.uShort = short;
    s.vertexShader = s.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nattribute vec3 rest;\nattribute vec3 part;\nvarying vec3 vRest;\nvarying vec3 vPart;",
      )
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvRest = rest;\nvPart = part;");
    s.fragmentShader = s.fragmentShader
      .replace(
        "#include <common>",
        "#include <common>\nvarying vec3 vRest;\nvarying vec3 vPart;\nuniform vec3 uSkin;\nuniform vec3 uCloth;\nuniform vec3 uShort;",
      )
      .replace(
        "#include <color_fragment>",
        `
        float ax = abs(vRest.x);
        float notArm = vRest.y > 1.24 ? 1. : smoothstep(.62, .56, vPart.y);
        float shorts = smoothstep(.612, .616, vRest.y) * smoothstep(1.004, 1.0, vRest.y) * notArm;
        float back = smoothstep(-.02, -.05, vRest.z);
        float neckline = mix(1.36, 1.425, back) + ax * ax * mix(6.5, 1.2, back);
        float strap = ${sex === "male" ? "mix(.158, .118, smoothstep(1.3, 1.42, vRest.y))" : "mix(.136, .1, smoothstep(1.28, 1.42, vRest.y))"};
        float top = smoothstep(.985, .989, vRest.y) * smoothstep(neckline, neckline - .003, vRest.y);
        top *= vRest.y > 1.24 ? smoothstep(strap + .003, strap, ax) : 1.;
        top *= notArm;
        float worn = max(shorts, top);
        vec3 fabric = mix(uShort, uCloth, top);
        diffuseColor.rgb = mix(uSkin, fabric, worn);
        `,
      )
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = mix(.56, .88, worn);");
  };
  return m;
}

const damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));

/** Liga o corpo a um canvas. Devolve `null` quando o aparelho não tem WebGL. */
export function mountFigure(
  canvas: HTMLCanvasElement,
  sex: Sex,
  first: FigureState,
  on: { pick: (k: MeasureKey) => void; spots: (s: Spot[]) => void },
) {
  const gl = getShared();
  const ctx = canvas.getContext("2d");
  if (!gl || !ctx) return null;
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const form = buildBody(sex, TABLES);

  const scene = new THREE.Scene();
  scene.environment = gl.env;
  scene.environmentIntensity = 0.42;
  const key = new THREE.DirectionalLight(0xfff4e8, 2.3);
  key.position.set(-2.2, 3.4, 3.2);
  const fill = new THREE.DirectionalLight(0xdbeafe, 0.5);
  fill.position.set(3, 1, 2.4);
  const rim = new THREE.DirectionalLight(0xa5f3fc, 2.2);
  rim.position.set(2.6, 2.4, -3);
  scene.add(key, fill, rim);

  const spin = new THREE.Group();
  scene.add(spin);
  const geo = new THREE.BufferGeometry();
  const pos = new THREE.BufferAttribute(new Float32Array(form.rest), 3);
  geo.setAttribute("position", pos);
  geo.setAttribute("rest", new THREE.BufferAttribute(form.rest, 3));
  geo.setAttribute("part", new THREE.BufferAttribute(form.parts, 3));
  geo.setIndex(new THREE.BufferAttribute(form.index, 1));
  const body = new THREE.Mesh(geo, bodyMaterial(sex));
  spin.add(body);

  // Sombra de contato no piso.
  const shade = document.createElement("canvas");
  shade.width = shade.height = 128;
  const sg = shade.getContext("2d")!;
  const grad = sg.createRadialGradient(64, 64, 4, 64, 64, 62);
  grad.addColorStop(0, "rgba(2,6,23,.55)");
  grad.addColorStop(1, "rgba(2,6,23,0)");
  sg.fillStyle = grad;
  sg.fillRect(0, 0, 128, 128);
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(0.95, 0.62),
    new THREE.MeshBasicMaterial({
      map: new THREE.CanvasTexture(shade),
      transparent: true,
      depthWrite: false,
    }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = 0.001;
  spin.add(floor);

  // Fita métrica: uma cinta de duas bordas mais a ponta solta na frente.
  const N = 96;
  const TAIL = 7;
  const count = N + 1 + TAIL;
  const tapeGeo = new THREE.BufferGeometry();
  const tp = new THREE.BufferAttribute(new Float32Array(count * 6), 3);
  const tuv = new THREE.BufferAttribute(new Float32Array(count * 4), 2);
  tapeGeo.setAttribute("position", tp);
  tapeGeo.setAttribute("uv", tuv);
  const ti: number[] = [];
  for (let i = 0; i < count - 1; i++)
    ti.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3);
  tapeGeo.setIndex(ti);
  const map = tapeTexture();
  const tape = new THREE.Mesh(
    tapeGeo,
    new THREE.MeshStandardMaterial({ map, roughness: 0.5, side: THREE.DoubleSide }),
  );
  tape.frustumCulled = false;
  body.frustumCulled = false;
  spin.add(tape);

  const camera = new THREE.PerspectiveCamera(24, 1, 0.1, 30);
  let state = first;
  let now: Partial<Sizes> = {};
  let goal: Sizes = form.base;
  let w = 0;
  let h = 0;
  let raf = 0;
  let before = 0;
  let visible = true;
  let yaw = calm ? 0 : -0.7;
  let yawTo = 0;
  let vel = 0;
  let wrap = calm ? 1 : 0;
  let zoom = 0;
  let look = 0.88;
  let dirty = true;
  let drag: { x: number; at: number; moved: number } | null = null;
  const anchors = new Map<MeasureKey, THREE.Vector3>();

  const target = () => {
    const s = guessSizes(form.base, state.weightKg, state.heightCm);
    for (const k of KEYS) {
      const v = state.sizes[k];
      if (v) s[k] = v;
    }
    // Cada braço e perna sem medida copia o outro lado.
    if (!state.sizes.arm_r && state.sizes.arm_l) s.arm_r = state.sizes.arm_l;
    if (!state.sizes.arm_l && state.sizes.arm_r) s.arm_l = state.sizes.arm_r;
    if (!state.sizes.thigh_r && state.sizes.thigh_l) s.thigh_r = state.sizes.thigh_l;
    if (!state.sizes.thigh_l && state.sizes.thigh_r) s.thigh_l = state.sizes.thigh_r;
    return s;
  };
  let shape = shaper(form, stretchOf(form, {}));
  const v = [0, 0, 0];
  function reshape() {
    shape = shaper(form, stretchOf(form, now));
    const { rest, parts } = form;
    const out = pos.array as Float32Array;
    for (let i = 0; i < rest.length; i += 3) {
      shape(rest[i], rest[i + 1], rest[i + 2], parts, i, v);
      out[i] = v[0];
      out[i + 1] = v[1];
      out[i + 2] = v[2];
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
    for (const k of KEYS) {
      const r = tapeRing(form, shape, k);
      const side = PLACE[k].part === "arm" || PLACE[k].part === "leg";
      // Etiqueta do tronco no lado da pessoa; nos membros, na face da frente.
      const p = side
        ? r[0]
        : r.reduce((a, b) => (b[0] * 0.9 + b[2] * 0.6 > a[0] * 0.9 + a[2] * 0.6 ? b : a));
      anchors.set(k, new THREE.Vector3(...p));
    }
    layTape();
  }
  function layTape() {
    const k = state.selected;
    const ring = tapeRing(form, shape, k);
    const len = ringLength(ring);
    const cm = now[k] ?? len * 100;
    const mid = ring.reduce(
      (a, p) => [a[0] + p[0] / N, a[1] + p[1] / N, a[2] + p[2] / N],
      [0, 0, 0],
    );
    const half = k === "neck" || PLACE[k].part === "arm" ? 0.0085 : 0.011;
    const put = (i: number, p: number[], lift: number, drop: number, u: number) => {
      const dx = p[0] - mid[0];
      const dz = p[2] - mid[2];
      const d = Math.hypot(dx, dz) || 1;
      const x = p[0] + (dx / d) * lift;
      const z = p[2] + (dz / d) * lift;
      tp.setXYZ(i * 2, x, p[1] - drop + half, z);
      tp.setXYZ(i * 2 + 1, x, p[1] - drop - half, z);
      tuv.setXY(i * 2, u / TAPE_CM, 1);
      tuv.setXY(i * 2 + 1, u / TAPE_CM, 0);
    };
    for (let i = 0; i <= N; i++) put(i, ring[i % N], 0.0035, 0, (i / N) * cm);
    for (let i = 1; i <= TAIL; i++)
      put(N + i, ring[i % N], 0.0055 + i * 0.0006, (i / TAIL) ** 2 * 0.012, cm + (i / N) * cm);
    tp.needsUpdate = true;
    tuv.needsUpdate = true;
    tapeGeo.computeVertexNormals();
  }

  const turnTo = (a: number) => {
    // Pelo caminho mais curto até o ângulo pedido.
    yawTo = yaw + (((((a - yaw) % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI)) - Math.PI);
    vel = 0;
    wake();
  };
  const tmp = new THREE.Vector3();
  function report() {
    on.spots(
      KEYS.map((k) => {
        const a = anchors.get(k)!;
        tmp.copy(a).applyMatrix4(spin.matrixWorld);
        const front =
          tmp.z > (PLACE[k].part === "trunk" || PLACE[k].part === "all" ? -0.02 : -0.06);
        tmp.project(camera);
        return { key: k, x: (tmp.x + 1) / 2, y: (1 - tmp.y) / 2, front };
      }),
    );
  }
  function frame(t: number) {
    raf = 0;
    if (!visible || !w || !h) return;
    const dt = Math.min(0.05, (t - (before || t - 16)) / 1000);
    before = t;
    let busy = false;
    // O corpo vai mudando até as medidas pedidas, sem pular.
    let moved = dirty;
    const next: Partial<Sizes> = {};
    for (const k of KEYS) {
      const a = now[k] ?? goal[k];
      const b = calm ? goal[k] : damp(a, goal[k], 7, dt);
      next[k] = Math.abs(b - goal[k]) < 0.05 ? goal[k] : b;
      if (next[k] !== a) moved = true;
      if (next[k] !== goal[k]) busy = true;
    }
    if (moved) {
      now = next;
      reshape();
      dirty = false;
    }
    if (!drag) {
      if (Math.abs(vel) > 0.02) {
        yaw += vel * dt;
        yawTo = yaw;
        vel *= Math.exp(-3.2 * dt);
        busy = true;
      } else if (Math.abs(yaw - yawTo) > 0.002) {
        yaw = calm ? yawTo : damp(yaw, yawTo, 5, dt);
        busy = true;
      }
    }
    if (wrap < 1) {
      wrap = Math.min(1, wrap + dt / 0.75);
      busy = true;
    }
    const e = 1 - (1 - wrap) ** 3;
    tapeGeo.setDrawRange(0, Math.max(1, Math.round(e * (count - 1))) * 6);
    const near = state.close ? 1 : 0;
    const eye = state.close ? PLACE[state.selected].y : 0.88;
    zoom = calm ? near : damp(zoom, near, 5, dt);
    look = calm ? eye : damp(look, eye, 5, dt);
    if (Math.abs(zoom - near) > 0.003 || Math.abs(look - eye) > 0.002) busy = true;

    spin.rotation.y = yaw;
    spin.updateMatrixWorld();
    camera.aspect = w / h;
    const tall = 1.92 - zoom * 1.02;
    const wide = 0.84 - zoom * 0.16;
    const half = Math.tan((camera.fov * Math.PI) / 360);
    const dist = Math.max(tall / 2 / half, wide / 2 / half / camera.aspect);
    camera.position.set(0, look + 0.12, dist);
    camera.lookAt(0, look, 0);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();

    const r = gl!.renderer;
    const el = r.domElement;
    if (el.width < w || el.height < h)
      r.setSize(Math.max(el.width, w), Math.max(el.height, h), false);
    r.setViewport(0, 0, w, h);
    r.setScissor(0, 0, w, h);
    r.setScissorTest(true);
    r.clear();
    r.render(scene, camera);
    ctx!.clearRect(0, 0, w, h);
    ctx!.drawImage(el, 0, el.height - h, w, h, 0, 0, w, h);
    report();
    if (busy || drag) wake();
    else before = 0;
  }
  function wake() {
    if (!raf && visible) raf = requestAnimationFrame(frame);
  }
  const resize = () => {
    const b = canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    w = canvas.width = Math.round(b.width * dpr);
    h = canvas.height = Math.round(b.height * dpr);
    wake();
  };
  const ro = new ResizeObserver(resize);
  ro.observe(canvas);
  const io = new IntersectionObserver(([x]) => {
    visible = x.isIntersecting;
    wake();
  });
  io.observe(canvas);

  const ray = new THREE.Raycaster();
  const down = (e: PointerEvent) => {
    if (e.button) return;
    drag = { x: e.clientX, at: e.timeStamp, moved: 0 };
    vel = 0;
    canvas.setPointerCapture(e.pointerId);
  };
  const move = (e: PointerEvent) => {
    if (!drag) return;
    const dx = e.clientX - drag.x;
    drag.moved += Math.abs(dx);
    const turn = dx * 0.011;
    yaw += turn;
    yawTo = yaw;
    vel = turn / Math.max(0.008, (e.timeStamp - drag.at) / 1000);
    drag.x = e.clientX;
    drag.at = e.timeStamp;
    wake();
  };
  const up = (e: PointerEvent) => {
    const d = drag;
    drag = null;
    if (!d) return;
    vel = calm || e.timeStamp - d.at > 80 ? 0 : Math.max(-7, Math.min(7, vel));
    wake();
    if (d.moved > 6 || e.type === "pointercancel") return;
    const b = canvas.getBoundingClientRect();
    ray.setFromCamera(
      new THREE.Vector2(
        ((e.clientX - b.left) / b.width) * 2 - 1,
        1 - ((e.clientY - b.top) / b.height) * 2,
      ),
      camera,
    );
    geo.computeBoundingSphere();
    const hit = ray.intersectObject(body)[0];
    if (!hit?.face) return;
    const i = hit.face.a * 3;
    const { rest, parts } = form;
    on.pick(nearestMeasure(rest[i], rest[i + 1], [parts[i], parts[i + 1], parts[i + 2]]));
  };
  canvas.addEventListener("pointerdown", down);
  canvas.addEventListener("pointermove", move);
  canvas.addEventListener("pointerup", up);
  canvas.addEventListener("pointercancel", up);

  goal = target();
  resize();

  return {
    set(next: FigureState) {
      const other = next.selected !== state.selected;
      state = next;
      goal = target();
      rim.intensity = next.dark ? 2.2 : 1.1;
      if (other) {
        layTape();
        wrap = calm ? 1 : 0;
        turnTo(PLACE[next.selected].yaw);
      }
      wake();
    },
    turnTo,
    destroy() {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerup", up);
      canvas.removeEventListener("pointercancel", up);
      geo.dispose();
      body.material.dispose();
      tapeGeo.dispose();
      map.dispose();
      tape.material.dispose();
      floor.geometry.dispose();
      floor.material.map?.dispose();
      floor.material.dispose();
    },
  };
}
export type Figure = NonNullable<ReturnType<typeof mountFigure>>;
