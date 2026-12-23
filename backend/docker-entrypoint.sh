#!/bin/sh
set -e

[ -f .env ] || cp .env.example .env
# A fixed APP_KEY should be provided as an environment variable in production;
# this only fills the local .env when none is given.
if [ -z "$APP_KEY" ] && ! grep -q '^APP_KEY=base64' .env; then
  php artisan key:generate --force
fi

php artisan pos:wait-db
php artisan pos:migrate
php artisan pos:admin
php artisan config:cache
php artisan route:cache

# Railway / Render give the port in $PORT
exec php artisan serve --host=0.0.0.0 --port="${PORT:-8000}"
