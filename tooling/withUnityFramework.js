const { cpSync, existsSync, readFileSync, rmSync, writeFileSync } = require('node:fs')
const { dirname, join } = require('node:path')
const { withDangerousMod } = require('expo/config-plugins')

const executeHeaderSetup = `    if (![ufw appController])
    {
#ifdef DEBUG
      [ufw setExecuteHeader: &_mh_dylib_header];
#else
      [ufw setExecuteHeader: &_mh_execute_header];
#endif
    }

`

module.exports = (config) =>
  withDangerousMod(config, [
    'ios',
    (modConfig) => {
      const { projectRoot } = modConfig.modRequest
      const frameworkDir = join(projectRoot, 'unity/builds/ios')
      const bridgeDir = dirname(
        require.resolve('@azesmway/react-native-unity/package.json', { paths: [projectRoot] }),
      )
      const frameworks = ['UnityFramework.xcframework', 'UnityFramework.framework']
      const framework = frameworks.find((name) => existsSync(join(frameworkDir, name)))
      if (!framework) {
        throw new Error('Unity framework missing. Run npm run unity:ios before building for iOS.')
      }

      // CocoaPods skips prepare_command for the autolinked local pod.
      for (const name of frameworks) {
        rmSync(join(bridgeDir, 'ios', name), { recursive: true, force: true })
      }
      cpSync(join(frameworkDir, framework), join(bridgeDir, 'ios', framework), {
        recursive: true,
        verbatimSymlinks: true,
      })

      // Unity 6000.7 implements setExecuteHeader as a no-op. The bridge's debug
      // call otherwise requires a linker symbol available only in a debug dylib.
      const viewPath = join(bridgeDir, 'ios', 'RNUnityView.mm')
      const view = readFileSync(viewPath, 'utf8')
      if (view.includes('setExecuteHeader')) {
        if (!view.includes(executeHeaderSetup)) {
          throw new Error(
            'Review the Unity bridge setExecuteHeader patch for this package version.',
          )
        }
        writeFileSync(viewPath, view.replace(executeHeaderSetup, ''))
      }
      return modConfig
    },
  ])
