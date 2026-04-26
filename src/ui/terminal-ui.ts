/**
 * 终端彩色UI渲染器
 * 使用ANSI转义码实现彩色终端输出
 */

import type { EquipmentStateMap, DeviceState, AlarmLevel, DeviceStatus } from '../types.js';

// ANSI颜色码（导出供其他模块使用）
export const Colors = {
  RESET: '\x1b[0m',
  BOLD: '\x1b[1m',
  DIM: '\x1b[2m',

  // 前景色
  BLACK: '\x1b[30m',
  RED: '\x1b[31m',
  GREEN: '\x1b[32m',
  YELLOW: '\x1b[33m',
  BLUE: '\x1b[34m',
  MAGENTA: '\x1b[35m',
  CYAN: '\x1b[36m',
  WHITE: '\x1b[37m',

  // 背景色
  BG_BLACK: '\x1b[40m',
  BG_RED: '\x1b[41m',
  BG_GREEN: '\x1b[42m',
  BG_YELLOW: '\x1b[43m',
  BG_BLUE: '\x1b[44m',
  BG_MAGENTA: '\x1b[45m',
  BG_CYAN: '\x1b[46m',
  BG_WHITE: '\x1b[47m',
} as const;

// ANSI转义码工具
const ANSI = {
  moveCursor(row: number, col: number): string {
    return `\x1b[${row};${col}H`;
  },
  clearScreen(): string {
    return '\x1b[2J';
  },
  clearLine(): string {
    return '\x1b[2K';
  },
  hideCursor(): string {
    return '\x1b[?25l';
  },
  showCursor(): string {
    return '\x1b[?25h';
  },
  bold(text: string): string {
    return `${Colors.BOLD}${text}${Colors.RESET}`;
  },
  reset: Colors.RESET,
};

// 告警级别颜色映射
function getAlarmColor(level: AlarmLevel): string {
  switch (level) {
    case 'EMERGENCY':
      return Colors.RED;
    case 'CRITICAL':
      return Colors.RED;
    case 'WARNING':
      return Colors.YELLOW;
    case 'INFO':
      return Colors.GREEN;
    default:
      return Colors.WHITE;
  }
}

// 设备状态颜色映射
function getStatusColor(status: DeviceStatus): string {
  switch (status) {
    case 'RUNNING':
      return Colors.GREEN;
    case 'ALARM':
      return Colors.RED;
    case 'FAULT':
      return Colors.RED;
    case 'STANDBY':
      return Colors.YELLOW;
    case 'OFFLINE':
      return Colors.DIM;
    case 'MAINTENANCE':
      return Colors.CYAN;
    default:
      return Colors.WHITE;
  }
}

// 告警级别显示文本
function alarmLevelText(level: AlarmLevel): string {
  switch (level) {
    case 'EMERGENCY': return '紧急';
    case 'CRITICAL': return '严重';
    case 'WARNING': return '警告';
    case 'INFO': return '通知';
    default: return '未知';
  }
}

// 设备状态显示文本
function statusText(status: DeviceStatus): string {
  switch (status) {
    case 'RUNNING': return '运行中';
    case 'ALARM': return '告警';
    case 'FAULT': return '故障';
    case 'STANDBY': return '待机';
    case 'OFFLINE': return '离线';
    case 'MAINTENANCE': return '维护';
    default: return '未知';
  }
}

// 设备类型显示文本
function deviceTypeText(type: string): string {
  switch (type) {
    case 'INFUSION_PUMP': return '输液泵';
    case 'CARDIAC_MONITOR': return '心电监护';
    case 'VENTILATOR': return '呼吸机';
    case 'SYRINGE_PUMP': return '注射泵';
    case 'IPC_PUMP': return 'IPC泵';
    default: return type;
  }
}

/**
 * TerminalUI - 终端彩色UI渲染器
 */
export class TerminalUI {
  private width: number;
  private height: number;
  private blinkState: boolean = false;
  private blinkInterval: NodeJS.Timeout | null = null;

  constructor(width: number = 120, height: number = 40) {
    this.width = width;
    this.height = height;
  }

  /**
   * 启动闪烁效果（用于CRITICAL告警）
   */
  startBlink(): void {
    if (this.blinkInterval) return;
    this.blinkInterval = setInterval(() => {
      this.blinkState = !this.blinkState;
    }, 500);
  }

  /**
   * 停止闪烁效果
   */
  stopBlink(): void {
    if (this.blinkInterval) {
      clearInterval(this.blinkInterval);
      this.blinkInterval = null;
    }
    this.blinkState = false;
  }

