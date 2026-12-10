<script setup lang="ts">
import { ref } from 'vue'
import { onLoad, onShareAppMessage } from '@dcloudio/uni-app'
import MealCardPoster, { ShareCardData } from '@/components/MealCardPoster.vue'
import MealNutritionFacts from '@/components/MealNutritionFacts.vue'
import { api } from '@/utils/api'
import { safeTop } from '@/utils/safe-area'

const topInset = safeTop(12, true)
const loading = ref(true)
const errorText = ref('')
const cardCode = ref('')
const card = ref<ShareCardData | null>(null)
const side = ref<'front' | 'back'>('front')
const posterRef = ref<any>(null)
const factsRef = ref<any>(null)
const exporting = ref(false)

async function fetchCard(code: string) {
  loading.value = true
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
  const raw = options?.scene ? decodeURIComponent(String(options.scene)) : (options?.code || '')
  const code = String(raw).trim()
  if (!code) {
    loading.value = false
    errorText.value = '缺少餐卡编号，请扫餐盒上的小程序码打开'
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
</script>

<template>
  <view class="card-page" :style="{ paddingTop: topInset + 'px' }">
    <view v-if="loading" class="state-box">
      <text class="state-text">正在打开餐卡…</text>
    </view>

    <view v-else-if="errorText" class="state-box">
      <view class="err-card">
        <text class="err-title">找不到这张餐卡</text>
        <text class="err-desc">{{ errorText }}</text>
      </view>
    </view>

    <view v-else-if="card" class="stage">
      <!-- 正反双面吊牌切换栏 -->
      <view class="side-switch">
        <view class="side-btn" :class="{ on: side === 'front' }" @click="side = 'front'">
          正面 · 晒图餐卡
        </view>
        <view class="side-btn" :class="{ on: side === 'back' }" @click="side = 'back'">
          背面 · 硬核营养标
        </view>
      </view>

      <MealCardPoster v-if="side === 'front'" ref="posterRef" :card="card" />
      <MealNutritionFacts v-else ref="factsRef" :card="card" />

      <view class="actions">
        <view class="act-btn lime" :class="{ disabled: exporting }" @click="onSavePoster">
          {{ exporting ? '正在合成高清图…' : side === 'front' ? '保存正面 3:4 晒图卡' : '保存背面营养标到相册' }}
        </view>
        <!-- #ifdef MP-WEIXIN -->
        <button class="act-btn ghost" open-type="share">转发给朋友</button>
        <!-- #endif -->
      </view>
    </view>
  </view>
</template>

<style scoped>
.card-page {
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
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.side-switch {
  display: flex;
  background: rgba(255, 255, 255, 0.08);
  border: 1px solid rgba(244, 241, 233, 0.16);
  border-radius: 999px;
  padding: 4px;
  gap: 4px;
}

.side-btn {
  flex: 1;
  height: 36px;
  line-height: 36px;
  border-radius: 999px;
  text-align: center;
  font-size: 13px;
  font-weight: 600;
  color: rgba(244, 241, 233, 0.72);
}

.side-btn.on {
  background: #F4F1E9;
  color: #032C0A;
  font-weight: 700;
}

.state-box {
  width: 100%;
  max-width: 460px;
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
