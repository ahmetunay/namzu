import { expect, it } from 'vitest'
import { palComputerImageSize } from './pal-computer-image.js'

it('says "about 1.2 GB" for the bundled image', () => {
	expect(palComputerImageSize()).toBe('about 1.2 GB')
})
