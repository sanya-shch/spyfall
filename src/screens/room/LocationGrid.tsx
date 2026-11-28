import { IMAGES } from "../../assets/images";
import type { LocationRef } from "../../core";

const images = IMAGES as Record<string, string>;

interface Props {
  locations: readonly LocationRef[];
  /** Spies cross off places they have ruled out. */
  canStrike: boolean;
  struck: ReadonlySet<string>;
  onToggle: (id: string) => void;
}

export function LocationGrid({
  locations,
  canStrike,
  struck,
  onToggle,
}: Props) {
  return (
    <ul className="game-block" aria-label="Possible locations">
      {locations.map((location) => {
        const isStruck = struck.has(location.id);
        const content = (
          <>
            <img
              className={isStruck ? "checked" : ""}
              alt=""
              src={images[location.id]}
              loading="lazy"
              decoding="async"
              width="200"
              height="200"
            />
            <div>{location.title}</div>
            {isStruck && (
              <svg viewBox="0 0 16 16" aria-hidden="true">
                <path d="M2.146 2.854a.5.5 0 1 1 .708-.708L8 7.293l5.146-5.147a.5.5 0 0 1 .708.708L8.707 8l5.147 5.146a.5.5 0 0 1-.708.708L8 8.707l-5.146 5.147a.5.5 0 0 1-.708-.708L7.293 8 2.146 2.854Z" />
              </svg>
            )}
          </>
        );
        return (
          <li key={location.id} className="location-item">
            {canStrike ? (
              <button
                type="button"
                aria-pressed={isStruck}
                onClick={() => onToggle(location.id)}
              >
                {content}
              </button>
            ) : (
              <div>{content}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
