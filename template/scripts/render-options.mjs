// Validate explicit CLI values before building or launching a browser.
export function renderOptions(opt) {
  const out = {};
  if (opt.overwrite !== undefined) {
    if (opt.overwrite !== true) throw new Error('--overwrite must be a bare flag without a value');
    out.overwrite = true;
  }
  for (const name of ['from', 'to', 'workers', 'mbps', 'speed']) {
    if (opt[name] === undefined) continue;
    const value = typeof opt[name] === 'boolean' || String(opt[name]).trim() === '' ? NaN : Number(opt[name]);
    const integer = ['from', 'to', 'workers'].includes(name);
    const min = name === 'from' || name === 'to' ? 0 : Number.MIN_VALUE;
    if (!Number.isFinite(value) || value < min || (integer && !Number.isSafeInteger(value))) {
      throw new Error(`--${name} must be a ${min === 0 ? 'nonnegative' : 'positive'} ${integer ? 'integer' : 'finite number'}`);
    }
    out[name] = value;
  }
  if (out.workers !== undefined) out.workers = Math.min(out.workers, 8);
  return out;
}
