/* eslint-env mocha */
// Unit test for PowerwallAccessory lightbulb onSet handlers — the lightbulb is
// a read-only visualization of the battery, so user changes must be reset
// back to the correct value (issue #21).
const assert = require('assert');

const { PowerwallAccessory } = require('../dist/accessories/powerwall.js');

function makeService(updates) {
  const svc = {
    setCharacteristic() { return svc; },
    getCharacteristic() {
      const char = { onGet() { return char; }, onSet() { return char; } };
      return char;
    },
    updateCharacteristic(name, value) {
      updates.push({ name, value });
      return svc;
    },
  };
  return svc;
}

function buildAccessory() {
  const updates = [];
  const platform = {
    Service: { AccessoryInformation: {}, Battery: {}, Lightbulb: {} },
    Characteristic: {
      Manufacturer: 'Manufacturer',
      Model: 'Model',
      SerialNumber: 'SerialNumber',
      Name: 'Name',
      BatteryLevel: 'BatteryLevel',
      ChargingState: { NOT_CHARGING: 0, CHARGING: 1, NOT_CHARGEABLE: 2 },
      StatusLowBattery: { BATTERY_LEVEL_NORMAL: 0, BATTERY_LEVEL_LOW: 1 },
      On: 'On',
      Brightness: 'Brightness',
    },
    httpClient: {
      async getMetersAggregates() { return { battery: { instant_power: 0 } }; },
      async getSystemStatus() { return { percentage: 73 }; },
    },
    log: { debug() {}, error() {} },
    config: {},
  };

  const accessory = {
    UUID: 'test-uuid',
    displayName: 'Powerwall',
    getService() { return makeService(updates); },
    addService() { return makeService(updates); },
  };

  const pw = new PowerwallAccessory(platform, accessory);
  // Stop the polling timer started in the constructor so mocha can exit.
  pw.destroy();
  return { pw, updates };
}

// The handlers reset the value via setTimeout, so wait for it to fire.
function waitForReset() {
  return new Promise((resolve) => setTimeout(resolve, 150));
}

describe('PowerwallAccessory lightbulb is read-only (issue #21)', function () {
  it('resets On back to true after a user tries to turn it off', async function () {
    const { pw, updates } = buildAccessory();
    updates.length = 0;
    await pw.setLightbulbOn(false);
    await waitForReset();
    const onUpdates = updates.filter((u) => u.name === 'On');
    assert.ok(onUpdates.length > 0, 'expected the On characteristic to be reset');
    assert.strictEqual(onUpdates[onUpdates.length - 1].value, true);
  });

  it('resets Brightness back to the battery level after a user change', async function () {
    const { pw, updates } = buildAccessory();
    // Prime the cached battery level so the reset has a known target.
    await pw.getBatteryLevel();
    updates.length = 0;
    await pw.setLightbulbBrightness(10);
    await waitForReset();
    const brightnessUpdates = updates.filter((u) => u.name === 'Brightness');
    assert.ok(brightnessUpdates.length > 0, 'expected the Brightness characteristic to be reset');
    assert.strictEqual(brightnessUpdates[brightnessUpdates.length - 1].value, 73);
  });
});
