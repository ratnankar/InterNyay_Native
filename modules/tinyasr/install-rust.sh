#!/usr/bin/env bash
set -euo pipefail

if [ "${EAS_BUILD_PLATFORM:-android}" != "android" ]; then
  exit 0
fi

if [ ! -x "$HOME/.cargo/bin/rustup" ]; then
  curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y --profile minimal
fi

"$HOME/.cargo/bin/rustup" default stable
"$HOME/.cargo/bin/rustup" target add aarch64-linux-android thumbv7neon-linux-androideabi
