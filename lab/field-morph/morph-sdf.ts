// Rounded-box SDF helpers for field morph. Copied from lab/ui-exploration/codegen/sdf-shapes.ts
// so this lab stays self-contained. Polygon length approximates hypot without squares.
import {Circuit, type Wire, emitMaximum, emitRelu} from '../../src/runtime/numeric-ui-core.ts'

export function polygonDirectionAngles(directions: number) {
  return Array.from({length: directions + 1}, (_, index) => index * Math.PI / 4 / directions)
}

export function polygonScale(directions: number) {
  return 1 / ((1 + Math.cos(Math.PI / 4 / directions / 2)) / 2)
}

export function emitPolygonLength(circuit: Circuit, u: Wire, v: Wire, directions: number) {
  const excess = emitRelu(circuit, circuit.roundAffine([[u, 1], [v, -1]]))
  const big = circuit.roundAffine([[v, 1], [excess, 1]])
  const small = circuit.roundAffine([[u, 1], [excess, -1]])
  const scale = polygonScale(directions)
  let level = polygonDirectionAngles(directions).map(angle => angle === 0
    ? circuit.roundAffine([[big, scale]])
    : circuit.roundAffine([[big, Math.cos(angle) * scale], [small, Math.sin(angle) * scale]]))
  while (level.length > 1) {
    const next: Wire[] = []
    for (let index = 0; index < level.length; index += 2) {
      const right = level[index + 1]
      next.push(right === undefined ? level[index]! : emitMaximum(circuit, level[index]!, right))
    }
    level = next
  }
  return level[0]!
}

export function emitRoundedBoxDistance(
  circuit: Circuit,
  x: Wire,
  y: Wire,
  centerX: Wire,
  centerY: Wire,
  halfWidth: Wire,
  halfHeight: Wire,
  radius: Wire,
  directions: number,
) {
  const dx = circuit.roundAffine([[x, 1], [centerX, -1]])
  const dy = circuit.roundAffine([[y, 1], [centerY, -1]])
  const absoluteX = circuit.roundAffine([[emitRelu(circuit, dx), 1], [circuit.reglu([], 1, [[dx, -1]], 0), 1]])
  const absoluteY = circuit.roundAffine([[emitRelu(circuit, dy), 1], [circuit.reglu([], 1, [[dy, -1]], 0), 1]])
  const qx = circuit.roundAffine([[absoluteX, 1], [halfWidth, -1], [radius, 1]])
  const qy = circuit.roundAffine([[absoluteY, 1], [halfHeight, -1], [radius, 1]])
  const outside = emitPolygonLength(circuit, emitRelu(circuit, qx), emitRelu(circuit, qy), directions)
  const inside = circuit.reglu([], 1, [[emitMaximum(circuit, qx, qy), -1]], 0)
  return circuit.roundAffine([[outside, 1], [inside, -1], [radius, -1]])
}

export function emitClampZeroOne(circuit: Circuit, value: Wire, unit: Wire) {
  const positive = emitRelu(circuit, value)
  const aboveOne = emitRelu(circuit, circuit.roundAffine([[value, 1], [unit, -1]]))
  const result = circuit.affine([[positive, 1], [aboveOne, -1]])
  circuit.assumeRange(result, 0, 1)
  return result
}

export function emitInsideBit(circuit: Circuit, distance: Wire, unit: Wire) {
  const score = circuit.roundAffine([[distance, -512]], 0.5)
  return circuit.boolean(emitClampZeroOne(circuit, score, unit))
}

export function referenceShapeDistance(
  centerX: number,
  centerY: number,
  halfWidth: number,
  halfHeight: number,
  radius: number,
  x: number,
  y: number,
) {
  const qx = Math.abs(x - centerX) - (halfWidth - radius)
  const qy = Math.abs(y - centerY) - (halfHeight - radius)
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - radius
}
