const NEAT_MULTIPLIER = {
  sedentary: 1.2,
  light: 1.35,
  active: 1.5
}

const WORKOUT_MET = {
  strength: { low: 3.5, medium: 5.0, high: 6.5 },
  cardio: { low: 4.5, medium: 7.0, high: 9.5 },
  mixed: { low: 4.0, medium: 6.0, high: 8.0 }
}

const BLOCKED_LABELS = {
  under_18: '暂不支持 18 岁以下未成年人自动计算',
  over_65: '65 岁以上建议由专业医生或营养师评估',
  pregnant: '孕期营养需要医生或注册营养师一对一评估',
  breastfeeding: '哺乳期营养需要医生或注册营养师一对一评估',
  kidney_disease: '肾病饮食限制严格，请遵循临床医嘱',
  diabetes: '糖尿病饮食需结合血糖与用药评估',
  eating_disorder_history: '存在进食障碍史时，不建议使用热量追踪工具',
  cut_bmi_too_low: '当前 BMI 低于 18.5，不建议继续减脂，可改选维持或增肌'
}

const BLOCKABLE_HEALTH_FLAGS = [
  'pregnant',
  'breastfeeding',
  'kidney_disease',
  'diabetes',
  'eating_disorder_history'
]

function roundInt(n) {
  return Math.round(Number(n) || 0)
}

function checkSafety(form) {
  const age = Number(form.age)
  const heightCm = Number(form.heightCm)
  const weightKg = Number(form.weightKg)
  const flags = Array.isArray(form.healthFlags) ? form.healthFlags : []

  if (age < 18) return 'under_18'
  if (age > 65) return 'over_65'

  for (let i = 0; i < BLOCKABLE_HEALTH_FLAGS.length; i++) {
    if (flags.includes(BLOCKABLE_HEALTH_FLAGS[i])) {
      return BLOCKABLE_HEALTH_FLAGS[i]
    }
  }

  if (heightCm > 0 && weightKg > 0) {
    const heightM = heightCm / 100
    const bmi = weightKg / (heightM * heightM)
    if (form.goal === 'cut' && bmi < 18.5) {
      return 'cut_bmi_too_low'
    }
  }

  return null
}

function calculateNutritionPlan(rawForm) {
  const form = {
    goal: 'cut',
    sex: 'male',
    age: 30,
    heightCm: 175,
    weightKg: 75,
    bodyFatPct: null,
    dailyActivity: 'sedentary',
    workoutsPerWeek: 0,
    workoutMinutes: 60,
    workoutType: 'strength',
    workoutIntensity: 'medium',
    healthFlags: ['none'],
    ...(rawForm || {})
  }

  const blockedReason = checkSafety(form)
  if (blockedReason) {
    return {
      status: 'blocked',
      reason: blockedReason,
      reasonText: BLOCKED_LABELS[blockedReason] || blockedReason
    }
  }

  const age = Number(form.age)
  const heightCm = Number(form.heightCm)
  const weightKg = Number(form.weightKg)
  const heightM = heightCm / 100
  const bmi = Number((weightKg / (heightM * heightM)).toFixed(1))

  const hasBodyFat = form.bodyFatPct !== null &&
    form.bodyFatPct !== undefined &&
    form.bodyFatPct !== '' &&
    Number(form.bodyFatPct) >= 5 &&
    Number(form.bodyFatPct) <= 60
  const bodyFatPct = hasBodyFat ? Number(form.bodyFatPct) : null
  const leanBodyMassKg = hasBodyFat ? weightKg * (1 - bodyFatPct / 100) : null

  // 1. BMR: 有体脂率走 Katch-McArdle，否则走 Mifflin-St Jeor
  let bmr
  let bmrMethod
  if (hasBodyFat) {
    bmr = 370 + 21.6 * leanBodyMassKg
    bmrMethod = 'Katch-McArdle'
  } else {
    bmr = 10 * weightKg + 6.25 * heightCm - 5 * age + (form.sex === 'female' ? -161 : 5)
    bmrMethod = 'Mifflin-St Jeor'
  }

  // 2. TDEE = BMR * NEAT + 周运动平均到每日
  const neat = NEAT_MULTIPLIER[form.dailyActivity] || 1.2
  const baseTdee = bmr * neat
  const freq = Math.max(0, Number(form.workoutsPerWeek) || 0)
  const mins = freq > 0 ? Math.max(0, Number(form.workoutMinutes) || 0) : 0
  const typeMets = WORKOUT_MET[form.workoutType] || WORKOUT_MET.strength
  const met = typeMets[form.workoutIntensity] || typeMets.medium
  const dailyExerciseKcal = freq > 0 && mins > 0
    ? (freq * (mins / 60) * met * weightKg) / 7
    : 0
  const tdee = baseTdee + dailyExerciseKcal

  // 3. 目标热量
  const sexFloor = form.sex === 'female' ? 1200 : 1400
  let rawTargetKcal
  let expectedWeeklyChange
  if (form.goal === 'cut') {
    const safeCutFloor = Math.max(sexFloor, Math.round(bmr), Math.round(tdee * 0.75))
    if (tdee > safeCutFloor) {
      rawTargetKcal = Math.max(safeCutFloor, tdee - 450)
    } else {
      rawTargetKcal = Math.max(sexFloor, tdee * 0.88)
    }
    const deficit = Math.max(0, tdee - rawTargetKcal)
    const weeklyKg = Number(((deficit * 7) / 7700).toFixed(2))
    expectedWeeklyChange = `预计每周稳步减重约 ${weeklyKg} kg（约 ${(weeklyKg * 2).toFixed(1)} 斤）`
  } else if (form.goal === 'bulk') {
    rawTargetKcal = tdee + 250
    expectedWeeklyChange = '预计每周增重约 0.15–0.25 kg，配合力量训练优先增长瘦体重'
  } else {
    rawTargetKcal = tdee
    expectedWeeklyChange = '维持当前体重与训练表现，热量收支平衡'
  }
  rawTargetKcal = Math.max(sexFloor, Math.round(rawTargetKcal))

  // 4. 蛋白 / 脂肪 / 碳水拆分
  // 高 BMI 且未填体脂率时，按 BMI=25 参考体重封顶，防止大基数蛋白虚高
  const refWeightKg = (!hasBodyFat && bmi > 28)
    ? 25 * heightM * heightM
    : weightKg

  let proteinG
  if (hasBodyFat) {
    const lbmFactor = form.goal === 'maintain' ? 1.8 : 2.1
    proteinG = Math.round(leanBodyMassKg * lbmFactor)
  } else {
    let wtFactor = 1.6
    if (form.goal === 'cut') {
      wtFactor = freq >= 3 ? 2.0 : 1.8
    } else if (form.goal === 'bulk') {
      wtFactor = 1.8
    } else {
      wtFactor = 1.5
    }
    proteinG = Math.round(refWeightKg * wtFactor)
  }
  proteinG = Math.max(55, Math.min(240, proteinG))

  // 如果总热量较小，防止蛋白+脂肪挤占碳水低于 60g 保底
  const fatFromPct = (rawTargetKcal * 0.25) / 9
  const fatFloorByWt = 0.7 * refWeightKg
  let fatG = Math.max(40, Math.round(Math.max(fatFromPct, fatFloorByWt)))

  const minCarbKcal = 60 * 4
  if (proteinG * 4 + fatG * 9 + minCarbKcal > rawTargetKcal) {
    fatG = Math.max(35, Math.floor((rawTargetKcal - proteinG * 4 - minCarbKcal) / 9))
    if (proteinG * 4 + fatG * 9 + minCarbKcal > rawTargetKcal) {
      proteinG = Math.max(50, Math.floor((rawTargetKcal - fatG * 9 - minCarbKcal) / 4))
    }
  }

  const carbG = Math.max(60, Math.round((rawTargetKcal - proteinG * 4 - fatG * 9) / 4))
  // 以三大营养素合计重新锁定账面总热量，确保 P*4 + C*4 + F*9 === kcal
  const kcal = proteinG * 4 + carbG * 4 + fatG * 9

  return {
    status: 'ok',
    bmrMethod,
    bmi,
    bmr: roundInt(bmr),
    tdee: roundInt(tdee),
    dailyExerciseKcal: roundInt(dailyExerciseKcal),
    kcal,
    proteinG,
    carbG,
    fatG,
    expectedWeeklyChange
  }
}

