import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { RotateCcw } from 'lucide-react-native';
import { request } from '../api/api';
import { useFetch } from '../hooks/useFetch';
import { fmtDate } from '../utils/format';
import { Avatar } from '../components/PhotoPicker';
import {
  Btn,
  Empty,
  Loader,
  Pill,
  Screen,
  Tabs,
  notify,
} from '../components/ui';
import { confirmAsync } from '../components/AppAlert';
import CompactRow, { TableFoot, TableHead } from '../components/DetailsReveal';

const KINDS = [
  { id: '', label: 'All' },
  { id: 'members', label: 'Members' },
  { id: 'plans', label: 'Plans' },
  { id: 'products', label: 'Products' },
];
const NOUN: Record<string, string> = {
  members: 'Member',
  plans: 'Plan',
  products: 'Product',
};

/** Recycle bin (same as web Settings > Recycle bin): soft-deleted members, plans and products, with Restore. */
export default function TrashScreen() {
  const [kind, setKind] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const { data, loading, reload } = useFetch(() => request<any>('/trash'), []);
  const all: any[] = Object.entries((data?.data || {}) as Record<string, any[]>)
    .flatMap(([k, rows]) => rows.map(r => ({ ...r, kind: k })))
    .filter(r => !kind || r.kind === kind)
    .sort((a, b) => +new Date(b.deletedAt) - +new Date(a.deletedAt));

  const restore = async (r: any) => {
    const ok = await confirmAsync({
      title: `Restore ${r.name}?`,
      message: `This ${NOUN[r.kind].toLowerCase()} comes back with all its history.`,
      confirmText: 'Restore',
    });
    if (!ok) return;
    try {
      setBusy(r._id);
      await request(`/trash/${r.kind}/${r._id}/restore`, { method: 'POST' });
      notify.success('Restored', r.name);
      reload();
    } catch (e: any) {
      notify.error('Could not restore', e.message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <Screen
      title="Recycle Bin"
      back
      refreshing={loading && !!data}
      onRefresh={reload}
    >
      <Text style={{ fontSize: 12, color: '#475569', marginBottom: 8 }}>
        Deleted members, plans and products stay here so you can bring them
        back.
      </Text>
      <Tabs value={kind} onChange={setKind} tabs={KINDS} />
      {loading && !data ? (
        <Loader />
      ) : all.length === 0 ? (
        <Empty text="Nothing deleted" />
      ) : (
        <>
          <TableHead label="Deleted item" />
          {all.map(r => (
            <CompactRow
              key={r._id}
              avatar={<Avatar name={r.name || '?'} size={32} round />}
              title={r.name || '—'}
              sub={`${NOUN[r.kind]} · deleted ${fmtDate(r.deletedAt)}`}
              status={<Pill value="deleted" tone="red" />}
              right={
                <Btn
                  small
                  label={busy === r._id ? '…' : 'Restore'}
                  icon={<RotateCcw />}
                  onPress={() => restore(r)}
                />
              }
              rows={[
                ['Type', NOUN[r.kind]],
                ['Code', r.memberCode || r.sku],
                ['Price', r.price != null ? `₹${r.price}` : ''],
                ['Deleted on', fmtDate(r.deletedAt)],
              ]}
            />
          ))}
          <TableFoot />
        </>
      )}
      <View style={{ height: 24 }} />
    </Screen>
  );
}
