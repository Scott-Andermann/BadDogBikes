/// <reference types="node" />
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { catalog } from '../progression/catalog'

const unity = join(__dirname, '../../unity/BadDogRace/Assets')
const itemArtSource = readFileSync(join(__dirname, '../design/itemArt.ts'), 'utf8')
const movesSource = readFileSync(join(unity, 'Race/SignatureMoves.cs'), 'utf8')
const unityModels = readdirSync(join(unity, 'Resources/Riders'))
  .filter((f) => f.endsWith('.fbx'))
  .map((f) => f.replace('.fbx', ''))

// A missing model, picture or move doesn't crash: the rider just sees a grey stand-in or a Dog that does nothing.
describe('every catalog item can be shown', () => {
  it.each(catalog.filter((i) => i.slot !== 'move').map((i) => [i.id, i] as const))(
    '%s',
    (id, entry) => {
      expect(itemArtSource).toContain(`/${entry.slot}-${id}/`)
      if (entry.slot !== 'trail') expect(unityModels).toContain(`${entry.slot}-${id}`)
    },
  )

  it('every signature move has its animation in Unity', () => {
    const missing = catalog.filter(
      (i) => i.slot === 'move' && !movesSource.includes(`{ "${i.id}", new Move`),
    )
    expect(missing.map((i) => i.id)).toEqual([])
  })
})
