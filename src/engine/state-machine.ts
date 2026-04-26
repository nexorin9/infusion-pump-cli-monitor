/**
 * 设备状态机引擎
 * 管理全院设备的当前状态，根据新日志事件驱动状态转换
 */

import {
  DeviceLogEntry,
  DeviceState,
  EquipmentStateMap,
  DeviceStatus,
  AlarmLevel,
  DeviceInfo,
  AlarmThreshold,
  AlarmStatistics,
  DeviceType
} from '../types.js';

// ============== 状态转换规则定义 ==============
interface StateTransition {
  from: DeviceStatus;
  to: DeviceStatus;
  trigger: 'event' | 'timeout' | 'manual';
}

// 预定义状态转换规则表
const STATE_TRANSITIONS: StateTransition[] = [
  // 正常启动流程
  { from: DeviceStatus.OFFLINE, to: DeviceStatus.STANDBY, trigger: 'event' },
  { from: DeviceStatus.STANDBY, to: DeviceStatus.RUNNING, trigger: 'event' },
  // 运行中告警
  { from: DeviceStatus.RUNNING, to: DeviceStatus.ALARM, trigger: 'event' },
  // 告警恢复
  { from: DeviceStatus.ALARM, to: DeviceStatus.RUNNING, trigger: 'event' },
  // 故障
  { from: DeviceStatus.RUNNING, to: DeviceStatus.FAULT, trigger: 'event' },
  { from: DeviceStatus.ALARM, to: DeviceStatus.FAULT, trigger: 'event' },
  { from: DeviceStatus.STANDBY, to: DeviceStatus.FAULT, trigger: 'event' },
  // 维护模式
  { from: DeviceStatus.RUNNING, to: DeviceStatus.MAINTENANCE, trigger: 'manual' },
  { from: DeviceStatus.FAULT, to: DeviceStatus.MAINTENANCE, trigger: 'manual' },
  // 维护后恢复
  { from: DeviceStatus.MAINTENANCE, to: DeviceStatus.STANDBY, trigger: 'manual' },
  // 关机
  { from: DeviceStatus.STANDBY, to: DeviceStatus.OFFLINE, trigger: 'manual' },
  { from: DeviceStatus.RUNNING, to: DeviceStatus.OFFLINE, trigger: 'manual' },
];

// 告警级别优先级
const ALARM_PRIORITY: Record<AlarmLevel, number> = {
  [AlarmLevel.EMERGENCY]: 4,
  [AlarmLevel.CRITICAL]: 3,
  [AlarmLevel.WARNING]: 2,
  [AlarmLevel.INFO]: 1,
};

// ============== 告警阈值管理器 ==============
export class AlarmThresholder {
  private thresholds: Map<string, AlarmThreshold> = new Map();
  private alarmCounts: Map<string, number> = new Map();
  private lastAlarmTime: Map<string, string> = new Map();

  constructor(defaultThreshold?: AlarmThreshold) {
    if (defaultThreshold) {
      this.defaultThreshold = defaultThreshold;
    }
  }

  private defaultThreshold: AlarmThreshold = {
    maxAlarmCount: 10,
    escalationThreshold: 5,
    escalationLevel: AlarmLevel.CRITICAL
  };

  /**
   * 设置设备告警阈值
   */
  setThreshold(deviceId: string, threshold: AlarmThreshold): void {
    this.thresholds.set(deviceId, threshold);
  }

  /**
   * 获取设备告警阈值
   */
  getThreshold(deviceId: string): AlarmThreshold {
    return this.thresholds.get(deviceId) || this.defaultThreshold;
  }

  /**
   * 记录一次告警事件
   */
  recordAlarm(deviceId: string): number {
    const now = new Date().toISOString();
    const count = (this.alarmCounts.get(deviceId) || 0) + 1;
    this.alarmCounts.set(deviceId, count);
    this.lastAlarmTime.set(deviceId, now);
    return count;
  }

  /**
   * 检查是否超过告警阈值
   */
  isThresholdExceeded(deviceId: string, level: AlarmLevel): boolean {
    const threshold = this.getThreshold(deviceId);
    const count = this.alarmCounts.get(deviceId) || 0;
    return count >= threshold.maxAlarmCount;
  }

  /**
   * 检查是否需要告警升级
   */
  shouldEscalate(deviceId: string): boolean {
    const threshold = this.getThreshold(deviceId);
    const count = this.alarmCounts.get(deviceId) || 0;
    return count >= threshold.escalationThreshold;
  }

  /**
   * 重置设备告警计数
   */
  resetCount(deviceId: string): void {
    this.alarmCounts.set(deviceId, 0);
  }

