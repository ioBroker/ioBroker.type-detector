/**
 * Copyright 2018-2026 bluefox <dogafox@gmail.com>
 *
 * The MIT License (MIT), see LICENSE
 */

import { ChannelDetector } from './ChannelDetector.js';
import { getObjectsBelowId, getParentId } from './roleEnumUtils.js';
import { type DetectOptions, type DetectorState, type PatternControl, Types } from './types.js';

/**
 * A catalog of the devices of an installation, sorted into its rooms and functions.
 *
 * Several projects each had their own loop around `ChannelDetector.detect()`, with their own idea of which objects
 * to ask and of the room a device is in: the wizard of vis-2, the recipes of javascript, the devices adapter, matter
 * and the wizard of the material widgets. This is that loop once, for all of them.
 */

export interface DetectDevicesOptions {
    /**
     * Which objects are asked:
     * - `enums` (default): the members of rooms and functions, and the devices and channels in `alias.*` and
     *   `linkeddevices.*`
     * - `all`: also every channel, device and folder with states, and every state outside a channel or device
     */
    candidates?: 'enums' | 'all';
    /** The language of the names, default `en` */
    lang?: ioBroker.Languages;
    /** Only these kinds of devices */
    allowedTypes?: Types[];
    /** Not these kinds of devices, default `info` */
    excludedTypes?: Types[];
    /** Last parts of IDs that never fill a slot of a device, default `UNREACH_STICKY` and `STICKY_UNREACH` (Homematic) */
    ignoreIndicators?: string[];
    /** `Object.keys(objects)`, sorted, if the caller has them already */
    sortedKeys?: string[];
}

export interface DetectDevicesAsyncOptions extends DetectDevicesOptions {
    /** How many candidates are asked before the thread is given back, default 10 */
    chunk?: number;
    /** Called after every chunk */
    onProgress?: (done: number, total: number) => void;
    /** Stops the detection with an error named `AbortError` */
    signal?: AbortSignal;
}

/** A room or a function */
export interface CatalogEnum {
    /** E.g. `enum.rooms.living` or `enum.functions.light` */
    id: string;
    name: string;
    /** `common.icon` as it is stored */
    icon?: string;
    color?: string;
    /** The room or function this one lies in, e.g. `enum.rooms.upstairs` for `enum.rooms.upstairs.bath` */
    parent?: string;
}

/** A device as type-detector found it */
export interface CatalogDevice {
    /**
     * The channel, device or folder that holds the main state, or the main state itself if it stands alone.
     * Unique in the catalog.
     */
    id: string;
    type: Types;
    name: string;
    /**
     * `common.icon` of the device as it is stored: a data URL, an URL, or a path relative to the folder of the
     * adapter
     */
    icon?: string;
    color?: string;
    /** The first mandatory state, e.g. `SET` of a dimmer */
    mainStateId: string;
    /** The rooms the device is in: through its main state, one of the objects above it, or one of its states */
    rooms: string[];
    /** The functions the device is in, found like the rooms */
    functions: string[];
    /** The name type-detector gives a state, like `SET` or `ACTUAL`, to its ID */
    states: Record<string, string>;
    /** The names of the states that are only shown in expert mode: `common.expert` on the state or above it */
    expert: string[];
    /** What type-detector found, after the cleanup */
    control: PatternControl;
}

/** A state in a room or a function that is part of no device */
export interface CatalogOther {
    id: string;
    name: string;
    rooms: string[];
    functions: string[];
    /** Only shown in expert mode */
    expert?: true;
}

export interface DeviceCatalog {
    rooms: CatalogEnum[];
    functions: CatalogEnum[];
    devices: CatalogDevice[];
    other: CatalogOther[];
}

const ALIAS = 'alias.';
const LINKED_DEVICES = 'linkeddevices.';

function getText(text: ioBroker.StringOrTranslated | undefined, lang: ioBroker.Languages): string {
    if (!text) {
        return '';
    }
    if (typeof text === 'object') {
        return text[lang] || text.en || Object.values(text).find(value => value) || '';
    }
    return String(text);
}

function isMandatory(state: DetectorState): boolean {
    return !!(state.required || state.requiredOneOf);
}

