# 小窝小手机

基于 Vue 3 + Vite + Tailwind CSS + Three.js 构建的互动小手机与 3D 小岛应用。所有数据默认保存在浏览器本地 `localStorage` 中，克隆仓库后即可直接运行或部署至 Netlify。

## 本地运行

```bash
npm install
npm run dev
```

默认开发服务器端口为 `3000`。

## 构建生产版本

```bash
npm run build
```

构建产物输出至 `dist/` 目录，可使用 `npm run preview` 本地预览。

## 一键部署到 Netlify

仓库根目录已内置 `netlify.toml`（已配置构建命令 `npm run build`、发布目录 `dist` 与 SPA 路由重定向）：

1. 将代码推送到你的 GitHub 仓库。
2. 在 Netlify 控制台选择 **Add new site -> Import an existing project** 并关联该仓库。
3. Netlify 会自动读取 `netlify.toml` 配置，直接点击 **Deploy site** 即可完成部署。

## API 配置说明

应用内置的聊天、剧情、圈子动态与 AI 配图能力均在前端直接请求用户自定义的兼容接口：

- 进入桌面 **设置 -> 聊天 API** 填写接口地址、API Key 与模型名称。
- 如需开启 AI 生成配图，可继续在 **设置 -> 绘图 API** 中启用并配置生图接口。
