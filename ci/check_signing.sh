#!/bin/bash
# الأسرار الأربعة: كلها أو لا شيء. الإصدار الموسوم لا يُبنى دون توقيع. لا يطبع أي قيمة.
set -euo pipefail
present=(); missing=()
for pair in KS_BASE64:KEYSTORE_BASE64 KS_PASS:KEYSTORE_PASSWORD KS_ALIAS:KEY_ALIAS KS_KEY_PASS:KEY_PASSWORD; do
  var=${pair%%:*}
  if [ -n "${!var:-}" ]; then present+=("${pair##*:}"); else missing+=("${pair##*:}"); fi
done
if [ ${#present[@]} -gt 0 ] && [ ${#missing[@]} -gt 0 ]; then
  echo "::error::إعداد توقيع جزئي. الأسرار الناقصة: ${missing[*]}"; exit 1
fi
if [ ${#present[@]} -eq 0 ]; then
  if [ "${GITHUB_REF_TYPE:-}" = "tag" ]; then echo "::error::لا يمكن إنشاء إصدار رسمي غير موقّع. الأسرار الناقصة: ${missing[*]}"; exit 1; fi
  echo "signed=false" >> "$GITHUB_OUTPUT"
else
  echo "signed=true" >> "$GITHUB_OUTPUT"
fi
