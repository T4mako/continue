# IndusGpt 集成架构图

## 🏗️ 系统架构

```
┌─────────────────────────────────────────────────────────────────┐
│                     Continue IDE Extensions                      │
│  ┌──────────────┐         ┌──────────────┐    ┌──────────────┐ │
│  │  VSCode Ext  │         │ IDEA Plugin  │    │  Other IDEs  │ │
│  └──────┬───────┘         └──────┬───────┘    └──────┬───────┘ │
│         │                        │                   │          │
│         └────────────────┬───────┴───────────────────┘          │
│                          │                                       │
└──────────────────────────┼───────────────────────────────────────┘
                           │
                           ▼
        ┌──────────────────────────────────────────┐
        │     Continue Core (@continuedev/core)   │
        │  TypeScript/JavaScript Implementation  │
        │                                         │
        │  ┌────────────────────────────────────┐ │
        │  │   LLM Provider Classes             │ │
        │  │  ┌──────────────────────────────┐ │ │
        │  │  │  IndusGpt extends BaseLLM    │ │ │
        │  │  │  ✓ apiBase: string           │ │ │
        │  │  │  ✓ apiKey: string            │ │ │
        │  │  │  ✓ _streamChat()             │ │ │
        │  │  │  ✓ _streamComplete()         │ │ │
        │  │  │  ✓ OpenAI compatible         │ │ │
        │  │  └──────────────────────────────┘ │ │
        │  │  (+ 50+ 其他 providers)           │ │
        │  └────────────────────────────────────┘ │
        │                                         │
        │  ┌────────────────────────────────────┐ │
        │  │   LLM Registry (llmFromDescription)│ │
        │  │   查找并创建 LLM 实例               │ │
        │  └────────────────────────────────────┘ │
        └──────────────────────────────────────────┘
                           │
         ┌─────────────────┼─────────────────┐
         │                 │                 │
         ▼                 ▼                 ▼
    ┌─────────┐       ┌─────────┐       ┌─────────┐
    │  Chat   │       │  Edit   │       │  Agent  │
    └────┬────┘       └────┬────┘       └────┬────┘
         │                 │                 │
         └─────────────────┼─────────────────┘
                           │
                ┌──────────┴──────────┐
                │                     │
                ▼                     ▼
         ┌────────────────┐   ┌────────────────┐
         │  config.json   │   │  UI Settings   │
         │  保存用户配置  │   │  (providers)   │
         └────────────────┘   └────────────────┘
```

---

## 🔄 UI 数据流

```
┌─────────────────────────────────────────────────────┐
│  GUI Layer (React)                                  │
│  gui/src/pages/AddNewModel/                         │
│                                                     │
│  ┌─────────────────────────────────────────────┐  │
│  │ AddModelForm.tsx                            │  │
│  │ • 显示 Provider 列表                         │  │
│  │ • 显示 Model 列表                           │  │
│  │ • 显示输入表单                               │  │
│  └──────────────────┬──────────────────────────┘  │
│                     │                              │
└─────────────────────┼──────────────────────────────┘
                      │ 加载数据
                      │
        ┌─────────────┼─────────────┐
        │             │             │
        ▼             ▼             ▼
   ┌────────┐  ┌────────┐  ┌────────────┐
   │Provider│  │ Models │  │Form Fields │
   │ List   │  │ List   │  │Config      │
   └────┬───┘  └────┬───┘  └────────────┘
        │           │
        └─────┬─────┘
              │
              ▼
   providers.ts / models.ts
   
   providers.ts:
   {
     indusgpt: {
       title: "IndusGpt",
       provider: "indusgpt",
       collectInputFor: [
         { key: "apiBase", ... },
         { key: "apiKey", ... },
         ...completionParamsInputsConfigs
       ],
       packages: [
         models.indusgptModel,
         models.AUTODETECT
       ]
     }
   }
   
   models.ts:
   {
     indusgptModel: {
       title: "IndusGpt Model",
       params: {
         model: "indusgpt-model",
         contextLength: 8192
       }
     }
   }
```

---

## 📝 用户配置到 API 请求的映射