  /**
   * 获取设备告警统计
   */
  getStatistics(deviceId: string): AlarmStatistics {
    const count = this.alarmCounts.get(deviceId) || 0;
    const lastTime = this.lastAlarmTime.get(deviceId) || null;

    return {
      totalAlarms: count,
      byLevel: {
        [AlarmLevel.INFO]: count,
        [AlarmLevel.WARNING]: 0,
        [AlarmLevel.CRITICAL]: 0,
        [AlarmLevel.EMERGENCY]: 0
      } as Record<AlarmLevel, number>,
      byWard: {},
      byType: {
        [DeviceType.INFUSION_PUMP]: 0,
        [DeviceType.CARDIAC_MONITOR]: 0,
        [DeviceType.VENTILATOR]: 0,
        [DeviceType.SYRINGE_PUMP]: 0,
        [DeviceType.IPC_PUMP]: 0
      } as Record<DeviceType, number>
    };
  }

  /**
   * 清除所有告警计数
   */
  clearExpiredCounts(): void {
    this.alarmCounts.clear();
  }
}

// ============== 设备状态机引擎 ==============
export class StateMachineEngine {
  private states: EquipmentStateMap = {};
  private transitions: StateTransition[] = STATE_TRANSITIONS;
  private alarmThresholder: AlarmThresholder;
  private eventHistory: Map<string, DeviceLogEntry[]> = new Map();
  private readonly MAX_HISTORY_PER_DEVICE = 100;

  constructor(defaultThreshold?: AlarmThreshold) {
    this.alarmThresholder = new AlarmThresholder(defaultThreshold);
  }

  /**
   * 处理设备日志事件，驱动状态机
   */
  processEvent(logEntry: DeviceLogEntry): void {
    const { deviceId, status, alarmLevel, timestamp } = logEntry;

    // 获取或创建设备状态
    let state = this.states[deviceId];
    if (!state) {
      // 创建默认设备信息
      const deviceInfo: DeviceInfo = {
        id: deviceId,
        name: deviceId,
        type: logEntry.deviceType,
        ward: 'Unknown',
        location: '',
        installDate: '',
        manufacturer: '',
        model: ''
      };
      state = this.createDefaultState(deviceInfo);
    }

    // 状态转换
    const newStatus = this.getNextStatus(state.currentStatus, status, logEntry);

    // 更新状态
    state.currentStatus = newStatus;
    state.currentAlarmLevel = alarmLevel;
    state.lastUpdated = timestamp;
    state.alarmCount = this.alarmThresholder.recordAlarm(deviceId);

    // 如果是告警事件且超过阈值，设置静音
    if (this.alarmThresholder.isThresholdExceeded(deviceId, alarmLevel)) {
      state.isMuted = true;
    }

    // 保存到状态表
    this.states[deviceId] = state;

    // 记录事件历史
    this.addToHistory(logEntry);
  }

  /**
   * 根据当前状态和事件确定下一个状态
   */
  private getNextStatus(currentStatus: DeviceStatus, eventStatus: DeviceStatus, logEntry: DeviceLogEntry): DeviceStatus {
    // 直接使用事件中的状态
    if (eventStatus !== currentStatus) {
      return eventStatus;
    }

    // 根据告警级别调整
    if (logEntry.alarmLevel === AlarmLevel.CRITICAL || logEntry.alarmLevel === AlarmLevel.EMERGENCY) {
      return DeviceStatus.ALARM;
    }

    return currentStatus;
  }

  /**
   * 创建设备默认状态
   */
  private createDefaultState(deviceInfo: DeviceInfo): DeviceState {
    return {
      deviceInfo,
      currentStatus: DeviceStatus.OFFLINE,
      currentAlarmLevel: AlarmLevel.INFO,
      lastUpdated: new Date().toISOString(),
      alarmCount: 0,
      isMuted: false,
      acknowledged: false
    };
  }

  /**
   * 添加事件到历史记录
   */
  private addToHistory(logEntry: DeviceLogEntry): void {
    const history = this.eventHistory.get(logEntry.deviceId) || [];
    history.push(logEntry);

    // 限制历史记录数量
    if (history.length > this.MAX_HISTORY_PER_DEVICE) {
      history.shift();
    }

    this.eventHistory.set(logEntry.deviceId, history);
  }

  /**
   * 获取设备状态
   */
  getState(deviceId: string): DeviceState | null {
    return this.states[deviceId] || null;
  }

  /**
   * 获取所有设备状态
   */
  getAllStates(): EquipmentStateMap {
    return { ...this.states };
  }

  /**
   * 获取特定病区的所有设备
   */
  getDevicesByWard(ward: string): DeviceState[] {
    const result: DeviceState[] = [];
    for (const id of Object.keys(this.states)) {
      if (this.states[id].deviceInfo.ward === ward) {
        result.push(this.states[id]);
      }
    }
    return result;
  }

