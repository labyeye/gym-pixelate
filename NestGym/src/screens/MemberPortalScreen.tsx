// Member-facing app (role "member"): same data as the web MemberPortal, laid out like the owner app
// (bottom tab bar with the raised centre button, AppHeader home, More menu, pages with a back arrow).
import React, { createContext, useContext, useState } from 'react';
import {
  Image,
  Linking,
  RefreshControl,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import {
  Apple,
  BadgeCheck,
  CalendarDays,
  LogOut,
  Megaphone,
  Plus,
  Scale,
  TrendingUp,
  User,
} from 'lucide-react-native';
import AppHeader from '../components/common/AppHeader';
import CustomTabBar from '../components/common/CustomTabBar';
import {
  Banner,
  ListRow,
  MenuList,
  MiniHero,
  MoneyCards,
  OverviewCard,
  SectionLabel,
} from '../components/EssKit';
import { authAPI, request } from '../api/api';
import { launchImageLibrary } from 'react-native-image-picker';
import { gym } from '../api/gym';
import { useAuth } from '../contexts/AuthContext';
import { useFetch } from '../hooks/useFetch';
import { C, FONT, S } from '../theme';
import {
  daysFromNow,
  fmtDate,
  fmtDateTime,
  inr,
  titleCase,
} from '../utils/format';
import {
  Btn,
  Empty,
  Input,
  Loader,
  Panel,
  Pill,
  Row,
  Screen,
  Sheet,
  brut,
  notify,
  RCard,
} from '../components/ui';
import { showAlert } from '../components/AppAlert';

const get = gym.portal.get;
const post = gym.portal.post;
const PStack = createNativeStackNavigator();
const PTab = createBottomTabNavigator();
// everything the member screens share: loaded once here, read with usePortal()
const PortalCtx = createContext<any>(null);
const usePortal = () => useContext(PortalCtx);

export default function MemberPortalScreen() {
  const { logout } = useAuth();
  const [log, setLog] = useState<any>(null);

  const ov = useFetch(() => get('/overview'), []);
  const o = ov.data?.data;
  const mods = o?.modules || {};
  const inv = useFetch(() => get('/invoices'), []);
  const plans = useFetch(() => get('/plans'), []);
  const ann = useFetch(() => get('/announcements'), []);
  const chg = useFetch(() => get('/membership/change-options'), []);
  const ren = useFetch(() => get('/membership/renew-options'), []);
  const ses = useFetch(() => get('/classes/sessions?days=7'), [], !!mods.classes);
  const mine = useFetch(() => get('/classes/mine'), [], !!mods.classes);
  const refresh = () =>
    [ov, inv, plans, ann, chg, ren, ...(mods.classes ? [ses, mine] : [])].forEach(f => f.reload());

  const confirmLogout = () =>
    showAlert('Sign out?', undefined, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign out', style: 'destructive', onPress: logout },
    ]);

  const book = async (s: any) => {
    try {
      const r = await post('/classes/book', {
        classId: s.classId,
        sessionDate: s.sessionDate,
      });
      notify.success(r.waitlisted ? 'Added to waitlist' : 'Booked!', s.name);
      refresh();
    } catch (e: any) {
      notify.error('Could not book', e.message);
    }
  };
  const cancel = async (id: string) => {
    try {
      await post(`/classes/bookings/${id}/cancel`);
      notify.success('Booking cancelled');
      refresh();
    } catch (e: any) {
      notify.error('Failed', e.message);
    }
  };

  const [paying, setPaying] = useState('');
  // step 2 after paying: the member sends the UPI screenshot (UTR is read off it); the gym verifies it
  const [utrFor, setUtrFor] = useState<{
    id: string;
    amount: number;
    utr: string;
    shot: { uri: string; name: string; type: string } | null;
  } | null>(null);
  const [savingUtr, setSavingUtr] = useState(false);
  const pickShot = async () => {
    const r = await launchImageLibrary({ mediaType: 'photo', selectionLimit: 1 });
    const a = r.assets?.[0];
    if (r.didCancel || !a?.uri) return;
    setUtrFor(u =>
      u
        ? {
            ...u,
            shot: {
              uri: a.uri!,
              name: a.fileName || `upi-${Date.now()}.jpg`,
              type: a.type || 'image/jpeg',
            },
          }
        : u,
    );
  };
  const submitUtr = async () => {
    if (!utrFor?.shot) return;
    try {
      setSavingUtr(true);
      const fd = new FormData();
      fd.append('file', utrFor.shot as any);
      fd.append('amount', String(utrFor.amount));
      const utr = utrFor.utr.replace(/\s/g, '');
      if (utr) fd.append('utr', utr);
      await request(`/portal/invoices/${utrFor.id}/claim`, {
        method: 'POST',
        body: fd,
      });
      setUtrFor(null);
      notify.success(
        'Sent for verification',
        'The gym checks it against their UPI statement. Your receipt comes on WhatsApp once verified.',
      );
      refresh();
    } catch (e: any) {
      notify.error('Could not send', e?.message);
    } finally {
      setSavingUtr(false);
    }
  };
  // UPI straight to the gym: opens GPay / PhonePe / Paytm with the amount filled in
  const payOnline = async (invoice: any) => {
    try {
      setPaying(invoice._id);
      const d = (await get(`/invoices/${invoice._id}/pay`)).data;
      // online (Cashfree) runs on the gym's pay page in the browser; marked paid automatically
      if (d.payUrl) {
        await Linking.openURL(d.payUrl);
        return;
      }
      try {
        await Linking.openURL(d.upiUri);
      } catch {
        notify.error('No UPI app found', `Pay to UPI ID ${d.upiId} instead.`);
        return;
      }
      setUtrFor({ id: invoice._id, amount: d.amount, utr: '', shot: null }); // step 2 when back from the UPI app
    } catch (e: any) {
      notify.error('Could not start payment', e?.message || 'Please try again.');
    } finally {
      setPaying('');
    }
  };

  const [changing, setChanging] = useState('');
  // renew / change bill the member; `toBills` opens the Bills tab afterwards
  const planAction = (
    opt: any,
    kind: 'renew' | 'change',
    toBills: () => void,
  ) =>
    showAlert(
      kind === 'renew' ? `Renew with ${opt.name}?` : `Switch to ${opt.name}?`,
      kind === 'renew'
        ? `You will be billed ${inr(opt.total)} and the plan starts today.`
        : `You pay ${inr(opt.payable)} more. What you already paid is credited.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: kind === 'renew' ? 'Renew' : 'Switch',
          onPress: async () => {
            try {
              setChanging(opt._id);
              await post(`/membership/${kind}`, { planId: opt._id });
              notify.success(
                kind === 'renew' ? 'Membership renewed' : 'Plan changed',
                `Pay ${inr(kind === 'renew' ? opt.total : opt.payable)} from the Bills tab to finish.`,
              );
              refresh();
              toBills();
            } catch (e: any) {
              notify.error(kind === 'renew' ? 'Could not renew' : 'Could not change plan', e.message);
            } finally {
              setChanging('');
            }
          },
        },
      ],
    );

  if (ov.loading && !o)
    return (
      <Screen title="NestGym">
        <Loader />
      </Screen>
    );
  if (ov.error || !o)
    return (
      <Screen title="NestGym">
        <Text style={[S.h3, { textAlign: 'center', marginBottom: 12 }]}>
          {ov.error || 'Could not load your profile'}
        </Text>
        <Btn label="Sign out" onPress={logout} />
      </Screen>
    );

  const m = o.access.membership;
  const ctx = {
    o,
    m,
    left: m ? daysFromNow(m.endDate) : null,
    mods,
    ptLeft: (o.pt || []).reduce(
      (n: number, p: any) =>
        n +
        p.totalSessions -
        p.sessions.filter((x: any) => ['completed', 'missed'].includes(x.status)).length,
      0,
    ),
    ov,
    inv,
    plans,
    ann,
    chg,
    ren,
    ses,
    mine,
    refresh,
    paying,
    payOnline,
    book,
    cancel,
    setLog,
    changing,
    planAction,
    confirmLogout,
  };

  return (
    <PortalCtx.Provider value={ctx}>
      <View style={{ flex: 1 }}>
        <PStack.Navigator screenOptions={{ headerShown: false }}>
          <PStack.Screen name="PortalTabs" component={PortalTabs} />
          <PStack.Screen name="PortalPage" component={PortalPage} />
        </PStack.Navigator>
      </View>

      <Sheet
        visible={!!utrFor}
        title="Send your payment screenshot"
        subtitle="Take a screenshot of the 'Payment successful' screen in your UPI app and add it here"
        onClose={() => setUtrFor(null)}
        footer={
          <>
            <Btn light label="Cancel" onPress={() => setUtrFor(null)} />
            <Btn
              label="I have paid"
              busy={savingUtr}
              disabled={
                !utrFor?.shot ||
                ![0, 12].includes((utrFor?.utr || '').replace(/\s/g, '').length)
              }
              onPress={submitUtr}
            />
          </>
        }
      >
        {utrFor?.shot ? (
          <TouchableOpacity onPress={pickShot} style={{ alignItems: 'center', marginBottom: 12 }}>
            <Image
              source={{ uri: utrFor.shot.uri }}
              style={{ width: 140, height: 240, borderWidth: 2, borderColor: C.black }}
              resizeMode="contain"
            />
            <Text style={[S.small, { marginTop: 4 }]}>Tap to change</Text>
          </TouchableOpacity>
        ) : (
          <View style={{ marginBottom: 12 }}>
            <Btn light label="Choose screenshot" onPress={pickShot} />
          </View>
        )}
        <Input
          label="UTR number (optional, read from the screenshot)"
          keyboardType="number-pad"
          maxLength={14}
          placeholder="e.g. 412345678901"
          value={utrFor?.utr || ''}
          onChangeText={v =>
            setUtrFor(u => (u ? { ...u, utr: v.replace(/[^\d ]/g, '') } : u))
          }
        />
      </Sheet>

      <Sheet
        visible={!!log}
        title="Log a check-in"
        onClose={() => setLog(null)}
        footer={
          <>
            <Btn light label="Cancel" onPress={() => setLog(null)} />
            <Btn
              label="Save"
              onPress={async () => {
                try {
                  await post('/measurements', {
                    weightKg: log.weightKg && Number(log.weightKg),
                    bodyFatPct: log.bodyFatPct && Number(log.bodyFatPct),
                    waistCm: log.waistCm && Number(log.waistCm),
                    notes: log.notes,
                  });
                  notify.success('Saved');
                  setLog(null);
                  refresh();
                } catch (e: any) {
                  notify.error('Could not save', e.message);
                }
              }}
            />
          </>
        }
      >
        <Input
          label="Weight (kg)"
          keyboardType="decimal-pad"
          value={log?.weightKg ?? ''}
          onChangeText={v => setLog({ ...log, weightKg: v })}
        />
        <Input
          label="Body fat (%)"
          keyboardType="decimal-pad"
          value={log?.bodyFatPct ?? ''}
          onChangeText={v => setLog({ ...log, bodyFatPct: v })}
        />
        <Input
          label="Waist (cm)"
          keyboardType="decimal-pad"
          value={log?.waistCm ?? ''}
          onChangeText={v => setLog({ ...log, waistCm: v })}
        />
        <Input
          label="Note"
          value={log?.notes ?? ''}
          onChangeText={v => setLog({ ...log, notes: v })}
        />
      </Sheet>
    </PortalCtx.Provider>
  );
}

/* ------------------------------------------------------------------ tabs */

// route names match the owner app so CustomTabBar gives the same icons and raises "Memberships" in the notch
function PortalTabs() {
  return (
    <PTab.Navigator
      tabBar={props => <CustomTabBar {...props} />}
      screenOptions={{ headerShown: false }}
    >
      <PTab.Screen name="Dashboard" component={HomeTab} options={{ tabBarLabel: 'Home' }} />
      <PTab.Screen name="Invoices" component={BillsTab} options={{ tabBarLabel: 'Bills' }} />
      <PTab.Screen name="Memberships" component={PlanTab} options={{ tabBarLabel: 'My plan' }} />
      <PTab.Screen name="Progress" component={ProgressTab} options={{ tabBarLabel: 'Progress' }} />
      <PTab.Screen name="More" component={MoreTab} options={{ tabBarLabel: 'More' }} />
    </PTab.Navigator>
  );
}

function HomeTab() {
  const nav = useNavigation<any>();
  const { o, m, left, mods, ptLeft, ann, ov, refresh } = usePortal();
  const page = (section: string) => nav.navigate('PortalPage', { section });
  const notices = ann.data?.data || [];
  const overview = [
    {
      label: left !== null && left < 0 ? 'Expired' : 'Days left',
      title: left !== null && left < 0 ? 'Membership expired' : 'Membership days left',
      sub: !m ? 'no active plan' : left < 0 ? 'days ago' : `till ${fmtDate(m.endDate)}`,
      value: m ? Math.abs(left) : 0,
      icon: BadgeCheck,
      color: o.access.allowed ? C.success : C.danger,
      onPress: () => nav.navigate('Memberships'),
    },
    ...(mods.memberAttendance
      ? [
          {
            label: 'Visits',
            title: 'Visits this month',
            sub: 'days you trained',
            value: o.report?.visitsThisMonth || 0,
            icon: CalendarDays,
            color: C.primary,
          },
        ]
      : []),
    ...(o.pt.length
      ? [
          {
            label: 'PT left',
            title: 'PT sessions left',
            sub: 'with your trainer',
            value: ptLeft,
            icon: TrendingUp,
            color: '#A855F7',
            onPress: () => nav.navigate('Memberships'),
          },
        ]
      : []),
    ...(o.report?.latestWeightKg
      ? [
          {
            label: 'Weight',
            title: 'Latest weight',
            sub: `kg · ${fmtDate(o.report.weighedOn)}`,
            value: o.report.latestWeightKg,
            icon: Scale,
            color: C.secondary,
            onPress: () => nav.navigate('Progress'),
          },
        ]
      : []),
  ];
  const warn = (o.access.warnings || [])[0];
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top']}>
      <AppHeader
        name={o.member.name}
        avatar={o.member.photo}
        title="Home"
        unread={notices.length}
        onMenu={() => nav.navigate('More')}
        onSearch={() => nav.navigate('More')}
        onBell={() => page('news')}
        onAvatar={() => page('profile')}
      />
      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
        refreshControl={<RefreshControl refreshing={ov.loading} onRefresh={refresh} tintColor={C.primary} />}
        showsVerticalScrollIndicator={false}
      >
        {o.due > 0 ? (
          <Banner tone="bad" text={`${inr(o.due)} due. Tap to pay →`} onPress={() => nav.navigate('Invoices')} />
        ) : !o.access.allowed ? (
          <Banner
            tone="bad"
            text={`${o.access.reason || 'No active membership'}. Renew →`}
            onPress={() => nav.navigate('Memberships')}
          />
        ) : warn ? (
          <Banner text={`${warn} →`} onPress={() => nav.navigate('Memberships')} />
        ) : null}

        <SectionLabel>Overview</SectionLabel>
        <OverviewCard items={overview} />
        <MoneyCards
          items={[
            {
              label: 'To pay',
              value: inr(o.due),
              color: o.due > 0 ? C.danger : C.success,
              onPress: () => nav.navigate('Invoices'),
            },
            {
              label: 'My plan',
              value: m?.planName || 'None',
              color: C.primary,
              onPress: () => nav.navigate('Memberships'),
            },
          ]}
        />

        <Panel
          title="Announcements"
          right={
            notices.length > 3 ? (
              <Text style={[S.label, { color: C.primary }]} onPress={() => page('news')}>
                All
              </Text>
            ) : undefined
          }
        >
          {notices.length === 0 ? (
            <Empty text="Nothing new from the gym" />
          ) : (
            <View style={{ gap: 8 }}>
              {notices.slice(0, 3).map((a: any) => (
                <ListRow
                  key={a._id}
                  left={`${a.pinned ? '📌 ' : ''}${a.title}`}
                  right={fmtDate(a.publishAt || a.createdAt)}
                  onPress={() => page('news')}
                />
              ))}
            </View>
          )}
        </Panel>

        <Panel title={o.gym.name || 'My gym'}>
          <View style={{ gap: 8 }}>
            {!!o.gym.timing && <ListRow left="Timing" right={o.gym.timing} />}
            {!!o.gym.phone && (
              <ListRow
                left="Call the desk"
                right={o.gym.phone}
                color={C.primary}
                onPress={() => Linking.openURL(`tel:${o.gym.phone}`)}
              />
            )}
            <ListRow left="Trainer" right={o.trainers[0]?.trainerId?.name || 'Not assigned'} />
            {!!o.locker && <ListRow left="Locker" right={`#${o.locker.number} · till ${fmtDate(o.locker.validTill)}`} />}
          </View>
        </Panel>
      </ScrollView>
    </SafeAreaView>
  );
}

