import { fetchAllPages } from '../utils/fetchAll';
import React, { useMemo, useState } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import {
  CheckCircle2,
  FileText,
  Plus,
  RefreshCw,
  TrendingUp,
  Wallet,
  XCircle,
} from 'lucide-react-native';
import { gym } from '../api/gym';
import { isManager, useAuth } from '../contexts/AuthContext';
import { useDebounced, useFetch } from '../hooks/useFetch';
import { C, FONT, S } from '../theme';
import { daysFromNow, fmtDate, inr } from '../utils/format';
import { Avatar } from '../components/PhotoPicker';
import { PaymentSheet, SellMembershipSheet } from '../components/gymSheets';
import {
  Btn,
  Empty,
  IconBtn,
  Loader,
  notify,
  MiniStat,
  MiniStatRow,
  Pager,
  Pill,
  RCard,
  Screen,
  Tabs,
} from '../components/ui';
import ExportSheet, { ExportSpec } from '../components/ExportSheet';
import { Download as ExportIcon } from 'lucide-react-native';
import HeaderMenu, { MenuItem } from '../components/common/HeaderMenu';
import CompactRow, { TableFoot, TableHead } from '../components/DetailsReveal';
import { BadgeCheck, CalendarX2, Clock3 } from 'lucide-react-native';

const STATUS_TABS = ['active', 'upcoming', 'frozen', 'expired', 'cancelled'];