  /**
   * 获取特定告警级别的所有设备
   */
  getDevicesByAlarmLevel(level: AlarmLevel): DeviceState[] {
    const result: DeviceState[] = [];
    for (const id of Object.keys(this.states)) {
      if (this.compareAlarmLevel(this.states[id].currentAlarmLevel, level) >= 0) {
        result.push(this.states[id]);
      }
    }
    return result;
  }

  /**
   * 比较告警级别
   */
  private compareAlarmLevel(a: AlarmLevel, b: AlarmLevel): number {
    return (ALARM_PRIORITY[a] || 0) - (ALARM_PRIORITY[b] || 0);
  }

  /**
   * 获取所有 CRITICAL 及以上告警的设备
   */
  getCriticalAlarms(): DeviceState[] {
    return this.getDevicesByAlarmLevel(AlarmLevel.CRITICAL);
  }

  /**
   * 获取所有告警设备
   */
  getAllAlarms(): DeviceState[] {
    return this.getDevicesByAlarmLevel(AlarmLevel.INFO);
  }

  /**
   * 确认指定设备的告警
   */
  acknowledgeAlarm(deviceId: string): boolean {
    const state = this.states[deviceId];
    if (!state) return false;

    state.alarmCount = 0;
    state.acknowledged = true;
    state.ackTime = new Date().toISOString();
    this.alarmThresholder.resetCount(deviceId);
    this.states[deviceId] = state;
    return true;
  }

  /**
   * 确认所有告警
   */
  acknowledgeAllAlarms(): number {
    let count = 0;
    for (const deviceId of Object.keys(this.states)) {
      if (this.states[deviceId].alarmCount > 0) {
        this.states[deviceId].alarmCount = 0;
        this.states[deviceId].acknowledged = true;
        this.states[deviceId].ackTime = new Date().toISOString();
        this.alarmThresholder.resetCount(deviceId);
        count++;
      }
    }
    return count;
  }

  /**
   * 静音指定设备
   */
  muteDevice(deviceId: string): boolean {
    const state = this.states[deviceId];
    if (!state) return false;

    state.isMuted = true;
    this.states[deviceId] = state;
    return true;
  }

  /**
   * 取消设备静音
   */
  unmuteDevice(deviceId: string): boolean {
    const state = this.states[deviceId];
    if (!state) return false;

    state.isMuted = false;
    this.states[deviceId] = state;
    return true;
  }

  /**
   * 初始化设备状态
   */
  initializeDevice(deviceInfo: DeviceInfo): void {
    if (!this.states[deviceInfo.id]) {
      const state = this.createDefaultState(deviceInfo);
      state.deviceInfo = deviceInfo;
      state.currentStatus = DeviceStatus.STANDBY;
      this.states[deviceInfo.id] = state;
    }
  }

  /**
   * 批量初始化设备
   */
  initializeDevices(devices: DeviceInfo[]): void {
    for (const device of devices) {
      this.initializeDevice(device);
    }
  }

  /**
   * 获取设备事件历史
   */
  getDeviceHistory(deviceId: string): DeviceLogEntry[] {
    return this.eventHistory.get(deviceId) || [];
  }

  /**
   * 获取告警统计信息
   */
  getAlarmStatistics(): {
    totalDevices: number;
    onlineDevices: number;
    alarmDevices: number;
    faultDevices: number;
    criticalCount: number;
    byWard: Record<string, number>;
    byType: Record<string, number>;
  } {
    let online = 0;
    let alarm = 0;
    let fault = 0;
    let critical = 0;
    const byWard: Record<string, number> = {};
    const byType: Record<string, number> = {};

    for (const id of Object.keys(this.states)) {
      const state = this.states[id];
      if (state.currentStatus !== DeviceStatus.OFFLINE &&
          state.currentStatus !== DeviceStatus.MAINTENANCE) {
        online++;
      }
      if (state.currentStatus === DeviceStatus.ALARM) alarm++;
      if (state.currentStatus === DeviceStatus.FAULT) fault++;
      if (state.currentAlarmLevel === AlarmLevel.CRITICAL ||
          state.currentAlarmLevel === AlarmLevel.EMERGENCY) critical++;

      const ward = state.deviceInfo.ward;
      byWard[ward] = (byWard[ward] || 0) + 1;

      const type = state.deviceInfo.type;
      byType[type] = (byType[type] || 0) + 1;
    }

    return {
      totalDevices: Object.keys(this.states).length,
      onlineDevices: online,
      alarmDevices: alarm,
      faultDevices: fault,
      criticalCount: critical,
      byWard,
      byType
    };
  }

  /**
   * 获取设备状态快照（用于存档）
   */
  getStateSnapshot(): EquipmentStateMap {
    return { ...this.states };
  }
}

// 导出
export default StateMachineEngine;