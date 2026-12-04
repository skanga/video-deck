// Publish only complete exports. Never unlink the destination to make replacement work.
import fs from "node:fs";
import path from "node:path";

const existsError = (file) =>
  new Error(
    `Export already exists: ${file}. Choose a new filename or pass --overwrite to replace it.`,
  );

export function checkExportDestination(file, { overwrite = false } = {}) {
  let stat;
  try {
    stat = fs.lstatSync(file);
  } catch (error) {
    if (error.code === "ENOENT") return;
    throw error;
  }
  if (!stat.isFile())
    throw new Error(
      `Export destination must be a regular file, not a directory or symlink: ${file}`,
    );
  if (!overwrite) throw existsError(file);
}

// Accept a single buffer/string or an array of parts; never concatenate the payload.
export function writeExport(file, data, { overwrite = false } = {}) {
  checkExportDestination(file, { overwrite });
  const parent = path.dirname(file);
  fs.mkdirSync(parent, { recursive: true });
  const temporary = fs.mkdtempSync(path.join(parent, `.${path.basename(file)}.export-`));
  try {
    const staged = path.join(temporary, "complete.mp4");
    const fd = fs.openSync(staged, "wx");
    try {
      // writeFileSync completes each part, including any short OS writes, and
      // advances this descriptor's position before the next part is written.
      for (const part of Array.isArray(data) ? data : [data]) fs.writeFileSync(fd, part);
      fs.fsyncSync(fd);
    } finally {
      fs.closeSync(fd);
    }
    if (overwrite) {
      checkExportDestination(file, { overwrite: true });
      fs.renameSync(staged, file);
    } else {
      // Atomic create-if-absent: rename would overwrite a concurrent winner after preflight.
      // A hard link exposes the complete staged file, never a partial copy. Fail safely on
      // filesystems without hard-link support rather than falling back to a racy copy.
      try {
        fs.linkSync(staged, file);
      } catch (error) {
        if (error.code === "EEXIST") throw existsError(file);
        throw error;
      }
    }
  } finally {
    fs.rmSync(temporary, { recursive: true, force: true });
  }
}
