#!/usr/bin/env bash
# Verify actual artifacts before staging, including the bundle's binary manifest.
set -euo pipefail

: "${ANDROID_HOME:?Missing Android SDK}"
: "${ANDROID_UPLOAD_CERT_SHA256:?Missing upload certificate fingerprint}"
: "${VERSION_CODE:?Missing version code}"
: "${VERSION_NAME:?Missing version name}"
aab="$1"
apk="$2"
work="$(mktemp -d)"
trap 'rm -f "$work/bundletool.jar" "$work/manifest.xml" "$work/badging" "$work/verify" "$work/signers"; rmdir "$work"' EXIT
tools="$ANDROID_HOME/build-tools/36.0.0"

curl --fail --silent --show-error --location --retry 3 \
    'https://github.com/google/bundletool/releases/download/1.18.3/bundletool-all-1.18.3.jar' \
    -o "$work/bundletool.jar"
echo "a099cfa1543f55593bc2ed16a70a7c67fe54b1747bb7301f37fdfd6d91028e29  $work/bundletool.jar" | shasum -a 256 -c -
java -jar "$work/bundletool.jar" validate --bundle="$aab"
java -jar "$work/bundletool.jar" dump manifest --bundle="$aab" > "$work/manifest.xml"
python3 - "$work/manifest.xml" "$aab" "$apk" <<'PY'
import os, sys, xml.etree.ElementTree as ET, zipfile

manifest = ET.parse(sys.argv[1]).getroot()
android = '{http://schemas.android.com/apk/res/android}'
if (manifest.get('package') != 'com.gredice.dostava'
    or manifest.get(android + 'versionCode') != os.environ['VERSION_CODE']
    or manifest.get(android + 'versionName') != os.environ['VERSION_NAME']
    or manifest.find('uses-sdk').get(android + 'targetSdkVersion') != '36'
    or manifest.find('uses-sdk').get(android + 'minSdkVersion') != '28'):
    sys.exit('Unexpected Delivery bundle identity or SDK')
app = manifest.find('application')
if (app.get(android + 'debuggable', 'false') != 'false'
    or app.get(android + 'allowBackup') != 'false'
    or app.get(android + 'usesCleartextTraffic') != 'false'
    or app.get(android + 'networkSecurityConfig') is not None):
    sys.exit('Unexpected network, backup or debug configuration')
for artifact in sys.argv[2:]:
    with zipfile.ZipFile(artifact) as archive:
        if any(name.endswith(('/reviewer-route.json', '/local_ca.pem')) for name in archive.namelist()):
            sys.exit('Test asset in release build')
permissions = {p.get(android + 'name') for p in manifest if p.tag.startswith('uses-permission')}
if permissions != {'android.permission.INTERNET', 'android.permission.POST_NOTIFICATIONS',
                   'androidx.car.app.MAP_TEMPLATES',
                   'com.gredice.dostava.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION'}:
    sys.exit('Unexpected permissions in merged Delivery manifest')
PY

"$tools/aapt" dump badging "$apk" > "$work/badging"
grep -F "package: name='com.gredice.dostava' versionCode='$VERSION_CODE' versionName='$VERSION_NAME'" "$work/badging"
jarsigner -J-Duser.language=en -verify "$aab" > "$work/verify"
grep -F 'jar verified.' "$work/verify"
if grep -qi 'unsigned entries' "$work/verify"; then exit 1; fi
"$tools/apksigner" verify --print-certs "$apk" > "$work/signers"

normalize_hash() { tr -d ':[:space:]' | tr '[:lower:]' '[:upper:]'; }
expected="$(printf '%s' "$ANDROID_UPLOAD_CERT_SHA256" | normalize_hash)"
apk_hash="$(sed -n 's/^Signer #[0-9]* certificate SHA-256 digest: //p' "$work/signers" | normalize_hash)"
aab_hash="$(keytool -J-Duser.language=en -printcert -jarfile "$aab" | sed -n 's/.*SHA256: //p' | normalize_hash)"
if [[ ! "$expected" =~ ^[A-F0-9]{64}$ || "$expected" != "$apk_hash" || "$expected" != "$aab_hash" ]]; then
    echo "Unexpected Delivery signer" >&2
    exit 1
fi
echo "Verified Delivery AAB and APK for $VERSION_NAME ($VERSION_CODE)"
