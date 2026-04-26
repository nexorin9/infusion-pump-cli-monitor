/**
 * 文件日志实时追加读取器
 * 类似 unix tail -f 功能，实时监听日志文件变化并解析新行
 */

import { promises as fs } from 'fs';
import { basename } from 'path';

export interface LogFileWatcherOptions {
  filePath: string;
  encoding?: BufferEncoding;
  pollingInterval?: number;  // 毫秒
}

export type LineCallback = (line: string) => void;

/**
 * 日志文件监听器
 * 启动时跳到文件末尾，只监听新追加的内容
 */
export class LogFileWatcher {
  private filePath: string;
  private encoding: BufferEncoding;
  private pollingInterval: number;
  private position: number = 0;
  private timer: NodeJS.Timeout | null = null;
  private callbacks: LineCallback[] = [];
  private isRunning: boolean = false;
  private lastFileSize: number = 0;
  private fileHandle: fs.FileHandle | null = null;
  private lastModified: number = 0;

  constructor(options: LogFileWatcherOptions) {
    this.filePath = options.filePath;
    this.encoding = options.encoding || 'utf-8';
    this.pollingInterval = options.pollingInterval || 500;
  }

  /**
   * 获取当前监听的文件路径
   */
  getFilePath(): string {
    return this.filePath;
  }

  /**
   * 获取当前读取位置
   */
  getPosition(): number {
    return this.position;
  }

  /**
   * 获取文件名称
   */
  getFileName(): string {
    return basename(this.filePath);
  }

  /**
   * 注册行回调
   */
  onLine(callback: LineCallback): void {
    this.callbacks.push(callback);
  }

  /**
   * 移除行回调
   */
  offLine(callback: LineCallback): void {
    const index = this.callbacks.indexOf(callback);
    if (index > -1) {
      this.callbacks.splice(index, 1);
    }
  }

  /**
   * 启动监听
   */
  async start(): Promise<void> {
    if (this.isRunning) {
      return;
    }

    try {
      // 检查文件是否存在
      await fs.access(this.filePath);

      // 获取文件信息
      const stats = await fs.stat(this.filePath);
      this.lastFileSize = stats.size;
      this.lastModified = stats.mtimeMs;

      // 跳到文件末尾
      await this.seekToEnd();

      // 开始轮询
      this.isRunning = true;
      this.poll();

    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        // 文件不存在，等待创建
        this.isRunning = true;
        this.pollForFileCreation();
      } else {
        throw error;
      }
    }
  }

  /**
   * 跳到文件末尾，只读取新追加的内容
   */
  async seekToEnd(): Promise<void> {
    try {
      const stats = await fs.stat(this.filePath);
      this.position = stats.size;
      this.lastFileSize = stats.size;
      this.lastModified = stats.mtimeMs;

      // 打开文件句柄以支持高效的追加读取
      this.fileHandle = await fs.open(this.filePath, 'r');
    } catch (error) {
      // 忽略错误，继续轮询
      this.position = 0;
    }
  }

  /**
   * 轮询文件变化
   */
  private poll(): void {
    this.timer = setInterval(async () => {
      try {
        await this.checkForNewLines();
      } catch (error) {
        // 忽略轮询错误
        console.error('Poll error:', error);
      }
    }, this.pollingInterval);
  }

  /**
   * 检查新行
   */
  private async checkForNewLines(): Promise<void> {
    try {
      const stats = await fs.stat(this.filePath);

      // 处理日志轮转：文件被截断或重命名
      if (stats.size < this.lastFileSize) {
        // 文件被截断（或轮转），重新从头开始读
        console.log(`[LogFileWatcher] File truncated or rotated, seeking to beginning`);
        this.position = 0;
        this.lastFileSize = stats.size;

        // 重新打开文件
        if (this.fileHandle) {
          await this.fileHandle.close();
          this.fileHandle = null;
        }
      }

      // 检查文件大小是否有变化
      if (stats.size > this.lastFileSize) {
        // 有新内容，读取新行
        await this.readNewLines();
        this.lastFileSize = stats.size;
      }

      // 检查修改时间是否有变化（处理日志轮转的另一情况）
      if (stats.mtimeMs !== this.lastModified && stats.size === this.lastFileSize && this.position > 0) {
        // 文件被替换，重新定位
        console.log(`[LogFileWatcher] File modified (likely rotated), seeking to end`);
        await this.seekToEnd();
      }

      this.lastModified = stats.mtimeMs;

    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        // 文件不存在，等待
        this.position = 0;
      }
    }
  }

  /**
   * 读取新行
   */
  private async readNewLines(): Promise<void> {
    if (!this.fileHandle) {
      try {
        this.fileHandle = await fs.open(this.filePath, 'r');
      } catch {
        return;
      }
    }

    try {
      const buffer = Buffer.alloc(1024 * 64);  // 64KB 缓冲区
      const result = await this.fileHandle.read(buffer, 0, buffer.length, this.position);

      if (result.bytesRead > 0) {
        const content = buffer.toString(this.encoding, 0, result.bytesRead);
        const lines = content.split('\n');

        // 更新位置
        this.position += result.bytesRead;

        // 触发回调（最后一行的处理取决于下次读取时是否有换行）
        for (let i = 0; i < lines.length; i++) {
          const line = lines[i];
          // 如果不是最后一行，或者内容以换行符结尾，则认为是一个完整的行
          if (i < lines.length - 1 || content.endsWith('\n')) {
            if (line.trim().length > 0) {
              this.notifyCallbacks(line);
            }
          }
        }
      }
    } catch (error) {
      // 读取错误，尝试重新打开文件
      if (this.fileHandle) {
        await this.fileHandle.close();
        this.fileHandle = null;
      }
    }
  }

  /**
   * 通知所有回调
   */
  private notifyCallbacks(line: string): void {
    for (const callback of this.callbacks) {
      try {
        callback(line);
      } catch (error) {
        console.error('Callback error:', error);
      }
    }
  }

  /**
   * 轮询等待文件创建
   */
  private pollForFileCreation(): void {
    this.timer = setInterval(async () => {
      try {
        await fs.access(this.filePath);
        // 文件已创建，切换到正常轮询
        clearInterval(this.timer!);
        this.timer = null;
        await this.start();
      } catch {
        // 文件还不存在，继续等待
      }
    }, this.pollingInterval);
  }

  /**
   * 停止监听
   */
  async stop(): Promise<void> {
    this.isRunning = false;

    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }

    if (this.fileHandle) {
      try {
        await this.fileHandle.close();
      } catch {
        // 忽略关闭错误
      }
      this.fileHandle = null;
    }
  }

  /**
   * 关闭监听器
   */
  async close(): Promise<void> {
    await this.stop();
    this.callbacks = [];
  }

  /**
   * 强制刷新当前位置
   */
  async refresh(): Promise<void> {
    try {
      const stats = await fs.stat(this.filePath);
      this.lastFileSize = stats.size;
      this.lastModified = stats.mtimeMs;
    } catch {
      // 忽略错误
    }
  }
}

/**
 * 创建日志文件监听器
 */
export function createLogFileWatcher(options: LogFileWatcherOptions): LogFileWatcher {
  return new LogFileWatcher(options);
}