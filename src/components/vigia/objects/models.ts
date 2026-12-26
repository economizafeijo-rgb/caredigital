import { JAR_STEP_ML } from "./jar";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import type { Model, ObjectKind, ObjectState } from "./engine";

const V = (x: number, y: number) => new THREE.Vector2(x, y);
const TAU = Math.PI * 2;

function paint(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  const el = document.createElement("canvas");
  el.width = w;
  el.height = h;
  draw(el.getContext("2d")!);
  const t = new THREE.CanvasTexture(el);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
/** Números repetíveis: a lua e o prato não mudam a cada abertura. */
function seeded(seed: number) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}
const curve = (pts: [number, number][], n = 60) =>
  new THREE.SplineCurve(pts.map(([x, y]) => V(x, y)))
    .getPoints(n)
    .map((p) => V(Math.max(0, p.x), p.y));
const lathe = (pts: THREE.Vector2[], mat: THREE.Material, seg = 72) =>
  new THREE.Mesh(new THREE.LatheGeometry(pts, seg), mat);

/** Sombra de contato no chão. */
function ground(root: THREE.Object3D, y: number, r: number, strength = 0.5) {
  const map = paint(128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 4, 64, 64, 64);
    g.addColorStop(0, `rgba(0,0,0,${strength})`);
    g.addColorStop(0.55, `rgba(0,0,0,${strength * 0.45})`);
    g.addColorStop(1, "rgba(0,0,0,0)");
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
  });
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(r * 2, r * 2),
    new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false }),
  );
  m.rotation.x = -Math.PI / 2;
  m.position.y = y;
  m.renderOrder = -1;
  root.add(m);
}
/** Vidro: parede de trás e da frente separadas, para o líquido aparecer entre as duas. */
function glass(root: THREE.Object3D, pts: THREE.Vector2[], color = 0xffffff, opacity = 0.16) {
  const make = (side: THREE.Side) => {
    const m = new THREE.MeshPhysicalMaterial({
      color,
      transparent: true,
      opacity,
      roughness: 0.03,
      clearcoat: 1,
      clearcoatRoughness: 0.02,
      envMapIntensity: 1.7,
      side,
      depthWrite: false,
    });
    // Vidro de verdade: quase invisível de frente, marcado nas bordas e nos reflexos.
    m.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        "#include <opaque_fragment>",
        `float nvEdge = pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 2.6);
        float nvShine = max(max(totalSpecular.r, totalSpecular.g), totalSpecular.b);
        diffuseColor.a = clamp(opacity * 0.55 + nvEdge * 0.5 + smoothstep(0.25, 1.4, nvShine) * 0.75, 0.0, 0.92);
        #include <opaque_fragment>`,
      );
    };
    return m;
  };
  const back = lathe(pts, make(THREE.BackSide));
  const front = lathe(pts, make(THREE.FrontSide));
  back.renderOrder = 1;
  front.renderOrder = 6;
  root.add(back, front);
}
/** Raio interno do recipiente numa altura, pelo perfil. */
function radiusAt(pts: THREE.Vector2[], y: number) {
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    if (y >= a.y && y <= b.y && b.y > a.y) return a.x + ((b.x - a.x) * (y - a.y)) / (b.y - a.y);
  }
  return pts[pts.length - 1].x;
}
/** Líquido cortado por um plano que balança. `inner` sobe do fundo até a boca. */
function liquid(root: THREE.Object3D, inner: THREE.Vector2[], opacity: number, min = 0.06) {
  const plane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0);
  const mat = new THREE.MeshPhysicalMaterial({
    transparent: opacity < 1,
    opacity,
    roughness: 0.08,
    clearcoat: 0.6,
    side: THREE.DoubleSide,
    clippingPlanes: [plane],
    depthWrite: opacity >= 1,
  });
  const body = lathe([V(0, inner[0].y), ...inner], mat);
  body.renderOrder = 2;
  const topMat = new THREE.MeshPhysicalMaterial({
    transparent: true,
    opacity: Math.min(1, opacity + 0.22),
    roughness: 0.05,
    clearcoat: 1,
    side: THREE.DoubleSide,
  });
  const top = new THREE.Mesh(new THREE.CircleGeometry(1, 64), topMat);
  top.renderOrder = 3;
  root.add(body, top);
  const lo = inner[0].y;
  const hi = inner[inner.length - 1].y;
  const up = new THREE.Vector3();
  const point = new THREE.Vector3();
  const world = new THREE.Matrix4();
  const z = new THREE.Vector3(0, 0, 1);
  return {
    mat,
    top,
    topMat,
    height: lo,
    set(level: number, color: string, tilt: THREE.Vector2, lift = 0.25) {
      const v = level <= 0.002 ? 0 : min + Math.min(1, level) * (0.92 - min);
      const y = lo + (hi - lo) * v;
      this.height = y;
      body.visible = top.visible = v > 0;
      mat.color.set(color);
      topMat.color.set(color).lerp(new THREE.Color(0xffffff), lift);
      up.set(Math.sin(tilt.x), 1, Math.sin(tilt.y)).normalize();
      top.quaternion.setFromUnitVectors(z, up);
      top.position.set(0, y, 0);
      top.scale.setScalar(radiusAt(inner, y) * 0.992);
      root.updateWorldMatrix(true, false);
      world.copy(root.matrixWorld);
      plane.normal.copy(up).negate().transformDirection(world);
      plane.setFromNormalAndCoplanarPoint(plane.normal, point.set(0, y, 0).applyMatrix4(world));
    },
  };
}
function capsule(a: THREE.ColorRepresentation, b: THREE.ColorRepresentation, r = 0.13, len = 0.24) {
  const g = new THREE.Group();
  const half = (color: THREE.ColorRepresentation, sign: number, k: number) => {
    const pts: THREE.Vector2[] = [V(r * k, -0.01), V(r * k, len / 2)];
    for (let i = 1; i <= 12; i++) {
      const t = (i / 12) * (Math.PI / 2);
      pts.push(V(Math.cos(t) * r * k, len / 2 + Math.sin(t) * r * k));
    }
    const m = lathe(
      pts,
      new THREE.MeshPhysicalMaterial({
        color,
        roughness: 0.22,
        clearcoat: 1,
        clearcoatRoughness: 0.08,
        side: THREE.DoubleSide,
      }),
      32,
    );
    if (sign < 0) m.rotation.x = Math.PI;
    return m;
  };
  g.add(half(a, 1, 1.04), half(b, -1, 1));
  return g;
}
/** Quantas unidades mostrar, lida do texto "3/5": tomadas e programadas. */
const counts = (s: ObjectState): [number, number] => {
  const [a, b] = (s.text ?? "").split("/").map(Number);
  return [a || 0, b || 0];
};

