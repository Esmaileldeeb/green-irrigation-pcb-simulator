<p align="center">
  <a href="https://esmaileldeeb.github.io/green-irrigation-pcb-simulator/"><img src="assets/simulator.webp" alt="The simulator showing live voltages on the board, with sensor boards wired to it" width="100%"></a>
</p>

# Green Irrigation PCB simulator

An interactive electrical model of the circuit board inside Green Irrigation, a handheld water analyzer that measures pH, turbidity and dissolved solids (TDS). The copper, pads and jumpers of the real board layout light up with voltages from a circuit solver running in the browser, so you can probe the board, break it and see what happens before building one.

**[Open the live simulator](https://esmaileldeeb.github.io/green-irrigation-pcb-simulator/)**

It is plain HTML, CSS and JavaScript, with no build step and no libraries.

## Features

- **Live board view:** voltages, nets or bare copper, from either side, with animated current flow
- **Multimeter:** probe any pad, track or jumper against ground or any other point
- **Oscilloscope:** two channels and five scenarios, including power-up, button bounce and buzzer switch-off
- **Fault injection:** leave out any of the 29 jumpers, swap or remove parts, short a signal or set the supply too high
- **Board checks:** flags overvoltage on ESP32 pins, floating inputs, wrong readings and overloaded parts
- **Sensor inputs:** set the pH, turbidity, TDS and battery level, and see what the ESP32 would read
- **Checked against ngspice:** an automated test compares the solver with a stored ngspice run

<img src="assets/scope.webp" alt="Oscilloscope tab comparing the power-up waveforms with ngspice" width="60%">

## Hardware

The model covers board revision 1.1, a single-sided 68 × 140 mm PCB. This repository contains the simulator only, not the KiCad or manufacturing files.

| Part | Role |
|:--|:--|
| ESP32 DevKit (38-pin) | Controller |
| 1.8" ST7735 TFT | Display, 128 × 160 |
| pH, turbidity and TDS boards | Analog water sensors |
| DS18B20 | Temperature probe |
| 1S Li-ion cell, TP4056, MT3608 | Battery, charger and 5 V boost |
| S8050 and 5 V buzzer | Alerts, with a 1N4148 flyback diode |
| Three buttons | MODE, OK and BACK |

### Pin map

| Signal | ESP32 GPIO |
|:--|:--|
| pH / turbidity / TDS inputs | 36 / 39 / 34 |
| Battery sense | 35 |
| TDS board power | 14 |
| DS18B20 data | 13 |
| TFT CS / DC / RST | 32 / 33 / 25 |
| SPI MOSI / SCK / MISO | 26 / 27 / 19 |
| microSD CS | 18 |
| MODE / OK / BACK | 4 / 16 / 17 |
| Buzzer | 23 |
| Optional UART TDS module, RX / TX | 22 / 21 |

## Setup

To run it on your own computer, clone the repository and open `index.html` in a browser:

```bash
git clone https://github.com/Esmaileldeeb/green-irrigation-pcb-simulator.git
```

## Usage

1. Move the sliders in **Inputs** and watch the readings change on the board's screen.
2. Tap a part, pad or wire to see its voltage and current.
3. Turn on **Probe** and tap two points to measure between them.
4. Open **Faults**, break something, and read what **Board checks** reports.

The screen shows uncalibrated readings. Turbidity is very sensitive near zero, so clear water reads tens of NTU too high until the real device is calibrated.

## How it works

The solver uses modified nodal analysis with Newton iteration for the diode and transistor, and backward Euler steps for time-based runs. Connections come from the board layout itself, so removing a jumper really does split the net.

To run the tests, use Node 18 or newer. There is nothing to install:

```bash
node --test tests/ngspice.test.js
```

The main test compares the final voltages of 12 nets in the power-up run, and fails if any differs from ngspice by 10 mV or more.

**Limits:** the sensor boards, ESP32 and regulators are simplified models. The simulator does not run the firmware, and it does not cover noise, heat or radio behaviour.

## Project structure

```text
.
├── index.html            Page and styles
├── js/
│   ├── board-data.js     Board layout, circuit model and ngspice reference
│   ├── solver.js         Netlist builder and circuit solver
│   └── app.js            Board drawing, meter, scope and checks
├── tests/                Solver tests
└── assets/               README images
```

<!-- TODO: add assets/device.jpg, a photo of the real board -->
<!-- TODO: add a Roadmap section when you have planned work to list -->

## License

[MIT](LICENSE)

## Credits

- [ngspice](https://ngspice.sourceforge.io/) for the reference simulation
- [Chakra Petch](https://fonts.google.com/specimen/Chakra+Petch), [IBM Plex Sans](https://fonts.google.com/specimen/IBM+Plex+Sans) and [JetBrains Mono](https://fonts.google.com/specimen/JetBrains+Mono) typefaces
