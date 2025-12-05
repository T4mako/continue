import { streamSse } from "@continuedev/fetch";
import { ChatMessage, CompletionOptions, LLMOptions } from "../../index.js";
import { renderChatMessage } from "../../util/messageContent.js";
import { BaseLLM } from "../index.js";

interface IndusGptOptions extends LLMOptions {
  apiBase?: string;
}

/**
 * IndusGpt LLM Provider
 *
 * 自定义 IndusGpt AI 模型集成
 * 基于 OpenAI 兼容接口
 *
 * 配置示例：
 * {
 *   "title": "IndusGpt",
 *   "provider": "indusgpt",
 *   "model": "indusgpt-model",
 *   "apiBase": "http://frp.jmdyz.top:5000/api",
 *   "apiKey": "sk-12345"
 * }
 */
class IndusGpt extends BaseLLM {
  static providerName = "indusgpt";

  get providerName(): string {
    return "indusgpt";
  }

  apiBase: string;

  constructor(options: IndusGptOptions) {
    super(options);
    // 设置 API 地址，默认为配置中的 apiBase
    this.apiBase =
      options.apiBase ||
      process.env.INDUSGPT_API_BASE ||
      "http://frp.jmdyz.top:5000/api";
  }

  // 对话函数
  protected async *_streamChat(
    messages: ChatMessage[],
    signal: AbortSignal,
    options: CompletionOptions,
  ): AsyncGenerator<ChatMessage> {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };

    if (this.apiKey) {
      headers["Authorization"] = `Bearer ${this.apiKey}`;
    }

    // 构建请求 body - 兼容 OpenAI 格式
    const body = {
      model: this.model,
      messages: messages.map((msg) => ({
        role: msg.role,
        content:
          typeof msg.content === "string"
            ? msg.content
            : renderChatMessage(msg),
      })),
      stream: true,
      temperature: options.temperature ?? 0.7,
      max_tokens: options.maxTokens ?? 2048,
    };

    // 使用 chat 端点
    const endpoint = new URL("chat/", this.apiBase);

    try {
      const resp = await this.fetch(endpoint, {
        method: "POST",
        headers,
        body: JSON.stringify(body),
        signal,
      });
      for await (const chunk of streamSse(resp)) {
        if (chunk.data) {
          try {
            // 尝试解析 JSON 格式的响应
            const data = JSON.parse(chunk.data);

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
            // 处理其他可能的格式
            else if (data.content) {
              yield {
                role: "assistant",
                content: data.content,
              };
            }
          } catch (e) {
            // 如果解析失败，直接作为文本处理
            if (chunk.data !== "[DONE]") {
              yield {
                role: "assistant",
                content: chunk.data,
              };
            }
          }
        }
      }
    } catch (error) {
      if (signal.aborted) {
        throw new Error("Chat request was cancelled");
      }
      throw error;
    }
  }

  protected async *_streamComplete(
    prompt: string,
    signal: AbortSignal,
    options: CompletionOptions,
  ): AsyncGenerator<string> {
    // 对于完成模式，使用 chat 端点（转换为 chat 格式）
    for await (const message of this._streamChat(
      [{ role: "user", content: prompt }],
      signal,
      options,
    )) {
      if (typeof message.content === "string") {
        yield message.content;
      } else if (Array.isArray(message.content)) {
        yield renderChatMessage(message);
      }
    }
  }
}

export default IndusGpt;