/* ── Copo de água: vidro grosso, gelo flutuando e o fio de água quando o nível sobe ── */
function waterGlass(): Model {
  const root = new THREE.Group();
  const lo = -1.02;
  const hi = 1.14;
  /** Raio de fora numa altura: parede reta que abre de leve. */
  const wide = (y: number) => 0.5 + ((y + 1.24) / 2.44) * 0.17;
  const inside = (y: number) => wide(y) - 0.055;

  ground(root, -1.25, 1.15, 0.38);
  // Luz que atravessa a água e cai na mesa.
  const glowMat = new THREE.MeshBasicMaterial({
    map: paint(128, 128, (c) => {
      const g = c.createRadialGradient(64, 64, 2, 64, 64, 62);
      g.addColorStop(0, "rgba(255,255,255,.75)");
      g.addColorStop(0.5, "rgba(255,255,255,.22)");
      g.addColorStop(1, "rgba(255,255,255,0)");
      c.fillStyle = g;
      c.fillRect(0, 0, 128, 128);
    }),
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  });
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.8), glowMat);
  glow.rotation.set(-Math.PI / 2, 0, -0.25);
  glow.position.set(0.42, -1.245, 0.34);
  root.add(glow);

  // Parede de fora, borda arredondada e parede de dentro até o fundo.
  glass(
    root,
    [
      V(0, -1.24),
      V(0.44, -1.24),
      V(0.485, -1.22),
      V(wide(-1.18), -1.18),
      V(wide(0), 0),
      V(wide(1.17), 1.17),
      V(wide(1.19) - 0.012, 1.192),
      V(wide(1.19) - 0.036, 1.198),
      V(inside(1.17) + 0.004, 1.18),
    ],
    0xc6e3f2,
    0.05,
  );
  // Fundo maciço: escurece nas bordas como vidro grosso.
  const base = lathe(
    [V(0, -1.21), V(0.42, -1.21), V(0.47, -1.17), V(0.485, -1.08), V(0.4, -1.045), V(0, -1.06)],
    new THREE.MeshPhysicalMaterial({
      color: 0x7fb9d6,
      transparent: true,
      opacity: 0.22,
      roughness: 0.04,
      clearcoat: 1,
      envMapIntensity: 2,
      depthWrite: false,
    }),
  );
  base.renderOrder = 1;
  root.add(base);

  const steps = Array.from({ length: 13 }, (_, n) => lo + ((hi - lo) * n) / 12);
  const water = liquid(root, [V(0.4, lo - 0.02), ...steps.map((y) => V(inside(y), y))], 0.9, 0.03);
  // Água de verdade: clara no meio, cor funda só nas bordas.
  water.mat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <opaque_fragment>",
      `float nvEdge = pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 1.7);
      vec3 nvTint = diffuseColor.rgb;
      diffuseColor.a = clamp(0.5 + nvEdge * 0.45, 0.0, 0.95);
      outgoingLight = mix(nvTint * 0.95 + vec3(0.03) + outgoingLight * 0.22, nvTint * 0.45, nvEdge);
      #include <opaque_fragment>`,
    );
  };
  water.topMat.clearcoat = 0.3;
  water.topMat.envMapIntensity = 0.55;
  const meniscus = new THREE.Mesh(
    new THREE.RingGeometry(0.945, 1, 72),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6 }),
  );
  meniscus.position.z = 0.004;
  meniscus.renderOrder = 5;
  water.top.add(meniscus);
  const ripples = [0, 0.5].map((at) => {
    const m = new THREE.Mesh(
      new THREE.RingGeometry(0.93, 1, 48),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false }),
    );
    m.position.z = 0.006;
    m.renderOrder = 5;
    water.top.add(m);
    return { m, at };
  });

  // Escala gravada no vidro, nas mesmas alturas que a água alcança.
  const scale = new THREE.Mesh(
    new THREE.CylinderGeometry(wide(hi) + 0.004, wide(lo) + 0.004, hi - lo, 48, 1, true, -0.8, 1.6),
    new THREE.MeshBasicMaterial({
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      map: paint(512, 832, (c) => {
        c.fillStyle = c.strokeStyle = "#ffffff";
        c.lineCap = c.lineJoin = "round";
        c.textBaseline = "middle";
        c.font = "600 46px Inter, system-ui, sans-serif";
        for (let i = 1; i <= 4; i++) {
          const y = 832 * (1 - (0.03 + (i / 4) * 0.89));
          // Contorno escuro: legível no vidro vazio, na água e nos dois temas.
          for (const [ink, extra] of [
            ["#0d5a83", 7],
            ["#ffffff", 0],
          ] as const) {
            c.strokeStyle = ink;
            c.lineWidth = 6 + extra;
            c.beginPath();
            c.moveTo(60, y);
            c.lineTo(112, y);
            c.stroke();
            c.lineWidth = extra;
            if (extra) c.strokeText(`${i * 25}%`, 128, y + 3);
          }
          c.fillText(`${i * 25}%`, 128, y + 3);
        }
      }),
    }),
  );
  scale.position.y = (hi + lo) / 2;
  scale.renderOrder = 7;
  root.add(scale);

  // Reflexo da janela: uma faixa clara que acompanha a parede do copo.
  const shine = new THREE.Mesh(
    new THREE.CylinderGeometry(wide(1.05) + 0.006, wide(-0.95) + 0.006, 2, 12, 1, true, 0.82, 0.2),
    new THREE.MeshBasicMaterial({
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      map: paint(64, 256, (c) => {
        const g = c.createLinearGradient(0, 0, 0, 256);
        g.addColorStop(0, "rgba(255,255,255,0)");
        g.addColorStop(0.12, "rgba(255,255,255,.7)");
        g.addColorStop(0.7, "rgba(255,255,255,.32)");
        g.addColorStop(1, "rgba(255,255,255,0)");
        c.fillStyle = g;
        c.beginPath();
        c.roundRect(10, 0, 44, 256, 22);
        c.fill();
      }),
    }),
  );
  shine.position.y = 0.05;
  shine.renderOrder = 7;
  root.add(shine);

  const iceMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    emissive: 0xa9d8ee,
    emissiveIntensity: 0.35,
    transparent: true,
    opacity: 0.42,
    roughness: 0.12,
    clearcoat: 1,
    clearcoatRoughness: 0.08,
    envMapIntensity: 2.1,
    depthWrite: false,
  });
  const ice = [
    { a: 0.5, r: 0.25, size: 0.32, turn: 0.4, low: 0 },
    { a: 2.7, r: 0.24, size: 0.29, turn: 1.3, low: 0.02 },
    { a: 4.5, r: 0.23, size: 0.27, turn: 2.2, low: 0.05 },
  ].map((o) => {
    const m = new THREE.Mesh(new RoundedBoxGeometry(o.size, o.size, o.size, 4, 0.055), iceMat);
    m.renderOrder = 4;
    root.add(m);
    return { ...o, m };
  });

  const bubbleMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.6,
    roughness: 0.05,
    clearcoat: 1,
  });
  const rnd = seeded(7);
  const bubbles = Array.from({ length: 16 }, () => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.009 + rnd() * 0.013, 10, 8), bubbleMat);
    m.renderOrder = 4;
    root.add(m);
    return { m, a: rnd() * TAU, r: 0.12 + rnd() * 0.3, at: rnd(), v: 0.08 + rnd() * 0.12 };
  });

  // Fio de água: só aparece enquanto o nível sobe.
  const streamMat = new THREE.MeshPhysicalMaterial({
    color: 0x9fdcf8,
    emissive: 0x6cc4ea,
    emissiveIntensity: 0.4,
    alphaMap: paint(8, 128, (c) => {
      const g = c.createLinearGradient(0, 0, 0, 128);
      g.addColorStop(0, "#000");
      g.addColorStop(0.35, "#fff");
      g.addColorStop(1, "#fff");
      c.fillStyle = g;
      c.fillRect(0, 0, 8, 128);
    }),
    transparent: true,
    opacity: 0,
    roughness: 0.04,
    clearcoat: 1,
    envMapIntensity: 2,
    depthWrite: false,
  });
  const stream = new THREE.Mesh(
    new THREE.CylinderGeometry(0.045, 0.024, 1, 20, 1, true),
    streamMat,
  );
  stream.renderOrder = 5;
  root.add(stream);

  const tone = new THREE.Color();
  let last = -1;
  let pour = 0;
  return {
    root,
    view: { dist: 6.5, y: 1.75, look: -0.02, slim: 0.72 },
    update(s, t, dt, tilt, tap) {
      // Sem meta não há porcentagem para mostrar.
      scale.visible = s.text !== "sem-meta";
      const rise = last < 0 ? 0 : s.level - last;
      last = s.level;
      // Nível parado: o fio some em poucos quadros e nunca fica preso no descanso.
      if (rise > 0) pour += ((rise > 0.0008 ? 1 : 0) - pour) * Math.min(1, dt * 7);
      else pour = Math.max(0, pour - 0.14);
      tone.set(s.color);
      glowMat.color.copy(tone);
      glowMat.opacity = Math.min(1, s.level * 1.6) * 0.5;
      water.set(s.level, s.color, tilt, 0.28);
      water.topMat.opacity = 0.62;
      const y = water.height;
      const depth = y - lo;
      const wave = Math.max(pour, tap);
      for (const r of ripples) {
        const k = (t * 1.1 + r.at) % 1;
        r.m.scale.setScalar(0.08 + k * 0.86);
        r.m.material.opacity = (1 - k) * 0.55 * wave;
        r.m.visible = wave > 0.02;
      }
      for (const c of ice) {
        const half = c.size / 2;
        const x = Math.cos(c.a + t * 0.05) * c.r;
        const z = Math.sin(c.a + t * 0.05) * c.r;
        const bob = Math.sin(t * 1.5 + c.a * 2) * 0.012 * Math.min(1, depth * 3);
        const float = y - half * 0.62 - c.low - x * Math.tan(tilt.x) - z * Math.tan(tilt.y) + bob;
        c.m.visible = s.level > 0.02;
        c.m.position.set(x, Math.max(lo + half, float) + tap * 0.05, z);
        c.m.rotation.set(
          0.16 + tilt.y + bob * 3,
          c.turn + t * 0.05 + tap * 0.6,
          0.1 - tilt.x + bob * 2,
        );
      }
      for (const b of bubbles) {
        const k = (b.at + t * b.v * (1 + wave * 4)) % 1;
        b.m.visible = depth > 0.2;
        b.m.position.set(
          Math.cos(b.a) * b.r,
          lo + 0.04 + k * Math.max(0, depth - 0.07),
          Math.sin(b.a) * b.r,
        );
      }
      const from = 1.95;
      stream.visible = pour > 0.03;
      streamMat.opacity = pour * 0.85;
      stream.scale.set(1 + Math.sin(t * 21) * 0.07, from - y, 1 + Math.cos(t * 17) * 0.07);
      stream.position.set(0.04, (from + y) / 2, 0.02);
    },
  };
}

/* ── Xícara de café com pires e vapor ── */
function coffee(): Model {
  const root = new THREE.Group();
  const white = new THREE.MeshPhysicalMaterial({
    color: 0xf6f3ee,
    roughness: 0.2,
    clearcoat: 1,
    clearcoatRoughness: 0.05,
    side: THREE.DoubleSide,
  });
  ground(root, -0.83, 1.75);
  root.add(
    lathe(
      curve([
        [0, -0.76],
        [0.5, -0.78],
        [0.95, -0.68],
        [1.3, -0.56],
        [1.32, -0.53],
        [0.95, -0.62],
        [0.5, -0.71],
        [0, -0.71],
      ]),
      white,
    ),
  );
  const wall = curve(
    [
      [0.42, -0.7],
      [0.62, -0.5],
      [0.8, -0.05],
      [0.86, 0.45],
      [0.86, 0.5],
      [0.82, 0.5],
      [0.8, 0.42],
      [0.74, -0.03],
      [0.56, -0.44],
      [0.02, -0.56],
    ],
    80,
  );
  root.add(lathe(wall, white));
  const handle = new THREE.Mesh(
    new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3(
        [
          [0.8, 0.28],
          [1.12, 0.32],
          [1.24, 0.05],
          [1.04, -0.24],
          [0.68, -0.28],
        ].map(([x, y]) => new THREE.Vector3(x, y, 0)),
      ),
      40,
      0.07,
      14,
    ),
    white,
  );
  root.add(handle);
  const inner = [V(0.3, -0.5), V(0.56, -0.42), V(0.74, -0.03), V(0.8, 0.42)];
  const cup = liquid(root, inner, 1, 0.3);
  cup.topMat.map = paint(256, 256, (c) => {
    const g = c.createRadialGradient(128, 128, 20, 128, 128, 128);
    g.addColorStop(0, "#5a3218");
    g.addColorStop(0.72, "#4a2611");
    g.addColorStop(0.9, "#a9713c");
    g.addColorStop(1, "#c98f55");
    c.fillStyle = g;
    c.fillRect(0, 0, 256, 256);
    const r = seeded(7);
    for (let i = 0; i < 90; i++) {
      const a = r() * TAU;
      const d = 88 + r() * 36;
      c.beginPath();
      c.arc(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, 1 + r() * 4, 0, TAU);
      c.fillStyle = `rgba(226,178,124,${0.15 + r() * 0.35})`;
      c.fill();
    }
  });
  const puff = paint(64, 64, (c) => {
    const g = c.createRadialGradient(32, 32, 1, 32, 32, 32);
    g.addColorStop(0, "rgba(255,255,255,.55)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    c.fillStyle = g;
    c.fillRect(0, 0, 64, 64);
  });
  const steam = Array.from({ length: 7 }, (_, i) => {
    const m = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: puff, transparent: true, depthWrite: false }),
    );
    m.userData.p = i / 7;
    m.renderOrder = 8;
    root.add(m);
    return m;
  });
  return {
    root,
    alive: true,
    view: { dist: 6.6, y: 3, look: -0.05 },
    update(s, _t, dt, tilt, tap) {
      cup.set(Math.max(0.35, s.level), "#4a2611", tilt, 0);
      cup.topMat.color.set(0xffffff);
      for (const m of steam) {
        const p = (m.userData.p = (m.userData.p + dt * (0.22 + tap * 0.5)) % 1);
        m.position.set(Math.sin(p * 7 + m.id) * 0.16, 0.4 + p * 1.05, 0.05);
        m.scale.setScalar(0.35 + p * 0.55);
        m.material.opacity = Math.sin(p * Math.PI) * 0.3;
      }
    },
  };
}

/* ── Garrafa de leite ── */
function milkBottle(): Model {
  const root = new THREE.Group();
  const wall = curve(
    [
      [0.5, -1.18],
      [0.56, -1.1],
      [0.56, -0.4],
      [0.55, 0.2],
      [0.32, 0.72],
      [0.27, 0.95],
      [0.3, 1.08],
    ],
    70,
  );
  ground(root, -1.2, 1.15);
  glass(root, [V(0, -1.18), ...wall], 0xffffff, 0.2);
  const milk = liquid(
    root,
    wall.filter((p) => p.y > -1.12 && p.y < 0.9).map((p) => V(p.x - 0.035, p.y)),
    1,
  );
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.3, 0.035, 12, 48),
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.35,
      roughness: 0.05,
    }),
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 1.08;
  const cap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.31, 0.33, 0.12, 48),
    new THREE.MeshPhysicalMaterial({ color: 0x2f9e74, metalness: 0.65, roughness: 0.32 }),
  );
  cap.position.y = 1.15;
  root.add(ring, cap);
  return {
    root,
    view: { dist: 7, y: 1.5 },
    update(s, _t, _dt, tilt, tap) {
      milk.set(s.level, "#f4f1e8", tilt, 0.6);
      cap.position.y = 1.15 + tap * 0.12;
      cap.rotation.y = tap * 2;
    },
  };
}

/* ── Taça ── */
function wineGlass(): Model {
  const root = new THREE.Group();
  const bowl = curve(
    [
      [0.05, -0.12],
      [0.36, 0.02],
      [0.62, 0.42],
      [0.62, 0.82],
      [0.5, 1.28],
    ],
    60,
  );
  ground(root, -1.21, 1.2, 0.4);
  glass(
    root,
    [
      V(0, -1.2),
      V(0.56, -1.2),
      V(0.55, -1.17),
      V(0.14, -1.1),
      V(0.05, -0.98),
      V(0.045, -0.3),
      ...bowl,
    ],
    0xffffff,
    0.17,
  );
  const wine = liquid(
    root,
    bowl.map((p) => V(Math.max(0.02, p.x - 0.02), p.y + 0.02)),
    0.86,
  );
  return {
    root,
    view: { dist: 7, y: 1.7, look: 0.03 },
    update(s, _t, _dt, tilt) {
      wine.set(s.level * 0.7, "#7a0f2b", tilt, 0.12);
    },
  };
}

