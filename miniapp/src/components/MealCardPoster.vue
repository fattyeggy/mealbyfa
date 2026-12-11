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

  // 2. O1 墨绿暗房渐变遮罩
  const grad = ctx.createLinearGradient(0, 0, 0, H)
  grad.addColorStop(0, 'rgba(3, 44, 10, 0.50)')
  grad.addColorStop(0.24, 'rgba(3, 44, 10, 0.04)')
  grad.addColorStop(0.42, 'rgba(3, 44, 10, 0.22)')
  grad.addColorStop(0.62, 'rgba(3, 44, 10, 0.88)')
  grad.addColorStop(1, 'rgba(3, 44, 10, 0.97)')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, W, H)

  // 3. 顶栏角标
  const topLabel = `FAFOOD · ${card.batchNo || card.cardCode || ''}`.trim()
  ctx.font = 'bold 22px sans-serif'
  const topW = Math.min(460, ctx.measureText(topLabel).width + 36)
  ctx.fillStyle = 'rgba(3, 44, 10, 0.72)'
  roundRectPath(ctx, 40, 40, topW, 46, 23)
  ctx.fill()
  ctx.fillStyle = '#F4F1E9'
  ctx.fillText(topLabel, 58, 70)

  const rightTag = (card.reheatBadge || card.cookDate || '').trim()
  if (rightTag) {
    const rw = Math.min(360, ctx.measureText(rightTag).width + 36)
    ctx.fillStyle = 'rgba(3, 44, 10, 0.72)'
    roundRectPath(ctx, W - 40 - rw, 40, rw, 46, 23)
    ctx.fill()
    ctx.fillStyle = '#9EE83B'
    ctx.fillText(rightTag, W - 40 - rw + 18, 70, rw - 36)
  }

  // 4. 自底向上计算白卡位置，保证风味批注贴近菜名、反焦虑实话贴近骨架
  const comps = Array.isArray(card.components) ? card.components : []
  ctx.font = '24px sans-serif'
  const honestLines = card.honestQuote ? wrapLines(ctx, `“${card.honestQuote}”`, W - 148, 2) : []
  const honestH = honestLines.length ? 26 + honestLines.length * 34 : 0
  const whiteH = 122 + comps.length * 56 + honestH
  const whiteX = 38
  const whiteW = W - 76
  const whiteY = H - 76 - whiteH

  ctx.font = '25px sans-serif'
  const flavorLines = card.flavorNote ? wrapLines(ctx, card.flavorNote, W - 116, 2) : []
  const flavorBlockH = flavorLines.length ? flavorLines.length * 34 + 14 : 0

  const macroY = whiteY - 22
  const flavorStartY = macroY - 34 - (flavorLines.length > 1 ? 34 : 0)
  const titleY = macroY - 40 - flavorBlockH

  // 菜名 + 热量 kcal
  ctx.fillStyle = '#FFFFFF'
  ctx.font = 'bold 48px sans-serif'
  ctx.fillText(card.title || '今日出品', 42, titleY, W - 280)

  ctx.font = 'bold 72px sans-serif'
  const kcalStr = String(card.kcal || 0)
  const kcalW = ctx.measureText(kcalStr).width
  ctx.fillStyle = '#73C308'
  ctx.fillText(kcalStr, W - 108 - kcalW, titleY + 4)
  ctx.fillStyle = 'rgba(244, 241, 233, 0.85)'
  ctx.font = 'bold 26px sans-serif'
  ctx.fillText('kcal', W - 98, titleY + 4)

  // 主厨风味批注（紧邻菜名正下方）
  if (flavorLines.length) {
    ctx.fillStyle = '#73C308'
    ctx.fillRect(42, flavorStartY - 22, 6, flavorLines.length * 34 - 4)
    ctx.fillStyle = 'rgba(244, 241, 233, 0.94)'
    ctx.font = '25px sans-serif'
    flavorLines.forEach((ln, idx) => {
      ctx.fillText(ln, 62, flavorStartY + idx * 34)
    })
  }

  // Macro 行
  ctx.fillStyle = 'rgba(244, 241, 233, 0.90)'
  ctx.font = 'bold 26px sans-serif'
  ctx.fillText(
    `蛋白 ${fmt(card.proteinG)}g · 碳水 ${fmt(card.carbG)}g · 脂肪 ${fmt(card.fatG)}g`,
    42,
    macroY
  )

  // 5. 94% 磨砂白底「这一盒的骨架比例」卡
  ctx.fillStyle = 'rgba(255, 255, 255, 0.94)'
  roundRectPath(ctx, whiteX, whiteY, whiteW, whiteH, 28)
  ctx.fill()

  const padX = 34
  ctx.fillStyle = '#032C0A'
  ctx.font = 'bold 26px sans-serif'
  ctx.fillText('这一盒的骨架比例', whiteX + padX, whiteY + 46)

  ctx.fillStyle = '#556A5E'
  ctx.font = '24px sans-serif'
  const wtStr = `熟重 ${card.weightG || 0}g`
  ctx.fillText(wtStr, whiteX + whiteW - padX - ctx.measureText(wtStr).width, whiteY + 46)

  // 四色分段比例条
  const barX = whiteX + padX
  const barY = whiteY + 68
  const barW = whiteW - padX * 2
  const totalG = Math.max(1, card.weightG || comps.reduce((s, c) => s + c.grams, 0))
  let curX = barX
  comps.forEach((comp, idx) => {
    const gap = idx < comps.length - 1 ? 4 : 0
    const segW = Math.max(18, (comp.grams / totalG) * barW - gap)
    ctx.fillStyle = roleColor(comp.role)
    roundRectPath(ctx, curX, barY, segW, 18, 9)
    ctx.fill()
    curX += segW + gap
  })

  // 组件行
  comps.forEach((comp, idx) => {
    const ry = whiteY + 128 + idx * 56
    ctx.fillStyle = roleColor(comp.role)
    ctx.beginPath()
    ctx.arc(whiteX + padX + 9, ry - 8, 8, 0, Math.PI * 2)
    ctx.fill()

    ctx.fillStyle = '#032C0A'
    ctx.font = 'bold 24px sans-serif'
    ctx.fillText(comp.name, whiteX + padX + 30, ry, 340)
    const nw = Math.min(340, ctx.measureText(comp.name).width)

    ctx.font = '20px sans-serif'
    const roleW = ctx.measureText(comp.roleLabel).width + 24
    ctx.fillStyle = '#EEF3EE'
    roundRectPath(ctx, whiteX + padX + 44 + nw, ry - 25, roleW, 32, 8)
    ctx.fill()
    ctx.fillStyle = '#556A5E'
    ctx.fillText(comp.roleLabel, whiteX + padX + 56 + nw, ry - 2)

    const pctStr = ` ${comp.pct}%`
    const gStr = `${comp.grams}g`
    ctx.font = '23px sans-serif'
    const pw = ctx.measureText(pctStr).width
    ctx.fillStyle = '#556A5E'
    ctx.fillText(pctStr, whiteX + whiteW - padX - pw, ry)
    ctx.fillStyle = '#032C0A'
    ctx.font = 'bold 25px sans-serif'
    ctx.fillText(gStr, whiteX + whiteW - padX - 4 - pw - ctx.measureText(gStr).width, ry)
  })

  // 反焦虑实话（同一白卡内虚线下方，紧邻骨架）
  if (honestLines.length) {
    const dashY = whiteY + 122 + comps.length * 56 - 10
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
    ctx.font = '24px sans-serif'
    honestLines.forEach((ln, idx) => {
      ctx.fillText(ln, whiteX + padX, dashY + 34 + idx * 34)
    })
  }

  // 6. 卡底极简落款（0 二维码）
  ctx.fillStyle = 'rgba(244, 241, 233, 0.72)'
  ctx.font = '22px sans-serif'
  if (card.allergens) {
    ctx.fillText(`过敏原：${card.allergens}`, 42, H - 30, W - 220)
  }
  const sign = 'meal by fa'
  ctx.fillText(sign, W - 42 - ctx.measureText(sign).width, H - 30)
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
      <!-- 100% 满幅食物实拍背景 -->
      <image
        v-if="card.coverPhotoDataUrl"
        :src="card.coverPhotoDataUrl"
        class="bg-photo"
        mode="aspectFill"
        :style="{ objectPosition: '50% ' + posY + '%' }"
      />
      <view class="bg-grad" />

      <!-- 顶栏角标 -->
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

      <!-- 下半区：菜名+风味批注 -> Macro -> 骨架白卡+反焦虑实话 -->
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

        <view class="macros-line">
          蛋白 {{ fmt(card.proteinG) }}g · 碳水 {{ fmt(card.carbG) }}g · 脂肪 {{ fmt(card.fatG) }}g
        </view>

        <!-- 94% 磨砂白底「这一盒的骨架比例」+ 反焦虑实话 -->
        <view class="white-card">
          <view class="wc-head">
            <text class="wc-title">这一盒的骨架比例</text>
            <text class="wc-wt">熟重 {{ card.weightG }}g</text>
          </view>

          <view v-if="card.components && card.components.length" class="seg-bar">
            <view
              v-for="(c, idx) in card.components"
              :key="idx"
              class="seg-item"
              :style="{ width: Math.max(4, c.pct) + '%', background: roleColor(c.role) }"
            />
          </view>

          <view class="comp-list">
            <view v-for="(c, idx) in card.components" :key="idx" class="comp-row">
              <view class="comp-left">
                <view class="comp-dot" :style="{ background: roleColor(c.role) }" />
                <text class="comp-name">{{ c.name }}</text>
                <text class="comp-role">{{ c.roleLabel }}</text>
              </view>
              <view class="comp-right">
                <text class="comp-grams">{{ c.grams }}g</text>
                <text class="comp-pct">{{ c.pct }}%</text>
              </view>
            </view>
          </view>

          <!-- 反焦虑实话：紧贴骨架明细下方 -->
          <view v-if="card.honestQuote" class="honest-quote">
            <text>“{{ card.honestQuote }}”</text>
          </view>
        </view>

        <view class="card-foot">
          <text>{{ card.allergens ? '过敏原：' + card.allergens : '' }}</text>
          <text class="brand-sign">meal by fa</text>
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
  padding: 16px;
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
}