function BillsTab() {
  const { o, inv, paying, payOnline, refresh } = usePortal();
  return (
    <Screen title="Bills" refreshing={inv.loading} onRefresh={refresh}>
      {inv.loading && !inv.data ? (
        <Loader />
      ) : (inv.data?.data || []).length === 0 ? (
        <Empty text="No bills yet" />
      ) : (
        inv.data.data.map((i: any) => (
          <RCard key={i._id} style={S.card}>
            <View style={S.rowBetween}>
              <Text style={S.h3}>{i.invoiceNumber}</Text>
              <Pill value={i.status} />
            </View>
            <Text style={S.small}>
              {fmtDate(i.issuedAt)} · {i.items?.[0]?.description}
            </Text>
            <Row k="Total" v={inr(i.totalAmount, 2)} />
            <Row k="Paid" v={inr(i.paidAmount, 2)} />
            {i.balance > 0 && <Row k="Due" v={inr(i.balance, 2)} bold color={C.danger} />}
            {['pending', 'partial'].includes(i.status) &&
              (i.paymentClaim?.status === 'submitted' ? (
                <Text style={[S.label, { marginTop: 6, color: '#FA731C' }]}>
                  Under verification
                  {i.paymentClaim.utr ? ` · UTR ${i.paymentClaim.utr}` : ''}
                </Text>
              ) : o.gym.onlinePayments ? (
                <View style={{ marginTop: 10 }}>
                  <Btn
                    color="#00A070"
                    label={
                      i.paymentClaim?.status === 'rejected'
                        ? 'Not received, pay again'
                        : `Pay ${inr(i.balance, 2)} by UPI`
                    }
                    busy={paying === i._id}
                    onPress={() => payOnline(i)}
                  />
                </View>
              ) : (
                <Text style={[S.label, { marginTop: 6 }]}>Pay at the front desk</Text>
              ))}
          </RCard>
        ))
      )}
    </Screen>
  );
}

