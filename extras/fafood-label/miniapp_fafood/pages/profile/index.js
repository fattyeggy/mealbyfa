const { calculateNutritionPlan } = require('../../utils/nutrition.js')
const { getProfile, saveProfile } = require('../../utils/storage.js')

const GOALS = [
  { value: 'cut', label: '减脂', desc: '稳步制造约 450 kcal/天缺口，优先保住肌肉' },
  { value: 'maintain', label: '维持', desc: '体重保持稳定，对照热量与蛋白吃得更有数' },
  { value: 'bulk', label: '增肌', desc: '轻微热量盈余 +250 kcal/天，配合力量训练' }
]

const ACTIVITIES = [
  { value: 'sedentary', label: '久坐办公', desc: '每天大部分时间坐着' },
  { value: 'light', label: '经常走动', desc: '通勤、站立、外勤走动较多' },
  { value: 'active', label: '体力劳动', desc: '搬抬、高频走动或长时间体力工作' }
]

const WORKOUT_TYPES = [
  { value: 'strength', label: '力量' },
  { value: 'cardio', label: '有氧' },
  { value: 'mixed', label: '混合' }
]

const INTENSITIES = [
  { value: 'low', label: '低' },
  { value: 'medium', label: '中' },
  { value: 'high', label: '高' }
]

const HEALTH_OPTIONS = [
  { value: 'pregnant', label: '孕期' },
  { value: 'breastfeeding', label: '哺乳期' },
  { value: 'diabetes', label: '糖尿病' },
  { value: 'kidney_disease', label: '肾病' },
  { value: 'gout', label: '痛风' },
  { value: 'hypertension', label: '高血压' },
  { value: 'eating_disorder_history', label: '进食障碍史' },
  { value: 'none', label: '以上皆无' }
]

