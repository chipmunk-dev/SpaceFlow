import {
  BoxGeometry,
  Color,
  CylinderGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  Object3D,
  SphereGeometry,
  type BufferGeometry,
} from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import type { Space, Status } from './domain'

type Shape = 'box' | 'soft' | 'tube' | 'pot' | 'ball' | 'glass' | 'shade'
type Part = 'wood' | 'fabric' | 'carpet' | 'item'
type Placement = { matrix: Matrix4; color: Color; resource: number; part: Part }
type Batch = { mesh: InstancedMesh; instances: Placement[] }

const geometry = (shape: Shape): BufferGeometry => {
  switch (shape) {
    case 'tube':
      return new CylinderGeometry(0.5, 0.5, 1, 16)
    case 'pot':
      return new CylinderGeometry(0.5, 0.38, 1, 16)
    case 'ball':
      return new SphereGeometry(0.5, 10, 8)
    case 'soft':
      return new RoundedBoxGeometry(1, 1, 1, 1, 0.108)
    case 'shade':
      return new CylinderGeometry(0.5, 0.5, 1, 24)
    default:
      return new BoxGeometry()
  }
}

const wood = '#ebc99a',
  edge = '#c9af88',
  white = '#faf9ef',
  steel = '#66736e',
  chrome = '#b7c3bc'
const deep = '#2f5448',
  green = '#6f9983'

export class LoungeModel {
  readonly root = new Group()
  private parts = new Map<Shape, Placement[]>()
  private batches: Batch[] = []
  private local = new Object3D()
  private anchor = new Object3D()
  private resource = 0
  private offsetX: number
  private offsetZ: number

  constructor(spaces: Space[], widthMeters: number, depthMeters: number) {
    this.offsetX = widthMeters / 2
    this.offsetZ = depthMeters / 2
    this.floor(widthMeters, depthMeters)
    for (const seat of spaces) {
      this.resource = seat.id
      this.anchor.position.set(seat.x_mm / 1000 - this.offsetX, 0, seat.z_mm / 1000 - this.offsetZ)
      this.anchor.rotation.y = (-seat.rotation * Math.PI) / 180
      this.anchor.updateMatrix()
      if (seat.kind === 'room') this.meeting(seat)
      else this.desk(seat)
    }
    this.finish()
  }

  // Combine repeated objects into a single draw call per shape and material.
  private add(
    shape: Shape,
    x: number,
    h: number,
    z: number,
    width: number,
    height: number,
    depth: number,
    color: string,
    part: Part = 'item',
    yaw = 0,
    pitch = 0,
    roll = 0,
  ) {
    this.local.position.set(x, h, z)
    this.local.scale.set(width, height, depth)
    this.local.rotation.set(pitch, yaw, roll)
    this.local.updateMatrix()
    const matrix = new Matrix4().multiplyMatrices(this.anchor.matrix, this.local.matrix)
    if (!this.parts.has(shape)) this.parts.set(shape, [])
    this.parts.get(shape)!.push({ matrix, color: new Color(color), resource: this.resource, part })
  }

  private floor(width: number, depth: number) {
    this.anchor.position.set(-this.offsetX, 0, -this.offsetZ)
    this.anchor.updateMatrix()
    const box = this.add.bind(this, 'box')
    box(width / 2, -0.2, depth / 2, width + 0.18, 0.32, depth + 0.18, '#ced9d3')
    box(width / 2, -0.052, depth / 2, width + 0.12, 0.1, depth + 0.12, '#f7f1e3')
    for (let i = 0; i < depth * 2; i++) {
      box(width / 2, 0.002, i * 0.5 + 0.25, width, 0.008, 0.492, i % 3 === 0 ? '#f3ebdc' : '#f7efe1')
    }
    box(3.96, 0.016, 7.68, 7.38, 0.026, 7.35, '#e1e8df')
    box(10.48, 0.016, 7.68, 5.32, 0.026, 7.35, '#dee7e6')
    box(7.72, 0.23, 7.68, 0.12, 0.46, 7.48, white)
    box(0, 0.235, depth / 2, 0.12, 0.47, depth, white)
    box(width, 0.25, depth / 2, 0.12, 0.5, depth, white)
    box(width / 2, 0.28, 0.03, width, 0.56, 0.15, '#edece4')
    const panes = 8
    for (let i = 0; i <= panes; i++) {
      box((i * width) / panes, 1.12, 0.04, 0.095, 2.24, 0.16, white)
      if (i < panes) {
        box(
          ((i + 0.5) * width) / panes,
          1.3,
          0.015,
          width / panes - 0.09,
          1.75,
          0.048,
          i % 2 ? '#c4dfe2' : '#cce5e5',
        )
        box(((i + 0.5) * width) / panes, 2.11, 0.05, width / panes, 0.056, 0.18, white)
      }
    }
    box(width / 2, 2.25, 0.04, width + 0.1, 0.095, 0.21, white)
    box(width / 2, 0.53, 0.14, width, 0.075, 0.4, white)
    for (const [x, w] of [
      [2.03, 4.06],
      [12.4, 11.2],
    ])
      box(x, 0.105, depth, w, 0.21, 0.13, white)
    for (const [x, z, scale] of [
      [0.53, 3.6, 0.83],
      [7.71, 3.6, 1.02],
      [13.36, 3.62, 0.82],
      [17.48, 3.45, 1],
      [0.49, 11.47, 0.86],
      [7.71, 11.42, 0.92],
      [13.15, 11.58, 0.94],
    ]) {
      this.plant(x, z, scale)
    }
    for (const x of [4.15, 6.74]) {
      box(x, 0.12, depth, 0.15, 0.24, 0.17, edge)
    }
    for (const dx of [-1, 1])
      this.add('box', 5.47 + dx * 0.13, 0.028, 11.65, 0.36, 0.015, 0.055, deep, 'item', (-dx * Math.PI) / 4)
  }

