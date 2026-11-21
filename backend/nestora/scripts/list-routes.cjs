const fs = require('fs');
const path = require('path');

function walk(dir) {
  let results = [];
  const list = fs.readdirSync(dir);
  list.forEach(file => {
    const fullPath = path.join(dir, file);
    const stat = fs.statSync(fullPath);
    if (stat && stat.isDirectory()) {
      results = results.concat(walk(fullPath));
    } else if (file.endsWith('.controller.ts')) {
      results.push(fullPath);
    }
  });
  return results;
}

const files = walk(path.join(__dirname, '../src'));
files.forEach(f => {
  const content = fs.readFileSync(f, 'utf8');
  const ctrlMatch = content.match(/@Controller\((?:['"]([^'"]*)['"])?\)/);
  const base = ctrlMatch && ctrlMatch[1] ? ctrlMatch[1] : '';
  console.log('\n--- ' + path.basename(f) + ' [base: ' + (base ? '/' + base : '/') + '] ---');
  const lines = content.split('\n');
  lines.forEach((l, idx) => {
    const m = l.match(/@(Get|Post|Put|Patch|Delete)\((?:['"]([^'"]*)['"])?\)/);
    if (m) {
      let routePath = m[2] || '';
      let full = '/api/' + (base ? base + (routePath ? '/' + routePath : '') : routePath);
      full = full.replace(/\/+/g, '/').replace(/\/$/, '');
      if (full === '/api') full = '/api/';
      let methodLine = '';
      for (let j = idx + 1; j < Math.min(idx + 10, lines.length); j++) {
        const fnMatch = lines[j].match(/(?:async\s+)?([a-zA-Z0-9_]+)\s*\(/);
        if (fnMatch && !lines[j].includes('@')) {
          methodLine = fnMatch[1];
          break;
        }
      }
      console.log('  ' + m[1].toUpperCase().padEnd(6) + ' ' + full.padEnd(60) + ' -> ' + methodLine);
    }
  });
});

