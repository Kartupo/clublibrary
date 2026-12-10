// Runs once, before Jest starts its workers (package.json "jest.globalSetup").
//
// Dates are shown in the device's time zone, so the tests run as a device in Istanbul (UTC+3)
// on every machine. The zone has to be set here: Jest gives each test file a copy of
// process.env, so setting TZ in jest.setup.ts would not change the zone of the process.
module.exports = async () => {
  process.env.TZ = 'Europe/Istanbul';
};
