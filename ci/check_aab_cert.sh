#!/bin/bash
# يتأكد أن شهادة توقيع AAB هي نفسها شهادة APK. الاستخدام: check_aab_cert.sh app.aab SIGNING_CERT_SHA256.txt
set -euo pipefail
aab=$(keytool -J-Duser.language=en -printcert -jarfile "$1" | grep -m1 'SHA256:' | sed 's/.*SHA256://' | tr -d ': \r' | tr 'A-F' 'a-f')
[ -n "$aab" ] || { echo "::error::AAB غير موقّع"; exit 1; }
tr -d ': \r' < "$2" | tr 'A-F' 'a-f' | grep -q "$aab" || { echo "::error::شهادة AAB ($aab) تختلف عن شهادة APK"; exit 1; }
echo "AAB cert SHA-256 = $aab (مطابقة)"
