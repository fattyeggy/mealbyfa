<script setup lang="ts">
import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { api, fetchBlobUrl, uploadFile } from '../../api'
import AuthImg from './AuthImg.vue'
import { compressImage } from './cook'

interface ComponentLine {
  role: string
  roleLabel: string
  name: string
  grams: number
  pct: number
}

interface PublicCardResp {
  cardCode: string
  batchNo: string
  cookDate: string
  title: string
  photoPosY: number
  weightG: number
  kcal: number
  proteinG: number
  carbG: number
  fatG: number
  components: ComponentLine[]
  reheatBadge: string
  reheatDetail?: string
  flavorNote: string
  honestQuote: string
  allergens: string
  sceneTag: string
  hasPhoto: boolean
  coverPhotoDataUrl?: string | null
}

interface ShareCardResp {
  id: number
  cardCode: string
  cookRecordId: number
  batchNo: string
  cookDate: string
  title: string
  coverPhotoId: number | null
  photoPosY: number
  weightG: number
  kcal: number
  proteinG: number
  carbG: number
  fatG: number
  components: ComponentLine[]
  reheatBadge: string
  reheatDetail?: string
  flavorNote: string
  honestQuote: string
  allergens: string
  sceneTag: string
  status: string
}

interface AdminDraftResp {
  published: ShareCardResp | null
  suggested: PublicCardResp
  recordPhotoIds: number[]
  wxConfigured: boolean
}

const props = defineProps<{ open: boolean; recordId: number }>()
const emit = defineEmits<{ (e: 'close'): void }>()

const loading = ref(false)
const publishing = ref(false)
const uploadingPhoto = ref(false)
const wxConfigured = ref(false)
const hasPublished = ref(false)
const recordPhotoIds = ref<number[]>([])
const previewMetrics = ref<PublicCardResp | null>(null)
const coverBlobUrl = ref('')
const wxacodeEnv = ref<'release' | 'trial'>('release')
const customQrUrl = ref('')
const previewSide = ref<'front' | 'back'>('front')

const form = reactive({
  cardCode: '',
  batchNo: '',
  title: '',
  coverPhotoId: null as number | null,
  photoPosY: 35,
  reheatBadge: '',
  reheatDetail: '',
  flavorNote: '',
  honestQuote: '',
  allergens: '',
  sceneTag: 'GIFT'
})

const ROLE_COLORS: Record<string, string> = {
  PROTEIN: '#032C0A',
  STAPLE: '#C59B48',
  VEGETABLE: '#73C308',
  SAUCE: '#556A5E',
  FAT: '#6D8074',
  OTHER: '#7B8C81'
}

function roleColor(role: string) {
  return ROLE_COLORS[role] || '#556A5E'
}

const previewComponents = computed(() => previewMetrics.value?.components || [])
const previewWeightG = computed(() => previewMetrics.value?.weightG || 0)
const canPublish = computed(() => previewWeightG.value > 0 && previewComponents.value.length > 0)
const previewMacroPct = computed(() => {
  const m = previewMetrics.value
  if (!m) return { p: 0, c: 0, f: 0 }
  const pCal = Number(m.proteinG || 0) * 4
  const cCal = Number(m.carbG || 0) * 4
  const fCal = Number(m.fatG || 0) * 9
  const total = Math.max(1, pCal + cCal + fCal)
  const p = Math.round((pCal / total) * 100)
  const c = Math.round((cCal / total) * 100)
  const f = Math.max(0, 100 - p - c)
  return { p, c, f }
})

function releaseCoverBlob() {
  if (coverBlobUrl.value) {
    URL.revokeObjectURL(coverBlobUrl.value)
    coverBlobUrl.value = ''
  }
}

function releaseQrUrl() {
  if (customQrUrl.value) {
    URL.revokeObjectURL(customQrUrl.value)
    customQrUrl.value = ''
  }
}

async function loadCoverBlob(photoId: number | null) {
  releaseCoverBlob()
  if (!photoId) return
  try {
    coverBlobUrl.value = await fetchBlobUrl(`/meal/cook-records/photos/${photoId}`)
  } catch {
    coverBlobUrl.value = ''
  }
}

watch(
  () => form.coverPhotoId,
  (id) => loadCoverBlob(id)
)

