<script setup lang="ts">
import { ref } from 'vue'
import { onLoad, onShareAppMessage } from '@dcloudio/uni-app'
import MealCardPoster, { ShareCardData } from '@/components/MealCardPoster.vue'
import MealNutritionFacts from '@/components/MealNutritionFacts.vue'
import { api } from '@/utils/api'
import { safeTop } from '@/utils/safe-area'

const topInset = safeTop(12, true)
const loading = ref(true)
const emptyScene = ref(false)
const errorText = ref('')
const cardCode = ref('')
const card = ref<ShareCardData | null>(null)
const side = ref<'front' | 'back'>('front')
const posterRef = ref<any>(null)
const factsRef = ref<any>(null)
const exporting = ref(false)

function parseCardCode(options: any): string {
  let raw = ''
  if (options?.scene !== undefined && options?.scene !== null && String(options.scene).trim() !== '') {
    const sceneStr = String(options.scene).trim()
    try {
      raw = decodeURIComponent(sceneStr).trim()
    } catch {
      raw = sceneStr
    }
    if (/^code=/i.test(raw)) {
      raw = raw.slice(5).trim()
    }
  } else if (options?.code !== undefined && options?.code !== null) {
    raw = String(options.code).trim()
  }
  return raw
}

async function fetchCard(code: string) {
  loading.value = true
  emptyScene.value = false
  errorText.value = ''
  try {
    card.value = await api.get<ShareCardData>(`/app/cards/${encodeURIComponent(code)}`)
  } catch (e: any) {
    card.value = null
    errorText.value = e?.message || '这张餐卡暂未找到或已下线'
  } finally {
    loading.value = false
  }
}

onLoad((options: any) => {
  const code = parseCardCode(options)
  if (!code) {
    loading.value = false
    emptyScene.value = true
    errorText.value = '未检测到餐卡编号，请使用微信扫描餐盒上的小程序码打开。'
    return
  }
  cardCode.value = code
  fetchCard(code)
})

onShareAppMessage(() => ({
  title: card.value ? `${card.value.title} · ${card.value.kcal} kcal` : '发福 · 餐卡',
  path: `/pages/card/index?code=${encodeURIComponent(cardCode.value)}`
}))

async function onSavePoster() {
  if (exporting.value) return
  const target = side.value === 'front' ? posterRef.value : factsRef.value
  if (!target) return
  exporting.value = true
  try {
    await target.exportPoster()
  } finally {
    exporting.value = false
  }
}

function onToggleSide() {
  if (exporting.value) return
  side.value = side.value === 'front' ? 'back' : 'front'
  // #ifdef MP-WEIXIN
  try {
    ;(globalThis as any).wx?.vibrateShort?.({ type: 'light' })
  } catch {
    // 忽略不支持震动的机型
  }
  // #endif
}
</script>

<template>
  <view class="card-page" :style="{ paddingTop: topInset + 'px' }">
    <view v-if="loading" class="state-box">
      <text class="state-text">正在打开餐卡…</text>
    </view>

    <view v-else-if="emptyScene || errorText" class="state-box">
      <view class="err-card">
        <text class="err-title">{{ emptyScene ? '请扫码查看餐卡' : '找不到这张餐卡' }}</text>
        <text class="err-desc">{{ errorText }}</text>
        <text v-if="cardCode" class="err-code">编号：{{ cardCode }}</text>
      </view>
    </view>

    <view v-else-if="card" class="stage">
      <view class="card-flip-zone" @click="onToggleSide">
        <MealCardPoster v-if="side === 'front'" ref="posterRef" :card="card" />
        <MealNutritionFacts v-else ref="factsRef" :card="card" />
        <view class="flip-hint">
          <text class="flip-hint-text">轻点翻面 ↻</text>
        </view>
      </view>

      <view class="actions" @click.stop>
        <view class="act-btn lime" :class="{ disabled: exporting }" @click.stop="onSavePoster">
          {{ exporting ? '正在合成高清图…' : side === 'front' ? '保存正面 3:4 晒图卡' : '保存背面营养标到相册' }}
        </view>
        <!-- #ifdef MP-WEIXIN -->
        <button class="act-btn ghost" open-type="share" @click.stop>转发给朋友</button>
        <!-- #endif -->
      </view>
    </view>
  </view>
</template>

<style scoped>
.card-page {
  width: 100%;
  max-width: 100%;
  box-sizing: border-box;
  overflow-x: hidden;
  min-height: 100vh;
  background: #032C0A;
  padding: 0 18px calc(32px + env(safe-area-inset-bottom));
  display: flex;
  flex-direction: column;
  align-items: center;
}

.stage {
  width: 100%;
  max-width: 460px;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.card-flip-zone {
  width: 100%;
  display: flex;
  flex-direction: column;
  cursor: pointer;
  user-select: none;
  -webkit-tap-highlight-color: transparent;
  transition: transform 0.14s ease;
}

.card-flip-zone:active {
  transform: scale(0.992);
}

.flip-hint {
  display: flex;
  justify-content: flex-end;
  padding: 7px 6px 0;
}

.flip-hint-text {
  font-size: 12px;
  line-height: 1.2;
  letter-spacing: 0.4px;
  color: rgba(244, 241, 233, 0.5);
}

.state-box {
  width: 100%;
  max-width: 460px;
  box-sizing: border-box;
  padding-top: 80px;
  display: flex;
  justify-content: center;
}

.state-text {
  color: rgba(244, 241, 233, 0.72);
  font-size: 14px;
}

.err-card {
  width: 100%;
  box-sizing: border-box;
  background: rgba(255, 255, 255, 0.08);
  border: 1px solid rgba(244, 241, 233, 0.16);
  border-radius: 20px;
  padding: 24px 20px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.err-title {
  font-size: 18px;
  font-weight: 700;
  color: #F4F1E9;
}

.err-desc {
  font-size: 13px;
  color: rgba(244, 241, 233, 0.72);
  line-height: 1.6;
}

.err-code {
  font-size: 12px;
  font-family: ui-monospace, Menlo, monospace;
  color: rgba(244, 241, 233, 0.56);
  margin-top: 4px;
}

.actions {
  display: flex;
  gap: 10px;
}

.act-btn {
  flex: 1;
  height: 48px;
  line-height: 48px;
  border-radius: 999px;
  font-size: 14px;
  font-weight: 700;
  text-align: center;
  margin: 0;
  padding: 0 12px;
  cursor: pointer;
}

.act-btn::after {
  border: none;
}

.act-btn.lime {
  background: #73C308;
  color: #032C0A;
}

.act-btn.ghost {
  background: rgba(255, 255, 255, 0.12);
  color: #F4F1E9;
  border: 1px solid rgba(244, 241, 233, 0.24);
}

.disabled {
  opacity: 0.6;
}
</style>
