#!/bin/sh
set -eu

mkdir -p storage/framework/cache/data storage/framework/sessions storage/framework/views storage/logs bootstrap/cache
fingerprint="$(sha256sum composer.json composer.lock)"
if [ ! -f vendor/autoload.php ] || [ "$(cat vendor/.spaceflow-deps 2>/dev/null || true)" != "$fingerprint" ]; then
    composer install --prefer-dist --no-interaction --no-progress
    printf '%s' "$fingerprint" > vendor/.spaceflow-deps
fi
php artisan package:discover --quiet
php artisan migrate --force --no-interaction
php artisan db:seed --force --no-interaction
chown -R www-data:www-data storage bootstrap/cache
exec php-fpm -F
