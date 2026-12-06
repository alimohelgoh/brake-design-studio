# Brake Design Studio

Brake system design and analysis for Formula Student cars: a Windows desktop application (Electron) for sizing and checking the hydraulic brake system, brake bias and wheel lock.

## What it calculates

- Pedal, master cylinders and balance bar: line pressures and brake bias.
- Hydraulic volume absorbed by master cylinders, lines, hoses and calipers, and the resulting pedal travel.
- Installed brake torque and front brake-force share, compared with the ideal distribution and wheel-lock limits.
- Stopping simulations with tyre slip models (including an averaged LuGre model), load transfer and aerodynamics.

Calculations use SI units internally; the interface shows engineering units.

## Method and credits

The calculation engine (`src/engine.js`) follows Barakat, "ASURT Formula Student Brake Design", SAE 2014-01-2487 (https://doi.org/10.4271/2014-01-2487); the ASURT 2014 Simulink brake model; and Limpert, *Brake Design and Safety*, 2nd ed. Parts are based on the ASU Racing Team brake model, used under the BSD 3-clause licence; see `THIRD_PARTY_NOTICES.md`.

## Building from source

Requires Python 3 and Node.js.

```
python build.py                       # writes dist/index.html
copy dist\index.html electron\        # next to electron/main.js
npx electron-builder --win --x64 --dir
makensis installer.nsi                # optional: Windows installer
```

See `BUILD.txt` for the full sequence.

## Licensing of the program

The program asks for a licence key bound to the computer's machine ID (File > Licence). Keys are ECDSA P-256 signed; the program contains only the public key. To request a key, contact the author.

## Licence

The source code in this repository is released under the MIT licence (`LICENSE`). `EULA.txt` is the end-user agreement shown by the Windows installer for the distributed program. Third-party components keep their own licences (`THIRD_PARTY_NOTICES.md`).