/** Indicators like UNREACH, and states that type-detector lets several devices have, like RSSI */
function isShared(state: DetectorState): boolean {
    return !!(state.indicator || state.notSingle) && !isMandatory(state);
}

/**
 * The objects above an ID up to the instance of the adapter, the nearest first: `a.0.b.c` gives `a.0.b`, `a.0`. A
 * whole instance can be in a room.
 */
function parentsOf(id: string): string[] {
    const parents: string[] = [];
    const parts = id.split('.');
    for (let i = parts.length - 1; i >= 2; i--) {
        parents.push(parts.slice(0, i).join('.'));
    }
    return parents;
}

/** The states an alias reads and writes */
function aliasTargets(common: ioBroker.StateCommon | undefined): string[] {
    const target = common?.alias?.id;
    if (!target) {
        return [];
    }
    if (typeof target === 'string') {
        return [target];
    }
    return [target.read, target.write].filter(id => id);
}

/**
 * When several aliases are grouped under one alias device, type-detector fills the slots of one of them from its
 * siblings, e.g. a motion sensor gets the `UNREACH` of a Shelly next to it. Such a state is an alias in another
 * channel than the mandatory state: it is dropped. Twin of the guard in the devices adapter.
 */
function removeForeignAliasStates(control: PatternControl, objects: Record<string, ioBroker.Object>): void {
    const primary = control.states.find(state => state.id && isMandatory(state));
    if (!primary?.id) {
        return;
    }
    const home = getParentId(primary.id);
    for (const state of control.states) {
        if (!state.id || isMandatory(state)) {
            continue;
        }
        const common = objects[state.id]?.common as ioBroker.StateCommon | undefined;
        if (common?.alias && getParentId(state.id) !== home) {
            state.id = '';
        }
    }
}

/**
 * The second pass of type-detector for indicators does not know the states the first pass took, so one state can
 * fill two slots, like a read-only temperature as `SET` and as `ACTUAL`. The later slot is cleared, never a
 * mandatory one. Twin of the guard in the devices adapter.
 */
function removeDuplicateStateIds(control: PatternControl): void {
    const owners = new Map<string, string>();
    for (const state of control.states) {
        if (!state.id) {
            continue;
        }
        const owner = owners.get(state.id);
        if (owner === undefined) {
            owners.set(state.id, state.name);
        } else if (owner !== state.name && !isMandatory(state)) {
            state.id = '';
        }
    }
}

function abortError(): Error {
    const error = new Error('Aborted');
    error.name = 'AbortError';
    return error;
}

class CatalogBuilder {
    private readonly objects: Record<string, ioBroker.Object>;
    private readonly keys: string[];
    private readonly lang: ioBroker.Languages;
    private readonly options: DetectDevicesOptions;
    private readonly detector = new ChannelDetector();

    private readonly rooms: CatalogEnum[];
    private readonly functions: CatalogEnum[];
    /** Member of a room to the rooms */
    private readonly roomsOf: Map<string, string[]>;
    /** Member of a function to the functions */
    private readonly functionsOf: Map<string, string[]>;

    public readonly candidates: string[];

    private readonly devices: CatalogDevice[] = [];
    /** The states that a device took already */
    private readonly claimed = new Set<string>();
    /** The indicators and other shared states that one device or more took */
    private readonly shared = new Set<string>();
    private readonly deviceIds = new Set<string>();

    constructor(objects: Record<string, ioBroker.Object>, options: DetectDevicesOptions) {
        this.objects = objects;
        this.options = options;
        this.lang = options.lang || 'en';
        this.keys = options.sortedKeys || Object.keys(objects).sort();

        const rooms = this.readEnums('enum.rooms');
        const functions = this.readEnums('enum.functions');
        this.rooms = rooms.list;
        this.roomsOf = rooms.membersOf;
        this.functions = functions.list;
        this.functionsOf = functions.membersOf;

        this.candidates = this.collectCandidates();
    }

