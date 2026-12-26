// Ride files hold heart rate, so Android's cloud backup must not take them. Moving to a new phone still does.
const { mkdirSync, writeFileSync } = require('node:fs')
const { join } = require('node:path')
const { AndroidConfig, withAndroidManifest, withDangerousMod } = require('expo/config-plugins')

const exclude = '<exclude domain="file" path="rides/" />'
const xml = (body) => `<?xml version="1.0" encoding="utf-8"?>\n${body}\n`
const files = {
  // Android 11 and older.
  'ride_backup_rules.xml': xml(`<full-backup-content>
  ${exclude}
</full-backup-content>`),
  // Android 12 and newer. With no device-transfer section, a move to a new phone takes everything.
  'ride_data_extraction_rules.xml': xml(`<data-extraction-rules>
  <cloud-backup>
    ${exclude}
  </cloud-backup>
</data-extraction-rules>`),
}

const withRules = (config) =>
  withDangerousMod(config, [
    'android',
    (modConfig) => {
      const folder = join(modConfig.modRequest.platformProjectRoot, 'app/src/main/res/xml')
      mkdirSync(folder, { recursive: true })
      for (const [name, content] of Object.entries(files)) {
        writeFileSync(join(folder, name), content)
      }
      return modConfig
    },
  ])

module.exports = (config) =>
  withAndroidManifest(withRules(config), (modConfig) => {
    const application = AndroidConfig.Manifest.getMainApplicationOrThrow(modConfig.modResults)
    application.$['android:fullBackupContent'] = '@xml/ride_backup_rules'
    application.$['android:dataExtractionRules'] = '@xml/ride_data_extraction_rules'
    return modConfig
  })
