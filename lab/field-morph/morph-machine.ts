import {emitAnimatedObject} from '../../src/runtime/numeric-ui-core.ts'
import {
  advanceFrame,
  defaultSpringClockConfig,
  springMatrixBound,
  springMatrixPower,
  springStepMatrix,
  stoppedSpringClock,
} from '../../src/runtime/host-timing.ts'
import {createEvaluator, createSourceTable, input, inputBit, state} from '../../src/runtime/cells.ts'
import {layoutA, layoutB, stage} from './layouts.ts'
import {
  type MorphMode,
  createMorphCircuit,
  morphOutputField,
  morphSharedSource,
  morphSourceField,
  pixelCenters,
} from './morph-circuit.ts'
import {compileInstanceProgram, planInstances} from '../ui-exploration/codegen/instance.ts'

export const springConstants = {stiffness: 180, damping: 22}
const matrixBound = springMatrixBound(springConstants)
const matrixEntry = input([-matrixBound, matrixBound])

export const morphHostCells = {
  springMatrix: [matrixEntry, matrixEntry, matrixEntry, matrixEntry] as const,
  settleCheck: inputBit(),
  snap: inputBit(),
  destination: input([0, 1], {initial: 0}),
  // Previous destination for spring steps that simulate time before this evaluation's write.
  destinationDuringSteps: state([0, 1], {initial: 0}),
  progress: {
    displacement: state([-2, 2], {initial: 0}),
    velocity: state([-64, 64], {initial: 0}),
  },
}

export function buildMorphProgress() {
  const table = createSourceTable()
  const cells = table.declare(morphHostCells)
  const circuit = table.createCircuit()
  const animated = emitAnimatedObject(circuit, [{
    matrix: cells.springMatrix,
    displacement: cells.progress.displacement,
    velocity: cells.progress.velocity,
    destination: cells.destination,
    destinationDuringSteps: cells.destinationDuringSteps,
  }], {settleCheck: cells.settleCheck, snap: cells.snap})
  table.next(cells.progress, {
    displacement: animated.displacements[0]!,
    velocity: animated.velocities[0]!,
  })
  table.next(cells.destinationDuringSteps, cells.destination)
  const output = {progress: animated.positions[0]!, active: animated.active}
  return {cells, output, ...table.finish()}
}

export function createMorphMachine(
  mode: MorphMode = 'field-blend',
  width = stage.width,
  height = stage.height,
  resume: {target: 0 | 1, progress: number} = {target: 0, progress: 0},
) {
  const progressBuilt = buildMorphProgress()
  const {cells} = progressBuilt
  const progressEvaluate = createEvaluator(progressBuilt)
  const matrices = Array.from(
    {length: defaultSpringClockConfig.maxStepsPerFrame + 1},
    (_, steps) => springMatrixPower(springStepMatrix(springConstants), steps),
  )
  const progressSource = new Float32Array(progressBuilt.initialSource)
  progressSource[cells.destination] = resume.target
  progressSource[cells.destinationDuringSteps] = resume.target
  progressSource[cells.progress.displacement] = resume.progress - resume.target

  const scene = createMorphCircuit(mode, layoutA, layoutB, 8)
  const program = scene.circuit.compileTensorProgram([...scene.outputs])
  const plan = planInstances(program, [...scene.instanceSources], scene.outputs)
  const runner = compileInstanceProgram(plan, {rowsPerFunction: 128, blockSize: 1024})
  const pixels = pixelCenters(width, height)
  const outputs = new Float32Array(width * height * morphOutputField.size)
  const shared = morphSharedSource(0)

  let clock = stoppedSpringClock
  let target = resume.target
  let progress = resume.progress

  const machine = {
    mode,
    width,
    height,
    program,
    plan,
    get progress() { return progress },
    get target() { return target },
    morphTo(next: 0 | 1) {
      // destinationDuringSteps still holds the previous destination. Leaving
      // displacement alone lets emitAnimatedObject retarget without a jump.
      target = next
      progressSource[cells.destination] = next
    },
    toggle() {
      machine.morphTo(target === 0 ? 1 : 0)
    },
    step(frameTime: number) {
      // Every evaluation writes back so a destination change without pointer
      // events still starts the spring clock (events-and-settle would only
      // paint a copy while idle).
      clock = advanceFrame(clock, frameTime, [], evaluation => {
        const values = progressSource
        const matrix = matrices[evaluation.steps]!
        cells.springMatrix.forEach((wire, index) => { values[wire] = matrix[index]! })
        values[cells.settleCheck] = evaluation.settleCheck ? 1 : 0
        values[cells.snap] = evaluation.snap ? 1 : 0
        values[cells.destination] = target
        const result = progressEvaluate(values)
        progressSource.set(result.nextValues)
        progress = result.output.progress
        return result.output.active > 0
      }, 'every evaluation')
      shared[morphSourceField.progress] = progress
      runner.runShared(shared)
      runner.runInstances(pixels, width * height, outputs)
      return {progress, outputs, active: clock.animatedUntilMs !== null}
    },
    liveOperations() {
      return program.valueCount - program.sourceSize
    },
    layers() {
      return program.layers.length
    },
  }
  return machine
}
