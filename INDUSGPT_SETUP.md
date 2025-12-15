# IndusGpt 集成指南

## 修改说明

我已经为你创建了完整的 IndusGpt 支持，只需修改了以下文件：

### 1. **新建文件**：`core/llm/llms/IndusGpt.ts`

这是 IndusGpt 的自定义 LLM 提供商实现。

**关键特性**：

- ✅ 兼容 OpenAI 流式接口格式
- ✅ 支持 Server-Sent Events (SSE) 响应
- ✅ 自动处理流式数据解析
- ✅ 支持自定义 delta 格式

**代码位置**：`e:\Study\=Master\project\DSGPT\IndusGPT-plugin\continue\core\llm\llms\IndusGpt.ts`

### 2. **修改文件**：`core/llm/llms/index.ts`

**改动内容**：

- 导入 IndusGpt 类：`import IndusGpt from "./IndusGpt";`
- 将 IndusGpt 添加到 `LLMClasses` 数组中（最后一行）

**这让 Continue 框架能识别 "indusgpt" provider**

### 3. **修改文件**：`config.json`

**改动内容**：

```json
{
  "models": [
    {
      "title": "IndusGpt",
      "provider": "indusgpt", // ← 使用自定义 provider
      "model": "indusgpt-model",
      "apiBase": "http://frp.jmdyz.top:5000/api",
      "apiKey": "sk-12345"
    }
  ]
}
```

---

## 🚀 如何使用

### 方式 1：通过 config.json 配置（推荐）

在项目根目录的 `config.json` 中添加：

```json
{
  "models": [
    {
      "title": "My IndusGpt",
      "provider": "indusgpt",
      "model": "your-model-name",
      "apiBase": "http://frp.jmdyz.top:5000/api",
      "apiKey": "sk-12345"
    }
  ]
}
```

### 方式 2：通过用户配置文件

创建 `~/.continue/config.json`：

```json
{
  "models": [
    {
      "title": "IndusGpt",
      "provider": "indusgpt",
      "model": "indusgpt-model",
      "apiBase": "http://frp.jmdyz.top:5000/api",
      "apiKey": "sk-12345"
    }
  ]
}
```

### 方式 3：通过环境变量

```bash
export INDUSGPT_API_BASE="http://frp.jmdyz.top:5000/api"
export INDUSGPT_API_KEY="sk-12345"
```

---

## 📝 IndusGpt.ts 详解

### 核心方法：`_streamChat`

这是处理 AI 对话的核心逻辑。它：

1. **构建请求**

   ```typescript
   const body = {
     model: this.model,
     messages: messages, // 对话历史
     stream: true, // 启用流式响应
     temperature: 0.7, // 模型参数
     max_tokens: 2048,
   };
   ```

2. **发送到后端**

   ```typescript
   const url = `${this.apiBase}/chat/`;
   // 使用 POST 请求，带 Authorization header
   ```

3. **处理流式响应**
   ```typescript
   for await (const chunk of await streamSse(...)) {
     // 解析 JSON 数据
     // 从 delta 字段提取文本
     // yield ChatMessage
   }
   ```

### 支持的响应格式

IndusGpt 自动识别和处理以下响应格式：

#### 格式 1：OpenAI 标准格式

```json
{
  "choices": [
    {
      "delta": {
        "content": "响应文本"
      }
    }
  ]
}
```

#### 格式 2：自定义格式（带 stage）

```json
{
  "stage": "code_fix_interactive",
  "delta": "响应文本"
}
```

#### 格式 3：简单格式

```json
{
  "content": "响应文本"
}
```

---

## 🧪 测试集成

### 步骤 1：构建项目

```bash
npm run tsc:watch
```

检查是否有编译错误。

### 步骤 2：启动调试

在 VS Code 中：

- 按 `F5` 启动调试
- 会打开一个新的 VS Code 窗口

### 步骤 3：验证模型加载

1. 打开命令面板：`Ctrl+Shift+P`
2. 搜索 "Continue: Settings"
3. 查看模型列表中是否显示 "IndusGpt"

### 步骤 4：测试对话

1. 打开 Continue 侧边栏
2. 在模型下拉菜单中选择 "IndusGpt"
3. 输入一条消息，看是否能正常对话

---

## 🐛 常见问题

### Q1：模型在下拉菜单中不显示？

**A**：检查以下几点：

1. 重新编译：`npm run tsc:watch`
2. 检查 `IndusGpt.ts` 中的 `providerName` 是否为 "indusgpt"
3. 检查 `config.json` 中的 `provider` 是否为 "indusgpt"
4. 重启 VS Code 扩展（按 F5）

### Q2：显示 "Unknown LLM provider type"？

**A**：说明 IndusGpt 类没有被正确注册。检查：

1. `IndusGpt.ts` 是否被创建
2. `index.ts` 中是否导入了 IndusGpt
3. `LLMClasses` 数组中是否包含 IndusGpt

### Q3：对话时显示错误？

**A**：可能是：

1. API Key 不正确 - 检查 `config.json` 中的 apiKey
2. API Base URL 不正确 - 检查 apiBase 是否可访问
3. 后端返回格式不匹配 - 修改 `IndusGpt.ts` 中的响应解析逻辑

### Q4：如何修改响应格式解析？

**A**：编辑 `IndusGpt.ts` 中的 `_streamChat` 方法，在这部分：

```typescript
// 处理 OpenAI 标准格式
if (data.choices?.[0]?.delta?.content) {
  yield {
    role: "assistant",
    content: data.choices[0].delta.content,
  };
}
// 处理自定义格式（带 stage 和 delta）
else if (data.delta) {
  yield {
    role: "assistant",
    content: data.delta,
  };
}
```

---

## 📚 扩展功能

### 添加其他方法支持

如果需要支持完成模式（Completions），可以修改 `_streamComplete` 方法。

### 添加模型列表支持

如果想动态获取可用模型列表，可以添加：

```typescript
async listModels(): Promise<string[]> {
  const response = await this.fetch(
    `${this.apiBase}/models`,
    {
      headers: {
        "Authorization": `Bearer ${this.apiKey}`
      }
    }
  );
  const data = await response.json();
  return data.data.map((m: any) => m.id);
}
```

### 添加嵌入模型支持

如果需要使用 IndusGpt 作为嵌入模型，可以实现 `embed` 方法。

---

## 🎯 总结

你已经成功创建了一个完整的 IndusGpt 插件！

**已完成**：

- ✅ 创建 IndusGpt LLM 提供商类
- ✅ 注册到 Continue 框架
- ✅ 配置 config.json
- ✅ 支持流式响应

**下一步**：

1. 运行项目测试
2. 根据需要调整响应格式解析
3. 添加更多功能（模型列表、嵌入等）

有任何问题，随时问我！

---

## 文件变更清单

```
创建：
  - core/llm/llms/IndusGpt.ts       (新的 LLM 提供商)

修改：
  - core/llm/llms/index.ts          (导入 + 注册)
  - config.json                     (配置 IndusGpt)
```