function PlanTab() {
  const nav = useNavigation<any>();
  const { o, m, left, chg, ren, changing, planAction, ov, refresh } = usePortal();
  const toBills = () => nav.navigate('Invoices');
  return (
    <Screen title="My plan" refreshing={ov.loading} onRefresh={refresh}>
      <RCard
        style={brut({
          backgroundColor: o.access.allowed ? '#DCFCE7' : '#FEE2E2',
          padding: 14,
          marginBottom: 14,
        })}
      >
        <Text style={S.label}>Membership</Text>
        <Text style={S.h1}>{m?.planName || 'No active plan'}</Text>
        {m && (
          <Text style={S.body}>
            {fmtDate(m.startDate)} → {fmtDate(m.endDate)} ·{' '}
            {left < 0 ? `expired ${-left} days ago` : `${left} days left`}
          </Text>
        )}
        {!o.access.allowed && (
          <Text style={[S.body, { color: '#B91C1C', marginTop: 4 }]}>{o.access.reason}</Text>
        )}
        {(o.access.warnings || []).map((w: string) => (
          <Text key={w} style={[S.small, { color: '#C2410C' }]}>
            ⚠ {w}
          </Text>
        ))}
      </RCard>

      {ren.data?.data?.canRenew && (
        <Panel title="Renew your membership">
          <Text style={[S.small, { marginBottom: 8 }]}>
            {ren.data.data.lastPlan
              ? `Your ${ren.data.data.lastPlan} plan ended on ${fmtDate(ren.data.data.expiredOn)}. `
              : ''}
            Pick a plan to start again today.
          </Text>
          {ren.data.data.options.map((opt: any) => (
            <View key={opt._id} style={{ borderTopWidth: 1, borderTopColor: '#E5E7EB', paddingVertical: 8 }}>
              <Text style={S.h3}>
                {opt.name}
                {opt.last ? ' · your last plan' : ''}
              </Text>
              <Text style={S.small}>{opt.durationDays} days</Text>
              <View style={{ marginTop: 6 }}>
                <Btn
                  label={`Renew · ${inr(opt.total)}`}
                  busy={changing === opt._id}
                  onPress={() => planAction(opt, 'renew', toBills)}
                />
              </View>
            </View>
          ))}
        </Panel>
      )}
      {chg.data?.data?.canChange && (chg.data.data.options || []).length > 0 && (
        <Panel title="Change your plan">
          <Text style={[S.small, { marginBottom: 8 }]}>
            Within 24 hours of buying you can switch to a higher plan and pay only the difference (until{' '}
            {fmtDateTime(chg.data.data.windowEndsAt)}).
          </Text>
          {chg.data.data.options.map((opt: any) => (
            <View key={opt._id} style={{ borderTopWidth: 1, borderTopColor: '#E5E7EB', paddingVertical: 8 }}>
              <Text style={S.h3}>{opt.name}</Text>
              <Text style={S.small}>
                {opt.durationDays} days · {inr(opt.newTotal)} − {inr(opt.credit)} already paid
              </Text>
              <View style={{ marginTop: 6 }}>
                <Btn
                  label={`Pay ${inr(opt.payable)} more`}
                  busy={changing === opt._id}
                  onPress={() => planAction(opt, 'change', toBills)}
                />
              </View>
            </View>
          ))}
        </Panel>
      )}

      {o.trainers.length > 0 && (
        <Panel title="Your trainer">
          <View style={{ gap: 8 }}>
            {o.trainers.map((t: any) => (
              <ListRow
                key={t._id}
                left={t.trainerId?.name || 'Trainer'}
                right={t.trainerId?.phone}
                color={C.primary}
                onPress={t.trainerId?.phone ? () => Linking.openURL(`tel:${t.trainerId.phone}`) : undefined}
              />
            ))}
          </View>
        </Panel>
      )}
      {o.pt.length > 0 && (
        <Panel title="Personal training">
          <View style={{ gap: 8 }}>
            {o.pt.map((p: any) => {
              const used = p.sessions.filter((s: any) => ['completed', 'missed'].includes(s.status)).length;
              const next = p.sessions
                .filter((s: any) => s.status === 'scheduled')
                .sort((a: any, b: any) => +new Date(a.scheduledAt) - +new Date(b.scheduledAt))[0];
              return (
                <ListRow
                  key={p._id}
                  left={`${p.name} · ${used}/${p.totalSessions} used`}
                  right={next ? `next ${fmtDateTime(next.scheduledAt)}` : undefined}
                />
              );
            })}
          </View>
        </Panel>
      )}
    </Screen>
  );
}

