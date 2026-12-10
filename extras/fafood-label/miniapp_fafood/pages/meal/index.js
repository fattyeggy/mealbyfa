const { listPresetMeals } = require('../../data/meals.js')
const { parseMealQuery } = require('../../utils/scene.js')
const { calculateMealShare, calculateDailySummary } = require('../../utils/nutrition.js')
const { getProfile, getTodayKey, getDailyLogs, addMealLog, pushRecentMeal } = require('../../utils/storage.js')

Page({
  data: {
    meal: {},
    source: 'default',
    warning: '',
    macroShare: { pPct: 0, cPct: 0, fPct: 0 },
    hasProfile: false,
    plan: null,
    mealShare: null,
    dailySummary: null,
    previewSummary: null,
    loggedCountToday: 0,
    presetMeals: [],
    showSwitcher: false
  },

  onLoad(options) {
    const parsed = parseMealQuery(options)
    this.setMealState(parsed.meal, parsed.source, parsed.warning)
    this.setData({ presetMeals: listPresetMeals() })
  },

  onShow() {
    this.refreshLedger()
  },

  setMealState(meal, source, warning) {
    const totalMacroKcal = meal.proteinG * 4 + meal.carbG * 4 + meal.fatG * 9
    const pPct = totalMacroKcal > 0 ? Math.round((meal.proteinG * 4 / totalMacroKcal) * 100) : 0
    const cPct = totalMacroKcal > 0 ? Math.round((meal.carbG * 4 / totalMacroKcal) * 100) : 0
    const fPct = Math.max(0, 100 - pPct - cPct)

    pushRecentMeal(meal)
    this.setData({
      meal,
      source: source || 'preset',
      warning: warning || '',
      macroShare: { pPct, cPct, fPct }
    })
    this.refreshLedger()
  },

  refreshLedger() {
    const stored = getProfile()
    const plan = stored && stored.plan && stored.plan.status === 'ok' ? stored.plan : null
    const logs = getDailyLogs(getTodayKey())
    const meal = this.data.meal
    const loggedCountToday = logs.filter(item => item.name === meal.name && item.kcal === meal.kcal).length

    if (!plan) {
      this.setData({
        hasProfile: false,
        plan: null,
        mealShare: null,
        dailySummary: null,
        previewSummary: null,
        loggedCountToday
      })
      return
    }

    const mealShare = calculateMealShare(meal, plan)
    const dailySummary = calculateDailySummary(plan, logs)
    const previewSummary = calculateDailySummary(plan, [meal, ...logs])

    this.setData({
      hasProfile: true,
      plan,
      mealShare,
      dailySummary,
      previewSummary,
      loggedCountToday
    })
  },

  onLogMeal() {
    const meal = this.data.meal
    addMealLog(getTodayKey(), meal)
    this.refreshLedger()
    wx.showToast({
      title: '已计入今日',
      icon: 'success'
    })
  },

  goProfile() {
    wx.navigateTo({ url: '/pages/profile/index' })
  },

  goToday() {
    wx.redirectTo({ url: '/pages/today/index' })
  },

  openSwitcher() {
    this.setData({ showSwitcher: true })
  },

  closeSwitcher() {
    this.setData({ showSwitcher: false })
  },

  pickPreset(e) {
    const id = e.currentTarget.dataset.id
    const parsed = parseMealQuery({ id })
    this.setMealState(parsed.meal, 'preset', '')
    this.setData({ showSwitcher: false })
  },

  noop() {}
})
