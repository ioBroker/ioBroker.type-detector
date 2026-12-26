/**
 * Copyright 2018-2026 bluefox <dogafox@gmail.com>
 *
 * The MIT License (MIT)
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in
 * all copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
 * THE SOFTWARE.
 */

/** These are the names of the patterns as used internally */
export type PatternName =
    | 'airCondition'
    | 'airPurifier'
    | 'airQuality'
    | 'blindButtons'
    | 'blinds'
    | 'button'
    | 'buttonSensor'
    | 'camera'
    | 'chart'
    | 'coAlarm'
    | 'contact'
    | 'cie'
    | 'ct'
    | 'dimmer'
    | 'electricity'
    | 'door'
    | 'fan'
    | 'fireAlarm'
    | 'floodAlarm'
    | 'gate'
    | 'hue'
    | 'humidity'
    | 'illuminance'
    | 'pressure'
    | 'image'
    | 'levelSlider'
    | 'light'
    | 'location'
    | 'locationOne'
    | 'lock'
    | 'mediaPlayer'
    | 'modeSelect'
    | 'motion'
    | 'percentage'
    | 'presence'
    | 'pump'
    | 'rgb'
    | 'rgbSingle'
    | 'rgbwSingle'
    | 'socket'
    | 'temperature'
    | 'fillLevel'
    | 'flow'
    | 'thermostat'
    | 'tv'
    | 'unknown'
    | 'vacuumCleaner'
    | 'volume'
    | 'volumeGroup'
    | 'warning'
    | 'weatherCurrent'
    | 'weatherForecast'
    | 'window'
    | 'windowTilt';

// Make sure when you add a new entry here to also add in lib/types with the
// end user facing name for documentation
/** These are the types of patterns as used externally and internally */
export enum Types {
    unknown = 'unknown',
    airCondition = 'airCondition',
    airPurifier = 'airPurifier',
    airQuality = 'airQuality',
    blind = 'blind',
    blindButtons = 'blindButtons',
    button = 'button',
    buttonSensor = 'buttonSensor',
    camera = 'camera',
    chart = 'chart',
    coAlarm = 'coAlarm',
    contact = 'contact',
    cie = 'cie',
    ct = 'ct',
    dimmer = 'dimmer',
    electricity = 'electricity',
    door = 'door',
    fan = 'fan',
    fireAlarm = 'fireAlarm',
    floodAlarm = 'floodAlarm',
    gate = 'gate',
    hue = 'hue',
    humidity = 'humidity',
    illuminance = 'illuminance',
    image = 'image',
    info = 'info',
    instance = 'instance',
    light = 'light',
    location = 'location',
    locationOne = 'locationOne',
    lock = 'lock',
    media = 'media',
    modeSelect = 'modeSelect',
    motion = 'motion',
    percentage = 'percentage',
    presence = 'presence',
    pump = 'pump',
    rgb = 'rgb',
    rgbSingle = 'rgbSingle',
    rgbwSingle = 'rgbwSingle',
    slider = 'slider',
    socket = 'socket',
    temperature = 'temperature',
    fillLevel = 'fillLevel',
    flow = 'flow',
    pressure = 'pressure',
    thermostat = 'thermostat',
    tv = 'tv',
    vacuumCleaner = 'vacuumCleaner',
    volume = 'volume',
    volumeGroup = 'volumeGroup',
    warning = 'warning',
    weatherCurrent = 'weatherCurrent',
    weatherForecast = 'weatherForecast',
    window = 'window',
    windowTilt = 'windowTilt',
}

export enum StateType {
    Number = 'number',
    String = 'string',
    Boolean = 'boolean',
}

export interface InternalDetectorState {
    /** RegEx to detect a role */
    role?: RegExp;

    /** RegEx to detect a channel role of state */
    channelRole?: RegExp;

    /** RegEx to ignore some specific roles */
    ignoreRole?: RegExp;

    /** If it is shown like a small icon or as a value */
    indicator?: boolean;

    /** State type: 'number', 'string' or 'boolean' or array of possible values */
    type?: StateType | StateType[];

