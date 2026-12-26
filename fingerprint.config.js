// The runtime version decides which builds an EAS Update can reach. The race scene is native code
// built from the Unity project, so a change there must change the fingerprint too.
const unity = 'unity/BadDogRace'

/** @type {import('expo/fingerprint').Config} */
module.exports = {
  extraSources: ['Assets', 'Packages', 'ProjectSettings'].map((dir) => ({
    type: 'dir',
    filePath: `${unity}/${dir}`,
    reasons: ['unity'],
  })),
  ignorePaths: [
    // Regenerated from code, with new IDs, by every Unity build.
    `${unity}/Assets/Scenes/Race.unity`,
    // Written by scripts/build-unity-ios.sh, and left out of the build by .easignore.
    `${unity}/Assets/Plugins.meta`,
    `${unity}/Assets/Plugins/iOS.meta`,
    `${unity}/Assets/Plugins/iOS/**/*`,
    // Written into the bridge package by tooling/withUnityFramework during prebuild.
    '**/node_modules/@azesmway/react-native-unity/ios/UnityFramework.*/**/*',
    '**/node_modules/@azesmway/react-native-unity/ios/RNUnityView.mm',
  ],
}
