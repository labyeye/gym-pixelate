import React, { useState } from 'react';
import { Modal, Text, TouchableOpacity, View } from 'react-native';
import { Calendar, ChevronDown, ChevronUp, Clock, X } from 'lucide-react-native';
import { C, FONT, S } from '../theme';
import { Field } from './ui';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const p2 = (n: number) => String(n).padStart(2, '0');

// Same up/down spinner as NestHR's DatePickerField (no native date-picker library needed).
function Spin({
  label,
  value,
  min,
  max,
  onChange,
  format,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (v: number) => void;
  format?: (v: number) => string;
}) {
  const hit = { top: 10, bottom: 10, left: 10, right: 10 };
  return (
    <View style={{ flex: 1, alignItems: 'center', gap: 8 }}>
      <TouchableOpacity hitSlop={hit} onPress={() => onChange(value >= max ? min : value + 1)} style={{ padding: 6 }}>
        <ChevronUp size={24} color={C.primary} />
      </TouchableOpacity>
      <View
        style={{
          borderWidth: 2,
          borderColor: C.primary,
          borderRadius: 8,
          paddingVertical: 12,
          paddingHorizontal: 16,
          backgroundColor: '#EFF6FF',
          minWidth: 72,
          alignItems: 'center',
        }}
      >
        <Text style={{ fontFamily: FONT.bold, fontSize: 22, color: C.primary }}>
          {format ? format(value) : p2(value)}
        </Text>
      </View>
      <TouchableOpacity hitSlop={hit} onPress={() => onChange(value <= min ? max : value - 1)} style={{ padding: 6 }}>
        <ChevronDown size={24} color={C.primary} />
      </TouchableOpacity>
      <Text style={S.small}>{label}</Text>
    </View>
  );
}

function Popup({
  title,
  onCancel,
  onDone,
  children,
}: {
  title: string;
  onCancel: () => void;
  onDone: () => void;
  children: React.ReactNode;
}) {
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onCancel}>
      <View style={{ flex: 1, justifyContent: 'center', padding: 20, backgroundColor: 'rgba(0,0,0,0.5)' }}>
        <View style={{ backgroundColor: C.white, borderWidth: 2, borderColor: C.black, borderRadius: 8, overflow: 'hidden' }}>
          <View style={[S.rowBetween, { padding: 16, borderBottomWidth: 2, borderBottomColor: C.black }]}>
            <TouchableOpacity onPress={onCancel} hitSlop={10}>
              <X size={22} color={C.black} />
            </TouchableOpacity>
            <Text style={S.h3}>{title}</Text>
            <TouchableOpacity onPress={onDone} hitSlop={10}>
              <Text style={[S.h3, { color: C.primary }]}>Done</Text>
            </TouchableOpacity>
          </View>
          <View style={{ flexDirection: 'row', padding: 20, gap: 8, alignItems: 'center' }}>{children}</View>
        </View>
      </View>
    </Modal>
  );
}

const parseDate = (v?: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(v || '');
  if (!m) return null;
  return { y: +m[1], mo: +m[2], d: +m[3], ...parseTime(v) };
};
function parseTime(v?: string) {
  const m = /[ T](\d{2}):(\d{2})/.exec(v || '');
  return m ? { hh: +m[1], mm: +m[2] } : { hh: 0, mm: 0 };
}

const fmtShow = (v: string, withTime: boolean) => {
  const d = parseDate(v);
  if (!d) return '';
  const base = `${p2(d.d)} ${MONTHS[d.mo - 1]} ${d.y}`;
  return withTime ? `${base}, ${p2(d.hh)}:${p2(d.mm)}` : base;
};

/**
 * Tap-to-pick date (value 'YYYY-MM-DD') or date + time (value 'YYYY-MM-DD HH:mm') field.
 * `past` limits years to ≤ this year (birthdays), `future` to ≥ this year.
 */
