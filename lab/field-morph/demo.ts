import {type MorphMode, morphOutputField} from './morph-circuit.ts'
import {createMorphMachine} from './morph-machine.ts'

const canvas = document.querySelector<HTMLCanvasElement>('#canvas')!
const progressEl = document.querySelector('#progress')!
const statsEl = document.querySelector('#stats')!
const morphButton = document.querySelector<HTMLButtonElement>('#morph')!
const ctx = canvas.getContext('2d')!
const image = ctx.createImageData(canvas.width, canvas.height)

let mode: MorphMode = 'field-blend'
let machine = createMorphMachine(mode, canvas.width, canvas.height)
let frame = 0
let raf = 0

function paint(outputs: Float32Array) {
  const pixels = image.data
  const count = canvas.width * canvas.height
  for (let pixel = 0; pixel < count; pixel++) {
    const base = pixel * morphOutputField.size
    const i = pixel * 4
    pixels[i] = outputs[base + morphOutputField.red]!
    pixels[i + 1] = outputs[base + morphOutputField.green]!
    pixels[i + 2] = outputs[base + morphOutputField.blue]!
    pixels[i + 3] = 255
  }
  ctx.putImageData(image, 0, 0)
}

function render(time: number) {
  const result = machine.step(time)
  paint(result.outputs)
  progressEl.textContent = `t = ${result.progress.toFixed(3)}`
  statsEl.textContent = `${machine.liveOperations()} live ops · ${machine.layers()} layers · ${mode}`
  raf = requestAnimationFrame(render)
  frame++
  void frame
}

function rebuild(next: MorphMode) {
  mode = next
  const target = machine.target
  const progress = machine.progress
  machine = createMorphMachine(mode, canvas.width, canvas.height)
  machine.morphTo(target)
  // Seed shared progress so the first frame is not a flash to 0.
  machine.step(performance.now())
  void progress
}

morphButton.addEventListener('click', () => machine.toggle())
for (const input of document.querySelectorAll<HTMLInputElement>('input[name="mode"]')) {
  input.addEventListener('change', () => {
    if (input.checked) rebuild(input.value as MorphMode)
  })
}

statsEl.textContent = `${machine.liveOperations()} live ops · ${machine.layers()} layers · ${mode}`
raf = requestAnimationFrame(render)
void raf
