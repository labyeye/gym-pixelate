import React from 'react';
import { RefreshControl, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import {
  CalendarCheck,
  CalendarOff,
  CheckCircle2,
  Clock,
  FolderOpen,
  IndianRupee,
  TrendingUp,
  User,
  Users,
} from 'lucide-react-native';
import { gym } from '../../api/gym';
import { useAuth } from '../../contexts/AuthContext';
import { useFetch } from '../../hooks/useFetch';
import { C, S } from '../../theme';
import { fmtDate, inr, titleCase } from '../../utils/format';
import { Btn, Empty, Loader, Panel, Pill, RCard, Row, Screen } from '../../components/ui';
import AppHeader from '../../components/common/AppHeader';
import PunchCard from '../../components/PunchCard';
import {
  ListRow,
  MenuList,
  MiniHero,
  MoneyCards,
  OverviewCard,
  SectionLabel,
} from '../../components/EssKit';

const TITLES: Record<string, string> = {
  profile: 'My profile',
  attendance: 'My attendance',
  leaves: 'My leaves',
  salary: 'My salary',
  clients: 'My clients',
  documents: 'My documents',
};

/**
 * Trainer / receptionist / accountant home, laid out like the owner dashboard (header, overview card, two cards,
 * list panels). Opened as "MySection" with { section } it shows one of their own pages with a back arrow.
 */
export default function MyProfileScreen() {
  const nav = useNavigation<any>();
  const section: string | undefined = (useRoute<any>().params || {}).section;
  const { user } = useAuth();
  const q = useFetch(() => gym.staffSelf.profile(), []);
  const on = !!q.data?.data?.attendanceOn;
  const me = useFetch(() => gym.staffSelf.me(), [], on);
  const leaves = useFetch(() => gym.staffSelf.leaves(), [], on);
  const allow = useFetch(() => gym.staffSelf.allowance(), [], on);
  const d = q.data?.data;
  const p = d?.profile;

  if (!d)
    return (
      <Screen title={section ? TITLES[section] : 'Dashboard'} refreshing={q.loading} onRefresh={q.reload}>
        {q.error ? <Text style={S.body}>{q.error}</Text> : <Loader />}
      </Screen>
    );

  const reload = () => {
    q.reload();
    if (on) {
      me.reload();
      leaves.reload();
      allow.reload();
    }
  };
  const open = (s: string) => () => nav.navigate('MySection', { section: s });
  const bal: any = allow.data?.data?.balance || {};
  const leaveLeft = Object.values(bal).reduce((n: number, v: any) => n + (Number(v?.left) || 0), 0);
  const pendingLeaves = (leaves.data?.data || []).filter((l: any) => l.status === 'pending').length;
  const today = me.data?.data?.today;
  const shift = p.shift.start ? `${p.shift.start} – ${p.shift.end}` : p.trainer?.shift ? titleCase(p.trainer.shift) : 'General';
  const sm = d.summary;

  if (section)
    return (
      <Screen title={TITLES[section] || 'Me'} refreshing={q.loading} onRefresh={reload}>
        {section === 'profile' && (
          <>
            <MiniHero
              avatar={p.avatar}
              name={p.name}
              sub={`${titleCase(p.role)}${p.branch ? ` · ${p.branch}` : ''}`}
              pill={p.employeeId || p.status}
            />
            <Panel title="Personal">
              <Row k="Email" v={p.email} />
              <Row k="Phone" v={p.phone || '—'} />
              {!!p.gender && <Row k="Gender" v={titleCase(p.gender)} />}
              {!!p.dob && <Row k="Date of birth" v={fmtDate(p.dob)} />}
              {!!p.bloodGroup && <Row k="Blood group" v={p.bloodGroup} />}
              {!!p.address && <Row k="Address" v={p.address} />}
              {!!p.emergencyContact?.name && (
                <Row k="Emergency contact" v={`${p.emergencyContact.name} ${p.emergencyContact.phone || ''}`} />
              )}
            </Panel>
            <Panel title="Work">
              <Row k="Role" v={titleCase(p.role)} />
              {!!p.branch && <Row k="Branch" v={p.branch} />}
              <Row k="Joined" v={fmtDate(p.joinedOn)} />
              <Row k="Shift" v={shift} />
              {!!p.trainer?.specializations?.length && (
                <Row k="Specialisations" v={p.trainer.specializations.join(', ')} />
              )}
              {!!p.trainer?.certifications?.length && (
                <Row k="Certifications" v={p.trainer.certifications.join(', ')} />
              )}
              {!!p.trainer?.experienceYears && <Row k="Experience" v={`${p.trainer.experienceYears} years`} />}
            </Panel>
            <Btn light label="Password & security" onPress={() => nav.navigate('Security')} />
          </>
        )}

        {section === 'attendance' && (
          <>
            {me.data?.data && (
              <PunchCard
                data={me.data.data}
                onDone={() => {
                  me.reload();
                  q.reload();
                }}
              />
            )}
            <View style={{ height: 14 }} />
            <Panel title="This month">
              <Row k="Present / Late" v={`${sm.present} / ${sm.late}`} />
              <Row k="Half days" v={sm.halfDays} />
              <Row k="Leave" v={sm.leave} />
              <Row k="Absent" v={sm.absent} color={sm.absent ? C.danger : undefined} />
              <Row k="Hours worked" v={sm.hours} />
            </Panel>
            {d.records
              .slice()
              .reverse()
              .map((r: any) => (
                <View
                  key={r.date}
                  style={[S.rowBetween, { paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: '#E5E7EB' }]}
                >
                  <View>
                    <Text style={S.h3}>{fmtDate(r.date)}</Text>
                    <Text style={S.small}>
                      {r.checkIn || '—'} → {r.checkOut || '—'}
                    </Text>
                  </View>
                  <Pill value={r.status} />
                </View>
              ))}
          </>
        )}

        {section === 'leaves' && (
          <>
            <Panel title="Balance this year">
              {Object.keys(bal).length === 0 ? (
                <Text style={S.small}>No leave allowance set</Text>
              ) : (
                Object.entries(bal).map(([k, v]: any) => (
                  <Row key={k} k={titleCase(k)} v={`${v.left} of ${v.total} left`} />
                ))
              )}
            </Panel>
            {(leaves.data?.data || []).length === 0 ? (
              <Empty text="No leave requests yet. Apply from the web app." />
            ) : (
              (leaves.data?.data || []).map((l: any) => (
                <RCard key={l._id} style={S.card}>
                  <View style={S.rowBetween}>
                    <Text style={S.h3}>
                      {fmtDate(l.startDate)} – {fmtDate(l.endDate)}
                    </Text>
                    <Pill value={l.status} />
                  </View>
                  <Text style={S.small}>
                    {titleCase(l.leaveType)}
                    {l.reason ? ` · ${l.reason}` : ''}
                  </Text>
                </RCard>
              ))
            )}
          </>
        )}

        {section === 'salary' && (
          <Panel title={`Salary · ${d.month}`}>
            {!d.salary ? (
              <Text style={S.small}>Salary details appear once payroll is switched on for your gym.</Text>
            ) : (
              <>
                <Row k="Monthly salary" v={inr(d.salary.monthlySalary)} />
                <Row k="Payable days" v={`${d.salary.payableDays} of ${d.salary.daysInMonth}`} />
                <Row k="Base pay" v={inr(d.salary.basePay)} />
                {d.salary.commission > 0 && (
                  <Row k={`PT commission (${d.salary.ptSessions})`} v={inr(d.salary.commission)} />
                )}
                <Row k="Total" v={inr(d.salary.total)} bold />
                <Text style={[S.small, { marginTop: 8 }]}>Salary slip PDF is on the web app.</Text>
              </>
            )}
          </Panel>
        )}

        {section === 'clients' &&
          ((d.clients || []).length === 0 ? (
            <Empty text="No clients assigned to you yet." />
          ) : (
            <Panel title={`${d.clients.length} assigned to you`}>
              <View style={{ gap: 8 }}>
                {d.clients.map((c: any) => (
                  <ListRow
                    key={c._id}
                    left={c.name}
                    right={c.phone || c.memberCode}
                    onPress={() => nav.navigate('MemberProfile', { id: c._id })}
                  />
                ))}
              </View>
            </Panel>
          ))}

        {section === 'documents' &&
          ((d.documents || []).length === 0 ? (
            <Empty text="No documents filed under your name." />
          ) : (
            <Panel title="Filed by the gym">
              <View style={{ gap: 8 }}>
                {d.documents.map((x: any) => (
                  <ListRow key={x._id} left={x.title} right={`${titleCase(x.category)} · ${fmtDate(x.createdAt)}`} />
                ))}
              </View>
            </Panel>
          ))}
      </Screen>
    );

  const overview = on
    ? [
        { label: 'Present', title: 'Days present', sub: 'this month', value: sm.present + sm.late + sm.halfDays, icon: CheckCircle2, color: C.success, onPress: open('attendance') },
        { label: 'Absent', title: 'Days absent', sub: 'this month', value: sm.absent, icon: CalendarOff, color: C.danger, onPress: open('attendance') },
        { label: 'Late', title: 'Late check-ins', sub: 'this month', value: sm.late, icon: Clock, color: C.warning, onPress: open('attendance') },
        { label: 'Leave left', title: 'Leave balance', sub: pendingLeaves ? `${pendingLeaves} request(s) pending` : 'days this year', value: leaveLeft, icon: CalendarCheck, color: '#7C3AED', onPress: open('leaves') },
        ...(p.trainer ? [{ label: 'Clients', title: 'My clients', sub: 'assigned to you', value: d.clients?.length || 0, icon: Users, color: C.primary, onPress: open('clients') }] : []),
      ]
    : [
        ...(p.trainer ? [{ label: 'Clients', title: 'My clients', sub: 'assigned to you', value: d.clients?.length || 0, icon: Users, color: C.primary, onPress: open('clients') }] : []),
        { label: 'Documents', title: 'My documents', sub: 'filed by the gym', value: d.documents?.length || 0, icon: FolderOpen, color: C.secondary, onPress: open('documents') },
      ];
  const notices = d.announcements || [];
  const recent = on ? d.records.slice(-5).reverse() : [];

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top']}>
      <AppHeader
        name={user?.name || p.name}
        avatar={p.avatar || user?.avatar}
        title="Dashboard"
        unread={notices.length}
        onMenu={() => nav.navigate('More')}
        onSearch={() => nav.navigate('More')}
        onBell={() => nav.navigate('Announcements')}
        onAvatar={open('profile')}
      />
      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
        refreshControl={<RefreshControl refreshing={q.loading} onRefresh={reload} tintColor={C.primary} />}
        showsVerticalScrollIndicator={false}
      >
        <SectionLabel>Overview</SectionLabel>
        <OverviewCard items={overview} />
        <MoneyCards
          items={[
            {
              label: on ? 'Today' : 'Shift',
              value: on ? (today?.checkIn ? `In ${today.checkIn}` : 'Not in') : shift,
              color: on && !today?.checkIn ? C.danger : C.primary,
              onPress: on ? open('attendance') : undefined,
            },
            {
              label: 'This month',
              value: d.salary ? inr(d.salary.total) : '—',
              color: C.success,
              onPress: open('salary'),
            },
          ]}
        />

        {notices.length > 0 && (
          <Panel title="Announcements">
            <View style={{ gap: 8 }}>
              {notices.slice(0, 3).map((a: any) => (
                <ListRow
                  key={a._id}
                  left={`${a.pinned ? '📌 ' : ''}${a.title}`}
                  right={fmtDate(a.publishAt || a.createdAt)}
                />
              ))}
            </View>
          </Panel>
        )}

        {on && (
          <Panel
            title="Recent attendance"
            right={
              <Text style={[S.label, { color: C.primary }]} onPress={open('attendance')}>
                All
              </Text>
            }
          >
            {recent.length === 0 ? (
              <Empty text="No attendance yet this month" />
            ) : (
              <View style={{ gap: 8 }}>
                {recent.map((r: any) => (
                  <ListRow
                    key={r.date}
                    left={fmtDate(r.date)}
                    right={`${titleCase(r.status)}${r.checkIn ? ` · ${r.checkIn}–${r.checkOut || '…'}` : ''}`}
                    color={r.status === 'absent' ? C.danger : r.status === 'late' ? '#C2410C' : C.black}
                  />
                ))}
              </View>
            )}
          </Panel>
        )}

        <View style={{ height: 12 }} />
        <MenuList
          groups={[
            {
              label: 'My account',
              items: [
                { title: 'My profile', icon: User, onPress: open('profile') },
                ...(on ? [{ title: 'Attendance', icon: Clock, onPress: open('attendance') }] : []),
                ...(on ? [{ title: 'Leaves', icon: CalendarCheck, onPress: open('leaves') }] : []),
                { title: 'Salary', icon: IndianRupee, onPress: open('salary') },
                ...(p.trainer ? [{ title: 'My clients', icon: TrendingUp, onPress: open('clients') }] : []),
                { title: 'Documents', icon: FolderOpen, onPress: open('documents') },
              ],
            },
          ]}
        />
      </ScrollView>
    </SafeAreaView>
  );
}
