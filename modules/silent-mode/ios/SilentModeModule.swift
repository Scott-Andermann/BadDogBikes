import AudioToolbox
import ExpoModulesCore

/// iOS has no call that says whether Silent Mode is on. A system sound does follow it: in Silent Mode it is skipped and
/// ends at once. So this plays half a second of silence as one and times it.
public class SilentModeModule: Module {
  private static let seconds = 0.5
  private var sound: SystemSoundID = 0

  public func definition() -> ModuleDefinition {
    Name("SilentMode")

    /// False when it can't tell.
    AsyncFunction("isOn") { (promise: Promise) in
      guard self.prepare() else {
        promise.resolve(false)
        return
      }
      let started = ProcessInfo.processInfo.systemUptime
      AudioServicesPlaySystemSoundWithCompletion(self.sound) {
        promise.resolve(ProcessInfo.processInfo.systemUptime - started < Self.seconds / 2)
      }
    }.runOnQueue(.main)

    OnDestroy {
      if self.sound != 0 {
        AudioServicesDisposeSystemSoundID(self.sound)
      }
    }
  }

  private func prepare() -> Bool {
    if sound != 0 {
      return true
    }
    let file = FileManager.default.temporaryDirectory.appendingPathComponent("silence.wav")
    guard (try? Self.silence().write(to: file)) != nil,
      AudioServicesCreateSystemSoundID(file as CFURL, &sound) == kAudioServicesNoError else {
      sound = 0
      return false
    }
    var follows: UInt32 = 1
    AudioServicesSetProperty(
      kAudioServicesPropertyIsUISound, UInt32(MemoryLayout<SystemSoundID>.size), &sound,
      UInt32(MemoryLayout<UInt32>.size), &follows)
    return true
  }

  /// A mono 16-bit WAV of nothing.
  private static func silence() -> Data {
    let rate: UInt32 = 8000
    let size = UInt32(Double(rate) * seconds) * 2
    var data = Data()
    func number<T: FixedWidthInteger>(_ value: T) {
      withUnsafeBytes(of: value.littleEndian) { data.append(contentsOf: $0) }
    }
    data.append(contentsOf: "RIFF".utf8)
    number(36 + size)
    data.append(contentsOf: "WAVEfmt ".utf8)
    number(UInt32(16))
    number(UInt16(1))
    number(UInt16(1))
    number(rate)
    number(rate * 2)
    number(UInt16(2))
    number(UInt16(16))
    data.append(contentsOf: "data".utf8)
    number(size)
    data.append(Data(count: Int(size)))
    return data
  }
}
