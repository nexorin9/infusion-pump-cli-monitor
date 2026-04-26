/**
 * CLI交互命令处理器
 * 支持过滤、告警确认、静音、查看帮助等交互命令
 */

import {
  EquipmentStateMap,
  DeviceState,
  AlarmLevel,
} from '../types.js';
import { StateMachineEngine } from '../engine/state-machine.js';
import { TerminalUI, Colors } from '../ui/terminal-ui.js';

// 命令接口（本地定义，不依赖共享types）
interface Command {
  name: string;
  description: string;
  aliases: string[];
  execute(
    args: string[],
    registry: CommandRegistry,
    engine: StateMachineEngine,
    ui: TerminalUI,
    stateMap: EquipmentStateMap,
    filterState?: FilterState
  ): string | void;
}

// 过滤状态接口
interface FilterState {
  ward?: string;
  deviceType?: string;
  alarmLevel?: string;
}

// 命令注册表
class CommandRegistry {
  private commands: Map<string, Command> = new Map();
  private aliases: Map<string, string> = new Map();

  register(command: Command): void {
    this.commands.set(command.name, command);
    for (const alias of command.aliases) {
      this.aliases.set(alias, command.name);
    }
  }

  get(name: string): Command | undefined {
    let cmd = this.commands.get(name);
    if (cmd) return cmd;
    const actualName = this.aliases.get(name);
    if (actualName) {
      cmd = this.commands.get(actualName);
    }
    return cmd;
  }

  getAll(): Command[] {
    return Array.from(this.commands.values());
  }
}

// 帮助命令
class HelpCommand implements Command {
  name = 'help';
  description = '显示帮助信息';
  aliases: string[] = ['h', '?'];

  execute(args: string[], registry: CommandRegistry, engine: StateMachineEngine, ui: TerminalUI, stateMap: EquipmentStateMap, filterState?: FilterState): void {
    const lines: string[] = [];
    lines.push('');
    lines.push(`${Colors.CYAN}${Colors.BOLD}输液泵边缘CLI监控终端 - 帮助${Colors.RESET}`);
    lines.push('─'.repeat(60));
    lines.push('');

    const commands = registry.getAll();
    for (const cmd of commands) {
      const aliasStr = cmd.aliases.length > 0 ? `(${cmd.aliases.join(', ')})` : '';
      lines.push(`  ${Colors.GREEN}${cmd.name.padEnd(12)}${Colors.RESET} ${aliasStr.padEnd(15)} ${cmd.description}`);
    }

    lines.push('');
    lines.push(`${Colors.DIM}提示: 输入命令名直接执行，如 'filter ICU'${Colors.RESET}`);
    lines.push('');

    console.log(lines.join('\n'));
  }
}

// 退出命令
class QuitCommand implements Command {
  name = 'quit';
  description = '退出监控程序';
  aliases: string[] = ['q', 'exit'];

  execute(args: string[], registry: CommandRegistry, engine: StateMachineEngine, ui: TerminalUI, stateMap: EquipmentStateMap, filterState?: FilterState): void {
    console.log(`${Colors.YELLOW}正在退出监控程序...${Colors.RESET}`);
    ui.showCursor();
    process.exit(0);
  }
}

// 过滤命令
class FilterCommand implements Command {
  name = 'filter';
  description = '按病区/设备类型/告警级别过滤显示';
  aliases: string[] = ['f', '过滤'];

