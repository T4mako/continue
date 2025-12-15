import fs from "fs";
import path from "path";

/**
 * Utility for "Engineering Grade" logging.
 * Provides safe logging for large objects, base64 data, and file-based debugging.
 */
export class DebugLogger {
  private static debugDir = path.join(process.cwd(), ".continue_debug");

  /**
   * Summarizes a Base64 string or large string content.
   * @param content The string content (likely Base64)
   * @param headChars Number of characters to show at the start
   * @param tailChars Number of characters to show at the end
   */
  static summarizeData(content: string, headChars: number = 32, tailChars: number = 32): object {
    if (!content) return { length: 0, preview: "" };
    
    if (content.length <= headChars + tailChars) {
      return { length: content.length, content };
    }

    return {
      totalLength: content.length,
      head: content.substring(0, headChars),
      tail: content.substring(content.length - tailChars),
      preview: `${content.substring(0, headChars)}...[${content.length - (headChars + tailChars)} omitted]...${content.substring(content.length - tailChars)}`
    };
  }

  /**
   * Logs metadata about an object instead of the full object.
   * Useful for large arrays, deep objects, etc.
   */
  static getMeta(data: any): any {
    if (data === null) return "null";
    if (data === undefined) return "undefined";

    if (Array.isArray(data)) {
      return {
        type: "Array",
        length: data.length,
        firstItemType: data.length > 0 ? typeof data[0] : "none",
        preview: data.slice(0, 3).map(item => this.getMeta(item)) // Recursive summary for first few items
      };
    }

    if (typeof data === "string") {
      if (data.length > 500) {
        return {
          type: "String",
          length: data.length,
          summary: this.summarizeData(data)
        };
      }
      return data;
    }

    if (typeof data === "object") {
      // Check for Buffer
      if (Buffer.isBuffer(data)) {
        return {
          type: "Buffer",
          byteLength: data.length,
          summary: this.summarizeData(data.toString('base64'))
        };
      }

      const keys = Object.keys(data);
      return {
        type: "Object",
        keyCount: keys.length,
        keys: keys.slice(0, 10), // List first 10 keys
        keysTruncated: keys.length > 10
      };
    }

    return data; // Primitives
  }

  /**
   * Writes content to a debug file instead of console.
   * @param filename Name of the file (relative to .continue_debug)
   * @param data Content to write (string, object, or buffer)
   */
  static async logToFile(filename: string, data: any): Promise<string> {
    try {
      if (!fs.existsSync(this.debugDir)) {
        fs.mkdirSync(this.debugDir, { recursive: true });
      }

      const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
      const finalFilename = `${timestamp}_${filename}`;
      const filePath = path.join(this.debugDir, finalFilename);

      let contentToWrite: string | Buffer;
      if (Buffer.isBuffer(data)) {
        contentToWrite = data;
      } else if (typeof data === "string") {
        contentToWrite = data;
      } else {
        contentToWrite = JSON.stringify(data, null, 2);
      }

      await fs.promises.writeFile(filePath, contentToWrite);
      return filePath;
    } catch (err) {
      console.error("[DebugLogger] Failed to write debug file:", err);
      return `Error writing file: ${err}`;
    }
  }

  /**
   * Safe logger that logs meta info for large objects, or writes to file if requested.
   */
  static log(label: string, data: any) {
    console.log(`[${label}]`, this.getMeta(data));
  }
}
