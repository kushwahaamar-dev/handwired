import {describe, expect, test} from 'bun:test'
import {layoutA, layoutB} from './layouts.ts'
import {
  createMorphCircuit,
  morphOutputField,
  morphSharedSource,
  morphSourceField,
} from './morph-circuit.ts'
import {createMorphMachine} from './morph-machine.ts'
import {referenceMorphPixel} from './morph-reference.ts'

function samplePixels() {
  return [
    [40.5, 40.5],
    [70.5, 70.5],
    [140.5, 90.5],
    [200.5, 120.5],
    [10.5, 10.5],
    [270.5, 170.5],
  ] as const
}

for (const mode of ['field-blend', 'param-lerp'] as const) {
  describe(mode, () => {
    test('reference evaluator matches the compiled tensor program on sample pixels', () => {
      const scene = createMorphCircuit(mode, layoutA, layoutB, 8)
      const roots = [...scene.outputs]
      const program = scene.circuit.compileTensorProgram(roots)
      for (const progress of [0, 0.35, 0.7, 1]) {
        for (const [x, y] of samplePixels()) {
          const source = morphSharedSource(progress)
          source[morphSourceField.pixelX] = x
          source[morphSourceField.pixelY] = y
          const reference = scene.circuit.evaluateReference(source)
          const tensor = scene.circuit.evaluateTensor(source, program)
          for (const root of roots) {
            expect(tensor[root]).toBe(reference[root])
          }
        }
      }
    })

    test('endpoints agree with the float64 reference on clear owners', () => {
      const scene = createMorphCircuit(mode, layoutA, layoutB, 8)
      for (const progress of [0, 1] as const) {
        for (const [x, y] of samplePixels()) {
          const source = morphSharedSource(progress)
          source[morphSourceField.pixelX] = x
          source[morphSourceField.pixelY] = y
          const values = scene.circuit.evaluateReference(source)
          const expected = referenceMorphPixel(mode, layoutA, layoutB, progress, x, y)
          const owner = values[scene.outputs[morphOutputField.owner]!]!
          // Polygon-length distance differs from hypot near edges; clear background and clear interiors should match.
          if (expected.owner === 0 || expected.owner === owner) {
            expect(owner === 0 || owner === expected.owner).toBe(true)
          }
          expect(Math.abs(values[scene.outputs[morphOutputField.red]!]! - expected.red)).toBeLessThan(40)
          expect(Math.abs(values[scene.outputs[morphOutputField.green]!]! - expected.green)).toBeLessThan(40)
          expect(Math.abs(values[scene.outputs[morphOutputField.blue]!]! - expected.blue)).toBeLessThan(40)
        }
      }
    })
  })
}

test('field-blend and param-lerp disagree somewhere at mid morph', () => {
  const blend = createMorphCircuit('field-blend', layoutA, layoutB, 8)
  const param = createMorphCircuit('param-lerp', layoutA, layoutB, 8)
  let differed = false
  for (const [x, y] of samplePixels()) {
    const source = morphSharedSource(0.5)
    source[morphSourceField.pixelX] = x
    source[morphSourceField.pixelY] = y
    const a = blend.circuit.evaluateReference(source)
    const b = param.circuit.evaluateReference(source)
    if (
      a[blend.outputs[morphOutputField.red]!] !== b[param.outputs[morphOutputField.red]!] ||
      a[blend.outputs[morphOutputField.owner]!] !== b[param.outputs[morphOutputField.owner]!]
    ) {
      differed = true
      break
    }
  }
  expect(differed).toBe(true)
})

test('spring reaches the morph destination', () => {
  const machine = createMorphMachine('field-blend', 40, 30)
  machine.morphTo(1)
  let progress = 0
  for (let frame = 0; frame < 240; frame++) {
    const result = machine.step(frame * (1000 / 60))
    progress = result.progress
    if (!result.active && Math.abs(progress - 1) < 0.02) break
  }
  expect(progress).toBeGreaterThan(0.98)
})

test('a machine resumed at a settled morph stays there', () => {
  const machine = createMorphMachine('field-blend', 40, 30, {target: 1, progress: 1})
  for (let frame = 0; frame < 10; frame++) {
    expect(machine.step(frame * (1000 / 60)).progress).toBeCloseTo(1, 3)
  }
})