export function DateField({
  label,
  required,
  hint,
  value,
  onChange,
  withTime,
  past,
  future,
}: {
  label: string;
  required?: boolean;
  hint?: string;
  value?: string;
  onChange: (v: string) => void;
  withTime?: boolean;
  past?: boolean;
  future?: boolean;
}) {
  const now = new Date();
  const thisYear = now.getFullYear();
  const minY = future ? thisYear : thisYear - (past ? 100 : 30);
  const maxY = past ? thisYear : thisYear + 30;
  const cur = parseDate(value);
  const [open, setOpen] = useState(false);
  const [y, setY] = useState(thisYear);
  const [mo, setMo] = useState(1);
  const [d, setD] = useState(1);
  const [hh, setHh] = useState(0);
  const [mm, setMm] = useState(0);

  const show = () => {
    const c = cur || { y: Math.min(Math.max(thisYear, minY), maxY), mo: now.getMonth() + 1, d: now.getDate(), hh: now.getHours(), mm: now.getMinutes() };
    setY(Math.min(Math.max(c.y, minY), maxY));
    setMo(c.mo);
    setD(c.d);
    setHh(c.hh);
    setMm(c.mm);
    setOpen(true);
  };
  const done = () => {
    const day = Math.min(d, new Date(y, mo, 0).getDate());
    onChange(`${y}-${p2(mo)}-${p2(day)}${withTime ? ` ${p2(hh)}:${p2(mm)}` : ''}`);
    setOpen(false);
  };

  return (
    <Field label={label} required={required} hint={hint}>
      <TouchableOpacity activeOpacity={0.8} onPress={show} style={[S.input, { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }]}>
        <Text style={{ fontFamily: FONT.medium, fontSize: 14, color: cur ? C.black : '#9CA3AF' }}>
          {cur ? fmtShow(value!, !!withTime) : `Select ${label.toLowerCase()}`}
        </Text>
        {cur && !required ? (
          <TouchableOpacity hitSlop={10} onPress={() => onChange('')}>
            <X size={16} color="#6B7280" />
          </TouchableOpacity>
        ) : (
          <Calendar size={16} color="#6B7280" />
        )}
      </TouchableOpacity>
      {open && (
        <Popup title={label} onCancel={() => setOpen(false)} onDone={done}>
          <Spin label="Day" value={d} min={1} max={new Date(y, mo, 0).getDate()} onChange={setD} />
          <Spin label="Month" value={mo} min={1} max={12} onChange={setMo} format={v => MONTHS[v - 1]} />
          <Spin label="Year" value={y} min={minY} max={maxY} onChange={setY} format={String} />
          {withTime && (
            <>
              <Spin label="Hour" value={hh} min={0} max={23} onChange={setHh} />
              <Spin label="Min" value={mm} min={0} max={59} onChange={setMm} />
            </>
          )}
        </Popup>
      )}
    </Field>
  );
}

/** Tap-to-pick time of day, value 'HH:MM'. */
export function TimeField({
  label,
  required,
  value,
  onChange,
}: {
  label: string;
  required?: boolean;
  value?: string;
  onChange: (v: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [hh, setHh] = useState(9);
  const [mm, setMm] = useState(0);
  const ok = /^\d{2}:\d{2}$/.test(value || '');
  const show = () => {
    const t = ok ? value!.split(':').map(Number) : [9, 0];
    setHh(t[0]);
    setMm(t[1]);
    setOpen(true);
  };
  return (
    <Field label={label} required={required}>
      <TouchableOpacity activeOpacity={0.8} onPress={show} style={[S.input, { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }]}>
        <Text style={{ fontFamily: FONT.medium, fontSize: 14, color: ok ? C.black : '#9CA3AF' }}>{ok ? value : `Select ${label.toLowerCase()}`}</Text>
        {ok && !required ? (
          <TouchableOpacity hitSlop={10} onPress={() => onChange('')}>
            <X size={16} color="#6B7280" />
          </TouchableOpacity>
        ) : (
          <Clock size={16} color="#6B7280" />
        )}
      </TouchableOpacity>
      {open && (
        <Popup
          title={label}
          onCancel={() => setOpen(false)}
          onDone={() => {
            onChange(`${p2(hh)}:${p2(mm)}`);
            setOpen(false);
          }}
        >
          <Spin label="Hour" value={hh} min={0} max={23} onChange={setHh} />
          <Text style={[S.h2, { marginTop: -20 }]}>:</Text>
          <Spin label="Minute" value={mm} min={0} max={59} onChange={setMm} />
        </Popup>
      )}
    </Field>
  );
}
