// CCNG owns managed directory creation; deployment invokes this application entry point.
// See docs/installation.md#managed-workspace for the layout and filesystem limits.
import { constants } from 'node:fs';
import { mkdir, open, stat } from 'node:fs/promises';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const directoryFlags = constants.O_RDONLY | constants.O_DIRECTORY | constants.O_NOFOLLOW;
const invalid = message => Object.assign(new Error(message), { status: 400 });

function absolutePath(value, description) {
  if (typeof value !== 'string' || !isAbsolute(value) || /[\x00-\x1f\x7f]/.test(value)) {
    throw invalid(description + ' must be an absolute path without control characters.');
  }
  if (value.split(sep).includes('..')) throw invalid(description + ' must not contain parent-directory traversal.');
  return resolve(value);
}

export function layoutPaths(root) {
  root = absolutePath(root, 'The managed workspace root');
  if (root === sep) throw invalid('The managed workspace root must not be the filesystem root.');
  return { root, projects: join(root, 'projects'), codex: join(root, 'codex'), claude: join(root, 'claude'), mistral: join(root, 'mistral'), gemini: join(root, 'gemini') };
}

export function workspaceEnvironment(root, env = process.env, { beadsDir } = {}) {
  const paths = layoutPaths(root);
  return { ...env, CODEX_HOME: paths.codex, CLAUDE_CONFIG_DIR: paths.claude,
    VIBE_HOME: paths.mistral, GEMINI_CLI_HOME: paths.gemini,
    BEADS_DIR: env.BEADS_DIR || (beadsDir && absolutePath(beadsDir, 'The Beads tracker directory')) || join(paths.root, '.beads') };
}

async function childDirectory(parent, name, { create = false, owned = false, beforeCreate } = {}) {
  // Linux directory handles keep each lookup anchored even if a pathname is
  // replaced by a symlink during validation. No recursive mkdir follows links.
  const path = `/proc/self/fd/${parent.fd}/${name}`;
  let handle, changed = false;
  try { handle = await open(path, directoryFlags); }
  catch (error) {
    if (!create || error.code !== 'ENOENT') throw error;
    beforeCreate?.();
    try { await mkdir(path, { mode: 0o700 }); changed = true; }
    catch (failure) { if (failure.code !== 'EEXIST') throw failure; }
    handle = await open(path, directoryFlags);
  }
  try {
    const info = await handle.stat();
    if (!info.isDirectory() || (owned && info.uid !== process.getuid())) {
      throw invalid('Managed workspace directories must belong to the account running CCNG.');
    }
    return { handle, changed };
  } catch (error) { await handle.close(); throw error; }
}

async function walkDirectory(path, options) {
  let handle = await open(sep, directoryFlags);
  try {
    for (const name of path.split(sep).filter(Boolean)) {
      const next = await childDirectory(handle, name, options);
      await handle.close(); handle = next.handle;
    }
    return handle;
  } catch (error) { await handle.close(); throw error; }
}

function filesystemError(error) {
  if (error.status) return error;
  const messages = {
    ELOOP: 'Managed workspace paths must not follow symbolic links.',
    ENOTDIR: 'A managed workspace path contains a file or symbolic link where a directory is needed.',
    ENOENT: 'The managed workspace parent directory must already exist.',
    EACCES: 'CCNG cannot access the managed workspace. Choose a directory accessible to its account.',
    EPERM: 'CCNG cannot access the managed workspace. Choose a directory accessible to its account.',
    ENAMETOOLONG: 'The managed workspace path is too long.',
  };
  return messages[error.code] ? invalid(messages[error.code]) : error;
}

export async function initializeWorkspace(root) {
  const paths = layoutPaths(root);
  let parent, directory, changed = false;
  try {
    parent = await walkDirectory(dirname(paths.root));
    const selected = await childDirectory(parent, basename(paths.root), { create: true, owned: true });
    directory = selected.handle; changed = selected.changed;
    for (const name of ['projects', 'codex', 'claude', 'mistral', 'gemini']) {
      const child = await childDirectory(directory, name, { create: true, owned: true });
      changed ||= child.changed; await child.handle.close();
    }
    return { ...paths, changed };
  } catch (error) { throw filesystemError(error); }
  finally { await directory?.close(); await parent?.close(); }
}

// Unmanaged projects can already be aliases. A new path must use the same
// no-follow directory walk as managed creation, without a managed root.
export async function ensureHandoverDirectory(cwd, beforeCreate) {
  absolutePath(cwd, 'The project directory');
  try {
    const existing = await stat(cwd).catch(error => {
      if (error.code !== 'ENOENT') throw error;
      return null;
    });
    if (existing?.isDirectory()) return;
    if (existing) throw invalid('The project path points to a file. Choose a directory.');
    const directory = await walkDirectory(cwd, { create: true, beforeCreate });
    await directory.close();
  } catch (error) {
    if (error.status) throw error;
    if (['ELOOP', 'ENOTDIR'].includes(error.code)) throw invalid('Choose a new project path without files or symbolic links.');
    throw invalid('CCNG cannot access or create the project directory. Check the path and permissions.');
  }
}

export async function ensureProjectDirectory(root, value, { create = true, beforeCreate } = {}) {
  const paths = layoutPaths(root);
  const target = absolutePath(value, 'The project directory');
  const suffix = relative(paths.projects, target);
  if (suffix === '..' || suffix.startsWith('..' + sep) || isAbsolute(suffix)) {
    throw invalid('Choose a project directory inside ' + paths.projects + '. Provider homes are not project working directories.');
  }
  let directory;
  try {
    directory = await walkDirectory(paths.projects);
    if ((await directory.stat()).uid !== process.getuid()) throw invalid('The projects directory must belong to the account running CCNG.');
    for (const name of suffix.split(sep).filter(Boolean)) {
      const next = await childDirectory(directory, name, { create, owned: true, beforeCreate });
      await directory.close(); directory = next.handle;
    }
    return target;
  } catch (error) { throw filesystemError(error); }
  finally { await directory?.close(); }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    if (process.argv.length !== 4 || process.argv[2] !== '--initialize') throw invalid('Usage: node server/workspace-layout.mjs --initialize ABSOLUTE_ROOT');
    console.log(JSON.stringify(await initializeWorkspace(process.argv[3])));
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
