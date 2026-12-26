Pod::Spec.new do |s|
  s.name           = 'RideBackupExclusion'
  s.version        = '1.0.0'
  s.summary        = 'Keeps a folder out of iPhone backups'
  s.author         = 'badDogBikes'
  s.homepage       = 'https://github.com/Scott-Andermann/BadDogBikes'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.source_files = '**/*.swift'
end
