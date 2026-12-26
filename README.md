# ioBroker.type-detector

This is not the adapter.
This is a help function to detect devices from ioBroker states and channels.

You can find the description of devices in [DEVICES.md](DEVICES.md).

[Test website](https://iobroker.github.io/type-detector/) to test the detection of devices.

## How to use

You can use this module in Browser and in Node.js projects.

Just now this module is used in material adapter to detect devices and to visualize them.

The following code detects devices in some state's tree:

```typescript
import ChannelDetector, { type DetectOptions, type Types } from '@iobroker/type-detector';
const detector: ChannelDetector = new ChannelDetector();

const keys = Object.keys(objects); // For optimization
const usedIds: string[] = []; // To not allow using of same ID in more than one device
const ignoreIndicators: string[] = ['UNREACH_STICKY']; // Ignore indicators by name
const allowedTypes: Types[] = ['button', 'rgb', 'dimmer', 'light']; // Supported types. Leave it null if you want to get ALL devices.

const options: DetectOptions = {
    objects: this.props.objects,
    id: 'hm-rpc.0.LEQ1214232.1', // Channel, device or state, that must be detected
    _keysOptional: keys,
    _usedIdsOptional: usedIds,
    ignoreIndicators,
    // allowedTypes,
};

let controls: PatternControl[] = detector.detect(options);
if (controls) {
    controls = controls.map((control: PatternControl) => {
        const id = control.states.find((state: DetectorState) => state.id).id;
        if (id) {
            console.log(`In ${options.id} was detected "${control.type}" with following states:`);
            control.states
                .filter((state: DetectorState) => state.id)
                .forEach((state: DetectorState) => {
                    console.log(`    ${state.name} => ${state.id}`);
                });

            return { control, id };
        }
    });
} else {
    console.log(`Nothing found for ${options.id}`);
}
```

```javascript
// Legacy
const { ChannelDetector } = require('@iobroker/type-detector');
const detector = new ChannelDetector();

const keys = Object.keys(objects); // For optimization
const usedIds = []; // To not allow using of same ID in more than one device
const ignoreIndicators = ['UNREACH_STICKY']; // Ignore indicators by name
const allowedTypes = ['button', 'rgb', 'dimmer', 'light']; // Supported types. Leave it null if you want to get ALL devices.

const options = {
    objects: this.props.objects,
    id: 'hm-rpc.0.LEQ1214232.1', // Channel, device or state, that must be detected
    _keysOptional: keys,
    _usedIdsOptional: usedIds,
    ignoreIndicators,
    //    allowedTypes,
};

let controls = detector.detect(options);
if (controls) {
    controls = controls.map(control => {
        const id = control.states.find(state => state.id).id;
        if (id) {
            console.log(`In ${options.id} was detected "${control.type}" with following states:`);
            control.states
                .filter(state => state.id)
                .forEach(state => {
                    console.log(`    ${state.name} => ${state.id}`);
                });

            return { control, id };
        }
    });
} else {
    console.log(`Nothing found for ${options.id}`);
}
```

## All devices of an installation

`detectDevices` asks the detector about every object that is worth it and sorts what it finds into rooms and functions.
It is the loop that vis-2, javascript, devices and matter each had before.

```typescript
import { detectDevices, Types } from '@iobroker/type-detector';

const catalog = detectDevices(objects, {
    candidates: 'enums', // the members of rooms and functions and the aliases (default), or 'all'
    lang: 'de',
    excludedTypes: [Types.info], // the default
});

catalog.rooms; // [{ id: 'enum.rooms.living', name: 'Wohnzimmer', icon, parent? }]
catalog.functions; // [{ id: 'enum.functions.light', name: 'Licht' }]
catalog.devices; // [{ id, type, name, icon, mainStateId, rooms, functions, states: { SET: id, ... }, expert, control }]
catalog.other; // states in rooms and functions that no device took: [{ id, name, rooms, functions, expert? }]
```

-   `id` of a device is its channel, device or folder, or its state if it stands alone. It is unique in the catalog.
-   A state belongs to one device. Indicators like `UNREACH` and `LOWBAT`, and `RSSI`, are shared by all channels of the hardware.
-   A device that an alias points to is left out, the alias is listed. An alias outside of rooms takes the rooms of its target.
-   `expert` names the states with `common.expert` on them or on an object above. They stay in the catalog: hide them without expert mode.
-   The room of a device is the one of its main state, of an object above it, or else of one of its states. A room in a room has `parent`.

`detectDevicesAsync(objects, { chunk, onProgress, signal })` gives the same result and gives the thread back after every `chunk` objects, so a page stays responsive. An aborted `signal` stops it with an error named `AbortError`.

## Fixed values of the device type `tv`

The keys of `common.states` of `KEY` (`media.key`), `APP` (`media.app`) and `INPUT` (`media.input`) come from `TV_KEYS`, `TV_APPS` and `TV_INPUTS` - any subset, own labels, no other keys:

```js
import { TV_KEYS, TV_APPS, TV_INPUTS } from '@iobroker/type-detector';
// e.g. "states": { "YOUTUBE": "YouTube", "NETFLIX": "Netflix" }
```

## Several sockets in one channel

A power strip or a device with several relays in one channel, e.g. Tasmota (adapter `sonoff`) with `POWER`, `POWER1` ... `POWERn`, has only one `socket` by default, and the other relays are not detected. With the option `detectRepeatedDevices` every relay is detected as a `socket` of its own:

```javascript
const controls = detector.detect({ objects, id: 'sonoff.0.DVES_000001', detectRepeatedDevices: true });
```

The first one is the relay that is also detected without the option. The others follow in the order of their IDs, e.g. `POWER4`, `POWER`, `POWER1`, `POWER2`, `POWER3`. If the ID of a relay is given to `detect()`, the socket of this relay comes first, but not with `detectParent`: there the order does not depend on the given relay.

- Only writable boolean switches whose ID differs from the first socket only by a number at the end become further sockets, so a child lock or an LED switch beside the relays is not taken.
- States shared by all relays, e.g. one energy meter, belong to the first socket only. Indicators like `UNREACH` or `RSSI` belong to every socket.
- All these sockets have the same channel, so identify a device by the ID of its state `SET`, not by the channel. Switch the option on only when your code does that.
- With `detectOnlyChannel` or `detectParent` all relays of the channel are returned, even if the ID of one relay is given. If only the given relay is wanted, take the socket whose `SET` has this ID.

<!--
	Placeholder for the next version (at the beginning of the line):
	### **WORK IN PROGRESS**
-->

## Changelog
### **WORK IN PROGRESS**
-   (@GermanBluefox) Added the option `detectRepeatedDevices`: every relay of a power strip or of a multi-relay device in one channel is detected as a `socket` of its own. Without the option only one relay is detected as before, see [Several sockets in one channel](#several-sockets-in-one-channel)
-   (@GermanBluefox) Fixed: `getPatterns()` returns `stateName` as a string like `role`, not as an empty object

### 6.4.0 (2026-12-25)
-   (@GermanBluefox) Added device type `presence` with the role `sensor.presence` for presence sensors (e.g. mmWave radar) and the presence of persons
-   (@GermanBluefox) Added: `value.power.active` is detected as `ELECTRIC_POWER`, as energy meters report the active power with this role next to the apparent and reactive power
-   (@GermanBluefox) Fixed: if a device reports the same value in two units, e.g. a temperature in °C and in °F with the same role, the state in the default unit of the pattern is taken. Before, the state that came last in the sorted IDs won
-   (@GermanBluefox) Added optional states of Matter cameras to the device type `camera`: privacy, night vision, image, speaker and microphone, status light, local recording, pan/tilt/zoom with presets, motion of the camera and of its zones, the doorbell button and the snapshot button. The camera now keeps these states, instead of also being detected as a volume, a slider, a light or a motion sensor
-   (@GermanBluefox) Added optional states `GENRE`, `POWER`, `FORWARD` and `REWIND` to the media player and `FORWARD`/`REWIND` to the TV (#363)

### 6.3.1 (2026-12-20)
- (@GermanBluefox) `ignoreIndicators` also applies to indicators of the parent device; `detectDevices` ignores `STICKY_UNREACH` of Homematic too

### 6.3.0 (2026-12-19)
* (@GermanBluefox) Added `detectDevices`: all devices with their rooms and functions
* (@GermanBluefox) Fixed: a reused detector now sees new function enums
* (@GermanBluefox) Added device type `modeSelect` with the roles `level.mode.custom` and `value.mode.custom` for a selection among modes defined by the device (#361)

### 6.2.0 (2026-10-23)
-   (@GermanBluefox) Added device type `tv`, see [Fixed values of the device type `tv`](#fixed-values-of-the-device-type-tv) and [DEVICES.md](DEVICES.md)

### 6.1.0 (2026-10-21)
-   (@GermanBluefox) Added: an ES module build, so bundlers keep only what is imported
-   (@GermanBluefox) Fixed: in Node.js ES modules, `import ChannelDetector from '@iobroker/type-detector'` now gives the class and not an object with all exports (field `exports` in `package.json`). Deep imports into `build/` still work
-   (@GermanBluefox) Added: the named export `ChannelDetector`, so `const { ChannelDetector } = require('@iobroker/type-detector')` as shown above works

### 6.0.3 (2026-10-14)
-   (@GermanBluefox) `CONSUMPTION` now also accepts the documented role `value.energy.consumed` (and uses it as the default role); the deprecated `value.power.consumption` is still detected

### 6.0.2 (2026-10-14)
-   (@GermanBluefox) Function enums assigned to the whole device are now also taken into account for its channels (e.g., a dimmer is detected when the whole device is in the function "Light")

### 6.0.1 (2026-08-27)
-   (@GermanBluefox) Allowed mode to be not only a number with states, but also a string with states

### 6.0.0 (2026-08-12)
-   (@Apollon77) Fixed the default role of the wind speed of `weatherCurrent`, which carried a regular expression anchor
-   (@Apollon77) Fixed one object being assigned to two state definitions of the same name, which reported the swing of an air conditioner twice with a conflicting type and role
-   (@Apollon77) Added the electricity states to `thermostat`, `fan` and `airPurifier`
-   (@Apollon77) Added the optional state `WINDOW` to `thermostat` for the open window detection of the device
-   (@Apollon77) Added the optional states `HOME`, `RUN_MODE`, `PROGRESS` and `PHASE` and the missing `WORKING` to `vacuumCleaner`
-   (@Apollon77) A `vacuumCleaner` is now detected with either the cleaning mode or the new run mode, instead of requiring the cleaning mode
-   (@Apollon77) Added the optional end contacts `OPENED` and `CLOSED` to `gate`
-   (@Apollon77) Added `UNREACH` to `media`, so every device type reports reachability the same way. `CONNECTED` (`indicator.reachable`) stays on `media` for compatibility but is deprecated, prefer `UNREACH`
-   (@Apollon77) Added the optional state `RSSI` to all device types that describe a radio device
-   (@Apollon77) Added the optional state `VALVE` to `thermostat` and the optional state `WORKING_MODE` to `thermostat` (`value.mode.thermostat`) and `airCondition` (`value.mode.airconditioner`)
-   (@Apollon77) Added new device type `electricity` for devices that only measure electricity
-   (@Apollon77) The feedback state `ACTUAL` of `socket` no longer matches the generic role `state`, and `ON_ACTUAL` no longer matches any role that merely ends in `switch`
-   (@Apollon77) Fixed the escaping of object IDs used to build regular expressions, so IDs containing characters like `\`, `+` or `*` are matched literally
-   (@Apollon77) Added the optional states `SPEED_LEVEL`, `AIRFLOW_DIRECTION`, `FILTER_CONDITION`, `FILTER_CONDITION_CARBON` and `FILTER_CHANGE` to `airCondition`
-   (@Apollon77) Added the missing shared states `WORKING`, `LOWBAT` and `BATTERY` to `airCondition`. They were previously reported as a separate `info` device
-   (@Apollon77) Added the optional states `SET_HEATING` and `SET_COOLING` to `airCondition` and `thermostat` for devices that hold a heating and a cooling setpoint at once. One of `SET`, `SET_HEATING` and `SET_COOLING` is now required instead of `SET` alone. A device whose only setpoint carries the role `level.temperature.heating` or `level.temperature.cooling` is still detected, but that state is now reported as `SET_HEATING` / `SET_COOLING` instead of `SET`
-   (@Apollon77) Added the optional state `ON_TIME` to the light types, `socket`, `fan` and `airPurifier`
-   (@Apollon77) Added new device type `coAlarm` for carbon monoxide alarms
-   (@Apollon77) Added the optional states `CO`, `SEVERITY`, `MUTED` and `TEST` to `fireAlarm`, so a combined smoke and CO alarm is one device
-   (@Apollon77) Added new device type `pump` for pumps (Matter Pump device)
-   (@Apollon77) Added new device types `pressure` and `flow` for pressure and flow sensors
-   (@Apollon77) Added new device type `contact` for generic contact sensors
-   (@Apollon77) Added the optional states `ON` and `ON_ACTUAL` to `slider`, so a dimmed device that is not a light keeps its on/off in one control
-   (@Apollon77) The continuous fan speed of `fan` and `airPurifier` uses the existing role `level.speed` instead of a new role `level.fan`
-   (@Apollon77) Added the state flag `requiredOneOf` to require at least one state out of a group instead of one specific state
-   (@Apollon77) An `airPurifier` is now also detected when it reports only the activated carbon filter
-   (@Apollon77) Added new device type `airPurifier` for air purifiers (Matter Air Purifier device)
-   (@Apollon77) Fixed states that lost a pattern slot to a better candidate being marked as used, which hid them from the remaining states of the same pattern
-   (@Apollon77) Added new device type `fan` for fans (Matter Fan device)
-   (@Apollon77) Combined the fan states shared by `airCondition`, `fan` and `airPurifier` into one definition
-   (@Apollon77) Added new device type `airQuality` for air quality sensors (Matter Air Quality Sensor / Air Purifier)
-   (@Apollon77) BREAKING: Renamed the detected state name of the `direction_enum` shared pattern from `DIRECTION` to `DIRECTION_ENUM` to make it distinguishable from the boolean `direction` pattern. Affects the device types `blind`, `blindButtons`, `gate` and `lock`.

### 5.0.15 (2026-07-10)
-   (@GermanBluefox) Added tank level to devices

### 5.0.13 (2026-04-12)
-   (@GermanBluefox) Added to export the detection function from roleEnumUtils (used in iot)

### 5.0.11 (2026-03-26)
-   (@GermanBluefox) Media player was extended with player's name and type

### 5.0.10 (2026-02-05)
-   (@Garfonso) Corrected `ACTUAL` state for the socket device
-   (@Garfonso) Allowed timestamp for TIME_SUNRISE
-   (@Garfonso) Light effect state for lamps

### 5.0.9 (2025-12-16)
-   (@GermanBluefox) Breaking change: added new type percentage
    The device with unit=% was detected as `slider`, now it will be detected as `percentage`. Developers must implement a new type!

### 4.6.4 (2025-11-28)
-   (@GermanBluefox) Added GUI to test the objects
-   (@GermanBluefox) windowTilt and window requires now to have "write"=false explicitly to be detected

### 4.6.2 (2025-10-23)
-   (@GermanBluefox) Improved detection of devices if the structure has more than one control inside

### 4.6.1 (2025-10-21)
-   (@GermanBluefox) Added a new flag to detect only in the current channel (one level)

### 4.6.0 (2025-10-19)
-   (@GermanBluefox) Correcting detection of states consists only of one state

### 4.5.1 (2025-07-21)
-   (@Apollon77) ignore "setting" roles in some cases to ensure correct detection
-   (@GermanBluefox) added potential error handling for detection

### 4.5.0 (2025-04-29)
-   (@Apollon77) Enhance detection logic when multiple states are detected in the same pattern-state to favor ID, default-role and number-of-role-levels and not "state" roles

### 4.4.0 (2025-04-27)
-   (@Apollon77) Added detection option `limitTypesToOneOf` to define limiting sets of detected types

### 4.3.1 (2025-04-22)
-   (@GermanBluefox) Rename type `location_one` to `locationOne`

### 4.3.0 (2025-04-21)
-   (@GermanBluefox) Added default role for `image`
-   (@GermanBluefox) Added exported type `ExternalDetectorState`
-   (@Apollon77) Removed "Saturation" states from non-Hue light device types to not block that state for detection
-   (@Apollon77) Added default unit "%" to volume definitions
-   (@Apollon77) Combined some duplicate state definitions
-   (@Apollon77) Adjusted Airconditioner Mode definition
-   (@Apollon77) Optimized Detection logic in several places
-   (@Apollon77) Consider allowed/excluded types when returning cached results
-   (@Apollon77) Added "detectParent" mode to always search up in the objects to a device or channel when detecting
-   (@Apollon77) Added "prioritizedTypes" property for options to allow type detection prioritization
-   (@GermanBluefox) Improved documentation

### 4.2.1 (2025-04-19)
-   (@GermanBluefox) Added exported type `ExternalPatternControl` 
-   (@GermanBluefox) Updated packages

### 4.2.0 (2025-01-31)
-   (@GermanBluefox) Added detection of `level.direction`
-   (@Apollon77) Added door state for device type "lock"
-   (@Apollon77) Added default unit for volume states
-   (@Apollon77) Added a new option ignoreEnums to execute the detection without enums-matching logic
-   (@Apollon77) Added a new option detectAllPossibleDevices to detect multiple devices in one run without checking for already used IDs
-   (@Garfonso) Added missing default roles and units for saturation

### 4.1.1 (2024-12-15)
-   (@Apollon77) Fixed the default unit for Illuminance to "lux"
-   (@Apollon77) Added Low-Battery state for switch to be consistent with other devices

### 4.1.0 (2024-12-06)

-   (@Garfonso) Added new device type - illuminance (brightness sensor)
-   (@Garfonso) Added battery state
-   (@Garfonso) Added the transition time state
-   (@Garfonso) Allowed the mixed `device->state` and `device->channel->state` structures
-   (@GermanBluefox) Used a new eslint config library
-   (@GermanBluefox) Types were slightly changed
-   (Apollon77) Removed a file state type
-   (Apollon77) Adjusted Camera states to remove Binary state and replace by link
-   (Apollon77) Fixed role for ACTUAL state for socket

### 4.0.1 (2024-07-26)

-   (Apollon77) Fix Electricity states for light type
-   (Apollon77) Add Electricity states for more types
-   (Apollon77) Internal Refactoring

### 3.0.5 (2023-10-24)

-   (bluefox) Implemented `@iobroker/type-detector` as npm module

### 2.0.6 (2023-10-18)

-   (bluefox) Removed `valve` and `url` as types (they just a `slider` and `image`)

### 2.0.4 (2023-10-13)

-   (bluefox) Removed multiple for weather location

### 2.0.3 (2023-10-09)

-   (Garfonso) Changed detection of fire and flood sensors
-   (Garfonso) Changed the role of TIME_SUNRISE and TIME_SUNSET

### 2.0.2 (2023-09-04)

-   (Garfonso) Added `rgbwSingle` device to types

### 2.0.1 (2023-08-21)

-   (bluefox) Added `rgbwSingle` device

### 2.0.0 (2023-08-21)

-   (bluefox) Removed `rgbOld` type from 2018

### 1.1.2 (2023-06-06)

-   (bluefox) Fixed creation of the `DEVICES.md`
-   (bluefox) Fixed the main attribute in package.json
-   (bluefox) Better detection of the door devices

### 1.1.1 (2022-11-09)

-   (Garfonso) corrected the double states in light devices
-   (Garfonso) added CIE color type as equivalent to `rgbSingle` type

### 1.1.0 (2022-05-22)

-   (Garfonso) blinds: corrected error in the default role for tilt

### 1.0.17 (2022-01-20)

-   (bluefox) Fixed the main attribute in package.json

### 1.0.15 (2021-07-09)

-   (algar42) extend the weather forecast device with `TIME_SUNRISE` and `TIME_SUNSET`
-   (Garfonso) added weatherForecast tests

### 1.0.14 (2021-06-30)

-   (bluefox) Added chart device

### 1.0.13 (2021-06-27)

-   (bluefox) Changed the air conditioner detection
-   (Garfonso) Corrected blind with buttons

### 1.0.12 (2021-06-16)

-   (bluefox) Changed the air conditioner detection
-   (Garfonso) Corrected blind with buttons

### 1.0.11 (2021-06-11)

-   (Garfonso) Added buttons to blinds and added THE new type: blinds with only buttons
-   (agross) refactoring
-   (bluefox) Extend socket and light with electricity parameters

### 1.0.10 (2021-06-07)

-   (bluefox) Added some states to thermostat

### 1.0.9 (2021-06-06)

-   (bluefox) Added new types: gate, camera, flood alarm, current weather.

### 1.0.8 (2021-03-11)

-   (bluefox) Escape chars in IDs.

### 1.0.7 (2020-08-12)

-   (bluefox) Added the vacuum cleaner.

### 1.0.4 (2020-08-12)

-   (bluefox) Added the air conditioner.

### 1.0.0 (2020-08-10)

-   (Garfonso) The switch could have the boolean type
-   (Garfonso) Fixed `level.dimspeed` issue

### 0.1.10 (2020-06-23)

-   (bluefox) Ignore `level.dimspeed` for dimmer
-   (bluefox) Added new type `button.press`

### 0.1.9 (2020-01-12)

-   (Garfonso) Added "white" to rgb

### 0.1.7 (2019-08-14)

-   (bluefox) Add default roles

### 0.1.5 (2019-07-23)

-   (bluefox) Fixed search for multiple items.

### 0.1.4 (2019-07-19)

-   (bluefox) Added function "getPatterns".

### 0.1.3 (2019-07-16)

-   (bluefox) Add description to function "detect".

### 0.1.1 (2019-06-29)

-   (kirovilya) In some cases, devices may not have channels but immediately have a state. For example, in the zigbee-adapter.

### 0.1.1 (2019-05-24)

-   (bluefox) added PRECIPITATION to weather
-   (bluefox) added location detection

### 0.1.0 (2018-08-14)

-   (bluefox) initial commit

## License

Copyright (c) 2018-2026 Denis Haev <dogafox@gmail.com>

MIT License