    private readEnums(prefix: string): { list: CatalogEnum[]; membersOf: Map<string, string[]> } {
        const list: CatalogEnum[] = [];
        const membersOf = new Map<string, string[]>();
        const ids = new Set<string>();

        for (const id of getObjectsBelowId(this.keys, prefix)) {
            const obj = this.objects[id];
            if (obj?.type !== 'enum') {
                continue;
            }
            ids.add(id);
            const common = obj.common;
            list.push({
                id,
                name: getText(common.name, this.lang) || id.substring(prefix.length + 1),
                ...(typeof common.icon === 'string' && common.icon ? { icon: common.icon } : {}),
                ...(common.color ? { color: common.color } : {}),
            });
            for (const member of common.members || []) {
                const enums = membersOf.get(member);
                if (!enums) {
                    membersOf.set(member, [id]);
                } else if (!enums.includes(id)) {
                    enums.push(id);
                }
            }
        }

        // a room in a room: the floor is a room too, e.g. `enum.rooms.upstairs.bath`
        for (const item of list) {
            const parent = getParentId(item.id);
            if (ids.has(parent)) {
                item.parent = parent;
            }
        }

        list.sort((a, b) => a.name.localeCompare(b.name));

        return { list, membersOf };
    }

    private collectCandidates(): string[] {
        const candidates = new Set<string>();

        for (const membersOf of [this.roomsOf, this.functionsOf]) {
            for (const member of membersOf.keys()) {
                if (this.objects[member]) {
                    candidates.add(member);
                }
            }
        }

        // aliases and linked devices are devices that the user made, in a room or not
        for (const prefix of [ALIAS, LINKED_DEVICES]) {
            for (const id of getObjectsBelowId(this.keys, prefix.substring(0, prefix.length - 1))) {
                const type = this.objects[id]?.type;
                if (type === 'device' || type === 'channel') {
                    candidates.add(id);
                }
            }
        }

        // type-detector finds one device of a kind per call: the other dimmers of a device with four come from its
        // channels, which are asked after the device. A folder or a whole instance in a room gives its devices too.
        for (const id of [...candidates]) {
            const type = this.objects[id]?.type;
            if (type === 'device' || type === 'folder' || type === 'meta') {
                for (const childId of getObjectsBelowId(this.keys, id)) {
                    const childType = this.objects[childId]?.type;
                    if (childType === 'channel' || childType === 'device') {
                        candidates.add(childId);
                    }
                }
            }
        }

        if (this.options.candidates === 'all') {
            const withStates = new Set<string>();
            for (const id of this.keys) {
                if (this.objects[id]?.type === 'state') {
                    withStates.add(getParentId(id));
                }
            }
            for (const id of this.keys) {
                const type = this.objects[id]?.type;
                if (type === 'channel' || type === 'device' || type === 'folder') {
                    if (withStates.has(id)) {
                        candidates.add(id);
                    }
                } else if (type === 'state') {
                    const parentType = this.objects[getParentId(id)]?.type;
                    if (parentType !== 'channel' && parentType !== 'device') {
                        candidates.add(id);
                    }
                }
            }
        }

        // sorted, so a device comes before its channels and a channel before its states: the bigger one wins
        return [...candidates].sort();
    }

    private enumsOf(membersOf: Map<string, string[]>, ids: string[]): string[] {
        const result: string[] = [];
        for (const id of ids) {
            for (const enumId of membersOf.get(id) || []) {
                if (!result.includes(enumId)) {
                    result.push(enumId);
                }
            }
        }
        return result;
    }

    /** Rooms or functions of the main state or an object above it, else of any of the states */
    private placesOf(membersOf: Map<string, string[]>, mainStateId: string, stateIds: string[]): string[] {
        const places = this.enumsOf(membersOf, [mainStateId, ...parentsOf(mainStateId)]);
        return places.length ? places : this.enumsOf(membersOf, stateIds);
    }

    private isExpert(id: string): boolean {
        if (this.objects[id]?.common?.expert) {
            return true;
        }
        return parentsOf(id).some(parentId => !!this.objects[parentId]?.common?.expert);
    }

    /** The channel, device or folder of the main state, if the device has more than this one state */
    private deviceIdOf(mainStateId: string, count: number): string {
        let id = mainStateId;
        if (count > 1 || mainStateId.startsWith(ALIAS) || mainStateId.startsWith(LINKED_DEVICES)) {
            const parentId = getParentId(mainStateId);
            const type = this.objects[parentId]?.type;
            if (parentId !== mainStateId && (type === 'channel' || type === 'device' || type === 'folder')) {
                id = parentId;
            }
        }
        // two single devices in one folder: each keeps its state as ID
        return this.deviceIds.has(id) ? mainStateId : id;
    }

