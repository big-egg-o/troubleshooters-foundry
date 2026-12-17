# The Troubleshooters for Foundry VTT

An unofficial, fan-made game system for playing The Troubleshooters in Foundry Virtual Tabletop
**V14**. It is in early development.

The rules are not included: you need your own copy of The Troubleshooters core rulebook to play.

## Installation

In Foundry's Setup screen, open Game Systems, choose Install System and paste this manifest URL:

```
https://github.com/big-egg-o/troubleshooters-foundry/releases/latest/download/system.json
```

## Fan content notice

*This product is unofficial Fan Content for The Troubleshooters permitted under the Helmgast Fan Content Policy: https://helmgast.se/meta/fan-content-policy*

This project is not affiliated with, sponsored by or endorsed by Helmgast AB. The Troubleshooters,
its names, logos and other intellectual property belong to Helmgast AB.

## License

The code in this repository is released under the [MIT License](LICENSE). The license covers only
the code written for this project. It does not cover Helmgast AB's property (names, trademarks,
logos, rules text, illustrations or graphic design), which remains theirs and is used only as
permitted by the Helmgast Fan Content Policy.

## Development

Needs Node.js 24.22.3 or newer within Node 24.

```bash
npm install
npm run check      # lint and unit tests
npm run foundry    # start a local dev Foundry (see scripts/dev-foundry.mjs)
```
