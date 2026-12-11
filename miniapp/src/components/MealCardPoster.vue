<script setup lang="ts">
import { computed, getCurrentInstance } from 'vue'

export interface CardComponentLine {
  role: string
  roleLabel: string
  name: string
  grams: number
  pct: number
}

export interface ShareCardData {
  cardCode: string
  batchNo?: string
  cookDate?: string
  title: string
  photoPosY?: number
  weightG: number
  kcal: number
  proteinG: number | string
  carbG: number | string
  fatG: number | string
  components: CardComponentLine[]
  reheatBadge?: string
  reheatDetail?: string
  flavorNote?: string
  honestQuote?: string
  allergens?: string
  sceneTag?: string
  hasPhoto?: boolean
  coverPhotoDataUrl?: string | null
}

const props = withDefaults(defineProps<{
  card: ShareCardData
  selectable?: boolean
  selected?: boolean
}>(), {
  selectable: false,
  selected: false
})

const emit = defineEmits<{
  (e: 'toggle-select', code: string): void
}>()

const instance = getCurrentInstance()

const ROLE_COLORS: Record<string, string> = {
  PROTEIN: '#032C0A',
  STAPLE: '#C59B48',
  VEGETABLE: '#73C308',
  SAUCE: '#556A5E',
  FAT: '#6D8074',
  OTHER: '#7B8C81'
}

function roleColor(role?: string) {
  return ROLE_COLORS[role || 'OTHER'] || '#556A5E'
}

function fmt(val: number | string | undefined) {
  const n = Number(val || 0)
  return Number.isInteger(n) ? String(n) : n.toFixed(1)
}

function getDisplayComponents(comps: CardComponentLine[]): CardComponentLine[] {
  if (!Array.isArray(comps) || comps.length <= 6) return comps || []
  const head = comps.slice(0, 5)
  const rest = comps.slice(5)
  const restGrams = rest.reduce((s, c) => s + Number(c.grams || 0), 0)
  const restPct = Math.max(1, rest.reduce((s, c) => s + Number(c.pct || 0), 0))
  return [
    ...head,
    { role: 'OTHER', roleLabel: '配料', name: '其余配料', grams: restGrams, pct: restPct }
  ]
}

const displayComponents = computed(() =>
  getDisplayComponents(Array.isArray(props.card?.components) ? props.card.components : [])
)

const posY = computed(() => {
  const n = Number(props.card?.photoPosY ?? 35)
  return Number.isFinite(n) ? Math.max(0, Math.min(100, n)) : 35
})

function onTopBadgeTap() {
  if (props.selectable) {
    emit('toggle-select', props.card.cardCode)
  }
}

function roundRectPath(ctx: any, x: number, y: number, w: number, h: number, r: number) {
  const radius = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + radius, y)
  ctx.arcTo(x + w, y, x + w, y + h, radius)
  ctx.arcTo(x + w, y + h, x, y + h, radius)
  ctx.arcTo(x, y + h, x, y, radius)
  ctx.arcTo(x, y, x + w, y, radius)
  ctx.closePath()
}

function wrapLines(ctx: any, text: string, maxW: number, maxLines: number): string[] {
  if (!text) return []
  const out: string[] = []
  let line = ''
  for (let i = 0; i < text.length; i++) {
    const test = line + text[i]
    if (ctx.measureText(test).width > maxW && line.length > 0) {
      out.push(line)
      line = text[i]
      if (out.length >= maxLines - 1) {
        let rest = text.slice(i)
        while (rest.length > 1 && ctx.measureText(rest + '…').width > maxW) {
          rest = rest.slice(0, -1)
        }
        out.push(rest.length < text.slice(i).length ? rest + '…' : rest)
        return out
      }
    } else {
      line = test
    }
  }
  if (line) out.push(line)
  return out
}

function truncateFit(ctx: any, text: string, maxW: number): string {
  if (!text || ctx.measureText(text).width <= maxW) return text
  let out = text
  while (out.length > 1 && ctx.measureText(out + '…').width > maxW) {
    out = out.slice(0, -1)
  }
  return out + '…'
}

