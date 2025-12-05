# IndusGpt Provider 配置指南

## 📋 概述

本指南说明如何在 Continue 插件中配置 IndusGpt 作为 LLM Provider，使用户可以通过 UI "Add model" 功能选择并连接 IndusGpt。

---

## 🏗️ 架构说明

### Core 和 Extensions 的分层关系

```
┌─────────────────────────────────────────────┐
│           Core (@continuedev/core)          │
│  • IndusGpt.ts - LLM 实现 (Kotlin-like)    │
│  • Protocol / API 定义                      │
└─────────────────────────────────────────────┘
                    ▲
        ┌───────────┼───────────┐
        │           │           │
   ┌────┴────┐ ┌────┴────┐ ┌───┴────┐
   │ GUI     │ │VSCode   │ │ IDEA   │
   │Config   │ │UI Layer │ │Plugin  │
   └─────────┘ └─────────┘ └────────┘
```

**关键点：**

- **Core** 包含 LLM 实现逻辑（与 IDE 无关）
- **GUI/VSCode/IDEA** 是 IDE 特定的集成层
- GUI 配置文件定义了 UI 中可选择的 Provider 列表

---

## ✅ 配置完成清单

### 1️⃣ Core 层 - LLM 实现

**文件：** `core/llm/llms/IndusGpt.ts`

- ✅ 已实现 OpenAI 兼容接口
- ✅ 支持 API Key 和 API Base URL 配置
- ✅ 实现了 `_streamChat()` 和 `_streamComplete()` 方法
- ✅ 已在 `core/llm/llms/index.ts` 中导出

**当前配置支持：**

```typescript
interface IndusGptOptions extends LLMOptions {
  apiBase?: string; // 默认: http://frp.jmdyz.top:5000/api
}
```

### 2️⃣ GUI 层 - UI 配置

#### 添加的文件修改：

**文件 1：** `gui/src/pages/AddNewModel/configs/providers.ts`

```typescript
indusgpt: {
  title: "IndusGpt",
  provider: "indusgpt",
  description: "Use IndusGpt API for internal AI models",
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
    { ...models.AUTODETECT, params: { ...models.AUTODETECT.params, title: "IndusGpt" } },
  ],
}
```

**文件 2：** `gui/src/pages/AddNewModel/configs/models.ts`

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

---

## 🚀 使用流程

### 用户端（终端用户）

1. **打开 Continue 配置**

   - VS Code: `Ctrl+Shift+P` → "Continue: Open Config"
   - IDEA: 设置 → Continue

2. **添加 Model**

   - 点击 "Add Model" 按钮
   - 在 Provider 列表中选择 **"IndusGpt"**
   - 填写表单字段：
     - **API Base**: `http://frp.jmdyz.top:5000/api`
     - **API Key**: 你的 IndusGpt API 密钥

3. **选择 Model**

   - 选择 "IndusGpt Model" 或 "Autodetect"
   - 点击 "Add Model"

4. **验证配置**
   - 配置自动保存到 `config.json`
   - 可在聊天界面选择该模型

### config.json 示例

```json
{
  "models": [
    {
      "title": "IndusGpt",
      "provider": "indusgpt",
      "model": "indusgpt-model",
      "apiBase": "http://frp.jmdyz.top:5000/api",
      "apiKey": "sk-your-api-key-here"
    }
  ],
  "tabAutocompleteModel": {
    "title": "IndusGpt",
    "provider": "indusgpt",
    "model": "indusgpt-model",
    "apiBase": "http://frp.jmdyz.top:5000/api",
    "apiKey": "sk-your-api-key-here"
  }
}
```

---

## 🔧 开发者配置步骤

### 必要步骤

#### 步骤 1：验证 Core 实现

```bash
cd core
npm run tsc:check  # 检查 TypeScript 类型
```

#### 步骤 2：构建 GUI

```bash
cd gui
npm install
npm run build
```

#### 步骤 3：构建 VSCode 扩展

```bash
cd extensions/vscode
npm run package  # 生成 .vsix 文件
```

#### 步骤 4：在开发宿主中测试

- 按 `F5` 打开 VSCode 扩展开发宿主
- 尝试 "Add Model" 功能
- 验证 IndusGpt 在提供商列表中

