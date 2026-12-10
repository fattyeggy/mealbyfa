const PRESET_MEALS = {
  '001': {
    id: '001',
    episode: 'EP01',
    name: '鸡胸芝士帕尼尼',
    skeleton: '冻恰巴塔 + 慢煮鸡胸 + 车打芝士',
    weightG: 320,
    kcal: 560,
    proteinG: 46,
    carbG: 52,
    fatG: 18,
    reheatMethod: '空气炸锅 / 烤箱',
    reheatTemp: 180,
    reheatMin: 6,
    reheatTip: '表面喷少许水，180°C 复烤 6 分钟，外脆内软。',
    note: '早训/午间主餐常备，高蛋白低负担。'
  },
  '002': {
    id: '002',
    episode: 'EP01',
    name: '泰式打抛牛肉饭',
    skeleton: '瘦牛肉碎 + 罗勒 + 米饭 + 煎蛋',
    weightG: 450,
    kcal: 590,
    proteinG: 44,
    carbG: 64,
    fatG: 17,
    reheatMethod: '微波炉',
    reheatTemp: 0,
    reheatMin: 2,
    reheatTip: '盖留缝高火 2 分钟，蛋液与酱汁拌匀再吃。',
    note: '晚间高碳补能餐，风味足、热量透明。'
  },
  '003': {
    id: '003',
    episode: 'EP02 休',
    name: '无油无糖恰巴塔（复烤份）',
    skeleton: '高筋面粉 + 75% 水合隔夜冷藏发酵',
    weightG: 110,
    kcal: 260,
    proteinG: 9,
    carbG: 52,
    fatG: 1,
    reheatMethod: '空气炸锅 / 烤箱',
    reheatTemp: 180,
    reheatMin: 6,
    reheatTip: '喷水后 180°C 复烤 6 分钟，可直接夹肉或单吃。',
    note: '休息日批量烘焙，干净碳水基底。'
  }
}

function getPresetMeal(id) {
  if (!id) return null
  const key = String(id).trim()
  return PRESET_MEALS[key] ? { ...PRESET_MEALS[key] } : null
}

function listPresetMeals() {
  return Object.keys(PRESET_MEALS).map(k => ({ ...PRESET_MEALS[k] }))
}

module.exports = {
  PRESET_MEALS,
  getPresetMeal,
  listPresetMeals
}
