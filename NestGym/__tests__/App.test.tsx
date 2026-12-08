/**
 * @format
 */

import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import App from '../App';

jest.mock('@react-native-async-storage/async-storage', () => ({
  createAsyncStorage: () => ({
    getItem: async () => null,
    setItem: async () => {},
    removeItem: async () => {},
  }),
}));

// native payment SDK has no JS implementation under Jest
jest.mock('react-native-cashfree-pg-sdk', () => ({
  CFPaymentGatewayService: {},
}));
jest.mock('cashfree-pg-api-contract', () => ({}));

jest.mock('react-native-print', () => ({ print: jest.fn() }));

// lucide ships ESM-only (.mjs); icons are irrelevant to a smoke test.
jest.mock('react-native-image-picker', () => ({
  launchCamera: jest.fn(),
  launchImageLibrary: jest.fn(),
}));
jest.mock(
  'lucide-react-native',
  () =>
    new Proxy({}, { get: (_t, k) => (k === '__esModule' ? true : () => null) }),
);

test('renders correctly (splash first)', async () => {
  let tree!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    tree = ReactTestRenderer.create(<App />);
  });
  // stop the splash animation timers so Jest can exit cleanly
  await ReactTestRenderer.act(async () => {
    tree.unmount();
  });
});
