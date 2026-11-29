import React, { useEffect, useState } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Check, FileSpreadsheet, FileText } from 'lucide-react-native';
import { C, FONT, S } from '../theme';
import { ExportCol, exportExcel, exportPdf } from '../utils/exporters';
import { Sheet, notify } from './ui';

export interface ExportSpec {
  /** file / document title, e.g. "Members" */
  name: string;
  cols: ExportCol[];
  /** fetches every row for the current filters */
  rows: () => Promise<any[]>;
}

/** Export popup: pick Excel or PDF, the data is fetched (all pages) and handed to the phone. */
export default function ExportSheet({
  spec,
  onClose,
}: {
  spec: ExportSpec | null;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState<'' | 'excel' | 'pdf'>('');
  // columns left out, remembered per export (same as the web)
  const [hidden, setHidden] = useState<string[]>([]);
  const storeKey = `nestgym-export-cols:${spec?.name || ''}`;
  useEffect(() => {
    if (!spec) return;
    AsyncStorage.getItem(storeKey)
      .then(v => setHidden(v ? JSON.parse(v) : []))
      .catch(() => setHidden([]));
  }, [spec, storeKey]);
  const saveHidden = (h: string[]) => {
    setHidden(h);
    AsyncStorage.setItem(storeKey, JSON.stringify(h)).catch(() => {});
  };
  const cols = (spec?.cols || []).filter(c => !hidden.includes(c.header));
  const toggle = (h: string) =>
    saveHidden(hidden.includes(h) ? hidden.filter(x => x !== h) : [...hidden, h]);

  const run = async (kind: 'excel' | 'pdf') => {
    if (!spec) return;
    if (!cols.length) return notify.error('Pick at least one column');
    setBusy(kind);
    try {
      const rows = await spec.rows();
      if (!rows.length)
        return notify.error(
          'Nothing to export',
          'There are no rows for the current filters.',
        );
      await (kind === 'excel' ? exportExcel : exportPdf)(
        spec.name,
        cols,
        rows,
      );
      onClose();
    } catch (e: any) {
      if (e?.message && !/cancel|dismiss/i.test(e.message))
        notify.error('Export failed', e.message);
    } finally {
      setBusy('');
    }
  };
  const Opt = ({ kind, icon: Icon, title, sub, color }: any) => (
    <TouchableOpacity
      disabled={!!busy}
      onPress={() => run(kind)}
      activeOpacity={0.8}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
        borderWidth: 2,
        borderColor: C.black,
        borderRadius: 8,
        borderRightWidth: 4,
        borderBottomWidth: 4,
        borderRightColor: '#0A0A0A',
        borderBottomColor: '#0A0A0A',
        padding: 14,
        marginBottom: 12,
        opacity: busy && busy !== kind ? 0.4 : 1,
      }}
    >
      <View
        style={{
          width: 44,
          height: 44,
          borderRadius: 8,
          borderWidth: 2,
          borderColor: color,
          backgroundColor: color + '1A',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Icon size={22} color={color} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={S.h3}>{busy === kind ? 'Preparing…' : title}</Text>
        <Text style={S.small}>{sub}</Text>
      </View>
    </TouchableOpacity>
  );
  return (
    <Sheet
      visible={!!spec}
      title={`Export ${spec?.name || ''}`}
      subtitle="Pick the columns, then a format"
      onClose={() => !busy && onClose()}
    >
      <View style={[S.rowBetween, { marginBottom: 8 }]}>
        <Text style={[S.label]}>
          Columns ({cols.length}/{spec?.cols.length || 0})
        </Text>
        <View style={{ flexDirection: 'row', gap: 14 }}>
          <Text
            style={[S.label, { color: C.primary }]}
            onPress={() => saveHidden([])}
          >
            All
          </Text>
          <Text
            style={[S.label, { color: C.primary }]}
            onPress={() => saveHidden((spec?.cols || []).map(c => c.header))}
          >
            None
          </Text>
        </View>
      </View>
      <View
        style={{
          flexDirection: 'row',
          flexWrap: 'wrap',
          gap: 8,
          marginBottom: 16,
        }}
      >
        {(spec?.cols || []).map(c => {
          const on = !hidden.includes(c.header);
          return (
            <TouchableOpacity
              key={c.header}
              onPress={() => toggle(c.header)}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 4,
                paddingHorizontal: 10,
                paddingVertical: 6,
                borderRadius: 16,
                borderWidth: 2,
                borderColor: on ? C.black : '#D1D5DB',
                backgroundColor: on ? C.primary : C.white,
              }}
            >
              {on && <Check size={12} color={C.white} />}
              <Text
                style={{
                  fontFamily: FONT.bold,
                  fontSize: 12,
                  color: on ? C.white : '#6B7280',
                }}
              >
                {c.header}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
      <Opt
        kind="excel"
        icon={FileSpreadsheet}
        title="Excel (.csv)"
        sub="Opens in Excel or Google Sheets"
        color="#00A070"
      />
      <Opt
        kind="pdf"
        icon={FileText}
        title="PDF"
        sub="Opens the print screen: choose “Save as PDF”"
        color={C.danger}
      />
      <Text style={[S.small, { fontFamily: FONT.medium }]}>
        Exports everything that matches your current search and filters, not
        just this page.
      </Text>
    </Sheet>
  );
}
