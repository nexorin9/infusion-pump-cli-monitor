/**
 * JSON历史存档管理器
 * 管理全院设备告警历史存档，支持按日期检索和统计报告生成
 */

import fs from 'fs';
import path from 'path';
import {
  DeviceLogEntry,
  DeviceState,
  EquipmentStateMap,
  ArchiveEntry,
  AlarmStatistics,
  AlarmLevel,
  DeviceType,
  DeviceStatus
} from '../types.js';

/**
 * 存档管理器类
 * 负责历史告警存档的读写、查询和统计
 */
export class ArchiveManager {
  private archiveDir: string;
  private currentDate: string;
  private eventArchiveFile: string;
  private stateSnapshotFile: string;

  constructor(archiveDir: string = './data/archive') {
    this.archiveDir = archiveDir;
    this.currentDate = this.getCurrentDateString();
    this.ensureArchiveDirectory();
    this.eventArchiveFile = path.join(this.archiveDir, `events-${this.currentDate}.json`);
    this.stateSnapshotFile = path.join(this.archiveDir, `snapshot-${this.currentDate}.json`);
  }

  /**
   * 确保存档目录存在
   */
  private ensureArchiveDirectory(): void {
    if (!fs.existsSync(this.archiveDir)) {
      fs.mkdirSync(this.archiveDir, { recursive: true });
    }
  }

  /**
   * 获取当前日期字符串 (YYYY-MM-DD)
   */
  private getCurrentDateString(): string {
    return new Date().toISOString().split('T')[0];
  }

  /**
   * 保存状态快照到JSON文件
   */
  saveStateSnapshot(state: EquipmentStateMap): void {
    const snapshot = {
      timestamp: new Date().toISOString(),
      deviceCount: Object.keys(state).length,
      states: state
    };

    try {
      fs.writeFileSync(this.stateSnapshotFile, JSON.stringify(snapshot, null, 2), 'utf-8');
    } catch (error) {
      console.error(`[ArchiveManager] 保存状态快照失败: ${error}`);
    }
  }

  /**
   * 保存单条事件到存档
   */
  saveEvent(entry: DeviceLogEntry, acknowledged: boolean = false): void {
    const archiveEntry: ArchiveEntry = {
      timestamp: entry.timestamp,
      deviceId: entry.deviceId,
      event: this.statusToEventType(entry.status, entry.alarmLevel),
      alarmLevel: entry.alarmLevel,
      message: entry.alarmMessage,
      acknowledged,
      ackBy: undefined,
      ackTime: undefined
    };

    // 追加到当日存档文件
    const entries = this.readEventArchive();
    entries.push(archiveEntry);
    this.writeEventArchive(entries);
  }

  /**
   * 将设备状态转换为事件类型
   */
  private statusToEventType(status: DeviceStatus, alarmLevel: AlarmLevel): ArchiveEntry['event'] {
    if (status === DeviceStatus.FAULT) return 'FAULT';
    if (status === DeviceStatus.MAINTENANCE) return 'MAINTENANCE';
    if (alarmLevel >= AlarmLevel.WARNING) return 'ALARM';
    return 'STATUS_CHANGE';
  }

  /**
   * 读取当日事件存档
   */
  private readEventArchive(): ArchiveEntry[] {
    try {
      if (fs.existsSync(this.eventArchiveFile)) {
        const data = fs.readFileSync(this.eventArchiveFile, 'utf-8');
        return JSON.parse(data);
      }
    } catch (error) {
      console.error(`[ArchiveManager] 读取事件存档失败: ${error}`);
    }
    return [];
  }

  /**
   * 写入事件存档
   */
  private writeEventArchive(entries: ArchiveEntry[]): void {
    try {
      fs.writeFileSync(this.eventArchiveFile, JSON.stringify(entries, null, 2), 'utf-8');
    } catch (error) {
      console.error(`[ArchiveManager] 写入事件存档失败: ${error}`);
    }
  }

