/**
 * Expo config plugin: Truecaller-style incoming call popup (Android only).
 *
 * What it does at `expo prebuild` / `eas build` time:
 *  - adds the permissions (phone state, call log, draw-over-apps, battery)
 *  - registers PhoneStateReceiver (wakes the app for incoming calls) and
 *    CallPopupActivity (transparent activity that renders the "CallPopup" React component)
 *  - adds the CallPopupTheme style
 *  - copies the Kotlin sources into android/app/src/main/java/<package>/callpopup
 *  - registers CallPopupPackage in MainApplication
 */
const fs = require('fs');
const path = require('path');
const {
  withAndroidManifest,
  withAndroidStyles,
  withDangerousMod,
  withMainApplication,
} = require('expo/config-plugins');

const PERMISSIONS = [
  'android.permission.READ_PHONE_STATE',
  'android.permission.READ_CALL_LOG',
  'android.permission.SYSTEM_ALERT_WINDOW',
  'android.permission.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS',
];

const KOTLIN_FILES = [
  'CallPopupConfig.kt',
  'PhoneStateReceiver.kt',
  'CallPopupActivity.kt',
  'CallPopupModule.kt',
  'CallPopupPackage.kt',
];

function getPackage(config) {
  const pkg = config.android && config.android.package;
  if (!pkg) {
    throw new Error(
      '[withCallPopup] "android.package" is missing in app.json. Set it before building.'
    );
  }
  return pkg;
}

const withManifest = (config) =>
  withAndroidManifest(config, (cfg) => {
    const pkg = getPackage(cfg);
    const manifest = cfg.modResults.manifest;

    // permissions
    manifest['uses-permission'] = manifest['uses-permission'] || [];
    for (const name of PERMISSIONS) {
      const exists = manifest['uses-permission'].some((p) => p.$['android:name'] === name);
      if (!exists) manifest['uses-permission'].push({ $: { 'android:name': name } });
    }

    const app = manifest.application[0];

    // receiver
    app.receiver = app.receiver || [];
    const receiverName = `${pkg}.callpopup.PhoneStateReceiver`;
    if (!app.receiver.some((r) => r.$['android:name'] === receiverName)) {
      app.receiver.push({
        $: { 'android:name': receiverName, 'android:exported': 'true' },
        'intent-filter': [
          {
            $: { 'android:priority': '999' },
            action: [{ $: { 'android:name': 'android.intent.action.PHONE_STATE' } }],
          },
        ],
      });
    }

    // popup activity
    app.activity = app.activity || [];
    const activityName = `${pkg}.callpopup.CallPopupActivity`;
    if (!app.activity.some((a) => a.$['android:name'] === activityName)) {
      app.activity.push({
        $: {
          'android:name': activityName,
          'android:theme': '@style/CallPopupTheme',
          'android:exported': 'false',
          'android:excludeFromRecents': 'true',
          'android:taskAffinity': '',
          'android:showWhenLocked': 'true',
          'android:windowSoftInputMode': 'adjustResize',
          'android:configChanges':
            'keyboard|keyboardHidden|orientation|screenSize|screenLayout|uiMode|smallestScreenSize',
        },
      });
    }
    return cfg;
  });

const withTheme = (config) =>
  withAndroidStyles(config, (cfg) => {
    const styles = cfg.modResults;
    styles.resources.style = styles.resources.style || [];
    if (!styles.resources.style.some((s) => s.$.name === 'CallPopupTheme')) {
      const item = (name, value) => ({ $: { name }, _: value });
      styles.resources.style.push({
        $: { name: 'CallPopupTheme', parent: 'Theme.AppCompat.Light.NoActionBar' },
        item: [
          item('android:windowIsTranslucent', 'true'),
          item('android:windowBackground', '@android:color/transparent'),
          item('android:windowNoTitle', 'true'),
          item('android:windowAnimationStyle', '@null'),
          item('android:backgroundDimEnabled', 'false'),
          item('android:statusBarColor', '@android:color/transparent'),
          item('android:navigationBarColor', '@android:color/transparent'),
        ],
      });
    }
    return cfg;
  });

const withSources = (config) =>
  withDangerousMod(config, [
    'android',
    async (cfg) => {
      const pkg = getPackage(cfg);
      const srcDir = path.join(__dirname, 'call-popup-native');
      const destDir = path.join(
        cfg.modRequest.platformProjectRoot,
        'app/src/main/java',
        ...pkg.split('.'),
        'callpopup'
      );
      fs.mkdirSync(destDir, { recursive: true });
      for (const file of KOTLIN_FILES) {
        const text = fs
          .readFileSync(path.join(srcDir, file), 'utf8')
          .replace(/__APP_PACKAGE__/g, pkg)
          .replace(/__PACKAGE__/g, pkg);
        fs.writeFileSync(path.join(destDir, file), text);
      }
      return cfg;
    },
  ]);

const withPackage = (config) =>
  withMainApplication(config, (cfg) => {
    const pkg = getPackage(cfg);
    const line = `add(${pkg}.callpopup.CallPopupPackage())`;
    let src = cfg.modResults.contents;
    if (src.includes('CallPopupPackage()')) return cfg;

    if (src.includes('// add(MyReactNativePackage())')) {
      src = src.replace(
        '// add(MyReactNativePackage())',
        `// add(MyReactNativePackage())\n              ${line}`
      );
    } else if (/PackageList\(this\)\.packages\.apply\s*\{/.test(src)) {
      src = src.replace(
        /PackageList\(this\)\.packages\.apply\s*\{/,
        (m) => `${m}\n              ${line}`
      );
    } else {
      throw new Error(
        '[withCallPopup] Could not find getPackages() in MainApplication.kt. ' +
          `Add this line manually inside PackageList(this).packages.apply { }: ${line}`
      );
    }
    cfg.modResults.contents = src;
    return cfg;
  });

module.exports = function withCallPopup(config) {
  config = withManifest(config);
  config = withTheme(config);
  config = withSources(config);
  config = withPackage(config);
  return config;
};
