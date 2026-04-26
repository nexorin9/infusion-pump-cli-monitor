/**
 * 输液泵日志格式解析器
 * 支持 Baxter、Braun、Siemens 等多种品牌输液泵日志格式
 */

import {
  DeviceLogEntry,
  DeviceType,
  DeviceStatus,
  AlarmLevel,
  LogParser
} from '../types.js';

// ============== Baxter 输液泵解析器 ==============
/**
 * Baxter输液泵日志格式：
 * 2026-04-19T10:30:15,PUMP-001,RUNNING,0,Normal infusion
 * 格式：timestamp,device_id,status,alarm_code,message
 */
class BaxterParser implements LogParser {
  private static readonly TIMESTAMP_REGEX = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})/;
  private static readonly DEVICE_ID_REGEX = /^[A-Za-z0-9-]+,\s*([A-Z]+-\d+)/;
  private static readonly STATUS_MAP: Record<string, DeviceStatus> = {
    'RUNNING': DeviceStatus.RUNNING,
    'STANDBY': DeviceStatus.STANDBY,
    'OFFLINE': DeviceStatus.OFFLINE,
    'ALARM': DeviceStatus.ALARM,
    'FAULT': DeviceStatus.FAULT,
    'MAINTENANCE': DeviceStatus.MAINTENANCE
  };
  private static readonly ALARM_CODE_MAP: Record<string, AlarmLevel> = {
    '0': AlarmLevel.INFO,
    '1': AlarmLevel.WARNING,
    '2': AlarmLevel.CRITICAL,
    'E001': AlarmLevel.CRITICAL,
    'E002': AlarmLevel.EMERGENCY,
    'OCCL': AlarmLevel.WARNING,
    'AIR': AlarmLevel.WARNING,
    'DOOR': AlarmLevel.INFO,
    'EMPTY': AlarmLevel.WARNING,
    'LOWBAT': AlarmLevel.CRITICAL
  };

  canParse(line: string): boolean {
    // Baxter格式：以时间戳开头，包含逗号分隔的多个字段
    return line.includes(',') && line.split(',').length >= 4;
  }

  parse(line: string): DeviceLogEntry | null {
    try {
      const parts = line.trim().split(',');
      if (parts.length < 4) return null;

      // 第一部分：时间戳或设备ID
      const firstPart = parts[0].trim();

      // 检查是否是时间戳格式
      if (!BaxterParser.TIMESTAMP_REGEX.test(firstPart) && !parts[0].includes('T')) {
        // 第一部分是设备ID
        const deviceId = parts[0].trim();
        const status = parts[1]?.trim().toUpperCase() || 'UNKNOWN';
        const alarmCode = parts[2]?.trim() || '0';
        const message = parts.slice(3).join(',').trim();

        return {
          timestamp: new Date().toISOString(),
          deviceId,
          deviceType: DeviceType.INFUSION_PUMP,
          status: BaxterParser.STATUS_MAP[status] || DeviceStatus.OFFLINE,
          alarmLevel: this.mapAlarmCode(alarmCode),
          alarmCode,
          alarmMessage: message || 'Unknown',
          raw: line
        };
      }

      // 时间戳在前的情况：timestamp,device_id,status,alarm_code,message
      const timestamp = firstPart;
      const deviceId = parts[1]?.trim() || '';
      const status = parts[2]?.trim().toUpperCase() || 'UNKNOWN';
      const alarmCode = parts[3]?.trim() || '0';
      const message = parts.slice(4).join(',').trim();

      if (!deviceId) return null;

      return {
        timestamp,
        deviceId,
        deviceType: DeviceType.INFUSION_PUMP,
        status: BaxterParser.STATUS_MAP[status] || DeviceStatus.OFFLINE,
        alarmLevel: this.mapAlarmCode(alarmCode),
        alarmCode,
        alarmMessage: message || 'Normal',
        raw: line
      };
    } catch {
      return null;
    }
  }

  private mapAlarmCode(code: string): AlarmLevel {
    const upperCode = code.toUpperCase();
    return BaxterParser.ALARM_CODE_MAP[upperCode] ||
           BaxterParser.ALARM_CODE_MAP[code] ||
           AlarmLevel.INFO;
  }
}

// ============== Braun 输液泵解析器 ==============
/**
 * Braun输液泵日志格式：
 * [2026-04-19 10:30:15] DEV:PUMP-002 STS:RUNNING ALM:0 MSG:Infusing
 * 格式：[time] DEV:xxx STS:running ALM:0 MSG:message
 */