    private nameOf(id: string, mainStateId: string): string {
        let name = getText(this.objects[id]?.common?.name, this.lang);
        if (!name && id === mainStateId) {
            // a state without a name: the name of its channel
            const parentId = getParentId(id);
            const type = this.objects[parentId]?.type;
            if (type === 'channel' || type === 'device') {
                name = getText(this.objects[parentId].common?.name, this.lang);
            }
        } else if (!name && this.objects[id]?.type === 'channel') {
            // a channel without a name: the name of its device
            const parentId = getParentId(id);
            if (this.objects[parentId]?.type === 'device') {
                name = getText(this.objects[parentId].common?.name, this.lang);
            }
        }
        return name || id.split('.').pop() || id;
    }

    /** The icon of the device, else of the channel or device above it */
    private iconOf(id: string): string | undefined {
        const own = this.objects[id]?.common?.icon;
        if (typeof own === 'string' && own) {
            return own;
        }
        if (this.objects[id]?.type === 'device') {
            return undefined;
        }
        const parent = this.objects[getParentId(id)];
        const icon = parent?.common?.icon;
        return (parent?.type === 'channel' || parent?.type === 'device') && typeof icon === 'string' && icon
            ? icon
            : undefined;
    }

    /** Ask type-detector about one candidate */
    public detect(index: number): void {
        const candidate = this.candidates[index];
        const options: DetectOptions = {
            objects: this.objects,
            id: candidate,
            _keysOptional: this.keys,
            _keysOptionalSorted: true,
            ignoreIndicators: this.options.ignoreIndicators || ['UNREACH_STICKY', 'STICKY_UNREACH'],
            excludedTypes: [...(this.options.excludedTypes || [Types.info])],
            ...(this.options.allowedTypes ? { allowedTypes: this.options.allowedTypes } : {}),
        };
        const controls = this.detector.detect(options);
        if (!controls) {
            return;
        }

        for (const control of controls) {
            removeForeignAliasStates(control, this.objects);
            removeDuplicateStateIds(control);

            const mainStateId = (
                control.states.find(state => state.id && isMandatory(state)) || control.states.find(state => state.id)
            )?.id;
            // A state belongs to one device: the one that took it first, which is the bigger one. Indicators like
            // UNREACH or LOWBAT, and RSSI, tell about the whole hardware, so all its channels share them.
            if (
                !mainStateId ||
                this.claimed.has(mainStateId) ||
                control.states.some(state => state.id && isMandatory(state) && this.claimed.has(state.id))
            ) {
                continue;
            }
            for (const state of control.states) {
                if (state.id && !isShared(state) && this.claimed.has(state.id)) {
                    state.id = '';
                }
            }
            const found = control.states.filter(state => state.id);
            found.forEach(state => {
                if (isShared(state)) {
                    this.shared.add(state.id);
                } else {
                    this.claimed.add(state.id);
                }
            });

            const states: Record<string, string> = {};
            const expert: string[] = [];
            for (const state of found) {
                if (states[state.name] === undefined) {
                    states[state.name] = state.id;
                    if (this.isExpert(state.id)) {
                        expert.push(state.name);
                    }
                }
            }

            const id = this.deviceIdOf(mainStateId, found.length);
            this.deviceIds.add(id);
            const stateIds = found.map(state => state.id);
            const icon = this.iconOf(id);
            const color = this.objects[id]?.common?.color;

            this.devices.push({
                id,
                type: control.type,
                name: this.nameOf(id, mainStateId),
                ...(icon ? { icon } : {}),
                ...(color ? { color } : {}),
                mainStateId,
                rooms: this.placesOf(this.roomsOf, mainStateId, stateIds),
                functions: this.placesOf(this.functionsOf, mainStateId, stateIds),
                states,
                expert,
                control,
            });
        }
    }

