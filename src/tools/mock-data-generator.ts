/**
 * 模拟数据生成器
 * 生成设备日志数据用于开发和测试
 */

import { DeviceInfo, DeviceType, DeviceStatus, AlarmLevel, DeviceLogEntry } from '../types.js';

// 模拟设备列表：10个设备分布在5个病区
const MOCK_DEVICES: DeviceInfo[] = [
  {
    id: 'PUMP-001',
    name: '心内科ICU 1号输液泵',
    type: DeviceType.INFUSION_PUMP,
    ward: '心内科ICU',
    location: '3楼12床',
    installDate: '2023-06-15',
    manufacturer: 'Baxter',
    model: 'Baxter Colleague 3',
    serialNumber: 'BX3-2023-001'
  },
  {
    id: 'PUMP-002',
    name: '心内科ICU 2号输液泵',
    type: DeviceType.INFUSION_PUMP,
    ward: '心内科ICU',
    location: '3楼13床',
    installDate: '2023-06-15',
    manufacturer: 'Baxter',
    model: 'Baxter Colleague 3',
    serialNumber: 'BX3-2023-002'
  },
  {
    id: 'PUMP-003',
    name: '心内科ICU 3号输液泵',
    type: DeviceType.INFUSION_PUMP,
    ward: '心内科ICU',
    location: '3楼14床',
    installDate: '2023-08-20',
    manufacturer: 'Fresenius',
    model: 'Fresenius Kabi IV',
    serialNumber: 'FK4-2023-003'
  },
  {
    id: 'PUMP-004',
    name: '神经内科ICU 1号输液泵',
    type: DeviceType.INFUSION_PUMP,
    ward: '神经内科ICU',
    location: '5楼8床',
    installDate: '2023-07-10',
    manufacturer: 'Braun',
    model: 'B. Braun Space',
    serialNumber: 'BB-SP-2023-004'
  },
  {
    id: 'PUMP-005',
    name: '神经内科ICU 2号输液泵',
    type: DeviceType.INFUSION_PUMP,
    ward: '神经内科ICU',
    location: '5楼9床',
    installDate: '2023-07-10',
    manufacturer: 'Braun',
    model: 'B. Braun Space',
    serialNumber: 'BB-SP-2023-005'
  },
  {
    id: 'MON-001',
    name: '神经内科ICU 心电监护仪',
    type: DeviceType.CARDIAC_MONITOR,
    ward: '神经内科ICU',
    location: '5楼10床',
    installDate: '2023-09-01',
    manufacturer: 'Siemens',
    model: 'Siemens SC6000',
    serialNumber: 'SC6-2023-001'
  },
  {
    id: 'PUMP-006',
    name: '普外科 1号输液泵',
    type: DeviceType.INFUSION_PUMP,
    ward: '普外科',
    location: '7楼3床',
    installDate: '2024-01-15',
    manufacturer: 'Baxter',
    model: 'Baxter Colleague 3',
    serialNumber: 'BX3-2024-006'
  },
  {
    id: 'PUMP-007',
    name: '普外科 2号输液泵',
    type: DeviceType.INFUSION_PUMP,
    ward: '普外科',
    location: '7楼4床',
    installDate: '2024-01-15',
    manufacturer: 'Fresenius',
    model: 'Fresenius Kabi IV',
    serialNumber: 'FK4-2024-007'
  },
  {
    id: 'PUMP-008',
    name: '急诊 输液泵',
    type: DeviceType.INFUSION_PUMP,
    ward: '急诊',
    location: '1楼抢救室1',
    installDate: '2024-02-01',
    manufacturer: 'Siemens',
    model: 'Siemens Infusomat',
    serialNumber: 'SI-2024-008'
  },
  {
    id: 'MON-002',
    name: '急诊 心电监护仪',
    type: DeviceType.CARDIAC_MONITOR,
    ward: '急诊',
    location: '1楼抢救室2',
    installDate: '2024-02-01',
    manufacturer: 'Siemens',
    model: 'Siemens SC6000',
    serialNumber: 'SC6-2024-002'
  },
  {
    id: 'PUMP-009',
    name: '儿科 输液泵',
    type: DeviceType.SYRINGE_PUMP,
    ward: '儿科',
    location: '8楼2床',
    installDate: '2024-03-01',
    manufacturer: 'B. Braun',
    model: 'B. Braun Perfusor',
    serialNumber: 'BB-PF-2024-009'
  }
];

