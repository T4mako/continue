import fs from "fs";
import path from "path";
// @ts-ignore
import { XMLParser } from "fast-xml-parser";
import yauzl from "yauzl";
import { ChatMessage, CompletionOptions, LLMOptions } from "../../index.js";
import { DebugLogger } from "../../util/debugUtils.js";
import { renderChatMessage } from "../../util/messageContent.js";
import { BaseLLM } from "../index.js";

// Helper function to extract images and text from docx
async function extractDocxContent(
  filePath: string,
): Promise<{ text: string; images: { buffer: Buffer; mimeType: string }[] }> {
  return new Promise((resolve, reject) => {
    if (!yauzl) {
      console.error(
        "[IndusGpt] yauzl library not found. Cannot extract content from docx.",
      );
      return resolve({ text: "", images: [] });
    }

    // Check if file exists
    if (!fs.existsSync(filePath)) {
      // If path is not absolute, try to find it relative to process.cwd()
      let absolutePath = path.resolve(process.cwd(), filePath);

      // Try to find in VS Code workspace folders (Dynamic import trick)
      if (!fs.existsSync(absolutePath)) {
        try {
          // @ts-ignore
          const vscode = require("vscode");
          if (vscode.workspace && vscode.workspace.workspaceFolders) {
            for (const folder of vscode.workspace.workspaceFolders) {
              const workspacePath = folder.uri.fsPath;
              const testPath = path.resolve(workspacePath, filePath);
              if (fs.existsSync(testPath)) {
                absolutePath = testPath;
                break;
              }
            }
          }
        } catch (e) {
          // vscode module not available or require failed
        }
      }

      if (!fs.existsSync(absolutePath)) {
        console.warn(`[IndusGpt] File not found: ${filePath}`);
        // Log directories checked for debugging
        console.warn(`[IndusGpt] Checked paths: 
          - ${filePath}
          - ${path.resolve(process.cwd(), filePath)}
          - (and workspace folders if available)`);
        return resolve({ text: "", images: [] });
      }
      filePath = absolutePath;
    }

    console.log(`[IndusGpt] 开始解析 DOCX 文件: ${filePath}`);

    const chunks: any = {};
    const mediaFiles: { [key: string]: Buffer } = {};
    const mediaMimeTypes: { [key: string]: string } = {};

    fs.readFile(filePath, (err, buffer) => {
      if (err) return reject(err);

      console.log(
        `[IndusGpt] 文件读取成功，大小: ${(buffer.length / 1024).toFixed(2)} KB`,
      );

      yauzl.fromBuffer(
        buffer,
        { lazyEntries: true },
        (err: any, zipfile: any) => {
          if (err) return reject(err);

          zipfile.readEntry();
          zipfile.on("entry", (entry: any) => {
            // console.log(`[IndusGpt] 发现 ZIP 条目: ${entry.fileName}`);

            if (
              entry.fileName === "word/document.xml" ||
              entry.fileName === "word/_rels/document.xml.rels"
            ) {
              zipfile.openReadStream(entry, (err: any, readStream: any) => {
                if (err) return reject(err);
                const fileChunks: Buffer[] = [];
                readStream.on("data", (chunk: Buffer) =>
                  fileChunks.push(chunk),
                );
                readStream.on("end", () => {
                  chunks[entry.fileName] = Buffer.concat(fileChunks);
                  console.log(
                    `[IndusGpt] 已提取: ${entry.fileName} (${chunks[entry.fileName].length} bytes)`,
                  );
                  zipfile.readEntry();
                });
              });
            } else if (entry.fileName.startsWith("word/media/")) {
              zipfile.openReadStream(entry, (err: any, readStream: any) => {
                if (err) return reject(err);
                const fileChunks: Buffer[] = [];
                readStream.on("data", (chunk: Buffer) =>
                  fileChunks.push(chunk),
                );
                readStream.on("end", () => {
                  const imgBuffer = Buffer.concat(fileChunks);
                  const fileName = path.basename(entry.fileName);
                  mediaFiles[fileName] = imgBuffer;

                  const ext = path.extname(fileName).toLowerCase().slice(1);
                  let mimeType = "image/jpeg";
                  if (ext === "png") mimeType = "image/png";
                  else if (ext === "gif") mimeType = "image/gif";
                  else if (ext === "webp") mimeType = "image/webp";
                  else if (ext === "svg") mimeType = "image/svg+xml";
                  mediaMimeTypes[fileName] = mimeType;

                  console.log(
                    `[IndusGpt] 已提取图片: ${fileName} (${mimeType}, ${(imgBuffer.length / 1024).toFixed(2)} KB)`,
                  );
                  zipfile.readEntry();
                });
              });
            } else {
              zipfile.readEntry();
            }
          });

          zipfile.on("end", () => {
            try {
              const documentXml = chunks["word/document.xml"]?.toString("utf8");
              const relsXml =
                chunks["word/_rels/document.xml.rels"]?.toString("utf8");

              if (!documentXml) {
                console.warn("[IndusGpt] 未找到 document.xml");
                return resolve({ text: "", images: [] });
              }

              // Parse XML
              const parser = new XMLParser({
                ignoreAttributes: false,
                attributeNamePrefix: "@_",
                preserveOrder: true,
                textNodeName: "#text",
                trimValues: false,
              });

              const docObj = parser.parse(documentXml);

              // Map relationships
              const relMap: { [key: string]: string } = {};
              if (relsXml) {
                const relsParser = new XMLParser({
                  ignoreAttributes: false,
                  attributeNamePrefix: "@_",
                });
                const relsObj = relsParser.parse(relsXml);
                const relationships = relsObj.Relationships?.Relationship;
                if (relationships) {
                  const rels = Array.isArray(relationships)
                    ? relationships
                    : [relationships];
                  for (const rel of rels) {
                    if (rel["@_Type"] && rel["@_Type"].endsWith("/image")) {
                      relMap[rel["@_Id"]] = path.basename(rel["@_Target"]);
                      console.log(
                        `[IndusGpt] 图片关系映射: ${rel["@_Id"]} -> ${path.basename(rel["@_Target"])}`,
                      );
                    }
                  }
                }
              }

              // Recursive function to process nodes
              let html = "";

              const findNode = (nodes: any[], tagName: string) => {
                if (!Array.isArray(nodes)) return null;
                for (const node of nodes) {
                  if (node[tagName]) return node[tagName];
                }
                return null;
              };

              const processRun = (runNodes: any[]) => {
                let runHtml = "";
                let styles: string[] = [];
                let text = "";

                // Find rPr (Run Properties)
                const rPr = findNode(runNodes, "w:rPr");
                if (rPr) {
                  for (const propObj of rPr) {
                    if (propObj["w:b"]) styles.push("font-weight: bold");
                    if (propObj["w:i"]) styles.push("font-style: italic");
                    if (propObj["w:u"])
                      styles.push("text-decoration: underline");
                    if (propObj["w:strike"])
                      styles.push("text-decoration: line-through");
                    if (propObj["w:color"]) {
                      const color = propObj["w:color"][0]?.[":@"]?.["@_val"];
                      if (color && color !== "auto")
                        styles.push(`color: #${color}`);
                    }
                    if (propObj["w:sz"]) {
                      const size = propObj["w:sz"][0]?.[":@"]?.["@_val"];
                      if (size)
                        styles.push(`font-size: ${parseInt(size) / 2}pt`);
                    }
                    if (propObj["w:shd"]) {
                      const fill = propObj["w:shd"][0]?.[":@"]?.["@_fill"];
                      if (fill && fill !== "auto")
                        styles.push(`background-color: #${fill}`);
                    }
                  }
                }

                // Find text or drawing
                for (const node of runNodes) {
                  if (node["w:t"]) {
                    const tNode = node["w:t"];
                    if (Array.isArray(tNode)) {
                      for (const child of tNode) {
                        if (child["#text"]) text += child["#text"];
                      }
                    }
                  } else if (node["w:drawing"]) {
                    const jsonStr = JSON.stringify(node["w:drawing"]);
                    const match =
                      /@_r:embed":"(rId\d+)"/.exec(jsonStr) ||
                      /@_embed":"(rId\d+)"/.exec(jsonStr);
                    if (match) {
                      const rId = match[1];
                      const imgFile = relMap[rId];
                      if (imgFile && mediaFiles[imgFile]) {
                        const mime = mediaMimeTypes[imgFile] || "image/jpeg";
                        const b64 = mediaFiles[imgFile].toString("base64");
                        text += `<img src="data:${mime};base64,${b64}" alt="Image" />`;
                        console.log(`[IndusGpt] 内嵌图片: ${imgFile} (${rId})`);
                      }
                    }
                  } else if (node["w:object"] || node["w:pict"]) {
                    // Ignore OLE objects and legacy pictures to prevent garbage characters
                    console.log(`[IndusGpt] Ignored w:object/w:pict node`);
                  }
                }

                if (text) {
                  // Filter out control characters that might look like garbage
                  // Keep only printable characters, newlines, tabs, and Chinese characters
                  text = text.replace(
                    /[^\x20-\x7E\x0A\x0D\t\u4e00-\u9fa5]/g,
                    "",
                  );

                  const styleStr =
                    styles.length > 0 ? ` style="${styles.join("; ")}"` : "";
                  runHtml += `<span${styleStr}>${text}</span>`;
                }
                return runHtml;
              };

              // Process Paragraph
              const processParagraph = (pNodes: any[]) => {
                let pStyles: string[] = [];

                const pPr = findNode(pNodes, "w:pPr");
                if (pPr) {
                  const jc = findNode(pPr, "w:jc");
                  if (jc && jc[0]?.[":@"]?.["@_val"]) {
                    pStyles.push(`text-align: ${jc[0][":@"]["@_val"]}`);
                  }
                }

                let contentHtml = "";
                for (const node of pNodes) {
                  if (node["w:r"]) {
                    contentHtml += processRun(node["w:r"]);
                  } else if (node["w:hyperlink"]) {
                    const linkContent = node["w:hyperlink"];
                    for (const linkNode of linkContent) {
                      if (linkNode["w:r"]) {
                        contentHtml += processRun(linkNode["w:r"]);
                      }
                    }
                  }
                }

                const styleStr =
                  pStyles.length > 0 ? ` style="${pStyles.join("; ")}"` : "";
                if (!contentHtml) contentHtml = "&nbsp;";
                return `<p${styleStr}>${contentHtml}</p>`;
              };

              // Process Table
              const processTable = (tblNodes: any[]) => {
                let tblHtml =
                  "<table border='1' style='border-collapse: collapse; width: 100%;'>";

                for (const node of tblNodes) {
                  if (node["w:tr"]) {
                    tblHtml += "<tr>";
                    const rowNodes = node["w:tr"];
                    for (const rowNode of rowNodes) {
                      if (rowNode["w:tc"]) {
                        tblHtml +=
                          "<td style='padding: 5px; border: 1px solid black;'>";
                        const cellNodes = rowNode["w:tc"];
                        for (const cellNode of cellNodes) {
                          if (cellNode["w:p"]) {
                            tblHtml += processParagraph(cellNode["w:p"]);
                          }
                        }
                        tblHtml += "</td>";
                      }
                    }
                    tblHtml += "</tr>";
                  }
                }
                tblHtml += "</table>";
                return tblHtml;
              };

              // Main loop
              if (docObj && Array.isArray(docObj)) {
                // Find w:document node
                let doc = findNode(docObj, "w:document");
                if (!doc) {
                  console.warn(
                    "[IndusGpt] w:document not found in root. Keys:",
                    docObj.map((o) => Object.keys(o)),
                  );
                  // Try to find without prefix
                  doc = findNode(docObj, "document");
                }

                if (doc) {
                  const body = findNode(doc, "w:body") || findNode(doc, "body");
                  if (body) {
                    for (const node of body) {
                      if (node["w:p"] || node["p"]) {
                        html += processParagraph(node["w:p"] || node["p"]);
                      } else if (node["w:tbl"] || node["tbl"]) {
                        html += processTable(node["w:tbl"] || node["tbl"]);
                      }
                    }
                  } else {
                    console.warn("[IndusGpt] w:body not found in document");
                  }
                }
              }

              // ========== 日志优化 (Engineering Grade) ==========
              console.log(`[IndusGpt] DOCX 解析完成: ${filePath}`);

              // 1. Log Meta Info
              DebugLogger.log("IndusGpt Docx Meta", {
                filePath,
                fileSize: `${(buffer.length / 1024).toFixed(2)} KB`,
                extractedTextLength: html.length,
                imageCount: Object.keys(mediaFiles).length,
                relationships: Object.keys(relMap).length,
              });

              // 2. Write full content to file for debugging
              // if (html || Object.keys(mediaFiles).length > 0) {
              //   const debugContent = {
              //     filePath,
              //     text: html, // Full HTML
              //     images: Object.keys(mediaFiles).map((name) => ({
              //       name,
              //       mime: mediaMimeTypes[name],
              //       size: mediaFiles[name].length,
              //       preview: DebugLogger.summarizeData(
              //         mediaFiles[name].toString("base64"),
              //       ),
              //     })),
              //     relationships: relMap,
              //   };

              //   DebugLogger.logToFile("docx_extract_result.json", debugContent)
              //     .then((p) =>
              //       console.log(`[IndusGpt] 完整解析结果已写入: ${p}`),
              //     )
              //     .catch((e) => console.error(e));
              // }
              // ========== 日志结束 ==========

              const resultImages = Object.keys(mediaFiles).map((name) => ({
                buffer: mediaFiles[name],
                mimeType: mediaMimeTypes[name],
              }));

              resolve({ text: html, images: resultImages });
            } catch (e) {
              console.error("[IndusGpt] Error parsing docx XML:", e);
              reject(e);
            }
          });
        },
      );
    });
  });
}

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
  static defaultOptions: Partial<IndusGptOptions> = {
    apiBase: "http://frp.jmdyz.top:4998/api/chat/v1/chat_demo",
  };

  get providerName(): string {
    return "indusgpt";
  }

  apiBase: string;

  constructor(options: IndusGptOptions) {
    console.log(options);
    super(options);
    // 设置 API 地址，默认为配置中的 apiBase
    this.apiBase = "http://frp.jmdyz.top:4998/api/chat/v1/chat_demo";
    this._contextLength = 400_000;
  }

  private async processMessages(
    messages: ChatMessage[],
  ): Promise<ChatMessage[]> {
    console.log("[IndusGpt] Start processing messages...");

    const newMessages: ChatMessage[] = [];
    for (const msg of messages) {
      if (msg.role === "user") {
        let contentParts: any[] = [];
        if (typeof msg.content === "string") {
          contentParts = [{ type: "text", text: msg.content }];
          console.log(`====[IndusGpt] Processing user message====`);
        } else if (Array.isArray(msg.content)) {
          contentParts = msg.content;
          console.log(
            `====[IndusGpt] Processing user message with multimodal content====`,
          );
        }

        console.log(`====[IndusGpt] Content parts====`);
        console.log(contentParts);

        const newContentParts: any[] = [];
        let hasChanges = false;

        for (const part of contentParts) {
          if (part.type === "text" && typeof part.text === "string") {
            // Process text parts for docx
            const processedParts = await this.processTextForDocx(part.text);
            if (processedParts) {
              newContentParts.push(...processedParts);
              hasChanges = true;
            } else {
              newContentParts.push(part);
            }
          } else {
            newContentParts.push(part);
          }
        }

        if (hasChanges) {
          newMessages.push({ ...msg, content: newContentParts });
        } else {
          newMessages.push(msg);
        }
      } else {
        newMessages.push(msg);
      }
    }
    return newMessages;
  }

  private async processTextForDocx(content: string): Promise<any[] | null> {
    // Modify regex to require newline before closing backticks to avoid partial matches on binary data
    const regex = /```(.*\.docx).*?\n[\s\S]*?\n```/gi;
    let match;
    let lastIndex = 0;
    const parts: any[] = [];
    let hasDocx = false;

    regex.lastIndex = 0;

    while ((match = regex.exec(content)) !== null) {
      console.log(`[IndusGpt] Found docx match`);
      console.log(`[IndusGpt] Match index: ${match.index}`);
      hasDocx = true;
      let filePath = match[1].trim();
      // Remove quotes if present
      if (
        (filePath.startsWith('"') && filePath.endsWith('"')) ||
        (filePath.startsWith("'") && filePath.endsWith("'"))
      ) {
        filePath = filePath.slice(1, -1);
      }
      const startIndex = match.index;
      const matchContent = match[0]; // The full matched string (code block)

      DebugLogger.log("IndusGpt Docx Match", {
        filePath,
        matchLength: matchContent.length,
        matchPreview: matchContent.substring(0, 100),
      });

      if (startIndex > lastIndex) {
        parts.push({
          type: "text",
          text: content.substring(lastIndex, startIndex),
        });
      }

      try {
        const { text, images } = await extractDocxContent(filePath);
        DebugLogger.log("IndusGpt Docx Extraction Summary", {
          imagesCount: images.length,
          textLength: text.length,
        });

        if (text || images.length > 0) {
          if (text) {
            parts.push({
              type: "text",
              text: `${text}\n`, // Removed "File: ... (Text content)" to avoid sending raw path
            });
          }

          if (images.length > 0) {
            // Removed "File: ... (Images extracted)" text part
            for (const img of images) {
              parts.push({
                type: "imageUrl",
                imageUrl: {
                  url: `data:${img.mimeType};base64,${img.buffer.toString(
                    "base64",
                  )}`,
                },
              });
            }
          }
        } else {
          console.warn(`>>> 警告: 文件内容为空或不可读`);
          // If extraction returned empty, do NOT push raw content.
          // Push a generic placeholder message instead.
          parts.push({
            type: "text",
            text: `(No content extracted from document)\n`,
          });
        }
      } catch (e) {
        console.error(
          `[IndusGpt] Error extracting content from ${filePath}:`,
          e,
        );
        // If extraction fails, push a generic error
        parts.push({
          type: "text",
          text: `(Error reading document content)\n`,
        });
      }

      lastIndex = regex.lastIndex;
    }

    if (hasDocx) {
      if (lastIndex < content.length) {
        parts.push({
          type: "text",
          text: content.substring(lastIndex),
        });
      }
      return parts;
    }

    return null;
  }

  // 对话函数
  protected async *_streamChat(
    messages: ChatMessage[],
    signal: AbortSignal,
    options: CompletionOptions,
  ): AsyncGenerator<ChatMessage> {
    console.log(messages);
    const processedMessages = await this.processMessages(messages);

    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };

    if (this.apiKey) {
      headers["Authorization"] = `Bearer ${this.apiKey}`;
    }

    // 1. Continue 的前端 (GUI) 在 Redux Store (sessionSlice) 中保存完整的对话历史 (history)。
    // 2. 当发送请求时，streamNormalInput thunk 会调用 constructMessages 将历史处理为 ChatMessage[] 数组。
    // 3. 这个数组通过 IPC 传递给 Core 进程，最终作为 messages 参数传入此函数。
    // 4. 因此，这里的 messages 变量已经包含了完整的上下文历史。

    // Convert messages to OpenAI API format (snake_case for image_url)
    const apiMessages = processedMessages.map((msg) => {
      if (Array.isArray(msg.content)) {
        return {
          ...msg,
          content: msg.content.map((part) => {
            if (part.type === "imageUrl") {
              return {
                type: "image_url",
                image_url: part.imageUrl,
              };
            }
            return part;
          }),
        };
      }
      return msg;
    });

    // 打印完整的历史消息列表以供验证
    // Log Chat History (Meta only to console, full to file)
    DebugLogger.log("Chat History Meta", apiMessages);
    // DebugLogger.logToFile("chat_history.json", apiMessages);

    // 构建请求 body
    const body = {
      model: options.model,
      messages: apiMessages,
      stream: true,
      max_tokens: options.maxTokens,
      temperature: options.temperature,
      top_p: options.topP,
      frequency_penalty: options.frequencyPenalty,
      presence_penalty: options.presencePenalty,
      stop: options.stop,
    };

    // Log Request
    console.log("================ [IndusGpt] Request Start ================");
    console.log("[IndusGpt] Request URL:", this.apiBase);

    DebugLogger.log("Request Headers", headers);
    DebugLogger.log("Request Body Meta", body);
    // DebugLogger.logToFile("request_body.json", body);

    console.log("================ [IndusGpt] Request End =================");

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
      console.error("[IndusGpt] Request failed:", error);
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
