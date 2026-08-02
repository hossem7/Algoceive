import { createRequire } from 'node:module'
// vitest/config re-exports Vite's defineConfig with the `test` block typed.
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import mdx from '@mdx-js/rollup'
import remarkGfm from 'remark-gfm'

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
