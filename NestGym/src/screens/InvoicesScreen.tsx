import { fetchAllPages } from '../utils/fetchAll';
import { DateField } from '../components/DateField';
import React, { useMemo, useState } from 'react';
import { Linking, Text, TouchableOpacity, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import {
  Ban,
  BellRing,
  FileText,
  IndianRupee,
  Plus,
  Send,
  Trash2,
  Undo2,
  Wallet,
} from 'lucide-react-native';
import { gym } from '../api/gym';
import { useAuth, isManager } from '../contexts/AuthContext';
import { useDebounced, useFetch } from '../hooks/useFetch';
import { C, S } from '../theme';
import { fmtDate, inr, r2 } from '../utils/format';
import { waDigits } from '../utils/countries';
import { MemberPicker } from '../components/pickers';
import { Avatar, Thumb } from '../components/PhotoPicker';
import HeaderMenu, { MenuItem } from '../components/common/HeaderMenu';
import CompactRow, { TableFoot, TableHead } from '../components/DetailsReveal';
import { METHODS, PaymentSheet } from '../components/gymSheets';
import {
  Btn,
  Empty,
  IconBtn,
  Input,
  Loader,
  MiniStat,
  MiniStatRow,
  Pager,
  Pair,
  Pill,
  Screen,
  Select,
  Sheet,
  Tabs,
  Totals,
  notify,
  RCard,
} from '../components/ui';
import ExportSheet, { ExportSpec } from '../components/ExportSheet';
import { Download as ExportIcon } from 'lucide-react-native';
import { showAlert } from '../components/AppAlert';

const STATUSES = ['paid', 'partial', 'pending', 'refunded', 'cancelled'];
const TYPES: Record<string, [string, string]> = {
  membership: ['Membership', '#1D4ED8'],
  product: ['Product sale', '#C2410C'],
  pt: ['PT package', '#7E22CE'],
  other: ['Other', '#4B5563'],
};
const newLine = () => ({
  description: '',
  quantity: '1',
  unitPrice: '',
  gstPercent: '18',
});

export default function InvoicesScreen() {
  const nav = useNavigation<any>();
  const { user } = useAuth();
  const owner = user?.role === 'gym_owner';
  const canCreate = owner || isManager(user);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const dsearch = useDebounced(search);
  const [status, setStatus] = useState('');
  const [type, setType] = useState('');
  const [pay, setPay] = useState<{ inv: any; mode: 'pay' | 'refund' } | null>(
    null,
  );
  const [creating, setCreating] = useState(false);
  const [member, setMember] = useState<any>(null);
  const [lines, setLines] = useState([newLine()]);
  const [discount, setDiscount] = useState('');
  const [coupon, setCoupon] = useState('');
  const [payNow, setPayNow] = useState('');
  const [method, setMethod] = useState('cash');
  const [dueDate, setDueDate] = useState('');
  const [saving, setSaving] = useState(false);
  const [exp, setExp] = useState<ExportSpec | null>(null);

  const params = useMemo(
    () => ({ page, limit: 25, search: dsearch, status, type }),
    [page, dsearch, status, type],
  );
  const { data, loading, reload } = useFetch(
    () => gym.invoices.list(params),
    [params],
  );
  const invoices: any[] = data?.data || [];
  const s = {
    todayRevenue: data?.summary?.today,
    monthlyRevenue: data?.summary?.month,
    pendingPayments: data?.summary?.dues,
  };

  const totals = useMemo(() => {
    const sub = lines.reduce(
      (a, l) => a + (Number(l.quantity) || 0) * (Number(l.unitPrice) || 0),
      0,
    );
    const disc = Math.min(sub, Number(discount) || 0);
    const gst = lines.reduce(
      (a, l) =>
        a +
        (Number(l.quantity) || 0) *
          (Number(l.unitPrice) || 0) *
          (1 - (sub ? disc / sub : 0)) *
          ((Number(l.gstPercent) || 0) / 100),
      0,
    );
    return { sub, disc, gst: r2(gst), total: r2(sub - disc + gst) };
  }, [lines, discount]);

  const exportInvoices = () =>
    setExp({
      name: 'Invoices',
      cols: [
        { header: 'Invoice no', value: (v: any) => v.invoiceNumber },
        {
          header: 'Type',
          value: (v: any) => (TYPES[v.type] || TYPES.other)[0],
        },
        { header: 'Member', value: (v: any) => v.memberId?.name || 'Walk-in' },
        { header: 'Member ID', value: (v: any) => v.memberId?.memberCode },
        { header: 'Date', value: (v: any) => fmtDate(v.issuedAt) },
        {
          header: 'Items',
          value: (v: any) =>
            (v.items || [])
              .map((x: any) => `${x.description} x${x.quantity}`)
              .join('; '),
        },
        { header: 'Total', value: (v: any) => v.totalAmount },
        { header: 'Paid', value: (v: any) => v.paidAmount },
        { header: 'Balance', value: (v: any) => v.balance },
        { header: 'Status', value: (v: any) => v.status },
      ],
      rows: async () =>
        fetchAllPages(pg => gym.invoices.list({ ...params, ...pg })),
    });

  const reset = () => {
    setCreating(false);
    setMember(null);
    setLines([newLine()]);
    setDiscount('');
    setCoupon('');
    setPayNow('');
    setMethod('cash');
    setDueDate('');
  };
  const setLine = (i: number, k: string, v: string) =>
    setLines(ls => ls.map((l, j) => (j === i ? { ...l, [k]: v } : l)));

  const create = async () => {
    const items = lines
      .filter(l => l.description.trim())
      .map(l => ({
        kind: 'other',
        description: l.description.trim(),
        quantity: Number(l.quantity) || 1,
        unitPrice: Number(l.unitPrice) || 0,
        gstPercent: Number(l.gstPercent) || 0,
      }));
    if (!items.length) return notify.error('Add at least one line item');
    try {
      setSaving(true);
      const pn = payNow === '' ? totals.total : Number(payNow);
      const res = await gym.invoices.create({
        memberId: member?._id,
        items,
        discount: Number(discount) || 0,
        couponCode: coupon || undefined,
        payNow: coupon ? Math.min(pn, totals.total) : pn,
        method,
        dueDate: dueDate || undefined,
      });
      notify.success('Invoice created', res.data.invoiceNumber);
      reset();
      reload();
    } catch (e: any) {
      notify.error('Could not create invoice', e.message);
    } finally {
      setSaving(false);
    }
  };

  // Make the member's pay link and open WhatsApp with the message ready (works without the WhatsApp API).
  const sendLink = async (inv: any) => {
    try {
      const r = await gym.paymentLinks.forInvoice(inv._id);
      await Linking.openURL(
        `https://wa.me/${waDigits(r.data.phone)}?text=${encodeURIComponent(
          r.data.message,
        )}`,
      );
    } catch (e: any) {
      notify.error('Could not create link', e.message);
    }
  };
  const resendReceipt = async (id: string) => {
    try {
      await gym.invoices.sendReceipt(id);
      notify.success(
        'Receipt sent',
        'The member got the PDF receipt on WhatsApp',
      );
    } catch (e: any) {
      notify.error('Receipt not sent', e.message);
    }
  };
  const sendReminders = async () => {
    try {
      const s = (await gym.paymentLinks.sendNow()).data;
      notify.success(
        'Reminders processed',
        `${s.sent} sent · ${s.skipped} already sent · ${s.failed} failed · ${s.noPhone} no phone`,
      );
    } catch (e: any) {
      notify.error('Could not send reminders', e.message);
    }
  };

  const voidInv = (inv: any) =>
    showAlert(
      `Void ${inv.invoiceNumber}?`,
      'Only unpaid invoices can be voided.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Void',
          style: 'destructive',
          onPress: async () => {
            try {
              await gym.invoices.cancel(inv._id);
              notify.success('Invoice voided');
              reload();
            } catch (e: any) {
              notify.error('Failed', e.message);
            }
          },
        },
      ],
    );

  return (
    <Screen
      title="Invoices"
      search={{
        value: search,
        onChange: v => {
          setSearch(v);
          setPage(1);
        },
        placeholder: 'Invoice number…',
      }}
      refreshing={loading && !!data}
      onRefresh={reload}
      right={
        <>
          <HeaderMenu>
            <MenuItem
              icon={ExportIcon}
              label="Export"
              onPress={exportInvoices}
            />
            {canCreate && (
              <MenuItem
                icon={BellRing}
                label="Send due reminders"
                onPress={sendReminders}
              />
            )}
          </HeaderMenu>
          {canCreate && (
            <Btn
              small
              label="New"
              icon={<Plus />}
              onPress={() => setCreating(true)}
            />
          )}
        </>
      }
    >
      <MiniStatRow>
        <MiniStat
          label="Today"
          value={inr(s.todayRevenue)}
          icon={IndianRupee}
          color="#00C48C"
        />
        <MiniStat
          label="This month"
          value={inr(s.monthlyRevenue)}
          icon={Wallet}
          color="#024BAB"
        />
        <MiniStat
          label="Dues"
          value={inr(s.pendingPayments)}
          icon={Ban}
          color={s.pendingPayments > 0 ? '#EF4444' : '#14B8A6'}
          onPress={() => setStatus('partial')}
        />
        <MiniStat
          label="Invoices"
          value={data?.total ?? 0}
          icon={FileText}
          color="#A855F7"
        />
      </MiniStatRow>
      <Tabs
        value={type}
        onChange={v => {
          setType(v);
          setPage(1);
        }}
        tabs={[
          { id: '', label: 'All types' },
          ...Object.entries(TYPES).map(([id, [label]]) => ({ id, label })),
        ]}
      />
      <Tabs
        value={status}
        onChange={v => {
          setStatus(v);
          setPage(1);
        }}
        tabs={[
          { id: '', label: 'All' },
          ...STATUSES.map(x => ({ id: x, label: x })),
        ]}
      />

      {loading && !data ? (
        <Loader />
      ) : invoices.length === 0 ? (
        <Empty text="No invoices found" />
      ) : (
        <>
          <TableHead label="Invoice" />
          {invoices.map(v => {
            const open = ['pending', 'partial'].includes(v.status);
            const products = (v.items || []).filter(
              (x: any) => x.kind === 'product',
            );
            const who = v.memberId ? v.memberId.name : 'Walk-in';
            return (
              <CompactRow
                key={v._id}
                avatar={
                  <Avatar uri={v.memberId?.photo} name={who} size={32} round />
                }
                title={who}
                sub={`${v.invoiceNumber} · ${inr(v.totalAmount, 2)}`}
                status={<Pill value={v.status} />}
                onPress={() => nav.navigate('InvoiceDetail', { id: v._id })}
                actions={[
                  {
                    label: 'Open invoice',
                    onPress: () => nav.navigate('InvoiceDetail', { id: v._id }),
                  },
                  {
                    label: 'Collect payment',
                    hidden: !(open && canCreate),
                    onPress: () => setPay({ inv: v, mode: 'pay' }),
                  },
                  {
                    label: 'Send receipt on WhatsApp',
                    hidden: !(v.memberId && v.paidAmount > 0 && canCreate),
                    onPress: () => resendReceipt(v._id),
                  },
                  {
                    label: 'Send pay link',
                    hidden: !(open && v.memberId && canCreate),
                    onPress: () => sendLink(v),
                  },
                  {
                    label: 'Refund',
                    hidden: !(
                      v.paidAmount > 0 &&
                      ['paid', 'partial'].includes(v.status) &&
                      owner
                    ),
                    onPress: () => setPay({ inv: v, mode: 'refund' }),
                  },
                  {
                    label: 'Void',
                    color: C.danger,
                    hidden: !(v.status === 'pending' && owner),
                    onPress: () => voidInv(v),
                  },
                ]}
                rows={[
                  ['Invoice no.', v.invoiceNumber],
                  ['Date', fmtDate(v.issuedAt)],
                  [
                    'Type',
                    <Text
                      style={{
                        fontFamily: 'DMSans-Bold',
                        fontSize: 11,
                        textTransform: 'uppercase',
                        color: (TYPES[v.type] || TYPES.other)[1],
                      }}
                    >
                      {(TYPES[v.type] || TYPES.other)[0]}
                    </Text>,
                  ],
                  ['Total', inr(v.totalAmount, 2)],
                  ['Paid', inr(v.paidAmount, 2)],
                  [
                    'Balance',
                    v.balance > 0 ? (
                      <Text
                        style={{
                          fontSize: 12,
                          color: C.danger,
                          fontFamily: 'DMSans-Bold',
                        }}
                      >
                        {inr(v.balance, 2)}
                      </Text>
                    ) : null,
                  ],
                  [
                    'Due date',
                    v.balance > 0 && v.dueDate ? fmtDate(v.dueDate) : '',
                  ],
                  [
                    products.length ? 'Items' : 'For',
                    products.length
                      ? products
                          .map((x: any) => `${x.description} ×${x.quantity}`)
                          .join(', ')
                      : v.items?.[0]?.description,
                  ],
                ]}
              />
            );
          })}
          <TableFoot />
        </>
      )}
      <Pager page={page} pages={data?.pages || 1} onPage={setPage} />

      <PaymentSheet
        invoice={pay?.inv || null}
        mode={pay?.mode}
        onClose={() => {
          setPay(null);
          reload();
        }}
      />

      <Sheet
        visible={creating}
        title="New invoice"
        subtitle="Day passes, PT top-ups, merchandise, anything billable"
        onClose={reset}
        footer={
          <>
            <Btn light label="Cancel" onPress={reset} />
            <Btn label="Create invoice" busy={saving} onPress={create} />
          </>
        }
      >
        <MemberPicker
          label="Member (leave empty for walk-in)"
          value={member}
          onChange={setMember}
        />
        <Text style={[S.label, { marginBottom: 6 }]}>Items</Text>
        {lines.map((l, i) => (
          <RCard key={i} style={[S.card, { padding: 10 }]}>
            <Input
              label="Description"
              value={l.description}
              onChangeText={v => setLine(i, 'description', v)}
            />
            <Pair>
              <Input
                label="Qty"
                keyboardType="decimal-pad"
                value={l.quantity}
                onChangeText={v => setLine(i, 'quantity', v)}
              />
              <Input
                label="Rate ₹"
                keyboardType="decimal-pad"
                value={l.unitPrice}
                onChangeText={v => setLine(i, 'unitPrice', v)}
              />
            </Pair>
            <Input
              label="GST %"
              keyboardType="decimal-pad"
              value={l.gstPercent}
              onChangeText={v => setLine(i, 'gstPercent', v)}
            />
            {lines.length > 1 && (
              <Btn
                small
                light
                label="Remove"
                icon={<Trash2 size={13} color={C.black} />}
                onPress={() => setLines(ls => ls.filter((_, j) => j !== i))}
              />
            )}
          </RCard>
        ))}
        <View style={{ marginBottom: 14 }}>
          <Btn
            light
            small
            label="Add line"
            icon={<Plus size={13} color={C.black} />}
            onPress={() => setLines(ls => [...ls, newLine()])}
          />
        </View>
        <Pair>
          <Input
            label="Discount (₹)"
            keyboardType="decimal-pad"
            value={discount}
            onChangeText={setDiscount}
          />
          <Input
            label="Coupon"
            autoCapitalize="characters"
            value={coupon}
            onChangeText={v => setCoupon(v.toUpperCase())}
          />
        </Pair>
        <Pair>
          <Input
            label="Collect now (₹)"
            keyboardType="decimal-pad"
            value={payNow}
            placeholder={String(totals.total)}
            onChangeText={setPayNow}
          />
          <Select
            label="Method"
            options={METHODS}
            value={method}
            onChange={setMethod}
          />
        </Pair>
        <DateField
          label="Balance due by"
          value={dueDate}
          onChange={setDueDate}
        />
        <Totals
          rows={[
            ['Subtotal', inr(totals.sub, 2)],
            ...(totals.disc > 0
              ? [
                  ['Discount', `− ${inr(totals.disc, 2)}`, 'green'] as [
                    string,
                    string,
                    'green',
                  ],
                ]
              : []),
            ['GST', inr(totals.gst, 2)],
            ['Total', inr(totals.total, 2), 'bold'],
          ]}
        />
      </Sheet>
      <ExportSheet spec={exp} onClose={() => setExp(null)} />
    </Screen>
  );
}
