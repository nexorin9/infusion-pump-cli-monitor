# 输液泵边缘CLI监控终端

轻量边缘CLI程序，用于监控全院输液泵/监护仪设备状态日志，在终端实时显示彩色告警面板。

## 核心模块

- **设备日志解析器** - 支持 Baxter/Braun/Siemens 等多种品牌输液泵日志格式自动识别与解析
- **状态机引擎** - 根据日志事件驱动设备状态转换，维护全院设备当前状态
- **终端彩色UI** - ANSI转义码实现实时刷新的告警面板，支持按病区/设备类型/告警级别过滤
- **CLI交互命令** - 支持告警确认、静音、过滤、详情查看等交互操作
- **历史存档管理** - JSON格式告警存档，支持按日期/设备查询和统计报告生成

## 功能特性

- **纯离线运行** - 无需Web服务器或数据库，直接读取日志文件
- **实时监控** - 文件监听模式，实时解析新追加的日志行
- **彩色终端** - CRITICAL告警红色闪烁，高亮显示便于快速识别
- **交互操作** - 支持告警确认、静音、过滤等交互命令
- **多格式支持** - 自动识别 Baxter、Braun、Siemens 等品牌输液泵日志格式
- **历史存档** - JSON格式存储，支持查询和CSV导出

## 技术栈

- Node.js 18+
- TypeScript 5+
- 原生 ANSI 转义码（无额外UI依赖）

## 安装

```bash
npm install
```

## 快速开始

```bash
# 生成本地测试数据
npm run generate-data

# 启动监控
npm start -- --log-file data/sample.log
```

## License

MIT

---

## 支持作者

如果您觉得这个项目对您有帮助，欢迎打赏支持！
Wechat:gdgdmp
![Buy Me a Coffee](buymeacoffee.png)

**Buy me a coffee (crypto)**

| 币种 | 地址 |
|------|------|
| BTC | `bc1qc0f5tv577z7yt59tw8sqaq3tey98xehy32frzd` |
| ETH / USDT | `0x3b7b6c47491e4778157f0756102f134d05070704` |
| SOL | `6Xuk373zc6x6XWcAAuqvbWW92zabJdCmN3CSwpsVM6sd` |