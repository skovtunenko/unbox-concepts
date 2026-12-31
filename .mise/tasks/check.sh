#!/usr/bin/env bash
#MISE description="Check the plugin files and run the Unbox Concepts tests"

set -euo pipefail

node .mise/scripts/check_plugins.mjs
node --test --test-concurrency=2 --test-timeout=180000 build/unbox-concepts/tests/*.test.mjs site/build.test.mjs
