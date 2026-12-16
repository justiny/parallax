import { defineConfig } from 'vite'

const allowedHosts = ['6c8f7a9960b88191a543050ece6d3c4f--3000--preview.chatgpt.site']

export default defineConfig({
  // Deliver the UI and its listeners together in the first authenticated response.
  build: {
    rolldownOptions: { output: { codeSplitting: false } },
  },
  plugins: [
    {
      name: 'inline-app',
      apply: 'build',
      enforce: 'post',
      generateBundle(_, bundle) {
        const page = bundle['index.html']
        if (page?.type !== 'asset') throw new Error('Missing index.html')
        let html = String(page.source)
        for (const file of Object.values(bundle)) {
          if (file.type === 'chunk' && file.isEntry) {
            html = html.replace(/<script type="module"[^>]*src="[^"]+"[^>]*><\/script>/, '')
            html = html.replace(
              '</head>',
              () =>
                '<script type="module">' +
                file.code.replace(/<\/script/gi, '<\\/script') +
                '</script></head>'
            )
          } else if (file.type === 'asset' && file.fileName.endsWith('.css')) {
            html = html.replace(
              /<link rel="stylesheet"[^>]*>/,
              () => '<style>' + file.source + '</style>'
            )
          }
        }
        page.source = html
      },
    },
  ],
  server: { allowedHosts },
  preview: { allowedHosts },
})