async function loadDraft() {
  loading.value = true
  try {
    const res = await api.get<AdminDraftResp>(`/meal/cook-records/${props.recordId}/share-card`)
    wxConfigured.value = res.wxConfigured
    recordPhotoIds.value = res.recordPhotoIds || []
    previewMetrics.value = res.suggested
    hasPublished.value = Boolean(res.published)

    const src = res.published || res.suggested
    form.cardCode = src.cardCode || ''
    form.batchNo = src.batchNo || ''
    form.title = src.title || ''
    form.coverPhotoId = res.published
      ? res.published.coverPhotoId
      : (recordPhotoIds.value.length ? recordPhotoIds.value[0] : null)
    form.photoPosY = src.photoPosY ?? 35
    form.reheatBadge = src.reheatBadge || ''
    form.reheatDetail = src.reheatDetail || ''
    form.flavorNote = src.flavorNote || ''
    form.honestQuote = src.honestQuote || ''
    form.allergens = src.allergens || ''
    form.sceneTag = src.sceneTag || 'GIFT'
  } catch (e: any) {
    ElMessage.error(e.message || '餐卡草稿加载失败')
  } finally {
    loading.value = false
  }
}

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      loadDraft()
    }
  },
  { immediate: true }
)

onBeforeUnmount(() => {
  releaseCoverBlob()
  releaseQrUrl()
})

async function onUploadCover(ev: Event) {
  const input = ev.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  uploadingPhoto.value = true
  try {
    const blob = await compressImage(file)
    const id = await uploadFile<number>(`/meal/cook-records/${props.recordId}/photos`, blob, 'cover.jpg')
    if (!recordPhotoIds.value.includes(id)) {
      recordPhotoIds.value = [id, ...recordPhotoIds.value]
    }
    form.coverPhotoId = id
    ElMessage.success('摆盘封面照已上传')
  } catch (e: any) {
    ElMessage.error(e.message || '照片上传失败')
  } finally {
    uploadingPhoto.value = false
  }
}

async function publishCard() {
  if (!canPublish.value) {
    ElMessage.warning('请先填齐「食材」与「出品」熟重，算出标准一份后再发餐卡')
    return
  }
  publishing.value = true
  try {
    const resp = await api.post<ShareCardResp>(`/meal/cook-records/${props.recordId}/share-card`, {
      cardCode: form.cardCode,
      batchNo: form.batchNo,
      title: form.title,
      coverPhotoId: form.coverPhotoId,
      photoPosY: form.photoPosY,
      reheatBadge: form.reheatBadge,
      reheatDetail: form.reheatDetail,
      flavorNote: form.flavorNote,
      honestQuote: form.honestQuote,
      allergens: form.allergens,
      sceneTag: form.sceneTag
    })
    form.cardCode = resp.cardCode
    hasPublished.value = true
    ElMessage.success(`餐卡已发布（短码：${resp.cardCode}）`)
  } catch (e: any) {
    ElMessage.error(e.message || '发布失败')
  } finally {
    publishing.value = false
  }
}

function onPickLocalQr(ev: Event) {
  const input = ev.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  releaseQrUrl()
  customQrUrl.value = URL.createObjectURL(file)
  ElMessage.success('已载入本地小程序码')
}

async function loadImage(url: string): Promise<HTMLImageElement> {
  return await new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('二维码读取失败'))
    img.src = url
  })
}

function drawWrap(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, maxW: number, lh: number, maxLines: number) {
  if (!text) return y
  let line = ''
  let lines = 0
  for (let i = 0; i < text.length; i++) {
    const test = line + text[i]
    if (ctx.measureText(test).width > maxW && line.length > 0) {
      ctx.fillText(line, x, y)
      y += lh
      lines++
      line = text[i]
      if (lines >= maxLines - 1) {
        let rest = text.slice(i)
        while (rest.length > 1 && ctx.measureText(rest + '…').width > maxW) rest = rest.slice(0, -1)
        ctx.fillText(rest + (rest.length < text.slice(i).length ? '…' : ''), x, y)
        return y + lh
      }
    } else {
      line = test
    }
  }
  if (line) {
    ctx.fillText(line, x, y)
    y += lh
  }
  return y
}