  execute(args: string[], registry: CommandRegistry, engine: StateMachineEngine, ui: TerminalUI, stateMap: EquipmentStateMap, filterState?: FilterState): string | void {
    if (args.length === 0) {
      if (!filterState || Object.keys(filterState).length === 0) {
        console.log(`${Colors.DIM}当前未设置过滤条件${Colors.RESET}`);
      } else {
        console.log(`${Colors.CYAN}当前过滤条件:${Colors.RESET}`);
        if (filterState.ward) console.log(`  病区: ${filterState.ward}`);
        if (filterState.deviceType) console.log(`  设备类型: ${filterState.deviceType}`);
        if (filterState.alarmLevel) console.log(`  告警级别: ${filterState.alarmLevel}`);
      }
      return;
    }

    const filter: FilterState = { ...filterState };
    let i = 0;
    while (i < args.length) {
      const arg = args[i].toLowerCase();
      if (arg === '--ward' || arg === '-w') {
        filter.ward = args[++i];
      } else if (arg === '--type' || arg === '-t') {
        filter.deviceType = args[++i].toUpperCase();
      } else if (arg === '--level' || arg === '-l') {
        filter.alarmLevel = args[++i].toUpperCase();
      } else if (arg === 'clear' || arg === 'all') {
        return 'CLEAR_FILTER';
      } else {
        filter.ward = args[i];
      }
      i++;
    }
    return JSON.stringify(filter);
  }
}

// 静音命令
class MuteCommand implements Command {
  name = 'mute';
  description = '静音指定设备或全部设备';
  aliases: string[] = ['m', '静音'];

  execute(args: string[], registry: CommandRegistry, engine: StateMachineEngine, ui: TerminalUI, stateMap: EquipmentStateMap, filterState?: FilterState): string | void {
    if (args.length === 0) {
      console.log(`${Colors.RED}请指定要静音的设备ID，或使用 'mute all' 静音所有告警设备${Colors.RESET}`);
      return;
    }

    const target = args[0].toLowerCase();
    if (target === 'all') {
      const allStates = engine.getAllStates();
      let count = 0;
      for (const deviceId of Object.keys(allStates)) {
        if (engine.muteDevice(deviceId)) count++;
      }
      console.log(`${Colors.YELLOW}已静音 ${count} 个设备${Colors.RESET}`);
      return 'REFRESH';
    }

    const deviceId = args[0];
    if (engine.muteDevice(deviceId)) {
      console.log(`${Colors.GREEN}已静音设备 ${deviceId}${Colors.RESET}`);
      return 'REFRESH';
    } else {
      console.log(`${Colors.RED}设备 ${deviceId} 不存在${Colors.RESET}`);
    }
  }
}

// 取消静音命令
class UnmuteCommand implements Command {
  name = 'unmute';
  description = '取消设备静音';
  aliases: string[] = ['u', '取消静音'];

  execute(args: string[], registry: CommandRegistry, engine: StateMachineEngine, ui: TerminalUI, stateMap: EquipmentStateMap, filterState?: FilterState): string | void {
    if (args.length === 0) {
      console.log(`${Colors.RED}请指定要取消静音的设备ID${Colors.RESET}`);
      return;
    }

    const deviceId = args[0];
    if (engine.unmuteDevice(deviceId)) {
      console.log(`${Colors.GREEN}已取消静音设备 ${deviceId}${Colors.RESET}`);
      return 'REFRESH';
    } else {
      console.log(`${Colors.RED}设备 ${deviceId} 不存在${Colors.RESET}`);
    }
  }
}

// 确认告警命令
class AckCommand implements Command {
  name = 'ack';
  description = '确认指定设备的告警';
  aliases: string[] = ['a', '确认'];

  execute(args: string[], registry: CommandRegistry, engine: StateMachineEngine, ui: TerminalUI, stateMap: EquipmentStateMap, filterState?: FilterState): string | void {
    if (args.length === 0) {
      console.log(`${Colors.RED}请指定要确认的设备ID，或使用 'ack-all' 确认所有告警${Colors.RESET}`);
      return;
    }

    const deviceId = args[0];
    if (engine.acknowledgeAlarm(deviceId)) {
      console.log(`${Colors.GREEN}已确认设备 ${deviceId} 的告警${Colors.RESET}`);
      return 'REFRESH';
    } else {
      console.log(`${Colors.RED}设备 ${deviceId} 不存在${Colors.RESET}`);
    }
  }
}

