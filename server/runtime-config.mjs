import { open } from 'node:fs/promises';
import { constants } from 'node:fs';
import { dirname, isAbsolute, join, resolve } from 'node:path';

const limit = 16_384;
const options = {
  connection_type: 'protocol',
  tls_certificate: 'tls-cert',
  tls_private_key: 'tls-key',
  host: 'host',
  port: 'port',
  public_origin: 'public-origin',
  first_password_setup: 'first-password-setup',
  concern_review_worker: 'concern-review-worker',
  approval_policy: 'approvalPolicyFile',
  shared_instructions_file: 'sharedInstructionsFile',
  workspace_root: 'workspaceRoot',
  beads_dir: 'beadsDir',
  claude_auto_review_sessions: 'claudeAutoReviewSessions',
};

export const runtimeConfigFile = appDir => join(appDir, 'etc', 'config.conf');

export function normalizeClaudeAutoReviewSessions(value) {
  if (value === undefined || value === null || value === 'disabled') return [];
  const ids = Array.isArray(value) ? value : typeof value === 'string' ? value.split(',').map(id => id.trim()) : null;
  if (!ids || ids.length > 16 || ids.some(id => typeof id !== 'string' || !/^claude-[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id))) {
    throw new Error('claude_auto_review_sessions must be disabled or at most sixteen full Claude worker IDs separated by commas.');
  }
  return [...new Set(ids.map(id => id.toLowerCase()))];
}

export function normalizeConcernReviewWorker(value) {
  if (value === undefined || value === null || value === 'disabled') return null;
  if (typeof value !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/.test(value)
    || /^(?:constructor|prototype|coordinator)$/i.test(value)) {
    throw new Error('concern_review_worker / --concern-review-worker must be disabled or a worker ID of 1–128 letters, digits, underscores or hyphens, starting with a letter or digit; reserved names are not allowed.');
  }
  return value;
}

export function parseRuntimeConfig(text, directory) {
  if (Buffer.byteLength(text, 'utf8') > limit) throw new Error('Runtime configuration exceeds 16 KiB.');
  const values = {}; const seen = new Set();
  for (const [index, line] of text.split(/\r?\n/).entries()) {
    const content = line.trim();
    if (!content || content.startsWith('#')) continue;
    const field = /^([a-z_]+)\s*:\s*(.*)$/.exec(content);
    const invalid = reason => new Error(`Runtime configuration line ${index + 1}: ${reason}`);
    if (!field || !Object.hasOwn(options, field[1])) throw invalid('use a supported key: value setting.');
    const [, key, value] = field;
    if (seen.has(key)) throw invalid('duplicate setting.');
    if (!value || /[\x00-\x1f\x7f]/.test(value)) throw invalid('a nonempty value without control characters is required.');
    if (['workspace_root', 'beads_dir'].includes(key) && (!isAbsolute(value) || value.split('/').includes('..'))) throw invalid(key + ' must be an absolute directory path without parent traversal.');
    if (key === 'connection_type' && !['http', 'https'].includes(value)) throw invalid('connection_type must be http or https.');
    if (key === 'first_password_setup' && !['disabled', 'htpasswd-proxy'].includes(value)) throw invalid('first_password_setup must be disabled or htpasswd-proxy.');
    if (key === 'concern_review_worker') {
      try { normalizeConcernReviewWorker(value); } catch (error) { throw invalid(error.message); }
    }
    if (key === 'claude_auto_review_sessions') {
      try { values.claudeAutoReviewSessions = normalizeClaudeAutoReviewSessions(value); } catch (error) { throw invalid(error.message); }
      seen.add(key); continue;
    }
    if (key === 'port' && (!/^\d+$/.test(value) || Number(value) < 1 || Number(value) > 65535)) throw invalid('port must be from 1 to 65535.');
    seen.add(key);
    // This is a literal settings format, not YAML or shell input. Only a line
    // beginning with # is a comment; spaces and # within paths are preserved.
    if (key === 'tls_certificate' || key === 'tls_private_key' || key === 'approval_policy' || key === 'shared_instructions_file') {
      if (value.startsWith('~')) throw invalid('use an absolute file path or one relative to this config file; ~ is not expanded.');
      values[options[key]] = resolve(directory, value);
    } else values[options[key]] = value;
  }
  return values;
}

export async function readRuntimeConfig(file) {
  let handle;
  try {
    // Nonblocking open lets the regular-file check reject FIFOs without hanging.
    handle = await open(file, constants.O_RDONLY | constants.O_NONBLOCK);
    const info = await handle.stat();
    if (!info.isFile() || info.size > limit) throw new Error('Runtime configuration must be a regular file no larger than 16 KiB.');
    return parseRuntimeConfig(await handle.readFile('utf8'), dirname(file));
  } catch (error) {
    if (error.code === 'ENOENT') return {};
    if (error.code) throw new Error(`Cannot read runtime configuration: ${error.code}. Check the file and its read permissions.`);
    throw error;
  } finally { await handle?.close(); }
}
