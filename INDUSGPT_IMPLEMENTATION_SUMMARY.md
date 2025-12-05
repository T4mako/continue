# IndusGpt Provider 实现总结

## 🎯 目标

在 Continue 插件中添加 IndusGpt 作为可选的 LLM Provider，用户可以通过 "Add Model" UI 选择并配置。

---

## ✅ 已完成的修改

### 1️⃣ Core 层（无需修改）

**状态：** ✅ 已完成

`core/llm/llms/IndusGpt.ts` - 已实现完整的 LLM Provider

- 继承 `BaseLLM` 类
- 实现 OpenAI 兼容的 Chat API
- 支持 API Key 和 API Base URL 配置
- 自动处理多种 SSE 响应格式

`core/llm/llms/index.ts` - 已导出

- IndusGpt 已在 `LLMClasses` 数组中

---

### 2️⃣ GUI 配置修改

#### 文件 A：`gui/src/pages/AddNewModel/configs/providers.ts`

**修改内容：** 在 `providers` 对象末尾添加了 `indusgpt` provider 配置

```typescript
indusgpt: {
  title: "IndusGpt",
  provider: "indusgpt",
  icon: "openai.png",  // 临时使用 OpenAI 图标
  description: "Use IndusGpt API for internal AI models",
  longDescription:
    "IndusGpt provides access to internal custom AI models. Requires an API key and API Base URL.",
  tags: [ModelProviderTags.RequiresApiKey],
  collectInputFor: [
    {
      inputType: "text",
      key: "apiBase",
      label: "API Base",
      placeholder: "e.g. http://frp.jmdyz.top:5000/api",
      required: true,
    },
    {
      inputType: "text",
      key: "apiKey",
      label: "API Key",
      placeholder: "Enter your IndusGpt API key",
      required: true,
    },
    ...completionParamsInputsConfigs,
  ],
  packages: [
    models.indusgptModel,
    {
      ...models.AUTODETECT,
      params: {
        ...models.AUTODETECT.params,
        title: "IndusGpt",
      },
    },
  ],
}
```

**包含的字段：**

- `title`: UI 中显示的名称
- `provider`: Core 中的 provider 标识符
- `icon`: UI 中使用的图标
- `description`: 简短描述
- `longDescription`: 详细说明
- `tags`: 标签（如需要 API Key）
- `collectInputFor`: 用户需要填写的表单字段
- `packages`: 可选择的 model 列表

---

#### 文件 B：`gui/src/pages/AddNewModel/configs/models.ts`

**修改内容：** 在 `models` 对象中添加了 `indusgptModel` 定义

```typescript
indusgptModel: {
  title: "IndusGpt Model",
  description: "IndusGpt internal AI model",
  params: {
    model: "indusgpt-model",
    contextLength: 8192,
    title: "IndusGpt Model",
  },
  isOpenSource: false,
}
```

**params 说明：**

- `model`: 模型标识符（发送到 API）
- `contextLength`: 最大上下文长度
- `title`: 显示名称

---

## 🔄 数据流

```
┌─────────────────────────────┐
│   用户 UI                    │
│   "Add Model" 按钮           │
└────────────┬────────────────┘
             │
             ▼
┌─────────────────────────────────────────┐
│  AddModelForm.tsx                       │
│  1. 显示 Provider 列表                   │
│     → 从 providers.ts 加载               │
│  2. 用户选择 "IndusGpt"                  │
│  3. 显示相应的表单字段                   │
│     → 从 providers[indusgpt]            │
│       .collectInputFor 加载              │
└────────────┬────────────────────────────┘
             │
             ▼
┌─────────────────────────────────────────┐
│  用户填写表单                            │
│  • API Base: http://...                 │
│  • API Key: sk-...                      │
│  • Model: indusgpt-model (自动)         │
│  • 其他参数                              │
└────────────┬────────────────────────────┘
             │
             ▼
┌─────────────────────────────────────────┐
│  config/addModel 消息                   │
│  {                                      │
│    provider: "indusgpt",                │
│    model: "indusgpt-model",             │
│    apiBase: "http://...",               │
│    apiKey: "sk-...",                    │
│    ...                                  │
│  }                                      │
└────────────┬────────────────────────────┘
             │
             ▼
┌─────────────────────────────────────────┐
│  config.json 保存                       │
│  {                                      │
│    "models": [{                         │
│      "title": "IndusGpt",               │
│      "provider": "indusgpt",            │
│      ...                                │
│    }]                                   │
│  }                                      │
└────────────┬────────────────────────────┘
             │
             ▼
┌─────────────────────────────────────────┐
│  llmFromDescription()                   │
│  ↓                                      │
│  找到 IndusGpt 类                       │
│  ↓                                      │
│  创建实例                               │
│  ↓                                      │
│  发送 API 请求                          │
└─────────────────────────────────────────┘
```

---

## 🧪 验证修改

### 步骤 1：检查 TypeScript 编译

```bash
# 检查 GUI
cd gui
npm run build

# 检查 VSCode 扩展
cd ../extensions/vscode
npm run esbuild

# 检查 Core
cd ../../core
npm run tsc:check
```

