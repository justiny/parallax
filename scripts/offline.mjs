import { build } from 'vite'
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { extname } from 'node:path'

// Bundle the same application for file:// access, including its font and map data.
const result = await build({
  configFile: false,
  publicDir: false,
  build: {
    write: false,
    lib: { entry: 'src/main.ts', name: 'Parallax', formats: ['iife'] },
  },
  plugins: [
    {
      name: 'offline-maps',
      transform(code, id) {
        if (!id.endsWith('/src/main.ts')) return
        return (
          `import { DefaultLoadingManager } from 'three'
        const maps = JSON.parse(document.getElementById('map-data').textContent)
        DefaultLoadingManager.setURLModifier(path => maps[path] ?? path)
      ` + code
        )
      },
    },
  ],
})
const output = (Array.isArray(result) ? result[0] : result).output
const js = output.find((f) => f.type === 'chunk').code
const css = output.find((f) => f.fileName.endsWith('.css')).source
const types = {
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.bin': 'application/octet-stream',
  '.svg': 'image/svg+xml',
}
const inline = (path) =>
  'data:' + types[extname(path)] + ';base64,' + readFileSync('public' + path).toString('base64')
const maps = {}
for (const file of readdirSync('public/maps')) {
  maps['/maps/' + file] = inline('/maps/' + file)
}
const credits = ['credits.txt', 'licenses/three.txt', 'licenses/Inter.txt']
  .map((p) => readFileSync('public/' + p, 'utf8'))
  .join('\n\n')
const html = readFileSync('index.html', 'utf8')
  .replaceAll('/mark.svg', inline('/mark.svg'))
  .replace(/<link rel="preload"[^>]+>/, () => '<style>' + css + '</style>')
  .replace(
    '<script type="module" src="/src/main.ts"></script>',
    () =>
      '<script type="application/json" id="map-data">' +
      JSON.stringify(maps) +
      '</script>\n' +
      '<script type="text/plain" id="credits">' +
      credits +
      '</script>\n' +
      '<script>' +
      js.replace(/<\/script/gi, '<\\/script') +
      '</script>'
  )
writeFileSync('Parallax.html', html)
console.log('Wrote Parallax.html', Buffer.byteLength(html), 'bytes')