async function exportThermalSticker() {
  if (!previewMetrics.value) return
  let qrImg: HTMLImageElement | null = null
  let tempBlobUrl = ''

  if (customQrUrl.value) {
    try {
      qrImg = await loadImage(customQrUrl.value)
    } catch {
      qrImg = null
    }
  } else if (wxConfigured.value && hasPublished.value) {
    try {
      tempBlobUrl = await fetchBlobUrl(`/meal/cook-records/${props.recordId}/share-card/wxacode?env=${wxacodeEnv.value}`)
      qrImg = await loadImage(tempBlobUrl)
    } catch (e: any) {
      ElMessage.warning((e.message || '在线生码未成功') + '，已为你导出带留白码框的贴纸')
    }
  }

  try {
    const W = 709
    const H = 472
    const pad = 26
    const qrBox = 248
    const rightX = W - pad - qrBox
    const leftW = rightX - pad - 18

    const canvas = document.createElement('canvas')
    canvas.width = W
    canvas.height = H
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    ctx.fillStyle = '#FFFFFF'
    ctx.fillRect(0, 0, W, H)

    ctx.strokeStyle = '#000000'
    ctx.lineWidth = 3
    ctx.strokeRect(13, 13, W - 26, H - 26)

    const headH = 58
    ctx.fillStyle = '#000000'
    ctx.fillRect(13, 13, W - 26, headH)
    ctx.fillStyle = '#FFFFFF'
    ctx.font = 'bold 26px -apple-system, "PingFang SC", sans-serif'
    ctx.textBaseline = 'middle'
    ctx.fillText('fafood · 营养签', pad, 13 + headH / 2)

    const batchTxt = (form.batchNo || form.cardCode || '').trim()
    ctx.font = 'bold 22px ui-monospace, Menlo, monospace'
    ctx.fillText(batchTxt, W - pad - ctx.measureText(batchTxt).width, 13 + headH / 2)

    ctx.fillStyle = '#000000'
    ctx.textBaseline = 'top'
    ctx.font = 'bold 38px -apple-system, "PingFang SC", sans-serif'
    let curY = drawWrap(ctx, form.title || previewMetrics.value.title, pad, 92, leftW, 46, 2)

    const m = previewMetrics.value
    const kcalY = Math.max(curY + 12, 212)
    ctx.font = '900 64px -apple-system, Helvetica, Arial, sans-serif'
    const kcalTxt = String(m.kcal)
    ctx.fillText(kcalTxt, pad, kcalY)
    const kw = ctx.measureText(kcalTxt).width
    ctx.font = 'bold 24px -apple-system, Helvetica, Arial, sans-serif'
    ctx.fillText('kcal', pad + kw + 8, kcalY + 34)
    ctx.font = 'bold 21px -apple-system, "PingFang SC", sans-serif'
    ctx.fillText(`熟重 ${m.weightG}g`, pad + kw + 8, kcalY + 6)

    const boxY = 310
    const boxH = 74
    ctx.strokeStyle = '#000000'
    ctx.lineWidth = 2
    ctx.strokeRect(pad, boxY, leftW, boxH)
    const cols = [
      { k: '蛋白 P', v: `${Math.round(Number(m.proteinG))}g` },
      { k: '碳水 C', v: `${Math.round(Number(m.carbG))}g` },
      { k: '脂肪 F', v: `${Math.round(Number(m.fatG))}g` }
    ]
    const cw = leftW / 3
    cols.forEach((col, i) => {
      const cx = pad + i * cw
      if (i > 0) {
        ctx.beginPath()
        ctx.moveTo(cx, boxY)
        ctx.lineTo(cx, boxY + boxH)
        ctx.stroke()
      }
      ctx.font = '18px -apple-system, "PingFang SC", sans-serif'
      ctx.fillText(col.k, cx + 10, boxY + 8)
      ctx.font = 'bold 27px -apple-system, Helvetica, Arial, sans-serif'
      ctx.fillText(col.v, cx + 10, boxY + 34)
    })

    const footParts = [form.reheatBadge, m.cookDate].filter(Boolean)
    ctx.font = 'bold 20px -apple-system, "PingFang SC", sans-serif'
    ctx.fillText(footParts.join(' · '), pad, H - pad - 24, leftW)

    // 右侧二维码区
    const qrY = 92
    ctx.fillStyle = '#FFFFFF'
    ctx.fillRect(rightX, qrY, qrBox, qrBox)
    if (qrImg) {
      ctx.drawImage(qrImg, rightX + 6, qrY + 6, qrBox - 12, qrBox - 12)
      const imgData = ctx.getImageData(rightX, qrY, qrBox, qrBox)
      const d = imgData.data
      for (let i = 0; i < d.length; i += 4) {
        const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]
        const v = lum > 145 ? 255 : 0
        d[i] = d[i + 1] = d[i + 2] = v
      }
      ctx.putImageData(imgData, rightX, qrY)
    } else {
      ctx.save()
      ctx.setLineDash([8, 6])
      ctx.strokeStyle = '#000000'
      ctx.lineWidth = 2
      ctx.strokeRect(rightX + 2, qrY + 2, qrBox - 4, qrBox - 4)
      ctx.restore()
      ctx.textAlign = 'center'
      ctx.font = 'bold 22px -apple-system, "PingFang SC", sans-serif'
      ctx.fillText('小程序菊花码位', rightX + qrBox / 2, qrY + qrBox * 0.42)
      ctx.font = '18px ui-monospace, Menlo, monospace'
      ctx.fillText(`scene=${form.cardCode}`, rightX + qrBox / 2, qrY + qrBox * 0.57)
      ctx.textAlign = 'left'
    }
    ctx.textAlign = 'center'
    ctx.font = 'bold 20px -apple-system, "PingFang SC", sans-serif'
    ctx.fillText('微信扫码看餐卡', rightX + qrBox / 2, qrY + qrBox + 14)
    ctx.textAlign = 'left'

    const link = document.createElement('a')
    link.download = `fafood_sticker_${form.cardCode || props.recordId}.png`
    link.href = canvas.toDataURL('image/png')
    link.click()
  } finally {
    if (tempBlobUrl) URL.revokeObjectURL(tempBlobUrl)
  }
}

