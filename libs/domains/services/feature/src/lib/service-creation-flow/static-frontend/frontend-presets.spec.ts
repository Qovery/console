import { detectFramework, publicManifestUrl } from './frontend-presets'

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