.bg-grad {
  position: absolute;
  inset: 0;
  background: linear-gradient(
    180deg,
    rgba(3, 44, 10, 0.5) 0%,
    rgba(3, 44, 10, 0.04) 24%,
    rgba(3, 44, 10, 0.22) 42%,
    rgba(3, 44, 10, 0.88) 62%,
    rgba(3, 44, 10, 0.97) 100%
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
  background: rgba(3, 44, 10, 0.72);
  color: #F4F1E9;
  font-size: 12px;
  font-weight: 700;
  padding: 5px 11px;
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
  gap: 8px;
}

.title-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
}

.dish-title {
  font-size: 22px;
  font-weight: 800;
  line-height: 1.2;
  color: #FFFFFF;
}

.kcal-wrap {
  display: flex;
  align-items: baseline;
  gap: 3px;
  flex-shrink: 0;
}

.kcal-num {
  font-size: 30px;
  font-weight: 900;
  line-height: 1;
  color: #73C308;
  font-variant-numeric: tabular-nums;
}

.kcal-unit {
  font-size: 12px;
  color: rgba(244, 241, 233, 0.84);
}

.flavor-note {
  border-left: 3px solid #73C308;
  padding-left: 9px;
  font-size: 13px;
  line-height: 1.45;
  color: rgba(244, 241, 233, 0.94);
}