// 确认所有告警命令
class AckAllCommand implements Command {
  name = 'ack-all';
  description = '确认所有设备的告警';
  aliases: string[] = ['aa', '确认全部'];

  execute(args: string[], registry: CommandRegistry, engine: StateMachineEngine, ui: TerminalUI, stateMap: EquipmentStateMap, filterState?: FilterState): string | void {
    const count = engine.acknowledgeAllAlarms();
    console.log(`${Colors.GREEN}已确认 ${count} 个设备的告警${Colors.RESET}`);
    return 'REFRESH';
  }
}

// 刷新命令
class RefreshCommand implements Command {
  name = 'refresh';
  description = '强制刷新UI显示';
  aliases: string[] = ['r', '刷新'];

  execute(args: string[], registry: CommandRegistry, engine: StateMachineEngine, ui: TerminalUI, stateMap: EquipmentStateMap, filterState?: FilterState): string {
    return 'REFRESH';
  }
}

// 设备详情命令
class DetailCommand implements Command {
  name = 'detail';
  description = '显示指定设备的详细信息';
  aliases: string[] = ['d', '详情', '设备详情'];

  execute(args: string[], registry: CommandRegistry, engine: StateMachineEngine, ui: TerminalUI, stateMap: EquipmentStateMap, filterState?: FilterState): void {
    if (args.length === 0) {
      console.log(`${Colors.RED}请指定设备ID，如 'detail PUMP-001'${Colors.RESET}`);
      return;
    }

    const deviceId = args[0];
    const state = engine.getState(deviceId);

    if (!state) {
      console.log(`${Colors.RED}设备 ${deviceId} 不存在${Colors.RESET}`);
      return;
    }

    const lines: string[] = [];
    lines.push('');
    lines.push(`${Colors.CYAN}${Colors.BOLD}设备详情: ${deviceId}${Colors.RESET}`);
    lines.push('─'.repeat(60));
    lines.push(`设备名称: ${state.deviceInfo?.name || deviceId}`);
    lines.push(`设备类型: ${state.deviceInfo?.type || '-'}`);
    lines.push(`所属病区: ${state.deviceInfo?.ward || '-'}`);
    lines.push(`位置: ${state.deviceInfo?.location || '-'}`);
    lines.push(`厂商: ${state.deviceInfo?.manufacturer || '-'}`);
    lines.push(`型号: ${state.deviceInfo?.model || '-'}`);
    lines.push('');
    lines.push(`当前状态: ${Colors.GREEN}${state.currentStatus}${Colors.RESET}`);
    lines.push(`告警级别: ${this.getAlarmColor(state.currentAlarmLevel)}${state.currentAlarmLevel}${Colors.RESET}`);
    lines.push(`最后更新: ${state.lastUpdated || '-'}`);
    lines.push(`告警次数: ${state.alarmCount}`);
    lines.push(`静音状态: ${state.isMuted ? '已静音' : '未静音'}`);
    lines.push(`确认状态: ${state.acknowledged ? '已确认' : '未确认'}`);

    if (state.ackTime) {
      lines.push(`确认时间: ${state.ackTime}`);
    }

    const history = engine.getDeviceHistory(deviceId);
    if (history.length > 0) {
      lines.push('');
      lines.push(`${Colors.CYAN}最近事件 (共${history.length}条):${Colors.RESET}`);
      const recentHistory = history.slice(-5).reverse();
      for (const entry of recentHistory) {
        lines.push(`  [${entry.timestamp}] ${entry.status} - ${entry.alarmMessage}`);
      }
    }

    lines.push('');
    console.log(lines.join('\n'));
  }

  private getAlarmColor(level: AlarmLevel): string {
    switch (level) {
      case AlarmLevel.EMERGENCY:
      case AlarmLevel.CRITICAL:
        return Colors.RED;
      case AlarmLevel.WARNING:
        return Colors.YELLOW;
      default:
        return Colors.GREEN;
    }
  }
}

