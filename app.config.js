// The development build gets its own app ID, so it installs beside the TestFlight build.
module.exports = ({ config }) => {
  if (process.env.APP_VARIANT !== 'development') return config

  const darkIcon = config.ios.icon.dark
  return {
    ...config,
    name: 'Bad Dog Dev',
    scheme: `${config.scheme}-dev`,
    icon: darkIcon,
    ios: {
      ...config.ios,
      bundleIdentifier: `${config.ios.bundleIdentifier}.dev`,
      icon: darkIcon,
    },
    android: { ...config.android, package: `${config.android.package}.dev` },
  }
}
