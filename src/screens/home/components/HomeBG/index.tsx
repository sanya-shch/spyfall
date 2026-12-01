import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ComponentType,
  type SVGProps,
} from "react";

import AstronautSvg from "../../assets/user-astronaut-solid.svg?react";
import DoctorSvg from "../../assets/user-doctor-solid.svg?react";
import GraduateSvg from "../../assets/user-graduate-solid.svg?react";
import NinjaSvg from "../../assets/user-ninja-solid.svg?react";
import SpySvg from "../../assets/user-secret-solid.svg?react";
import UserTieSvg from "../../assets/user-tie-solid.svg?react";
import UserSvg from "../../assets/user-solid.svg?react";

import "./style.css";

type Icon = ComponentType<SVGProps<SVGSVGElement>>;

/** Same cast as before: one red spy, a second spy, and a crowd of civilians. */
const KINDS: readonly { Icon: Icon; red?: boolean }[] = [
  { Icon: SpySvg, red: true },
  { Icon: SpySvg },
  { Icon: AstronautSvg },
  { Icon: DoctorSvg },
  { Icon: GraduateSvg },
  { Icon: NinjaSvg },
  { Icon: UserTieSvg },
  { Icon: UserSvg },
  { Icon: UserSvg },
];

// Geometry of the original design: 64px icons with 20px side margins, rows
// 74px tall, tilted by 30 degrees and drifting at 52px/s.
const PITCH = 104;
const ROW_HEIGHT = 74;
const ANGLE = Math.PI / 6;
const SPEED = 52;

/**
 * Size of the tilted plane that fully covers a w×h viewport: the viewport's
 * bounding box in the rotated frame, plus one icon of margin on every side.
 */
export function planeFor(width: number, height: number) {
  const w = width * Math.cos(ANGLE) + height * Math.sin(ANGLE) + 2 * PITCH;
  const h = width * Math.sin(ANGLE) + height * Math.cos(ANGLE) + 2 * ROW_HEIGHT;
  return { cols: Math.ceil(w / PITCH), rows: Math.ceil(h / ROW_HEIGHT) };
}

const randomKind = () => Math.floor(Math.random() * KINDS.length);

function useViewport() {
  const read = () => ({ w: window.innerWidth, h: window.innerHeight });
  const [size, setSize] = useState(read);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const onResize = () => {
      clearTimeout(timer);
      timer = setTimeout(() => setSize(read()), 150);
    };
    window.addEventListener("resize", onResize);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("resize", onResize);
    };
  }, []);

  return size;
}

/**
 * The floating-icons wallpaper. Each row is a seamless belt (two identical
 * copies sliding by exactly one copy), so there is never a gap or an edge
 * flying in, whatever the screen size and whenever the page is shown.
 */
const HomeBG = () => {
  const { w, h } = useViewport();
  const { cols, rows } = useMemo(() => planeFor(w, h), [w, h]);

  // Icons per row are drawn once and only ever extended, so resizing the
  // window never reshuffles what is already on screen.
  const kinds = useRef<number[][]>([]);
  const grid = useMemo(() => {
    while (kinds.current.length < rows) kinds.current.push([]);
    return kinds.current.slice(0, rows).map((row) => {
      while (row.length < cols) row.push(randomKind());
      return row.slice(0, cols);
    });
  }, [rows, cols]);

  const copyWidth = cols * PITCH;
  const style: CSSProperties = {
    width: copyWidth,
    height: rows * ROW_HEIGHT,
    marginLeft: -copyWidth / 2,
    marginTop: -(rows * ROW_HEIGHT) / 2,
  };

  return (
    <div className="bg-plane" style={style} aria-hidden="true">
      {grid.map((row, rowIndex) => (
        <div className="bg-row" key={rowIndex}>
          <div
            className={`bg-track ${rowIndex % 2 === 1 ? "reverse" : ""}`}
            style={{ animationDuration: `${copyWidth / SPEED}s` }}
          >
            {[0, 1].map((copy) =>
              row.map((kind, col) => {
                const { Icon, red } = KINDS[kind] as (typeof KINDS)[number];
                return (
                  <Icon
                    key={`${copy}-${col}`}
                    data-kind={kind}
                    style={
                      red
                        ? ({ "--svgclr": "#ca3e47" } as CSSProperties)
                        : undefined
                    }
                  />
                );
              })
            )}
          </div>
        </div>
      ))}
    </div>
  );
};

export default HomeBG;
