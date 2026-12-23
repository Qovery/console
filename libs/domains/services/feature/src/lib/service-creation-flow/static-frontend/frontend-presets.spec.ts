import { detectFramework, detectNginxOutput, publicManifestUrl } from './frontend-presets'

it('prefers framework-specific static output over the bundler', () => {
  expect(detectFramework({ dependencies: { astro: '5' }, devDependencies: { vite: '6' } })).toBe('astro')
  expect(detectFramework({ devDependencies: { 'react-scripts': '5' } })).toBe('create-react-app')
  expect(detectFramework({ dependencies: { react: '19' } })).toBeNull()
})

it('reads the selected branch and project folder on public GitHub', () => {
  expect(publicManifestUrl('https://github.com/acme/demo.git', 'feature/web', '/apps/site/')).toBe(
    'https://raw.githubusercontent.com/acme/demo/feature/web/apps/site/package.json'
  )
})

it.each([
  'https://github.com.example.com/acme/demo',
  'https://gitlab.com/acme/demo',
  'https://github.com/acme/demo?token=test',
])('ignores unsupported sources %s', (url) => {
  expect(publicManifestUrl(url, 'main', '/')).toBeUndefined()
})

it('uses the final Nginx document root, not a build directory from an earlier stage', () => {
  const file =
    'FROM node AS builder\nFROM nginx:1.25-alpine\nCOPY --from=builder /app/dist/apps/console /usr/share/nginx/html'
  expect(detectNginxOutput(file)).toBe('/usr/share/nginx/html')
  expect(detectNginxOutput(file + '\nFROM node')).toBeUndefined()
  expect(detectNginxOutput('FROM nginx\nCOPY app /var/www')).toBeUndefined()
})