/** Membership status: who holds which plan, until when, and what is still unpaid. */
export default function MembershipsScreen() {
  const nav = useNavigation<any>();
  const { user } = useAuth();
  const canSell =
    user?.role === 'gym_owner' ||
    isManager(user) ||
    user?.role === 'receptionist';
  const [search, setSearch] = useState('');
  const dsearch = useDebounced(search);
  const [status, setStatus] = useState('');
  const [only, setOnly] = useState<'' | 'expiring' | 'dues'>('');
  const [page, setPage] = useState(1);
  const [collect, setCollect] = useState<any>(null);
  const [exp, setExp] = useState<ExportSpec | null>(null);
  const [sell, setSell] = useState<{
    mode: 'sell' | 'renew' | 'upgrade';
    membership?: any;
  } | null>(null);

  const params = useMemo(
    () => ({
      page,
      limit: 25,
      search: dsearch,
      status,
      ...(only === 'expiring' ? { expiringInDays: 7, sort: 'endDate' } : {}),
      ...(only === 'dues' ? { dues: 'true' } : {}),
    }),
    [page, dsearch, status, only],
  );
  const { data, loading, reload } = useFetch(
    () => gym.memberships.list(params),
    [params],
  );
  const rows: any[] = data?.data || [];
  const kc = data?.counts || {};
  const exportMemberships = () =>
    setExp({
      name: 'Memberships',
      cols: [
        { header: 'Member ID', value: (m: any) => m.memberId?.memberCode },
        { header: 'Member', value: (m: any) => m.memberId?.name },
        { header: 'Phone', value: (m: any) => m.memberId?.phone },
        { header: 'Plan', value: (m: any) => m.planName },
        { header: 'Start', value: (m: any) => fmtDate(m.startDate) },
        { header: 'End', value: (m: any) => fmtDate(m.endDate) },
        { header: 'Total', value: (m: any) => m.totalAmount },
        { header: 'Paid', value: (m: any) => m.paidAmount },
        {
          header: 'Due',
          value: (m: any) =>
            Math.max(0, (m.totalAmount || 0) - (m.paidAmount || 0)),
        },
        { header: 'Status', value: (m: any) => m.status },
      ],
      rows: async () =>
        fetchAllPages(pg => gym.memberships.list({ ...params, ...pg })),
    });
  const pick = (s: string, o: '' | 'expiring' | 'dues' = '') => {
    setStatus(s);
    setOnly(o);
    setPage(1);
  };

  return (
    <Screen
      title="Memberships"
      search={{
        value: search,
        onChange: v => {
          setSearch(v);
          setPage(1);
        },
        placeholder: 'Member name, phone or code…',
      }}
      refreshing={loading && !!data}
      onRefresh={reload}
      right={
        <>
          <HeaderMenu>
            <MenuItem
              icon={ExportIcon}
              label="Export"
              onPress={exportMemberships}
            />
          </HeaderMenu>
          {canSell && (
            <Btn
              small
              label="Sell"
              icon={<Plus />}
              onPress={() => setSell({ mode: 'sell' })}
            />
          )}
        </>
      }
    >
      <MiniStatRow>
        <MiniStat
          label="Active"
          value={kc.active ?? 0}
          icon={BadgeCheck}
          color="#00C48C"
          onPress={() => pick('active')}
        />
        <MiniStat
          label="Expiring 7d"
          value={kc.expiring ?? 0}
          icon={Clock3}
          color="#FA731C"
          onPress={() => pick('', 'expiring')}
        />
        <MiniStat
          label="Expired"
          value={kc.expired ?? 0}
          icon={CalendarX2}
          color="#EF4444"
          onPress={() => pick('expired')}
        />
        <MiniStat
          label="With dues"
          value={kc.dues ?? 0}
          icon={Wallet}
          color="#024BAB"
          onPress={() => pick('', 'dues')}
        />
      </MiniStatRow>
      <Tabs
        value={only || status}
        onChange={v =>
          v === 'expiring' || v === 'dues' ? pick('', v) : pick(v)
        }
        tabs={[
          { id: '', label: 'All' },
          ...STATUS_TABS.map(x => ({ id: x, label: x })),
          { id: 'expiring', label: 'Expiring' },
          { id: 'dues', label: 'Dues' },
        ]}
      />

      {loading && !data ? (
        <Loader />
      ) : rows.length === 0 ? (
        <Empty text="No memberships found" />
      ) : (
        <>
          <TableHead label="Member · plan" />
          {rows.map(m => {
            const left = daysFromNow(m.endDate);
            const due = Math.max(0, (m.totalAmount || 0) - (m.paidAmount || 0));
            const live = ['active', 'frozen', 'upcoming'].includes(m.status);
            const span = Math.max(
              1,
              daysFromNow(m.endDate) - daysFromNow(m.startDate),
            );
            const pct = live
              ? Math.max(0, Math.min(100, (1 - Math.max(0, left) / span) * 100))
              : 100;
            const tone = !live
              ? C.black
              : left < 0
                ? C.danger
                : left <= 7
                  ? '#C2410C'
                  : '#15803D';
            return (
              <CompactRow
                key={m._id}
                avatar={
                  <Avatar
                    uri={m.memberId?.photo}
                    name={m.memberId?.name || '?'}
                    size={32}
                    round
                  />
                }
                title={m.memberId?.name || '—'}
                sub={m.planName || m.planId?.name}
                status={<Pill value={m.status} />}
                right={
                  due <= 0.005 ? (
                    <CheckCircle2 size={18} color="#15803D" />
                  ) : (m.paidAmount || 0) > 0 ? (
                    <Clock3 size={18} color="#C2410C" />
                  ) : (
                    <XCircle size={18} color="#B91C1C" />
                  )
                }
                onPress={() =>
                  m.memberId?._id &&
                  nav.navigate('MemberProfile', { id: m.memberId._id })
                }
                actions={[
                  {
                    label: 'Collect fee',
                    hidden: !(due > 0.005 && m.invoiceId && canSell),
                    onPress: () =>
                      setCollect({
                        _id: m.invoiceId,
                        invoiceNumber: m.invoiceNumber,
                        totalAmount: m.totalAmount,
                        paidAmount: m.paidAmount,
                      }),
                  },
                  {
                    label: 'Send receipt on WhatsApp',
                    hidden: !(
                      m.invoiceId &&
                      (m.paidAmount || 0) > 0 &&
                      canSell
                    ),
                    onPress: async () => {
                      try {
                        await gym.invoices.sendReceipt(m.invoiceId);
                        notify.success(
                          'Receipt sent',
                          'The member got the PDF receipt on WhatsApp',
                        );
                      } catch (e: any) {
                        notify.error('Receipt not sent', e.message);
                      }
                    },
                  },
                  {
                    label: 'Receipt & payment history',
                    hidden: !m.invoiceId,
                    onPress: () =>
                      nav.navigate('InvoiceDetail', { id: m.invoiceId }),
                  },
                  {
                    label: 'Change plan',
                    hidden: !(canSell && m.status === 'active'),
                    onPress: () => setSell({ mode: 'upgrade', membership: m }),
                  },
                  {
                    label: 'Renew',
                    hidden: !(canSell && (live || m.status === 'expired')),
                    onPress: () => setSell({ mode: 'renew', membership: m }),
                  },
                ]}
                rows={[
                  ['Member code', m.memberId?.memberCode],
                  ['Phone', m.memberId?.phone],
                  [
                    'Payment',
                    <Pill
                      value={
                        due <= 0.005
                          ? 'paid'
                          : (m.paidAmount || 0) > 0
                            ? 'partial'
                            : 'unpaid'
                      }
                    />,
                  ],
                  [
                    'Time left',
                    live ? (
                      <Text
                        style={{
                          fontSize: 12,
                          color: tone,
                          fontFamily: FONT.bold,
                        }}
                      >
                        {left < 0 ? `${-left}d overdue` : `${left}d left`}
                      </Text>
                    ) : null,
                  ],
                  ['Start date', fmtDate(m.startDate)],
                  ['End date', fmtDate(m.endDate)],
                  ['Total', inr(m.totalAmount)],
                  ['Paid', inr(m.paidAmount)],
                  [
                    'Due',
                    due > 0 ? (
                      <Text
                        style={{
                          fontSize: 12,
                          color: C.danger,
                          fontFamily: FONT.bold,
                        }}
                      >
                        {inr(due)}
                      </Text>
                    ) : null,
                  ],
                  ['Invoice', m.invoiceNumber],
                  ['Sold on', fmtDate(m.createdAt)],
                ]}
              />
            );
          })}
          <TableFoot />
        </>
      )}
      <Pager page={page} pages={data?.pages || 1} onPage={setPage} />

      <PaymentSheet
        invoice={collect}
        mode="pay"
        onClose={() => {
          setCollect(null);
          reload();
        }}
      />
      <SellMembershipSheet
        open={!!sell}
        mode={sell?.mode}
        membership={sell?.membership}
        onClose={() => {
          setSell(null);
          reload();
        }}
      />
      <ExportSheet spec={exp} onClose={() => setExp(null)} />
    </Screen>
  );
}
