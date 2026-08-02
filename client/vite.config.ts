import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
// vitest/config re-exports Vite's defineConfig with the `test` block typed.
import { defineConfig, type Plugin } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import mdx from '@mdx-js/rollup'
import remarkGfm from 'remark-gfm'

const contentDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'content')

/*
  Makes the dev server notice topics and scenes being added or removed.

  content/ sits outside the Vite root, so the default watcher never looks at it:
  `server.fs.allow` grants permission to serve those files, which is a different
  thing from watching them. The registries in src/topics and src/scenes resolve
  their contents with an eager `import.meta.glob`, and that glob is evaluated
  when the module is built — so without this, writing a new scene file produces
  no effect at all until someone restarts the dev server, which reads as the
  feature being broken rather than stale.

  Editing an existing file already worked, because Vite watches whatever it has
  actually served. Only the file set is the problem, so this reloads on add and
  unlink and leaves ordinary edits to normal HMR.
*/
function watchContent(): Plugin {
  return {
    name: 'algoceive:watch-content',
    apply: 'serve',
    configureServer(server) {
      server.watcher.add(contentDir)

      const reload = (file: string) => {
        if (!file.startsWith(contentDir)) return
        server.hot.send({ type: 'full-reload' })
      }

      server.watcher.on('add', reload)
      server.watcher.on('unlink', reload)
    },
  }
}

/*
  Learn topics live in ../content, which has no node_modules of its own. The
  bare imports that MDX compiles into them ("react/jsx-runtime" and the
  provider) therefore resolve from content/ and find nothing.

  createRequire is anchored at this config file, so these resolve against
  client/node_modules. The find patterns are anchored regexes rather than
  plain strings, because a bare "react" alias would also swallow react-dom
  and react-router-dom.
*/
const require = createRequire(import.meta.url)

const externalContentAliases = [
  'react/jsx-runtime',
  'react/jsx-dev-runtime',
  '@mdx-js/react',
].map((id) => ({
  find: new RegExp(`^${id.replace(/[/\\^$*+?.()|[\]{}]/g, '\\$&')}$`),
  replacement: require.resolve(id),
}))

export default defineConfig({
  resolve: { alias: externalContentAliases },
  test: {
    environment: 'jsdom',
    globals: true,
    include: ['src/**/*.test.{ts,tsx}'],
  },
  plugins: [
    // MDX has to run before the react plugin so that what react sees is
    // already JSX. enforce: 'pre' is what guarantees that ordering.
    {
      enforce: 'pre',
      ...mdx({
        providerImportSource: '@mdx-js/react',
        remarkPlugins: [remarkGfm],
      }),
    },
    react(),
    tailwindcss(),
    watchContent(),
  ],
  server: {
    port: 5173,
    fs: {
      // Learn topics live in ../content, outside the Vite root, because the
      // server reads from the same folder. Without this the dev server
      // refuses to serve them.
      allow: ['..'],
    },
    // Anything under /api goes to the ASP.NET Core server so the browser
    // only ever talks to one origin. This keeps the API key server side
    // and avoids CORS entirely during local development.
    proxy: {
      '/api': {
        target: 'http://localhost:5080',
        changeOrigin: true,
      },
    },
  },
})
