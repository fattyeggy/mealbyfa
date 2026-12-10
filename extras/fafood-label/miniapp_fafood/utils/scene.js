const { getPresetMeal } = require('../data/meals.js')

const DEFAULT_MEAL_ID = '001'
const ALLOWED_SCENE_RE = /^[0-9a-zA-Z!#$&'()*+,/:;=?@\-._~]{1,32}$/

function formatReheatText(meal) {
  if (meal.reheatTip) return meal.reheatTip
  if (meal.reheatTemp > 0 && meal.reheatMin > 0) {
    const method = meal.reheatMethod || '空气炸锅 / 烤箱'
    return `${method} ${meal.reheatTemp}°C · ${meal.reheatMin} 分钟`
  }
  if (meal.reheatMin > 0) {
    const method = meal.reheatMethod || '加热'
    return `${method} ${meal.reheatMin} 分钟`
  }
  return ''
}

function parsePositiveInt(val) {
  if (val === undefined || val === null || val === '') return null
  if (!/^\d+$/.test(String(val))) return null
  const n = Number(val)
  return Number.isFinite(n) && n >= 0 ? n : null
}

function parseMealQuery(options) {
  const opts = options || {}
  let raw = ''
  if (opts.scene !== undefined && opts.scene !== null && String(opts.scene).trim() !== '') {
    try {
      raw = decodeURIComponent(String(opts.scene)).trim()
    } catch (e) {
      raw = String(opts.scene).trim()
    }
  } else if (opts.id !== undefined && opts.id !== null && String(opts.id).trim() !== '') {
    raw = String(opts.id).trim()
  }

  if (!raw) {
    const base = getPresetMeal(DEFAULT_MEAL_ID)
    return {
      meal: { ...base, reheatText: formatReheatText(base) },
      source: 'default',
      sceneRaw: '',
      warning: ''
    }
  }

  const parts = raw.split('.')
  const head = parts[0]

  // 纯预置餐签：如 001
  if (parts.length === 1) {
    const preset = getPresetMeal(head)
    if (preset) {
      return {
        meal: { ...preset, reheatText: formatReheatText(preset) },
        source: 'preset',
        sceneRaw: raw,
        warning: ''
      }
    }
    const fallback = getPresetMeal(DEFAULT_MEAL_ID)
    return {
      meal: { ...fallback, reheatText: formatReheatText(fallback) },
      source: 'fallback',
      sceneRaw: raw,
      warning: `未找到编号「${raw}」，已为你展示默认餐签`
    }
  }

  // 带数值编码格式：<id|x>.<kcal>.<P>.<C>.<F>[.<temp>.<min>]
  if (parts.length === 5 || parts.length === 7) {
    const kcal = parsePositiveInt(parts[1])
    const proteinG = parsePositiveInt(parts[2])
    const carbG = parsePositiveInt(parts[3])
    const fatG = parsePositiveInt(parts[4])
    const reheatTemp = parts.length === 7 ? parsePositiveInt(parts[5]) : null
    const reheatMin = parts.length === 7 ? parsePositiveInt(parts[6]) : null

    const numbersValid =
      kcal !== null && kcal > 0 &&
      proteinG !== null &&
      carbG !== null &&
      fatG !== null &&
      (parts.length === 5 || (reheatTemp !== null && reheatMin !== null))

    if (numbersValid) {
      if (head === 'x' || head === 'X') {
        const customMeal = {
          id: 'custom',
          episode: '实测批次',
          name: '今日手做 · 实测营养签',
          skeleton: '按当批称重实测写入贴纸',
          weightG: null,
          kcal,
          proteinG,
          carbG,
          fatG,
          reheatMethod: reheatTemp && reheatTemp > 0 ? '空气炸锅 / 烤箱' : '微波 / 复热',
          reheatTemp: reheatTemp || 0,
          reheatMin: reheatMin || 0,
          reheatTip: reheatTemp && reheatMin
            ? `${reheatTemp > 0 ? '空气炸锅 / 烤箱 ' + reheatTemp + '°C' : '复热'} ${reheatMin} 分钟`
            : '',
          note: '临时批次餐签，无需等待发版即可扫码记录。'
        }
        return {
          meal: { ...customMeal, reheatText: formatReheatText(customMeal) },
          source: 'custom_scene',
          sceneRaw: raw,
          warning: ''
        }
      }

      const preset = getPresetMeal(head)
      if (preset) {
        const merged = {
          ...preset,
          kcal,
          proteinG,
          carbG,
          fatG
        }
        if (parts.length === 7) {
          merged.reheatTemp = reheatTemp
          merged.reheatMin = reheatMin
          if (reheatTemp > 0 && reheatMin > 0) {
            merged.reheatTip = `${merged.reheatMethod || '空气炸锅 / 烤箱'} ${reheatTemp}°C · ${reheatMin} 分钟`
          } else if (reheatMin > 0) {
            merged.reheatTip = `${merged.reheatMethod || '复热'} ${reheatMin} 分钟`
          }
        }
        return {
          meal: { ...merged, reheatText: formatReheatText(merged) },
          source: 'preset_override',
          sceneRaw: raw,
          warning: ''
        }
      }
    }
  }

  const fallback = getPresetMeal(DEFAULT_MEAL_ID)
  return {
    meal: { ...fallback, reheatText: formatReheatText(fallback) },
    source: 'fallback',
    sceneRaw: raw,
    warning: `餐签参数「${raw}」无法识别，已回退默认餐签`
  }
}

function encodeMealScene(params) {
  const p = params || {}
  const mode = p.mode === 'custom' ? 'x' : String(p.id || DEFAULT_MEAL_ID).trim()

  if (p.presetOnly && mode !== 'x') {
    if (!ALLOWED_SCENE_RE.test(mode)) {
      throw new Error('scene 超过 32 字符或包含非法字符')
    }
    return mode
  }

  const kcal = Math.round(Number(p.kcal))
  const proteinG = Math.round(Number(p.proteinG))
  const carbG = Math.round(Number(p.carbG))
  const fatG = Math.round(Number(p.fatG))

  if (!Number.isFinite(kcal) || kcal <= 0 || proteinG < 0 || carbG < 0 || fatG < 0) {
    throw new Error('热量与三大营养素必须为有效非负整数（热量 > 0）')
  }

  let scene = `${mode}.${kcal}.${proteinG}.${carbG}.${fatG}`
  const hasReheat = p.reheatTemp !== undefined && p.reheatTemp !== null && p.reheatTemp !== '' &&
    p.reheatMin !== undefined && p.reheatMin !== null && p.reheatMin !== '' && Number(p.reheatMin) > 0

  if (hasReheat) {
    const temp = Math.max(0, Math.round(Number(p.reheatTemp)))
    const min = Math.max(1, Math.round(Number(p.reheatMin)))
    scene += `.${temp}.${min}`
  }

  if (!ALLOWED_SCENE_RE.test(scene)) {
    throw new Error(`生成的 scene 长度(${scene.length})超过 32 字符上限或含非法字符: ${scene}`)
  }
  return scene
}

module.exports = {
  DEFAULT_MEAL_ID,
  ALLOWED_SCENE_RE,
  formatReheatText,
  parseMealQuery,
  encodeMealScene
}
