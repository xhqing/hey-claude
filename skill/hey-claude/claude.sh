#!/bin/bash
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# Load .env file
if [ -f "$SCRIPT_DIR/.env" ]; then
  set -a
  source "$SCRIPT_DIR/.env"
  set +a
fi

# Clear any cached claude session env vars
unset CLAUDE_SESSION
unset CLAUDE_CONFIG_DIR

case "${RUN_MODE:-Direct}" in
  Direct)
    # Direct mode - API compatible with Anthropic format
    printf '\033[32m[Claude] Running in direct mode - no proxy\033[0m\n'
    export ANTHROPIC_API_KEY="${API_KEY}"
    export ANTHROPIC_BASE_URL="${API_BASE}"
    export ANTHROPIC_MODEL="${MODEL_NAME:-Unknown}"
    unset ANTHROPIC_AUTH_TOKEN
    if [ -n "$CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC" ]; then
      export CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC="${CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC}"
    fi
    printf '\033[32m[Claude] Provider : %s\033[0m\n' "${PROVIDER_NAME:-Unknown}"
    printf '\033[32m[Claude] Model    : %s\033[0m\n' "${ANTHROPIC_MODEL}"
    printf '\033[32m[Claude] Base URL : %s\033[0m\n' "${ANTHROPIC_BASE_URL}"
    ;;
  Proxy)
    # Proxy mode - API NOT compatible with Anthropic format, proxy does format conversion
    PROXY_PORT="${PROXY_PORT:-8866}"
    export MODEL_NAME="${MODEL_NAME:-Unknown}"
    export ANTHROPIC_BASE_URL="http://127.0.0.1:${PROXY_PORT}"
    export ANTHROPIC_API_KEY="sk-placeholder"
    export ANTHROPIC_MODEL="${MODEL_NAME:-Unknown}"

    # Start proxy
    # Kill any existing process on the proxy port first
    EXISTING_PID=$(lsof -ti:${PROXY_PORT} 2>/dev/null)
    if [ -n "$EXISTING_PID" ]; then
      echo "[Claude] Killing existing proxy process (PID: ${EXISTING_PID}) on port ${PROXY_PORT}..."
      kill $EXISTING_PID 2>/dev/null
      sleep 0.5
    fi

    echo "[Claude] Starting proxy on port ${PROXY_PORT}..."
    node "$SCRIPT_DIR/claude-proxy.js" &
    PROXY_PID=$!

    # Wait for proxy to be ready (max 10 seconds)
    WAITED=0
    while ! curl -s "http://127.0.0.1:${PROXY_PORT}/v1/models" >/dev/null 2>&1; do
      if ! kill -0 $PROXY_PID 2>/dev/null; then
        echo "[Claude] Error: Proxy process exited unexpectedly."
        exit 1
      fi
      if [ $WAITED -ge 10 ]; then
        echo "[Claude] Error: Proxy failed to start within 10 seconds."
        kill $PROXY_PID 2>/dev/null
        exit 1
      fi
      sleep 0.5
      WAITED=$((WAITED + 1))
    done
    echo "[Claude] Proxy is ready."

    # Print model info
    echo ""
    printf '  \033[32m✅  Non-Official Model Active\033[0m\n'
    printf '  \033[32m✅  Provider : %-20s\033[0m\n' "${PROVIDER_NAME:-Unknown}"
    printf '  \033[32m✅  Model    : %-20s\033[0m\n' "${MODEL_NAME:-Unknown}"
    echo ""

    claude "$@"
    CLAUDE_EXIT=$?
    kill $PROXY_PID 2>/dev/null
    exit $CLAUDE_EXIT
    ;;
  *)
    echo "[Claude] Error: Unknown RUN_MODE='${RUN_MODE}'. Must be Direct or Proxy."
    exit 1
    ;;
esac

claude "$@"