class BraunParser implements LogParser {
  private static readonly PATTERN = /^\[(\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}:\d{2})\]\s+DEV:(\S+)\s+STS:(\w+)\s+ALM:(\S+)\s+MSG:(.*)$/;
  private static readonly STATUS_MAP: Record<string, DeviceStatus> = {
    'RUNNING': DeviceStatus.RUNNING,
    'STANDBY': DeviceStatus.STANDBY,
    'OFFLINE': DeviceStatus.OFFLINE,
    'ALARM': DeviceStatus.ALARM,
    'FAULT': DeviceStatus.FAULT,
    'STOPPED': DeviceStatus.STANDBY
  };
  private static readonly ALARM_CODE_MAP: Record<string, AlarmLevel> = {
    '0': AlarmLevel.INFO,
    '1': AlarmLevel.WARNING,
    '2': AlarmLevel.CRITICAL,
    '3': AlarmLevel.EMERGENCY,
    'NONE': AlarmLevel.INFO,
    'OCCL': AlarmLevel.WARNING,
    'AIR': AlarmLevel.WARNING,
    'DOOR': AlarmLevel.INFO
  };

  canParse(line: string): boolean {
    return line.includes('[20') && line.includes('DEV:') && line.includes('STS:') && line.includes('ALM:');
  }

  parse(line: string): DeviceLogEntry | null {
    try {
      const match = line.match(BraunParser.PATTERN);
      if (!match) return null;

      const [, timestamp, deviceId, status, alarmCode, message] = match;

      return {
        timestamp: timestamp.replace(' ', 'T'),
        deviceId,
        deviceType: DeviceType.INFUSION_PUMP,
        status: BraunParser.STATUS_MAP[status.toUpperCase()] || DeviceStatus.OFFLINE,
        alarmLevel: this.mapAlarmCode(alarmCode),
        alarmCode,
        alarmMessage: message || 'Normal',
        raw: line
      };
    } catch {
      return null;
    }
  }

  private mapAlarmCode(code: string): AlarmLevel {
    const upperCode = code.toUpperCase();
    return BraunParser.ALARM_CODE_MAP[upperCode] ||
           BraunParser.ALARM_CODE_MAP[code] ||
           AlarmLevel.INFO;
  }
}

// ============== Siemens 输液泵解析器 ==============
/**
 * Siemens输液泵日志格式：
 * TIME=2026-04-19T10:30:15|ID=PUMP-003|STATUS=RUNNING|ALARM=NONE|DESC=Infusing normally
 * 格式：TIME=xxx|ID=xxx|STATUS=xxx|ALARM=xxx|DESC=xxx
 */
class SiemensParser implements LogParser {
  private static readonly PATTERN = /TIME=([^|]+)\|ID=([^|]+)\|STATUS=([^|]+)\|ALARM=([^|]+)\|DESC=(.*)$/;
  private static readonly STATUS_MAP: Record<string, DeviceStatus> = {
    'RUNNING': DeviceStatus.RUNNING,
    'STANDBY': DeviceStatus.STANDBY,
    'OFFLINE': DeviceStatus.OFFLINE,
    'ALARM': DeviceStatus.ALARM,
    'FAULT': DeviceStatus.FAULT
  };
  private static readonly ALARM_CODE_MAP: Record<string, AlarmLevel> = {
    'NONE': AlarmLevel.INFO,
    'INFO': AlarmLevel.INFO,
    'WARNING': AlarmLevel.WARNING,
    'CRITICAL': AlarmLevel.CRITICAL,
    'EMERGENCY': AlarmLevel.EMERGENCY
  };

  canParse(line: string): boolean {
    return line.includes('TIME=') && line.includes('|ID=') && line.includes('|STATUS=');
  }

  parse(line: string): DeviceLogEntry | null {
    try {
      const match = line.match(SiemensParser.PATTERN);
      if (!match) return null;

      const [, timestamp, deviceId, status, alarmCode, message] = match;

      return {
        timestamp,
        deviceId,
        deviceType: DeviceType.INFUSION_PUMP,
        status: SiemensParser.STATUS_MAP[status.toUpperCase()] || DeviceStatus.OFFLINE,
        alarmLevel: SiemensParser.ALARM_CODE_MAP[alarmCode.toUpperCase()] || AlarmLevel.INFO,
        alarmCode: alarmCode.toUpperCase(),
        alarmMessage: message || 'Normal',
        raw: line
      };
    } catch {
      return null;
    }
  }
}

// ============== 通用日志解析器（兜底） ==============
/**
 * 通用解析器，尝试处理其他格式的日志
 */
