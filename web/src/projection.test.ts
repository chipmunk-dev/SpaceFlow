import { describe, expect, it } from 'vitest'
import { OrthographicCamera, Vector3 } from 'three'
import { clampPan, projection } from './projection'
import type { Space } from './domain'

describe('desk label alignment', () => {
  const frame = { width: 854, height: 540 }
  const size = { width: 18, depth: 12 }
  for (const overhead of [true, false]) {
    it('agrees with the Three.js camera at zoom and pan, overhead=' + overhead, () => {
      const plane = projection(size, frame, { overhead, zoom: 1.45, offset: { x: 45, y: -53 } })
      const camera = new OrthographicCamera(-427, 427, 270, -270, 0.1, 125)
      camera.position.set(...plane.eye)
      camera.lookAt(...plane.target)
      camera.zoom = plane.scale
      camera.updateProjectionMatrix()
      camera.updateMatrixWorld()
      for (const [x, z] of [
        [5625, 1700],
        [1360, 9810],
        [15530, 5700],
      ]) {
        const p = plane.locate({ x_mm: x, z_mm: z } as Space)
        const v = new Vector3(x / 1000 - 9, 1.78, z / 1000 - 6).project(camera)
        expect(p.x).toBeCloseTo(((v.x + 1) * frame.width) / 2, 5)
        expect(p.y).toBeCloseTo(((1 - v.y) * frame.height) / 2, 5)
      }
    })
  }
  it('limits dragging and restores a centred view', () => {
    expect(clampPan({ x: 854, y: -880 }, frame, 2)).toEqual({ x: 427, y: -270 })
    expect(clampPan({ x: 200, y: 200 }, frame, 1)).toEqual({ x: 0, y: 0 })
  })
})
