const { ChannelDetector, detectDevices, detectDevicesAsync, Types } = require('../build/index');

function expect(condition, message) {
    if (!condition) {
        throw new Error(message);
    }
}

function equal(actual, expected, message) {
    const a = JSON.stringify(actual);
    const e = JSON.stringify(expected);
    expect(a === e, `${message}: expected ${e} but found ${a}`);
}

/** A fresh copy of a file in this folder, as the detection must not see what another test changed */
function load(...files) {
    const objects = {};
    for (const file of files) {
        Object.assign(objects, JSON.parse(JSON.stringify(require(`./${file}`))));
    }
    Object.keys(objects).forEach(id => (objects[id]._id = id));
    return objects;
}

function addEnum(objects, id, members, name) {
    objects[id] = {
        _id: id,
        type: 'enum',
        common: { name: name || id.split('.').pop(), members },
        native: {},
    };
}

function deviceOf(catalog, id) {
    const device = catalog.devices.find(item => item.id === id);
    expect(!!device, `Expected device ${id}, found ${catalog.devices.map(item => item.id).join(', ')}`);
    return device;
}

const THERMOSTAT = 'hm-rpc.1.JEQ0XXXXXX';
const DIMMER = 'hm-rpc.1.00123456789077';

describe('detectDevices', () => {
    it('Must find a thermostat over several channels and take its room from the device', () => {
        const objects = load('hm-thermostat.json');
        addEnum(objects, 'enum.rooms.living', [THERMOSTAT], { en: 'Living room', de: 'Wohnzimmer' });
        addEnum(objects, 'enum.functions.heating', [`${THERMOSTAT}.2`], { en: 'Heating', de: 'Heizung' });

        const catalog = detectDevices(objects, { lang: 'de' });

        equal(catalog.rooms, [{ id: 'enum.rooms.living', name: 'Wohnzimmer' }], 'rooms');
        equal(catalog.functions, [{ id: 'enum.functions.heating', name: 'Heizung' }], 'functions');
        expect(catalog.devices.length === 1, `Expected one device, found ${catalog.devices.length}`);

        const device = deviceOf(catalog, `${THERMOSTAT}.2`);
        expect(device.type === Types.thermostat, `Expected a thermostat, found ${device.type}`);
        expect(device.name === 'Heizung SZ', `Unexpected name ${device.name}`);
        expect(device.mainStateId === `${THERMOSTAT}.2.SETPOINT`, `Unexpected main state ${device.mainStateId}`);
        equal(device.rooms, ['enum.rooms.living'], 'rooms of the device');
        equal(device.functions, ['enum.functions.heating'], 'functions of the device');
        equal(
            device.states,
            {
                SET: `${THERMOSTAT}.2.SETPOINT`,
                ACTUAL: `${THERMOSTAT}.1.TEMPERATURE`,
                HUMIDITY: `${THERMOSTAT}.1.HUMIDITY`,
                POWER: `${THERMOSTAT}.2.STATE`,
                UNREACH: `${THERMOSTAT}.0.UNREACH`,
                LOWBAT: `${THERMOSTAT}.0.LOWBAT`,
                RSSI: `${THERMOSTAT}.0.RSSI_PEER`,
            },
            'states',
        );
        equal(device.expert, [], 'expert states');

        // what no device took stays reachable, in the room of the device
        const pending = catalog.other.find(item => item.id === `${THERMOSTAT}.0.CONFIG_PENDING`);
        expect(!!pending, 'CONFIG_PENDING must be in other');
        equal(pending.rooms, ['enum.rooms.living'], 'rooms of CONFIG_PENDING');
        const taken = Object.values(device.states);
        expect(!catalog.other.some(item => taken.includes(item.id)), 'A state of a device must not be in other');
    });

    it('Must find every dimmer of a device with several channels, and let them share UNREACH', () => {
        const objects = load('hm-rpc.dimmer.json');
        addEnum(objects, 'enum.rooms.living', [DIMMER]);

        const catalog = detectDevices(objects);

        for (const channel of [2, 3, 4]) {
            const device = deviceOf(catalog, `${DIMMER}.${channel}`);
            expect(device.type === Types.dimmer, `Expected a dimmer on channel ${channel}, found ${device.type}`);
            expect(device.states.SET === `${DIMMER}.${channel}.LEVEL`, `Unexpected SET ${device.states.SET}`);
            expect(device.states.UNREACH === `${DIMMER}.0.UNREACH`, `Channel ${channel} lost its UNREACH`);
            equal(device.rooms, ['enum.rooms.living'], `rooms of channel ${channel}`);
        }

        // apart from the shared ones, a state belongs to one device
        const owners = new Map();
        for (const device of catalog.devices) {
            for (const state of device.control.states) {
                if (!state.id || state.indicator || state.notSingle) {
                    continue;
                }
                expect(!owners.has(state.id), `${state.id} is in ${owners.get(state.id)} and in ${device.id}`);
                owners.set(state.id, device.id);
            }
        }
        const ids = catalog.devices.map(device => device.id);
        expect(new Set(ids).size === ids.length, `Device IDs must be unique: ${ids.join(', ')}`);
    });

    it('Must take UNREACH and not the STICKY_UNREACH of Homematic, which sorts before it', () => {
        const objects = load('hm-rpc.dimmer.json');
        const sticky = JSON.parse(JSON.stringify(objects[`${DIMMER}.0.UNREACH`]));
        sticky._id = `${DIMMER}.0.STICKY_UNREACH`;
        sticky.common.name = 'Dimmaktor WZ Sofa:0.STICKY_UNREACH';
        objects[sticky._id] = sticky;
        addEnum(objects, 'enum.rooms.living', [DIMMER]);

        const catalog = detectDevices(objects);

        const device = deviceOf(catalog, `${DIMMER}.2`);
        expect(device.states.UNREACH === `${DIMMER}.0.UNREACH`, `Unexpected UNREACH ${device.states.UNREACH}`);
        expect(
            !catalog.devices.some(item => Object.values(item.states).includes(sticky._id)),
            'STICKY_UNREACH must not be a state of a device',
        );
    });

    it('Must list an alias instead of the device it points to, with the room of that device', () => {
        const objects = load('light.json');
        objects['javascript.0.boolean'] = {
            _id: 'javascript.0.boolean',
            type: 'state',
            common: { name: 'Lamp', role: 'switch.light', type: 'boolean', read: true, write: true },
            native: {},
        };
        addEnum(objects, 'enum.rooms.bedroom', ['javascript.0.boolean']);

        const catalog = detectDevices(objects);

        equal(
            catalog.devices.map(device => device.id),
            ['alias.0.Schlafzimmer.Licht'],
            'Only the alias must be listed',
        );
        const alias = catalog.devices[0];
        expect(alias.type === Types.light, `Expected a light, found ${alias.type}`);
        expect(alias.name === 'Licht', `Unexpected name ${alias.name}`);
        equal(alias.rooms, ['enum.rooms.bedroom'], 'The alias takes the room of its target');
        expect(!catalog.other.some(item => item.id === 'javascript.0.boolean'), 'The target must not be in other');
    });

    it('Must name the states that are only for experts', () => {
        const objects = load('hm-thermostat.json');
        addEnum(objects, 'enum.rooms.living', [THERMOSTAT]);
        objects[`${THERMOSTAT}.1.HUMIDITY`].common.expert = true;
        // an expert channel hides everything in it
        objects[`${THERMOSTAT}.0`].common.expert = true;

        const catalog = detectDevices(objects);

        const device = deviceOf(catalog, `${THERMOSTAT}.2`);
        equal(device.expert.sort(), ['HUMIDITY', 'LOWBAT', 'RSSI', 'UNREACH'], 'expert states');
        const pending = catalog.other.find(item => item.id === `${THERMOSTAT}.0.CONFIG_PENDING`);
        expect(pending?.expert === true, 'CONFIG_PENDING is in an expert channel');
        const adjusting = catalog.other.find(item => item.id === `${THERMOSTAT}.2.ADJUSTING_DATA`);
        expect(adjusting && !adjusting.expert, 'ADJUSTING_DATA is not for experts');
    });

    it('Must know the room that a room lies in', () => {
        const objects = load('hm-thermostat.json');
        addEnum(objects, 'enum.rooms.upstairs', []);
        addEnum(objects, 'enum.rooms.upstairs.bath', [THERMOSTAT]);

        const catalog = detectDevices(objects);

        const bath = catalog.rooms.find(room => room.id === 'enum.rooms.upstairs.bath');
        expect(bath?.parent === 'enum.rooms.upstairs', `Unexpected parent ${bath?.parent}`);
        expect(!catalog.rooms.find(room => room.id === 'enum.rooms.upstairs').parent, 'upstairs has no parent');
        equal(deviceOf(catalog, `${THERMOSTAT}.2`).rooms, ['enum.rooms.upstairs.bath'], 'rooms of the device');
    });

    it('Must ask only the members of enums, unless all objects are wanted', () => {
        const objects = load('hm-thermostat.json');

        expect(detectDevices(objects).devices.length === 0, 'Without enums nothing must be found');

        const catalog = detectDevices(objects, { candidates: 'all' });
        const device = deviceOf(catalog, `${THERMOSTAT}.2`);
        expect(device.type === Types.thermostat, `Expected a thermostat, found ${device.type}`);
        equal(device.rooms, [], 'rooms of the device');
    });

    it('Must give the same result asynchronously, tell the progress and stop on abort', async () => {
        const objects = load('hm-rpc.dimmer.json');
        addEnum(objects, 'enum.rooms.living', [DIMMER]);

        const progress = [];
        const catalog = await detectDevicesAsync(objects, {
            chunk: 1,
            onProgress: (done, total) => progress.push([done, total]),
        });
        const expected = detectDevices(objects);
        equal(
            catalog.devices.map(device => device.id),
            expected.devices.map(device => device.id),
            'devices',
        );
        expect(progress.length > 1, 'Expected the progress more than once');
        const [done, total] = progress[progress.length - 1];
        expect(done === total && total > 0, `The last progress must be complete: ${done}/${total}`);

        const controller = new AbortController();
        let error;
        try {
            await detectDevicesAsync(objects, {
                chunk: 1,
                signal: controller.signal,
                onProgress: () => controller.abort(),
            });
        } catch (e) {
            error = e;
        }
        expect(error?.name === 'AbortError', `Expected an AbortError, found ${error}`);
    });
});

describe('ChannelDetector enums', () => {
    it('Must see a function enum that was added after the first detection', () => {
        const objects = {
            'javascript.0.lamp': {
                _id: 'javascript.0.lamp',
                type: 'state',
                common: { name: 'Lamp', role: 'switch', type: 'boolean', read: true, write: true },
                native: {},
            },
        };
        const detector = new ChannelDetector();
        const before = detector.detect({ objects, id: 'javascript.0.lamp' });
        expect(before[0].type === Types.socket, `Expected a socket, found ${before[0].type}`);

        addEnum(objects, 'enum.functions.light', ['javascript.0.lamp'], { en: 'Light', de: 'Licht' });
        const after = detector.detect({ objects, id: 'javascript.0.lamp', ignoreCache: true });
        expect(after[0].type === Types.light, `Expected a light, found ${after[0].type}`);
    });
});