/* ── Frasco graduado ── */
function sampleJar(): Model {
  const root = new THREE.Group();
  const wall = [V(0.68, -0.98), V(0.72, -0.92), V(0.74, 0.62), V(0.7, 0.72), V(0.7, 0.86)];
  ground(root, -1.01, 1.4);
  glass(root, [V(0, -1), V(0.66, -1), ...wall], 0xf5fbff, 0.2);
  const fluid = liquid(root, [V(0.66, -0.94), V(0.69, -0.88), V(0.71, 0.66)], 0.72);
  const marks = new THREE.Mesh(
    new THREE.CylinderGeometry(0.752, 0.742, 1.5, 64, 1, true, -0.62, 1.24),
    new THREE.MeshBasicMaterial({
      transparent: true,
      depthWrite: false,
      map: paint(256, 320, (c) => {
        c.strokeStyle = c.fillStyle = "rgba(255,255,255,.92)";
        c.lineWidth = 5;
        c.font = "600 34px Inter, sans-serif";
        for (let i = 1; i <= 8; i++) {
          const y = 310 - i * 35;
          c.beginPath();
          c.moveTo(40, y);
          c.lineTo(i % 2 ? 80 : 110, y);
          c.stroke();
          if (i % 2 === 0) c.fillText(`${i * JAR_STEP_ML}`, 124, y + 12);
        }
      }),
    }),
  );
  marks.position.y = -0.16;
  marks.renderOrder = 7;
  const lid = new THREE.Mesh(
    new THREE.CylinderGeometry(0.8, 0.8, 0.26, 64),
    new THREE.MeshPhysicalMaterial({ color: 0xf7b32b, roughness: 0.38, clearcoat: 0.5 }),
  );
  lid.position.y = 0.92;
  const ridge = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.03, 0.22, 0.03),
    new THREE.MeshStandardMaterial({ color: 0xe39c14, roughness: 0.45 }),
    48,
  );
  const m4 = new THREE.Matrix4();
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * TAU;
    ridge.setMatrixAt(i, m4.makeRotationY(-a).setPosition(Math.cos(a) * 0.8, 0, Math.sin(a) * 0.8));
  }
  lid.add(ridge);
  root.add(marks, lid);
  return {
    root,
    view: { dist: 6.3, y: 1.7, look: 0.02 },
    update(s, _t, _dt, tilt, tap) {
      fluid.set(s.level, s.color, tilt, 0.2);
      // Amostra de uma única ida: sem a régua, que soma os ml do dia.
      marks.visible = s.text !== "amostra";
      lid.rotation.y = tap * 1.6;
      lid.position.y = 0.92 + tap * 0.08;
    },
  };
}

/* ── Frasco de remédio ou pote de suplemento, com cápsulas na frente ── */
function pillBottle(supplement: boolean): Model {
  const root = new THREE.Group();
  ground(root, -1.01, 2);
  const bottle = new THREE.Group();
  bottle.position.set(-0.42, 0, -0.35);
  root.add(bottle);
  const shape = supplement
    ? [
        V(0, -1),
        V(0.68, -1),
        V(0.74, -0.94),
        V(0.74, 0.42),
        V(0.66, 0.6),
        V(0.54, 0.66),
        V(0.54, 0.76),
      ]
    : [V(0, -1), V(0.54, -1), V(0.6, -0.94), V(0.6, 0.44), V(0.5, 0.6), V(0.46, 0.76)];
  if (supplement)
    bottle.add(
      lathe(
        shape,
        new THREE.MeshPhysicalMaterial({ color: 0x17181d, roughness: 0.3, clearcoat: 0.8 }),
      ),
    );
  else {
    glass(bottle, shape, 0xd9731a, 0.5);
    const r = seeded(11);
    for (let i = 0; i < 16; i++) {
      const c = capsule(0xf4f4f2, 0xe05a6d, 0.11, 0.2);
      const a = r() * TAU;
      c.position.set(
        Math.cos(a) * r() * 0.36,
        -0.84 + Math.floor(i / 5) * 0.22,
        Math.sin(a) * r() * 0.36,
      );
      c.rotation.set(r() * 3, r() * 3, r() * 3);
      bottle.add(c);
    }
  }
  const radius = supplement ? 0.746 : 0.606;
  const label = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius, supplement ? 0.95 : 0.7, 64, 1, true, -1.35, 2.9),
    new THREE.MeshStandardMaterial({
      roughness: 0.6,
      map: paint(512, 256, (c) => {
        c.fillStyle = supplement ? "#6d3fd1" : "#fbfbf8";
        c.fillRect(0, 0, 512, 256);
        c.fillStyle = supplement ? "#ffffff" : "#c93650";
        c.fillRect(0, 0, 512, supplement ? 12 : 44);
        c.font = "800 54px Inter, sans-serif";
        c.fillStyle = supplement ? "#fff" : "#1b2430";
        c.fillText(supplement ? "NextVita" : "NextVita", 140, 128);
        c.font = "600 27px Inter, sans-serif";
        c.fillStyle = supplement ? "#dccdff" : "#5b6673";
        c.fillText(supplement ? "suplemento" : "uso contínuo", 142, 170);
        c.fillStyle = supplement ? "#b797ff" : "#d5d9dd";
        for (let i = 0; i < 3; i++) c.fillRect(142, 192 + i * 16, 210 - i * 46, 7);
      }),
    }),
  );
  label.position.y = -0.26;
  label.renderOrder = 7;
  const cap = new THREE.Mesh(
    new THREE.CylinderGeometry(supplement ? 0.62 : 0.55, supplement ? 0.62 : 0.55, 0.34, 56),
    new THREE.MeshPhysicalMaterial({
      color: supplement ? 0x26272e : 0xf8f8f6,
      roughness: 0.4,
      clearcoat: 0.4,
    }),
  );
  bottle.add(label, cap);
  const [a, b] = supplement ? ["#7c4ce0", "#f3efe4"] : ["#e2475f", "#fbf7f2"];
  const spots: [number, number, number][] = [
    [0.55, 0.62, 0.4],
    [0.98, 0.2, -0.5],
    [0.1, 0.86, 1.2],
    [1.05, 0.74, 1.9],
    [-0.4, 0.8, 0.2],
    [1.36, 0.42, 0.9],
    [0.62, 1.05, -0.8],
    [-0.82, 0.62, 1.6],
  ];
  const loose = spots.map(([x, z, turn]) => {
    const g = capsule(a, b);
    g.position.set(x, -0.87, z);
    g.rotation.set(Math.PI / 2, 0, turn);
    root.add(g);
    return g;
  });
  return {
    root,
    view: { dist: 7, y: 2.1, look: -0.12 },
    update(s, _t, _dt, _tilt, tap) {
      const [taken, planned] = counts(s);
      const total = Math.min(loose.length, Math.max(planned, taken, planned ? 0 : 3));
      cap.position.y = 0.86 + tap * 0.16;
      cap.rotation.y = tap * 2.4;
      loose.forEach((g, i) => {
        g.visible = i < total;
        // Dose tomada: colorida. Pendente: translúcida.
        const on = !planned || i < taken;
        g.position.y = -0.87 + Math.sin(tap * Math.PI) * (0.22 + (i % 3) * 0.1);
        g.rotation.y = tap * (i % 2 ? 3 : -3);
        g.traverse((o) => {
          const m = (o as THREE.Mesh).material as THREE.MeshPhysicalMaterial | undefined;
          if (!m) return;
          m.transparent = !on;
          m.opacity = on ? 1 : 0.28;
        });
      });
    },
  };
}

/* ── Halter: as anilhas entram conforme a meta avança ── */
function dumbbell(): Model {
  const root = new THREE.Group();
  ground(root, -0.86, 2.1);
  const bar = new THREE.Group();
  bar.rotation.set(0, -0.5, 0);
  root.add(bar);
  const chrome = new THREE.MeshPhysicalMaterial({ color: 0xdfe5ea, metalness: 1, roughness: 0.18 });
  const iron = new THREE.MeshPhysicalMaterial({
    color: 0x1b1d22,
    roughness: 0.48,
    metalness: 0.35,
    clearcoat: 0.35,
  });
  const lie = (m: THREE.Mesh, x: number) => {
    m.rotation.z = Math.PI / 2;
    m.position.x = x;
    bar.add(m);
    return m;
  };
  lie(new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 2.7, 32), chrome), 0);
  const grip = new THREE.MeshStandardMaterial({ color: 0xaab2ba, metalness: 0.9, roughness: 0.5 });
  for (let i = -8; i <= 8; i++) {
    const g = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.012, 8, 32), grip);
    g.rotation.y = Math.PI / 2;
    g.position.x = i * 0.055;
    bar.add(g);
  }
  const accents: THREE.MeshPhysicalMaterial[] = [];
  const sizes = [0.74, 0.66, 0.54, 0.42];
  const plates = sizes.flatMap((r, i) =>
    [-1, 1].map((side) => {
      const w = 0.17;
      const pts = [
        V(0.1, -w / 2),
        V(r - 0.05, -w / 2),
        V(r, -w / 2 + 0.04),
        V(r, w / 2 - 0.04),
        V(r - 0.05, w / 2),
        V(r * 0.78, w / 2 - 0.03),
        V(r * 0.4, w / 2 - 0.03),
        V(r * 0.36, w / 2),
        V(0.1, w / 2),
      ];
      const m = lie(lathe(pts, iron), 0);
      const accent = new THREE.MeshPhysicalMaterial({ roughness: 0.4, clearcoat: 0.6 });
      accents.push(accent);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r * 0.86, 0.02, 10, 64), accent);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = -w / 2;
      m.add(ring);
      if (side > 0) m.rotation.z = -Math.PI / 2;
      m.userData = { i, side };
      return m;
    }),
  );
  for (const side of [-1, 1])
    lie(new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.1, 6), chrome), side * 0.55);
  return {
    root,
    view: { dist: 7.6, y: 2.2, look: -0.15 },
    update(s, _t, dt, _tilt, tap) {
      bar.position.y = -0.12 + Math.sin(tap * Math.PI) * 0.5;
      bar.rotation.x = tap * 1.4;
      const n = 1 + Math.round(Math.min(1, s.level) * 3);
      for (const a of accents) a.color.set(s.color);
      for (const m of plates) {
        const { i, side } = m.userData as { i: number; side: number };
        const goal = i < n ? 0.68 + i * 0.18 : 2.4;
        const x = Math.abs(m.position.x) || 2.4;
        const next = dt ? x + (goal - x) * (1 - Math.exp(-6 * dt)) : goal;
        m.position.x = next * side;
        m.visible = next < 2.1;
      }
    },
  };
}

/* ── Coração que bate no ritmo medido ── */
function heart(): Model {
  const root = new THREE.Group();
  ground(root, -1.2, 1.3, 0.45);
  const nu = 96;
  const nv = 72;
  const pos: number[] = [];
  const idx: number[] = [];
  // Superfície lisa de coração: em cada direção, procura onde a equação muda de sinal.
  const inside = (x: number, y: number, z: number) =>
    (x * x + 2.25 * z * z + y * y - 1) ** 3 - x * x * y ** 3 - 0.1125 * z * z * y ** 3 < 0;
  for (let j = 0; j <= nv; j++) {
    const v = (j / nv) * Math.PI;
    for (let i = 0; i <= nu; i++) {
      const u = (i / nu) * TAU;
      const d = [Math.sin(v) * Math.cos(u), Math.cos(v), Math.sin(v) * Math.sin(u)] as const;
      let lo = 0;
      let hi = 1.6;
      for (let n = 0; n < 22; n++) {
        const mid = (lo + hi) / 2;
        if (inside(d[0] * mid, d[1] * mid, d[2] * mid)) lo = mid;
        else hi = mid;
      }
      pos.push(d[0] * lo * 0.95, d[1] * lo * 0.95 - 0.08, d[2] * lo * 1.05);
    }
  }
  for (let j = 0; j < nv; j++)
    for (let i = 0; i < nu; i++) {
      const a = j * (nu + 1) + i;
      idx.push(a, a + nu + 1, a + 1, a + 1, a + nu + 1, a + nu + 2);
    }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const mat = new THREE.MeshPhysicalMaterial({
    color: 0xa80f22,
    roughness: 0.28,
    clearcoat: 1,
    clearcoatRoughness: 0.1,
    sheen: 0.6,
    sheenColor: new THREE.Color(0xff7a8a),
    side: THREE.DoubleSide,
  });
  const m = new THREE.Mesh(geo, mat);
  root.add(m);
  let phase = 0;
  return {
    root,
    alive: true,
    view: { dist: 6.1, y: 0.7, look: -0.05 },
    update(s, _t, dt, _tilt, tap) {
      phase = (phase + (dt * (s.bpm || 62) * (1 + tap * 0.6)) / 60) % 1;
      // Dois impulsos por ciclo, como o "tum-tá".
      const hit = (at: number, w: number) => Math.exp(-(((phase - at) / w) ** 2));
      const b = hit(0.12, 0.06) + hit(0.32, 0.07) * 0.55;
      m.scale.set(1 + b * 0.07, 1 + b * 0.05, 1 + b * 0.12);
      mat.emissive.set(0x5a0010).multiplyScalar(b * 0.6);
    },
  };
}

