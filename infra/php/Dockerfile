FROM php:8.4-fpm-bookworm
RUN apt-get update \
    && apt-get install -y --no-install-recommends unzip \
    && docker-php-ext-install -j4 pdo_mysql pcntl \
    && apt-get clean \
    && rm -rf /var/lib/apt/lists/*
COPY --from=composer:2 /usr/bin/composer /usr/local/bin/composer
COPY pool.conf /usr/local/etc/php-fpm.d/zz-spaceflow.conf
COPY start.sh /usr/local/bin/spaceflow-start
WORKDIR /srv/api
ENV COMPOSER_ALLOW_SUPERUSER=1 COMPOSER_HOME=/tmp/composer
CMD ["sh","/usr/local/bin/spaceflow-start"]
