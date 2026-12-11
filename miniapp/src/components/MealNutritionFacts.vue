<script setup lang="ts">
import { computed, getCurrentInstance } from 'vue'
import type { ShareCardData } from './MealCardPoster.vue'

const props = defineProps<{
  card: ShareCardData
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

const macroPct = computed(() => {
  const c = props.card
  const pCal = Number(c?.proteinG || 0) * 4
  const cCal = Number(c?.carbG || 0) * 4
  const fCal = Number(c?.fatG || 0) * 9
  const total = Math.max(1, pCal + cCal + fCal)
  const p = Math.round((pCal / total) * 100)
  const carb = Math.round((cCal / total) * 100)
  const f = Math.max(0, 100 - p - carb)
  return { p, c: carb, f }
})

const reheatBody = computed(() =>
  props.card?.reheatDetail || props.card?.flavorNote || props.card?.reheatBadge || '请按餐盒提示复热食用'
)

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

function drawFactsCanvas(ctx: any, card: ShareCardData) {
  const W = 900
  const H = 1200

  // 1. 原浆纸外框背景
  ctx.fillStyle = '#F4F1E9'
  ctx.fillRect(0, 0, W, H)

  const boxX = 44
  const boxY = 44
  const boxW = W - 88
  const boxH = H - 88

  ctx.fillStyle = '#FAF8F2'
  ctx.fillRect(boxX, boxY, boxW, boxH)
  ctx.strokeStyle = '#032C0A'
  ctx.lineWidth = 6
  ctx.strokeRect(boxX, boxY, boxW, boxH)

  const pad = 38
  const inX = boxX + pad
  const inW = boxW - pad * 2

  // 2. 顶部：FAFOOD LAB + 批次日期 + NUTRITION FACTS + 菜名 + 净重
  ctx.fillStyle = '#556A5E'
  ctx.font = 'bold 22px ui-monospace, Menlo, monospace'
  ctx.fillText('FAFOOD LAB', inX, boxY + 52)
  const metaRight = `${card.batchNo || card.cardCode || ''} · ${card.cookDate || ''}`.trim()
  ctx.fillText(metaRight, inX + inW - ctx.measureText(metaRight).width, boxY + 52)

  ctx.fillStyle = '#032C0A'
  ctx.font = '900 54px sans-serif'
  ctx.fillText('NUTRITION FACTS', inX, boxY + 114)

  ctx.font = 'bold 34px sans-serif'
  ctx.fillText(card.title || '今日出品', inX, boxY + 162, inW)

  let y = boxY + 196
  if (card.flavorNote) {
    ctx.fillStyle = '#556A5E'
    ctx.font = '21px sans-serif'
    const fLines = wrapLines(ctx, card.flavorNote, inW, 2)
    fLines.forEach((ln) => {
      ctx.fillText(ln, inX, y)
      y += 28
    })
    y += 4
  }

  ctx.fillStyle = '#556A5E'
  ctx.font = '22px sans-serif'
  ctx.fillText('1 盒实测出品净重', inX, y + 6)
  ctx.fillStyle = '#032C0A'
  ctx.font = 'bold 24px sans-serif'
  const wtStr = `${card.weightG || 0}g`
  ctx.fillText(wtStr, inX + inW - ctx.measureText(wtStr).width, y + 6)

  y += 26
  ctx.fillStyle = '#032C0A'
  ctx.fillRect(inX, y, inW, 12)

  // 3. 热量大字
  y += 12
  ctx.fillStyle = '#556A5E'
  ctx.font = 'bold 22px sans-serif'
  ctx.fillText('本盒总热量', inX, y + 40)
  ctx.fillStyle = '#032C0A'
  ctx.font = '900 38px sans-serif'
  ctx.fillText('Calories', inX, y + 84)

  ctx.font = '900 94px sans-serif'
  const calStr = String(card.kcal || 0)
  ctx.fillText(calStr, inX + inW - ctx.measureText(calStr).width, y + 92)

  y += 112
  ctx.fillRect(inX, y, inW, 9)

  // 4. 核心营养素表格
  y += 9
  ctx.fillStyle = '#556A5E'
  ctx.font = 'bold 20px sans-serif'
  ctx.fillText('核心营养素 / MACROS', inX, y + 32)
  const pctHead = '热量占比 %'
  ctx.fillText(pctHead, inX + inW - ctx.measureText(pctHead).width, y + 32)
  y += 44
  ctx.fillStyle = '#032C0A'
  ctx.fillRect(inX, y, inW, 3)

  const pct = macroPct.value
  const macroRows = [
    { label: 'Protein 蛋白', g: `${fmt(card.proteinG)}g`, p: `${pct.p}%` },
    { label: 'Carbs 碳水', g: `${fmt(card.carbG)}g`, p: `${pct.c}%` },
    { label: 'Total Fat 脂肪', g: `${fmt(card.fatG)}g`, p: `${pct.f}%` }
  ]
  macroRows.forEach((row, idx) => {
    y += 46
    ctx.fillStyle = '#032C0A'
    ctx.font = 'bold 26px sans-serif'
    ctx.fillText(row.label, inX, y)

    ctx.font = '24px sans-serif'
    const pw = ctx.measureText(row.p).width
    ctx.fillStyle = '#556A5E'
    ctx.fillText(row.p, inX + inW - pw, y)

    ctx.fillStyle = '#032C0A'
    ctx.font = 'bold 26px sans-serif'
    ctx.fillText(row.g, inX + inW - pw - 16 - ctx.measureText(row.g).width, y)

    if (idx < macroRows.length - 1) {
      ctx.fillStyle = '#D8DDD2'
      ctx.fillRect(inX, y + 14, inW, 2)
    }
  })

  y += 20
  ctx.fillStyle = '#032C0A'
  ctx.fillRect(inX, y, inW, 9)

  // 5. DISH SKELETON · 成品组件配比
  y += 40
  ctx.fillStyle = '#032C0A'
  ctx.font = '900 22px sans-serif'
  ctx.fillText('DISH SKELETON · 成品组件配比', inX, y)
  y += 16

  const comps = Array.isArray(card.components) ? card.components : []
  comps.forEach((comp) => {
    y += 44
    ctx.fillStyle = roleColor(comp.role)
    ctx.fillRect(inX, y - 16, 18, 18)

    ctx.fillStyle = '#032C0A'
    ctx.font = 'bold 24px sans-serif'
    ctx.fillText(comp.roleLabel, inX + 28, y)
    const rw = ctx.measureText(comp.roleLabel).width
    ctx.font = '24px sans-serif'
    ctx.fillText(comp.name, inX + 42 + rw, y, 360)

    const pctStr = ` (${comp.pct}%)`
    const gStr = `${comp.grams}g`
    ctx.fillStyle = '#556A5E'
    ctx.font = '22px sans-serif'
    const pw = ctx.measureText(pctStr).width
    ctx.fillText(pctStr, inX + inW - pw, y)
    ctx.fillStyle = '#032C0A'
    ctx.font = 'bold 25px sans-serif'
    ctx.fillText(gStr, inX + inW - pw - ctx.measureText(gStr).width, y)

    ctx.fillStyle = '#D8DDD2'
    ctx.fillRect(inX, y + 12, inW, 2)
  })

  if (card.honestQuote) {
    y += 38
    ctx.fillStyle = '#556A5E'
    ctx.font = '22px sans-serif'
    const qLines = wrapLines(ctx, `“${card.honestQuote}”`, inW, 2)
    qLines.forEach((ln) => {
      ctx.fillText(ln, inX, y)
      y += 28
    })
  }

  // 6. 底部 #032C0A 反白区（复热与保存 + 过敏原）
  ctx.font = '23px sans-serif'
  const rLines = wrapLines(ctx, reheatBody.value, inW - 44, 2)
  const darkH = 128 + rLines.length * 32
  const darkY = boxY + boxH - pad - darkH

  ctx.fillStyle = '#032C0A'
  ctx.fillRect(inX, darkY, inW, darkH)

  ctx.fillStyle = '#73C308'
  ctx.font = 'bold 22px sans-serif'
  ctx.fillText('REHEAT & STORAGE', inX + 22, darkY + 38)
  if (card.reheatBadge) {
    ctx.fillStyle = '#F4F1E9'
    ctx.font = 'bold 22px sans-serif'
    ctx.fillText(card.reheatBadge, inX + inW - 22 - ctx.measureText(card.reheatBadge).width, darkY + 38)
  }

  ctx.fillStyle = '#F4F1E9'
  ctx.font = '23px sans-serif'
  rLines.forEach((ln, idx) => {
    ctx.fillText(ln, inX + 22, darkY + 76 + idx * 32)
  })

  const divY = darkY + darkH - 46
  ctx.fillStyle = 'rgba(244, 241, 233, 0.22)'
  ctx.fillRect(inX + 22, divY, inW - 44, 1)

  ctx.fillStyle = 'rgba(244, 241, 233, 0.78)'
  ctx.font = '20px sans-serif'
  const footLeft = card.allergens ? `过敏原：${card.allergens}` : '实测熟重营养折算'
  ctx.fillText(footLeft, inX + 22, darkY + darkH - 16, inW - 190)
  const sign = 'meal by fa'
  ctx.fillText(sign, inX + inW - 22 - ctx.measureText(sign).width, darkY + darkH - 16)
}

async function exportPoster(): Promise<void> {
  const card = props.card
  // #ifdef MP-WEIXIN
  const w: any = (globalThis as any).wx
  try {
    const nodeRes: any = await new Promise((resolve) => {
      w.createSelectorQuery()
        .in(instance?.proxy)
        .select('#factsCanvas')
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
    drawFactsCanvas(ctx, card)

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
    uni.showToast({ title: '背面营养标已存相册', icon: 'success' })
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
  }
  return
  // #endif

  // #ifdef H5
  const canvas = document.createElement('canvas')
  canvas.width = 900
  canvas.height = 1200
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  drawFactsCanvas(ctx, card)
  const link = document.createElement('a')
  link.download = `fafood_facts_${card.cardCode || 'back'}.png`
  link.href = canvas.toDataURL('image/png')
  link.click()
  uni.showToast({ title: '背面营养标已导出', icon: 'success' })
  // #endif
}

defineExpose({ exportPoster })
</script>

<template>
  <view class="facts-wrap">
    <view class="facts-box">
      <!-- 顶部重黑线标题区 -->
      <view class="top-block">
        <view class="lab-row">
          <text class="lab-tag">FAFOOD LAB</text>
          <text class="batch-meta">{{ card.batchNo || card.cardCode }} · {{ card.cookDate }}</text>
        </view>
        <view class="h1-facts">NUTRITION FACTS</view>
        <view class="dish-name">{{ card.title }}</view>
        <view v-if="card.flavorNote" class="dish-flavor">{{ card.flavorNote }}</view>
        <view class="serving-row">
          <text class="serving-k">1 盒实测出品净重</text>
          <text class="serving-v">{{ card.weightG }}g</text>
        </view>
      </view>

      <!-- 热量大字 -->
      <view class="cal-block">
        <view>
          <view class="cal-sub">本盒总热量</view>
          <view class="cal-en">Calories</view>
        </view>
        <text class="cal-num">{{ card.kcal }}</text>
      </view>

      <!-- 核心营养素与供能占比 -->
      <view class="macros-block">
        <view class="m-head">
          <text>核心营养素 / MACROS</text>
          <text>热量占比 %</text>
        </view>
        <view class="m-row">
          <text class="m-k">Protein 蛋白</text>
          <view class="m-v"><text class="m-g">{{ fmt(card.proteinG) }}g</text><text class="m-p">{{ macroPct.p }}%</text></view>
        </view>
        <view class="m-row">
          <text class="m-k">Carbs 碳水</text>
          <view class="m-v"><text class="m-g">{{ fmt(card.carbG) }}g</text><text class="m-p">{{ macroPct.c }}%</text></view>
        </view>
        <view class="m-row last">
          <text class="m-k">Total Fat 脂肪</text>
          <view class="m-v"><text class="m-g">{{ fmt(card.fatG) }}g</text><text class="m-p">{{ macroPct.f }}%</text></view>
        </view>
      </view>

      <!-- 成品组件骨架配比 -->
      <view class="skel-block">
        <view class="skel-head">DISH SKELETON · 成品组件配比</view>
        <view v-for="(c, idx) in card.components" :key="idx" class="skel-row">
          <view class="skel-left">
            <view class="sq" :style="{ background: roleColor(c.role) }" />
            <text class="s-role">{{ c.roleLabel }}</text>
            <text class="s-name">{{ c.name }}</text>
          </view>
          <view class="skel-right">
            <text class="s-g">{{ c.grams }}g</text>
            <text class="s-p">({{ c.pct }}%)</text>
          </view>
        </view>
        <view v-if="card.honestQuote" class="honest-line">“{{ card.honestQuote }}”</view>
      </view>

      <!-- 底部反白墨绿复热与保存区块 -->
      <view class="reheat-dark">
        <view class="rd-head">
          <text class="rd-k">REHEAT &amp; STORAGE</text>
          <text v-if="card.reheatBadge" class="rd-badge">{{ card.reheatBadge }}</text>
        </view>
        <view class="rd-body">{{ reheatBody }}</view>
        <view class="rd-foot">
          <text>{{ card.allergens ? '过敏原：' + card.allergens : '实测熟重营养折算' }}</text>
          <text class="rd-brand">meal by fa</text>
        </view>
      </view>
    </view>

    <!-- #ifdef MP-WEIXIN -->
    <canvas id="factsCanvas" canvas-id="factsCanvas" type="2d" class="hidden-canvas" />
    <!-- #endif -->
  </view>
</template>

<style scoped>
.facts-wrap {
  width: 100%;
}

.facts-box {
  width: 100%;
  box-sizing: border-box;
  background: #FAF8F2;
  color: #032C0A;
  border: 3px solid #032C0A;
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  box-shadow: 0 18px 42px rgba(0, 0, 0, 0.28);
}

.top-block {
  border-bottom: 8px solid #032C0A;
  padding-bottom: 8px;
}

.lab-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 12px;
  color: #556A5E;
  font-family: ui-monospace, Menlo, monospace;
}

.lab-tag {
  letter-spacing: 1px;
  font-weight: 700;
}

.batch-meta {
  font-variant-numeric: tabular-nums;
}

.h1-facts {
  font-size: 25px;
  font-weight: 900;
  letter-spacing: -0.4px;
  line-height: 1.15;
  margin-top: 2px;
}

.dish-name {
  font-size: 17px;
  font-weight: 800;
  margin-top: 4px;
}

.dish-flavor {
  font-size: 12px;
  color: #556A5E;
  margin-top: 3px;
  line-height: 1.45;
}

.serving-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 6px;
  font-size: 12px;
}

.serving-k {
  color: #556A5E;
}

.serving-v {
  font-weight: 800;
  font-variant-numeric: tabular-nums;
}

.cal-block {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  border-bottom: 6px solid #032C0A;
  padding-bottom: 8px;
}

.cal-sub {
  font-size: 12px;
  font-weight: 700;
  color: #556A5E;
}

.cal-en {
  font-size: 19px;
  font-weight: 900;
  line-height: 1.1;
}

.cal-num {
  font-size: 46px;
  font-weight: 900;
  line-height: 0.95;
  font-variant-numeric: tabular-nums;
}

.macros-block {
  border-bottom: 6px solid #032C0A;
  padding-bottom: 4px;
}

.m-head {
  display: flex;
  justify-content: space-between;
  font-size: 12px;
  font-weight: 700;
  color: #556A5E;
  border-bottom: 1.5px solid #032C0A;
  padding-bottom: 5px;
}

.m-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  padding: 7px 0;
  border-bottom: 1px solid #D8DDD2;
  font-size: 14px;
}

