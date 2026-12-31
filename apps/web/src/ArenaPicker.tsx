import type { Arena } from "@compile-and-conquer/engine";
import styles from "./ArenaPicker.module.css";
import { arenaThumbnail } from "./arenaThumbnail.ts";

/** A small picture of an arena, drawn from the arena data. */
function Thumbnail({ arena }: { arena: Arena }) {
  const { width, height, walls, spots } = arenaThumbnail(arena);
  return (
    <svg className={styles.thumbnail} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
      <rect className={styles.floor} width={width} height={height} />
      {walls.map((wall, i) => (
        <rect key={i} className={styles.wall} {...wall} />
      ))}
      {spots.map(({ x, y }, i) => (
        <circle key={i} className={styles.spot} cx={x} cy={y} r={26} />
      ))}
    </svg>
  );
}

interface Props {
  arenas: readonly Arena[];
  /** The one chosen, by name. */
  chosen: string;
  onChoose: (arena: string) => void;
}

/** The arenas to choose from, side by side. */
export function ArenaPicker({ arenas, chosen, onChoose }: Props) {
  return (
    <div className={styles.arenas}>
      {arenas.map((arena) => (
        <button
          key={arena.name}
          type="button"
          className={arena.name === chosen ? styles.pickedArena : styles.arena}
          aria-pressed={arena.name === chosen}
          onClick={() => onChoose(arena.name)}
        >
          <Thumbnail arena={arena} />
          {arena.name}
          <span className={styles.size}>
            {arena.width} × {arena.height}
          </span>
        </button>
      ))}
    </div>
  );
}