  private plant(x: number, z: number, size: number) {
    this.add('shade', x, 0.042, z, 0.93 * size, 0.01, 0.76 * size, '#395149')
    this.add('pot', x, 0.33 * size, z, 0.69 * size, 0.63 * size, 0.69 * size, white)
    this.add('tube', x, 0.64 * size, z, 0.59 * size, 0.02, 0.59 * size, '#726547')
    this.add('tube', x, 0.9 * size, z, 0.065, 1.2 * size, 0.065, '#795e42')
    for (let i = 0; i < 15; i++) {
      const theta = i * 2.39
      const distance = 0.33 * size * (1 - i / 25)
      this.add(
        'ball',
        x + Math.cos(theta) * distance,
        (0.91 + i * 0.047) * size,
        z + Math.sin(theta) * distance,
        0.31 * size,
        0.78 * size,
        0.21 * size,
        ['#56845d', '#86ae69', '#52825b', '#79a570', '#a7c588'][i % 5],
        'item',
        -theta,
        0,
        -0.88 + i * 0.023,
      )
    }
  }

  private chair(x: number, z: number, direction: number, color: string) {
    this.add('shade', x, 0.044, z, 0.69, 0.012, 0.62, '#30483d')
    this.add('tube', x, 0.265, z, 0.075, 0.38, 0.075, steel)
    for (let i = 0; i < 5; i++) {
      const theta = (i * Math.PI * 2) / 5
      const dx = Math.sin(theta),
        dz = Math.cos(theta)
      this.add('box', x + dx * 0.128, 0.119, z + dz * 0.128, 0.045, 0.036, 0.275, steel, 'item', theta)
      this.add('ball', x + dx * 0.258, 0.08, z + dz * 0.258, 0.074, 0.088, 0.074, steel)
    }
    this.add('soft', x, 0.467, z, 0.61, 0.144, 0.555, color, 'fabric')
    this.add('soft', x, 0.7, z + direction * 0.265, 0.63, 0.54, 0.116, color, 'fabric', 0, 0.118 * direction)
    for (const side of [-1, 1]) {
      this.add('soft', x + side * 0.293, 0.589, z + direction * 0.058, 0.067, 0.21, 0.382, color, 'fabric')
    }
  }

  private desk(seat: Space) {
    const w = seat.width_mm / 1000,
      d = seat.depth_mm / 1000
    const isFocus = seat.features.includes('monitor')
    this.add('soft', 0, 0.045, 0.23, w + 0.205, 0.028, 1.69, isFocus ? '#cbdad8' : '#e8e3d3', 'carpet')
    for (const side of [-1, 1]) {
      this.add('box', side * (w / 2 - 0.11), 0.385, 0, 0.075, 0.69, d - 0.13, white)
      this.add('box', side * (w / 2 - 0.11), 0.083, 0, 0.095, 0.045, d, chrome)
    }
    this.add('soft', 0, 0.75, 0, w, 0.094, d, wood, 'wood')
    if (isFocus) {
      this.add('box', 0, 0.89, -0.17, 0.064, 0.18, 0.06, steel)
      this.add('box', 0, 0.809, -0.17, 0.36, 0.022, 0.235, chrome)
      this.add('soft', 0, 1.17, -0.205, 0.77, 0.418, 0.064, '#364740')
      this.add('box', 0, 1.17, -0.166, 0.72, 0.357, 0.018, '#799697')
      this.add('soft', -0.036, 0.814, 0.128, 0.48, 0.03, 0.161, white)
      this.add('ball', 0.35, 0.823, 0.124, 0.095, 0.044, 0.136, white)
    } else {
      this.add('soft', -0.05, 0.813, 0.059, 0.51, 0.022, 0.316, '#b9c7c3')
      this.add('box', -0.05, 0.971, -0.127, 0.51, 0.317, 0.026, steel, 'item', 0, -0.155)
      this.add('box', -0.05, 0.981, -0.11, 0.479, 0.277, 0.014, '#7c9390', 'item', 0, -0.155)
      this.add('box', -0.05, 0.828, 0.028, 0.43, 0.009, 0.151, '#526860')
      this.add(
        'box',
        0.401,
        0.82,
        0.051,
        0.204,
        0.042,
        0.286,
        seat.zone === 'A' ? '#adba85' : '#aa8364',
        'item',
        -0.13,
      )
      this.add('tube', -0.48, 0.876, -0.142, 0.135, 0.16, 0.135, white)
      this.add('tube', -0.48, 0.956, -0.142, 0.104, 0.008, 0.104, '#84634e')
    }
    this.chair(0.028, 0.707, 1, isFocus ? '#496966' : deep)
  }

