// Organizing structure: morph progress t is one shared source cell; each pixel is an instance.
import {Circuit, type Wire, emitMultiply, emitSelect} from '../../src/runtime/numeric-ui-core.ts'
import {type Shape, background} from './layouts.ts'
import {emitClampZeroOne, emitInsideBit, emitRoundedBoxDistance} from './morph-sdf.ts'

export const morphSourceField = {pixelX: 0, pixelY: 1, unit: 2, progress: 3} as const
export const morphOutputField = {red: 0, green: 1, blue: 2, owner: 3, size: 4} as const

export type MorphMode = 'field-blend' | 'param-lerp'

function lerpWire(circuit: Circuit, a: number, b: number, t: Wire, oneMinusT: Wire) {
  if (a === b) return circuit.constant(a)
  return circuit.roundAffine([[oneMinusT, a], [t, b]])
}

function emitConstantShapeDistance(
  circuit: Circuit,
  x: Wire,
  y: Wire,
  shape: Shape,
  directions: number,
) {
  return emitRoundedBoxDistance(
    circuit,
    x,
    y,
    circuit.constant(shape.centerX),
    circuit.constant(shape.centerY),
    circuit.constant(shape.halfWidth),
    circuit.constant(shape.halfHeight),
    circuit.constant(shape.radius),
    directions,
  )
}

function compositeShapes(
  circuit: Circuit,
  unit: Wire,
  shapes: {
    distance: Wire
    red: Wire
    green: Wire
    blue: Wire
  }[],
) {
  let red: Wire = circuit.affine([], background.red)
  let green: Wire = circuit.affine([], background.green)
  let blue: Wire = circuit.affine([], background.blue)
  const insideBits: Wire[] = []
  for (const shape of shapes) {
    const coverage = emitClampZeroOne(circuit, circuit.roundAffine([[shape.distance, -1]], 0.5), unit)
    red = emitSelect(circuit, coverage, red, shape.red)
    green = emitSelect(circuit, coverage, green, shape.green)
    blue = emitSelect(circuit, coverage, blue, shape.blue)
    insideBits.push(emitInsideBit(circuit, shape.distance, unit))
  }
  const ownerTerms: [Wire, number][] = []
  let remaining: Wire = unit
  for (let index = shapes.length - 1; index >= 0; index--) {
    ownerTerms.push([emitMultiply(circuit, remaining, insideBits[index]!), index + 1])
    remaining = circuit.reglu([], 1, [[remaining, 1], [insideBits[index]!, -1]], 0)
  }
  const owner = circuit.affine(ownerTerms)
  const outputs = Array<Wire>(morphOutputField.size)
  outputs[morphOutputField.red] = red
  outputs[morphOutputField.green] = green
  outputs[morphOutputField.blue] = blue
  outputs[morphOutputField.owner] = owner
  return outputs
}

function prepareCircuit(shapeCount: number) {
  const circuit = new Circuit(morphSourceField.progress + 1)
  circuit.assumeRange(morphSourceField.pixelX, 0, 8192)
  circuit.assumeRange(morphSourceField.pixelY, 0, 8192)
  circuit.assumeRange(morphSourceField.unit, 1, 1)
  circuit.assumeRange(morphSourceField.progress, 0, 1)
  void shapeCount
  return circuit
}

export function createFieldBlendCircuit(layoutA: readonly Shape[], layoutB: readonly Shape[], directions = 8) {
  if (layoutA.length !== layoutB.length) throw new Error('layouts need the same shape count')
  const circuit = prepareCircuit(layoutA.length)
  const unit = morphSourceField.unit
  const t = morphSourceField.progress
  const oneMinusT = circuit.roundAffine([[t, -1]], 1)
  circuit.assumeRange(oneMinusT, 0, 1)
  const x = morphSourceField.pixelX
  const y = morphSourceField.pixelY
  const shapes = layoutA.map((shapeA, index) => {
    const shapeB = layoutB[index]!
    const distanceA = emitConstantShapeDistance(circuit, x, y, shapeA, directions)
    const distanceB = emitConstantShapeDistance(circuit, x, y, shapeB, directions)
    const blended = circuit.roundAffine([
      [emitMultiply(circuit, oneMinusT, distanceA), 1],
      [emitMultiply(circuit, t, distanceB), 1],
    ])
    return {
      distance: blended,
      red: lerpWire(circuit, shapeA.red, shapeB.red, t, oneMinusT),
      green: lerpWire(circuit, shapeA.green, shapeB.green, t, oneMinusT),
      blue: lerpWire(circuit, shapeA.blue, shapeB.blue, t, oneMinusT),
    }
  })
  const outputs = compositeShapes(circuit, unit, shapes)
  return {
    circuit,
    outputs,
    instanceSources: [morphSourceField.pixelX, morphSourceField.pixelY] as const,
    mode: 'field-blend' as const,
  }
}

export function createParamLerpCircuit(layoutA: readonly Shape[], layoutB: readonly Shape[], directions = 8) {
  if (layoutA.length !== layoutB.length) throw new Error('layouts need the same shape count')
  const circuit = prepareCircuit(layoutA.length)
  const unit = morphSourceField.unit
  const t = morphSourceField.progress
  const oneMinusT = circuit.roundAffine([[t, -1]], 1)
  circuit.assumeRange(oneMinusT, 0, 1)
  const x = morphSourceField.pixelX
  const y = morphSourceField.pixelY
  const shapes = layoutA.map((shapeA, index) => {
    const shapeB = layoutB[index]!
    const centerX = lerpWire(circuit, shapeA.centerX, shapeB.centerX, t, oneMinusT)
    const centerY = lerpWire(circuit, shapeA.centerY, shapeB.centerY, t, oneMinusT)
    const halfWidth = lerpWire(circuit, shapeA.halfWidth, shapeB.halfWidth, t, oneMinusT)
    const halfHeight = lerpWire(circuit, shapeA.halfHeight, shapeB.halfHeight, t, oneMinusT)
    const radius = lerpWire(circuit, shapeA.radius, shapeB.radius, t, oneMinusT)
    return {
      distance: emitRoundedBoxDistance(circuit, x, y, centerX, centerY, halfWidth, halfHeight, radius, directions),
      red: lerpWire(circuit, shapeA.red, shapeB.red, t, oneMinusT),
      green: lerpWire(circuit, shapeA.green, shapeB.green, t, oneMinusT),
      blue: lerpWire(circuit, shapeA.blue, shapeB.blue, t, oneMinusT),
    }
  })
  const outputs = compositeShapes(circuit, unit, shapes)
  return {
    circuit,
    outputs,
    instanceSources: [morphSourceField.pixelX, morphSourceField.pixelY] as const,
    mode: 'param-lerp' as const,
  }
}

export function createMorphCircuit(mode: MorphMode, layoutA: readonly Shape[], layoutB: readonly Shape[], directions = 8) {
  return mode === 'field-blend'
    ? createFieldBlendCircuit(layoutA, layoutB, directions)
    : createParamLerpCircuit(layoutA, layoutB, directions)
}

export function morphSharedSource(progress: number) {
  const source = new Float32Array(morphSourceField.progress + 1)
  source[morphSourceField.unit] = 1
  source[morphSourceField.progress] = progress
  return source
}

export function pixelCenters(width: number, height: number) {
  const pixels = new Float32Array(width * height * 2)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      pixels[(y * width + x) * 2] = x + 0.5
      pixels[(y * width + x) * 2 + 1] = y + 0.5
    }
  }
  return pixels
}