// 告警代码映射
const ALARM_CODES: Record<string, { level: AlarmLevel; message: string }> = {
  'OCCL': { level: AlarmLevel.WARNING, message: '管路阻塞' },
  'AIR': { level: AlarmLevel.WARNING, message: '空气进入管路' },
  'FLOW': { level: AlarmLevel.CRITICAL, message: '流速异常' },
  'DOOR': { level: AlarmLevel.WARNING, message: '泵门未关闭' },
  'BATTERY': { level: AlarmLevel.WARNING, message: '电池电量低' },
  'EMPTY': { level: AlarmLevel.CRITICAL, message: '输液袋空' },
  'PRESSURE': { level: AlarmLevel.WARNING, message: '压力过高' },
  'DRIP': { level: AlarmLevel.INFO, message: '滴液传感器异常' },
  'E001': { level: AlarmLevel.CRITICAL, message: '设备故障 - 需要维修' },
  'E002': { level: AlarmLevel.EMERGENCY, message: '设备严重故障 - 立即处理' },
  'HEART': { level: AlarmLevel.CRITICAL, message: '心率异常' },
  'SPO2': { level: AlarmLevel.WARNING, message: '血氧饱和度低' },
  'BP': { level: AlarmLevel.WARNING, message: '血压异常' }
};

// 设备型号到品牌的映射（用于生成不同格式日志）
const DEVICE_BRANDS: Record<string, 'baxter' | 'braun' | 'siemens' | 'generic'> = {
  'Baxter Colleague 3': 'baxter',
  'Baxter Colleague': 'baxter',
  'Fresenius Kabi IV': 'generic',
  'B. Braun Space': 'braun',
  'B. Braun Perfusor': 'braun',
  'Siemens SC6000': 'siemens',
  'Siemens Infusomat': 'siemens'
};

/**
 * 生成当前时间戳（ISO格式）
 */
function getCurrentTimestamp(): string {
  return new Date().toISOString();
}

/**
 * 生成随机ID
 */
function generateRandomId(): string {
  return Math.random().toString(36).substring(2, 10).toUpperCase();
}

/**
 * 模拟数据生成器类
 */
export class MockDataGenerator {
  private deviceList: DeviceInfo[];
  private intervalId: NodeJS.Timeout | null = null;
  private fileHandle: number | null = null;

  constructor() {
    this.deviceList = [...MOCK_DEVICES];
  }

  /**
   * 获取设备列表
   */
  getDevices(): DeviceInfo[] {
    return [...MOCK_DEVICES];
  }