/* ── Lua com crateras; a parte iluminada segue as horas dormidas ── */
function moon(): Model {
  const root = new THREE.Group();
  const r = seeded(42);
  const draw = (bump: boolean) =>
    paint(1024, 512, (c) => {
      c.fillStyle = bump ? "#808080" : "#e2dfd6";
      c.fillRect(0, 0, 1024, 512);
      const rr = seeded(42);
      for (let i = 0; i < 26; i++) {
        const x = rr() * 1024;
        const y = 90 + rr() * 330;
        const s = 40 + rr() * 110;
        const g = c.createRadialGradient(x, y, 2, x, y, s);
        g.addColorStop(0, bump ? "rgba(92,92,92,.5)" : "rgba(126,124,124,.55)");
        g.addColorStop(1, "rgba(110,110,110,0)");
        c.fillStyle = g;
        c.fillRect(x - s, y - s, s * 2, s * 2);
      }
      for (let i = 0; i < 520; i++) {
        const x = rr() * 1024;
        const y = rr() * 512;
        const s = 1.5 + rr() ** 5 * 26;
        const g = c.createRadialGradient(x, y, s * 0.2, x, y, s);
        g.addColorStop(0, bump ? "rgba(46,46,46,.75)" : "rgba(120,117,112,.55)");
        g.addColorStop(0.72, bump ? "rgba(70,70,70,.6)" : "rgba(140,137,130,.4)");
        g.addColorStop(0.86, bump ? "rgba(225,225,225,.8)" : "rgba(226,223,214,.6)");
        g.addColorStop(1, "rgba(200,200,200,0)");
        c.fillStyle = g;
        c.beginPath();
        c.arc(x, y, s, 0, TAU);
        c.fill();
      }
    });
  const ball = new THREE.Mesh(
    new THREE.SphereGeometry(1, 72, 48),
    new THREE.MeshStandardMaterial({
      map: draw(false),
      bumpMap: draw(true),
      bumpScale: 1.6,
      roughness: 1,
    }),
  );
  const halo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      depthWrite: false,
      map: paint(128, 128, (c) => {
        const g = c.createRadialGradient(64, 64, 34, 64, 64, 64);
        g.addColorStop(0, "rgba(190,200,255,.42)");
        g.addColorStop(1, "rgba(190,200,255,0)");
        c.fillStyle = g;
        c.fillRect(0, 0, 128, 128);
      }),
    }),
  );
  halo.scale.setScalar(3);
  halo.position.z = -0.6;
  halo.renderOrder = -2;
  const stars = Array.from({ length: 12 }, () => {
    const s = new THREE.Sprite(
      new THREE.SpriteMaterial({ color: 0xdfe6ff, map: halo.material.map, transparent: true }),
    );
    const a = r() * TAU;
    const d = 1.2 + r() * 0.45;
    s.position.set(Math.cos(a) * d, Math.sin(a) * d, -0.4);
    s.scale.setScalar(0.09 + r() * 0.1);
    s.userData.p = r() * 9;
    root.add(s);
    return s;
  });
  root.add(ball, halo);
  // Sombra da fase: um segundo globo escuro que se afasta.
  const shade = new THREE.Mesh(
    new THREE.SphereGeometry(1.012, 64, 40),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { a: { value: 0 } },
      vertexShader:
        "varying vec3 n; void main(){ n=normalize(normalMatrix*normal); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
      fragmentShader:
        "varying vec3 n; uniform float a; void main(){ vec3 l=vec3(-cos(a),.12,sin(a)); float d=smoothstep(-.08,.22,dot(normalize(n),normalize(l))); gl_FragColor=vec4(.015,.025,.05,(1.-d)*.9); }",
    }),
  );
  root.add(shade);
  return {
    root,
    view: { dist: 7, y: 0.1 },
    update(s, t) {
      ball.rotation.y = 0.4 + t * 0.02;
      const m = shade.material as THREE.ShaderMaterial;
      m.uniforms.a.value = -0.5 + Math.min(1, s.level) * 2.05;
      for (const x of stars) x.material.opacity = 0.55 + 0.45 * Math.sin(t * 1.7 + x.userData.p);
    },
  };
}

/* ── Manequim de ateliê com fita métrica ── */
function mannequin(): Model {
  const root = new THREE.Group();
  ground(root, -1.52, 1.15, 0.5);
  const profile = curve(
    [
      [0.02, -0.72],
      [0.44, -0.7],
      [0.55, -0.5],
      [0.53, -0.22],
      [0.41, 0.12],
      [0.45, 0.42],
      [0.56, 0.72],
      [0.58, 0.92],
      [0.4, 1.12],
      [0.19, 1.2],
      [0.17, 1.42],
    ],
    90,
  );
  const linen = new THREE.MeshPhysicalMaterial({
    color: 0xe7dccb,
    roughness: 0.92,
    sheen: 0.5,
    bumpScale: 0.6,
    bumpMap: (() => {
      const t = paint(64, 64, (c) => {
        for (let y = 0; y < 64; y += 2)
          for (let x = 0; x < 64; x += 2) {
            c.fillStyle = (x + y) % 4 ? "#8a8a8a" : "#6a6a6a";
            c.fillRect(x, y, 2, 2);
          }
      });
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(12, 10);
      return t;
    })(),
  });
  const body = lathe(profile, linen);
  const torso = new THREE.Group();
  torso.scale.z = 0.68;
  torso.add(body);
  const wood = new THREE.MeshPhysicalMaterial({ color: 0x7a4a28, roughness: 0.42, clearcoat: 0.5 });
  const knob = lathe(
    curve([
      [0.18, 1.42],
      [0.2, 1.46],
      [0.1, 1.52],
      [0.09, 1.6],
      [0.02, 1.66],
    ]),
    wood,
  );
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.8, 20), wood);
  pole.position.y = -1.08;
  const base = lathe(
    curve([
      [0.02, -1.38],
      [0.12, -1.4],
      [0.5, -1.46],
      [0.52, -1.5],
      [0, -1.5],
    ]),
    wood,
  );
  root.add(torso, knob, pole, base);
  const tapeMap = paint(1024, 64, (c) => {
    c.fillStyle = "#ffd23f";
    c.fillRect(0, 0, 1024, 64);
    c.fillStyle = "#1d232b";
    c.font = "700 26px Inter, sans-serif";
    for (let i = 0; i < 64; i++) {
      c.fillRect(i * 16, 0, 2, i % 4 ? 14 : 26);
      if (i % 4 === 0) c.fillText(String(60 + i / 4), i * 16 + 6, 54);
    }
  });
  const tape = new THREE.Mesh(
    new THREE.CylinderGeometry(1, 1, 0.13, 72, 1, true),
    new THREE.MeshStandardMaterial({ map: tapeMap, roughness: 0.6, side: THREE.DoubleSide }),
  );
  root.add(tape);
  return {
    root,
    view: { dist: 7.6, y: 0.7, look: 0.05 },
    update(s, _t, _dt, _tilt, tap) {
      const y = -0.5 + (s.at ?? 0.35) * 1.75;
      const r = radiusAt(profile, y) + 0.018 + Math.sin(tap * Math.PI) * 0.07;
      tape.position.y = y;
      tape.scale.set(r, 1, r * 0.7);
      tape.rotation.y = tap * 1.2;
    },
  };
}

/* ── Termômetro de vidro ── */
function thermometer(): Model {
  const root = new THREE.Group();
  const g = new THREE.Group();
  g.rotation.z = -0.5;
  root.add(g);
  ground(root, -1.32, 1.3, 0.32);
  const tube = curve(
    [
      [0.02, -1.5],
      [0.26, -1.4],
      [0.3, -1.18],
      [0.17, -0.94],
      [0.17, 0],
      [0.17, 1.25],
      [0.12, 1.4],
      [0, 1.44],
    ],
    90,
  );
  glass(g, tube, 0xffffff, 0.24);
  const red = new THREE.MeshPhysicalMaterial({ color: 0xd61f35, roughness: 0.15, clearcoat: 1 });
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.215, 32, 24), red);
  bulb.position.y = -1.2;
  const column = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05, 0.05, 1, 20).translate(0, 0.5, 0),
    red,
  );
  column.position.y = -1.1;
  bulb.renderOrder = column.renderOrder = 2;
  const card = new THREE.Mesh(
    new THREE.PlaneGeometry(0.3, 2.1),
    new THREE.MeshStandardMaterial({
      side: THREE.DoubleSide,
      roughness: 0.7,
      map: paint(96, 672, (c) => {
        c.fillStyle = "#f7f7f2";
        c.fillRect(0, 0, 96, 672);
        c.fillStyle = "#1c2430";
        for (let i = 0; i <= 40; i++) c.fillRect(0, 20 + i * 16, i % 5 ? 20 : 34, 3);
        c.font = "700 25px Inter, sans-serif";
        for (let i = 0; i <= 8; i++) c.fillText(String(42 - i), 60, 30 + i * 80);
      }),
    }),
  );
  card.position.set(0, 0.2, -0.06);
  g.add(bulb, column, card);
  return {
    root,
    view: { dist: 6.7, y: 0.7 },
    update(s, t, _dt, _tilt, tap) {
      column.scale.y =
        0.35 +
        Math.min(1, s.level) * 1.75 +
        Math.sin(t * 1.4) * 0.01 +
        Math.sin(tap * Math.PI) * 0.3;
    },
  };
}

/* ── Balança de vidro com visor ── */
function bathScale(): Model {
  const root = new THREE.Group();
  ground(root, -0.42, 2);
  const g = new THREE.Group();
  g.rotation.x = 0.32;
  root.add(g);
  const shape = new THREE.Shape();
  const a = 1.12;
  const c = 0.28;
  shape.moveTo(-a + c, -a);
  shape.lineTo(a - c, -a).quadraticCurveTo(a, -a, a, -a + c);
  shape.lineTo(a, a - c).quadraticCurveTo(a, a, a - c, a);
  shape.lineTo(-a + c, a).quadraticCurveTo(-a, a, -a, a - c);
  shape.lineTo(-a, -a + c).quadraticCurveTo(-a, -a, -a + c, -a);
  const slab = new THREE.Mesh(
    new THREE.ExtrudeGeometry(shape, {
      depth: 0.1,
      bevelSize: 0.03,
      bevelThickness: 0.03,
      bevelSegments: 4,
    }).rotateX(-Math.PI / 2),
    new THREE.MeshPhysicalMaterial({
      color: 0x20262e,
      roughness: 0.12,
      clearcoat: 1,
      envMapIntensity: 1.4,
    }),
  );
  g.add(slab);
  const steel = new THREE.MeshPhysicalMaterial({ color: 0xd5dbe0, metalness: 1, roughness: 0.3 });
  for (const x of [-0.62, 0.62]) {
    const pad = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.75, 8, 24), steel);
    pad.scale.y = 1;
    pad.rotation.x = Math.PI / 2;
    pad.position.set(x, 0.0, 0.12);
    pad.scale.z = 0.8;
    g.add(pad);
  }
  const el = document.createElement("canvas");
  el.width = 320;
  el.height = 120;
  const pen = el.getContext("2d")!;
  const map = new THREE.CanvasTexture(el);
  map.colorSpace = THREE.SRGBColorSpace;
  const lcd = new THREE.Mesh(
    new THREE.PlaneGeometry(1.0, 0.375).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map, toneMapped: false }),
  );
  lcd.position.set(0, 0.142, -0.72);
  g.add(lcd);
  let last = "";
  return {
    root,
    view: { dist: 7, y: 3.3, look: -0.15 },
    update(s, _t, _dt, _tilt, tap) {
      const goal = Number((s.text ?? "").replace(",", "."));
      const text = !goal
        ? "--,-"
        : (goal + (tap > 0.12 ? Math.sin(tap * 26) * tap * 3 : 0)).toFixed(1).replace(".", ",");
      g.position.y = -0.2 - Math.sin(tap * Math.PI) * 0.06;
      if (text === last) return;
      last = text;
      pen.fillStyle = "#071013";
      pen.fillRect(0, 0, 320, 120);
      pen.fillStyle = "#8ff5e0";
      pen.font = "800 88px Inter, sans-serif";
      pen.textAlign = "center";
      pen.fillText(text, 140, 92);
      pen.font = "700 32px Inter, sans-serif";
      pen.fillText("kg", 286, 92);
      map.needsUpdate = true;
    },
  };
}