const cliHint = computed(
  () => `python3 tools/generate_wxacode.py --page pages/card/index --scene "${form.cardCode || 'c001'}" --env ${wxacodeEnv.value}`
)
</script>

<template>
  <div v-if="open" class="ck-sheet-mask" @click.self="emit('close')">
    <div class="ck-sheet sc-sheet" role="dialog" aria-label="生成餐卡与贴纸">
      <div class="ck-row ck-between">
        <div>
          <strong>生成餐卡与热敏贴纸</strong>
          <div class="ck-muted">仅对外展示熟重骨架与 Macro，不泄露配方生重与步骤</div>
        </div>
        <button class="ck-link" @click="emit('close')">关闭</button>
      </div>

      <div v-if="loading" class="ck-empty">加载中…</div>
      <template v-else>
        <div v-if="!canPublish" class="ck-notice warn">
          这锅菜还没算清「标准一份」：请先填好食材生重和出品组件熟重，再点发布餐卡。
        </div>

        <!-- 摆盘封面照选择 + 上传 -->
        <div class="ck-field">
          <span class="ck-label">摆盘封面照（用于 3:4 餐卡全幅背景）</span>
          <div class="sc-photo-strip">
            <label class="sc-photo-item add">
              <input type="file" accept="image/*" capture="environment" hidden @change="onUploadCover" />
              <span>{{ uploadingPhoto ? '上传中…' : '＋ 拍封面' }}</span>
            </label>
            <button
              v-for="pid in recordPhotoIds"
              :key="pid"
              type="button"
              class="sc-photo-item"
              :class="{ on: form.coverPhotoId === pid }"
              @click="form.coverPhotoId = pid"
            >
              <AuthImg :photo-id="pid" alt="封面候选" />
            </button>
            <button
              v-if="form.coverPhotoId"
              type="button"
              class="sc-photo-item none"
              @click="form.coverPhotoId = null"
            >不用图</button>
          </div>
        </div>

        <label v-if="form.coverPhotoId" class="ck-field">
          <div class="ck-row ck-between">
            <span class="ck-label">照片上下位置（避让文字）</span>
            <span class="ck-muted ck-num">{{ form.photoPosY }}%</span>
          </div>
          <input v-model.number="form.photoPosY" type="range" min="0" max="100" />
        </label>

        <div class="sc-grid2">
          <label class="ck-field">
            <span class="ck-label">餐卡短码（scene）</span>
            <input v-model="form.cardCode" class="ck-input" maxlength="24" placeholder="如 c001" />
          </label>
          <label class="ck-field">
            <span class="ck-label">批次角标</span>
            <input v-model="form.batchNo" class="ck-input" maxlength="32" placeholder="如 #001 · v2" />
          </label>
        </div>

        <div class="sc-grid2">
          <label class="ck-field">
            <span class="ck-label">对外展示菜名</span>
            <input v-model="form.title" class="ck-input" maxlength="64" />
          </label>
          <label class="ck-field">
            <span class="ck-label">复热角标</span>
            <input v-model="form.reheatBadge" class="ck-input" maxlength="64" placeholder="空气炸锅 180°C · 6min" />
          </label>
        </div>

        <label class="ck-field">
          <span class="ck-label">主厨风味批注（显示在正面菜名正下方）</span>
          <textarea
            v-model="form.flavorNote"
            class="ck-textarea"
            rows="2"
            maxlength="255"
            placeholder="例：75% 水合恰巴塔冷冻直取，喷水 180°C 烤 6 分钟，壳脆芯软。"
          />
        </label>

        <label class="ck-field">
          <span class="ck-label">反焦虑实话（显示在正面骨架白卡底端）</span>
          <textarea
            v-model="form.honestQuote"
            class="ck-textarea"
            rows="2"
            maxlength="255"
            placeholder="例：把这 46g 蛋白吃舒服了，晚上的冰可乐才喝得心安理得。"
          />
        </label>

        <label class="ck-field">
          <span class="ck-label">复热与保存详述（展示在背面硬核营养标底部）</span>
          <textarea
            v-model="form.reheatDetail"
            class="ck-textarea"
            rows="2"
            maxlength="255"
            placeholder="例：表面喷少许水，空气炸锅 180°C 复烤 6 分钟，外脆内软 · 冷藏 24h 内食用"
          />
        </label>

        <div class="sc-grid2">
          <label class="ck-field">
            <span class="ck-label">过敏原提示</span>
            <input v-model="form.allergens" class="ck-input" maxlength="255" placeholder="如 麸质、乳制品" />
          </label>
          <label class="ck-field">
            <span class="ck-label">餐卡用途（预留扩充）</span>
            <select v-model="form.sceneTag" class="ck-select">
              <option value="GIFT">GIFT · 朋友投喂（仅扫码看）</option>
              <option value="HOME_KITCHEN">HOME_KITCHEN · 家宴点单池</option>
              <option value="CHEF_TABLE">CHEF_TABLE · 主厨餐桌</option>
            </select>
          </label>
        </div>

        <!-- 实时双面预览 -->
        <div class="sc-preview-wrap">
          <div class="ck-row ck-between" style="margin-bottom: 8px;">
            <span class="ck-label">实时双面预览（与朋友手机完全一致）</span>
            <div class="sc-side-tabs">
              <button type="button" class="sc-side-btn" :class="{ on: previewSide === 'front' }" @click="previewSide = 'front'">
                正面 · 晒图卡
              </button>
              <button type="button" class="sc-side-btn" :class="{ on: previewSide === 'back' }" @click="previewSide = 'back'">
                背面 · 营养标
              </button>
            </div>
          </div>
          <div v-if="previewSide === 'front'" class="sc-poster">
            <img
              v-if="coverBlobUrl"
              :src="coverBlobUrl"
              class="sc-bg"
              :style="{ objectPosition: `50% ${form.photoPosY}%` }"
              alt="封面"
            />
            <div class="sc-grad" />

            <div class="sc-top">
              <span class="sc-pill">FAFOOD · {{ form.batchNo || form.cardCode }}</span>
              <span v-if="form.reheatBadge" class="sc-pill lime">{{ form.reheatBadge }}</span>
            </div>

            <div class="sc-bottom">
              <div class="sc-title-row">
                <div class="sc-title">{{ form.title || previewMetrics?.title }}</div>
                <div class="sc-kcal ck-num">{{ previewMetrics?.kcal || 0 }}<small>kcal</small></div>
              </div>
              <div v-if="form.flavorNote" class="sc-flavor">{{ form.flavorNote }}</div>
              <div class="sc-macros ck-num">
                蛋白 {{ Math.round(Number(previewMetrics?.proteinG || 0)) }}g ·
                碳水 {{ Math.round(Number(previewMetrics?.carbG || 0)) }}g ·
                脂肪 {{ Math.round(Number(previewMetrics?.fatG || 0)) }}g
              </div>

              <div class="sc-white">
                <div class="ck-row ck-between">
                  <strong class="sc-wk-title">这一盒的骨架比例</strong>
                  <span class="sc-wk-wt ck-num">熟重 {{ previewWeightG }}g</span>
                </div>
                <div v-if="previewComponents.length" class="sc-bar">
                  <div
                    v-for="(c, idx) in previewComponents"
                    :key="idx"
                    :style="{ width: Math.max(4, c.pct) + '%', background: roleColor(c.role) }"
                  />
                </div>
                <div v-for="(c, idx) in previewComponents" :key="idx" class="sc-comp-row">
                  <div class="sc-comp-left">
                    <span class="sc-dot" :style="{ background: roleColor(c.role) }" />
                    <span class="sc-cname">{{ c.name }}</span>
                    <span class="sc-crole">{{ c.roleLabel }}</span>
                  </div>
                  <div class="sc-comp-right ck-num">
                    <strong>{{ c.grams }}g</strong> <span>{{ c.pct }}%</span>
                  </div>
                </div>
                <div v-if="form.honestQuote" class="sc-honest">“{{ form.honestQuote }}”</div>
              </div>

              <div class="sc-foot">
                <span>{{ form.allergens ? '过敏原：' + form.allergens : '' }}</span>
                <span>meal by fa</span>
              </div>
            </div>
          </div>

          <!-- 背面 V1-B：FDA 粗框硬核营养标预览 -->
          <div v-else class="sc-facts">
            <div class="sf-top">
              <div class="ck-row ck-between sf-meta">
                <span>FAFOOD LAB</span>
                <span class="ck-num">{{ form.batchNo || form.cardCode }} · {{ previewMetrics?.cookDate }}</span>
              </div>
              <div class="sf-h1">NUTRITION FACTS</div>
              <div class="sf-dish">{{ form.title || previewMetrics?.title }}</div>
              <div class="ck-row ck-between sf-wt">
                <span>1 盒实测出品净重</span>
                <strong class="ck-num">{{ previewWeightG }}g</strong>
              </div>
            </div>

            <div class="ck-row ck-between sf-cal-row">
              <div>
                <div class="sf-cal-sub">本盒总热量</div>
                <div class="sf-cal-label">Calories</div>
              </div>
              <div class="sf-cal-num ck-num">{{ previewMetrics?.kcal || 0 }}</div>
            </div>

            <div class="sf-macros">
              <div class="ck-row ck-between sf-m-head">
                <span>核心营养素 / MACROS</span>
                <span>热量占比 %</span>
              </div>
              <div class="ck-row ck-between sf-m-row">
                <strong>Protein 蛋白</strong>
                <span class="ck-num"><strong>{{ Math.round(Number(previewMetrics?.proteinG || 0)) }}g</strong> <small>{{ previewMacroPct.p }}%</small></span>
              </div>
              <div class="ck-row ck-between sf-m-row">
                <strong>Carbs 碳水</strong>
                <span class="ck-num"><strong>{{ Math.round(Number(previewMetrics?.carbG || 0)) }}g</strong> <small>{{ previewMacroPct.c }}%</small></span>
              </div>
              <div class="ck-row ck-between sf-m-row last">
                <strong>Total Fat 脂肪</strong>
                <span class="ck-num"><strong>{{ Math.round(Number(previewMetrics?.fatG || 0)) }}g</strong> <small>{{ previewMacroPct.f }}%</small></span>
              </div>
            </div>

            <div class="sf-skel">
              <div class="sf-skel-head">DISH SKELETON · 成品组件配比</div>
              <div v-for="(c, idx) in previewComponents" :key="idx" class="ck-row ck-between sf-skel-row">
                <div class="ck-row" style="gap: 6px; min-width: 0;">
                  <span class="sf-sq" :style="{ background: roleColor(c.role) }" />
                  <strong>{{ c.roleLabel }}</strong>
                  <span class="sc-cname">{{ c.name }}</span>
                </div>
                <span class="ck-num"><strong>{{ c.grams }}g</strong> <small>({{ c.pct }}%)</small></span>
              </div>
            </div>

            <div class="sf-dark">
              <div class="ck-row ck-between">
                <span class="sf-reheat-k">REHEAT & STORAGE</span>
                <strong class="ck-num">{{ form.reheatBadge }}</strong>
              </div>
              <div class="sf-reheat-v">
                {{ form.reheatDetail || form.flavorNote || form.reheatBadge || '请按餐盒标签复热食用' }}
              </div>
              <div v-if="form.allergens" class="sf-allergens">过敏原：{{ form.allergens }}</div>
            </div>
          </div>
        </div>

        <!-- 小程序码与热敏贴纸区 -->
        <div class="ck-card" style="padding: 12px;">
          <div class="ck-row ck-between" style="flex-wrap: wrap;">
            <span class="ck-muted">
              {{ wxConfigured ? '已配微信密钥，发布后导出贴纸自动带码' : '当前未配微信密钥：可先载入本地 wxacode.png 或导留白码框' }}
            </span>
            <div class="ck-row">
              <select v-if="wxConfigured" v-model="wxacodeEnv" class="ck-select" style="width: auto; min-height: 36px; padding: 4px 10px;">
                <option value="release">正式版码</option>
                <option value="trial">体验版码</option>
              </select>
              <label class="ck-chip" style="cursor: pointer;">
                <input type="file" accept="image/*" hidden @change="onPickLocalQr" />
                {{ customQrUrl ? '已选本地码 ✓' : '选本地菊花码' }}
              </label>
            </div>
          </div>
          <div v-if="!wxConfigured && !customQrUrl" class="sc-cli ck-num">{{ cliHint }}</div>
        </div>

        <div class="ck-row">
          <button class="ck-btn soft" :disabled="!previewMetrics" @click="exportThermalSticker">
            导出 60×40mm 贴纸
          </button>
          <button class="ck-btn ck-grow" :disabled="publishing || !canPublish" @click="publishCard">
            {{ publishing ? '发布中…' : hasPublished ? '更新已发布餐卡' : '保存并发布餐卡' }}
          </button>
        </div>
      </template>
    </div>
  </div>
