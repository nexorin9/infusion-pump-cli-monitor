/**
 * CLI 启动参数解析器
 * 解析命令行参数并验证其合法性
 */

import { CLIArgs, AlarmLevel } from '../types.js';

const VERSION = '1.0.0';
const PROGRAM_NAME = 'infusion-monitor';

/**
 * 打印帮助信息
 */
export function printHelp(): void {
  console.log(`
${PROGRAM_NAME} - 输液泵边缘CLI监控终端

用法:
  ${PROGRAM_NAME} [选项]

选项:
  --log-file <path>        指定设备日志文件路径
  --archive-dir <path>     指定历史存档目录（默认: ./data）
  --config <path>         指定设备配置文件路径（默认: ./config/devices.json）
  --mode <mode>           显示模式: normal | compact（默认: normal）
  --min-level <level>      最低显示告警级别: INFO | WARNING | CRITICAL | EMERGENCY（默认: INFO）
  --group-by-ward         按病区分组显示设备
  --beep                   启用告警音效提示（默认启用）
  --no-beep                禁用告警音效提示
  --verbose                启用详细日志输出
  --log-path <path>        指定日志文件输出路径
  --help                   显示此帮助信息
  --version                显示版本信息

示例:
  ${PROGRAM_NAME} --log-file ./data/sample.log
  ${PROGRAM_NAME} --log-file ./data/sample.log --mode compact
  ${PROGRAM_NAME} --log-file ./data/sample.log --min-level WARNING
  ${PROGRAM_NAME} --group-by-ward --beep --verbose

更多信息请参阅 README.md
`);
}

/**
 * 验证参数合法性
 * @param args CLI参数对象
 * @returns 验证是否通过
 */
export function validateArgs(args: CLIArgs): boolean {
  // 如果指定了日志文件，检查文件是否存在（仅警告，不阻止）
  // 因为日志文件可能在监控开始后才创建
  if (args.logFile) {
    // 延迟到运行时检查
  }

  // 验证 mode 参数
  if (args.mode && args.mode !== 'normal' && args.mode !== 'compact') {
    console.error(`错误: --mode 只能是 'normal' 或 'compact'`);
    return false;
  }

  // 验证告警级别
  if (args.minLevel) {
    const validLevels = [AlarmLevel.INFO, AlarmLevel.WARNING, AlarmLevel.CRITICAL, AlarmLevel.EMERGENCY];
    if (!validLevels.includes(args.minLevel)) {
      console.error(`错误: --min-level 只能是 INFO | WARNING | CRITICAL | EMERGENCY`);
      return false;
    }
  }

  // 验证端口（如果有）
  if (args.port !== undefined) {
    if (args.port < 1 || args.port > 65535) {
      console.error(`错误: --port 必须在 1-65535 范围内`);
      return false;
    }
  }

  return true;
}

/**
 * 解析命令行参数
 * @param argv 命令行参数数组（不含 node 路径和脚本路径）
 * @returns 解析后的 CLIArgs 对象
 */
export function parseArgs(argv: string[]): CLIArgs {
  const args: CLIArgs = {
    beep: true, // 默认启用音效
    mode: 'normal',
    minLevel: AlarmLevel.INFO,
    groupByWard: false,
    verbose: false
  };

  let i = 0;
  while (i < argv.length) {
    const arg = argv[i];

    switch (arg) {
      case '--log-file':
        if (i + 1 < argv.length) {
          args.logFile = argv[++i];
        } else {
          console.error(`错误: --log-file 需要一个路径参数`);
          process.exit(1);
        }
        break;

      case '--archive-dir':
        if (i + 1 < argv.length) {
          args.archiveDir = argv[++i];
        } else {
          console.error(`错误: --archive-dir 需要一个路径参数`);
          process.exit(1);
        }
        break;

      case '--config':
        if (i + 1 < argv.length) {
          args.deviceConfig = argv[++i];
        } else {
          console.error(`错误: --config 需要一个路径参数`);
          process.exit(1);
        }
        break;

      case '--mode':
        if (i + 1 < argv.length) {
          const mode = argv[++i];
          if (mode === 'normal' || mode === 'compact') {
            args.mode = mode;
          } else {
            console.error(`错误: --mode 只能是 'normal' 或 'compact'`);
            process.exit(1);
          }
        } else {
          console.error(`错误: --mode 需要一个参数`);
          process.exit(1);
        }
        break;

      case '--min-level':
        if (i + 1 < argv.length) {
          const level = argv[++i].toUpperCase();
          switch (level) {
            case 'INFO':
              args.minLevel = AlarmLevel.INFO;
              break;
            case 'WARNING':
              args.minLevel = AlarmLevel.WARNING;
              break;
            case 'CRITICAL':
              args.minLevel = AlarmLevel.CRITICAL;
              break;
            case 'EMERGENCY':
              args.minLevel = AlarmLevel.EMERGENCY;
              break;
            default:
              console.error(`错误: --min-level 只能是 INFO | WARNING | CRITICAL | EMERGENCY`);
              process.exit(1);
          }
        } else {
          console.error(`错误: --min-level 需要一个参数`);
          process.exit(1);
        }
        break;

      case '--group-by-ward':
        args.groupByWard = true;
        break;

      case '--beep':
        args.beep = true;
        break;

      case '--no-beep':
        args.beep = false;
        break;

      case '--verbose':
        args.verbose = true;
        break;

      case '--log-path':
        if (i + 1 < argv.length) {
          args.logPath = argv[++i];
        } else {
          console.error(`错误: --log-path 需要一个路径参数`);
          process.exit(1);
        }
        break;

      case '--help':
        args.help = true;
        printHelp();
        process.exit(0);

      case '--version':
        args.version = true;
        console.log(`${PROGRAM_NAME} v${VERSION}`);
        process.exit(0);

      case '--port':
        if (i + 1 < argv.length) {
          const port = parseInt(argv[++i], 10);
          if (!isNaN(port)) {
            args.port = port;
          } else {
            console.error(`错误: --port 需要一个有效数字`);
            process.exit(1);
          }
        } else {
          console.error(`错误: --port 需要一个参数`);
          process.exit(1);
        }
        break;

      default:
        if (arg.startsWith('-')) {
          console.error(`错误: 未知选项 ${arg}`);
          console.error(`使用 --help 查看可用选项`);
          process.exit(1);
        } else {
          // positional argument treated as log file
          if (!args.logFile) {
            args.logFile = arg;
          }
        }
    }
    i++;
  }

  return args;
}