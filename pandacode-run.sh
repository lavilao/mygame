#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
echo "Preview: http://127.0.0.1:3000"
exec bun run dev