function drawPosterCanvas(ctx: any, bgImg: any, card: ShareCardData) {
  const W = 900
  const H = 1200

  // 1. 背景：餐食实拍图或质感墨绿渐变
  if (bgImg && bgImg.width && bgImg.height) {
    const scale = Math.max(W / bgImg.width, H / bgImg.height)
    const dw = bgImg.width * scale
    const dh = bgImg.height * scale
    const dx = (W - dw) / 2
    const dy = (H - dh) * (posY.value / 100)
    ctx.drawImage(bgImg, dx, dy, dw, dh)
  } else {
    const fallbackBg = ctx.createLinearGradient(0, 0, W, H)
    fallbackBg.addColorStop(0, '#104519')
    fallbackBg.addColorStop(0.6, '#032C0A')
    fallbackBg.addColorStop(1, '#021D06')
    ctx.fillStyle = fallbackBg
    ctx.fillRect(0, 0, W, H)
  }

  // 2. 下移型墨绿暗房渐变（上半 ~53% 纯净露出食物，不压暗餐盘核心）
  const grad = ctx.createLinearGradient(0, 0, 0, H)
  grad.addColorStop(0, 'rgba(3, 44, 10, 0.34)')
  grad.addColorStop(0.14, 'rgba(3, 44, 10, 0)')
  grad.addColorStop(0.44, 'rgba(3, 44, 10, 0)')
  grad.addColorStop(0.62, 'rgba(3, 44, 10, 0.80)')
  grad.addColorStop(1, 'rgba(3, 44, 10, 0.96)')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, W, H)

  // 3. 顶栏紧凑角标
  const topLabel = `FAFOOD · ${card.batchNo || card.cardCode || ''}`.trim()
  ctx.font = 'bold 20px sans-serif'
  const topW = Math.min(440, ctx.measureText(topLabel).width + 32)
  ctx.fillStyle = 'rgba(3, 44, 10, 0.68)'
  roundRectPath(ctx, 36, 36, topW, 40, 20)
  ctx.fill()
  ctx.fillStyle = '#F4F1E9'
  ctx.fillText(topLabel, 52, 63)

  const rightTag = (card.reheatBadge || card.cookDate || '').trim()
  if (rightTag) {
    const rw = Math.min(360, ctx.measureText(rightTag).width + 32)
    ctx.fillStyle = 'rgba(3, 44, 10, 0.68)'
    roundRectPath(ctx, W - 36 - rw, 36, rw, 40, 20)
    ctx.fill()
    ctx.fillStyle = '#9EE83B'
    ctx.fillText(rightTag, W - 36 - rw + 16, 63, rw - 32)
  }

  // 4. 自底向上计算 2×2 白卡位置（保留食材名+克数，腾出上半大片食物视觉区）
  const comps = getDisplayComponents(Array.isArray(card.components) ? card.components : [])
  const gridRows = Math.ceil(comps.length / 2)
  const rowStep = 44
  const gridPadTop = comps.length ? 10 : 0
  ctx.font = '23px sans-serif'
  const honestLines = card.honestQuote ? wrapLines(ctx, `“${card.honestQuote}”`, W - 140, 2) : []
  const honestH = honestLines.length ? 22 + honestLines.length * 32 : 0
  const whiteH = 92 + gridPadTop + gridRows * rowStep + honestH
  const whiteX = 34
  const whiteW = W - 68
  const whiteY = H - 56 - whiteH

  ctx.font = '24px sans-serif'
  const flavorLines = card.flavorNote ? wrapLines(ctx, card.flavorNote, W - 108, 2) : []
  const flavorGap = flavorLines.length ? 16 : 0
  const flavorTotalH = flavorLines.length * 32
  const flavorFirstBaselineY = whiteY - flavorGap - Math.max(0, flavorLines.length - 1) * 32
  const titleY = flavorLines.length ? flavorFirstBaselineY - 40 : whiteY - 22

  // 菜名 + 热量 kcal
  ctx.save()
  ctx.shadowColor = 'rgba(0, 0, 0, 0.32)'
  ctx.shadowBlur = 14
  ctx.fillStyle = '#FFFFFF'
  ctx.font = 'bold 48px sans-serif'
  ctx.fillText(card.title || '今日出品', 36, titleY, W - 270)

  ctx.font = 'bold 70px sans-serif'
  const kcalStr = String(card.kcal || 0)
  const kcalW = ctx.measureText(kcalStr).width
  ctx.fillStyle = '#73C308'
  ctx.fillText(kcalStr, W - 100 - kcalW, titleY + 3)
  ctx.restore()
  ctx.fillStyle = 'rgba(244, 241, 233, 0.88)'
  ctx.font = 'bold 24px sans-serif'
  ctx.fillText('kcal', W - 92, titleY + 3)

  // 主厨风味批注（紧贴菜名正下方）
  if (flavorLines.length) {
    ctx.fillStyle = '#73C308'
    ctx.fillRect(36, flavorFirstBaselineY - 22, 6, flavorTotalH - 4)
    ctx.fillStyle = 'rgba(244, 241, 233, 0.95)'
    ctx.font = '24px sans-serif'
    flavorLines.forEach((ln, idx) => {
      ctx.fillText(ln, 54, flavorFirstBaselineY + idx * 32)
    })
  }

  // 5. 94% 磨砂白底骨架卡（P/C/F 并入顶行 + 四色比例条 + 2×2 双列食材克数 + 反焦虑实话）
  ctx.fillStyle = 'rgba(255, 255, 255, 0.94)'
  roundRectPath(ctx, whiteX, whiteY, whiteW, whiteH, 28)
  ctx.fill()

  const padX = 30
  ctx.fillStyle = '#032C0A'
  ctx.font = 'bold 24px sans-serif'
  ctx.fillText(
    `蛋白 ${fmt(card.proteinG)}g · 碳水 ${fmt(card.carbG)}g · 脂肪 ${fmt(card.fatG)}g`,
    whiteX + padX,
    whiteY + 42
  )

  ctx.fillStyle = '#556A5E'
  ctx.font = '22px sans-serif'
  const wtStr = `熟重 ${card.weightG || 0}g`
  ctx.fillText(wtStr, whiteX + whiteW - padX - ctx.measureText(wtStr).width, whiteY + 42)

  // 四色分段比例条
  const barX = whiteX + padX
  const barY = whiteY + 62
  const barW = whiteW - padX * 2
  const totalG = Math.max(1, card.weightG || comps.reduce((s, c) => s + c.grams, 0))
  let curX = barX
  comps.forEach((comp, idx) => {
    const gap = idx < comps.length - 1 ? 4 : 0
    const segW = Math.max(14, (comp.grams / totalG) * barW - gap)
    ctx.fillStyle = roleColor(comp.role)
    roundRectPath(ctx, curX, barY, segW, 14, 7)
    ctx.fill()
    curX += segW + gap
  })

  // 2×2 双列食材与克数
  const colGap = 28
  const colW = (whiteW - padX * 2 - colGap) / 2
  comps.forEach((comp, idx) => {
    const col = idx % 2
    const row = Math.floor(idx / 2)
    const cx = whiteX + padX + col * (colW + colGap)
    const cy = whiteY + 114 + row * rowStep

    ctx.fillStyle = roleColor(comp.role)
    ctx.beginPath()
    ctx.arc(cx + 7, cy - 8, 7, 0, Math.PI * 2)
    ctx.fill()

    const gStr = `${comp.grams}g`
    ctx.font = 'bold 23px sans-serif'
    const gw = ctx.measureText(gStr).width
    ctx.fillStyle = '#032C0A'
    ctx.fillText(gStr, cx + colW - gw, cy)

    ctx.font = '600 22px sans-serif'
    const maxNameW = Math.max(60, colW - 24 - gw - 10)
    const nameStr = truncateFit(ctx, comp.name, maxNameW)
    ctx.fillStyle = '#032C0A'
    ctx.fillText(nameStr, cx + 22, cy)
  })

  // 反焦虑实话（虚线下方，紧邻骨架）
  if (honestLines.length) {
    const dashY = whiteY + 92 + gridPadTop + gridRows * rowStep - 6
    ctx.save()
    ctx.strokeStyle = '#D5DDD2'
    ctx.lineWidth = 2
    ctx.setLineDash([8, 6])
    ctx.beginPath()
    ctx.moveTo(whiteX + padX, dashY)
    ctx.lineTo(whiteX + whiteW - padX, dashY)
    ctx.stroke()
    ctx.restore()

    ctx.fillStyle = '#1C3B2E'
    ctx.font = '23px sans-serif'
    honestLines.forEach((ln, idx) => {
      ctx.fillText(ln, whiteX + padX, dashY + 32 + idx * 32)
    })
  }

  // 6. 卡底极简落款（过敏原归背面营养标）
  ctx.fillStyle = 'rgba(244, 241, 233, 0.74)'
  ctx.font = '21px ui-monospace, Menlo, monospace'
  const sign = '发福 fafood · meal by fa'
  ctx.fillText(sign, W - 36 - ctx.measureText(sign).width, H - 22)
}