function calculateMealShare(meal, plan) {
  if (!meal || !plan || plan.status !== 'ok') return null
  const pct = (part, total) => (total > 0 ? Math.round((part / total) * 100) : 0)
  return {
    kcalPct: pct(meal.kcal, plan.kcal),
    proteinPct: pct(meal.proteinG, plan.proteinG),
    carbPct: pct(meal.carbG, plan.carbG),
    fatPct: pct(meal.fatG, plan.fatG)
  }
}

function buildNutrientLine(key, label, actualG, targetG, unit) {
  const actual = roundInt(actualG)
  const target = Math.max(1, roundInt(targetG))
  const diff = target - actual
  const tolerance = Math.max(2, Math.round(target * 0.05))

  let status = 'SHORT'
  let statusText = `还差 ${diff}${unit}`
  if (Math.abs(diff) <= tolerance) {
    status = 'OK'
    statusText = '已达标'
  } else if (diff < 0) {
    status = 'OVER'
    statusText = `超出 ${Math.abs(diff)}${unit}`
  }

  return {
    key,
    label,
    unit,
    actual,
    target,
    diff,
    pct: Math.min(100, Math.round((actual / target) * 100)),
    rawPct: Math.round((actual / target) * 100),
    status,
    statusText
  }
}

function calculateDailySummary(plan, logs) {
  const items = Array.isArray(logs) ? logs : []
  const totals = items.reduce(
    (acc, item) => ({
      kcal: acc.kcal + (Number(item.kcal) || 0),
      proteinG: acc.proteinG + (Number(item.proteinG) || 0),
      carbG: acc.carbG + (Number(item.carbG) || 0),
      fatG: acc.fatG + (Number(item.fatG) || 0)
    }),
    { kcal: 0, proteinG: 0, carbG: 0, fatG: 0 }
  )

  if (!plan || plan.status !== 'ok') {
    return { totals, lines: [], kcalLine: null }
  }

  const kcalLine = buildNutrientLine('kcal', '总热量', totals.kcal, plan.kcal, 'kcal')
  const lines = [
    buildNutrientLine('protein', '蛋白 P', totals.proteinG, plan.proteinG, 'g'),
    buildNutrientLine('carb', '碳水 C', totals.carbG, plan.carbG, 'g'),
    buildNutrientLine('fat', '脂肪 F', totals.fatG, plan.fatG, 'g')
  ]

  return {
    totals,
    kcalLine,
    lines
  }
}

module.exports = {
  NEAT_MULTIPLIER,
  WORKOUT_MET,
  BLOCKED_LABELS,
  checkSafety,
  calculateNutritionPlan,
  calculateMealShare,
  calculateDailySummary
}