    /** Own TAG of the state to process it in the logic */
    name: string;

    /** If set to true or false, it will be checked the writing attribute, if no attribute, so "false" will be assumed */
    write?: boolean;

    /** If set to true or false, it will be checked the writing attribute, if no attribute, so "true" will be assumed */
    read?: boolean;

    /** Type of attribute: number', 'string' or 'boolean'. This attribute must exist in common */
    min?: StateType;

    /** Type of attribute: number', 'string' or 'boolean'. This attribute must exist in common */
    max?: StateType;

    /** If true, the State object has to have "common.states" defined */
    statesDefined?: boolean;

    /** If required to detect the pattern as valid */
    required?: boolean;

    /**
     * Name of a group of states of which at least one must be found to detect the pattern as valid.
     * A pattern may use several independent groups; every group it uses must be satisfied.
     * Use it instead of `required` where a device can express the same capability through different states,
     * e.g. an air purifier that reports either of its filters. It takes precedence over `required`.
     */
    requiredOneOf?: string;

    /** No automatic subscription for this state (e.g., if write-only) */
    noSubscribe?: boolean;

    /** If this pattern should be searched in a device too and not only in channel */
    searchInParent?: boolean;

    /** Function to execute custom category detection */
    enums?: (obj: ioBroker.Object, enums: string[]) => boolean;

    /** If more than one state may have this pattern in a channel */
    multiple?: boolean;

    /** Do not search indicators in a parent device */
    noDeviceDetection?: boolean;

    /** This state may belong to more than one tile simultaneously (e.g., volume tile and media with volume) */
    notSingle?: boolean;

    /** If the state of the indicator must be inverted */
    inverted?: boolean;

    /** Regex for state names (IDs). Not suggested */
    stateName?: RegExp;

    /** Is irrelevant for detection, but will be used by `ioBroker.devices` and `ioBroker.matter`. */
    defaultStates?: { [key: string]: string };

    /**
     * It is used to enhance detection by laxing some rules if matching, else will be used by
     * `ioBroker.devices` and `ioBroker.matter`
     * Only states WITH defaultRole will show up in the UI.
     */
    defaultRole?: string;

    /**
     * It is used to enhance detection by laxing some rules if matching, else will be used by
     * `ioBroker.devices` and `ioBroker.matter`.
     */
    defaultUnit?: string;

    /** Is irrelevant for detection, but will be used by `ioBroker.devices` and `ioBroker.matter`. */
    defaultType?: StateType;

    /** Is irrelevant for detection, but will be used by `ioBroker.devices` and `ioBroker.matter`. */
    defaultChannelRole?: string;

    /** If set, then the unit needs to match. */
    unit?: string;

    /** If set, then the object type needs to match. */
    objectType?: string;

    /**
     * If set, then the regex needs to match with the last-level-state-name (the one after the
     * last ".")
     */
    state?: RegExp;
}

export interface DetectorState extends InternalDetectorState {
    original?: InternalDetectorState;
    id: string;
}
export interface ExternalDetectorState extends Omit<InternalDetectorState, 'enums' | 'role' | 'stateName'> {
    enums?: boolean;
    role?: string;
    stateName?: string;
}

export interface DetectOptions {
    /** All objects */
    objects: Record<string, ioBroker.Object>;

    /** ID to detect of state, device or channel */
    id: string;

    /** List of state names that will be ignored. e.g., ['UNREACH_STICKY'] */
    ignoreIndicators?: string[];

    /** List of allowed types. e.g., ['slider', 'rgbSingle'] */
    allowedTypes?: Types[];

    /** List of excluded types. e.g., ['rgb', 'rgbSingle'] */
    excludedTypes?: Types[];

    /**
     * List of types that when detected also limit other types
     * e.g. [[Types.light, Types.ct, Types.rgb, Types.rgbSingle, Types.rgbwSingle, Types.hue, Types.cie]] limits detection to one lighting type.
     */
    limitTypesToOneOf?: PatternName[][];

