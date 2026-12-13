#!/usr/bin/env node
/**
 * 共用密鑰脫敏工具（零依賴）。
 *
 * 由原 `scripts/leader-ui.mjs`（`TD-014`，已於 `v0.4.1` 移除）抽出，
 * 供 `gate2-packet.mjs` 與 `ci-guard.mjs` 使用。
 */

export const REDACTED = '[REDACTED]';

export const SECRET_PATTERNS = [
  /\bBearer\s+[A-Za-z0-9._~+/-]{8,}/g,
  /\bsk-[A-Za-z0-9_-]{8,}/g,
  /\bgh[pousr]_[A-Za-z0-9]{8,}/g,
  /\bgithub_pat_[A-Za-z0-9_]{8,}/g,
  /\bAKIA[0-9A-Z]{12,}/g,
  /\bxox[baprs]-[A-Za-z0-9-]{8,}/g,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g,
  /\b(?:api[_-]?key|token|secret|password)\s*[=:]\s*[^\s"']{6,}/gi,
];

export function redactSecret(text, secret = '') {
  let output = String(text);
  if (secret) {
    output = output.split(secret).join(REDACTED);
  }
  for (const pattern of SECRET_PATTERNS) {
    output = output.replace(pattern, REDACTED);
  }
  return output;
}
