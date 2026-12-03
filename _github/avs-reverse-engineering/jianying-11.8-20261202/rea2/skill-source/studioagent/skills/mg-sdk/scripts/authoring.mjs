// Original authoring files are separate from SDK-injected playback files. Both
// belong to the immutable resource inventory, so undo restores their metadata too.
import {createHash} from 'node:crypto';
import {lstat, mkdir, readFile, readdir, writeFile} from 'node:fs/promises';
import {dirname, join} from 'node:path';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const reserved = part => part.startsWith('.') || ['node_modules', '__MACOSX', 'authoring', 'mg-package.json', 'mg-auto-source.js', 'mg-auto-start.js'].includes(part);
export async function authoringFiles(root) {
  const files = []; let bytes = 0, count = 0;
  const visit = async (prefix = '') => {
    for (const name of (await readdir(join(root, prefix))).sort()) {
      if (reserved(name) || /[\\:\x00-\x1f\x7f?#]/.test(name)) throw Error('MG authoring contains a reserved path: ' + name);
      const path = prefix + name;
      if (++count > 1024 || path.split('/').length > 12) throw Error('MG authoring entry/depth budget exceeded');
      const stat = await lstat(join(root, path));
      if (stat.isSymbolicLink()) throw Error('MG authoring links are forbidden');
      if (stat.isDirectory()) await visit(path + '/');
      else {
        if (!stat.isFile() || (bytes += stat.size) > 48 * 1024 * 1024) throw Error('MG authoring file budget exceeded');
        const data = await readFile(join(root, path));
        files.push({path, sha256:sha(data)});
      }
    }
  };
  await visit();
  if (files.filter(file => ['index.html', 'scene.mjs'].includes(file.path)).length !== 1)
    throw Error('MG authoring requires exactly one source entry: scene.mjs or index.html');
  return files;
}

export async function snapshotAuthoring(source, targetRoot) {
  const files = await authoringFiles(source);
  await mkdir(targetRoot);
  for (const file of files) {
    const data = await readFile(join(source, file.path));
    if (sha(data) !== file.sha256) throw Error('MG authoring source changed');
    const target = join(targetRoot, file.path);
    await mkdir(dirname(target), {recursive:true});
    await writeFile(target, data, {flag:'wx'});
  }
  return files;
}

export async function attachAuthoring(packageDir, source, metadata = {}) {
  const root = join(packageDir, 'authoring');
  await mkdir(root); // Never overwrite an existing authoring snapshot.
  const files = await snapshotAuthoring(source, join(root, 'project'));
  const recipe = files.some(file => file.path === 'scene.mjs')
    ? {kind:'native-canvas',entry:'scene.mjs'} : {kind:'browser',entry:'index.html'};
  const saved = {schema:'hub.mg-authoring.v1', recipe:{...recipe,...(metadata.audioChoice === 'silent' ? {audioChoice:'silent'} : {})},
    constraints:metadata.constraints ?? [], ...(metadata.styleSnapshot ? {styleSnapshot:metadata.styleSnapshot} : {}), sourceFiles:files};
  const encoded = JSON.stringify(saved, null, 2) + '\n';
  if (Buffer.byteLength(encoded) > 1024 * 1024) throw Error('MG authoring metadata exceeds 1 MiB');
  await writeFile(join(root, 'metadata.json'), encoded, {flag:'wx'});
  const manifestPath = join(packageDir, 'mg-package.json');
  const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
  for (const file of files) manifest.files.push({...file, path:'authoring/project/' + file.path});
  manifest.files.push({path:'authoring/metadata.json',sha256:sha(await readFile(join(root, 'metadata.json')))});
  manifest.files.sort((a,b) => a.path.localeCompare(b.path));
  await writeFile(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
  return saved;
}