  private meeting(seat: Space) {
    const w = seat.width_mm / 1000,
      d = seat.depth_mm / 1000
    this.add('box', 0, 0.03, 0, w, 0.055, d, '#e2e5d9', 'carpet')
    this.add('box', 0, 0.63, -d / 2, w, 0.126 + 1.14, 0.111, '#ecece4')
    if (seat.features.includes('display'))
      this.add('box', 0, 0.81, -d / 2 + 0.07, 1.35, 0.69, 0.083, '#45544b')
    this.add('glass', -w / 2, 0.586, 0, 0.042, 1.136, d, '#badad6')
    this.add('box', -w / 2, 1.18, 0, 0.072, 0.06, d, white)
    for (const dz of [-d / 2, 0, d / 2]) this.add('box', -w / 2, 0.61, dz, 0.068, 1.22, 0.069, white)
    const tableWidth = seat.capacity <= 2 ? 1.41 : seat.capacity <= 4 ? 2.07 : 2.95
    this.add('soft', 0, 0.77, 0, tableWidth, 0.091, 1.225, '#edc593', 'wood')
    for (const direction of [-1, 1]) {
      this.add('tube', direction * tableWidth * 0.315, 0.408, 0, 0.207, 0.68, 0.207, chrome)
      const count = direction === 1 ? Math.ceil(seat.capacity / 2) : Math.floor(seat.capacity / 2)
      const chairs = Array.from({ length: count }, (_, i) => (i - (count - 1) / 2) * 0.924)
      for (const dx of chairs) this.chair(dx, direction * 0.994, direction, green)
    }
    this.add('soft', 0, 0.829, 0, 0.45, 0.025, 0.165, steel)
    this.add('tube', tableWidth * 0.335, 0.868, -0.07, 0.128, 0.105, 0.128, white)
    this.add('ball', tableWidth * 0.335, 0.991, -0.07, 0.21, 0.22, 0.22, '#72a06e')
  }

  private finish() {
    for (const [shape, instances] of this.parts) {
      const transparent = shape === 'glass' || shape === 'shade'
      const material = new MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.85,
        transparent,
        depthWrite: !transparent,
        opacity: shape === 'glass' ? 0.31 : shape === 'shade' ? 0.135 : 1,
      })
      const mesh = new InstancedMesh(geometry(shape), material, instances.length)
      mesh.castShadow = !transparent
      mesh.receiveShadow = !transparent
      mesh.userData.spaces = instances.map((item) => item.resource)
      instances.forEach((item, index) => {
        mesh.setMatrixAt(index, item.matrix)
        mesh.setColorAt(index, item.color)
      })
      this.batches.push({ mesh, instances })
      this.root.add(mesh)
    }
    this.parts.clear()
  }

  paint(visible: Set<number>, status: Map<number, Status>, selected?: number) {
    const muted = new Color('#edece6')
    const tones = {
      available: new Color('#00a974'),
      taken: new Color('#a1aca6'),
      blocked: new Color('#d5a355'),
      mine: new Color('#5184c3'),
    }
    const shade = new Color()
    for (const { mesh, instances } of this.batches) {
      instances.forEach(({ color, resource, part }, index) => {
        if (!resource) return
        const state = status.get(resource) ?? 'available'
        shade.copy(color)
        if (!visible.has(resource)) shade.lerp(muted, 0.78)
        else if (part !== 'item') {
          if (resource === selected) shade.lerp(tones[state], part === 'wood' ? 0.38 : 0.84)
          else if (state !== 'available') shade.lerp(tones[state], part === 'wood' ? 0.58 : 0.8)
        } else if (state === 'taken') shade.lerp(muted, 0.37)
        mesh.setColorAt(index, shade)
      })
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    }
  }

  dispose() {
    for (const { mesh } of this.batches) {
      mesh.dispose()
      mesh.geometry.dispose()
      if (!Array.isArray(mesh.material)) mesh.material.dispose()
    }
  }
}
