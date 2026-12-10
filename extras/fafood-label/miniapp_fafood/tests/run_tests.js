const assert = require('assert')
const fs = require('fs')
const path = require('path')

const {
  calculateNutritionPlan,
  calculateMealShare,
  calculateDailySummary,
  BLOCKED_LABELS
} = require('../utils/nutrition.js')
const { parseMealQuery, encodeMealScene } = require('../utils/scene.js')
const storage = require('../utils/storage.js')

let passed = 0
function test(name, fn) {
  fn()
  passed++
  console.log(`PASS: ${name}`)
}

// 1. nutrition.js tests
test('Male Mifflin-St Jeor cut plan & macro kcal consistency', () => {
  const plan = calculateNutritionPlan({
    goal: 'cut',
    sex: 'male',
    age: 34,
    heightCm: 178,
    weightKg: 85,
    dailyActivity: 'light',
    workoutsPerWeek: 4,
    workoutMinutes: 60,
    workoutType: 'strength',
    workoutIntensity: 'medium',
    healthFlags: ['none']
  })
  assert.strictEqual(plan.status, 'ok')
  assert.strictEqual(plan.bmrMethod, 'Mifflin-St Jeor')
  assert.strictEqual(plan.kcal, plan.proteinG * 4 + plan.carbG * 4 + plan.fatG * 9)
  assert.ok(plan.kcal >= 1400 && plan.kcal < plan.tdee)
})

test('Female Mifflin-St Jeor maintain & bulk + bodyFat Katch-McArdle', () => {
  const femCut = calculateNutritionPlan({
    goal: 'cut',
    sex: 'female',
    age: 26,
    heightCm: 158,
    weightKg: 49,
    dailyActivity: 'sedentary',
    workoutsPerWeek: 0,
    healthFlags: ['none']
  })
  assert.strictEqual(femCut.status, 'ok')
  assert.ok(femCut.kcal >= 1200)
  assert.strictEqual(femCut.kcal, femCut.proteinG * 4 + femCut.carbG * 4 + femCut.fatG * 9)

  const katchBulk = calculateNutritionPlan({
    goal: 'bulk',
    sex: 'male',
    age: 28,
    heightCm: 175,
    weightKg: 72,
    bodyFatPct: 16,
    dailyActivity: 'light',
    workoutsPerWeek: 3,
    workoutMinutes: 60,
    workoutType: 'strength',
    workoutIntensity: 'high',
    healthFlags: ['none']
  })
  assert.strictEqual(katchBulk.status, 'ok')
  assert.strictEqual(katchBulk.bmrMethod, 'Katch-McArdle')
  assert.ok(katchBulk.kcal > katchBulk.tdee)
  assert.strictEqual(katchBulk.kcal, katchBulk.proteinG * 4 + katchBulk.carbG * 4 + katchBulk.fatG * 9)
})

test('High BMI (>28) without bodyFatPct caps protein reference weight at BMI 25', () => {
  const highBmi = calculateNutritionPlan({
    goal: 'cut',
    sex: 'male',
    age: 34,
    heightCm: 175,
    weightKg: 110,
    dailyActivity: 'sedentary',
    workoutsPerWeek: 3,
    workoutMinutes: 45,
    workoutType: 'strength',
    workoutIntensity: 'medium',
    healthFlags: ['none']
  })
  assert.strictEqual(highBmi.status, 'ok')
  assert.ok(highBmi.bmi > 28)
  // BMI 25 at 1.75m is 76.56kg * 2.0 = 153g protein; un-capped 110 * 2.0 would be 220g
  assert.ok(highBmi.proteinG <= 165, `Expected capped protein <= 165, got ${highBmi.proteinG}`)
})

test('All 8 safety blocks trigger accurately', () => {
  const cases = [
    { reason: 'under_18', patch: { age: 16 } },
    { reason: 'over_65', patch: { age: 68 } },
    { reason: 'pregnant', patch: { healthFlags: ['pregnant'] } },
    { reason: 'breastfeeding', patch: { healthFlags: ['breastfeeding'] } },
    { reason: 'kidney_disease', patch: { healthFlags: ['kidney_disease'] } },
    { reason: 'diabetes', patch: { healthFlags: ['diabetes'] } },
    { reason: 'eating_disorder_history', patch: { healthFlags: ['eating_disorder_history'] } },
    { reason: 'cut_bmi_too_low', patch: { goal: 'cut', heightCm: 175, weightKg: 54 } }
  ]
  cases.forEach(c => {
    const res = calculateNutritionPlan({
      goal: 'maintain',
      sex: 'female',
      age: 28,
      heightCm: 168,
      weightKg: 60,
      healthFlags: ['none'],
      ...c.patch
    })
    assert.strictEqual(res.status, 'blocked', `Expected blocked for ${c.reason}`)
    assert.strictEqual(res.reason, c.reason)
    assert.strictEqual(res.reasonText, BLOCKED_LABELS[c.reason])
  })
})

