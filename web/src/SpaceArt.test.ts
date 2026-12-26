import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { SpaceArt } from './SpaceArt'

describe('room preview cards', () => {
  it.each([1, 2, 3, 4, 5, 6])(
    'matches the selected %i-person capacity in the detail and history cards',
    (capacity) => {
      for (const compact of [true, false]) {
        const markup = renderToStaticMarkup(
          createElement(SpaceArt, { space: { zone: 'M', capacity, features: ['display'] }, compact }),
        )
        expect(markup.match(/class="room-chair"/g)).toHaveLength(capacity)
        expect(markup).toContain('class="room-screen"')
        expect(markup).toContain(compact ? 'class="place-art"' : 'class="space-art"')
      }
    },
  )
  it('removes the screen when display sharing is disabled', () => {
    const markup = renderToStaticMarkup(
      createElement(SpaceArt, { space: { zone: 'M', capacity: 4, features: ['power'] } }),
    )
    expect(markup).not.toContain('room-screen')
  })
})
