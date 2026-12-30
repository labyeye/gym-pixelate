import React from 'react';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { NavigationRouteContext } from '@react-navigation/native';
import { useFetch } from '../src/hooks/useFetch';
import { Empty, LoadErrorBanner, MiniStat } from '../src/components/ui';

jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useFocusEffect: () => {},
}));
jest.mock(
  'lucide-react-native',
  () =>
    new Proxy({}, { get: (_t, k) => (k === '__esModule' ? true : () => null) }),
);

const run = async (fn: () => Promise<any>) => {
  let load!: () => Promise<void>;
  const Probe = () => {
    load = useFetch(fn, []).reload;
    return (
      <>
        <LoadErrorBanner />
        <MiniStat label="Dues" value="₹0" />
        <Empty text="No dues" />
      </>
    );
  };
  let tree!: ReactTestRenderer.ReactTestRenderer;
  await act(async () => {
    tree = ReactTestRenderer.create(
      <NavigationRouteContext.Provider value={{ key: 'r1', name: 'x' } as any}>
        <Probe />
      </NavigationRouteContext.Provider>,
    );
  });
  const out = () => JSON.stringify(tree.toJSON());
  return {
    out,
    reload: () => act(async () => load()),
    end: () => act(async () => tree.unmount()),
  };
};

test('a failed load is not shown as empty or zero, and clears after a good retry', async () => {
  let fail = true;
  const t = await run(async () => {
    if (fail) throw new Error('Cannot reach the server');
    return { data: [] };
  });
  expect(t.out()).toContain('Cannot reach the server');
  expect(t.out()).not.toContain('No dues');
  expect(t.out()).not.toContain('₹0');
  fail = false;
  await t.reload();
  expect(t.out()).toContain('No dues');
  expect(t.out()).toContain('₹0');
  expect(t.out()).not.toContain('Cannot reach the server');
  await t.end();
});

test('no permission (403) does not raise the banner', async () => {
  const t = await run(async () => {
    throw Object.assign(new Error('Not allowed'), { status: 403 });
  });
  expect(t.out()).not.toContain('Not allowed');
  await t.end();
});
