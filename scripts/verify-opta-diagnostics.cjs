// Check the actual linked artifact, not just the presence of source attributes.
const fs = require('node:fs');
const { execFileSync } = require('node:child_process');
const assert = require('node:assert/strict');
const [elf, nmPath, objdumpPath] = process.argv.slice(2);
assert(elf && nmPath && objdumpPath, 'Usage: node verify-opta-diagnostics.cjs ELF NM OBJDUMP');
assert(fs.existsSync(elf));
const symbols = execFileSync(nmPath, ['-S', elf], { encoding: 'utf8' });
assert(/^[0-9a-f]+ [0-9a-f]+ T mbed_error_hook$/m.test(symbols), 'Application error hook must be strong');
const sections = execFileSync(objdumpPath, ['-h', elf], { encoding: 'utf8' });
const section = sections.match(/\.uninitialized\s+([0-9a-f]+)\s+([0-9a-f]+)[^\r\n]*\r?\n([^\r\n]*)/);
assert(section && section[3].includes('ALLOC') && !section[3].includes('CONTENTS'), 'Retained section must be NOLOAD');
const start = parseInt(section[2], 16), end = start + parseInt(section[1], 16);
for (const name of ['retainedFault', 'retainedHeartbeat']) {
  const line = symbols.split(/\r?\n/).find(line => line.includes(name) && /^[0-9a-f]+ [0-9a-f]+ [bB] /.test(line));
  assert(line, `Missing ${name}`);
  const [address, size] = line.split(/\s+/).map(part => parseInt(part, 16));
  assert(address % 32 === 0 && address >= start && address + size <= end, `${name} outside retained SRAM`);
}
console.log('PASS: strong Mbed hook, ALLOC-only NOLOAD section, cache-aligned retained records');
