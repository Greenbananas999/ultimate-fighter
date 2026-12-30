/**
 * Puts the triangles of a piece in order, the outermost first. The graphics chip skips what lies behind something already drawn,
 * so the coat has to come before the shirt under it. In the order they were made in, every dot of a man was painted twice, and
 * every dot of his hair seven times.
 */
import * as THREE from "three";

/** Triangles stay together in bunches of this many neighbours, because the chip is quicker with corners it has just seen. */
const BUNCH = 32;

export function outsideFirst(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const { position, skinIndex, skinWeight } = g.attributes, index = g.index;
  if (!index || index.count < BUNCH * 6) return g;
  // The middle of what goes with each bone: "outside" means away from there.
  const bone = (i: number) => {
    let best = 0;
    if (skinIndex) for (let c = 1; c < 4; c++) if (skinWeight.getComponent(i, c) > skinWeight.getComponent(i, best)) best = c;
    return skinIndex ? skinIndex.getComponent(i, best) : 0;
  };
  const middles = new Map<number, THREE.Vector4>(), at = new THREE.Vector3(), own = Array.from({ length: position.count }, (_, i) => bone(i));
  own.forEach((b, i) => {
    const m = middles.get(b) ?? new THREE.Vector4(0, 0, 0, 0);
    middles.set(b, m);
    m.x += position.getX(i), m.y += position.getY(i), m.z += position.getZ(i), m.w++;
  });
  const [a, b, c, out, middle] = Array.from({ length: 5 }, () => new THREE.Vector3()), bunches: { from: number; far: number }[] = [];
  for (let from = 0; from < index.count; from += BUNCH * 3) {
    let sum = 0, area = 0;
    for (let t = from; t < Math.min(index.count, from + BUNCH * 3); t += 3) {
      const i = index.getX(t), m = middles.get(own[i])!;
      a.fromBufferAttribute(position, i), b.fromBufferAttribute(position, index.getX(t + 1)), c.fromBufferAttribute(position, index.getX(t + 2));
      at.copy(a).add(b).add(c).divideScalar(3).sub(middle.set(m.x, m.y, m.z).divideScalar(m.w));
      out.crossVectors(b.sub(a), c.sub(a));
      sum += out.dot(at), area += out.length();
    }
    bunches.push({ from, far: sum / (area || 1) });
  }
  bunches.sort((x, y) => y.far - x.far);
  const sorted = new (index.array.constructor as Uint16ArrayConstructor)(index.count);
  let n = 0;
  for (const { from } of bunches) for (let t = from; t < Math.min(index.count, from + BUNCH * 3); t++) sorted[n++] = index.getX(t);
  g.setIndex(new THREE.BufferAttribute(sorted, 1));
  return g;
}