function ProgressTab() {
  const { plans, setLog, refresh } = usePortal();
  const meas = plans.data?.data?.measurements || [];
  return (
    <Screen
      title="Progress"
      refreshing={plans.loading}
      onRefresh={refresh}
      right={
        <Btn
          small
          label="Log today"
          icon={<Plus size={14} color="#fff" />}
          onPress={() => setLog({ weightKg: '', bodyFatPct: '', waistCm: '', notes: '' })}
        />
      }
    >
      {plans.loading && !plans.data ? (
        <Loader />
      ) : meas.length === 0 ? (
        <Empty text="No check-ins yet. Log your weight to start tracking." />
      ) : (
        <Panel title="Body check-ins">
          <View style={{ gap: 8 }}>
            {meas.map((x: any) => (
              <ListRow
                key={x._id}
                left={fmtDate(x.measuredAt)}
                right={[x.weightKg && `${x.weightKg} kg`, x.bmi && `BMI ${x.bmi}`, x.bodyFatPct && `${x.bodyFatPct}% fat`]
                  .filter(Boolean)
                  .join(' · ')}
              />
            ))}
          </View>
        </Panel>
      )}
    </Screen>
  );
}

function MoreTab() {
  const nav = useNavigation<any>();
  const { o, mods, confirmLogout } = usePortal();
  const page = (section: string) => () => nav.navigate('PortalPage', { section });
  return (
    <Screen title="More">
      <MiniHero
        avatar={o.member.photo}
        name={o.member.name}
        sub={`${o.member.memberCode} · ${o.gym.name || 'Your gym'}`}
        pill="Member"
        right={
          <TouchableOpacity
            onPress={confirmLogout}
            accessibilityLabel="Sign out"
            style={{
              width: 38,
              height: 38,
              alignItems: 'center',
              justifyContent: 'center',
              borderWidth: 2,
              borderColor: '#000',
              borderRadius: 8,
              backgroundColor: '#fef2f2',
            }}
          >
            <LogOut size={18} color={C.danger} />
          </TouchableOpacity>
        }
      />
      <MenuList
        groups={[
          {
            label: 'My gym',
            items: [
              ...(mods.classes ? [{ title: 'Classes', icon: CalendarDays, onPress: page('classes') }] : []),
              ...(mods.workoutDiet ? [{ title: 'Workout & diet', icon: Apple, onPress: page('plans') }] : []),
              { title: 'Announcements', icon: Megaphone, onPress: page('news') },
            ],
          },
          {
            label: 'Account',
            items: [
              { title: 'My profile & password', icon: User, onPress: page('profile') },
              { title: 'Sign out', icon: LogOut, onPress: confirmLogout, danger: true },
            ],
          },
        ]}
      />
    </Screen>
  );
}