    /**
     * List of Types to prioritize before the others.
     * Example: [[Types.hue, Types.rgb], [Types.RgbSingle, Types.RGB]] moves Hue before RGB and RGBSingle also before RGB
     */
    prioritizedTypes?: [moveThisType: PatternName, beforeThatType: PatternName][];

    /**
      If true, the cache will be ignored
     */
    ignoreCache?: boolean;

    /**
     * If true, the enums will be ignored. Will be set to true automatically if allowedTypes has exactly 1 entry
     */
    ignoreEnums?: boolean;

    /**
     * If true, the usedIds will be ignored and all wanted types are detected with all available states. Only used for
     * limited object cases. It automatically excludes the "info" type
     */
    detectAllPossibleDevices?: boolean;

    /**
     * Adjusts the logic to try to find a device object and consider all state in there, else a channel
     */
    detectParent?: boolean;

    /** Look only in one level above. The flag will be ignored if detectParent is set */
    detectOnlyChannel?: boolean;

    /**
     * If true, every relay of a power strip or of a device with several relays in one channel is detected as a device
     * of its own, e.g. one `socket` each for `POWER`, `POWER1` and `POWER2`. Without it only one of them is detected.
     * All these devices have the same channel, so identify them by the ID of their required state (e.g. `SET`).
     */
    detectRepeatedDevices?: boolean;

    // Internally used info and caches

    /** For optimization, it is Object.keys(objects) */
    _keysOptional?: string[];

    /** For optimization, if the provided _keysOptional are sorted */
    _keysOptionalSorted?: boolean;

    /** For optimization, initially it is an empty array */
    _usedIdsOptional?: string[];

    /** For optimization, initially it is an empty array */
    _checkedPatterns?: PatternName[];

    /** For optimization, internal list of patterns order to process */
    _patternList?: PatternName[];

    /** Internal: the devices already detected by a `repeatable` pattern in this run, per pattern */
    _repeated?: { [pattern: string]: RepeatedPattern };
}

/** Internal state of a `repeatable` pattern during one `detect()` run */
export interface RepeatedPattern {
    /** The last part of the ID of the first device without the number, e.g. `POWER` for `POWER1` */
    stem: string;
    /** The IDs that the required state of the pattern has already taken, one per device */
    usedIds: string[];
    /** The detected devices in the order of detection. The first one is the device that any other pattern would give */
    devices: PatternControl[];
}

export interface DetectorContext {
    objects: Record<string, ioBroker.Object>; // all objects
    channelStates: string[];
    usedIds: string[];
    usedInCurrentDevice: string[];

    /** States that matched a pattern state but lost its slot to a better candidate */
    rejectedInCurrentDevice: string[];
    ignoreIndicators: string[];
    result?: PatternControl;
    pattern: PatternName;
    state: InternalDetectorState;
    ignoreEnums: boolean;
    sortedKeys: string[];
    favorId?: string;
    detectAllPossibleDevices?: boolean;
    /** Set when a `repeatable` pattern is tested again after its first device */
    repeat?: RepeatedPattern;
}

export interface MatchedDetectorContext extends Omit<DetectorContext, 'result'> {
    result: PatternControl;
}

export interface InternalPatternControl {
    states: InternalDetectorState[];
    type: Types;
    enumRequired?: boolean;
    /**
     * With the option `detectRepeatedDevices` the pattern may be detected several times in one channel, once for every state of its required state,
     * e.g. one `socket` for each relay `POWER`, `POWER1` ... `POWERn` of a Tasmota device.
     * Only states whose ID differs from the first one by a number at the end make further devices, and all other
     * states of the pattern (e.g. a shared energy meter) belong to the first device only.
     * The pattern must have exactly one `required` state.
     */
    repeatable?: boolean;
}
export interface PatternControl {
    states: DetectorState[];
    type: Types;
    enumRequired?: boolean;
    repeatable?: boolean;
}

export interface ExternalPatternControl {
    states: ExternalDetectorState[];
    type: Types;
    enumRequired?: boolean;
    repeatable?: boolean;
}

export type PatternLanguages = 'en' | 'de' | 'ru';
export type PatternWords = Record<PatternLanguages, RegExp[]>;
