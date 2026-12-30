#!/usr/bin/env bash
#MISE description="Check for new comments, the plugin files and the Unbox Concepts tests"

set -euo pipefail

uv run --quiet --script .mise/scripts/check_comments.py
node .mise/scripts/check_plugins.mjs
node --test --test-concurrency=2 build/unbox-concepts/tests/*.test.mjs site/build.test.mjs