class GenericParser implements LogParser {
  // 匹配常见格式：时间 设备ID 状态 告警 消息
  private static readonly GENERIC_PATTERNS = [
    // JSON-like format
    /^\s*\{.*"timestamp"\s*:\s*"([^"]+)".*"deviceId"\s*:\s*"([^"]+)".*"status"\s*:\s*"([^"]+)".*\}/,
    // Space-separated with key=value
    /(\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2})\s+(\S+)\s+(RUNNING|STANDBY|ALARM|OFFLINE|FAULT)\s*(.*)/i
  ];

  canParse(line: string): boolean {
    // 作为兜底解析器，始终返回 true
    return line.trim().length > 0;
  }

  parse(line: string): DeviceLogEntry | null {
    try {
      // 尝试提取基本信息
      const timestamp = this.extractTimestamp(line);
      const deviceId = this.extractDeviceId(line);
      const status = this.extractStatus(line);
      const alarmLevel = this.extractAlarmLevel(line);
      const message = this.extractMessage(line);

      if (!deviceId || !timestamp) {
        return null;
      }

      return {
        timestamp: timestamp || new Date().toISOString(),
        deviceId,
        deviceType: DeviceType.INFUSION_PUMP,
        status: status || DeviceStatus.OFFLINE,
        alarmLevel: alarmLevel || AlarmLevel.INFO,
        alarmCode: 'GEN',
        alarmMessage: message || 'Unknown event',
        raw: line
      };
    } catch {
      return null;
    }
  }

  private extractTimestamp(line: string): string | null {
    // 尝试匹配 ISO 格式时间
    const isoMatch = line.match(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/);
    if (isoMatch) return isoMatch[0];

    // 尝试匹配常见时间格式
    const dateMatch = line.match(/\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}:\d{2}/);
    if (dateMatch) return dateMatch[0].replace(' ', 'T');

    return null;
  }

  private extractDeviceId(line: string): string | null {
    // 尝试匹配 PUMP-XXX、MONT-XXX 等格式
    const pumpMatch = line.match(/(PUMP-\d+|MONT-\d+|DEV-\d+|INFUSION-\d+)/i);
    if (pumpMatch) return pumpMatch[1].toUpperCase();

    // 尝试匹配通用ID格式
    const idMatch = line.match(/\bid[:=]\s*(\S+)/i);
    if (idMatch) return idMatch[1];

    return null;
  }

  private extractStatus(line: string): DeviceStatus | null {
    const upperLine = line.toUpperCase();
    if (upperLine.includes('RUNNING')) return DeviceStatus.RUNNING;
    if (upperLine.includes('STANDBY')) return DeviceStatus.STANDBY;
    if (upperLine.includes('ALARM')) return DeviceStatus.ALARM;
    if (upperLine.includes('FAULT')) return DeviceStatus.FAULT;
    if (upperLine.includes('OFFLINE')) return DeviceStatus.OFFLINE;
    return null;
  }

  private extractAlarmLevel(line: string): AlarmLevel | null {
    const upperLine = line.toUpperCase();
    if (upperLine.includes('EMERGENCY')) return AlarmLevel.EMERGENCY;
    if (upperLine.includes('CRITICAL')) return DeviceStatus.ALARM ? AlarmLevel.CRITICAL : null;
    if (upperLine.includes('WARNING') || upperLine.includes('WARN')) return AlarmLevel.WARNING;
    return AlarmLevel.INFO;
  }

  private extractMessage(line: string): string {
    // 尝试提取消息部分
    const msgMatch = line.match(/MSG[:=]\s*(.+?)(?:\s+[A-Z]+[:=]|$)/i);
    if (msgMatch) return msgMatch[1].trim();

    // 尝试提取 description
    const descMatch = line.match(/DESC[:=]\s*(.+?)(?:\s+[A-Z]+[:=]|$)/i);
    if (descMatch) return descMatch[1].trim();

    // 返回去掉时间戳和设备ID后的部分
    return line.substring(0, 200).trim();
  }
}

// ============== 解析器工厂 ==============
export class ParserFactory {
  private parsers: LogParser[] = [];

  constructor() {
    // 按优先级添加解析器（更具体的在前）
    this.parsers.push(new SiemensParser());  // Siemens 格式最明确
    this.parsers.push(new BraunParser());    // Braun 格式明确
    this.parsers.push(new BaxterParser());    // Baxter 格式
    this.parsers.push(new GenericParser());   // 兜底通用解析器
  }

  /**
   * 识别日志格式
   */
  identifyFormat(line: string): string {
    for (const parser of this.parsers) {
      if (parser.canParse(line)) {
        if (parser instanceof SiemensParser) return 'Siemens';
        if (parser instanceof BraunParser) return 'Braun';
        if (parser instanceof BaxterParser) return 'Baxter';
        return 'Generic';
      }
    }
    return 'Unknown';
  }

  /**
   * 解析日志行
   */
  parse(line: string): DeviceLogEntry | null {
    if (!line || line.trim().length === 0) {
      return null;
    }

    // 跳过空行和注释行
    const trimmed = line.trim();
    if (trimmed.startsWith('#') || trimmed.startsWith('//')) {
      return null;
    }

    // 尝试每个解析器
    for (const parser of this.parsers) {
      if (parser.canParse(line)) {
        const result = parser.parse(line);
        if (result) {
          return result;
        }
      }
    }

    return null;
  }

  /**
   * 获取支持的格式列表
   */
  getSupportedFormats(): string[] {
    return ['Baxter', 'Braun', 'Siemens', 'Generic'];
  }
}

// ============== 快捷导出函数 ==============
const parserFactory = new ParserFactory();

export function parseLogEntry(line: string): DeviceLogEntry | null {
  return parserFactory.parse(line);
}

export function identifyLogFormat(line: string): string {
  return parserFactory.identifyFormat(line);
}

export { LogParser };