/* ------------------------------------------------------------------ pages opened from More / header */

const TITLES: Record<string, string> = {
  classes: 'Classes',
  plans: 'Workout & diet',
  news: 'Announcements',
  profile: 'My profile',
};

function PortalPage() {
  const section = (useRoute<any>().params || {}).section as string;
  const P = usePortal();
  return (
    <Screen title={TITLES[section] || 'NestGym'} refreshing={P.ov.loading} onRefresh={P.refresh}>
      {section === 'classes' && <ClassesSection />}
      {section === 'plans' && <PlansSection />}
      {section === 'news' && <NewsSection />}
      {section === 'profile' && <ProfileSection />}
    </Screen>
  );
}

function ClassesSection() {
  const { ses, mine, book, cancel } = usePortal();
  return (
    <>
      <Panel title="My bookings">
        {(mine.data?.data || []).length === 0 ? (
          <Text style={S.small}>No upcoming bookings</Text>
        ) : (
          mine.data.data.map((b: any) => (
            <View key={b._id} style={[S.rowBetween, { marginBottom: 8 }]}>
              <View style={{ flex: 1 }}>
                <Text style={S.h3}>{b.classId?.name}</Text>
                <Text style={S.small}>
                  {fmtDateTime(b.sessionDate)} · {b.status}
                </Text>
              </View>
              <Btn small danger label="Cancel" onPress={() => cancel(b._id)} />
            </View>
          ))
        )}
      </Panel>
      <SectionLabel>This week</SectionLabel>
      {ses.loading && !ses.data ? (
        <Loader />
      ) : (ses.data?.data || []).length === 0 ? (
        <Empty text="No classes scheduled" />
      ) : (
        ses.data.data.map((s: any) => (
          <RCard key={s.classId + s.sessionDate} style={[S.card, S.rowBetween]}>
            <View style={{ flex: 1, paddingRight: 8 }}>
              <Text style={S.h3}>{s.name}</Text>
              <Text style={S.small}>
                {fmtDateTime(s.sessionDate)} · {s.durationMin} min
                {s.trainer ? ` · ${s.trainer}` : ''}
              </Text>
              <Text style={S.label}>{s.seatsLeft} seats left</Text>
            </View>
            <Btn
              small
              color={s.seatsLeft ? C.primary : C.secondary}
              label={s.seatsLeft ? 'Book' : 'Waitlist'}
              onPress={() => book(s)}
            />
          </RCard>
        ))
      )}
    </>
  );
}

