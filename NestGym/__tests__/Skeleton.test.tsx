import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import Skeleton from '../src/components/Skeleton';

test('every variant renders one labelled placeholder and unmounts cleanly', async () => {
  for (const variant of ['list', 'form', 'dashboard'] as const) {
    let r: any;
    await act(async () => {
      r = TestRenderer.create(<Skeleton variant={variant} rows={2} />);
    });
    expect(r.root.findAllByProps({ accessibilityLabel: 'Loading' }).length).toBeGreaterThan(0);
    await act(async () => r.unmount());
  }
});