```
┌────────────────────────────────┐
│  用户在 UI 中填写的表单        │
├────────────────────────────────┤
│ Provider: IndusGpt             │
│ API Base: http://example:5000  │
│ API Key: sk-12345              │
│ Temperature: 0.7               │
│ Max Tokens: 2048               │
└────────────┬───────────────────┘
             │ onSubmit()
             ▼
   ┌──────────────────────┐
   │  config/addModel     │
   │  ideMessenger.post   │
   └──────────┬───────────┘
              │
              ▼
   ┌──────────────────────────────┐
   │  config.json 保存             │
   ├──────────────────────────────┤
   │ {                             │
   │   "models": [{               │
   │     "title": "IndusGpt",      │
   │     "provider": "indusgpt",   │
   │     "model": "indusgpt-model",│
   │     "apiBase": "http://...",  │
   │     "apiKey": "sk-12345",     │
   │     "temperature": 0.7,       │
   │     "maxTokens": 2048         │
   │   }]                          │
   │ }                             │
   └──────────┬───────────────────┘
              │
              ▼
   ┌────────────────────────────────┐
   │ llmFromDescription()           │
   │ (core/llm/llms/index.ts)       │
   │ • 查找 provider: "indusgpt"    │
   │ • 找到 IndusGpt 类             │
   │ • 创建实例                      │
   └──────────┬─────────────────────┘
              │
              ▼
   ┌─────────────────────────────────────┐
   │ new IndusGpt({                      │
   │   model: "indusgpt-model",          │
   │   apiBase: "http://example:5000",   │
   │   apiKey: "sk-12345",               │
   │   temperature: 0.7,                 │
   │   maxTokens: 2048                   │
   │ })                                  │
   └──────────┬──────────────────────────┘
              │
              ▼ 用户发送消息时
   ┌─────────────────────────────────────┐
   │ _streamChat(messages, signal, opts) │
   └──────────┬──────────────────────────┘
              │
              ▼
   ┌─────────────────────────────────────┐
   │ HTTP POST 请求                      │
   │                                     │
   │ POST http://example:5000/api/chat/  │
   │ Authorization: Bearer sk-12345      │
   │ Content-Type: application/json      │
   │                                     │
   │ {                                   │
   │   "model": "indusgpt-model",        │
   │   "messages": [...],                │
   │   "stream": true,                   │
   │   "temperature": 0.7,               │
   │   "max_tokens": 2048                │
   │ }                                   │
   └──────────┬──────────────────────────┘
              │
              ▼
   ┌─────────────────────────────────────┐
   │ SSE 流式响应处理                    │
   │                                     │
   │ streamSse(resp) →                   │
   │ • 解析 JSON                         │
   │ • 兼容多种响应格式                   │
   │ • yield ChatMessage                 │
   └──────────┬──────────────────────────┘
              │
              ▼
   ┌─────────────────────────────────────┐
   │ UI 实时显示流式内容                 │
   └─────────────────────────────────────┘
```

---

## 🔌 文件间的依赖关系

```
config.json (用户配置)
    │
    └─► core/llm/llms/index.ts
            │
            ├─► core/llm/llms/IndusGpt.ts (✅ 已实现)
            │       │
            │       ├─► core/llm/index.ts (BaseLLM)
            │       └─► core/util/messageContent.ts
            │
            ├─► core/llm/llms/Anthropic.ts
            ├─► core/llm/llms/OpenAI.ts
            └─► ... (50+ 其他 providers)

gui/src/pages/AddNewModel/
    │
    ├─► AddModelForm.tsx
    │       │
    │       └─► configs/
    │               │
    │               ├─► providers.ts (✅ 已修改)
    │               │       │
    │               │       └─ indusgpt 配置
    │               │
    │               └─► models.ts (✅ 已修改)
    │                       │
    │                       └─ indusgptModel 定义
    │
    └─► ModelSelectionListbox.tsx

extensions/vscode/
    │
    └─► 打包 GUI + Core + Binary
            │
            └─► 输出 .vsix 文件
                    │
                    └─► 用户安装
```

---

## 🎯 关键类和接口