test('Meal share & bidirectional daily summary (SHORT/OK/OVER)', () => {
  const plan = { status: 'ok', kcal: 2000, proteinG: 150, carbG: 200, fatG: 67 }
  const meal = { kcal: 560, proteinG: 46, carbG: 52, fatG: 18 }
  const share = calculateMealShare(meal, plan)
  assert.strictEqual(share.kcalPct, 28)
  assert.strictEqual(share.proteinPct, 31)

  const shortSum = calculateDailySummary(plan, [meal])
  assert.strictEqual(shortSum.kcalLine.status, 'SHORT')
  assert.strictEqual(shortSum.kcalLine.diff, 1440)

  const okAndOverSum = calculateDailySummary(plan, [
    { kcal: 1980, proteinG: 150, carbG: 250, fatG: 40 }
  ])
  assert.strictEqual(okAndOverSum.kcalLine.status, 'OK')
  assert.strictEqual(okAndOverSum.lines[0].status, 'OK')
  assert.strictEqual(okAndOverSum.lines[1].status, 'OVER')
  assert.strictEqual(okAndOverSum.lines[2].status, 'SHORT')
})

// 2. scene.js tests
test('Scene parsing: preset, preset_override, custom_scene, encoded, fallback', () => {
  const p1 = parseMealQuery({ scene: '001' })
  assert.strictEqual(p1.source, 'preset')
  assert.strictEqual(p1.meal.name, '鸡胸芝士帕尼尼')

  const p2 = parseMealQuery({ scene: encodeURIComponent('001.580.46.54.18.180.6') })
  assert.strictEqual(p2.source, 'preset_override')
  assert.strictEqual(p2.meal.name, '鸡胸芝士帕尼尼')
  assert.strictEqual(p2.meal.kcal, 580)
  assert.strictEqual(p2.meal.carbG, 54)
  assert.ok(p2.meal.reheatText.includes('180°C'))
  assert.ok(p2.meal.reheatText.includes('6 分钟'))

  const p3 = parseMealQuery({ scene: 'x.620.42.68.19' })
  assert.strictEqual(p3.source, 'custom_scene')
  assert.strictEqual(p3.meal.name, '今日手做 · 实测营养签')
  assert.strictEqual(p3.meal.kcal, 620)
  assert.strictEqual(p3.meal.proteinG, 42)

  const p4 = parseMealQuery({ id: '002' })
  assert.strictEqual(p4.source, 'preset')
  assert.strictEqual(p4.meal.name, '泰式打抛牛肉饭')

  const pBad = parseMealQuery({ scene: 'bad_code_999' })
  assert.strictEqual(pBad.source, 'fallback')
  assert.strictEqual(pBad.meal.id, '001')
  assert.ok(pBad.warning.length > 0)
})

test('Scene encoding round-trip & <=32 char enforcement', () => {
  const s = encodeMealScene({
    id: '001',
    kcal: 580,
    proteinG: 46,
    carbG: 54,
    fatG: 18,
    reheatTemp: 180,
    reheatMin: 6
  })
  assert.strictEqual(s, '001.580.46.54.18.180.6')
  assert.ok(s.length <= 32)
  const decoded = parseMealQuery({ scene: s })
  assert.strictEqual(decoded.meal.kcal, 580)
  assert.strictEqual(decoded.meal.proteinG, 46)
})

// 3. storage.js tests
test('Storage saveProfile, addMealLog, removeMealLog, exportSnapshotJson', () => {
  storage.clearMemoryStoreForTest()
  const form = { goal: 'cut', sex: 'male', age: 34, heightCm: 178, weightKg: 85 }
  const plan = calculateNutritionPlan(form)
  storage.saveProfile(form, plan)
  assert.strictEqual(storage.getProfile().plan.kcal, plan.kcal)

  const day = '2026-12-10'
  storage.addMealLog(day, { id: '001', name: '鸡胸芝士帕尼尼', kcal: 560, proteinG: 46, carbG: 52, fatG: 18 })
  storage.addMealLog(day, { id: 'manual', name: '330ml 可乐', kcal: 140, proteinG: 0, carbG: 35, fatG: 0 })
  let logs = storage.getDailyLogs(day)
  assert.strictEqual(logs.length, 2)

  logs = storage.removeMealLog(day, logs[0].logId)
  assert.strictEqual(logs.length, 1)

  const exported = JSON.parse(storage.exportSnapshotJson())
  assert.strictEqual(exported.version, 1)
  assert.strictEqual(exported.profile.plan.kcal, plan.kcal)
  assert.strictEqual(exported.logs[day].length, 1)
})

// 4. Config & file integrity checks
test('All mini-program JSON configs & app.json declared pages exist', () => {
  const root = path.resolve(__dirname, '..')
  const jsonFiles = [
    'project.config.json',
    'sitemap.json',
    'app.json',
    'pages/meal/index.json',
    'pages/today/index.json',
    'pages/profile/index.json'
  ]
  jsonFiles.forEach(rel => {
    const raw = fs.readFileSync(path.join(root, rel), 'utf8')
    JSON.parse(raw)
  })
  const appJson = JSON.parse(fs.readFileSync(path.join(root, 'app.json'), 'utf8'))
  appJson.pages.forEach(pagePath => {
    ;['.js', '.json', '.wxml', '.wxss'].forEach(ext => {
      const full = path.join(root, pagePath + ext)
      assert.ok(fs.existsSync(full), `Missing page file: ${full}`)
    })
  })
})

console.log(`\nALL ${passed} TESTS PASSED`)