// 病区列表命令
class WardsCommand implements Command {
  name = 'wards';
  description = '显示所有病区及设备统计';
  aliases: string[] = ['w', '病区'];

  execute(args: string[], registry: CommandRegistry, engine: StateMachineEngine, ui: TerminalUI, stateMap: EquipmentStateMap, filterState?: FilterState): void {
    const allStates = engine.getAllStates();
    const wardStats: Map<string, { total: number; alarm: number; running: number; fault: number }> = new Map();

    for (const deviceId of Object.keys(allStates)) {
      const state = allStates[deviceId];
      const ward = state.deviceInfo?.ward || '未知';

      if (!wardStats.has(ward)) {
        wardStats.set(ward, { total: 0, alarm: 0, running: 0, fault: 0 });
      }

      const stats = wardStats.get(ward)!;
      stats.total++;
      if (state.currentStatus === 'ALARM') stats.alarm++;
      else if (state.currentStatus === 'RUNNING') stats.running++;
      else if (state.currentStatus === 'FAULT') stats.fault++;
    }

    const lines: string[] = [];
    lines.push('');
    lines.push(`${Colors.CYAN}${Colors.BOLD}病区设备统计${Colors.RESET}`);
    lines.push('─'.repeat(60));

    for (const [ward, stats] of wardStats) {
      const alarmStr = stats.alarm > 0 ? `${Colors.RED}[告警${stats.alarm}]${Colors.RESET}` : '';
      const faultStr = stats.fault > 0 ? `${Colors.RED}[故障${stats.fault}]${Colors.RESET}` : '';
      lines.push(`  ${ward.padEnd(15)} 总数: ${stats.total}  运行: ${stats.running}  ${alarmStr} ${faultStr}`);
    }

    lines.push('');
    console.log(lines.join('\n'));
  }
}

// 统计信息命令
class StatsCommand implements Command {
  name = 'stats';
  description = '显示全局统计信息';
  aliases: string[] = ['s', '统计'];

  execute(args: string[], registry: CommandRegistry, engine: StateMachineEngine, ui: TerminalUI, stateMap: EquipmentStateMap, filterState?: FilterState): void {
    const stats = engine.getAlarmStatistics();

    const lines: string[] = [];
    lines.push('');
    lines.push(`${Colors.CYAN}${Colors.BOLD}全局统计信息${Colors.RESET}`);
    lines.push('─'.repeat(60));
    lines.push(`设备总数: ${stats.totalDevices}`);
    lines.push(`${Colors.GREEN}在线设备: ${stats.onlineDevices}${Colors.RESET}`);
    lines.push(`${Colors.RED}告警设备: ${stats.alarmDevices}${Colors.RESET}`);
    lines.push(`${Colors.RED}故障设备: ${stats.faultDevices}${Colors.RESET}`);
    lines.push(`${Colors.RED}严重告警: ${stats.criticalCount}${Colors.RESET}`);
    lines.push('');

    if (Object.keys(stats.byWard).length > 0) {
      lines.push(`${Colors.CYAN}按病区统计:${Colors.RESET}`);
      for (const [ward, count] of Object.entries(stats.byWard)) {
        lines.push(`  ${ward}: ${count}台`);
      }
    }

    if (Object.keys(stats.byType).length > 0) {
      lines.push('');
      lines.push(`${Colors.CYAN}按类型统计:${Colors.RESET}`);
      for (const [type, count] of Object.entries(stats.byType)) {
        lines.push(`  ${type}: ${count}台`);
      }
    }

    lines.push('');
    console.log(lines.join('\n'));
  }
}

// 清屏命令
class ClearCommand implements Command {
  name = 'clear';
  description = '清屏';
  aliases: string[] = ['cls'];

  execute(args: string[], registry: CommandRegistry, engine: StateMachineEngine, ui: TerminalUI, stateMap: EquipmentStateMap, filterState?: FilterState): string {
    ui.clear();
    return 'REFRESH';
  }
}