/* ── Refeição: prato feito com garfo e faca ── */
function mealPlate(): Model {
  const root = new THREE.Group();
  ground(root, -0.3, 2.1, 0.45);
  const china = new THREE.MeshPhysicalMaterial({
    color: 0xf7f6f2,
    roughness: 0.22,
    clearcoat: 0.8,
    clearcoatRoughness: 0.12,
    side: THREE.DoubleSide,
  });
  root.add(
    lathe(
      curve(
        [
          [0.001, -0.18],
          [0.8, -0.18],
          [0.98, -0.12],
          [1.1, -0.02],
          [1.42, 0.06],
          [1.45, 0.03],
          [1.1, -0.09],
          [0.8, -0.25],
          [0.001, -0.25],
        ],
        90,
      ),
      china,
      120,
    ),
  );
  const food = new THREE.Group();
  root.add(food);
  const r = seeded(17);
  const dummy = new THREE.Object3D();
  /** Grãos apoiados num monte arredondado. */
  const heap = (
    n: number,
    grain: THREE.BufferGeometry,
    mat: THREE.Material,
    at: [number, number],
    size: [number, number, number],
    tones: [number, number],
  ) => {
    const m = new THREE.InstancedMesh(grain, mat, n);
    const c = new THREE.Color();
    for (let i = 0; i < n; i++) {
      const a = i * 2.39996;
      const d = Math.sqrt((i + 0.5) / n);
      dummy.position.set(
        at[0] + Math.cos(a) * d * size[0],
        -0.17 + Math.sqrt(Math.max(0, 1 - d * d)) * size[1] + r() * 0.025,
        at[1] + Math.sin(a) * d * size[2],
      );
      dummy.rotation.set(r() * 0.9 - 0.45, r() * TAU, r() * 0.9 - 0.45);
      dummy.scale.setScalar(0.85 + r() * 0.3);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
      m.setColorAt(i, c.setScalar(tones[0] + r() * (tones[1] - tones[0])));
    }
    food.add(m);
  };
  const mound = (color: number, at: [number, number], size: [number, number, number]) => {
    const m = new THREE.Mesh(
      new THREE.SphereGeometry(1, 32, 16, 0, TAU, 0, Math.PI / 2),
      new THREE.MeshPhysicalMaterial({ color, roughness: 0.45, clearcoat: 0.3 }),
    );
    m.position.set(at[0], -0.18, at[1]);
    m.scale.set(...size);
    food.add(m);
  };
  // Arroz e feijão.
  mound(0xe9e3d2, [-0.42, -0.36], [0.55, 0.36, 0.5]);
  heap(
    620,
    new THREE.CapsuleGeometry(0.015, 0.05, 3, 6).rotateZ(Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0xfffbf0, roughness: 0.5 }),
    [-0.42, -0.36],
    [0.57, 0.37, 0.52],
    [0.86, 1],
  );
  mound(0x4a2013, [-0.4, 0.5], [0.52, 0.1, 0.42]);
  heap(
    130,
    new THREE.SphereGeometry(0.052, 12, 8).scale(1.4, 0.85, 0.95),
    new THREE.MeshPhysicalMaterial({ color: 0x8a3d22, roughness: 0.3, clearcoat: 0.7 }),
    [-0.4, 0.5],
    [0.48, 0.14, 0.38],
    [0.65, 1],
  );
  // Bife grelhado.
  const grill = paint(256, 256, (c) => {
    c.fillStyle = "#8d4a28";
    c.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 900; i++) {
      const v = r();
      c.fillStyle = v > 0.5 ? "rgba(196,120,70,.22)" : "rgba(60,24,10,.25)";
      c.beginPath();
      c.arc(r() * 256, r() * 256, 1 + r() * 6, 0, TAU);
      c.fill();
    }
    c.strokeStyle = "rgba(38,15,7,.8)";
    c.lineWidth = 11;
    for (let i = -4; i < 9; i++) {
      c.beginPath();
      c.moveTo(i * 44, 0);
      c.lineTo(i * 44 + 120, 256);
      c.stroke();
    }
  });
  const cut = new THREE.Shape();
  cut.moveTo(-0.5, -0.1);
  cut.bezierCurveTo(-0.5, 0.3, -0.05, 0.36, 0.2, 0.27);
  cut.bezierCurveTo(0.5, 0.2, 0.58, -0.02, 0.44, -0.2);
  cut.bezierCurveTo(0.26, -0.38, 0, -0.2, -0.2, -0.3);
  cut.bezierCurveTo(-0.38, -0.36, -0.5, -0.3, -0.5, -0.1);
  const steakGeo = new THREE.ExtrudeGeometry(cut, {
    depth: 0.08,
    bevelEnabled: true,
    bevelSize: 0.05,
    bevelThickness: 0.05,
    bevelSegments: 5,
    curveSegments: 24,
  });
  const uv = steakGeo.attributes.uv;
  const sp = steakGeo.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, sp.getX(i) * 0.85 + 0.5, sp.getY(i) * 0.85 + 0.5);
  const steak = new THREE.Mesh(
    steakGeo,
    new THREE.MeshPhysicalMaterial({
      map: grill,
      bumpMap: grill,
      bumpScale: 1.5,
      roughness: 0.5,
      clearcoat: 0.35,
      clearcoatRoughness: 0.4,
    }),
  );
  steak.rotation.set(-Math.PI / 2, 0, 0.35);
  steak.position.set(0.5, -0.1, 0.36);
  food.add(steak);
  // Folhas onduladas e tomate.
  for (let i = 0; i < 9; i++) {
    const ring = new THREE.RingGeometry(0.01, 0.3 - (i % 3) * 0.035, 40, 6);
    const p = ring.attributes.position;
    for (let k = 0; k < p.count; k++) {
      const a = Math.atan2(p.getY(k), p.getX(k));
      const d = Math.hypot(p.getX(k), p.getY(k)) / 0.3;
      p.setZ(k, d * d * (0.09 + Math.sin(a * 7 + i) * 0.045 + Math.sin(a * 13 + i * 2) * 0.02));
    }
    ring.computeVertexNormals();
    const leaf = new THREE.Mesh(
      ring,
      new THREE.MeshPhysicalMaterial({
        color: [0x5da53a, 0x7fbf4b, 0x3f8a2f][i % 3],
        roughness: 0.5,
        side: THREE.DoubleSide,
      }),
    );
    const a = i * 2.4;
    const d = 0.06 + 0.03 * i;
    leaf.position.set(0.48 + Math.cos(a) * d, -0.1 + i * 0.022, -0.44 + Math.sin(a) * d);
    leaf.rotation.set(-Math.PI / 2 + Math.sin(a) * 0.3, Math.cos(a) * 0.3, a);
    food.add(leaf);
  }
  const slice = paint(128, 128, (c) => {
    c.fillStyle = "#d63324";
    c.fillRect(0, 0, 128, 128);
    c.fillStyle = "#ee7a55";
    for (let i = 0; i < 5; i++) {
      c.save();
      c.translate(64, 64);
      c.rotate((i * TAU) / 5);
      c.beginPath();
      c.ellipse(34, 0, 17, 13, 0, 0, TAU);
      c.fill();
      c.fillStyle = "#f6cf7a";
      for (const [x, y] of [
        [28, -5],
        [37, 4],
        [41, -4],
      ]) {
        c.beginPath();
        c.ellipse(x, y, 3.2, 2, 0, 0, TAU);
        c.fill();
      }
      c.fillStyle = "#ee7a55";
      c.restore();
    }
  });
  const skin = new THREE.MeshPhysicalMaterial({ color: 0xc9281c, roughness: 0.25, clearcoat: 0.8 });
  const flesh = new THREE.MeshPhysicalMaterial({ map: slice, roughness: 0.3, clearcoat: 0.6 });
  [
    [0.3, 0.12, -0.58, 0.25],
    [0.56, 0.14, -0.34, -0.2],
    [0.72, 0.1, -0.6, 0.15],
  ].forEach(([x, y, z, t]) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.05, 40), [
      skin,
      flesh,
      flesh,
    ]);
    m.position.set(x, y, z);
    m.rotation.set(0.25, 0, t);
    food.add(m);
  });
  // Talheres de inox.
  const steel = new THREE.MeshPhysicalMaterial({
    color: 0xd5dade,
    metalness: 0.95,
    roughness: 0.2,
    envMapIntensity: 1.5,
  });
  const press = (shape: THREE.Shape) => {
    const g = new THREE.ExtrudeGeometry(shape, {
      depth: 0.025,
      bevelEnabled: true,
      bevelSize: 0.012,
      bevelThickness: 0.015,
      bevelSegments: 3,
      curveSegments: 16,
    });
    return new THREE.Mesh(g.rotateX(-Math.PI / 2), steel);
  };
  const f = new THREE.Shape();
  f.moveTo(-0.055, -1.15);
  f.quadraticCurveTo(0, -1.22, 0.055, -1.15);
  f.lineTo(0.032, 0.1);
  f.quadraticCurveTo(0.15, 0.2, 0.15, 0.42);
  f.lineTo(0.15, 0.98);
  for (const x of [0.15, 0.05, -0.05]) {
    f.lineTo(x - 0.055, 0.98);
    f.lineTo(x - 0.055, 0.5);
    f.lineTo(x - 0.1, 0.5);
    f.lineTo(x - 0.1, 0.98);
  }
  f.lineTo(-0.15, 0.98);
  f.lineTo(-0.15, 0.42);
  f.quadraticCurveTo(-0.15, 0.2, -0.032, 0.1);
  const fork = press(f);
  fork.position.set(-1.72, -0.25, 0);
  const b = new THREE.Shape();
  b.moveTo(-0.06, -1.15);
  b.quadraticCurveTo(0, -1.22, 0.06, -1.15);
  b.lineTo(0.05, -0.05);
  b.lineTo(0.09, 0.02);
  b.quadraticCurveTo(0.1, 0.75, -0.05, 1.02);
  b.lineTo(-0.05, -0.05);
  const knife = press(b);
  knife.position.set(1.72, -0.25, 0);
  root.add(fork, knife);
  return {
    root,
    view: { dist: 7, y: 5.7, look: -0.12 },
    update(_s, _t, _dt, _tilt, tap) {
      food.position.y = Math.max(0, Math.sin(tap * Math.PI * 2)) * tap * 0.22;
      fork.rotation.y = Math.sin(tap * 12) * 0.12 * tap;
      knife.rotation.y = -Math.sin(tap * 12) * 0.12 * tap;
    },
  };
}

