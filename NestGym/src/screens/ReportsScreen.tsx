import React, { useState } from 'react';
import { DateField } from '../components/DateField';
import { Linking, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { gym } from '../api/gym';
import { useFetch } from '../hooks/useFetch';
import { C } from '../theme';
import { fmtDate, inr, titleCase, todayStr, waLink } from '../utils/format';
import CompactRow, {
  RowValue,
  TableFoot,
  TableHead,
} from '../components/DetailsReveal';
import { Avatar } from '../components/PhotoPicker';
import { HBars } from '../components/charts';
import {
  Btn,
  Empty,
  Loader,
  Panel,
  Pill,
  Row,
  Screen,
  Select,
  StatCard,
  StatGrid,
  Tabs,
} from '../components/ui';
import {
  IndianRupee as StatIndianRupee,
  Percent as StatPercent,
  Users as StatUsers,
} from 'lucide-react-native';
import ExportSheet, { ExportSpec } from '../components/ExportSheet';
import { Download as ExportIcon } from 'lucide-react-native';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const monthStart = () => {
  const d = new Date();
  return todayStr(new Date(d.getFullYear(), d.getMonth(), 1));
};
const wa = (phone: string, text: string) => {
  const u = waLink(phone, text);
  if (u) Linking.openURL(u);
};

export default function ReportsScreen() {
  const nav = useNavigation<any>();
  const [tab, setTab] = useState('overview');
  const [from, setFrom] = useState(monthStart());
  const [to, setTo] = useState(todayStr());
  const [days, setDays] = useState('7');
  const range = { from, to };
  const [exp, setExp] = useState<ExportSpec | null>(null);

  const overview = useFetch(
    () => gym.reports.overview(range),
    [from, to],
    tab === 'overview',
  );
  const dues = useFetch(() => gym.reports.dues(), [], tab === 'dues');
  const renewals = useFetch(
    () => gym.reports.renewals({ days }),
    [days],
    tab === 'renewals',
  );
  const bdays = useFetch(
    () => gym.reports.birthdays(),
    [],
    tab === 'birthdays',
  );
  const gst = useFetch(() => gym.reports.gst(range), [from, to], tab === 'gst');
  const o = overview.data?.data;

  const cur = { overview, dues, renewals, birthdays: bdays, gst }[
    tab as 'overview'
  ]!;
  const dateFilter = (
    <View style={{ flexDirection: 'row', gap: 10 }}>
      <View style={{ flex: 1 }}>
        <DateField
          label="From"
          value={from}
          onChange={setFrom}
        />
      </View>
      <View style={{ flex: 1 }}>
        <DateField
          label="To"
          value={to}
          onChange={setTo}
        />
      </View>
    </View>
  );

  const exportTab = () => {
    const specs: Record<string, ExportSpec> = {
      overview: {
        name: `Plan sales ${from} to ${to}`,
        cols: [
          { header: 'Plan', value: (p: any) => p.plan },
          { header: 'Sold', value: (p: any) => p.sold },
          { header: 'Renewals', value: (p: any) => p.renewals },
          { header: 'Billed', value: (p: any) => p.billed },
        ],
        rows: async () => o?.planSales || [],
      },
      dues: {
        name: 'Outstanding dues',
        cols: [
          { header: 'Member ID', value: (r: any) => r.member?.memberCode },
          { header: 'Member', value: (r: any) => r.member?.name },
          { header: 'Phone', value: (r: any) => r.member?.phone },
          { header: 'Due', value: (r: any) => r.due },
        ],
        rows: async () => dues.data?.data || [],
      },
      renewals: {
        name: `Renewals next ${days} days`,
        cols: [
          { header: 'Member', value: (r: any) => r.member?.name },
          { header: 'Plan', value: (r: any) => r.plan },
          { header: 'Ends', value: (r: any) => fmtDate(r.endDate) },
          { header: 'Days left', value: (r: any) => r.daysLeft },
          { header: 'Due', value: (r: any) => r.due },
        ],
        rows: async () => renewals.data?.data || [],
      },
      birthdays: {
        name: 'Birthdays this month',
        cols: [
          { header: 'Member', value: (m: any) => m.name },
          { header: 'Phone', value: (m: any) => m.phone },
          { header: 'Day', value: (m: any) => m.day },
        ],
        rows: async () => bdays.data?.data || [],
      },
      gst: {
        name: `GST report ${from} to ${to}`,
        cols: [
          { header: 'Invoice no', value: (v: any) => v.invoiceNumber },
          { header: 'Date', value: (v: any) => fmtDate(v.issuedAt) },
          {
            header: 'Member',
            value: (v: any) => v.memberId?.name || 'Walk-in',
          },
          { header: 'Taxable', value: (v: any) => v.amount },
          { header: 'GST', value: (v: any) => v.gstAmount },
          { header: 'Total', value: (v: any) => v.totalAmount },
          { header: 'Status', value: (v: any) => v.status },
        ],
        rows: async () => gst.data?.data || [],
      },
    };
    setExp(specs[tab]);
  };

  return (
    <Screen
      title="Reports"
      refreshing={cur.loading && !!cur.data}
      onRefresh={cur.reload}
      right={
        <Btn small label="Export" icon={<ExportIcon />} onPress={exportTab} />
      }
    >
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'overview', label: 'P&L' },
          { id: 'dues', label: 'Dues' },
          { id: 'renewals', label: 'Renewals' },
          { id: 'birthdays', label: 'Birthdays' },
          { id: 'gst', label: 'GST' },
        ]}
      />

      {tab === 'overview' && (
        <>
          {dateFilter}
          {overview.loading && !o ? (
            <Loader />
          ) : (
            <>
              <StatGrid>
                <StatCard
                  label="Income (collected)"
                  value={inr(o?.income)}
                  icon={<StatIndianRupee />}
                  color="#00C48C"
                />
                <StatCard
                  label="Expenses"
                  value={inr(o?.expenses)}
                  icon={<StatIndianRupee />}
                  color="#EF4444"
                />
                <StatCard
                  label="Profit"
                  value={inr(o?.profit)}
                  icon={<StatIndianRupee />}
                  color={(o?.profit ?? 0) >= 0 ? '#024BAB' : '#EF4444'}
                />
                <StatCard
                  label="Renewal retention"
                  value={
                    o?.retentionPercent == null ? '—' : `${o.retentionPercent}%`
                  }
                  sub={
                    o ? `${o.membersUpForRenewal} up for renewal` : undefined
                  }
                  icon={<StatPercent />}
                  color="#A855F7"
                />
              </StatGrid>
              <Panel title="Collections by method">
                <HBars
                  rows={(o?.byMethod || []).map((r: any) => ({
                    label: titleCase(r.method),
                    value: r.total,
                  }))}
                  color="#00C48C"
                  fmt={inr}
                />
              </Panel>
              <Panel title="Revenue by type (billed)">
                <HBars
                  rows={(o?.byKind || []).map((r: any) => ({
                    label: titleCase(r.kind),
                    value: r.amount,
                  }))}
                  fmt={inr}
                />
              </Panel>
              <Panel title="Expenses by category">
                <HBars
                  rows={(o?.expenseByCategory || []).map((r: any) => ({
                    label: titleCase(r.category),
                    value: r.total,
                  }))}
                  color="#EF4444"
                  fmt={inr}
                />
              </Panel>
              <Panel title="Where members come from">
                <HBars
                  rows={(o?.sources || []).map((r: any) => ({
                    label: titleCase(r.source),
                    value: r.count,
                  }))}
                  color="#FA731C"
                />
              </Panel>
              <Panel title="Plan sales">
                {(o?.planSales || []).length === 0 ? (
                  <Empty text="No sales" />
                ) : (
                  (o?.planSales || []).map((p: any) => (
                    <Row
                      key={p.plan}
                      k={p.plan}
                      v={`${p.sold} sold · ${p.renewals} renewals · ${inr(
                        p.billed,
                      )}`}
                    />
                  ))
                )}
              </Panel>
            </>
          )}
        </>
      )}

      {tab === 'dues' && (
        <>
          <StatGrid>
            <StatCard
              label="Total outstanding"
              value={inr(dues.data?.total)}
              icon={<StatIndianRupee />}
              color="#EF4444"
            />
            <StatCard
              label="Members with dues"
              value={dues.data?.count ?? 0}
              icon={<StatUsers />}
              color="#FA731C"
            />
          </StatGrid>
          {dues.loading && !dues.data ? (
            <Loader />
          ) : (dues.data?.data || []).length === 0 ? (
            <Empty text="No dues — all clear" />
          ) : (
            <>
              <TableHead label="Member" second="Due" />
              {(dues.data?.data || []).map((r: any, i: number) => (
                <CompactRow
                  key={r.member?._id || i}
                  avatar={
                    <Avatar
                      uri={r.member?.photo}
                      name={r.member?.name || '?'}
                      size={32}
                      round
                    />
                  }
                  title={r.member?.name || '—'}
                  sub={r.member?.memberCode}
                  status={<RowValue color={C.danger}>{inr(r.due)}</RowValue>}
                  actions={[
                    {
                      label: 'Collect',
                      onPress: () =>
                        nav.navigate('MemberProfile', { id: r.member?._id }),
                    },
                    {
                      label: 'WhatsApp reminder',
                      hidden: !r.member?.phone,
                      onPress: () =>
                        wa(
                          r.member.phone,
                          `Hi ${r.member.name}, a gentle reminder: you have ${inr(
                            r.due,
                          )} pending. Please clear it at the front desk.`,
                        ),
                    },
                  ]}
                  rows={[['Phone', r.member?.phone]]}
                />
              ))}
              <TableFoot />
            </>
          )}
        </>
      )}

      {tab === 'renewals' && (
        <>
          <Select
            label="Window"
            options={['3', '7', '15', '30'].map(d => ({
              value: d,
              label: `Next ${d} days`,
            }))}
            value={days}
            onChange={setDays}
          />
          {renewals.loading && !renewals.data ? (
            <Loader />
          ) : (renewals.data?.data || []).length === 0 ? (
            <Empty text="Nobody up for renewal" />
          ) : (
            <>
              <TableHead label="Member · plan" second="Ends in" />
              {(renewals.data?.data || []).map((r: any) => (
                <CompactRow
                  key={r.membershipId}
                  avatar={
                    <Avatar
                      uri={r.member.photo}
                      name={r.member.name}
                      size={32}
                      round
                    />
                  }
                  title={r.member.name}
                  sub={r.plan}
                  status={
                    <RowValue
                      color={
                        r.daysLeft < 0
                          ? C.danger
                          : r.daysLeft <= 3
                            ? C.secondary
                            : C.black
                      }
                    >
                      {r.daysLeft < 0
                        ? `Lapsed ${-r.daysLeft}d`
                        : r.daysLeft === 0
                          ? 'Today'
                          : `${r.daysLeft}d`}
                    </RowValue>
                  }
                  actions={[
                    {
                      label: 'Renew',
                      onPress: () =>
                        nav.navigate('MemberProfile', { id: r.member._id }),
                    },
                    {
                      label: 'WhatsApp',
                      hidden: !r.whatsapp,
                      onPress: () => Linking.openURL(r.whatsapp),
                    },
                  ]}
                  rows={[
                    ['Ends on', fmtDate(r.endDate)],
                    ['Phone', r.member.phone],
                    [
                      'Due',
                      r.due > 0 ? (
                        <RowValue color={C.danger}>{inr(r.due)}</RowValue>
                      ) : null,
                    ],
                  ]}
                />
              ))}
              <TableFoot />
            </>
          )}
        </>
      )}

      {tab === 'birthdays' &&
        (bdays.loading && !bdays.data ? (
          <Loader />
        ) : (bdays.data?.data || []).length === 0 ? (
          <Empty text="No birthdays this month" />
        ) : (
          <>
            <TableHead label="Member" second="Birthday" />
            {(bdays.data?.data || []).map((m: any) => (
              <CompactRow
                key={m._id}
                avatar={
                  <Avatar uri={m.photo} name={m.name} size={32} round />
                }
                title={m.name}
                sub={m.phone}
                status={
                  <RowValue>
                    {m.day}{' '}
                    {new Date().toLocaleString('en-IN', { month: 'short' })}
                  </RowValue>
                }
                actions={[
                  {
                    label: 'Wish on WhatsApp',
                    onPress: () =>
                      wa(
                        m.phone,
                        `Happy Birthday ${m.name}! 🎉 Wishing you strength and health from all of us at the gym.`,
                      ),
                  },
                ]}
              />
            ))}
            <TableFoot />
          </>
        ))}

      {tab === 'gst' && (
        <>
          {dateFilter}
          <StatGrid>
            <StatCard
              label="Taxable value"
              value={inr(gst.data?.totals?.taxable)}
              icon={<StatIndianRupee />}
              color="#024BAB"
            />
            <StatCard
              label="CGST"
              value={inr(gst.data?.totals?.cgst)}
              icon={<StatIndianRupee />}
              color="#A855F7"
            />
            <StatCard
              label="SGST"
              value={inr(gst.data?.totals?.sgst)}
              icon={<StatIndianRupee />}
              color="#FA731C"
            />
            <StatCard
              label="Invoice total"
              value={inr(gst.data?.totals?.total)}
              icon={<StatIndianRupee />}
              color="#00C48C"
            />
          </StatGrid>
          {gst.loading && !gst.data ? (
            <Loader />
          ) : (gst.data?.data || []).length === 0 ? (
            <Empty text="No invoices in range" />
          ) : (
            <>
              <TableHead label="Invoice" />
              {(gst.data?.data || []).map((v: any) => (
                <CompactRow
                  key={v._id}
                  title={v.memberId?.name || 'Walk-in'}
                  sub={`${v.invoiceNumber} · ${inr(v.totalAmount, 2)}`}
                  status={<Pill value={v.status} />}
                  rows={[
                    ['Invoice no.', v.invoiceNumber],
                    ['Date', fmtDate(v.issuedAt)],
                    ['Taxable', inr(v.amount, 2)],
                    ['GST', inr(v.gstAmount, 2)],
                    ['Total', inr(v.totalAmount, 2)],
                  ]}
                />
              ))}
              <TableFoot />
            </>
          )}
        </>
      )}
      <ExportSheet spec={exp} onClose={() => setExp(null)} />
    </Screen>
  );
}
