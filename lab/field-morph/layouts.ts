// Two fixed layouts for the same three shapes. Morph progress t goes from A (0) to B (1).
export type Shape = {
  centerX: number
  centerY: number
  halfWidth: number
  halfHeight: number
  radius: number
  red: number
  green: number
  blue: number
}

export const stage = {width: 280, height: 180} as const

export const layoutA: readonly Shape[] = [
  {centerX: 70, centerY: 70, halfWidth: 48, halfHeight: 36, radius: 14, red: 66, green: 133, blue: 244},
  {centerX: 170, centerY: 55, halfWidth: 40, halfHeight: 40, radius: 40, red: 234, green: 84, blue: 106},
  {centerX: 140, centerY: 130, halfWidth: 90, halfHeight: 22, radius: 18, red: 250, green: 188, blue: 45},
]

export const layoutB: readonly Shape[] = [
  {centerX: 200, centerY: 120, halfWidth: 48, halfHeight: 36, radius: 14, red: 66, green: 133, blue: 244},
  {centerX: 70, centerY: 120, halfWidth: 34, halfHeight: 34, radius: 34, red: 52, green: 199, blue: 120},
  {centerX: 150, centerY: 50, halfWidth: 100, halfHeight: 20, radius: 10, red: 150, green: 110, blue: 230},
]

export const background = {red: 18, green: 20, blue: 28} as const