/* ── Relógio com a hora certa do Acre ── */
function clock(): Model {
  const root = new THREE.Group();
  ground(root, -1.18, 1.4, 0.42);
  const rim = new THREE.Mesh(
    new THREE.LatheGeometry(
      curve(
        [
          [0.98, -0.12],
          [1.12, -0.1],
          [1.16, 0.02],
          [1.1, 0.13],
          [1, 0.12],
          [0.98, 0.05],
        ],
        40,
      ),
      96,
    ).rotateX(Math.PI / 2),
    new THREE.MeshPhysicalMaterial({
      color: 0xcfd6dc,
      metalness: 1,
      roughness: 0.22,
      side: THREE.DoubleSide,
    }),
  );
  const face = new THREE.Mesh(
    new THREE.CircleGeometry(1, 80),
    new THREE.MeshStandardMaterial({
      roughness: 0.65,
      map: paint(512, 512, (c) => {
        c.fillStyle = "#f8f7f2";
        c.fillRect(0, 0, 512, 512);
        c.translate(256, 256);
        c.fillStyle = "#1a222c";
        for (let i = 0; i < 60; i++) {
          c.save();
          c.rotate((i / 60) * TAU);
          c.fillRect(i % 5 ? -1.5 : -4, -240, i % 5 ? 3 : 8, i % 5 ? 14 : 28);
          c.restore();
        }
        c.font = "700 52px Inter, sans-serif";
        c.textAlign = "center";
        c.textBaseline = "middle";
        for (let i = 1; i <= 12; i++) {
          const a = (i / 12) * TAU;
          c.fillText(String(i), Math.sin(a) * 178, -Math.cos(a) * 178 + 3);
        }
      }),
    }),
  );
  const back = new THREE.Mesh(
    new THREE.CircleGeometry(1.08, 64).rotateY(Math.PI),
    new THREE.MeshPhysicalMaterial({ color: 0x9aa4ad, metalness: 0.9, roughness: 0.4 }),
  );
  back.position.z = -0.1;
  const hand = (w: number, len: number, z: number, color: number) => {
    const m = new THREE.Mesh(
      new THREE.BoxGeometry(w, len, 0.02).translate(0, len / 2 - 0.12, 0),
      new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.3 }),
    );
    m.position.z = z;
    root.add(m);
    return m;
  };
  const hh = hand(0.07, 0.62, 0.03, 0x1a222c);
  const mm = hand(0.05, 0.9, 0.055, 0x1a222c);
  const ss = hand(0.02, 0.98, 0.08, 0xe0412f);
  const pin = new THREE.Mesh(
    new THREE.CylinderGeometry(0.055, 0.055, 0.06, 24).rotateX(Math.PI / 2),
    ss.material,
  );
  pin.position.z = 0.09;
  const lens = new THREE.Mesh(
    new THREE.SphereGeometry(2.6, 48, 24, 0, TAU, 0, 0.4)
      .rotateX(Math.PI / 2)
      .translate(0, 0, -2.28),
    new THREE.MeshPhysicalMaterial({
      transparent: true,
      opacity: 0.1,
      roughness: 0.02,
      clearcoat: 1,
      envMapIntensity: 2,
      depthWrite: false,
    }),
  );
  root.add(rim, face, back, pin, lens);
  return {
    root,
    alive: true,
    view: { dist: 6.4, y: 0.5 },
    update(_s, _t, _dt, _tilt, tap) {
      const sec = ((Date.now() - 5 * 36e5) % 864e5) / 1000;
      const turn = tap * tap * TAU;
      const whole = Math.floor(sec);
      const f = sec - whole;
      // O ponteiro dos segundos pula e treme, como num relógio de quartzo.
      const jump = whole - Math.exp(-f * 18) * Math.cos(f * 40);
      ss.rotation.z = (-(jump % 60) / 60) * TAU - turn;
      mm.rotation.z = (-((sec / 60) % 60) / 60) * TAU - turn;
      hh.rotation.z = (-((sec / 3600) % 12) / 12) * TAU;
    },
  };
}

/* ── Anéis das metas do dia ── */
function rings(): Model {
  const root = new THREE.Group();
  root.rotation.x = -0.18;
  ground(root, -1.25, 1.3, 0.35);
  const colors = [0x3fe0c8, 0x38bdf8, 0xfbbf24];
  const arcs = colors.map((color, i) => {
    const r = 1.02 - i * 0.29;
    root.add(
      new THREE.Mesh(
        new THREE.TorusGeometry(r, 0.115, 20, 90),
        new THREE.MeshPhysicalMaterial({
          color,
          transparent: true,
          opacity: 0.16,
          roughness: 0.3,
          depthWrite: false,
        }),
      ),
    );
    const mat = new THREE.MeshPhysicalMaterial({
      color,
      roughness: 0.22,
      clearcoat: 1,
      clearcoatRoughness: 0.08,
    });
    const arc = new THREE.Mesh(new THREE.BufferGeometry(), mat);
    const ends = [0, 1].map(() => new THREE.Mesh(new THREE.SphereGeometry(0.12, 20, 16), mat));
    root.add(arc, ...ends);
    return { arc, ends, r, shown: -1 };
  });
  return {
    root,
    view: { dist: 6.3, y: 0.5 },
    update(s, _t, dt, _tilt, tap) {
      // Texto "80/45/60": quanto cada meta avançou, em %.
      const each = (s.text ?? "").split("/").map((v) => Number(v) / 100);
      arcs.forEach((a, i) => {
        const goal = each[i] >= 0 ? each[i] : s.level;
        const ratio = s.level > 0 ? Math.min(1, goal) : 0;
        const v =
          Math.round(Math.max(0.015, a.shown < 0 ? 0 : a.shown + (ratio - a.shown) * 0.12) * 200) /
          200;
        const near = !dt || Math.abs(ratio - v) < 0.02 ? Math.max(0.015, ratio) : v;
        a.arc.rotation.z = a.arc.rotation.x = 0;
        root.rotation.y = tap * 0.6;
        if (near === a.shown) return;
        a.shown = near;
        a.arc.geometry.dispose();
        const sweep = near * TAU * 0.999;
        a.arc.geometry = new THREE.TorusGeometry(
          a.r,
          0.12,
          20,
          Math.max(6, Math.round(near * 110)),
          sweep,
        ).rotateZ(Math.PI / 2 - sweep);
        a.ends[0].position.set(0, a.r, 0);
        a.ends[1].position.set(Math.sin(sweep) * a.r, Math.cos(sweep) * a.r, 0);
      });
    },
  };
}

/* ── Saleiro de vidro: o sal sobe até o limite do dia ── */
function saltShaker(): Model {
  const root = new THREE.Group();
  ground(root, -1.11, 1.25);
  const wall = [V(0.6, -1.08), V(0.64, -1.02), V(0.58, 0.2), V(0.5, 0.56)];
  glass(root, [V(0, -1.1), V(0.56, -1.1), ...wall], 0xf5fbff, 0.2);
  const inner = [V(0.54, -1.0), V(0.58, -0.94), V(0.53, 0.18), V(0.46, 0.5)];
  const grains = paint(256, 256, (c) => {
    c.fillStyle = "#f1f4f7";
    c.fillRect(0, 0, 256, 256);
    const r = seeded(11);
    for (let i = 0; i < 5200; i++) {
      const v = 196 + r() * 59;
      c.fillStyle = `rgb(${v},${v + 2},${v + 6})`;
      c.fillRect(r() * 256, r() * 256, 1 + r() * 2, 1 + r() * 2);
    }
  });
  grains.wrapS = grains.wrapT = THREE.RepeatWrapping;
  grains.repeat.set(3, 2);
  const white = new THREE.MeshStandardMaterial({
    map: grains,
    bumpMap: grains,
    bumpScale: 0.8,
    roughness: 0.9,
  });
  const pile = new THREE.Group();
  root.add(pile);
  let shape = -1;
  const steel = new THREE.MeshPhysicalMaterial({ color: 0xd9dee3, metalness: 1, roughness: 0.2 });
  const cap = lathe(
    curve([
      [0.53, 0.5],
      [0.55, 0.56],
      [0.54, 0.78],
      [0.46, 0.98],
      [0.24, 1.09],
      [0, 1.11],
    ]),
    steel,
  );
  const hole = new THREE.MeshBasicMaterial({ color: 0x20262c });
  for (let i = 0; i < 7; i++) {
    const a = (i / 6) * TAU;
    const d = i === 6 ? 0 : 0.17;
    const h = new THREE.Mesh(new THREE.SphereGeometry(0.026, 12, 8), hole);
    h.scale.y = 0.4;
    h.position.set(Math.cos(a) * d, d ? 1.098 : 1.112, Math.sin(a) * d);
    cap.add(h);
  }
  root.add(cap);
  // Pitada que cai ao tocar.
  const fall = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.028, 0.028, 0.028),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 }),
    70,
  );
  const m4 = new THREE.Matrix4();
  const r = seeded(3);
  const seeds = Array.from({ length: 70 }, () => [r() * TAU, r(), r()]);
  root.add(fall);
  return {
    root,
    view: { dist: 6.4, y: 1.7, look: 0 },
    update(s, _t, _dt, tilt, tap) {
      const v = Math.min(1, Math.max(0, s.level));
      const key = Math.round(v * 60);
      if (key !== shape) {
        shape = key;
        pile.children.forEach((c) => (c as THREE.Mesh).geometry.dispose());
        pile.clear();
        const top = -1 + 1.42 * (key / 60);
        if (key > 0) {
          const side = inner.filter((p) => p.y < top);
          const edge = radiusAt(inner, top);
          pile.add(
            lathe(
              [
                V(0, inner[0].y),
                ...side,
                V(edge, top),
                V(edge * 0.55, top + 0.07),
                V(0, top + 0.12),
              ],
              white,
            ),
          );
        }
      }
      root.rotation.z = tilt.x * 0.25 + Math.sin(tap * 18) * tap * 0.12;
      cap.rotation.y = tap * 1.2;
      fall.visible = tap > 0.02;
      if (!fall.visible) return;
      const go = 1 - tap;
      seeds.forEach(([a, b, c], i) => {
        const far = 0.3 + b * 0.75;
        const y = Math.max(-1.09, 1.1 + go * 1.5 * (0.5 + c) - go * go * 7);
        fall.setMatrixAt(
          i,
          m4
            .makeRotationY(a + go * 6)
            .setPosition(
              Math.cos(a) * far * Math.min(1, go * 1.6),
              y,
              Math.sin(a) * far * Math.min(1, go * 1.6),
            ),
        );
      });
      fall.instanceMatrix.needsUpdate = true;
    },
  };
}

/* ── Torrões de açúcar empilhados num pires ── */
function sugarCubes(): Model {
  const root = new THREE.Group();
  ground(root, -0.86, 1.7);
  root.add(
    lathe(
      curve([
        [0, -0.82],
        [0.6, -0.83],
        [1.05, -0.74],
        [1.38, -0.6],
        [1.4, -0.57],
        [1.05, -0.68],
        [0.6, -0.76],
        [0, -0.76],
      ]),
      new THREE.MeshPhysicalMaterial({
        color: 0x2f5d73,
        roughness: 0.18,
        clearcoat: 1,
        clearcoatRoughness: 0.05,
        side: THREE.DoubleSide,
      }),
    ),
  );
  const grain = paint(128, 128, (c) => {
    c.fillStyle = "#fbf8f1";
    c.fillRect(0, 0, 128, 128);
    const r = seeded(23);
    for (let i = 0; i < 2600; i++) {
      const v = 214 + r() * 41;
      c.fillStyle = `rgb(${v},${v - 3},${v - 9})`;
      c.fillRect(r() * 128, r() * 128, 1 + r() * 2, 1 + r() * 2);
    }
  });
  const mat = new THREE.MeshStandardMaterial({
    map: grain,
    bumpMap: grain,
    bumpScale: 1.4,
    roughness: 0.82,
  });
  const S = 0.36;
  const geo = new THREE.BoxGeometry(S, S, S);
  const r = seeded(9);
  // Pirâmide 3×3, 2×2 e 1: a última fica no alto quando o limite do dia é atingido.
  const spots: [number, number, number][] = [];
  for (const [side, row] of [
    [3, 0],
    [2, 1],
    [1, 2],
  ])
    for (let x = 0; x < side; x++)
      for (let z = 0; z < side; z++)
        spots.push([
          (x - (side - 1) / 2) * (S + 0.03),
          -0.57 + row * (S + 0.004),
          (z - (side - 1) / 2) * (S + 0.03),
        ]);
  const cubes = spots.map((p) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(...p);
    m.rotation.y = (r() - 0.5) * 0.34;
    root.add(m);
    return { m, y: p[1], turn: m.rotation.y, on: 0 };
  });
  return {
    root,
    view: { dist: 6, y: 2.3, look: -0.12 },
    update(s, _t, dt, tilt, tap) {
      const n = s.level <= 0 ? 0 : Math.max(1, Math.round(Math.min(1, s.level) * cubes.length));
      cubes.forEach((c, i) => {
        c.on += ((i < n ? 1 : 0) - c.on) * (dt ? 1 - Math.exp(-9 * dt) : 1);
        c.m.visible = c.on > 0.02;
        const jump = Math.max(0, Math.sin(tap * Math.PI * 2 + i * 0.5)) * tap * (0.14 + i * 0.018);
        c.m.position.y = c.y + (1 - c.on) * 1.5 + jump;
        c.m.rotation.y = c.turn + tilt.x * 0.4 + jump * 2;
        c.m.rotation.z = jump * 1.3;
      });
    },
  };
}

