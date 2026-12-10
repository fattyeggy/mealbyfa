const { calculateDailySummary } = require('../../utils/nutrition.js')
const {
  getTodayKey,
  getProfile,
  getDailyLogs,
  addMealLog,
  removeMealLog,
  exportSnapshotJson
} = require('../../utils/storage.js')

const QUICK_EXTRAS = [
  { name: '330ml 可乐', kcal: 140, proteinG: 0, carbG: 35, fatG: 0 },
  { name: '冰美式 / 黑咖啡', kcal: 5, proteinG: 0, carbG: 1, fatG: 0 },
  { name: '鸡蛋 1 颗', kcal: 75, proteinG: 6, carbG: 1, fatG: 5 },
  { name: '高球 / 威士忌苏打', kcal: 110, proteinG: 0, carbG: 2, fatG: 0 }
]

Page({
  data: {
    todayKey: '',
    hasProfile: false,
    plan: null,
    logs: [],
    summary: null,
    showManual: false,
    quickExtras: QUICK_EXTRAS,
    manual: {
      name: '',
      kcal: '',
      proteinG: '',
      carbG: '',
      fatG: ''
    }
  },

  onShow() {
    this.loadToday()
  },

  loadToday() {
    const todayKey = getTodayKey()
    const stored = getProfile()
    const plan = stored && stored.plan && stored.plan.status === 'ok' ? stored.plan : null
    const logs = getDailyLogs(todayKey)
    const summary = calculateDailySummary(plan, logs)

    this.setData({
      todayKey,
      hasProfile: Boolean(plan),
      plan,
      logs,
      summary
    })
  },

  goProfile() {
    wx.navigateTo({ url: '/pages/profile/index' })
  },

  goMeal() {
    wx.redirectTo({ url: '/pages/meal/index' })
  },

  onDeleteLog(e) {
    const logId = e.currentTarget.dataset.id
    removeMealLog(this.data.todayKey, logId)
    this.loadToday()
    wx.showToast({ title: '已移除', icon: 'none' })
  },

  openManual() {
    this.setData({
      showManual: true,
      manual: { name: '', kcal: '', proteinG: '', carbG: '', fatG: '' }
    })
  },

  closeManual() {
    this.setData({ showManual: false })
  },

  onManualInput(e) {
    const field = e.currentTarget.dataset.field
    this.setData({ [`manual.${field}`]: e.detail.value })
  },

  pickQuickExtra(e) {
    const idx = Number(e.currentTarget.dataset.idx)
    const item = QUICK_EXTRAS[idx]
    if (!item) return
    this.setData({
      manual: {
        name: item.name,
        kcal: String(item.kcal),
        proteinG: String(item.proteinG),
        carbG: String(item.carbG),
        fatG: String(item.fatG)
      }
    })
  },

  submitManual() {
    const m = this.data.manual
    const name = String(m.name || '').trim()
    const kcal = Number(m.kcal)
    const proteinG = Number(m.proteinG || 0)
    const carbG = Number(m.carbG || 0)
    const fatG = Number(m.fatG || 0)

    if (!name) {
      wx.showToast({ title: '请填写餐名或饮品名', icon: 'none' })
      return
    }
    if (!Number.isFinite(kcal) || kcal < 0) {
      wx.showToast({ title: '请填写有效热量', icon: 'none' })
      return
    }

    addMealLog(this.data.todayKey, {
      id: 'manual',
      name,
      kcal,
      proteinG: Number.isFinite(proteinG) && proteinG >= 0 ? proteinG : 0,
      carbG: Number.isFinite(carbG) && carbG >= 0 ? carbG : 0,
      fatG: Number.isFinite(fatG) && fatG >= 0 ? fatG : 0
    })

    this.setData({ showManual: false })
    this.loadToday()
    wx.showToast({ title: '已补记到今日', icon: 'success' })
  },

  onCopyBackup() {
    const json = exportSnapshotJson()
    wx.setClipboardData({
      data: json,
      success() {
        wx.showToast({ title: '档案与记录 JSON 已复制', icon: 'success' })
      }
    })
  },

  noop() {}
})
