/**
 * 输液泵边缘CLI监控终端 - 主程序入口
 * 实现文件监听和实时监控循环
 */

import * as fs from 'fs';
import * as readline from 'readline';
import { parseLogEntry } from './parsers/infusion-pump-parser.js';
import { StateMachineEngine } from './engine/state-machine.js';
import { TerminalUI } from './ui/terminal-ui.js';
import { CommandHandler } from './cli/command-handler.js';
import { mockDataGenerator } from './tools/mock-data-generator.js';
import { CLIArgs } from './types.js';

// ============== 配置常量 ==============
const DEFAULT_LOG_FILE = './data/sample.log';
const DEFAULT_WIDTH = 120;
const DEFAULT_HEIGHT = 40;
const MONITOR_INTERVAL_MS = 1000;  // 监控循环间隔（毫秒）
const UI_REFRESH_INTERVAL_MS = 2000;  // UI刷新间隔（毫秒）

// ============== 全局状态 ==============
let isRunning = true;
let monitoringInterval: NodeJS.Timeout | null = null;
let uiRefreshInterval: NodeJS.Timeout | null = null;
let logWatcher: fs.FSWatcher | null = null;
let lastFilePosition = 0;
let lastFileSize = 0;

// ============== 主函数 ==============
export async function main(args: CLIArgs = {}): Promise<void> {
  console.log('输液泵边缘CLI监控终端启动中...\n');

  // 初始化模块
  const logFile = args.logFile || DEFAULT_LOG_FILE;
  const ui = new TerminalUI(DEFAULT_WIDTH, DEFAULT_HEIGHT);
  const engine = new StateMachineEngine();
  const commandHandler = new CommandHandler(engine, ui);

  // 初始化设备列表
  const devices = mockDataGenerator.getDevices();
  engine.initializeDevices(devices);

  // 确保日志文件目录存在
  const logDir = logFile.substring(0, logFile.lastIndexOf('/') || logFile.lastIndexOf('\\'));
  if (logDir && !fs.existsSync(logDir)) {
    fs.mkdirSync(logDir, { recursive: true });
  }

  // 如果日志文件不存在，生成示例数据
  if (!fs.existsSync(logFile)) {
    console.log(`日志文件 ${logFile} 不存在，生成示例数据...`);
    await mockDataGenerator.generateSampleDataFile(logFile, 100);
  }

  // 隐藏光标
  ui.hideCursor();
  ui.startBlink();

  // 打印欢迎信息
  printWelcome(ui, devices.length);

  // 读取历史日志初始化状态
  console.log('正在加载历史日志...\n');
  await loadHistoricalLog(logFile, engine);

  // 启动文件监听
  startFileWatcher(logFile, engine);

  // 启动监控循环
  startMonitorLoop(engine, ui, commandHandler, logFile);

  // 启动UI刷新循环
  startUIRefreshLoop(engine, ui, commandHandler);

  // 启动CLI交互循环
  await startCLIInteractiveLoop(commandHandler, engine, ui);

  // 清理退出
  cleanup();
}

// ============== 打印欢迎信息 ==============
function printWelcome(ui: TerminalUI, deviceCount: number): void {
  const welcomeText = `
╔══════════════════════════════════════════════════════════════╗
║           输液泵边缘CLI监控终端 v1.0.0                        ║
║           轻量边缘CLI程序 - 无需Web服务器或数据库              ║
╚══════════════════════════════════════════════════════════════╝
`;

  console.log(`${ui.getColor().CYAN}${ui.getColor().BOLD}${welcomeText}${ui.getColor().RESET}`);
  console.log(`已初始化设备数量: ${ui.getColor().GREEN}${deviceCount}${ui.getColor().RESET}`);
  console.log(`输入 ${ui.getColor().YELLOW}help${ui.getColor().RESET} 查看可用命令\n`);
}

// ============== 加载历史日志 ==============
async function loadHistoricalLog(logFile: string, engine: StateMachineEngine): Promise<void> {
  try {
    const content = fs.readFileSync(logFile, 'utf-8');
    const lines = content.split('\n').filter(line => line.trim());

    let loaded = 0;
    for (const line of lines) {
      const entry = parseLogEntry(line);
      if (entry) {
        engine.processEvent(entry);
        loaded++;
      }
    }

    console.log(`已加载 ${loaded} 条历史日志记录`);
  } catch (error) {
    console.log(`加载历史日志时出错: ${error}`);
  }
}

// ============== 文件监听 ==============
function startFileWatcher(logFile: string, engine: StateMachineEngine): void {
  try {
    const stats = fs.statSync(logFile);
    lastFileSize = stats.size;
    lastFilePosition = stats.size;

    // 使用 fs.watchFile 监听文件变化（轮询方式）
    fs.watchFile(logFile, { interval: MONITOR_INTERVAL_MS }, (curr, prev) => {
      if (curr.size > prev.size) {
        // 文件增加了，读取新增内容
        readNewLines(logFile, engine, prev.size, curr.size);
      } else if (curr.size < prev.size) {
        // 文件被截断（日志轮转），从头开始读
        lastFilePosition = 0;
        lastFileSize = curr.size;
      }
    });

    console.log(`正在监听日志文件: ${logFile}`);
  } catch (error) {
    console.log(`文件监听启动失败: ${error}`);
  }
}

