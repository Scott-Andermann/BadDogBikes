const path = require('node:path')

const coreDirectory = path.resolve(__dirname, '../../src/core')

module.exports = {
  rules: {
    'no-external-relative-imports': {
      create(context) {
        const sourceDirectory = path.dirname(context.filename)

        function checkSource({ source }) {
          if (!source || !/^\.{1,2}(\/|$)/.test(source.value)) return

          const destination = path.resolve(sourceDirectory, source.value)
          const fromCore = path.relative(coreDirectory, destination)
          if (
            fromCore === '..' ||
            fromCore.startsWith('..' + path.sep) ||
            path.isAbsolute(fromCore)
          ) {
            context.report({
              node: source,
              message: 'Relative imports in src/core must stay within src/core.',
            })
          }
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
