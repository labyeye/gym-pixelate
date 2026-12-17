import React from 'react';
import { Text } from 'react-native';
import { gym } from '../../api/gym';
import { useFetch } from '../../hooks/useFetch';
import { S } from '../../theme';
import { Loader, RCard, Screen } from '../../components/ui';
import PunchCard from '../../components/PunchCard';

/** Staff self check-in / check-out (also available as a tab on My Profile). */
export default function MyAttendanceScreen() {
  const me = useFetch(() => gym.staffSelf.me(), []);
  return (
    <Screen title="My Attendance" refreshing={me.loading} onRefresh={me.reload}>
      {me.loading && !me.data ? (
        <Loader />
      ) : me.error ? (
        <RCard style={S.card}>
          <Text style={S.body}>{me.error}</Text>
        </RCard>
      ) : (
        <PunchCard data={me.data?.data} onDone={me.reload} />
      )}
    </Screen>
  );
}
