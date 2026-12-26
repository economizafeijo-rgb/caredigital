import { useEffect, useRef, useState, type ReactNode } from "react";
import type { ObjectKind, ObjectState, mountObject } from "./engine";

export type { ObjectKind, Weigh } from "./engine";

type Handle = NonNullable<ReturnType<typeof mountObject>>;

/**
 * Objeto 3D realista que segue o registro do usuário. Arrastar gira, tocar faz reagir.
 * O motor só é baixado quando o primeiro objeto entra na tela; sem WebGL aparece o `fallback`.
 */
export function RealObject({
  kind,
  level,
  color,
  text,
  bpm,
  at,
  weigh,
  label,
  className = "",
  fallback = null,
}: ObjectState & {
  kind: ObjectKind;
  label: string;
  className?: string;
  fallback?: ReactNode;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const handle = useRef<Handle | null>(null);
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(false);
  const state = useRef<ObjectState>({ level, color });
  state.current = { level: Number.isFinite(level) ? level : 0, color, text, bpm, at, weigh };

  useEffect(() => {
    let on = true;
    setReady(false);
    import("./engine").then(
      (m) => {
        if (!on || !ref.current) return;
        handle.current = m.mountObject(ref.current, kind, state.current);
        if (handle.current) setReady(true);
        else setFailed(true);
      },
      () => on && setFailed(true),
    );
    return () => {
      on = false;
      handle.current?.destroy();
      handle.current = null;
    };
  }, [kind]);

  useEffect(() => {
    handle.current?.set(state.current);
  }, [level, color, text, bpm, at, weigh]);

  if (failed) return <>{fallback}</>;
  return (
    <canvas
      ref={ref}
      role="img"
      aria-label={label}
      data-ready={ready}
      className={`nv-object ${className}`}
    />
  );
}
