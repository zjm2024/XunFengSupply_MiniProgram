import { defineConfig, loadEnv } from 'vite'
import uni from '@dcloudio/vite-plugin-uni'
import path from 'path'
import { SHARE_PUBLIC_ROUTES } from './src/app/config/sharePublicRoutes.js'
import legacyGridGap from './scripts/postcssLegacyGridGap.js'
import legacyLayout from './scripts/postcssLegacyLayout.js'
import legacyMath from './scripts/postcssLegacyMath.js'
import { createReadStream, existsSync, readFileSync, realpathSync, unlinkSync } from 'node:fs'

// uni 编译器会整目录复制 static。微信端通过原生文档组件预览 PDF，保留 APP/H5 阅读器源码及原设计文件。
function excludeUnusedWeixinAssets() {
  return {
    name: 'exclude-unused-weixin-assets',
    apply: 'build',
    writeBundle: {
      order: 'post',
      sequential: true,
      handler({ dir }, bundle) {
        if (process.env.UNI_PLATFORM !== 'mp-weixin' || process.env.NODE_ENV !== 'production') return
        const output = realpathSync(dir)
        const input = realpathSync(path.resolve(__dirname, 'src'))
        if (!existsSync(path.join(output, 'app.json')) || output === input || output.startsWith(input + path.sep)) {
          throw new Error('请使用独立的微信小程序构建目录')
        }
        const viewer = 'subPackages/content/static/pdf-viewer/'
        const excluded = [
          'static/images/logo-00.jpg', 'static/iconfont/iconfont.js',
          'subPackages/auth/static/pdf-worker/pdfjsworker.js',
          ...['index.html', 'viewer.js', 'viewer.css', 'bootstrap.js', 'pagePreviewCache.js',
            'pdfCache.js', 'pdfjs.js', 'uniWebview.js', 'uniWebview.LICENSE'].map(name => viewer + name),
        ]
        for (const relative of excluded) {
          const target = path.resolve(output, relative)
          if (!existsSync(target)) continue
          for (const chunk of Object.values(bundle)) {
            const text = chunk.type === 'chunk' ? chunk.code : String(chunk.source)
            const reference = relative.startsWith(viewer) ? viewer : path.basename(relative)
            if (text.includes(reference)) throw new Error('微信构建资源已有引用，请重新评估排除项 ' + relative)
          }
          const source = path.resolve(input, relative)
          if (realpathSync(target) !== target || !readFileSync(target).equals(readFileSync(source))) {
            throw new Error('微信构建副本与原文件不一致 ' + relative)
          }
          unlinkSync(target)
        }
      },
    },
  }
}


export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  return {
    plugins: [uni(), excludeUnusedWeixinAssets(), {
      name: 'private-pdf-dev-assets',
      configureServer(server) {
        const assets = new Map([
          ['/subPackages/content/static/pdf-viewer/index.html', 'text/html; charset=utf-8'],
          ['/subPackages/content/static/pdf-viewer/viewer.js', 'application/javascript; charset=utf-8'],
          ['/subPackages/content/static/pdf-viewer/uniWebview.js', 'application/javascript; charset=utf-8'],
          ['/subPackages/content/static/pdf-viewer/pdfCache.js', 'application/javascript; charset=utf-8'],
          ['/subPackages/content/static/pdf-viewer/pagePreviewCache.js', 'application/javascript; charset=utf-8'],
          ['/subPackages/content/static/pdf-viewer/bootstrap.js', 'application/javascript; charset=utf-8'],
          ['/subPackages/content/static/pdf-viewer/viewer.css', 'text/css; charset=utf-8'],
          ['/subPackages/content/static/pdf-viewer/pdfjs.js', 'application/javascript; charset=utf-8'],
          ['/subPackages/auth/static/pdf-worker/pdfjsworker.js', 'application/javascript; charset=utf-8'],
        ])
        // UniApp 分包静态目录在构建时复制，开发模式需在 SPA 回退之前提供阅读器文件。
        server.middlewares.use((request, response, next) => {
          const pathname = new URL(request.url, 'http://localhost').pathname
          const contentType = assets.get(pathname)
          if (!contentType) return next()
          const filename = path.resolve(__dirname, 'src' + pathname)
          if (!existsSync(filename)) {
            response.statusCode = 404
            response.end('PDF viewer asset not found')
            return
          }
          response.setHeader('Content-Type', contentType)
          createReadStream(filename).pipe(response)
        })
      },
    }, {
      name: 'share-public-route',
      enforce: 'post',
      // UniApp 保留真实页面元数据，公开 H5 路由使用短地址；原地址兼容旧链接。
      transform(code, id) {
        if (process.env.UNI_PLATFORM !== 'h5' || !id.includes('pages-json-js')) return
        let result = code
        for (const [internal, external] of Object.entries(SHARE_PUBLIC_ROUTES)) {
          const source = "path:'" + internal + "',"
          if (!result.includes(source)) throw new Error('分享短路由生成失败：' + internal)
          result = result.replace(source, "path:'" + external + "',alias:'" + internal + "',")
        }
        return result
      },
    }],
    css: { postcss: { plugins: [legacyGridGap(), legacyLayout(), legacyMath()] } },
    resolve: {
      alias: { '@': path.resolve(__dirname, 'src') },
    },
    server: {
      host: 'localhost',
      port: 5173,
      strictPort: true,
      proxy: {
        '/api': {
          target: env.VITE_API_BASE_URL || 'http://localhost:5002',
          changeOrigin: false,
        },
      },
    },
    build: {
      rollupOptions: { output: { manualChunks: undefined } },
    },
  }
})
