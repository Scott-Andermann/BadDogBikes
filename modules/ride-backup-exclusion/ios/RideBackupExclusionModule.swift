import ExpoModulesCore

/// Ride files hold heart rate, so they stay out of iCloud and computer backups.
public class RideBackupExclusionModule: Module {
  public func definition() -> ModuleDefinition {
    Name("RideBackupExclusion")

    /// Excluding a folder covers everything in it.
    AsyncFunction("exclude") { (folder: URL) in
      var url = folder
      var values = URLResourceValues()
      values.isExcludedFromBackup = true
      try url.setResourceValues(values)
    }
  }
}
