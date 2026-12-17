import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import manifest from '../manifest'

describe('PWA manifest and icons', () => {
  it('returns standalone web app manifest with valid icon entries', () => {
    const result = manifest()
    expect(result.name).toBe('Agent Console')
    expect(result.display).toBe('standalone')
    expect(result.start_url).toBe('/dashboard')
    expect(result.icons?.length).toBeGreaterThanOrEqual(3)

    for (const icon of result.icons || []) {
      const publicFilePath = path.join(process.cwd(), 'public', icon.src.replace(/^\//, ''))
      expect(fs.existsSync(publicFilePath)).toBe(true)
    }
    expect(
      fs.existsSync(path.join(process.cwd(), 'public', 'icons', 'apple-touch-icon.png'))
    ).toBe(true)
  })
})
