/* eslint-env mocha */
// Unit test for PowerwallAccessory lightbulb setters — the lightbulb only
// visualizes the battery, so user changes in the Home app must be reverted
// (issue #21).
const assert = require('assert');

const { PowerwallAccessory } = require('../dist/accessories/powerwall.js');

const ChargingState = {
  NOT_CHARGING: 0,
  CHARGING: 1,
  NOT_CHARGEABLE: 2,
};

function makeService(updates) {
  const svc = {
    setCharacteristic() { return svc; },
    getCharacteristic() {
      const chr = {
        onGet() { return chr; },
        onSet() { return chr; },
      };
      return chr;
    },
    updateCharacteristic(name, value) {
      updates.push({ name, value });
      return svc;
    },
  };
  return svc;
}

function buildAccessory() {
  // Distinct service identities so the accessory's getService can hand back a
  // stable Lightbulb service whose updateCharacteristic calls we can inspect.
  const Service = { AccessoryInformation: {}, Battery: {}, Lightbulb: {} };
  const lightbulbUpdates = [];
  const lightbulbService = makeService(lightbulbUpdates);
  const otherUpdates = [];

  const platform = {
    Service,
    Characteristic: {
      Manufacturer: 'Manufacturer',
      Model: 'Model',
      SerialNumber: 'SerialNumber',
      Name: 'Name',
      BatteryLevel: 'BatteryLevel',
      ChargingState,
      StatusLowBattery: { BATTERY_LEVEL_NORMAL: 0, BATTERY_LEVEL_LOW: 1 },
      On: 'On',
      Brightness: 'Brightness',
    },
    httpClient: {
      async getMetersAggregates() {
        return { battery: { instant_power: 0 } };
      },
      async getSystemStatus() {
        return { percentage: 73 };
      },
    },
    log: { debug() {}, error() {} },
    config: {},
  };

  const accessory = {
    UUID: 'test-uuid',
    displayName: 'Powerwall',
    getService(type) {
      return type === Service.Lightbulb ? lightbulbService : makeService(otherUpdates);
    },
    addService() { return makeService(otherUpdates); },
  };

  const pw = new PowerwallAccessory(platform, accessory);
  pw.destroy();
  return { pw, lightbulbUpdates };
}

describe('PowerwallAccessory lightbulb is read-only (issue #21)', function () {
  it('reverts On back to true when the user turns it off', async function () {
    const { pw, lightbulbUpdates } = buildAccessory();
    await pw.setLightbulbOn(false);
    await new Promise((resolve) => setTimeout(resolve, 150));
    assert.deepStrictEqual(
      lightbulbUpdates.filter((u) => u.name === 'On').slice(-1)[0],
      { name: 'On', value: true },
    );
  });

  it('does not schedule a revert when On is set to true', async function () {
    const { pw, lightbulbUpdates } = buildAccessory();
    await pw.setLightbulbOn(true);
    await new Promise((resolve) => setTimeout(resolve, 150));
    assert.strictEqual(lightbulbUpdates.filter((u) => u.name === 'On').length, 0);
  });

  it('reverts Brightness back to the current battery level', async function () {
    const { pw, lightbulbUpdates } = buildAccessory();
    // Seed the cached battery level the setter reverts to.
    await pw.getBatteryLevel();
    await pw.setLightbulbBrightness(10);
    await new Promise((resolve) => setTimeout(resolve, 150));
    assert.deepStrictEqual(
      lightbulbUpdates.filter((u) => u.name === 'Brightness').slice(-1)[0],
      { name: 'Brightness', value: 73 },
    );
  });
});