  /**
   * 按日期范围查询存档
   */
  queryByDateRange(startDate: Date, endDate: Date): ArchiveEntry[] {
    const entries: ArchiveEntry[] = [];
    const current = new Date(startDate);

    while (current <= endDate) {
      const dateStr = current.toISOString().split('T')[0];
      const filePath = path.join(this.archiveDir, `events-${dateStr}.json`);

      if (fs.existsSync(filePath)) {
        try {
          const data = fs.readFileSync(filePath, 'utf-8');
          const dayEntries: ArchiveEntry[] = JSON.parse(data);

          // 过滤时间范围
          const filtered = dayEntries.filter(entry => {
            const entryTime = new Date(entry.timestamp);
            return entryTime >= startDate && entryTime <= endDate;
          });

          entries.push(...filtered);
        } catch (error) {
          console.error(`[ArchiveManager] 读取 ${dateStr} 存档失败: ${error}`);
        }
      }

      // 移到下一天
      current.setDate(current.getDate() + 1);
    }

    return entries;
  }

  /**
   * 按设备ID查询存档
   */
  queryByDevice(deviceId: string): ArchiveEntry[] {
    const entries: ArchiveEntry[] = [];
    const files = fs.readdirSync(this.archiveDir);

    for (const file of files) {
      if (file.startsWith('events-') && file.endsWith('.json')) {
        const filePath = path.join(this.archiveDir, file);
        try {
          const data = fs.readFileSync(filePath, 'utf-8');
          const fileEntries: ArchiveEntry[] = JSON.parse(data);
          const deviceEntries = fileEntries.filter(e => e.deviceId === deviceId);
          entries.push(...deviceEntries);
        } catch (error) {
          console.error(`[ArchiveManager] 读取设备存档失败: ${error}`);
        }
      }
    }

    // 按时间排序
    entries.sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
    return entries;
  }

  /**
   * 获取告警统计信息
   */
  getAlarmStatistics(): {
    totalAlarms: number;
    byLevel: Record<AlarmLevel, number>;
    byWard: Record<string, number>;
    byType: Record<DeviceType, number>;
  } {
    const stats = {
      totalAlarms: 0,
      byLevel: {
        [AlarmLevel.INFO]: 0,
        [AlarmLevel.WARNING]: 0,
        [AlarmLevel.CRITICAL]: 0,
        [AlarmLevel.EMERGENCY]: 0
      } as Record<AlarmLevel, number>,
      byWard: {} as Record<string, number>,
      byType: {
        [DeviceType.INFUSION_PUMP]: 0,
        [DeviceType.CARDIAC_MONITOR]: 0,
        [DeviceType.VENTILATOR]: 0,
        [DeviceType.SYRINGE_PUMP]: 0,
        [DeviceType.IPC_PUMP]: 0
      } as Record<DeviceType, number>
    };

    // 读取所有存档文件
    const files = fs.readdirSync(this.archiveDir);
    for (const file of files) {
      if (file.startsWith('events-') && file.endsWith('.json')) {
        const filePath = path.join(this.archiveDir, file);
        try {
          const data = fs.readFileSync(filePath, 'utf-8');
          const entries: ArchiveEntry[] = JSON.parse(data);

          for (const entry of entries) {
            if (entry.event === 'ALARM' || entry.event === 'FAULT') {
              stats.totalAlarms++;
              stats.byLevel[entry.alarmLevel]++;
            }
          }
        } catch (error) {
          console.error(`[ArchiveManager] 统计存档失败: ${error}`);
        }
      }
    }

    return stats;
  }

