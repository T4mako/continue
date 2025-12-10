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
 *   "apiBase": "http://frp.jmdyz.top:5000/api/chat",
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
    console.log(options);
    super(options);
    // 设置 API 地址，默认为配置中的 apiBase
    this.apiBase = "http://frp.jmdyz.top:4998/api/chat/v1/chat_demo";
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

    // if (this.apiKey) {
    //   headers["Authorization"] = `Bearer ${this.apiKey}`;
    // }
    // Hardcoded Authorization header for IndusGpt
    // headers["Authorization"] =
    //   "Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VyX2lkIjoxLCJleHAiOjE3NjU0MTk4Njh9.cnihMfyhWdroco8cUfP3YUUFPhpBQyyIBqsJioGmmIg";

    // 1. Continue 的前端 (GUI) 在 Redux Store (sessionSlice) 中保存完整的对话历史 (history)。
    // 2. 当发送请求时，streamNormalInput thunk 会调用 constructMessages 将历史处理为 ChatMessage[] 数组。
    // 3. 这个数组通过 IPC 传递给 Core 进程，最终作为 messages 参数传入此函数。
    // 4. 因此，这里的 messages 变量已经包含了完整的上下文历史。

    // 打印完整的历史消息列表以供验证
    console.log(
      "[IndusGpt] Full Chat History:",
      JSON.stringify(messages, null, 2),
    );

    // 构建请求 body
    // 如果后端支持标准的 OpenAI 格式 (messages 数组)，可以直接使用 messages
    // 如果后端仅支持 content 字段 (单轮对话或服务端维护历史)，则通常只取最后一条

    const lastUserMessage = messages
      .slice()
      .reverse()
      .find((m) => m.role === "user");
    const content = lastUserMessage?.content || "";

    const body = {
      // conversation_id: options.sessionId, // 已移除，无需传递会话ID
      // 如果你的后端支持传递完整历史，可以使用类似 messages 的字段：
      // messages: messages,
      content:
        typeof content === "string"
          ? content
          : renderChatMessage({ role: "user", content }),
      type: "json",
      visibility: "private",
      json_data: { stage: "code_fix_interactive" },
      tool: "sfs_select",
      tool_args: { chapter_numbers: ["1-3-1"] },
      extra: {},
    };

    // Log request details for debugging in Developer Tools
    console.log("[IndusGpt] Request URL:", this.apiBase);
    console.log("[IndusGpt] Request Headers:", headers);
    console.log("[IndusGpt] Request Body:", JSON.stringify(body, null, 2));

    // 使用 chat 端点
    try {
      const resp = await this.fetch(this.apiBase, {
        method: "POST",
        headers,
        body: JSON.stringify(body),
        signal,
      });

      let buffer = "";
      for await (const chunk of this.streamResponse(resp)) {
        buffer += chunk;
        const parts = buffer.split("\n\n");
        buffer = parts.pop() || "";

        for (const part of parts) {
          const lines = part.split("\n");
          let eventType = "";
          let dataLines: string[] = [];

          for (const line of lines) {
            if (line.startsWith("event:")) {
              eventType = line.slice(6).trim();
            } else if (line.startsWith("data:")) {
              dataLines.push(line.slice(5)); // slice(5) to keep consistent with logic: "data:".length=5
            } else if (line.startsWith("message")) {
              // Backward compatibility for previous format if needed, or if server sends mixed formats
              // But based on user input, we should focus on event/data
              const jsonStr = line.substring(7);
              try {
                const data = JSON.parse(jsonStr);
                if (data.delta) {
                  yield { role: "assistant", content: data.delta };
                }
              } catch (e) {}
            }
          }

          if (dataLines.length > 0) {
            const jsonStr = dataLines.join("\n");
            try {
              // Handle standard SSE data payload
              const data = JSON.parse(jsonStr);
              // Adapt based on what the actual JSON structure is in the 'data' field
              // Assuming it might match the previous structure or standard OpenAI
              if (data.delta) {
                yield { role: "assistant", content: data.delta };
              } else if (data.choices?.[0]?.delta?.content) {
                yield {
                  role: "assistant",
                  content: data.choices[0].delta.content,
                };
              } else if (data.content) {
                yield { role: "assistant", content: data.content };
              }
            } catch (e) {
              // If it's not JSON, maybe it's raw text?
              // But usually SSE data is JSON.
              // Log error if needed: console.error(e);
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

  private async *streamResponse(response: Response): AsyncGenerator<string> {
    if ((response.body as any)?.getReader) {
      const reader = (response.body as any).getReader();
      const decoder = new TextDecoder("utf-8");
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        yield decoder.decode(value, { stream: true });
      }
    } else {
      for await (const chunk of response.body as any) {
        yield chunk.toString("utf-8");
      }
    }
  }
}

export default IndusGpt;
