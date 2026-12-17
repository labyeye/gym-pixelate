import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { launchCamera } from 'react-native-image-picker';
import { LogIn, LogOut, MapPin, ScanFace } from 'lucide-react-native';
import { gym } from '../api/gym';
import { C, S } from '../theme';
import { Btn, Pill, RCard, notify } from './ui';
import { getPreciseLocation } from '../utils/location';

/** Today's status + Check in / Check out. Location is read once per punch; the server checks the geofence and selfie. */
export default function PunchCard({
  data,
  onDone,
}: {
  data: any;
  onDone: () => void;
}) {
  const [busy, setBusy] = useState<'in' | 'out' | ''>('');
  const row = data?.today;
  const rules = data?.geo || {};

  const punch = async (kind: 'in' | 'out') => {
    setBusy(kind);
    try {
      const fd = new FormData();
      if (rules.enabled) {
        const c = await getPreciseLocation();
        fd.append('lat', String(c.latitude));
        fd.append('lng', String(c.longitude));
        fd.append('accuracy', String(c.accuracy));
      }
      if (rules.requireFace) {
        const r = await launchCamera({
          mediaType: 'photo',
          cameraType: 'front',
          quality: 0.7,
          maxWidth: 1024,
          maxHeight: 1024,
        });
        const a = r.assets?.[0];
        if (!a?.uri) return;
        fd.append('photo', {
          uri: a.uri,
          name: a.fileName || 'selfie.jpg',
          type: a.type || 'image/jpeg',
        } as any);
      }
      await (kind === 'in'
        ? gym.staffSelf.checkIn(fd)
        : gym.staffSelf.checkOut(fd));
      notify.success(kind === 'in' ? 'Checked in' : 'Checked out');
      onDone();
    } catch (e: any) {
      notify.error(
        kind === 'in' ? 'Check-in failed' : 'Check-out failed',
        e.message,
      );
    } finally {
      setBusy('');
    }
  };

  return (
    <>
      <RCard style={S.card}>
        <View style={S.rowBetween}>
          <Text style={S.h3}>Today</Text>
          {!!row?.status && <Pill value={row.status} />}
        </View>
        <Text style={[S.body, { marginTop: 8 }]}>
          {row?.checkIn
            ? `In at ${row.checkIn}${row.checkOut ? ` · out at ${row.checkOut}` : ''}`
            : 'Not checked in yet'}
        </Text>
        <View style={{ flexDirection: 'row', gap: 12, marginTop: 10 }}>
          {rules.enabled && (
            <View style={{ flexDirection: 'row', gap: 4, alignItems: 'center' }}>
              <MapPin size={14} color={C.primary} />
              <Text style={S.small}>Inside gym area</Text>
            </View>
          )}
          {rules.requireFace && (
            <View style={{ flexDirection: 'row', gap: 4, alignItems: 'center' }}>
              <ScanFace size={14} color={C.primary} />
              <Text style={S.small}>Selfie check</Text>
            </View>
          )}
        </View>
      </RCard>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ flex: 1 }}>
          <Btn
            label="Check in"
            icon={<LogIn size={16} color="#fff" />}
            busy={busy === 'in'}
            disabled={!!row?.checkIn || !!busy || row?.status?.endsWith?.('leave')}
            onPress={() => punch('in')}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Btn
            light
            label="Check out"
            icon={<LogOut size={16} color={C.black} />}
            busy={busy === 'out'}
            disabled={!row?.checkIn || !!row?.checkOut || !!busy}
            onPress={() => punch('out')}
          />
        </View>
      </View>
      {!!busy && rules.enabled && (
        <Text style={[S.small, { marginTop: 10 }]}>Reading your location…</Text>
      )}
    </>
  );
}
