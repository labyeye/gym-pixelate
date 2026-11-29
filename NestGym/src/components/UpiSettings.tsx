import React from 'react';
import { Text } from 'react-native';
import { S } from '../theme';
import { CheckField, Input, Panel } from './ui';

// Member online payments: just the gym's UPI ID (same as web UpiSettings). Staff mark invoices paid.
export default function UpiSettings({
  profile,
  set,
}: {
  profile: any;
  set: (key: string) => (v: any) => void;
}) {
  return (
    <Panel title="Member online payments (UPI)">
      <Text style={[S.small, { marginBottom: 10 }]}>
        Members pay dues to your UPI ID from GPay, PhonePe, Paytm. No gateway or
        KYC needed. Mark the invoice paid once the money reaches you.
      </Text>
      <CheckField
        hint="Accept UPI payments"
        value={!!profile.onlinePaymentsEnabled}
        onChange={set('onlinePaymentsEnabled')}
      />
      <Input
        label="UPI ID"
        autoCapitalize="none"
        placeholder="gymname@okaxis"
        value={profile.upiId ?? ''}
        onChangeText={(v: string) => set('upiId')(v.trim())}
      />
      <Input
        label="Name shown to members"
        placeholder={profile.companyName || 'Gym name'}
        value={profile.upiName ?? ''}
        onChangeText={set('upiName')}
      />
    </Panel>
  );
}
