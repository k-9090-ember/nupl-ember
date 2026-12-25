# 长期未实现盈亏 · 中国A股

公开静态网站：https://nupl.us.ci/（备用地址：https://nupl-ember.pages.dev/）

展示上证指数、创业板指、科创50 的长期未实现盈亏代理指标历史走势。
纯静态页面（HTML/CSS/原生 JS + Canvas），无外部 CDN、字体或跟踪脚本。

## 指标口径

- 长期成本 = 155–1250 个交易日前窗口内的成交量加权平均收盘价
- 指标 =（收盘价 − 长期成本）/ 收盘价
- 这是代理估算，不是实际持仓成本，也不是官方 NUPL；三只指数历史长度与成分不同，不宜直接横向比较
- 指数收盘与成交量数据来自腾讯行情，新浪财经为备用源；A股交易日收盘后更新
- 页面彩色分区只是历史语境参考，不是买卖信号。数据仅供参考，不构成投资建议

## 目录

- `index.html` — 页面结构与文案
- `assets/style.css` — 样式（含深色模式、移动端布局）
- `assets/app.js` — 数据加载、卡片/切换按钮、Canvas 图表与悬停提示
- `assets/favicon.svg` — 站点图标
- `data/a-share.json` — 三只指数的完整历史序列（页面直接读取）
- `scripts/transform_data.py` — 把原始数据导出 JSON 转成 `data/a-share.json`
- `_headers` — Cloudflare Pages 缓存头（数据文件短缓存，保证同步后尽快看到新数据）

## 本地预览

```bash
python3 -m http.server 8000
# 打开 http://localhost:8000/
```

注意：直接双击用 `file://` 打开时浏览器会拦截数据文件读取，请用上面的本地服务器预览。

## 数据更新（同步流程）

上游空间在每个 A股交易日收盘后刷新数据。同步时：

1. 从上游导出原始 JSON（形如 `{"data": {"indices": [...]}}`，每只指数含 `code` / `name` / `points[]`，每点含 `date` / `close` / `cost` / `value`）
2. 转换并覆盖站点数据：

   ```bash
   python3 scripts/transform_data.py <raw-getdata.json> data/a-share.json
   ```

   脚本只保留上证指数 `sh000001`、创业板指 `sz399006`、科创50 `sh000688`，
   按日期排序并四舍五入（收盘/成本 2 位小数，指标 6 位小数），
   同时写入 `meta.generatedAt` 与 `meta.latestDate`，并打印每只指数的点数与最新值供核对。
3. 若 `data/a-share.json` 有变化，提交并推送；Cloudflare Pages 检测到新提交后自动重新发布。
   数据无变化（休市等）时不要提交空更新。
4. 发布后打开 https://nupl.us.ci/ 核对页面顶部最新数据日期与三张卡片数值，
   与上游最新值一致才算同步完成。

## 部署

Cloudflare Pages 连接本仓库即可：无构建命令，输出目录为仓库根目录。
不要把任何凭据提交到本仓库；本仓库只包含公开页面与公开数据。

by Ember
