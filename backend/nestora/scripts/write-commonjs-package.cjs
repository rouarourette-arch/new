const fs = require('node:fs');
const path = require('node:path');

const directory = path.join(__dirname, '..', 'dist', 'generated');
if (fs.existsSync(directory)) {
  fs.mkdirSync(directory, { recursive: true });
  fs.writeFileSync(path.join(directory, 'package.json'), '{"type":"commonjs"}\n');

  const prismaDir = path.join(directory, 'prisma');
  if (fs.existsSync(prismaDir)) {
    fs.writeFileSync(path.join(prismaDir, 'package.json'), '{"type":"commonjs"}\n');
  }

  for (const entry of fs.readdirSync(directory, { recursive: true })) {
    if (!entry.toString().endsWith('.js')) continue;
    const file = path.join(directory, entry.toString());
    let source = fs.readFileSync(file, 'utf8');
    source = source.replace(/\.ts(?=["'])/g, '.js');
    source = source.replace(/\(0,\s*node_url_1\.fileURLToPath\)\(import\.meta\.url\)/g, '__filename');
    source = source.replace(/import\.meta\.url/g, '__filename');
    fs.writeFileSync(file, source);
  }
}
