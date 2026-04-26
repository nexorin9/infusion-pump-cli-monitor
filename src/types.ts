/**
 * 设备日志数据模型
 * 定义输液泵/监护仪等医疗设备的类型系统
 */

// 设备类型枚举
export enum DeviceType {
  INFUSION_PUMP = 'INFUSION_PUMP',       // 输液泵
  CARDIAC_MONITOR = 'CARDIAC_MONITOR',   // 心电监护仪
  VENTILATOR = 'VENTILATOR',             // 呼吸机
  SYRINGE_PUMP = 'SYRINGE_PUMP',         // 注射泵
  IPC_PUMP = 'IPC_PUMP'                  // 智能输液泵（IPC=Intelligent Peristaltic Pump）
}

// 设备状态枚举
export enum DeviceStatus {
  OFFLINE = 'OFFLINE',       // 离线
  STANDBY = 'STANDBY',       // 待机
  RUNNING = 'RUNNING',       // 运行中
  ALARM = 'ALARM',           // 告警
  FAULT = 'FAULT',           // 故障
  MAINTENANCE = 'MAINTENANCE' // 维护中
}

// 告警级别枚举
export enum AlarmLevel {
  INFO = 'INFO',           // 信息
  WARNING = 'WARNING',     // 警告
  CRITICAL = 'CRITICAL',   // 严重告警
  EMERGENCY = 'EMERGENCY'  // 紧急告警
}

/**
 * 设备基础信息
 */
export interface DeviceInfo {
  id: string;              // 设备唯一标识（如 "PUMP-001"）
  name: string;            // 设备名称（如 "1号床输液泵"）
  type: DeviceType;        // 设备类型
  ward: string;            // 所属病区（如 "心内科ICU"）
  location: string;        // 具体位置（如 "3楼12床"）
  installDate: string;     // 安装日期（ISO格式）
  manufacturer: string;    // 制造商（如 "Baxter"）
  model: string;           // 型号（如 "Baxter Colleague 3"）
  serialNumber?: string;    // 序列号（可选）
}

/**
 * 设备日志条目
 * 表示从日志文件中解析出的一条记录
 */
export interface DeviceLogEntry {
  timestamp: string;       // 日志时间（ISO格式）
  deviceId: string;        // 设备ID
  deviceType: DeviceType;  // 设备类型
  status: DeviceStatus;    // 设备状态
  alarmLevel: AlarmLevel;  // 告警级别
  alarmCode: string;       // 告警代码（如 "E001", "OCCL"）
  alarmMessage: string;    // 告警描述信息
  raw: string;             // 原始日志行（用于调试和追溯）
}

/**
 * 设备当前状态
 * 维护设备实时状态和告警统计
 */
export interface DeviceState {
  deviceInfo: DeviceInfo;           // 设备基础信息
  currentStatus: DeviceStatus;      // 当前状态
  currentAlarmLevel: AlarmLevel;     // 当前告警级别
  lastUpdated: string;               // 最后更新时间（ISO格式）
  alarmCount: number;                // 累计告警次数
  isMuted: boolean;                 // 是否已静音
  acknowledged: boolean;            // 是否已确认
  ackBy?: string;                   // 确认人（可选）
  ackTime?: string;                  // 确认时间（可选）
}

/**
 * 全院设备状态映射
 * key: deviceId, value: DeviceState
 */
export interface EquipmentStateMap {
  [deviceId: string]: DeviceState;
}

/**
 * 告警统计信息
 */
export interface AlarmStatistics {
  totalAlarms: number;
  byLevel: Record<AlarmLevel, number>;
  byWard: Record<string, number>;
  byType: Record<DeviceType, number>;
}

/**
 * 存档条目
 * 用于历史告警存档
 */
export interface ArchiveEntry {
  timestamp: string;
  deviceId: string;
  event: 'STATUS_CHANGE' | 'ALARM' | 'FAULT' | 'MAINTENANCE' | 'ACK';
  alarmLevel: AlarmLevel;
  message: string;
  acknowledged: boolean;
  ackBy?: string;
  ackTime?: string;
}

/**
 * CLI 参数接口
 */
export interface CLIArgs {
  logFile?: string;       // 日志文件路径
  port?: number;          // 端口（备用）
  deviceConfig?: string;  // 设备配置文件路径
  archiveDir?: string;    // 存档目录
  help?: boolean;         // 显示帮助
  version?: boolean;      // 显示版本
  mode?: 'normal' | 'compact';  // 显示模式
  minLevel?: AlarmLevel; // 最低显示告警级别
  groupByWard?: boolean; // 是否按病区分组
  beep?: boolean;        // 是否启用音效
  verbose?: boolean;      // 详细日志
  logPath?: string;       // 日志文件输出路径
}

/**
 * 命令接口
 */
export interface Command {
  name: string;
  description: string;
  aliases: string[];
  execute(args: string[]): Promise<void> | void;
}

/**
 * 解析器接口
 */
export interface LogParser {
  parse(line: string): DeviceLogEntry | null;
  canParse(line: string): boolean;
}

/**
 * 告警阈值配置
 */
export interface AlarmThreshold {
  maxAlarmCount: number;      // 最大告警次数
  escalationThreshold: number; // 升级阈值（次数）
  escalationLevel?: AlarmLevel; // 升级到的告警级别
}