.m-row.last {
  border-bottom: none;
}

.m-k {
  font-weight: 700;
}

.m-v {
  font-variant-numeric: tabular-nums;
}

.m-g {
  font-weight: 800;
}

.m-p {
  font-size: 12px;
  color: #556A5E;
  margin-left: 8px;
}

.skel-block {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.skel-head {
  font-size: 12px;
  font-weight: 900;
  letter-spacing: 0.4px;
  margin-bottom: 2px;
}

.skel-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 6px 0;
  border-bottom: 1px solid #D8DDD2;
  font-size: 13px;
}

.skel-left {
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
}

.sq {
  width: 10px;
  height: 10px;
  flex-shrink: 0;
}

.s-role {
  font-weight: 800;
  flex-shrink: 0;
}

.s-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.skel-right {
  flex-shrink: 0;
  margin-left: 8px;
  font-variant-numeric: tabular-nums;
}

.s-g {
  font-weight: 800;
}

.s-p {
  font-size: 12px;
  color: #556A5E;
  margin-left: 3px;
}

.honest-line {
  margin-top: 4px;
  padding-top: 6px;
  border-top: 1px dashed #B9C4B4;
  font-size: 12px;
  color: #556A5E;
  line-height: 1.5;
}

.reheat-dark {
  background: #032C0A;
  color: #F4F1E9;
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.rd-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.rd-k {
  color: #73C308;
  font-size: 12px;
  font-weight: 800;
  letter-spacing: 0.4px;
}

.rd-badge {
  font-size: 12px;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
}

.rd-body {
  font-size: 12px;
  line-height: 1.55;
  opacity: 0.94;
}

.rd-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-top: 6px;
  border-top: 1px solid rgba(244, 241, 233, 0.22);
  font-size: 12px;
  opacity: 0.78;
}

.rd-brand {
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