    public finish(): DeviceCatalog {
        // an alias stands for the device it points to: only the alias is listed
        const targets = new Set<string>();
        for (const device of this.devices) {
            if (device.id.startsWith(ALIAS)) {
                for (const stateId of Object.values(device.states)) {
                    for (const target of aliasTargets(this.objects[stateId]?.common as ioBroker.StateCommon)) {
                        targets.add(target);
                    }
                }
            }
        }
        const byMainState = new Map(this.devices.map(device => [device.mainStateId, device]));
        const devices = this.devices.filter(device => device.id.startsWith(ALIAS) || !targets.has(device.mainStateId));
        // an alias outside of rooms and functions takes the ones of the device it points to
        for (const device of devices) {
            if (!device.id.startsWith(ALIAS) || (device.rooms.length && device.functions.length)) {
                continue;
            }
            for (const targetId of aliasTargets(this.objects[device.mainStateId]?.common as ioBroker.StateCommon)) {
                const target = byMainState.get(targetId);
                if (!device.rooms.length) {
                    device.rooms = target ? [...target.rooms] : this.placesOf(this.roomsOf, targetId, [targetId]);
                }
                if (!device.functions.length) {
                    device.functions = target
                        ? [...target.functions]
                        : this.placesOf(this.functionsOf, targetId, [targetId]);
                }
            }
        }
        devices.sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));

        // the states of rooms and functions that no device took, so that nothing gets lost
        const other: CatalogOther[] = [];
        const seen = new Set<string>();
        for (const membersOf of [this.roomsOf, this.functionsOf]) {
            for (const member of membersOf.keys()) {
                const obj = this.objects[member];
                if (!obj) {
                    continue;
                }
                const stateIds =
                    obj.type === 'state'
                        ? [member]
                        : getObjectsBelowId(this.keys, member).filter(id => this.objects[id]?.type === 'state');
                for (const id of stateIds) {
                    if (seen.has(id) || this.claimed.has(id) || this.shared.has(id) || targets.has(id)) {
                        continue;
                    }
                    seen.add(id);
                    const places = [id, ...parentsOf(id)];
                    other.push({
                        id,
                        name: this.nameOf(id, id),
                        rooms: this.enumsOf(this.roomsOf, places),
                        functions: this.enumsOf(this.functionsOf, places),
                        ...(this.isExpert(id) ? { expert: true as const } : {}),
                    });
                }
            }
        }
        other.sort((a, b) => a.id.localeCompare(b.id));

        return { rooms: this.rooms, functions: this.functions, devices, other };
    }
}

/**
 * Find the devices of an installation with type-detector, and the rooms and functions they are in.
 *
 * Every state belongs to one device at most. A device that an alias stands for is left out, the alias is listed.
 * States in a room or function that no device took come as `other`. States with `common.expert` stay in, and are
 * named in `expert` of their device: hiding them is for the one who shows the catalog.
 *
 * @param objects all objects, or at least the states, channels, devices, folders and enums
 * @param options which objects to ask, the language and the kinds of devices
 */
export function detectDevices(
    objects: Record<string, ioBroker.Object>,
    options: DetectDevicesOptions = {},
): DeviceCatalog {
    const builder = new CatalogBuilder(objects, options);
    for (let i = 0; i < builder.candidates.length; i++) {
        builder.detect(i);
    }
    return builder.finish();
}

/**
 * Like `detectDevices`, but gives the thread back after every few candidates, so a page stays responsive.
 *
 * @param objects all objects, or at least the states, channels, devices, folders and enums
 * @param options as `detectDevices`, and the size of a chunk, the progress and a signal to stop
 */
export async function detectDevicesAsync(
    objects: Record<string, ioBroker.Object>,
    options: DetectDevicesAsyncOptions = {},
): Promise<DeviceCatalog> {
    const { chunk = 10, onProgress, signal } = options;
    if (signal?.aborted) {
        throw abortError();
    }
    const builder = new CatalogBuilder(objects, options);
    const total = builder.candidates.length;
    for (let i = 0; i < total; i++) {
        builder.detect(i);
        if (i % chunk === chunk - 1) {
            onProgress?.(i + 1, total);
            await new Promise<void>(resolve => setTimeout(resolve, 0));
            if (signal?.aborted) {
                throw abortError();
            }
        }
    }
    onProgress?.(total, total);
    return builder.finish();
}
