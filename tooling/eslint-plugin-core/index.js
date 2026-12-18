const path = require('node:path')

const pureDependencies = new Set(['decimal.js'])
const coreDirectory = path.resolve(__dirname, '../../src/core')

module.exports = {
  rules: {
    'core-imports': {
      create(context) {
        const sourceDirectory = path.dirname(context.filename)

        function isCoreRelativeImport(specifier) {
          if (!/^\.{1,2}(\/|$)/.test(specifier) || specifier.includes('\\')) return false

          const destination = path.resolve(sourceDirectory, specifier)
          const fromCore = path.relative(coreDirectory, destination)
          return (
            fromCore !== '' &&
            fromCore !== '..' &&
            !fromCore.startsWith('..' + path.sep) &&
            !path.isAbsolute(fromCore)
          )
        }

        function checkSource({ source }) {
          if (!source || pureDependencies.has(source.value) || isCoreRelativeImport(source.value)) {
            return
          }

          context.report({
            node: source,
            message:
              'Imports and re-exports in src/core must use a relative path within src/core or an explicitly allowed pure dependency.',
          })
        }

        return {
          ImportDeclaration: checkSource,
          ExportNamedDeclaration: checkSource,
          ExportAllDeclaration: checkSource,
        }
      },
    },
  },
}
