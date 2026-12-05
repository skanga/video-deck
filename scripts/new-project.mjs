#!/usr/bin/env node
// Dependency-free scaffolding: node scripts/new-project.mjs <project-dir> [--no-install]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runNpm } from '../template/scripts/npm.mjs';

const usage = 'usage: node new-project.mjs <project-dir> [--no-install]';
const args = process.argv.slice(2);

// Resolve existing ancestors too, so a symlinked parent cannot put the copy inside the template.
function canonicalDestination(destination) {
  let ancestor = destination;
  const missing = [];
  while (true) {
    try { fs.lstatSync(ancestor); break; }
    catch (error) {
      if (error.code !== 'ENOENT') throw error;
      missing.unshift(path.basename(ancestor));
      ancestor = path.dirname(ancestor);
    }
  }
  return path.join(fs.realpathSync(ancestor), ...missing);
}

try {
  if (args.length === 1 && ['--help', '-h'].includes(args[0])) {
    console.log(`${usage}\n--no-install copies the template without running npm. Node.js 20+ is required.`);
  } else {
    const destinations = args.filter(arg => arg !== '--no-install');
    if (destinations.length !== 1 || destinations[0].startsWith('--') || args.length > 2) throw new Error(usage);
    if (Number(process.versions.node.split('.')[0]) < 20) throw new Error(`Node.js 20+ is required (found ${process.version}).`);
    const destination = path.resolve(destinations[0]);
    const template = fs.realpathSync(fileURLToPath(new URL('../template/', import.meta.url)));
    let existing;
    try { existing = fs.lstatSync(destination); }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
    if (existing?.isSymbolicLink()) throw new Error(`Destination is a symbolic link: ${destination}`);
    const relative = path.relative(template, canonicalDestination(destination));
    if (relative === '' || (relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative))) {
      throw new Error('The project destination cannot be inside the template.');
    }
    if (existing && !existing.isDirectory()) throw new Error(`Destination must be a directory: ${destination}`);
    if (existing && fs.readdirSync(destination).length) throw new Error(`Destination is not empty: ${destination}`);
    const install = !args.includes('--no-install');
    if (install) {
      try { runNpm(['--version'], { stdio: 'pipe' }); }
      catch (error) { throw new Error(`npm is required. Install npm with Node.js, or use --no-install. ${error.message}`); }
    }
    const excluded = new Set(['node_modules', '.deck', 'out', '.git']);
    fs.mkdirSync(destination, { recursive: true });
    for (const entry of fs.readdirSync(template)) {
      fs.cpSync(path.join(template, entry), path.join(destination, entry), {
        recursive: true, force: false, errorOnExist: true,
        filter: source => !excluded.has(path.basename(source)),
      });
    }
    if (install) {
      console.log('Installing locked dependencies...');
      try { runNpm(['ci', '--no-audit', '--no-fund', '--loglevel=error'], { cwd: destination }); }
      catch { throw new Error(`Dependency installation failed. Project files were kept at ${destination}. Run npm ci --no-audit --no-fund from that directory to retry; do not rerun scaffolding over it.`); }
    }
    console.log(`\n${install ? 'Ready' : 'Template copied'}: ${destination}`);
    if (!install) console.log('Before using the project, run npm ci --no-audit --no-fund in that directory.');
    console.log(`
Next:
  1. Write storyboard.md (scene words, motion, length).
  2. Replace src/story.ts and add scenes in src/scenes/.
  3. List the scenes in src/compositions.ts.

Chrome or Edge is needed for preview capture and export, not for scaffolding.
  npm run typecheck
  npm run doctor
  npm run still -- --list
  npm run dev
  npm run still -- Video --cuts --sheet
  npm run render -- Video out/video.mp4`);
  }
} catch (error) {
  console.error(`error: ${error.message}`);
  process.exitCode = 1;
}
