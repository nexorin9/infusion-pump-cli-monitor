/**
 * 设备配置加载器
 * 从JSON配置文件加载设备台账和告警阈值配置
 */

import { promises as fs } from 'fs';
import { DeviceType } from '../types.js';

export interface DeviceInfo {
  id: string;
  name: string;
  type: string;
  ward: string;
  location: string;
  installDate: string;
  manufacturer: string;
  model: string;
  serialNumber?: string;
}

export interface WardInfo {
  name: string;
  code: string;
  priority: number;
  color: string;
  description: string;
  floor: number;
  deviceCount: number;
}

export interface AlarmThresholdConfig {
  maxAlarmCount: number;
  escalationThreshold: number;
  escalationLevel: string;
  deviceType?: string;
  ward?: string;
}

export interface AlarmThresholdSet {
  defaultThreshold: AlarmThresholdConfig;
  deviceOverrides: AlarmThresholdConfig[];
  wardOverrides: AlarmThresholdConfig[];
  alarmCodeSeverity: Record<string, string>;
}

export interface DevicesConfig {
  devices: DeviceInfo[];
  meta?: {
    hospital?: string;
    department?: string;
    lastUpdated?: string;
  };
}

export interface WardsConfig {
  wards: WardInfo[];
  meta?: {
    hospital?: string;
    department?: string;
    lastUpdated?: string;
  };
}

export class DeviceConfigLoader {
  private devicesCache: DeviceInfo[] | null = null;
  private thresholdsCache: AlarmThresholdSet | null = null;
  private wardsCache: WardInfo[] | null = null;

  /**
   * 加载设备台账配置
   */
  async loadDevices(path: string): Promise<DeviceInfo[]> {
    try {
      const content = await fs.readFile(path, 'utf-8');
      const config: DevicesConfig = JSON.parse(content);

      if (!config.devices || !Array.isArray(config.devices)) {
        throw new Error('Invalid devices config: missing devices array');
      }

      this.devicesCache = config.devices;
      return config.devices;
    } catch (error) {
      if (error instanceof Error) {
        throw new Error(`Failed to load devices config: ${error.message}`);
      }
      throw error;
    }
  }

  /**
   * 加载告警阈值配置
   */
  async loadThresholds(path: string): Promise<AlarmThresholdSet> {
    try {
      const content = await fs.readFile(path, 'utf-8');
      const config = JSON.parse(content);

      this.validateThresholdsConfig(config);
      this.thresholdsCache = config as AlarmThresholdSet;
      return config as AlarmThresholdSet;
    } catch (error) {
      if (error instanceof Error) {
        throw new Error(`Failed to load thresholds config: ${error.message}`);
      }
      throw error;
    }
  }

  /**
   * 加载病区配置
   */
  async loadWardConfig(path: string): Promise<WardInfo[]> {
    try {
      const content = await fs.readFile(path, 'utf-8');
      const config: WardsConfig = JSON.parse(content);

      if (!config.wards || !Array.isArray(config.wards)) {
        throw new Error('Invalid wards config: missing wards array');
      }

      this.wardsCache = config.wards;
      return config.wards;
    } catch (error) {
      if (error instanceof Error) {
        throw new Error(`Failed to load ward config: ${error.message}`);
      }
      throw error;
    }
  }

  /**
   * 验证设备配置合法性
   */
  validateDeviceConfig(config: unknown): boolean {
    if (!config || typeof config !== 'object') {
      return false;
    }

    const cfg = config as Record<string, unknown>;

    if (!Array.isArray(cfg.devices)) {
      return false;
    }

    for (const device of cfg.devices) {
      if (typeof device !== 'object' || device === null) {
        return false;
      }
      const dev = device as Record<string, unknown>;
      if (typeof dev.id !== 'string' || !dev.id) return false;
      if (typeof dev.name !== 'string' || !dev.name) return false;
      if (typeof dev.type !== 'string' || !dev.type) return false;
      if (typeof dev.ward !== 'string' || !dev.ward) return false;
    }

    return true;
  }

