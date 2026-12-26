import { clearOldExports } from './exportRideFit.native'

/** A cache folder holding these files, some of which refuse to go, and one subfolder with a matching name. */
function fakeCache(names: string[], locked: string[] = []) {
  const left = new Set(names)
  class File {
    constructor(readonly name: string) {}
    delete() {
      if (locked.includes(this.name)) throw new Error('locked')
      left.delete(this.name)
    }
  }
  const folder = { name: 'badDogBikes-folder.fit', delete: jest.fn() }
  class Directory {
    list = () => [folder, ...names.map((name) => new File(name))]
  }
  const fileSystem = { File, Directory, Paths: { cache: 'cache' } }
  return { fileSystem: fileSystem as unknown as typeof import('expo-file-system'), left, folder }
}

const old = 'badDogBikes-2026-01-01-080000.fit'

it('deletes earlier exports from the cache, and no other file or folder', () => {
  const others = ['badDogBikes-ride-1.json', 'other.fit', 'badDogBikes-notes.fit.txt']
  const { fileSystem, left, folder } = fakeCache([old, 'badDogBikes-2026-12-19.fit', ...others])
  clearOldExports(fileSystem)
  expect([...left]).toEqual(others)
  expect(folder.delete).not.toHaveBeenCalled()
})

it('never throws, so the export goes on, and deletes what it can', () => {
  const second = 'badDogBikes-2026-01-02-080000.fit'
  const { fileSystem, left } = fakeCache([old, second], [old])
  clearOldExports(fileSystem)
  expect([...left]).toEqual([old])

  class Unlistable {
    list() {
      throw new Error('no listing')
    }
  }
  expect(() => clearOldExports({ ...fileSystem, Directory: Unlistable } as never)).not.toThrow()
})