```
┌─────────────────────────────────────┐
│ BaseLLM (Abstract Class)            │
├─────────────────────────────────────┤
│ + model: string                     │
│ + apiKey: string                    │
│ + apiBase?: string                  │
│ # _streamChat(...): AsyncGenerator  │
│ # _streamComplete(...): AsyncGenerator│
└──────────────────┬──────────────────┘
                   │ extends
                   │
┌─────────────────────────────────────┐
│ IndusGpt                            │
├─────────────────────────────────────┤
│ - apiBase: string                   │
│ + providerName: string = "indusgpt" │
│ + _streamChat(...): AsyncGenerator  │
│ + _streamComplete(...): AsyncGenerator│
├─────────────────────────────────────┤
│ 构造参数:                            │
│ {                                   │
│   model: string                     │
│   apiBase?: string                  │
│   apiKey: string                    │
│   temperature?: number              │
│   maxTokens?: number                │
│ }                                   │
└─────────────────────────────────────┘

ProviderInfo (GUI)
├─ title: string              // "IndusGpt"
├─ provider: string           // "indusgpt"
├─ icon?: string              // "openai.png"
├─ description: string        // 简短描述
├─ longDescription?: string   // 详细描述
├─ tags?: string[]            // [ModelProviderTags.RequiresApiKey]
├─ collectInputFor?: InputDescriptor[]  // 表单字段
└─ packages: ModelPackage[]   // 可选择的模型

ModelPackage (GUI)
├─ title: string              // "IndusGpt Model"
├─ description: string
├─ params: {
│  ├─ model: string           // "indusgpt-model"
│  ├─ contextLength: number   // 8192
│  └─ ...其他参数
│  }
└─ isOpenSource: boolean
```

---

## 🔐 认证流程

```
┌─────────────┐
│ API Key    │
│ "sk-12345" │
└────┬────────┘
     │ 存储在 config.json
     │
     ▼
┌──────────────────────┐
│ IndusGpt 实例初始化  │
│ constructor(options)│
│ this.apiKey = ...  │
└────┬─────────────────┘
     │
     ▼
┌──────────────────────────────┐
│ 构造请求时                   │
│ headers["Authorization"] =   │
│   `Bearer ${this.apiKey}`    │
└────┬─────────────────────────┘
     │
     ▼
┌──────────────────────────────┐
│ HTTP 请求                   │
│ POST /chat/                 │
│ Authorization: Bearer ...   │
└──────────────────────────────┘
```

---

## 📊 完整流程总结

```
1. 用户打开 Continue
   ↓
2. 用户点击 "Add Model"
   ↓
3. UI 加载 providers.ts → 显示 Provider 列表
   ↓
4. 用户选择 "IndusGpt" → 加载 models.ts
   ↓
5. UI 显示表单字段 (collectInputFor)
   ↓
6. 用户填写：apiBase, apiKey, temperature 等
   ↓
7. 用户点击 "Add Model"
   ↓
8. 表单数据序列化为 JSON
   ↓
9. 发送 config/addModel 消息到 IDE
   ↓
10. IDE 保存到 config.json
    ↓
11. 用户在聊天中选择模型
    ↓
12. llmFromDescription() 创建 IndusGpt 实例
    ↓
13. 用户发送消息 → _streamChat() 调用
    ↓
14. HTTP POST 到 http://apiBase/chat/
    ↓
15. API 返回 SSE 流
    ↓
16. 解析响应 → yield ChatMessage
    ↓
17. UI 实时显示流式回复 ✅
```

---

## 🛠️ 构建与部署流程

```
开发代码修改
├─ gui/src/pages/AddNewModel/configs/providers.ts (✅)
├─ gui/src/pages/AddNewModel/configs/models.ts (✅)
└─ core/llm/llms/IndusGpt.ts (已完成)

        ↓

npm run build (gui/)
├─ 编译 TypeScript
├─ 处理 React 组件
└─ 生成 dist/

        ↓

npm run package (extensions/vscode/)
├─ 编译所有源代码
├─ 打包 GUI (dist/)
├─ 打包 Core 库
├─ 打包 Binary
└─ 生成 continue-X.X.X.vsix

        ↓

安装 .vsix
├─ F5 (开发宿主)
└─ 或在 VSCode 中手动安装

        ↓

测试功能
├─ 打开 Add Model
├─ 验证 IndusGpt 在列表中
├─ 填写配置信息
└─ 测试 Chat 功能

        ↓

发布到市场
├─ 更新版本号
├─ 更新 CHANGELOG
└─ vsce publish
```

---

这个架构确保了：
- ✅ **模块化**：Core 独立，IDE 特定实现分离
- ✅ **可扩展**：轻松添加新 Provider
- ✅ **可维护**：清晰的数据流和依赖关系
- ✅ **用户友好**：简单的配置 UI
- ✅ **鲁棒性**：支持多种 API 格式