### 可选：IDEA 插件配置

对于 IDEA 插件，配置已自动继承 Core 的实现。

构建 IDEA 插件：

```bash
cd extensions/intellij
./gradlew build        # 构建
./gradlew runIde       # 运行调试版本
```

---

## 🔌 API 兼容性

IndusGpt 实现假设你的 API 遵循 **OpenAI 兼容格式**：

### 请求格式

```bash
POST /chat/
Authorization: Bearer sk-...
Content-Type: application/json

{
  "model": "indusgpt-model",
  "messages": [
    { "role": "user", "content": "Hello" }
  ],
  "stream": true,
  "temperature": 0.7,
  "max_tokens": 2048
}
```

### 响应格式（SSE）

支持以下响应格式（自动适配）：

**格式 1：OpenAI 标准**

```json
{
  "choices": [
    {
      "delta": {
        "content": "response text"
      }
    }
  ]
}
```

**格式 2：自定义格式**

```json
{
  "delta": "response text",
  "stage": "processing"
}
```

**格式 3：通用格式**

```json
{
  "content": "response text"
}
```

---

## ⚙️ 高级配置

### 自定义 API 端点

如果 API 端点与默认路径不同，修改 `core/llm/llms/IndusGpt.ts`：

```typescript
class IndusGpt extends BaseLLM {
  // 修改这里
  protected async *_streamChat(...) {
    const endpoint = new URL("custom/endpoint/", this.apiBase);
    // ...
  }
}
```

### 自定义请求头

添加额外的请求头（如果需要）：

```typescript
const headers: Record<string, string> = {
  "Content-Type": "application/json",
  "X-Custom-Header": "value", // 添加这里
};
```

---

## 🐛 故障排除

### 问题 1：IndusGpt 不出现在提供商列表中

**检查清单：**

1. ✅ 是否修改了 `gui/src/pages/AddNewModel/configs/providers.ts`？
2. ✅ 是否修改了 `gui/src/pages/AddNewModel/configs/models.ts`？
3. ✅ 是否重新构建了 GUI？`npm run build` in `gui/`
4. ✅ 是否重新构建了扩展？`npm run package` in `extensions/vscode/`

### 问题 2：API 连接失败

**检查清单：**

1. ✅ API Base URL 是否正确？
2. ✅ API Key 是否有效？
3. ✅ API 服务器是否运行？
4. ✅ 查看 VSCode 输出面板了解错误信息

### 问题 3：模型选择不工作

**检查清单：**

1. ✅ 是否在 `models.ts` 中定义了模型？
2. ✅ 模型是否在 `providers.ts` 的 `packages` 数组中？
3. ✅ 是否有拼写错误？

---

## 📄 相关文件总结

| 文件                                             | 用途             | 修改状态  |
| ------------------------------------------------ | ---------------- | --------- |
| `core/llm/llms/IndusGpt.ts`                      | Core LLM 实现    | ✅ 已完成 |
| `core/llm/llms/index.ts`                         | 导出 LLM 类      | ✅ 已完成 |
| `gui/src/pages/AddNewModel/configs/providers.ts` | UI Provider 配置 | ✅ 已修改 |
| `gui/src/pages/AddNewModel/configs/models.ts`    | UI Model 配置    | ✅ 已修改 |
| `config.json`                                    | 用户配置文件     | 用户填写  |

---

## 📚 参考资源

- [Continue 文档 - Model Providers](https://docs.continue.dev/customize/model-providers)
- [OpenAI API 参考](https://platform.openai.com/docs/api-reference)
- Continue 源码：`core/llm/llms/` - 查看其他 provider 实现

---

## ✨ 下一步

1. **构建和测试**

   ```bash
   cd extensions/vscode && npm run package
   ```

2. **在 VS Code 中测试**

   - 按 F5 打开开发宿主
   - 尝试 "Add Model" 功能
   - 验证 IndusGpt 出现并可配置

3. **部署到生产**
   - 发布 VSCode 扩展
   - IDEA 插件同步更新（自动继承 Core 实现）

---

**配置完成！** 🎉 现在用户可以通过 UI 添加 IndusGpt 模型了。
