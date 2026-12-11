/**
 * Expo config plugin: native call popup (card activity + floating bubble service).
 * app.json -> "plugins": ["./plugins/withCallPopup"]
 * Replaces the old withCallPopup plugin. Then run: npx expo prebuild --clean (or eas build).
 */
const fs = require('fs');
const path = require('path');
const {
  withAndroidManifest, withDangerousMod, withMainApplication, withAndroidStyles, AndroidConfig,
} = require('expo/config-plugins');

const PERMS = [
  'android.permission.SYSTEM_ALERT_WINDOW',
  'android.permission.READ_PHONE_STATE',
  'android.permission.READ_CALL_LOG',
  'android.permission.FOREGROUND_SERVICE',
  'android.permission.FOREGROUND_SERVICE_SPECIAL_USE',
  'android.permission.POST_NOTIFICATIONS',
  'android.permission.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS',
];

const pkgOf = (config) => {
  const p = config.android && config.android.package;
  if (!p) throw new Error('withCallPopup: set expo.android.package in app.json');
  return p;
};

module.exports = function withCallPopup(config) {
  // 1) manifest
  config = withAndroidManifest(config, (c) => {
    const pkg = pkgOf(c);
    const m = c.modResults.manifest;
    m['uses-permission'] = m['uses-permission'] || [];
    for (const p of PERMS) {
      if (!m['uses-permission'].some((x) => x.$['android:name'] === p)) {
        m['uses-permission'].push({ $: { 'android:name': p } });
      }
    }
    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(c.modResults);
    const notOurs = (x) => !/callpopup/i.test(x.$['android:name'] || '');
    app.activity = (app.activity || []).filter(notOurs);
    app.service = (app.service || []).filter(notOurs);
    app.receiver = (app.receiver || []).filter(notOurs);

    app.activity.push({
      $: {
        'android:name': `${pkg}.callpopup.CallPopupActivity`,
        'android:theme': '@style/CallPopupTheme',
        'android:exported': 'false',
        'android:excludeFromRecents': 'true',
        'android:taskAffinity': '',
        'android:launchMode': 'standard',
        'android:windowSoftInputMode': 'adjustResize',
        'android:configChanges': 'keyboard|keyboardHidden|orientation|screenSize|screenLayout|uiMode|smallestScreenSize',
      },
    });
    app.service.push({
      $: {
        'android:name': `${pkg}.callpopup.BubbleService`,
        'android:exported': 'false',
        'android:foregroundServiceType': 'specialUse',
      },
      property: [{
        $: {
          'android:name': 'android.app.PROPERTY_SPECIAL_USE_FGS_SUBTYPE',
          'android:value': 'floating_lead_bubble_during_calls',
        },
      }],
    });
    app.receiver.push({
      $: { 'android:name': `${pkg}.callpopup.CallReceiver`, 'android:exported': 'true' },
      'intent-filter': [{ action: [{ $: { 'android:name': 'android.intent.action.PHONE_STATE' } }] }],
    });
    return c;
  });

  // 2) transparent theme for the card activity
  config = withAndroidStyles(config, (c) => {
    const res = c.modResults.resources;
    res.style = (res.style || []).filter((s) => s.$.name !== 'CallPopupTheme');
    const item = (name, v) => ({ $: { name }, _: v });
    res.style.push({
      $: { name: 'CallPopupTheme', parent: 'Theme.AppCompat.Light.NoActionBar' },
      item: [
        item('android:windowIsTranslucent', 'true'),
        item('android:windowBackground', '@android:color/transparent'),
        item('android:backgroundDimEnabled', 'false'),
        item('android:windowAnimationStyle', '@null'),
        item('android:windowNoTitle', 'true'),
        item('android:statusBarColor', '@android:color/transparent'),
      ],
    });
    return c;
  });

  // 3) copy Kotlin files
  config = withDangerousMod(config, ['android', (c) => {
    const pkg = pkgOf(c);
    const src = path.join(__dirname, 'native');
    const dest = path.join(
      c.modRequest.platformProjectRoot, 'app/src/main/java', ...pkg.split('.'), 'callpopup',
    );
    fs.rmSync(dest, { recursive: true, force: true });
    fs.mkdirSync(dest, { recursive: true });
    for (const f of fs.readdirSync(src)) {
      const txt = fs.readFileSync(path.join(src, f), 'utf8').replace(/__PACKAGE__/g, pkg);
      fs.writeFileSync(path.join(dest, f), txt);
    }
    return c;
  }]);

  // 4) register the RN package in MainApplication
  config = withMainApplication(config, (c) => {
    const pkg = pkgOf(c);
    let s = c.modResults.contents;
    if (!s.includes('CallPopupPackage')) {
      s = s.replace(/(package [^\n]+\n)/, `$1\nimport ${pkg}.callpopup.CallPopupPackage`);
      if (s.includes('val packages = PackageList(this).packages')) {
        s = s.replace('val packages = PackageList(this).packages',
          'val packages = PackageList(this).packages\n          packages.add(CallPopupPackage())');
      } else if (/PackageList\(this\)\.packages\.apply\s*\{/.test(s)) {
        s = s.replace(/PackageList\(this\)\.packages\.apply\s*\{/,
          (m) => `${m}\n              add(CallPopupPackage())`);
      } else {
        throw new Error('withCallPopup: could not find PackageList in MainApplication');
      }
    }
    c.modResults.contents = s;
    return c;
  });

  return config;
};
