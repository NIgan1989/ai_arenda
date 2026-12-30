#!/usr/bin/env bash
# Скачать последний зашифрованный снимок директа и расшифровать.
# bash scripts/instagram/inbox-read.sh [закрытый_ключ] [папка]  → <папка>/inbox.json
set -euo pipefail
KEY="${1:-/mnt/project-files/instagram-inbox/private.pem}"
DIR="${2:-/tmp/ig-inbox}"
REPO="${GITHUB_REPOSITORY:-NIgan1989/ai_arenda}"
mkdir -p "$DIR" && cd "$DIR"
ID=$(gh api "repos/$REPO/actions/artifacts?name=instagram-inbox&per_page=1" --jq '.artifacts[0].id')
[ -n "$ID" ] && [ "$ID" != "null" ] || { echo "снимков нет: запустите workflow «Instagram (директ)»"; exit 1; }
gh api "repos/$REPO/actions/artifacts/$ID/zip" > a.zip
rm -f inbox.key.enc inbox.json.enc && unzip -oq a.zip
openssl pkeyutl -decrypt -inkey "$KEY" -pkeyopt rsa_padding_mode:oaep -pkeyopt rsa_oaep_md:sha256 -in inbox.key.enc -out inbox.key
openssl enc -d -aes-256-cbc -pbkdf2 -pass file:inbox.key -in inbox.json.enc -out inbox.json
rm -f inbox.key a.zip
echo "$DIR/inbox.json"