</template>

<style scoped>
.sc-sheet {
  gap: 10px;
}
.sc-grid2 {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}
.sc-photo-strip {
  display: flex;
  gap: 8px;
  overflow-x: auto;
  padding: 2px 0;
}
.sc-photo-item {
  width: 68px;
  height: 68px;
  flex-shrink: 0;
  border-radius: 12px;
  border: 2px solid transparent;
  padding: 0;
  background: var(--ck-surface);
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 12px;
}
.sc-photo-item.on {
  border-color: var(--ck-forest);
}
.sc-photo-item.add {
  border: 1.5px dashed #b9c5b4;
  color: var(--ck-forest);
  font-weight: 600;
}
.sc-photo-item.none {
  border: 1px solid var(--ck-line);
  color: var(--ck-muted);
}

.sc-preview-wrap {
  width: 100%;
}
.sc-poster {
  position: relative;
  width: 100%;
  max-width: 340px;
  margin: 0 auto;
  aspect-ratio: 3 / 4;
  border-radius: 20px;
  overflow: hidden;
  background: linear-gradient(155deg, #104519 0%, #032c0a 65%, #021d06 100%);
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  padding: 14px;
  color: #f4f1e9;
}
.sc-bg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.sc-grad {
  position: absolute;
  inset: 0;
  background: linear-gradient(
    180deg,
    rgba(3, 44, 10, 0.5) 0%,
    rgba(3, 44, 10, 0.04) 24%,
    rgba(3, 44, 10, 0.25) 44%,
    rgba(3, 44, 10, 0.88) 64%,
    rgba(3, 44, 10, 0.97) 100%
  );
}
.sc-top,
.sc-bottom {
  position: relative;
  z-index: 2;
}
.sc-top {
  display: flex;
  justify-content: space-between;
  gap: 8px;
}
.sc-pill {
  background: rgba(3, 44, 10, 0.72);
  color: #f4f1e9;
  font-size: 11px;
  font-weight: 700;
  padding: 4px 10px;
  border-radius: 999px;
}
.sc-pill.lime {
  color: #9ee83b;
}
.sc-bottom {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.sc-title-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
}
.sc-title {
  font-size: 20px;
  font-weight: 800;
  line-height: 1.2;
}
.sc-kcal {
  font-size: 28px;
  font-weight: 900;
  color: #73c308;
  line-height: 1;
  white-space: nowrap;
}
.sc-kcal small {
  font-size: 11px;
  color: rgba(244, 241, 233, 0.82);
  margin-left: 2px;
}
.sc-flavor {
  border-left: 3px solid #73c308;
  padding-left: 8px;
  font-size: 12px;
  line-height: 1.45;
  color: rgba(244, 241, 233, 0.94);
}
.sc-macros {
  font-size: 12px;
  color: rgba(244, 241, 233, 0.88);
}
.sc-white {
  background: rgba(255, 255, 255, 0.94);
  color: #032c0a;
  border-radius: 14px;
  padding: 10px 12px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.sc-wk-title {
  font-size: 12px;
}
.sc-wk-wt {
  font-size: 12px;
  color: #556a5e;
}
.sc-bar {
  height: 8px;
  border-radius: 999px;
  overflow: hidden;
  display: flex;
  gap: 2px;
}
.sc-comp-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 12px;
}
.sc-comp-left {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}
.sc-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  flex-shrink: 0;
}
.sc-cname {
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.sc-crole {
  background: #eef3ee;
  color: #556a5e;
  font-size: 11px;
  padding: 1px 6px;
  border-radius: 4px;
  flex-shrink: 0;
}
.sc-comp-right {
  white-space: nowrap;
}
.sc-comp-right span {
  color: #556a5e;
  margin-left: 4px;
}
.sc-honest {
  margin-top: 2px;
  padding-top: 6px;
  border-top: 1px dashed #d5ddd2;
  font-size: 12px;
  line-height: 1.45;
  color: #1c3b2e;
  font-weight: 500;
}
.sc-foot {
  display: flex;
  justify-content: space-between;
  font-size: 11px;
  color: rgba(244, 241, 233, 0.72);
}
.sc-cli {
  margin-top: 8px;
  font-family: ui-monospace, Menlo, monospace;
  font-size: 11px;
  background: #eef3ee;
  padding: 6px 8px;
  border-radius: 8px;
  word-break: break-all;
}
.sc-side-tabs {
  display: flex;
  background: var(--ck-track);
  border-radius: 999px;
  padding: 3px;
  gap: 2px;
}
.sc-side-btn {
  border: none;
  background: transparent;
  padding: 4px 10px;
  border-radius: 999px;
  font-size: 12px;
  color: var(--ck-muted);
}
.sc-side-btn.on {
  background: var(--ck-forest);
  color: #fff !important;
  font-weight: 600;
}
.sc-facts {
  width: 100%;
  max-width: 340px;
  margin: 0 auto;
  background: #faf8f2;
  color: #032c0a;
  border: 3px solid #032c0a;
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.sf-top {
  border-bottom: 6px solid #032c0a;
  padding-bottom: 6px;
}
.sf-meta {
  font-size: 11px;
  color: #556a5e;
  font-family: ui-monospace, Menlo, monospace;
}
.sf-h1 {
  font-size: 20px;
  font-weight: 900;
  letter-spacing: -0.3px;
}
.sf-dish {
  font-size: 15px;
  font-weight: 800;
  margin-top: 2px;
}
.sf-wt {
  font-size: 12px;
  color: #556a5e;
  margin-top: 2px;
}
.sf-cal-row {
  border-bottom: 5px solid #032c0a;
  padding-bottom: 6px;
}
.sf-cal-sub {
  font-size: 11px;
  color: #556a5e;
  font-weight: 700;
}
.sf-cal-label {
  font-size: 16px;
  font-weight: 900;
}
.sf-cal-num {
  font-size: 36px;
  font-weight: 900;
  line-height: 1;
}
.sf-macros {
  border-bottom: 5px solid #032c0a;
  padding-bottom: 4px;
}
.sf-m-head {
  font-size: 11px;
  font-weight: 700;
  color: #556a5e;
  border-bottom: 1px solid #032c0a;
  padding-bottom: 4px;
}
.sf-m-row {
  font-size: 13px;
  padding: 5px 0;
  border-bottom: 1px solid #d8ddd2;
}
.sf-m-row.last {
  border-bottom: none;
}
.sf-m-row small,
.sf-skel-row small {
  color: #556a5e;
}
.sf-skel-head {
  font-size: 11px;
  font-weight: 900;
  margin-bottom: 2px;
}
.sf-skel-row {
  font-size: 12px;
  padding: 4px 0;
  border-bottom: 1px solid #d8ddd2;
}
.sf-sq {
  width: 9px;
  height: 9px;
  flex-shrink: 0;
}
.sf-dark {
  background: #032c0a;
  color: #f4f1e9;
  padding: 10px;
  font-size: 12px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.sf-reheat-k {
  color: #73c308;
  font-weight: 800;
  font-size: 11px;
}
.sf-reheat-v {
  line-height: 1.45;
  opacity: 0.92;
}
.sf-allergens {
  padding-top: 4px;
  border-top: 1px solid rgba(244, 241, 233, 0.2);
  font-size: 11px;
  opacity: 0.78;
}
</style>