  /**
   * 生成单条日志条目
   * @param deviceId 可选，指定设备ID，默认随机
   * @param forceStatus 可选，强制指定状态
   */
  generateEntry(deviceId?: string, forceStatus?: DeviceStatus): DeviceLogEntry {
    const device = deviceId
      ? this.deviceList.find(d => d.id === deviceId) || this.deviceList[0]
      : this.deviceList[Math.floor(Math.random() * this.deviceList.length)];

    // 确定状态和告警级别
    let status: DeviceStatus;
    let alarmLevel: AlarmLevel = AlarmLevel.INFO;
    let alarmCode = 'OK';
    let alarmMessage = '正常运行';

    if (forceStatus) {
      status = forceStatus;
      if (status === DeviceStatus.ALARM) {
        const alarmKeys = Object.keys(ALARM_CODES);
        const key = alarmKeys[Math.floor(Math.random() * alarmKeys.length)];
        alarmCode = key;
        const alarm = ALARM_CODES[key];
        alarmLevel = alarm.level;
        alarmMessage = alarm.message;
      } else if (status === DeviceStatus.FAULT) {
        alarmCode = 'E001';
        alarmLevel = AlarmLevel.CRITICAL;
        alarmMessage = '设备故障 - 需要维修';
      }
    } else {
      // 正常情况：90% RUNNING，8% ALARM/WARNING，2% FAULT/OFFLINE
      const rand = Math.random();
      if (rand < 0.90) {
        status = DeviceStatus.RUNNING;
      } else if (rand < 0.97) {
        status = DeviceStatus.ALARM;
        const alarmKeys = Object.keys(ALARM_CODES);
        const key = alarmKeys[Math.floor(Math.random() * alarmKeys.length)];
        alarmCode = key;
        const alarm = ALARM_CODES[key];
        alarmLevel = alarm.level;
        alarmMessage = alarm.message;
      } else if (rand < 0.99) {
        status = DeviceStatus.FAULT;
        alarmCode = 'E001';
        alarmLevel = AlarmLevel.CRITICAL;
        alarmMessage = '设备故障 - 需要维修';
      } else {
        status = DeviceStatus.OFFLINE;
        alarmCode = 'OFFLINE';
        alarmMessage = '设备离线';
      }
    }

    // 根据设备品牌选择日志格式
    const brand = DEVICE_BRANDS[device.model] || 'generic';
    let raw: string;

    switch (brand) {
      case 'baxter':
        raw = this.generateBaxterLog(device.id, status, alarmCode, alarmMessage);
        break;
      case 'braun':
        raw = this.generateBraunLog(device.id, status, alarmCode, alarmMessage);
        break;
      case 'siemens':
        raw = this.generateSiemensLog(device.id, status, alarmCode, alarmMessage);
        break;
      default:
        raw = this.generateGenericLog(device.id, status, alarmCode, alarmMessage);
    }

    return {
      timestamp: getCurrentTimestamp(),
      deviceId: device.id,
      deviceType: device.type,
      status,
      alarmLevel,
      alarmCode,
      alarmMessage,
      raw
    };
  }

  /**
   * 生成 Baxter 格式日志
   */
  private generateBaxterLog(deviceId: string, status: DeviceStatus, alarmCode: string, alarmMessage: string): string {
    const ts = new Date().toISOString();
    return `${ts} | ${deviceId} | ${status} | ${alarmCode} | ${alarmMessage}`;
  }

  /**
   * 生成 Braun 格式日志
   */
  private generateBraunLog(deviceId: string, status: DeviceStatus, alarmCode: string, alarmMessage: string): string {
    const ts = new Date().toISOString();
    return `[${ts}] DEV:${deviceId} STS:${status} ALM:${alarmCode === 'OK' ? '0' : alarmCode} MSG:${alarmMessage}`;
  }

  /**
   * 生成 Siemens 格式日志
   */
  private generateSiemensLog(deviceId: string, status: DeviceStatus, alarmCode: string, alarmMessage: string): string {
    const ts = new Date().toISOString();
    return `TIME=${ts}|ID=${deviceId}|STATUS=${status}|ALARM=${alarmCode === 'OK' ? 'NONE' : alarmCode}|MSG=${alarmMessage}`;
  }

  /**
   * 生成通用格式日志
   */
  private generateGenericLog(deviceId: string, status: DeviceStatus, alarmCode: string, alarmMessage: string): string {
    const ts = new Date().toISOString();
    return `${ts} ${deviceId} ${status} ${alarmCode} ${alarmMessage}`;
  }

