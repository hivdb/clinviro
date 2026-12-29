#! /bin/bash

set -e

cd `dirname $0`/..
if [ -z "$1" ]; then
    echo "Usage: $0 <VERSION>" >&2
    exit 1
fi

docker buildx build . --pull --push \
    --platform linux/amd64 \
    -t hivdb/clinviro:latest \
    -t hivdb/clinviro:$1
