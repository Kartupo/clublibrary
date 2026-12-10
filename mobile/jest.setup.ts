// Runs before every test file (package.json "jest.setupFiles").
//
// src/api/client.ts reads these two values once, when it is first imported. Pinning them keeps
// the tests on the live-API code paths (with a mocked fetch) on every machine: never the mock
// mode a developer may switch on in their shell, and never a real server, because the
// ".invalid" top-level domain can never resolve (RFC 2606).
process.env.EXPO_PUBLIC_USE_MOCK = 'false';
process.env.EXPO_PUBLIC_API_URL = 'https://api.clublibrary.invalid/api';