  /**
   * 获取设备告警统计（按设备）
   */
  getDeviceAlarmStats(deviceId: string): {
    deviceId: string;
    totalAlarms: number;
    lastAlarm: string | null;
    byLevel: Record<AlarmLevel, number>;
  } {
    const entries = this.queryByDevice(deviceId);
    const alarmEntries = entries.filter(e => e.event === 'ALARM' || e.event === 'FAULT');

    const byLevel = {
      [AlarmLevel.INFO]: 0,
      [AlarmLevel.WARNING]: 0,
      [AlarmLevel.CRITICAL]: 0,
      [AlarmLevel.EMERGENCY]: 0
    } as Record<AlarmLevel, number>;

    for (const entry of alarmEntries) {
      byLevel[entry.alarmLevel]++;
    }

    return {
      deviceId,
      totalAlarms: alarmEntries.length,
      lastAlarm: alarmEntries.length > 0 ? alarmEntries[alarmEntries.length - 1].timestamp : null,
      byLevel
    };
  }

  /**
   * 导出存档为CSV格式
   */
  exportToCSV(entries: ArchiveEntry[]): string {
    const headers = ['时间戳', '设备ID', '事件类型', '告警级别', '消息', '已确认', '确认人', '确认时间'];
    const rows = entries.map(entry => [
      entry.timestamp,
      entry.deviceId,
      entry.event,
      entry.alarmLevel,
      `"${entry.message.replace(/"/g, '""')}"`,  // 转义引号
      entry.acknowledged ? '是' : '否',
      entry.ackBy || '',
      entry.ackTime || ''
    ]);

    return [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
  }

  /**
   * 导出当前状态快照为CSV
   */
  exportStateSnapshotToCSV(state: EquipmentStateMap): string {
    const headers = ['设备ID', '设备名称', '类型', '病区', '位置', '当前状态', '告警级别', '告警次数', '最后更新', '已静音', '已确认'];
    const rows: string[][] = [];

    for (const deviceId of Object.keys(state)) {
      const s = state[deviceId];
      rows.push([
        deviceId,
        s.deviceInfo.name,
        s.deviceInfo.type,
        s.deviceInfo.ward,
        s.deviceInfo.location,
        s.currentStatus,
        s.currentAlarmLevel,
        s.alarmCount.toString(),
        s.lastUpdated,
        s.isMuted ? '是' : '否',
        s.acknowledged ? '是' : '否'
      ]);
    }

    return [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
  }

  /**
   * 确认告警并更新存档
   */
  acknowledgeInArchive(deviceId: string, ackBy: string): boolean {
    // 读取当日存档
    const entries = this.readEventArchive();
    let found = false;

    // 找到最后一条未确认的告警并更新
    for (let i = entries.length - 1; i >= 0; i--) {
      if (entries[i].deviceId === deviceId && !entries[i].acknowledged) {
        entries[i].acknowledged = true;
        entries[i].ackBy = ackBy;
        entries[i].ackTime = new Date().toISOString();
        found = true;
        break;  // 只确认最后一个
      }
    }

    if (found) {
      this.writeEventArchive(entries);
    }

    return found;
  }

  /**
   * 获取存档目录
   */
  getArchiveDir(): string {
    return this.archiveDir;
  }

  /**
   * 设置存档目录
   */
  setArchiveDir(dir: string): void {
    this.archiveDir = dir;
    this.ensureArchiveDirectory();
  }

  /**
   * 清理旧存档（保留最近N天）
   */
  cleanupOldArchives(keepDays: number = 30): void {
    const now = Date.now();
    const maxAge = keepDays * 24 * 60 * 60 * 1000;

    try {
      const files = fs.readdirSync(this.archiveDir);
      for (const file of files) {
        if (file.startsWith('events-') || file.startsWith('snapshot-')) {
          const filePath = path.join(this.archiveDir, file);
          const stats = fs.statSync(filePath);
          if (now - stats.mtime.getTime() > maxAge) {
            fs.unlinkSync(filePath);
            console.log(`[ArchiveManager] 已删除旧存档: ${file}`);
          }
        }
      }
    } catch (error) {
      console.error(`[ArchiveManager] 清理旧存档失败: ${error}`);
    }
  }
}

// 导出默认实例
export default ArchiveManager;