/* ── Pão fatiado: uma fatia por parte da meta de carboidrato ── */
function breadSlices(): Model {
  const root = new THREE.Group();
  ground(root, -0.86, 1.7);
  const wood = paint(256, 256, (c) => {
    c.fillStyle = "#a9713f";
    c.fillRect(0, 0, 256, 256);
    const r = seeded(31);
    for (let i = 0; i < 90; i++) {
      const y = r() * 256;
      c.strokeStyle = `rgba(${70 + r() * 40},${36 + r() * 20},14,${0.08 + r() * 0.2})`;
      c.lineWidth = 0.6 + r() * 2;
      c.beginPath();
      c.moveTo(0, y);
      c.bezierCurveTo(80, y + r() * 14 - 7, 170, y + r() * 14 - 7, 256, y + r() * 8 - 4);
      c.stroke();
    }
  });
  const board = new THREE.Mesh(
    new THREE.CylinderGeometry(1.42, 1.42, 0.13, 72),
    new THREE.MeshPhysicalMaterial({ map: wood, roughness: 0.5, clearcoat: 0.25 }),
  );
  board.position.y = -0.79;
  root.add(board);
  const outline = new THREE.Shape();
  outline.moveTo(-0.5, -0.5);
  outline.lineTo(0.5, -0.5);
  outline.quadraticCurveTo(0.58, -0.5, 0.57, -0.4);
  outline.lineTo(0.55, 0.12);
  outline.bezierCurveTo(0.82, 0.22, 0.74, 0.62, 0.36, 0.6);
  outline.quadraticCurveTo(0, 0.7, -0.36, 0.6);
  outline.bezierCurveTo(-0.74, 0.62, -0.82, 0.22, -0.55, 0.12);
  outline.lineTo(-0.57, -0.4);
  outline.quadraticCurveTo(-0.58, -0.5, -0.5, -0.5);
  const crumb = paint(256, 256, (c) => {
    c.fillStyle = "#f0d9ac";
    c.fillRect(0, 0, 256, 256);
    const r = seeded(17);
    for (let i = 0; i < 900; i++) {
      c.fillStyle = r() > 0.45 ? "rgba(196,150,88,.28)" : "rgba(255,246,222,.5)";
      c.beginPath();
      c.ellipse(r() * 256, r() * 256, 1 + r() * 4, 1 + r() * 2.6, r() * 3, 0, TAU);
      c.fill();
    }
  });
  crumb.wrapS = crumb.wrapT = THREE.RepeatWrapping;
  crumb.offset.set(0.5, 0.5);
  crumb.repeat.set(0.75, 0.75);
  const geo = new THREE.ExtrudeGeometry(outline, {
    depth: 0.15,
    bevelSize: 0.035,
    bevelThickness: 0.03,
    bevelSegments: 4,
    curveSegments: 24,
  });
  const mats = [
    new THREE.MeshStandardMaterial({ map: crumb, bumpMap: crumb, bumpScale: 1.6, roughness: 0.95 }),
    new THREE.MeshStandardMaterial({ color: 0x9a5a22, roughness: 0.72 }),
  ];
  const slices = Array.from({ length: 6 }, (_, i) => {
    const m = new THREE.Mesh(geo, mats);
    m.scale.setScalar(0.98);
    root.add(m);
    return { m, z: 0.62 - i * 0.26, on: 0 };
  });
  return {
    root,
    view: { dist: 6.2, y: 1.9, look: -0.12 },
    update(s, _t, dt, tilt, tap) {
      const n = s.level <= 0 ? 0 : Math.max(1, Math.round(Math.min(1, s.level) * slices.length));
      slices.forEach((c, i) => {
        c.on += ((i < n ? 1 : 0) - c.on) * (dt ? 1 - Math.exp(-8 * dt) : 1);
        c.m.visible = c.on > 0.02;
        const jump = Math.max(0, Math.sin(tap * Math.PI * 2 - i * 0.6)) * tap * 0.2;
        c.m.position.set(0, -0.2 + (1 - c.on) * 1.3 + jump, c.z);
        c.m.rotation.set(-0.2 - tilt.y * 0.4, 0, tilt.x * 0.3);
      });
    },
  };
}

/* ── Garrafa de óleo ── */
function oilBottle(): Model {
  const root = new THREE.Group();
  ground(root, -1.21, 1.15);
  const body = curve(
    [
      [0.5, -1.18],
      [0.54, -1.08],
      [0.54, 0.1],
      [0.46, 0.42],
      [0.2, 0.68],
      [0.17, 1.02],
    ],
    70,
  );
  glass(root, [V(0, -1.2), V(0.46, -1.2), ...body], 0xf7ffe9, 0.2);
  const oil = liquid(
    root,
    body.filter((p) => p.y < 0.66).map((p) => V(Math.max(0.02, p.x - 0.045), p.y + 0.05)),
    0.82,
  );
  const cork = new THREE.Mesh(
    new THREE.CylinderGeometry(0.17, 0.145, 0.3, 32),
    new THREE.MeshStandardMaterial({ color: 0xb98a58, roughness: 0.9 }),
  );
  cork.position.y = 1.12;
  root.add(cork);
  return {
    root,
    view: { dist: 6.8, y: 1.5, look: 0 },
    update(s, _t, _dt, tilt, tap) {
      oil.set(s.level, "#d9a514", tilt, 0.25);
      cork.position.y = 1.12 + tap * 0.25;
      cork.rotation.y = tap * 3;
    },
  };
}

/* ── Ovos na cartela: seis completam a meta de proteína ── */
function eggCarton(): Model {
  const root = new THREE.Group();
  ground(root, -0.72, 1.9);
  const pulp = paint(256, 256, (c) => {
    c.fillStyle = "#8f8b84";
    c.fillRect(0, 0, 256, 256);
    const r = seeded(41);
    for (let i = 0; i < 2600; i++) {
      const v = 112 + r() * 60;
      c.fillStyle = `rgba(${v},${v - 4},${v - 11},.5)`;
      c.fillRect(r() * 256, r() * 256, 1 + r() * 5, 1);
    }
  });
  const card = new THREE.MeshStandardMaterial({
    map: pulp,
    bumpMap: pulp,
    bumpScale: 1.2,
    roughness: 0.96,
    side: THREE.DoubleSide,
  });
  const cup = curve([
    [0, -0.68],
    [0.26, -0.68],
    [0.34, -0.6],
    [0.45, -0.2],
    [0.52, -0.14],
  ]);
  const shell = curve(
    [
      [0.001, -0.52],
      [0.2, -0.47],
      [0.36, -0.26],
      [0.4, -0.02],
      [0.33, 0.27],
      [0.17, 0.48],
      [0.001, 0.54],
    ],
    48,
  );
  const r = seeded(5);
  const eggs = [0, 1, 2, 3, 4, 5].map((i) => {
    const x = ((i % 3) - 1) * 0.96;
    const z = i < 3 ? 0.46 : -0.46;
    const c = lathe(cup, card);
    c.position.set(x, 0, z);
    root.add(c);
    const tone = new THREE.Color().setHSL(0.065 + r() * 0.012, 0.48, 0.6 + r() * 0.08);
    const m = lathe(
      shell,
      new THREE.MeshPhysicalMaterial({ color: tone, roughness: 0.52, clearcoat: 0.18 }),
    );
    m.position.set(x, 0, z);
    m.rotation.set((r() - 0.5) * 0.16, r() * TAU, (r() - 0.5) * 0.16);
    root.add(m);
    return { m, tip: m.rotation.z, on: 0 };
  });
  const rim = new THREE.Mesh(new THREE.BoxGeometry(2.96, 0.05, 1.98), card);
  rim.position.y = -0.2;
  root.add(rim);
  return {
    root,
    view: { dist: 7, y: 2.9, look: -0.1 },
    update(s, _t, dt, tilt, tap) {
      const n = s.level <= 0 ? 0 : Math.max(1, Math.round(Math.min(1, s.level) * eggs.length));
      eggs.forEach((e, i) => {
        e.on += ((i < n ? 1 : 0) - e.on) * (dt ? 1 - Math.exp(-8 * dt) : 1);
        e.m.visible = e.on > 0.02;
        const jump = Math.max(0, Math.sin(tap * Math.PI * 2 + i * 0.7)) * tap * 0.3;
        e.m.position.y = 0.06 + (1 - e.on) * 1.4 + jump;
        e.m.rotation.z = e.tip + tilt.x * 0.2 + jump * 0.5;
      });
    },
  };
}