  /**
   * 生成历史日志数组
   */
  generateHistoricalLog(count: number): DeviceLogEntry[] {
    const entries: DeviceLogEntry[] = [];
    const now = Date.now();

    for (let i = 0; i < count; i++) {
      // 随机回溯时间（最多1天前）
      const offsetMs = Math.random() * 24 * 60 * 60 * 1000;
      const timestamp = new Date(now - offsetMs).toISOString();

      const device = this.deviceList[Math.floor(Math.random() * this.deviceList.length)];

      // 正常情况：95% RUNNING，4% ALARM，1% FAULT
      const rand = Math.random();
      let status: DeviceStatus;
      let alarmLevel: AlarmLevel = AlarmLevel.INFO;
      let alarmCode = 'OK';
      let alarmMessage = '正常运行';

      if (rand < 0.95) {
        status = DeviceStatus.RUNNING;
      } else if (rand < 0.99) {
        status = DeviceStatus.ALARM;
        const alarmKeys = Object.keys(ALARM_CODES);
        const key = alarmKeys[Math.floor(Math.random() * alarmKeys.length)];
        alarmCode = key;
        const alarm = ALARM_CODES[key];
        alarmLevel = alarm.level;
        alarmMessage = alarm.message;
      } else {
        status = DeviceStatus.FAULT;
        alarmCode = 'E001';
        alarmLevel = AlarmLevel.CRITICAL;
        alarmMessage = '设备故障 - 需要维修';
      }

      const brand = DEVICE_BRANDS[device.model] || 'generic';
      let raw: string;

      switch (brand) {
        case 'baxter':
          raw = `${timestamp} | ${device.id} | ${status} | ${alarmCode} | ${alarmMessage}`;
          break;
        case 'braun':
          raw = `[${timestamp}] DEV:${device.id} STS:${status} ALM:${alarmCode === 'OK' ? '0' : alarmCode} MSG:${alarmMessage}`;
          break;
        case 'siemens':
          raw = `TIME=${timestamp}|ID=${device.id}|STATUS=${status}|ALARM=${alarmCode === 'OK' ? 'NONE' : alarmCode}|MSG=${alarmMessage}`;
          break;
        default:
          raw = `${timestamp} ${device.id} ${status} ${alarmCode} ${alarmMessage}`;
      }

      entries.push({
        timestamp,
        deviceId: device.id,
        deviceType: device.type,
        status,
        alarmLevel,
        alarmCode,
        alarmMessage,
        raw
      });
    }

    // 按时间排序
    entries.sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());

    return entries;
  }

  /**
   * 将日志追加写入文件
   */
  async writeToFile(filepath: string, entry?: DeviceLogEntry): Promise<void> {
    const fs = await import('fs');
    const logEntry = entry || this.generateEntry();
    const line = logEntry.raw + '\n';

    fs.appendFileSync(filepath, line, 'utf-8');
  }

  /**
   * 开始定时生成日志
   * @param filepath 日志文件路径
   * @param intervalMs 间隔时间（毫秒），默认10000（10秒）
   */
  startGenerating(filepath: string, intervalMs: number = 10000): void {
    if (this.intervalId) {
      this.stopGenerating();
    }

    // 先写入初始数据
    const initialEntries = this.generateHistoricalLog(10);
    const fs = require('fs');
    const lines = initialEntries.map(e => e.raw).join('\n') + '\n';
    fs.appendFileSync(filepath, lines, 'utf-8');

    // 定时生成
    this.intervalId = setInterval(() => {
      this.writeToFile(filepath);
    }, intervalMs);
  }

  /**
   * 停止定时生成
   */
  stopGenerating(): void {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
  }

  /**
   * 生成示例数据文件
   */
  async generateSampleDataFile(filepath: string, count: number = 100): Promise<void> {
    const fs = await import('fs');
    const entries = this.generateHistoricalLog(count);
    const lines = entries.map(e => e.raw).join('\n') + '\n';
    fs.writeFileSync(filepath, lines, 'utf-8');
  }
}

// 导出单例
export const mockDataGenerator = new MockDataGenerator();

// 导出默认生成函数
export function createMockGenerator(): MockDataGenerator {
  return new MockDataGenerator();
}