async function exportPoster(): Promise<void> {
  const card = props.card
  // #ifdef MP-WEIXIN
  const w: any = (globalThis as any).wx
  let tempImgPath = ''
  try {
    const nodeRes: any = await new Promise((resolve) => {
      w.createSelectorQuery()
        .in(instance?.proxy)
        .select('#posterCanvas')
        .fields({ node: true, size: true })
        .exec((res: any) => resolve(res?.[0]))
    })
    if (!nodeRes || !nodeRes.node) {
      throw new Error('画布初始化失败')
    }
    const canvas = nodeRes.node
    canvas.width = 900
    canvas.height = 1200
    const ctx = canvas.getContext('2d')

    let bgImg: any = null
    if (card.coverPhotoDataUrl && card.coverPhotoDataUrl.startsWith('data:image/')) {
      const idx = card.coverPhotoDataUrl.indexOf(',')
      if (idx > 0) {
        const b64 = card.coverPhotoDataUrl.slice(idx + 1)
        const fs = w.getFileSystemManager()
        tempImgPath = `${w.env.USER_DATA_PATH}/fafood_cover_${Date.now()}.jpg`
        await new Promise((resolve, reject) => {
          fs.writeFile({
            filePath: tempImgPath,
            data: b64,
            encoding: 'base64',
            success: resolve,
            fail: reject
          })
        })
        bgImg = canvas.createImage()
        await new Promise((resolve, reject) => {
          bgImg.onload = resolve
          bgImg.onerror = reject
          bgImg.src = tempImgPath
        })
      }
    }

    drawPosterCanvas(ctx, bgImg, card)
    const exportRes: any = await new Promise((resolve, reject) => {
      w.canvasToTempFilePath({
        canvas,
        destWidth: 900,
        destHeight: 1200,
        fileType: 'png',
        success: resolve,
        fail: reject
      })
    })
    await new Promise((resolve, reject) => {
      w.saveImageToPhotosAlbum({
        filePath: exportRes.tempFilePath,
        success: resolve,
        fail: reject
      })
    })
    uni.showToast({ title: '已保存到手机相册', icon: 'success' })
  } catch (err: any) {
    const msg = String(err?.errMsg || err?.message || '')
    if (msg.includes('auth deny') || msg.includes('authorize')) {
      uni.showModal({
        title: '需要相册权限',
        content: '请在右上角「设置」中开启「添加到相册」权限后重试',
        confirmText: '去设置',
        success: (r: any) => { if (r.confirm) w.openSetting() }
      })
    } else {
      uni.showToast({ title: msg || '保存失败', icon: 'none' })
    }
  } finally {
    if (tempImgPath) {
      try { w.getFileSystemManager().unlinkSync(tempImgPath) } catch { /* 忽略清理错误 */ }
    }
  }
  return
  // #endif

  // #ifdef H5
  const canvas = document.createElement('canvas')
  canvas.width = 900
  canvas.height = 1200
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  let bgImg: HTMLImageElement | null = null
  if (card.coverPhotoDataUrl) {
    bgImg = await new Promise<HTMLImageElement | null>((resolve) => {
      const img = new Image()
      img.onload = () => resolve(img)
      img.onerror = () => resolve(null)
      img.src = card.coverPhotoDataUrl as string
    })
  }
  drawPosterCanvas(ctx, bgImg, card)
  const link = document.createElement('a')
  link.download = `fafood_card_${card.cardCode || 'share'}.png`
  link.href = canvas.toDataURL('image/png')
  link.click()
  uni.showToast({ title: '餐卡已导出', icon: 'success' })
  // #endif
}

