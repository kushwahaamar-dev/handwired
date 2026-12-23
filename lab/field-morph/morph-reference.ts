import {type Shape, background} from './layouts.ts'
import {type MorphMode} from './morph-circuit.ts'
import {referenceShapeDistance} from './morph-sdf.ts'

function lerp(a: number, b: number, t: number) {
  return (1 - t) * a + t * b
}

function clamp01(value: number) {
  return Math.min(1, Math.max(0, value))
}

function paint(
  shapes: {distance: number, red: number, green: number, blue: number}[],
) {
  let red = background.red
  let green = background.green
  let blue = background.blue
  let owner = 0
  for (let index = 0; index < shapes.length; index++) {
    const shape = shapes[index]!
    const coverage = clamp01(0.5 - shape.distance)
    red = coverage * shape.red + (1 - coverage) * red
    green = coverage * shape.green + (1 - coverage) * green
    blue = coverage * shape.blue + (1 - coverage) * blue
    if (shape.distance <= 0) owner = index + 1
  }
  return {red, green, blue, owner}
}

export function referenceMorphPixel(
  mode: MorphMode,
  layoutA: readonly Shape[],
  layoutB: readonly Shape[],
  progress: number,
  x: number,
  y: number,
) {
  const t = progress
  if (mode === 'field-blend') {
    return paint(layoutA.map((shapeA, index) => {
      const shapeB = layoutB[index]!
      const distanceA = referenceShapeDistance(
        shapeA.centerX, shapeA.centerY, shapeA.halfWidth, shapeA.halfHeight, shapeA.radius, x, y,
      )
      const distanceB = referenceShapeDistance(
        shapeB.centerX, shapeB.centerY, shapeB.halfWidth, shapeB.halfHeight, shapeB.radius, x, y,
      )
      return {
        distance: (1 - t) * distanceA + t * distanceB,
        red: lerp(shapeA.red, shapeB.red, t),
        green: lerp(shapeA.green, shapeB.green, t),
        blue: lerp(shapeA.blue, shapeB.blue, t),
      }
    }))
  }
  return paint(layoutA.map((shapeA, index) => {
    const shapeB = layoutB[index]!
    return {
      distance: referenceShapeDistance(
        lerp(shapeA.centerX, shapeB.centerX, t),
        lerp(shapeA.centerY, shapeB.centerY, t),
        lerp(shapeA.halfWidth, shapeB.halfWidth, t),
        lerp(shapeA.halfHeight, shapeB.halfHeight, t),
        lerp(shapeA.radius, shapeB.radius, t),
        x,
        y,
      ),
      red: lerp(shapeA.red, shapeB.red, t),
      green: lerp(shapeA.green, shapeB.green, t),
      blue: lerp(shapeA.blue, shapeB.blue, t),
    }
  }))
}
