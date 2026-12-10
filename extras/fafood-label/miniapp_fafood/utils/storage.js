const PROFILE_KEY = 'fafood_profile_v1'
const LOGS_KEY = 'fafood_logs_v1'
const RECENT_KEY = 'fafood_recent_v1'

const memoryStore = new Map()

function readStore(key, fallback) {
  try {
    if (typeof wx !== 'undefined' && typeof wx.getStorageSync === 'function') {
      const val = wx.getStorageSync(key)
      return val !== '' && val !== undefined && val !== null ? val : fallback
    }
  } catch (e) {
    // fallback to memoryStore
  }
  return memoryStore.has(key) ? memoryStore.get(key) : fallback
}

function writeStore(key, value) {
  try {
    if (typeof wx !== 'undefined' && typeof wx.setStorageSync === 'function') {
      wx.setStorageSync(key, value)
      return
    }
  } catch (e) {
    // fallback to memoryStore
  }
  memoryStore.set(key, value)
}

function clearMemoryStoreForTest() {
  memoryStore.clear()
}

function getTodayKey(dateObj) {
  const d = dateObj || new Date()
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function getProfile() {
  return readStore(PROFILE_KEY, null)
}

function saveProfile(form, plan) {
  const payload = {
    form: { ...form },
    plan: { ...plan },
    updatedAt: new Date().toISOString()
  }
  writeStore(PROFILE_KEY, payload)
  return payload
}

function getAllLogsMap() {
  const data = readStore(LOGS_KEY, {})
  return data && typeof data === 'object' ? data : {}
}

function getDailyLogs(dateKey) {
  const key = dateKey || getTodayKey()
  const map = getAllLogsMap()
  return Array.isArray(map[key]) ? map[key] : []
}

function addMealLog(dateKey, meal) {
  const key = dateKey || getTodayKey()
  const map = getAllLogsMap()
  const list = Array.isArray(map[key]) ? [...map[key]] : []
  const now = new Date()
  const hh = String(now.getHours()).padStart(2, '0')
  const mm = String(now.getMinutes()).padStart(2, '0')

  const entry = {
    logId: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    mealId: meal.id || 'manual',
    name: meal.name || '未命名餐食',
    kcal: Math.round(Number(meal.kcal) || 0),
    proteinG: Math.round(Number(meal.proteinG) || 0),
    carbG: Math.round(Number(meal.carbG) || 0),
    fatG: Math.round(Number(meal.fatG) || 0),
    loggedAt: `${hh}:${mm}`
  }

  list.unshift(entry)
  map[key] = list
  writeStore(LOGS_KEY, map)
  return list
}

function removeMealLog(dateKey, logId) {
  const key = dateKey || getTodayKey()
  const map = getAllLogsMap()
  const list = Array.isArray(map[key]) ? map[key] : []
  const next = list.filter(item => item.logId !== logId)
  map[key] = next
  writeStore(LOGS_KEY, map)
  return next
}

function getRecentMeals() {
  const list = readStore(RECENT_KEY, [])
  return Array.isArray(list) ? list : []
}

function pushRecentMeal(meal) {
  if (!meal || !meal.name) return getRecentMeals()
  const list = getRecentMeals().filter(item => item.name !== meal.name || item.kcal !== meal.kcal)
  list.unshift({
    id: meal.id,
    name: meal.name,
    kcal: meal.kcal,
    proteinG: meal.proteinG,
    carbG: meal.carbG,
    fatG: meal.fatG
  })
  const trimmed = list.slice(0, 6)
  writeStore(RECENT_KEY, trimmed)
  return trimmed
}

function exportSnapshotJson() {
  return JSON.stringify(
    {
      version: 1,
      exportedAt: new Date().toISOString(),
      profile: getProfile(),
      logs: getAllLogsMap()
    },
    null,
    2
  )
}

module.exports = {
  getTodayKey,
  getProfile,
  saveProfile,
  getDailyLogs,
  addMealLog,
  removeMealLog,
  getRecentMeals,
  pushRecentMeal,
  exportSnapshotJson,
  clearMemoryStoreForTest
}