// 命令处理器
export class CommandHandler {
  private registry: CommandRegistry;
  private engine: StateMachineEngine;
  private ui: TerminalUI;
  private filterState: FilterState = {};

  constructor(engine: StateMachineEngine, ui: TerminalUI) {
    this.engine = engine;
    this.ui = ui;
    this.registry = new CommandRegistry();

    this.registry.register(new HelpCommand());
    this.registry.register(new QuitCommand());
    this.registry.register(new FilterCommand());
    this.registry.register(new MuteCommand());
    this.registry.register(new UnmuteCommand());
    this.registry.register(new AckCommand());
    this.registry.register(new AckAllCommand());
    this.registry.register(new RefreshCommand());
    this.registry.register(new DetailCommand());
    this.registry.register(new WardsCommand());
    this.registry.register(new StatsCommand());
    this.registry.register(new ClearCommand());
  }

  /**
   * 处理用户输入
   */
  processInput(input: string): string | void {
    const trimmed = input.trim();
    if (!trimmed) return;

    const parts = trimmed.split(/\s+/);
    const commandName = parts[0].toLowerCase();
    const args = parts.slice(1);

    const command = this.registry.get(commandName);
    if (!command) {
      console.log(`${Colors.RED}未知命令: ${commandName}，输入 'help' 查看帮助${Colors.RESET}`);
      return;
    }

    try {
      const result = command.execute(
        args,
        this.registry,
        this.engine,
        this.ui,
        this.engine.getAllStates(),
        this.filterState
      );

      if (result === 'REFRESH') {
        return 'REFRESH';
      } else if (result === 'CLEAR_FILTER') {
        this.filterState = {};
        return 'CLEAR_FILTER';
      } else if (typeof result === 'string' && result.startsWith('{')) {
        this.filterState = JSON.parse(result);
        return 'FILTER_UPDATED';
      }

      return result;
    } catch (error) {
      console.log(`${Colors.RED}命令执行错误: ${error}${Colors.RESET}`);
    }
  }

  /**
   * 获取过滤状态
   */
  getFilterState(): FilterState {
    return { ...this.filterState };
  }

  /**
   * 设置过滤状态
   */
  setFilterState(filter: FilterState): void {
    this.filterState = filter;
  }

  /**
   * 清除过滤状态
   */
  clearFilter(): void {
    this.filterState = {};
  }

  /**
   * 获取当前过滤后的设备状态
   */
  getFilteredState(): EquipmentStateMap {
    const allStates = this.engine.getAllStates();

    if (Object.keys(this.filterState).length === 0) {
      return allStates;
    }

    const filtered: EquipmentStateMap = {};
    for (const [deviceId, state] of Object.entries(allStates)) {
      let match = true;

      if (this.filterState.ward && state.deviceInfo?.ward !== this.filterState.ward) {
        match = false;
      }

      if (this.filterState.deviceType && state.deviceInfo?.type !== this.filterState.deviceType) {
        match = false;
      }

      if (this.filterState.alarmLevel) {
        const filterLevel = this.filterState.alarmLevel as AlarmLevel;
        if (!this.compareAlarmLevel(state.currentAlarmLevel, filterLevel)) {
          match = false;
        }
      }

      if (match) {
        filtered[deviceId] = state;
      }
    }

    return filtered;
  }

  private compareAlarmLevel(actual: AlarmLevel, filter: AlarmLevel): boolean {
    const levels: AlarmLevel[] = [AlarmLevel.INFO, AlarmLevel.WARNING, AlarmLevel.CRITICAL, AlarmLevel.EMERGENCY];
    const actualIndex = levels.indexOf(actual);
    const filterIndex = levels.indexOf(filter);
    return actualIndex >= filterIndex;
  }
}

// 导出
export { FilterState };
export default CommandHandler;