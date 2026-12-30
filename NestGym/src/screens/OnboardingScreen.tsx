import React, { useState } from 'react';
import { Image, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ChevronRight } from 'lucide-react-native';
import { authAPI } from '../api/api';
import { useAuth } from '../contexts/AuthContext';
import { C, S } from '../theme';
import { PhoneInput } from '../components/PhoneInput';
import { Btn, Input, brut, notify, ToastHost } from '../components/ui';
import FadeInUp from '../components/motion/FadeInUp';

const logoLong = require('../assets/logo_long.png');

// First login of a new gym owner: gym details, then straight into the app. Signup and plans live on the web.
export default function OnboardingScreen() {
  const { user, logout, completeOnboarding } = useAuth();
  const [form, setForm] = useState({
    name: '',
    email: user?.email || '',
    phone: user?.phone || '',
    address: '',
    gst: '',
    pan: '',
  });
  const [saving, setSaving] = useState(false);
  const set = (k: keyof typeof form) => (v: string) =>
    setForm(f => ({ ...f, [k]: v }));

  const saveDetails = async () => {
    try {
      setSaving(true);
      await authAPI.onboarding(form);
      const r = await completeOnboarding();
      if (!r.success) throw new Error(r.error || 'Could not finish setup');
    } catch (e: any) {
      notify.error('Could not save', e.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: '#F0F6FF' }}
      edges={['top', 'bottom']}
    >
      <View
        style={[
          S.rowBetween,
          {
            paddingHorizontal: 16,
            paddingVertical: 8,
            backgroundColor: C.white,
            borderBottomWidth: 2,
            borderBottomColor: C.black,
          },
        ]}
      >
        <Image
          source={logoLong}
          style={{ width: 130, height: 40 }}
          resizeMode="contain"
        />
        <TouchableOpacity onPress={logout} hitSlop={10}>
          <Text style={[S.label, { color: C.primary }]}>Logout</Text>
        </TouchableOpacity>
      </View>
      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
        keyboardShouldPersistTaps="handled"
      >
        <FadeInUp key="gym" distance={18}>
          <Text style={[S.h1, { textAlign: 'center' }]}>Set up your gym</Text>
          <Text style={[S.small, { textAlign: 'center', marginBottom: 16 }]}>
            Your business details. These appear on member invoices.
          </Text>
          <View style={brut({ backgroundColor: C.white, padding: 16 })}>
            <Input
              label="Gym name"
              required
              value={form.name}
              onChangeText={set('name')}
              placeholder="Iron Paradise Fitness"
            />
            <Input
              label="Gym email"
              keyboardType="email-address"
              autoCapitalize="none"
              value={form.email}
              onChangeText={set('email')}
              placeholder="gym@example.com"
            />
            <PhoneInput
              label="Phone"
              required
              value={form.phone}
              onChange={set('phone')}
            />
            <Input
              label="Address"
              multiline
              value={form.address}
              onChangeText={set('address')}
              placeholder="Street, area, city"
            />
            <Input
              label="GST number"
              autoCapitalize="characters"
              maxLength={15}
              value={form.gst}
              onChangeText={v => set('gst')(v.toUpperCase())}
              placeholder="27AABCT1234A1Z5"
            />
            <Input
              label="PAN number"
              autoCapitalize="characters"
              maxLength={10}
              value={form.pan}
              onChangeText={v => set('pan')(v.toUpperCase())}
              placeholder="AAAAA0000A"
            />
            <Btn
              label="Finish setup"
              busy={saving}
              disabled={form.name.trim().length < 2 || !form.phone}
              onPress={saveDetails}
              icon={<ChevronRight size={16} color="#fff" />}
            />
          </View>
        </FadeInUp>
      </ScrollView>
      <ToastHost />
    </SafeAreaView>
  );
}
