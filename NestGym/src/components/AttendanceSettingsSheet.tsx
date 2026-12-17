import React, { useEffect, useState } from 'react';
import { Text } from 'react-native';
import { launchCamera } from 'react-native-image-picker';
import { LocateFixed, ScanFace } from 'lucide-react-native';
import { gym } from '../api/gym';
import { S } from '../theme';
import { Btn, CheckField, Input, Pair, Select, Sheet, notify } from './ui';
import { getPreciseLocation } from '../utils/location';
import { TimeField } from './DateField';

/** Per-person attendance rules: work days, shift, geofence (checked only at punch time) and face enrolment. */
export default function AttendanceSettingsSheet({
  person,
  onClose,
  onSaved,
}: {
  person: any | null;
  onClose: () => void;
  onSaved?: () => void;
}) {
  const [f, setF] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [enrolled, setEnrolled] = useState(false);

  useEffect(() => {
    if (!person) return;
    const p = person.attendanceProfile || {};
    const g = p.geofence || {};
    setEnrolled(!!person.faceEnrolled);
    setF({
      workDaysPerWeek: String(p.workDaysPerWeek || 6),
      shiftStart: p.shiftStart || '',
      shiftEnd: p.shiftEnd || '',
      biometricId: person.biometricId || '',
      geoOn: !!g.enabled,
      mode: g.mode === 'any' ? 'any' : 'specific',
      lat: g.lat != null ? String(g.lat) : '',
      lng: g.lng != null ? String(g.lng) : '',
      radius: String(g.radiusMeters || 200),
    });
  }, [person]);
  if (!person || !f) return null;
  const set = (k: string) => (v: any) => setF((x: any) => ({ ...x, [k]: v }));

  const here = async () => {
    try {
      const c = await getPreciseLocation();
      setF((x: any) => ({
        ...x,
        lat: c.latitude.toFixed(6),
        lng: c.longitude.toFixed(6),
      }));
    } catch (e: any) {
      notify.error('Location', e.message);
    }
  };
  const enroll = async () => {
    const r = await launchCamera({
      mediaType: 'photo',
      cameraType: 'front',
      quality: 0.7,
      maxWidth: 1024,
      maxHeight: 1024,
    });
    const a = r.assets?.[0];
    if (!a?.uri) return;
    try {
      setBusy(true);
      const fd = new FormData();
      fd.append('id', person._id);
      fd.append('photo', {
        uri: a.uri,
        name: a.fileName || 'face.jpg',
        type: a.type || 'image/jpeg',
      } as any);
      await gym.attendance.enrollStaff(fd);
      setEnrolled(true);
      notify.success('Face enrolled');
    } catch (e: any) {
      notify.error('Face not enrolled', e.message);
    } finally {
      setBusy(false);
    }
  };
  const save = async () => {
    try {
      setBusy(true);
      await gym.attendance.saveProfile(person._id, {
        biometricId: f.biometricId,
        attendanceProfile: {
          workDaysPerWeek: Number(f.workDaysPerWeek),
          workScheduleType: 'standard',
          shiftStart: f.shiftStart,
          shiftEnd: f.shiftEnd,
          geofence: {
            enabled: f.geoOn,
            mode: f.mode,
            lat: f.lat,
            lng: f.lng,
            radiusMeters: f.radius,
          },
        },
      });
      notify.success('Attendance settings saved');
      onSaved?.();
      onClose();
    } catch (e: any) {
      notify.error('Save failed', e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      visible
      title="Attendance settings"
      subtitle={person.name}
      onClose={onClose}
      footer={
        <>
          <Btn light label="Cancel" onPress={onClose} />
          <Btn label="Save" busy={busy} onPress={save} />
        </>
      }
    >
      <Select
        label="Work days per week"
        options={['5', '6', '7']}
        value={f.workDaysPerWeek}
        onChange={set('workDaysPerWeek')}
      />
      <Pair>
        <TimeField
          label="Shift start"
          value={f.shiftStart}
          onChange={set('shiftStart')}
        />
        <TimeField
          label="Shift end"
          value={f.shiftEnd}
          onChange={set('shiftEnd')}
        />
      </Pair>
      <Input
        label="Biometric ID"
        hint="Number shown on the fingerprint / face device"
        keyboardType="number-pad"
        value={f.biometricId}
        onChangeText={set('biometricId')}
      />
      <Btn
        light
        label={enrolled ? 'Re-enroll face' : 'Enroll face'}
        icon={<ScanFace size={16} color="#000" />}
        busy={busy}
        onPress={enroll}
      />
      <Text style={[S.small, { marginTop: 4, marginBottom: 14 }]}>
        {enrolled
          ? 'Face enrolled. Used for selfie check-in and the face kiosk.'
          : 'Take a clear front-facing photo.'}
      </Text>
      <CheckField
        label="Geofenced attendance"
        hint="Check-in works only near the gym. Location is read once when punching, never tracked."
        value={f.geoOn}
        onChange={set('geoOn')}
      />
      {f.geoOn && (
        <>
          <Select
            label="Where can they punch"
            options={[
              { value: 'specific', label: 'Inside the gym area' },
              { value: 'any', label: 'Any location' },
            ]}
            value={f.mode}
            onChange={set('mode')}
          />
          {f.mode === 'specific' && (
            <>
              <Pair>
                <Input
                  label="Latitude"
                  required
                  keyboardType="numbers-and-punctuation"
                  value={f.lat}
                  onChangeText={set('lat')}
                />
                <Input
                  label="Longitude"
                  required
                  keyboardType="numbers-and-punctuation"
                  value={f.lng}
                  onChangeText={set('lng')}
                />
              </Pair>
              <Btn
                light
                label="Use my current location"
                icon={<LocateFixed size={16} color="#000" />}
                onPress={here}
              />
              <Input
                label="Radius (metres)"
                keyboardType="number-pad"
                value={f.radius}
                onChangeText={set('radius')}
              />
            </>
          )}
        </>
      )}
    </Sheet>
  );
}
