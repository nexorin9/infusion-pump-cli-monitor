# Infusion Pump Edge CLI Monitor

A lightweight edge CLI program for monitoring hospital-wide infusion pump/cardiac monitor device status logs, displaying a real-time color-coded alarm panel in the terminal.

## Core Modules

- **Device Log Parser** - Automatic recognition and parsing of log formats from various brands including Baxter/Braun/Siemens infusion pumps
- **State Machine Engine** - Drives device state transitions based on log events, maintaining current status of all hospital devices
- **Terminal Color UI** - ANSI escape codes for real-time refreshing alarm panel, supports filtering by ward/device type/alarm level
- **CLI Interactive Commands** - Supports alarm acknowledgment, mute, filtering, detail viewing and other interactive operations
- **History Archive Management** - JSON format alarm archives, supports querying by date/device and generating statistical reports

## Features

- **Fully Offline** - No web server or database required, reads log files directly
- **Real-time Monitoring** - File watching mode, parses newly appended log lines in real time
- **Color Terminal** - CRITICAL alarms flash red, highlighted for quick identification
- **Interactive Operations** - Supports alarm acknowledgment, mute, filtering and other interactive commands
- **Multi-format Support** - Automatically recognizes log formats from Baxter, Braun, Siemens and other infusion pump brands
- **History Archive** - JSON format storage, supports querying and CSV export

## Tech Stack

- Node.js 18+
- TypeScript 5+
- Native ANSI escape codes (no additional UI dependencies)

## Installation

```bash
npm install
```

## Quick Start

```bash
# Generate local test data
npm run generate-data

# Start monitoring
npm start -- --log-file data/sample.log
```

## License

MIT

---

## Support the Author

If you find this project helpful, feel free to buy me a coffee! ☕

![Buy Me a Coffee](buymeacoffee.png)

**Buy me a coffee (crypto)**

| Chain | Address |
|-------|---------|
| BTC | `bc1qc0f5tv577z7yt59tw8sqaq3tey98xehy32frzd` |
| ETH / USDT | `0x3b7b6c47491e4778157f0756102f134d05070704` |
| SOL | `6Xuk373zc6x6XWcAAuqvbWW92zabJdCmN3CSwpsVM6sd` |
