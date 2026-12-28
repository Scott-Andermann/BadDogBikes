// Loads the racing sim into plain Node, for scripts that ride many Races.
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')

module.exports = function loadSim(root) {
  require.extensions['.ts'] = (mod, file) =>
    mod._compile(
      ts.transpileModule(fs.readFileSync(file, 'utf8'), {
        fileName: file,
        compilerOptions: {
          module: ts.ModuleKind.CommonJS,
          target: ts.ScriptTarget.ES2022,
          esModuleInterop: true,
        },
      }).outputText,
      file,
    )
  const from = (name) => require(path.join(root, 'src', name))
  return {
    ...from('racing/raceSim'),
    ...from('racing/routeRace'),
    ...from('racing/physics'),
    ...from('route/routeSim'),
    ...from('racing/tactics'),
    routes: from('race/routes').routes,
  }
}