function PlansSection() {
  const { plans } = usePortal();
  const w = plans.data?.data?.workout;
  const dt = plans.data?.data?.diet;
  return (
    <>
      {w ? (
        <Panel title={`Workout · ${w.name}`}>
          <Text style={[S.small, { marginBottom: 8 }]}>
            {titleCase(w.goal)} · {w.weeks} weeks
            {w.trainerId ? ` · by ${w.trainerId.name}` : ''}
          </Text>
          {w.days.map((d: any) => (
            <View key={d.label} style={{ marginBottom: 10 }}>
              <Text style={S.h3}>
                {d.label} <Text style={S.small}>{d.focus}</Text>
              </Text>
              {d.exercises.map((e: any, i: number) => (
                <Row key={i} k={e.name} v={`${e.sets}×${e.reps}${e.weightKg ? ` · ${e.weightKg} kg` : ''}`} />
              ))}
            </View>
          ))}
        </Panel>
      ) : (
        <Panel title="Workout">
          <Text style={S.small}>Your trainer hasn't assigned a plan yet</Text>
        </Panel>
      )}
      {dt ? (
        <Panel title={`Diet · ${dt.name}`}>
          <Text style={[S.small, { marginBottom: 8 }]}>
            {dt.targetCalories ?? '—'} kcal · {dt.targetProteinG ?? '—'} g protein · {dt.waterLitres} L water
          </Text>
          {dt.meals.map((x: any, i: number) => (
            <Text key={i} style={S.body}>
              <Text style={{ fontFamily: FONT.bold }}>{titleCase(x.slot)}</Text> — {x.items}
            </Text>
          ))}
          {!!dt.avoid && <Text style={[S.small, { color: '#B91C1C', marginTop: 8 }]}>Avoid: {dt.avoid}</Text>}
        </Panel>
      ) : (
        <Panel title="Diet">
          <Text style={S.small}>No diet plan yet</Text>
        </Panel>
      )}
    </>
  );
}

