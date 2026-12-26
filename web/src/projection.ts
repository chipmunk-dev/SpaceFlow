import type { Space } from './domain'

export type Dimensions = { width: number; depth: number }
export type Frame = { width: number; height: number }
export type Point = { x: number; y: number }
export type CameraView = { zoom: number; offset: Point; overhead: boolean }

// Positions in metres around the centre of the floor. All pan offsets are in CSS pixels.
export function projection(size: Dimensions, frame: Frame, view: CameraView) {
  const azimuth = view.overhead ? 0 : 0.16
  const elevation = view.overhead ? Math.PI / 2 - 0.002 : 0.83
  const co = Math.cos(azimuth),
    si = Math.sin(azimuth)
  const up = Math.sin(elevation),
    front = Math.cos(elevation)
  const span = size.width * co + size.depth * si
  const rise = (size.depth * co + size.width * si) * up + 2.75 * front
  const fit = Math.max(1, Math.min((frame.width - 44) / span, (frame.height - 32) / rise))
  const scale = fit * view.zoom
  const ox = view.offset.x / scale,
    oz = view.offset.y / (scale * up)
  const target: [number, number, number] = [-co * ox - si * oz, 0.84, si * ox - co * oz]
  const eye: [number, number, number] = [
    target[0] + si * front * 44,
    target[1] + up * 44,
    target[2] + co * front * 44,
  ]

  function locate(s: Space, height = 1.78): Point {
    const x = s.x_mm / 1000 - size.width / 2
    const z = s.z_mm / 1000 - size.depth / 2
    return {
      x: frame.width / 2 + view.offset.x + (x * co - z * si) * scale,
      y: frame.height / 2 + view.offset.y + ((x * si + z * co) * up - (height - target[1]) * front) * scale,
    }
  }

  return { locate, eye, target, scale }
}

export function clampPan(point: Point, frame: Frame, zoom: number) {
  const limit = (n: number, length: number) => Math.sign(n) * Math.min(Math.abs(n), (length * (zoom - 1)) / 2)
  return { x: limit(point.x, frame.width), y: limit(point.y, frame.height) }
}