### 步骤 2：检查配置导入

验证 providers.ts 中的导入：

```bash
grep -n "import.*models" gui/src/pages/AddNewModel/configs/providers.ts
```

应该显示导入了 models 对象。

### 步骤 3：构建并测试

```bash
# 构建 VSCode 扩展包
cd extensions/vscode
npm run package

# 在扩展开发宿主中测试
# 按 F5 打开开发宿主
# 尝试 "Add Model"，选择 IndusGpt
```

---

## 📝 配置示例

### 用户最终配置（config.json）

```json
{
  "models": [
    {
      "title": "My IndusGpt",
      "provider": "indusgpt",
      "model": "indusgpt-model",
      "apiBase": "http://frp.jmdyz.top:5000/api",
      "apiKey": "sk-your-actual-key-here",
      "contextLength": 8192,
      "temperature": 0.7
    }
  ],
  "tabAutocompleteModel": {
    "title": "My IndusGpt",
    "provider": "indusgpt",
    "model": "indusgpt-model",
    "apiBase": "http://frp.jmdyz.top:5000/api",
    "apiKey": "sk-your-actual-key-here"
  }
}
```

---

## 🎨 自定义选项

### 添加 IndusGpt 品牌图标

1. 准备一个 PNG 图标（128x128 推荐）
2. 保存到 `gui/public/logos/indusgpt.png`
3. 在 `providers.ts` 中更新：
   ```typescript
   icon: "indusgpt.png",
   ```

### 修改表单字段

如果 IndusGpt API 需要额外参数，在 `providers.ts` 的 `collectInputFor` 中添加：

```typescript
collectInputFor: [
  {
    inputType: "text",
    key: "apiBase",
    label: "API Base",
    placeholder: "e.g. http://localhost:8000",
    required: true,
  },
  {
    inputType: "text",
    key: "apiKey",
    label: "API Key",
    required: true,
  },
  {
    inputType: "text",
    key: "customParam",
    label: "Custom Parameter",
    placeholder: "Optional parameter",
    required: false, // 可选
  },
  ...completionParamsInputsConfigs,
];
```

### 支持多个模型

在 `models.ts` 中添加更多模型：

```typescript
indusgptModelPro: {
  title: "IndusGpt Pro",
  description: "Advanced IndusGpt model",
  params: {
    model: "indusgpt-pro",
    contextLength: 16384,
    title: "IndusGpt Pro",
  },
  isOpenSource: false,
}
```

然后在 `providers.ts` 中引用：

```typescript
packages: [
  models.indusgptModel,
  models.indusgptModelPro,  // 添加这里
  { ...models.AUTODETECT, ... }
]
```

---

## ⚠️ 常见问题

### Q1: 为什么选择 "Add Model" 后看不到 IndusGpt？

**检查清单：**

1. ✅ 修改了 `providers.ts` 吗？
2. ✅ 修改了 `models.ts` 吗？
3. ✅ 重新构建了 GUI？`npm run build` in `gui/`
4. ✅ 重新构建了扩展？`npm run package` in `extensions/vscode/`
5. ✅ 重新加载了开发宿主？`Cmd+R` (Mac) 或 `Ctrl+R` (Windows)

### Q2: 拼写错误导致的问题

确保以下名称一致：

- Provider: `"indusgpt"` (小写，无空格)
- Model key: `models.indusgptModel`
- Model id: `"indusgpt-model"`

### Q3: 图标显示不正确

- 确保图标文件在 `gui/public/logos/` 目录
- 确保文件名与 `icon: "filename.png"` 匹配
- 清除浏览器缓存

---

## 📦 发布准备

### 1️⃣ 更新版本号

在 `extensions/vscode/package.json` 中：

```json
"version": "X.Y.Z"
```

### 2️⃣ 更新 CHANGELOG

添加 IndusGpt 支持的变更说明。

### 3️⃣ 添加 IndusGpt 图标

为专业性，添加 IndusGpt 品牌图标到 `gui/public/logos/indusgpt.png`。

### 4️⃣ 构建最终版本

```bash
cd extensions/vscode
npm run package
```

生成的 `.vsix` 文件可发布到 VSCode 市场。

---

## 🔗 相关链接

- **Core 实现：** `core/llm/llms/IndusGpt.ts`
- **Core 导出：** `core/llm/llms/index.ts`
- **GUI Provider 配置：** `gui/src/pages/AddNewModel/configs/providers.ts`
- **GUI Model 配置：** `gui/src/pages/AddNewModel/configs/models.ts`
- **UI 组件：** `gui/src/forms/AddModelForm.tsx`
- **用户文档：** `INDUSGPT_PROVIDER_CONFIG.md`

---

## ✨ 完成

所有必要的修改已完成。IndusGpt 现在可作为 Continue 中的可选 Provider 选择！

**下一步：**

1. 构建扩展：`npm run package` in `extensions/vscode/`
2. 在开发宿主中测试
3. 获取用户反馈
4. 发布到 VSCode 市场