function NewsSection() {
  const { ann } = usePortal();
  const items = ann.data?.data || [];
  if (!items.length) return <Empty text="Nothing new from the gym" />;
  return (
    <>
      {items.map((a: any) => (
        <RCard key={a._id} style={S.card}>
          <Text style={S.h3}>
            {a.pinned ? '📌 ' : ''}
            {a.title}
          </Text>
          {!!a.body && <Text style={[S.body, { marginTop: 4 }]}>{a.body}</Text>}
          <Text style={[S.small, { marginTop: 6 }]}>{fmtDate(a.publishAt || a.createdAt)}</Text>
        </RCard>
      ))}
    </>
  );
}

function ProfileSection() {
  const { o, m } = usePortal();
  const me = o.member;
  const [pw, setPw] = useState({ cur: '', next: '' });
  const [busy, setBusy] = useState(false);
  const changePw = async () => {
    try {
      setBusy(true);
      await authAPI.changePassword(pw.cur, pw.next);
      notify.success('Password changed');
      setPw({ cur: '', next: '' });
    } catch (e: any) {
      notify.error('Could not change password', e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <MiniHero avatar={me.photo} name={me.name} sub={me.phone || me.email} pill={me.memberCode} />
      <Panel title="Personal">
        <Row k="Phone" v={me.phone || '—'} />
        {!!me.email && <Row k="Email" v={me.email} />}
        {!!me.gender && <Row k="Gender" v={titleCase(me.gender)} />}
        {!!me.dob && <Row k="Date of birth" v={fmtDate(me.dob)} />}
        {!!me.bloodGroup && <Row k="Blood group" v={me.bloodGroup} />}
        {!!me.address && <Row k="Address" v={me.address} />}
        {!!me.emergencyContact && (
          <Row k="Emergency contact" v={`${me.emergencyContact.name} ${me.emergencyContact.phone || ''}`} />
        )}
      </Panel>
      <Panel title="Membership">
        <Row k="Plan" v={m?.planName || 'No active plan'} />
        {!!m && <Row k="Valid" v={`${fmtDate(m.startDate)} → ${fmtDate(m.endDate)}`} />}
        <Row k="Joined" v={fmtDate(me.joinedOn)} />
        {!!me.branch && <Row k="Branch" v={me.branch} />}
      </Panel>
      {(!!me.fitness?.goal || !!me.fitness?.startWeightKg) && (
        <Panel title="Fitness">
          {!!me.fitness.goal && <Row k="Goal" v={titleCase(me.fitness.goal)} />}
          {!!me.fitness.level && <Row k="Level" v={titleCase(me.fitness.level)} />}
          {!!me.fitness.heightCm && <Row k="Height" v={`${me.fitness.heightCm} cm`} />}
          {!!me.fitness.startWeightKg && <Row k="Start weight" v={`${me.fitness.startWeightKg} kg`} />}
          {!!me.fitness.targetWeightKg && <Row k="Target weight" v={`${me.fitness.targetWeightKg} kg`} />}
        </Panel>
      )}
      <Panel title="Change password">
        <Input label="Current password" secureTextEntry value={pw.cur} onChangeText={v => setPw({ ...pw, cur: v })} />
        <Input label="New password" secureTextEntry value={pw.next} onChangeText={v => setPw({ ...pw, next: v })} />
        <Btn label="Update password" busy={busy} disabled={!pw.cur || pw.next.length < 8} onPress={changePw} />
      </Panel>
    </>
  );
}