  /**
   * 渲染顶部标题栏
   */
  renderHeader(): string {
    const now = new Date();
    const timestamp = now.toLocaleString('zh-CN');
    const title = '输液泵边缘CLI监控终端';

    const lines: string[] = [];
    lines.push(ANSI.clearScreen());
    lines.push(ANSI.moveCursor(1, 1));

    // 标题行
    const titlePadding = Math.floor((this.width - title.length) / 2);
    const paddingStr = ' '.repeat(Math.max(0, titlePadding));
    lines.push(`${Colors.CYAN}${Colors.BOLD}${paddingStr}${title}${Colors.RESET}`);

    // 分隔线
    const separator = '─'.repeat(this.width);
    lines.push(`${Colors.DIM}${separator}${Colors.RESET}`);

    // 时间戳
    lines.push(`时间: ${Colors.WHITE}${timestamp}${Colors.RESET}`);

    return lines.join('\n');
  }

  /**
   * 渲染设备状态表格
   */
  renderTable(stateMap: EquipmentStateMap): string {
    const lines: string[] = [];

    // 表头
    const header = [
      '设备ID',
      '设备名称',
      '病区',
      '类型',
      '状态',
      '告警',
      '最后更新',
    ].map(h => `${Colors.CYAN}${Colors.BOLD}${h.padEnd(12)}${Colors.RESET}`).join('');

    lines.push(header);
    lines.push('─'.repeat(this.width));

    const deviceIds = Object.keys(stateMap);
    if (deviceIds.length === 0) {
      lines.push(`${Colors.DIM}暂无设备数据${Colors.RESET}`);
      return lines.join('\n');
    }

    // 表格数据行
    for (const deviceId of deviceIds) {
      const deviceState: DeviceState = stateMap[deviceId];
      const { deviceInfo, currentStatus, currentAlarmLevel, lastUpdated, isMuted } = deviceState;

      const alarmColor = getAlarmColor(currentAlarmLevel);
      const statusColor = getStatusColor(currentStatus);

      // 处理闪烁效果（CRITICAL告警）
      let rowAlarmColor = alarmColor;
      if (currentAlarmLevel === 'CRITICAL' && this.blinkState) {
        rowAlarmColor = Colors.BG_RED + Colors.WHITE;
      }

      // 静音标识
      const muteFlag = isMuted ? `${Colors.DIM}[静音]${Colors.RESET}` : '';

      // 格式化最后更新时间
      const lastUpdateStr = lastUpdated ? this.formatTime(new Date(lastUpdated)) : '-';

      // 构建行数据
      const row = [
        deviceId.substring(0, 12).padEnd(12),
        (deviceInfo?.name || deviceId).substring(0, 12).padEnd(12),
        (deviceInfo?.ward || '-').substring(0, 12).padEnd(12),
        (deviceTypeText(deviceInfo?.type || '')).substring(0, 12).padEnd(12),
        `${statusColor}${statusText(currentStatus).padEnd(12)}${Colors.RESET}`,
        `${rowAlarmColor}${alarmLevelText(currentAlarmLevel).padEnd(12)}${Colors.RESET}${muteFlag}`,
        lastUpdateStr.substring(0, 12).padEnd(12),
      ].join('');

      lines.push(row);
    }

    return lines.join('\n');
  }

  /**
   * 渲染告警面板（高亮显示当前告警列表）
   */
  renderAlarmPanel(stateMap: EquipmentStateMap): string {
    const lines: string[] = [];

    lines.push(`\n${Colors.RED}${Colors.BOLD}=== 告警列表 ===${Colors.RESET}`);

    const deviceIds = Object.keys(stateMap);
    const criticalDevices: DeviceState[] = [];
    const warningDevices: DeviceState[] = [];

    for (const id of deviceIds) {
      const device = stateMap[id];
      if (device.currentAlarmLevel === 'CRITICAL' || device.currentAlarmLevel === 'EMERGENCY') {
        criticalDevices.push(device);
      } else if (device.currentAlarmLevel === 'WARNING') {
        warningDevices.push(device);
      }
    }

    if (criticalDevices.length === 0 && warningDevices.length === 0) {
      lines.push(`${Colors.GREEN}暂无告警${Colors.RESET}`);
      return lines.join('\n');
    }

    // CRITICAL/EMERGENCY 告警
    if (criticalDevices.length > 0) {
      lines.push(`${Colors.RED}${Colors.BOLD}【紧急/严重告警】${Colors.RESET}`);
      for (const device of criticalDevices) {
        const alarmColor = this.blinkState ? Colors.RED : Colors.BG_RED + Colors.WHITE;
        const muteFlag = device.isMuted ? `${Colors.DIM} [已静音]${Colors.RESET}` : '';
        lines.push(`  ${alarmColor}● ${device.deviceInfo?.name || device.deviceInfo?.id}(${device.deviceInfo?.ward})${Colors.RESET}${muteFlag} - ${device.deviceInfo?.ward || '-'}`);
      }
    }

    // WARNING 告警
    if (warningDevices.length > 0) {
      lines.push(`\n${Colors.YELLOW}${Colors.BOLD}【警告告警】${Colors.RESET}`);
      for (const device of warningDevices) {
        const muteFlag = device.isMuted ? `${Colors.DIM} [已静音]${Colors.RESET}` : '';
        lines.push(`  ${Colors.YELLOW}● ${device.deviceInfo?.name || device.deviceInfo?.id}(${device.deviceInfo?.ward})${Colors.RESET}${muteFlag} - ${device.deviceInfo?.ward || '-'}`);
      }
    }

    return lines.join('\n');
  }

