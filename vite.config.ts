import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

// Sau khi build, tạo sw.js kèm danh sách mọi file để app chạy được khi mất mạng.
function offlinePlugin(): Plugin {
  let outDir = 'dist'
  return {
    name: 'offline-service-worker',
    apply: 'build',
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir)
    },
    closeBundle() {
      const files: Record<string, string> = {}
      const walk = (dir: string, prefix: string) => {
        for (const entry of readdirSync(dir, { withFileTypes: true })) {
          const path = join(dir, entry.name)
          if (entry.isDirectory()) walk(path, `${prefix}${entry.name}/`)
          else if (entry.name !== 'sw.js') {
            files[prefix + entry.name] = createHash('sha256').update(readFileSync(path)).digest('hex').slice(0, 12)
          }
        }
      }
      walk(outDir, '')
      const template = readFileSync(resolve('scripts/sw-template.js'), 'utf8')
      writeFileSync(join(outDir, 'sw.js'), template.replace('__FILES__', JSON.stringify(files)))
    },
  }
}

export default defineConfig({
  // Đường dẫn tương đối để chạy được ở thư mục con của GitHub Pages.
  base: './',
  plugins: [react(), offlinePlugin()],
})
