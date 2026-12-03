#!/bin/sh
set -e

PORT_VAL="${PORT:-8080}"
API_URL_VAL="${API_BASE_URL:-https://systemcortereconex-api.onrender.com/}"

sed "s/__PORT__/${PORT_VAL}/g" /etc/nginx/conf.d/default.conf.template > /etc/nginx/conf.d/default.conf
printf '{\n  "ApiBaseUrl": "%s"\n}\n' "$API_URL_VAL" > /usr/share/nginx/html/appsettings.Production.json

exec nginx -g "daemon off;"