/** Peso ao vivo: cada pesinho de aço vale isto em kcal gastas. */
const WEIGHT_KCAL = 200;
/** Lugares das refeições no prato: três na frente, três atrás e duas em cima. */
const FOOD_SPOTS = [
  [0, 0, 0.2],
  [-0.25, 0.01, 0.12],
  [0.25, 0.01, 0.12],
  [-0.13, 0.13, -0.04],
  [0.13, 0.13, -0.04],
  [0, 0.27, -0.12],
  [-0.27, 0.22, -0.16],
  [0.27, 0.22, -0.16],
];
/** Balança de dois pratos: pesos de aço (o que o corpo gastou) contra as refeições do dia. */
function balance(): Model {
  const root = new THREE.Group();
  ground(root, -1.17, 1.6, 0.55);
  const metal = (color: string, roughness: number) =>
    new THREE.MeshPhysicalMaterial({ color, metalness: 1, roughness, clearcoat: 0.5 });
  const steel = metal("#dbe4ee", 0.16);
  const gold = metal("#d8a64a", 0.2);
  const dish = metal("#e2b35c", 0.24);
  dish.side = THREE.DoubleSide;
  const dark = new THREE.MeshPhysicalMaterial({
    color: "#16202d",
    metalness: 0.35,
    roughness: 0.25,
    clearcoat: 1,
  });

  const base = lathe(
    [
      V(0, -1.16),
      V(0.66, -1.16),
      V(0.7, -1.13),
      V(0.7, -1.08),
      V(0.66, -1.05),
      V(0.2, -1.0),
      V(0, -1),
    ],
    dark,
  );
  const glow = new THREE.Mesh(
    new THREE.TorusGeometry(0.6, 0.012, 10, 90),
    new THREE.MeshBasicMaterial({ color: "#2dd4bf", toneMapped: false }),
  );
  glow.rotation.x = Math.PI / 2;
  glow.position.y = -1.035;
  const column = lathe(
    curve([
      [0.2, -1.01],
      [0.1, -0.9],
      [0.065, -0.6],
      [0.05, 0],
      [0.045, 0.45],
      [0.075, 0.6],
    ]),
    steel,
  );
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.022, 14, 40), gold);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = -0.62;
  root.add(base, glow, column, collar);

  const TOP = 0.66;
  const ARM = 1.12;
  // Mostrador: o ponteiro cai para o lado do ganho (direita) ou da perda (esquerda).
  const face = paint(512, 256, (c) => {
    c.translate(256, 250);
    const arc = (r: number, a: number, b: number, w: number, color: string) => {
      c.beginPath();
      c.arc(0, 0, r, a, b);
      c.lineWidth = w;
      c.strokeStyle = color;
      c.stroke();
    };
    c.beginPath();
    c.arc(0, 0, 246, Math.PI * 1.14, Math.PI * 1.86);
    c.lineTo(0, 0);
    c.closePath();
    c.fillStyle = "#0f1a28";
    c.fill();
    arc(214, Math.PI * 1.17, Math.PI * 1.47, 22, "#0ea5e9");
    arc(214, Math.PI * 1.475, Math.PI * 1.525, 22, "#14b8a6");
    arc(214, Math.PI * 1.53, Math.PI * 1.83, 22, "#f59e0b");
    for (let i = -10; i <= 10; i++) {
      const a = Math.PI * 1.5 + i * 0.1;
      const long = i % 5 === 0;
      c.beginPath();
      c.moveTo(Math.cos(a) * 192, Math.sin(a) * 192);
      c.lineTo(Math.cos(a) * (long ? 164 : 178), Math.sin(a) * (long ? 164 : 178));
      c.lineWidth = long ? 7 : 4;
      c.strokeStyle = "#e2e8f0";
      c.stroke();
    }
  });
  const dial = new THREE.Mesh(
    new THREE.PlaneGeometry(1.16, 0.58),
    new THREE.MeshBasicMaterial({
      map: face,
      transparent: true,
      side: THREE.DoubleSide,
      toneMapped: false,
    }),
  );
  dial.position.set(0, TOP + 0.28, -0.05);
  const needle = new THREE.Group();
  const hand = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.46, 12), metal("#ff5a4f", 0.35));
  hand.position.y = 0.25;
  needle.add(hand);
  needle.position.set(0, TOP, 0.03);
  root.add(dial, needle);

  const beam = new THREE.Group();
  beam.position.set(0, TOP, 0.06);
  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.05, ARM, 24), steel);
    arm.rotation.z = (-side * Math.PI) / 2;
    arm.position.x = (side * ARM) / 2;
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.052, 24, 18), gold);
    tip.position.x = side * ARM;
    beam.add(arm, tip);
  }
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.12, 40), gold);
  hub.rotation.x = Math.PI / 2;
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.055, 24, 18), steel);
  cap.position.z = 0.06;
  beam.add(hub, cap);
  root.add(beam);

  const DROP = 0.98;
  const RIM = 0.5;
  const makePan = () => {
    const pan = new THREE.Group();
    const bowl = lathe(
      curve([
        [0, -DROP - 0.1],
        [0.26, -DROP - 0.09],
        [0.43, -DROP - 0.04],
        [RIM, -DROP + 0.03],
      ]),
      dish,
    );
    const rim = new THREE.Mesh(new THREE.TorusGeometry(RIM, 0.014, 12, 80), gold);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = -DROP + 0.03;
    pan.add(bowl, rim);
    const from = new THREE.Vector3(0, -0.03, 0);
    for (let i = 0; i < 3; i++) {
      const a = Math.PI / 2 + (i * TAU) / 3 + Math.PI;
      const to = new THREE.Vector3(Math.cos(a) * RIM, -DROP + 0.03, Math.sin(a) * RIM);
      const line = new THREE.Mesh(
        new THREE.CylinderGeometry(0.007, 0.007, from.distanceTo(to), 6),
        steel,
      );
      line.position.copy(from).add(to).multiplyScalar(0.5);
      line.quaternion.setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        to.clone().sub(from).normalize(),
      );
      pan.add(line);
    }
    root.add(pan);
    return pan;
  };
  const left = makePan();
  const right = makePan();
  const FLOOR = -DROP - 0.075;

  const slug = new THREE.LatheGeometry(
    [
      V(0, 0),
      V(0.1, 0),
      V(0.108, 0.012),
      V(0.108, 0.15),
      V(0.098, 0.165),
      V(0.04, 0.165),
      V(0.034, 0.19),
      V(0, 0.195),
    ],
    36,
  );
  const weights = Array.from({ length: 14 }, (_, i) => {
    const m = new THREE.Mesh(slug, steel);
    const k = i % 7;
    const a = (k * TAU) / 6 + Math.PI / 6;
    m.position.set(
      k === 6 ? 0 : Math.cos(a) * 0.23,
      FLOOR + (k === 6 ? 0 : 0.012) + (i > 6 ? 0.185 : 0),
      k === 6 ? 0 : Math.sin(a) * 0.23,
    );
    left.add(m);
    return m;
  });
  const flameMap = paint(128, 192, (c) => {
    const drop = (s: number, stops: [number, string][]) => {
      const g = c.createLinearGradient(0, 184, 0, 184 - 170 * s);
      stops.forEach(([p, color]) => g.addColorStop(p, color));
      c.fillStyle = g;
      c.beginPath();
      c.moveTo(64, 184 - 172 * s);
      c.bezierCurveTo(
        64 + 8 * s,
        184 - 120 * s,
        64 + 52 * s,
        184 - 90 * s,
        64 + 48 * s,
        184 - 46 * s,
      );
      c.bezierCurveTo(64 + 46 * s, 184 - 10 * s, 64 + 20 * s, 184, 64, 184);
      c.bezierCurveTo(64 - 20 * s, 184, 64 - 46 * s, 184 - 10 * s, 64 - 48 * s, 184 - 46 * s);
      c.bezierCurveTo(64 - 50 * s, 184 - 80 * s, 64 - 14 * s, 184 - 100 * s, 64, 184 - 172 * s);
      c.fill();
    };
    c.filter = "blur(2px)";
    drop(1, [
      [0, "#0369a1"],
      [0.5, "#0ea5e9"],
      [1, "#7dd3fc"],
    ]);
    drop(0.58, [
      [0, "#38bdf8"],
      [0.6, "#bae6fd"],
      [1, "#ffffff"],
    ]);
  });
  const flame = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: flameMap,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  flame.center.set(0.5, 0.05);
  left.add(flame);

  type Disc = {
    mesh: THREE.Group;
    y: number;
    v: number;
    wait: number;
    size: number;
    big: number;
    down: boolean;
    out: boolean;
  };
  const discs = new Map<string, Disc>();
  const loader = new THREE.TextureLoader();
  const plate = () =>
    paint(128, 128, (c) => {
      c.fillStyle = "#f59e0b";
      c.fillRect(0, 0, 128, 128);
      c.beginPath();
      c.arc(64, 64, 38, 0, TAU);
      c.fillStyle = "#fff7e6";
      c.fill();
      c.beginPath();
      c.arc(64, 64, 24, 0, TAU);
      c.strokeStyle = "#f3c777";
      c.lineWidth = 5;
      c.stroke();
    });
  const makeDisc = (src: string | null) => {
    const g = new THREE.Group();
    const side = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.3, 44), gold);
    side.rotation.x = Math.PI / 2;
    const map = src ? loader.load(src) : plate();
    map.colorSpace = THREE.SRGBColorSpace;
    const front = new THREE.Mesh(
      new THREE.CircleGeometry(0.9, 44),
      new THREE.MeshBasicMaterial({ map, toneMapped: false }),
    );
    front.position.z = 0.156;
    g.add(side, front);
    g.rotation.x = -0.22;
    right.add(g);
    return g;
  };

  let turn = 0;
  let speed = 0;
  let sway = 0;
  let swayV = 0;
  let burn = 0;
  let wasTap = 0;
  let first = true;

  return {
    root,
    alive: true,
    view: { dist: 5.7, y: 0.7, look: 0.03, slim: 1.5 },
    update(s, t, dt, _tilt, tap) {
      const w = s.weigh ?? { turn: 0, burn: 0, items: [] };
      const still = dt === 0;
      if (tap > wasTap) speed += 1.1;
      wasTap = tap;

      // Refeições: as novas caem no prato, as que saíram do horário escolhido somem.
      const show = w.items.slice(-FOOD_SPOTS.length);
      const alive = new Set(show.map((i) => i.key));
      show.forEach((item, i) => {
        let d = discs.get(item.key);
        if (!d) {
          d = {
            mesh: makeDisc(item.src),
            y: 1.5,
            v: 0,
            wait: first ? 0.25 + i * 0.16 : 0,
            size: 0,
            big: 1,
            down: false,
            out: false,
          };
          discs.set(item.key, d);
        }
        d.out = false;
        const [x, y, z] = FOOD_SPOTS[i];
        const r = 0.12 + 0.075 * Math.min(1, item.kcal / 700);
        d.mesh.position.x = x;
        d.mesh.position.z = z;
        d.mesh.userData.y = FLOOR + 0.02 + y + r;
        d.size = r;
        d.big += ((w.pick === item.key ? 1.45 : 1) - d.big) * (still ? 1 : 1 - Math.exp(-9 * dt));
      });
      for (const [key, d] of discs) {
        if (!alive.has(key)) {
          d.out = true;
          d.size *= still ? 0 : Math.exp(-9 * dt);
          if (d.size < 0.01) {
            right.remove(d.mesh);
            d.mesh.traverse((o) => {
              const m = o as THREE.Mesh;
              m.geometry?.dispose();
              const mat = m.material as THREE.MeshBasicMaterial | undefined;
              if (mat && mat !== (gold as unknown)) {
                mat.map?.dispose();
                mat.dispose();
              }
            });
            discs.delete(key);
            continue;
          }
        } else if (still) {
          d.y = 0;
          d.down = true;
        } else if (d.wait > 0) d.wait -= dt;
        else {
          d.v -= 9 * dt;
          d.y += d.v * dt;
          if (d.y < 0) {
            d.y = 0;
            // O choque da comida no prato faz a haste balançar.
            if (!d.down) speed -= 0.55;
            d.down = true;
            d.v = d.v < -0.8 ? -d.v * 0.32 : 0;
          }
        }
        d.mesh.visible = d.wait <= 0;
        d.mesh.scale.setScalar(d.size * d.big);
        d.mesh.position.y = d.mesh.userData.y + d.y + (d.big - 1) * 0.3;
      }
      first = false;

      if (still) {
        turn = w.turn;
        speed = sway = swayV = 0;
        burn = w.burn;
      } else {
        speed += ((w.turn - turn) * 26 - speed * 2.7) * dt;
        turn = Math.max(-0.36, Math.min(0.36, turn + speed * dt));
        swayV += (-sway * 34 - swayV * 1.7 + speed * 5) * dt;
        sway += swayV * dt;
        burn += (w.burn - burn) * (1 - Math.exp(-5 * dt));
      }
      // Nunca totalmente parada: o ar mexe de leve, como numa balança de precisão.
      const live = turn + (still ? 0 : Math.sin(t * 1.7) * 0.004);
      beam.rotation.z = -live;
      needle.rotation.z = -Math.max(-1, Math.min(1, live * 3.2));
      const x = Math.cos(live) * ARM;
      const y = Math.sin(live) * ARM;
      left.position.set(-x, TOP + y, 0.06);
      right.position.set(x, TOP - y, 0.06);
      left.rotation.z = right.rotation.z = Math.max(-0.2, Math.min(0.2, sway * 0.22));

      let top = 0;
      weights.forEach((m, i) => {
        const part = Math.max(0, Math.min(1, burn / WEIGHT_KCAL - i));
        m.visible = part > 0.02;
        m.scale.set(0.7 + 0.3 * part, Math.max(0.05, part), 0.7 + 0.3 * part);
        if (m.visible) top = Math.max(top, m.position.y - FLOOR + 0.19 * part);
      });
      const f = 1 + 0.09 * Math.sin(t * 9) + 0.05 * Math.sin(t * 17.3);
      flame.position.set(0, FLOOR + top + 0.02, 0);
      flame.scale.set(0.2 * (2 - f), 0.3 * f, 1);
      flame.visible = burn > 1;
    },
  };
}

export const BUILD: Record<ObjectKind, () => Model> = {
  balance,
  glass: waterGlass,
  mug: coffee,
  milk: milkBottle,
  wine: wineGlass,
  jar: sampleJar,
  pills: () => pillBottle(false),
  supplement: () => pillBottle(true),
  dumbbell,
  heart,
  moon,
  mannequin,
  thermometer,
  scale: bathScale,
  meal: mealPlate,
  clock,
  rings,
  salt: saltShaker,
  sugar: sugarCubes,
  bread: breadSlices,
  oil: oilBottle,
  eggs: eggCarton,
};
