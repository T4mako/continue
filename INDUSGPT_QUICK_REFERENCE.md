# IndusGpt 集成 - 快速参考

## 📌 已做的修改（共 2 处）

### ✅ 修改 1：GUI Provider 配置

**文件：** `gui/src/pages/AddNewModel/configs/providers.ts`

在文件末尾（`tars` provider 后面）添加了 `indusgpt` provider 配置。

包含字段：

- API Base URL 输入框
- API Key 输入框
- 两个可选模型（IndusGpt Model 和 Autodetect）

---

### ✅ 修改 2：GUI Model 配置

**文件：** `gui/src/pages/AddNewModel/configs/models.ts`

在 `AUTODETECT` 模型后面添加了 `indusgptModel` 定义。

配置：

- 模型名称：`indusgpt-model`
- 上下文长度：8192 tokens
- 标题：`IndusGpt Model`

---

## 🚀 快速测试

```bash
# 1. 构建 GUI
cd gui && npm run build

# 2. 构建扩展
cd ../extensions/vscode && npm run package

# 3. 按 F5 打开开发宿主测试
# 或在扩展开发宿主中安装 .vsix 文件
```

---

## 🔍 验证清单

- [ ] `gui/src/pages/AddNewModel/configs/providers.ts` 中有 `indusgpt` 对象
- [ ] `gui/src/pages/AddNewModel/configs/models.ts` 中有 `indusgptModel` 对象
- [ ] `core/llm/llms/IndusGpt.ts` 存在且实现完整
- [ ] `core/llm/llms/index.ts` 中导入了 `IndusGpt`
- [ ] GUI 构建无错误
- [ ] 扩展构建无错误

---

## 💡 用户工作流

1. **点击 "Add Model"**
2. **从列表选择 "IndusGpt"**
3. **填写：**
   - API Base: `http://frp.jmdyz.top:5000/api`
   - API Key: 你的密钥
4. **选择模型**
5. **点击 "Add Model"**
6. **配置完成！** ✅

---

## 📝 配置示例

```json
{
  "provider": "indusgpt",
  "model": "indusgpt-model",
  "apiBase": "http://frp.jmdyz.top:5000/api",
  "apiKey": "sk-..."
}
```

---

## 🎯 核心概念

| 层级       | 文件位置                         | 用途                    |
| ---------- | -------------------------------- | ----------------------- |
| **Core**   | `core/llm/llms/IndusGpt.ts`      | LLM 实现（与 IDE 无关） |
| **GUI**    | `gui/src/pages/.../providers.ts` | UI 中的 Provider 列表   |
| **GUI**    | `gui/src/pages/.../models.ts`    | UI 中的 Model 选项      |
| **Config** | `config.json`                    | 用户保存的配置          |

---

## ⚡ 常见操作

### 添加新字段到表单

编辑 `providers.ts` 中的 `collectInputFor` 数组：

```typescript
{
  inputType: "text",  // 或 "password", "number" 等
  key: "fieldName",
  label: "Field Label",
  placeholder: "Example...",
  required: true,
}
```

### 支持多个模型

在 `models.ts` 中定义新模型，在 `providers.ts` 的 `packages` 数组中引用。

### 更换图标

将 `icon: "openai.png"` 改为你的图标名称，图标应放在 `gui/public/logos/`

---

## 🐛 调试

**VSCode 中查看错误：**

1. 打开开发宿主 (F5)
2. `Ctrl+Shift+P` → "Show Logs" → "Continue"
3. 查看错误信息

**检查配置是否生效：**

```bash
cat ~/.continue/config.json  # macOS/Linux
cat %USERPROFILE%\.continue\config.json  # Windows
```

---

**完成！现在可以开始使用 IndusGpt 了。** 🎉
