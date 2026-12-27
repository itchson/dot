import { build, transform } from 'esbuild'
import { mkdir, readFile, writeFile, copyFile } from 'node:fs/promises'

const read = (path) => readFile(path, 'utf8')
const test = process.argv.includes('--test')
const desktop = process.argv.includes('--desktop')
const { outputFiles } = await build({
  entryPoints: [desktop ? 'src/desktop.js' : 'src/main.js'],
  loader: { '.flac': 'binary' },
  bundle: true,
  minify: true,
  write: false,
  target: 'es2022',
  define: { __TEST__: String(test) },
  legalComments: 'inline',
})

const template = desktop ? await read('desktop/index.html') : await webPage()
const html = template.replace('/*JS*/', () => outputFiles[0].text)
if (desktop || test) await mkdir('work', { recursive: true })
const output = desktop ? 'work/desktop.html' : test ? 'work/test.html' : 'Dot.html'
await writeFile(output, html)
console.log(output, Math.ceil(Buffer.byteLength(html) / 1024), 'KiB')

if (!desktop && !test) {
  await mkdir('dist', { recursive: true })
  await copyFile(output, 'dist/index.html')
  await copyFile('docs/preview.jpg', 'dist/preview.jpg')
  await copyFile('docs/demo.mp4', 'dist/demo.mp4')
  await writeFile('dist/.nojekyll', '')
}

async function webPage() {
  const inter = 'node_modules/@fontsource-variable/inter'
  const font = await readFile(inter + '/files/inter-latin-wght-normal.woff2', 'base64')
  const style = (await read('src/style.css')).replace('/*FONT*/', font)
  const css = await transform(style, { loader: 'css', minify: true })
  const mark = `<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" viewBox="-16 -16 32 32"><g fill="white" transform="rotate(-10)"><circle r="11"/>${Array.from({ length: 6 }, (_, i) => `<circle cx="8" r="7.75" transform="rotate(${60 * i})"/>`).join('')}</g><g fill="black"><ellipse cx="-3.05" cy="-1" rx="1.59" ry="2.64"/><ellipse cx="3.05" cy="-1" rx="1.59" ry="2.64"/></g></svg>`
  const notices = await Promise.all(['LICENSE', 'node_modules/three/LICENSE', inter + '/LICENSE'].map(read))
  return (await read('src/index.html'))
    .replace('/*CSS*/', () => css.code)
    .replace('/*ICON*/', encodeURIComponent(mark))
    .replaceAll('<!--MARK-->', mark)
    .replace('</html>', () => '<!--\n' + notices.join('\n').replaceAll('--', '—') + '-->\n</html>')
}