  /**
   * 验证阈值配置合法性
   */
  private validateThresholdsConfig(config: unknown): void {
    if (!config || typeof config !== 'object') {
      throw new Error('Thresholds config must be an object');
    }

    const cfg = config as Record<string, unknown>;

    if (!cfg.defaultThreshold || typeof cfg.defaultThreshold !== 'object') {
      throw new Error('Thresholds config must have defaultThreshold');
    }

    const defaultThreshold = cfg.defaultThreshold as Record<string, unknown>;
    if (typeof defaultThreshold.maxAlarmCount !== 'number') {
      throw new Error('defaultThreshold.maxAlarmCount must be a number');
    }
    if (typeof defaultThreshold.escalationThreshold !== 'number') {
      throw new Error('defaultThreshold.escalationThreshold must be a number');
    }
  }

  /**
   * 按病区索引设备
   */
  getDevicesByWard(): Map<string, DeviceInfo[]> {
    if (!this.devicesCache) {
      throw new Error('Devices not loaded. Call loadDevices() first.');
    }

    const wardMap = new Map<string, DeviceInfo[]>();

    for (const device of this.devicesCache) {
      const ward = device.ward;
      if (!wardMap.has(ward)) {
        wardMap.set(ward, []);
      }
      wardMap.get(ward)!.push(device);
    }

    return wardMap;
  }

  /**
   * 按设备类型索引设备
   */
  getDevicesByType(): Map<string, DeviceInfo[]> {
    if (!this.devicesCache) {
      throw new Error('Devices not loaded. Call loadDevices() first.');
    }

    const typeMap = new Map<string, DeviceInfo[]>();

    for (const device of this.devicesCache) {
      const type = device.type;
      if (!typeMap.has(type)) {
        typeMap.set(type, []);
      }
      typeMap.get(type)!.push(device);
    }

    return typeMap;
  }

  /**
   * 获取已加载的设备列表
   */
  getDevices(): DeviceInfo[] {
    if (!this.devicesCache) {
      throw new Error('Devices not loaded. Call loadDevices() first.');
    }
    return this.devicesCache;
  }

  /**
   * 获取已加载的病区列表
   */
  getWards(): WardInfo[] {
    if (!this.wardsCache) {
      throw new Error('Wards not loaded. Call loadWardConfig() first.');
    }
    return this.wardsCache;
  }

  /**
   * 获取告警阈值配置
   */
  getThresholds(): AlarmThresholdSet | null {
    return this.thresholdsCache;
  }

  /**
   * 根据设备类型获取阈值
   */
  getThresholdForDeviceType(deviceType: string): AlarmThresholdConfig | null {
    if (!this.thresholdsCache) {
      return null;
    }

    // 先查找设备类型覆盖
    const deviceOverride = this.thresholdsCache.deviceOverrides?.find(
      d => d.deviceType === deviceType
    );
    if (deviceOverride) {
      return deviceOverride;
    }

    // 返回默认阈值
    return this.thresholdsCache.defaultThreshold;
  }

  /**
   * 根据病区获取阈值
   */
  getThresholdForWard(ward: string): AlarmThresholdConfig | null {
    if (!this.thresholdsCache) {
      return null;
    }

    // 先查找病区覆盖
    const wardOverride = this.thresholdsCache.wardOverrides?.find(
      w => w.ward === ward
    );
    if (wardOverride) {
      return wardOverride;
    }

    // 返回默认阈值
    return this.thresholdsCache.defaultThreshold;
  }

  /**
   * 根据告警代码获取严重级别
   */
  getSeverityForAlarmCode(alarmCode: string): string {
    if (!this.thresholdsCache) {
      return 'WARNING';
    }
    return this.thresholdsCache.alarmCodeSeverity?.[alarmCode] || 'WARNING';
  }
}