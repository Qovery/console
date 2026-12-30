import { detectFramework, detectFrontend, detectNginxOutput, publicManifestUrl } from './frontend-presets'

it('distinguishes the React logo from the build preset and keeps more specific frameworks', () => {
  expect(detectFrontend({ dependencies: { react: '19' }, devDependencies: { vite: '8' } })).toEqual({
    framework: 'vite',
    iconUri: 'app://qovery-console/react',
  })
  expect(detectFrontend({ dependencies: { react: '19', next: '16' } })).toEqual({
    framework: 'nextjs',
    iconUri: 'app://qovery-console/nextjs',
  })
  expect(detectFrontend({ dependencies: { react: '19' } })).toEqual({
    framework: null,
    iconUri: 'app://qovery-console/react',
  })
})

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

it('recognizes a platform-qualified Nginx stage', () => {
  const file = 'FROM --platform=$TARGETPLATFORM nginx:alpine AS runtime\nCOPY dist /usr/share/nginx/html'
  expect(detectNginxOutput(file)).toBe('/usr/share/nginx/html')
  expect(detectNginxOutput(file.replace('nginx:alpine', 'node:alpine'))).toBeUndefined()
})

it('checks the destination of a multi-source COPY within a single instruction', () => {
  const file = 'FROM nginx\nCOPY --from=builder /app/dist /app/public /usr/share/nginx/html/'
  expect(detectNginxOutput(file)).toBe('/usr/share/nginx/html')
  expect(detectNginxOutput(file + ' /var/www/')).toBeUndefined()
  expect(detectNginxOutput('FROM nginx\nCOPY dist /var/www\nWORKDIR /usr/share/nginx/html')).toBeUndefined()
})

it('reads the last path in a JSON COPY instruction as the destination', () => {
  const file = 'FROM nginx\nCOPY --from=builder ["/app/site files", "/app/public", "/usr/share/nginx/html/"]'
  expect(detectNginxOutput(file)).toBe('/usr/share/nginx/html')
  expect(detectNginxOutput('FROM nginx\nCOPY ["dist","/usr/share/nginx/html"]')).toBe('/usr/share/nginx/html')
  expect(detectNginxOutput('FROM nginx\nCOPY ["/usr/share/nginx/html", "/var/www"]')).toBeUndefined()
  expect(detectNginxOutput('FROM nginx\nCOPY ["/usr/share/nginx/html"]')).toBeUndefined()
  expect(detectNginxOutput('FROM nginx\nCOPY [bad, "/usr/share/nginx/html"]')).toBeUndefined()
})

it.each(['\n', '\r\n'])('joins continued COPY instructions with %j line endings', (eol) => {
  const file = [
    'FROM nginx',
    'COPY --from=builder \\',
    '  /app/dist \\',
    '  # static assets',
    '  /usr/share/nginx/html/',
  ].join(eol)
  expect(detectNginxOutput(file)).toBe('/usr/share/nginx/html')
  expect(detectNginxOutput(file.replace('/usr/share/nginx/html/', '/var/www'))).toBeUndefined()
})