Page({
  data: {
    phase: 'form',
    step: 1,
    goals: GOALS,
    activities: ACTIVITIES,
    workoutTypes: WORKOUT_TYPES,
    intensities: INTENSITIES,
    healthOptions: HEALTH_OPTIONS,
    form: {
      goal: 'cut',
      sex: 'male',
      age: '30',
      heightCm: '175',
      weightKg: '75',
      bodyFatPct: '',
      dailyActivity: 'sedentary',
      workoutsPerWeek: '3',
      workoutMinutes: '60',
      workoutType: 'strength',
      workoutIntensity: 'medium',
      healthFlags: ['none'],
      privacyAccepted: false
    },
    healthSelectedMap: { none: true },
    blocked: null,
    result: null
  },

  onLoad() {
    const stored = getProfile()
    if (stored && stored.form) {
      const f = stored.form
      const map = {}
      const flags = Array.isArray(f.healthFlags) ? f.healthFlags : ['none']
      flags.forEach(k => { map[k] = true })

      this.setData({
        form: {
          goal: f.goal || 'cut',
          sex: f.sex || 'male',
          age: String(f.age ?? '30'),
          heightCm: String(f.heightCm ?? '175'),
          weightKg: String(f.weightKg ?? '75'),
          bodyFatPct: f.bodyFatPct !== null && f.bodyFatPct !== undefined && f.bodyFatPct !== '' ? String(f.bodyFatPct) : '',
          dailyActivity: f.dailyActivity || 'sedentary',
          workoutsPerWeek: String(f.workoutsPerWeek ?? '3'),
          workoutMinutes: String(f.workoutMinutes ?? '60'),
          workoutType: f.workoutType || 'strength',
          workoutIntensity: f.workoutIntensity || 'medium',
          healthFlags: flags,
          privacyAccepted: Boolean(f.privacyAccepted)
        },
        healthSelectedMap: map
      })
    }
  },

  selectGoal(e) {
    this.setData({ 'form.goal': e.currentTarget.dataset.val })
  },

  selectSex(e) {
    this.setData({ 'form.sex': e.currentTarget.dataset.val })
  },

  selectActivity(e) {
    this.setData({ 'form.dailyActivity': e.currentTarget.dataset.val })
  },

  selectWorkoutType(e) {
    this.setData({ 'form.workoutType': e.currentTarget.dataset.val })
  },

  selectIntensity(e) {
    this.setData({ 'form.workoutIntensity': e.currentTarget.dataset.val })
  },

  onFieldInput(e) {
    const field = e.currentTarget.dataset.field
    this.setData({ [`form.${field}`]: e.detail.value })
  },

  toggleHealth(e) {
    const val = e.currentTarget.dataset.val
    let list = [...this.data.form.healthFlags]

    if (val === 'none') {
      list = ['none']
    } else {
      list = list.filter(item => item !== 'none')
      const idx = list.indexOf(val)
      if (idx >= 0) {
        list.splice(idx, 1)
      } else {
        list.push(val)
      }
    }

    const map = {}
    list.forEach(k => { map[k] = true })
    this.setData({
      'form.healthFlags': list,
      healthSelectedMap: map
    })
  },

  togglePrivacy() {
    this.setData({ 'form.privacyAccepted': !this.data.form.privacyAccepted })
  },

  prevStep() {
    if (this.data.step > 1) {
      this.setData({ step: this.data.step - 1 })
    } else {
      const pages = getCurrentPages()
      if (pages.length > 1) wx.navigateBack()
      else wx.redirectTo({ url: '/pages/meal/index' })
    }
  },

  validateStep() {
    const f = this.data.form
    if (this.data.step === 2) {
      const age = Number(f.age)
      const h = Number(f.heightCm)
      const w = Number(f.weightKg)
      const bf = f.bodyFatPct === '' ? null : Number(f.bodyFatPct)
      const freq = Number(f.workoutsPerWeek)
      const mins = Number(f.workoutMinutes)

      if (!Number.isFinite(age) || age < 10 || age > 100) return '请输入有效年龄'
      if (!Number.isFinite(h) || h < 130 || h > 220) return '身高需在 130–220 cm'
      if (!Number.isFinite(w) || w < 35 || w > 220) return '体重需在 35–220 kg'
      if (bf !== null && (!Number.isFinite(bf) || bf < 5 || bf > 60)) return '体脂率需在 5–60%'
      if (!Number.isFinite(freq) || freq < 0 || freq > 14) return '每周运动次数需在 0–14 次'
      if (freq > 0 && (!Number.isFinite(mins) || mins < 10 || mins > 240)) return '单次运动时长需在 10–240 分钟'
    }
    if (this.data.step === 3) {
      if (!this.data.form.healthFlags.length) return '请选择「以上皆无」或具体情况'
      if (!this.data.form.privacyAccepted) return '请先勾选本机保存说明'
    }
    return null
  },

  nextStep() {
    const err = this.validateStep()
    if (err) {
      wx.showToast({ title: err, icon: 'none' })
      return
    }
    if (this.data.step < 3) {
      this.setData({ step: this.data.step + 1 })
      return
    }
    this.submitProfile()
  },

  submitProfile() {
    const f = this.data.form
    const normalizedForm = {
      goal: f.goal,
      sex: f.sex,
      age: Number(f.age),
      heightCm: Number(f.heightCm),
      weightKg: Number(f.weightKg),
      bodyFatPct: f.bodyFatPct === '' ? null : Number(f.bodyFatPct),
      dailyActivity: f.dailyActivity,
      workoutsPerWeek: Number(f.workoutsPerWeek) || 0,
      workoutMinutes: Number(f.workoutMinutes) || 0,
      workoutType: f.workoutType,
      workoutIntensity: f.workoutIntensity,
      healthFlags: [...f.healthFlags],
      privacyAccepted: true
    }

    const plan = calculateNutritionPlan(normalizedForm)
    if (plan.status === 'blocked') {
      this.setData({ phase: 'blocked', blocked: plan })
      return
    }

    saveProfile(normalizedForm, plan)
    this.setData({ phase: 'result', result: plan })
  },

  backToFix() {
    this.setData({ phase: 'form', step: 2 })
  },

  editAgain() {
    this.setData({ phase: 'form', step: 1 })
  },

  finish() {
    const pages = getCurrentPages()
    if (pages.length > 1) {
      wx.navigateBack()
    } else {
      wx.redirectTo({ url: '/pages/meal/index' })
    }
  }
})