// ============== 读取新增行 ==============
function readNewLines(logFile: string, engine: StateMachineEngine, startPos: number, endPos: number): void {
  try {
    const stream = fs.createReadStream(logFile, {
      start: startPos,
      end: endPos - 1,
      encoding: 'utf-8'
    });

    const rl = readline.createInterface({
      input: stream,
      crlfDelay: Infinity
    });

    rl.on('line', (line) => {
      if (line.trim()) {
        const entry = parseLogEntry(line);
        if (entry) {
          engine.processEvent(entry);
        }
      }
    });

    rl.on('close', () => {
      lastFilePosition = endPos;
    });
  } catch (error) {
    // 忽略读取错误
  }
}

// ============== 监控循环 ==============
function startMonitorLoop(
  engine: StateMachineEngine,
  ui: TerminalUI,
  commandHandler: CommandHandler,
  logFile: string
): void {
  monitoringInterval = setInterval(() => {
    if (!isRunning) return;

    // 检查文件是否有新内容
    try {
      const stats = fs.statSync(logFile);
      if (stats.size > lastFileSize) {
        readNewLines(logFile, engine, lastFileSize, stats.size);
        lastFileSize = stats.size;
      }
    } catch {
      // 文件可能不存在，忽略
    }
  }, MONITOR_INTERVAL_MS);
}

// ============== UI刷新循环 ==============
function startUIRefreshLoop(
  engine: StateMachineEngine,
  ui: TerminalUI,
  commandHandler: CommandHandler
): void {
  uiRefreshInterval = setInterval(() => {
    if (!isRunning) return;

    const stateMap = commandHandler.getFilteredState();
    const output = ui.render(stateMap);
    console.log(ui.renderHeader());
    process.stdout.write(output);
  }, UI_REFRESH_INTERVAL_MS);
}

// ============== CLI交互循环 ==============
async function startCLIInteractiveLoop(
  commandHandler: CommandHandler,
  engine: StateMachineEngine,
  ui: TerminalUI
): Promise<void> {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
    prompt: `${ui.getColor().CYAN}infusion-monitor> ${ui.getColor().RESET}`
  });

  // 设置Ctrl+C处理
  process.on('SIGINT', () => {
    console.log('\n收到中断信号，正在优雅退出...');
    isRunning = false;
    cleanup();
    process.exit(0);
  });

  rl.prompt();

  rl.on('line', (input) => {
    const trimmed = input.trim();

    if (!trimmed) {
      rl.prompt();
      return;
    }

    // 处理命令
    const result = commandHandler.processInput(trimmed);

    if (result === 'REFRESH' || result === 'FILTER_UPDATED') {
      // 需要刷新UI
      const stateMap = commandHandler.getFilteredState();
      const output = ui.render(stateMap);
      console.log(ui.renderHeader());
      process.stdout.write(output);
    } else if (result === 'CLEAR_FILTER') {
      // 清除过滤
      const stateMap = commandHandler.getFilteredState();
      const output = ui.render(stateMap);
      console.log(ui.renderHeader());
      process.stdout.write(output);
    }

    rl.prompt();
  });

  rl.on('close', () => {
    cleanup();
  });
}

// ============== 清理函数 ==============
function cleanup(): void {
  isRunning = false;

  // 停止所有定时器
  if (monitoringInterval) {
    clearInterval(monitoringInterval);
    monitoringInterval = null;
  }

  if (uiRefreshInterval) {
    clearInterval(uiRefreshInterval);
    uiRefreshInterval = null;
  }

  // 停止文件监听
  fs.unwatchFile(DEFAULT_LOG_FILE);

  // 显示光标
  process.stdout.write('\x1b[?25h');

  console.log('\n监控终端已退出');
}

// ============== 程序入口 ==============
// 当直接运行此文件时
const args = process.argv.slice(2);
const parsedArgs: CLIArgs = {};

// 简单参数解析
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--log-file' && args[i + 1]) {
    parsedArgs.logFile = args[i + 1];
    i++;
  } else if (args[i] === '--help') {
    printHelp();
    process.exit(0);
  } else if (args[i] === '--version') {
    console.log('infusion-pump-cli-monitor v1.0.0');
    process.exit(0);
  }
}

// 导出main函数供其他模块调用
export { parsedArgs as cliArgs };

// 如果是直接运行
if (import.meta.url === `file://${process.argv[1]}`) {
  main(parsedArgs).catch(console.error);
}

// ============== 帮助信息 ==============
function printHelp(): void {
  console.log(`
输液泵边缘CLI监控终端 v1.0.0

用法: infusion-monitor [选项]

选项:
  --log-file <path>    指定日志文件路径（默认: ./data/sample.log）
  --help               显示帮助信息
  --version            显示版本信息

交互命令:
  help                 显示帮助信息
  quit                 退出监控程序
  filter               按病区/设备类型/告警级别过滤
  mute <deviceId>      静音指定设备
  unmute <deviceId>    取消设备静音
  ack <deviceId>       确认指定设备告警
  ack-all              确认所有告警
  detail <deviceId>    显示设备详细信息
  wards                显示病区统计
  stats                显示全局统计
  clear                清屏
  `);
}