.macros-line {
  font-size: 13px;
  font-weight: 600;
  color: rgba(244, 241, 233, 0.9);
  font-variant-numeric: tabular-nums;
}

.white-card {
  background: rgba(255, 255, 255, 0.94);
  color: #032C0A;
  border-radius: 16px;
  padding: 12px 14px;
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.wc-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.wc-title {
  font-size: 13px;
  font-weight: 700;
  color: #032C0A;
}

.wc-wt {
  font-size: 12px;
  color: #556A5E;
  font-variant-numeric: tabular-nums;
}

.seg-bar {
  height: 9px;
  border-radius: 999px;
  overflow: hidden;
  display: flex;
  gap: 2px;
}

.seg-item {
  height: 100%;
}

.comp-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.comp-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 12px;
}

.comp-left {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.comp-dot {
  width: 9px;
  height: 9px;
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

.comp-role {
  background: #EEF3EE;
  color: #556A5E;
  font-size: 11px;
  padding: 1px 6px;
  border-radius: 5px;
  flex-shrink: 0;
}

.comp-right {
  flex-shrink: 0;
  margin-left: 8px;
  font-variant-numeric: tabular-nums;
}

.comp-grams {
  font-weight: 700;
  color: #032C0A;
}

.comp-pct {
  color: #556A5E;
  margin-left: 4px;
}

.honest-quote {
  margin-top: 2px;
  padding-top: 7px;
  border-top: 1px dashed #D5DDD2;
  font-size: 12px;
  line-height: 1.5;
  color: #1C3B2E;
  font-weight: 500;
}

.card-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 12px;
  color: rgba(244, 241, 233, 0.72);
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