defineExpose({ exportPoster })
</script>

<template>
  <view class="poster-wrap">
    <view class="poster">
      <!-- 100% 满幅食物实拍背景（用 backgroundPosition 保证小程序与导出画布 posY 一致） -->
      <view
        v-if="card.coverPhotoDataUrl"
        class="bg-photo"
        :style="{
          backgroundImage: 'url(' + card.coverPhotoDataUrl + ')',
          backgroundPosition: '50% ' + posY + '%'
        }"
      />
      <view class="bg-grad" />

      <!-- 顶栏紧凑角标 -->
      <view class="top-row">
        <view class="pill">FAFOOD · {{ card.batchNo || card.cardCode }}</view>
        <view
          class="pill"
          :class="{ lime: !selectable, select: selectable, selected: selectable && selected }"
          @click="onTopBadgeTap"
        >
          <text v-if="selectable">{{ selected ? '✓ 已选' : '＋ 点选' }}</text>
          <text v-else-if="card.reheatBadge">{{ card.reheatBadge }}</text>
          <text v-else>{{ card.cookDate }}</text>
        </view>
      </view>

      <!-- 下半区：菜名+风味批注 -> 磨砂白卡 (P/C/F + 2×2 双列骨架 + 反焦虑实话) -> 极简落款 -->
      <view class="bottom-area">
        <view class="title-row">
          <text class="dish-title">{{ card.title }}</text>
          <view class="kcal-wrap">
            <text class="kcal-num">{{ card.kcal }}</text>
            <text class="kcal-unit">kcal</text>
          </view>
        </view>

        <!-- 主厨风味批注：紧贴菜名正下方 -->
        <view v-if="card.flavorNote" class="flavor-note">
          <text>{{ card.flavorNote }}</text>
        </view>

        <!-- 94% 磨砂白底：Macro 顶行 + 四色条 + 2×2 双列食材克数 + 反焦虑实话 -->
        <view class="white-card">
          <view class="wc-head">
            <text class="wc-macros">蛋白 {{ fmt(card.proteinG) }}g · 碳水 {{ fmt(card.carbG) }}g · 脂肪 {{ fmt(card.fatG) }}g</text>
            <text class="wc-wt">熟重 {{ card.weightG }}g</text>
          </view>

          <view v-if="displayComponents.length" class="seg-bar">
            <view
              v-for="(c, idx) in displayComponents"
              :key="idx"
              class="seg-item"
              :style="{ width: Math.max(4, c.pct) + '%', background: roleColor(c.role) }"
            />
          </view>

          <view v-if="displayComponents.length" class="comp-grid">
            <view v-for="(c, idx) in displayComponents" :key="idx" class="comp-cell">
              <view class="comp-left">
                <view class="comp-dot" :style="{ background: roleColor(c.role) }" />
                <text class="comp-name">{{ c.name }}</text>
              </view>
              <text class="comp-grams">{{ c.grams }}g</text>
            </view>
          </view>

          <!-- 反焦虑实话：紧贴骨架明细下方 -->
          <view v-if="card.honestQuote" class="honest-quote">
            <text>“{{ card.honestQuote }}”</text>
          </view>
        </view>

        <view class="card-foot">
          <text class="brand-sign">发福 fafood · meal by fa</text>
        </view>
      </view>
    </view>

    <!-- #ifdef MP-WEIXIN -->
    <canvas id="posterCanvas" canvas-id="posterCanvas" type="2d" class="hidden-canvas" />
    <!-- #endif -->
  </view>
