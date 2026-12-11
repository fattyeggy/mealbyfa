import fs from 'node:fs'
import path from 'node:path'
import { defineConfig, loadEnv, type Plugin } from 'vite'
import uni from '@dcloudio/vite-plugin-uni'

const CARD_PERSONAL_APPID = 'wx4643cebc1711b844'

function wxAppIdGuardPlugin(opts: {
  isMpWeixin: boolean
  isCardOnly: boolean
  restaurantAppId: string
}): Plugin {
  let resolvedOutDir = ''
  return {
    name: 'fafa-wx-appid-guard',
    configResolved(config) {
      resolvedOutDir = config.build.outDir
    },
    buildStart() {
      if (!opts.isMpWeixin || opts.isCardOnly) return
      if (!opts.restaurantAppId) {
        throw new Error(
          '饭店版微信小程序构建必须显式指定 VITE_WX_APPID（例如 VITE_WX_APPID=wx03a10b57ddf70e89 npm run build:mp-weixin），禁止回退个人版 AppID'
        )
      }
      if (opts.restaurantAppId === CARD_PERSONAL_APPID) {
        throw new Error(
          `饭店版微信小程序构建禁止使用个人版 AppID ${CARD_PERSONAL_APPID}，请指定企业主体 VITE_WX_APPID`
        )
      }
    },
    closeBundle() {
      if (!opts.isMpWeixin) return
      const outDir = process.env.UNI_OUTPUT_DIR || resolvedOutDir
      if (!outDir) return
      const cfgPath = path.resolve(outDir, 'project.config.json')
      if (!fs.existsSync(cfgPath)) return
      const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf-8'))
      if (opts.isCardOnly) {
        cfg.appid = CARD_PERSONAL_APPID
        cfg.projectname = 'fafood-card'
      } else if (opts.restaurantAppId) {
        cfg.appid = opts.restaurantAppId
      }
      fs.writeFileSync(cfgPath, JSON.stringify(cfg, null, 2), 'utf-8')
    }
  }
}

// H5 开发态把 /api 代理到本地后端，避免跨域；小程序构建用 VITE_CLOUD_ENV / VITE_CLOUD_SERVICE 走云托管
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const customScript = process.env.UNI_CUSTOM_SCRIPT || ''
  const isCardOnly = mode === 'card' || customScript.endsWith('-card')
  const isMpWeixin = process.env.UNI_PLATFORM === 'mp-weixin'
  const restaurantAppId = (process.env.VITE_WX_APPID || env.VITE_WX_APPID || '').trim()

  const cardDefines = isCardOnly
    ? {
        'import.meta.env.VITE_APP_EDITION': JSON.stringify('card'),
        'import.meta.env.VITE_DEMO_CODE': JSON.stringify('')
      }
    : {}

  return {
    define: cardDefines,
    plugins: [
      uni(),
      wxAppIdGuardPlugin({
        isMpWeixin,
        isCardOnly,
        restaurantAppId
      })
    ],
    server: {
      port: 5173,
      proxy: {
        '/api': {
          target: process.env.VITE_DEV_PROXY_TARGET || 'http://127.0.0.1:8080',
          changeOrigin: true,
          rewrite: (p) => p.replace(/^\/api/, '')
        }
      }
    }
  }
})