  /**
   * 渲染底部状态栏
   */
  renderStatusBar(stateMap: EquipmentStateMap): string {
    const deviceIds = Object.keys(stateMap);
    const total = deviceIds.length;
    let online = 0;
    let alarm = 0;
    let fault = 0;

    for (const id of deviceIds) {
      const state = stateMap[id];
      if (state.currentStatus === 'RUNNING') online++;
      else if (state.currentStatus === 'ALARM') alarm++;
      else if (state.currentStatus === 'FAULT') fault++;
    }

    const separator = '─'.repeat(this.width);
    const statusLine = [
      `${Colors.CYAN}设备总数: ${Colors.WHITE}${total}${Colors.RESET}`,
      `${Colors.GREEN}运行中: ${online}${Colors.RESET}`,
      `${Colors.RED}告警: ${alarm}${Colors.RESET}`,
      `${Colors.RED}故障: ${fault}${Colors.RESET}`,
    ].join(' | ');

    return `\n${Colors.DIM}${separator}${Colors.RESET}\n${statusLine}`;
  }

  /**
   * 渲染完整UI
   */
  render(stateMap: EquipmentStateMap): string {
    const parts: string[] = [];
    parts.push(this.renderHeader());
    parts.push(this.renderTable(stateMap));
    parts.push(this.renderAlarmPanel(stateMap));
    parts.push(this.renderStatusBar(stateMap));
    return parts.join('\n');
  }

  /**
   * 渲染紧凑模式（适合窄终端）
   */
  renderCompact(stateMap: EquipmentStateMap): string {
    const lines: string[] = [];

    // 紧凑标题
    const now = new Date();
    const timestamp = now.toLocaleTimeString('zh-CN', { hour12: false });
    lines.push(`${Colors.CYAN}${Colors.BOLD}[输液泵监控] ${timestamp}${Colors.RESET}`);

    // 紧凑分隔线
    lines.push('─'.repeat(Math.min(80, this.width)));

    // 紧凑设备列表
    const deviceIds = Object.keys(stateMap);
    for (const deviceId of deviceIds) {
      const deviceState: DeviceState = stateMap[deviceId];
      const { deviceInfo, currentStatus, currentAlarmLevel, isMuted } = deviceState;
      const statusIcon = this.getStatusIcon(currentStatus, currentAlarmLevel);
      const muteFlag = isMuted ? '🔇' : '';
      const alarmFlag = (currentAlarmLevel === 'CRITICAL' || currentAlarmLevel === 'EMERGENCY') ? '⚠️' : '';

      const line = `${statusIcon} ${deviceInfo?.name || deviceId} ${deviceInfo?.ward || ''} ${muteFlag}${alarmFlag}`;
      lines.push(line);
    }

    // 紧凑统计
    const total = deviceIds.length;
    let alarmCount = 0;
    for (const id of deviceIds) {
      if (stateMap[id].currentStatus === 'ALARM') alarmCount++;
    }
    lines.push('─'.repeat(Math.min(80, this.width)));
    lines.push(`总计: ${total} | 告警: ${Colors.RED}${alarmCount}${Colors.RESET}`);

    return lines.join('\n');
  }

  /**
   * 终端蜂鸣（告警音效）
   */
  beep(): void {
    process.stdout.write('\x07');
  }

  /**
   * 获取状态图标
   */
  private getStatusIcon(status: DeviceStatus, alarmLevel: AlarmLevel): string {
    if (status === 'ALARM' || status === 'FAULT') {
      return (alarmLevel === 'CRITICAL' || alarmLevel === 'EMERGENCY') ? '🔴' : '🟡';
    }
    switch (status) {
      case 'RUNNING': return '🟢';
      case 'STANDBY': return '🟡';
      case 'OFFLINE': return '⚫';
      case 'MAINTENANCE': return '🔵';
      default: return '⚪';
    }
  }

  /**
   * 格式化时间
   */
  private formatTime(date: Date): string {
    return date.toLocaleTimeString('zh-CN', { hour12: false });
  }

  /**
   * 清理屏幕
   */
  clear(): void {
    process.stdout.write(ANSI.clearScreen() + ANSI.moveCursor(1, 1));
  }

  /**
   * 显示光标
   */
  showCursor(): void {
    process.stdout.write(ANSI.showCursor());
  }

  /**
   * 隐藏光标
   */
  hideCursor(): void {
    process.stdout.write(ANSI.hideCursor());
  }

  /**
   * 获取颜色常量（供CommandHandler使用）
   */
  getColor(): typeof Colors {
    return Colors;
  }
}

export default TerminalUI;