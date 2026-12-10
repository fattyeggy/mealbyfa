# 发福营养签（fafood-label）

`mealbyfa` 的伴生小程序：餐盒贴纸扫码 → 看这一餐的热量/P/C/F → 30 秒建档看每日目标。

**产品归属 mealbyfa，发布用独立个人主体小程序。**

## 目录边界

| 目录 | 用途 | 微信平台 |
| --- | --- | --- |
| `extras/fafood-label/miniapp_fafood` | 个人版原生小程序 | **只上传这个目录，用个人主体 AppID** |
| `extras/fafood-label/tools` | 小程序码生成、热敏贴纸排版 | 本地工具，不上传小程序 |
| `miniapp/`（仓库根目录） | 饭店版 UniApp 小程序 | 企业主体 AppID，**不要上传到个人版** |

## 首次使用

1. 把 `miniapp_fafood/project.config.json` 的 `"appid": "touristappid"` 改成个人主体正式 AppID；
2. 微信开发者工具导入 `extras/fafood-label/miniapp_fafood`；
3. 不要打开/上传仓库根目录的 `miniapp/` 到这个 AppID；
4. 上传版本、提交审核、发布。

## 版本管理

- 发福营养签（个人 AppID）：只从 `extras/fafood-label/miniapp_fafood` 上传；
- 发发的餐（企业 AppID）：只从 `miniapp/` 构建产物上传；
- 两个 AppID 的代码包、体验版、正式版不要混。

## 工具

```bash
# 体验版二维码（发布前测试）
python3 tools/generate_wxacode.py --scene 001 --env trial --out ./test_001.png

# 热敏贴纸
open tools/fafood_label_printer.html
```

二维码生成需要环境变量 `WX_APPID`、`WX_APPSECRET`，只在本机设置，不写进小程序代码。
