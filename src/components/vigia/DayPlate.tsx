import { useId } from "react";
import { foodPhoto } from "@/lib/food-photo";
import { wedgeBox, wedgePath, type PlateSlice } from "@/lib/day-plate";
import { foodVisual } from "./FoodArt";

const R = 104;

/** Uma fatia por alimento; a de "outros" se divide entre todos os que ela reúne. */
function wedgesOf(s: PlateSlice) {
  let at = s.from;
  return s.items.map((item, i) => {
    const from = at;
    at += (s.to - s.from) * (s.parts[i] / (s.value || 1));
    return { name: item.name, from, to: at };
  });
}

/** Louça branca vista de cima, centrada em (0,0) com raio 138. */
export function Crockery({ uid }: { uid: string }) {
  return (
    <>
      <defs>
        <radialGradient id={`${uid}rim`} cx="38%" cy="30%" r="80%">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset=".62" stopColor="#eceff1" />
          <stop offset="1" stopColor="#b9c1c7" />
        </radialGradient>
        <radialGradient id={`${uid}well`} cx="50%" cy="46%" r="54%">
          <stop offset="0" stopColor="#fbfcfc" />
          <stop offset=".86" stopColor="#eef1f3" />
          <stop offset="1" stopColor="#ccd3d8" />
        </radialGradient>
        <filter id={`${uid}drop`} x="-20%" y="-20%" width="140%" height="150%">
          <feDropShadow dx="0" dy="9" stdDeviation="9" floodColor="#000" floodOpacity=".45" />
        </filter>
      </defs>
      <circle r="138" fill={`url(#${uid}rim)`} filter={`url(#${uid}drop)`} />
      <circle r="136.5" fill="none" stroke="#fff" strokeOpacity=".8" strokeWidth="1.5" />
      <circle r="113" fill={`url(#${uid}well)`} stroke="#c3cbd0" strokeWidth="1" />
    </>
  );
}

/**
 * Prato do dia visto de cima: cada fatia é um alimento, do tamanho do que ele somou.
 * A louça à mostra é o que falta para a meta.
 */
export function DayPlate({
  slices,
  active,
  onActive,
  describe,
  label,
}: {
  slices: PlateSlice[];
  active: string | null;
  onActive: (id: string | null) => void;
  describe: (s: PlateSlice) => string;
  label: string;
}) {
  const uid = useId().replace(/:/g, "");
  return (
    <svg viewBox="-150 -150 300 300" role="group" aria-label={label} className="nv-plate">
      <Crockery uid={uid} />
      <defs>
        <radialGradient id={`${uid}light`} cx="34%" cy="26%" r="85%">
          <stop offset="0" stopColor="#fff" stopOpacity=".26" />
          <stop offset=".5" stopColor="#fff" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity=".3" />
        </radialGradient>
        <filter id={`${uid}food`} x="-20%" y="-20%" width="140%" height="150%">
          <feDropShadow dx="0" dy="2.5" stdDeviation="2.2" floodColor="#1c1206" floodOpacity=".5" />
        </filter>
        <mask id={`${uid}in`}>
          <circle
            r={R / 2 + 8}
            fill="none"
            stroke="#fff"
            strokeWidth={R + 16}
            pathLength={100}
            transform="rotate(-90)"
            className="nv-plate-sweep"
          />
        </mask>
      </defs>
      <g mask={`url(#${uid}in)`}>
        {slices.map((s, i) => {
          const mid = ((s.from + s.to) / 2) * Math.PI * 2 - Math.PI / 2;
          const on = active === s.id;
          const push = slices.length > 1 ? (on ? 9 : 1.6) : 0;
          return (
            <g
              key={s.id}
              role="button"
              tabIndex={0}
              aria-pressed={on}
              aria-label={describe(s)}
              className="nv-plate-slice"
              data-dim={active !== null && !on ? "" : undefined}
              style={{
                transform: `translate(${(Math.cos(mid) * push).toFixed(2)}px, ${(Math.sin(mid) * push).toFixed(2)}px)`,
              }}
              onPointerEnter={(e) => e.pointerType === "mouse" && onActive(s.id)}
              onPointerLeave={(e) => e.pointerType === "mouse" && onActive(null)}
              onClick={() => onActive(s.id)}
              onFocus={() => onActive(s.id)}
              onBlur={() => onActive(null)}
              onKeyDown={(e) => {
                if (e.key !== "Enter" && e.key !== " ") return;
                e.preventDefault();
                onActive(s.id);
              }}
            >
              <g filter={`url(#${uid}food)`}>
                {wedgesOf(s).map((w, j) => {
                  const box = wedgeBox(w.from, w.to, R);
                  const side = Math.max(box.w, box.h, 96);
                  const src = foodPhoto(w.name);
                  const clip = `${uid}c${i}-${j}`;
                  return (
                    <g key={j}>
                      <clipPath id={clip}>
                        <path d={wedgePath(w.from, w.to, R)} />
                      </clipPath>
                      <g clipPath={`url(#${clip})`}>
                        <rect
                          x={box.x}
                          y={box.y}
                          width={box.w}
                          height={box.h}
                          fill={foodVisual(w.name).color}
                        />
                        {src && (
                          <image
                            href={src}
                            x={box.x + box.w / 2 - side / 2}
                            y={box.y + box.h / 2 - side / 2}
                            width={side}
                            height={side}
                            preserveAspectRatio="xMidYMid slice"
                          />
                        )}
                        <circle r={R} fill={`url(#${uid}light)`} />
                      </g>
                    </g>
                  );
                })}
              </g>
            </g>
          );
        })}
      </g>
    </svg>
  );
}
