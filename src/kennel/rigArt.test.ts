/// <reference types="vite/client" />
import { describe, expect, it } from 'vitest'
import { catalog } from '../progression/catalog'
import itemArtSource from '../design/itemArt.ts?raw'
import movesSource from '../../unity/BadDogRace/Assets/Race/SignatureMoves.cs?raw'
import { signatures } from './signatures'

const unityModels = Object.keys(import.meta.glob('../../unity/BadDogRace/Assets/Resources/Riders/*.fbx')).map((p) => p.split('/').pop()!.replace('.fbx', ''))

// A missing model, picture or move doesn't crash: the rider just sees a grey stand-in or a Dog that does nothing.
describe('every catalog item can be shown', () => {
  it.each(catalog.map((i) => [i.id, i] as const))('%s', (id, entry) => {
    expect(itemArtSource).toContain(`/${entry.slot}-${id}/`)
    if (entry.slot !== 'trail') expect(unityModels).toContain(`${entry.slot}-${id}`)
  })

  it('every Dog has a signature move in the app and in Unity', () => {
    for (const dog of catalog.filter((i) => i.slot === 'dog')) {
      expect(signatures[dog.id], dog.id).toBeDefined()
      expect(movesSource).toContain(`{ "${dog.id}", new Move`)
    }
  })
})