</template>

<style scoped>
.poster-wrap {
  width: 100%;
}

.poster {
  position: relative;
  width: 100%;
  box-sizing: border-box;
  aspect-ratio: 3 / 4;
  border-radius: 22px;
  overflow: hidden;
  background: linear-gradient(155deg, #104519 0%, #032C0A 65%, #021D06 100%);
  padding: 12px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  color: #F4F1E9;
  box-shadow: 0 18px 42px rgba(0, 0, 0, 0.32);
}

.bg-photo {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  background-size: cover;
  background-repeat: no-repeat;
}

.bg-grad {
  position: absolute;
  inset: 0;
  background: linear-gradient(
    180deg,
    rgba(3, 44, 10, 0.34) 0%,
    rgba(3, 44, 10, 0) 14%,
    rgba(3, 44, 10, 0) 44%,
    rgba(3, 44, 10, 0.80) 62%,
    rgba(3, 44, 10, 0.96) 100%
  );
}

.top-row,
.bottom-area {
  position: relative;
  z-index: 2;
}

.top-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.pill {
  background: rgba(3, 44, 10, 0.68);
  color: #F4F1E9;
  font-size: 11px;
  font-weight: 700;
  padding: 3px 9px;
  border-radius: 999px;
}

.pill.lime {
  color: #9EE83B;
}

.pill.select {
  border: 1px solid rgba(244, 241, 233, 0.45);
}

.pill.selected {
  background: #73C308;
  color: #032C0A;
  border-color: #73C308;
}

.bottom-area {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.title-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
}

.dish-title {
  font-size: 19px;
  font-weight: 800;
  line-height: 1.18;
  color: #FFFFFF;
  text-shadow: 0 2px 10px rgba(0, 0, 0, 0.32);
}

.kcal-wrap {
  display: flex;
  align-items: baseline;
  gap: 2px;
  flex-shrink: 0;
}

.kcal-num {
  font-size: 27px;
  font-weight: 900;
  line-height: 1;
  color: #73C308;
  font-variant-numeric: tabular-nums;
  text-shadow: 0 2px 10px rgba(0, 0, 0, 0.32);
}

.kcal-unit {
  font-size: 11px;
  color: rgba(244, 241, 233, 0.88);
}

.flavor-note {
  border-left: 3px solid #73C308;
  padding-left: 8px;
  font-size: 11.5px;
  line-height: 1.36;
  color: rgba(244, 241, 233, 0.95);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.white-card {
  background: rgba(255, 255, 255, 0.94);
  color: #032C0A;
  border-radius: 14px;
  padding: 9px 11px;
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.wc-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.wc-macros {
  font-size: 11.5px;
  font-weight: 800;
  color: #032C0A;
  font-variant-numeric: tabular-nums;
}

.wc-wt {
  font-size: 10.5px;
  color: #556A5E;
  font-variant-numeric: tabular-nums;
  flex-shrink: 0;
}

.seg-bar {
  height: 7px;
  border-radius: 999px;
  overflow: hidden;
  display: flex;
  gap: 2px;
}

.seg-item {
  height: 100%;
}

.comp-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 4px 10px;
}

.comp-cell {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 4px;
  font-size: 11px;
  line-height: 1.25;
  min-width: 0;
}

.comp-left {
  display: flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
}

.comp-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  flex-shrink: 0;
}

.comp-name {
  font-weight: 600;
  color: #032C0A;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.comp-grams {
  font-weight: 700;
  color: #032C0A;
  flex-shrink: 0;
  font-variant-numeric: tabular-nums;
}

.honest-quote {
  margin-top: 1px;
  padding-top: 5px;
  border-top: 1px dashed #D5DDD2;
  font-size: 11px;
  line-height: 1.4;
  color: #1C3B2E;
  font-weight: 500;
}

.card-foot {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  font-size: 10px;
  line-height: 1.15;
  color: rgba(244, 241, 233, 0.74);
}

.brand-sign {
  font-family: ui-monospace, Menlo, monospace;
}

.hidden-canvas {
  position: fixed;
  left: -9999px;
  top: -9999px;
  width: 900px;
  height: 1200px;
  pointer-events: none;
}
</style>
