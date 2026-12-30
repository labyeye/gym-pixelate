import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Platform,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { ChevronDown, ChevronUp, EllipsisVertical } from 'lucide-react-native';
import { C, FONT } from '../theme';
import { Sheet } from './ui';

// Same expand animation as NestHR's Reveal: height + fade + slight slide.
function Reveal({
  open,
  children,
}: {
  open: boolean;
  children: React.ReactNode;
}) {
  const p = useRef(new Animated.Value(open ? 1 : 0)).current;
  const [h, setH] = useState(0);
  const [mounted, setMounted] = useState(open);
  useEffect(() => {
    if (open) setMounted(true);
    Animated.timing(p, {
      toValue: open ? 1 : 0,
      duration: 260,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start(({ finished }) => {
      if (finished && !open) setMounted(false);
    });
  }, [open, p]);
  if (!mounted) return null;
  return (
    <Animated.View
      style={{
        overflow: 'hidden',
        opacity: p,
        height: h
          ? p.interpolate({ inputRange: [0, 1], outputRange: [0, h] })
          : undefined,
      }}
    >
      <Animated.View
        style={{
          transform: [
            {
              translateY: p.interpolate({
                inputRange: [0, 1],
                outputRange: [-12, 0],
              }),
            },
          ],
        }}
        onLayout={e => setH(e.nativeEvent.layout.height)}
      >
        {children}
      </Animated.View>
    </Animated.View>
  );
}

/** Round tinted icon for rows that are not a person. */
export function RowIcon({ icon: Icon }: { icon: any }) {
  return (
    <View
      style={{
        width: 32,
        height: 32,
        borderRadius: 16,
        borderWidth: 2,
        borderColor: C.primary,
        backgroundColor: C.primary + '1A',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Icon size={16} color={C.primary} />
    </View>
  );
}

/** Text for the status column, e.g. an amount or "3d left". */
export const RowValue = ({
  children,
  color = C.black,
}: {
  children: React.ReactNode;
  color?: string;
}) => (
  <Text style={{ fontSize: 13, fontFamily: FONT.bold, color }}>{children}</Text>
);

/** NestHR table header: first column label, then Status; lines up with CompactRow. */
export function TableHead({
  label,
  second = 'Status',
}: {
  label: string;
  second?: string;
}) {
  const t = { fontSize: 10, color: '#64748B', letterSpacing: 0.6 };
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 10,
        paddingVertical: 8,
        marginTop: 8,
        backgroundColor: '#F1F5F9',
        borderWidth: 2,
        borderColor: C.black,
        borderTopLeftRadius: 8,
        borderTopRightRadius: 8,
      }}
    >
      <Text style={[t, { flex: 1 }]}>{label}</Text>
      <Text style={[t, { width: 140 }]}>{second}</Text>
    </View>
  );
}

export function TableFoot() {
  return (
    <View
      style={{
        height: 8,
        marginBottom: 8,
        backgroundColor: C.white,
        borderWidth: 2,
        borderTopWidth: 0,
        borderColor: C.black,
        borderBottomLeftRadius: 8,
        borderBottomRightRadius: 8,
      }}
    />
  );
}

export type RowAction = {
  label: string;
  onPress: () => void;
  color?: string;
  hidden?: boolean;
};

/**
 * NestHR EmployeesScreen phone row: photo + name + one detail + status + ⋮ menu + arrow.
 * Everything else lives in `rows`, shown in a 2-column panel when the arrow is tapped.
 */
export default function CompactRow({
  avatar,
  title,
  sub,
  status,
  rows,
  actions = [],
  onPress,
  right,
  children,
}: {
  right?: React.ReactNode;
  avatar?: React.ReactNode;
  title: string;
  sub?: string;
  status?: React.ReactNode;
  rows?: [string, React.ReactNode][];
  actions?: RowAction[];
  /** default: opens the details, or the menu when there are none */
  onPress?: () => void;
  /** extra content under the details, e.g. an input */
  children?: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [menu, setMenu] = useState(false);
  const shown = (rows || []).filter(([, v]) => v !== '' && v != null && v !== false);
  const acts = actions.filter(a => !a.hidden);
  const hasDetails = shown.length > 0 || !!children;
  return (
    <View
      style={{
        backgroundColor: C.white,
        borderLeftWidth: 2,
        borderRightWidth: 2,
        borderColor: C.black,
        borderBottomWidth: 1,
        borderBottomColor: '#E5E7EB',
      }}
    >
      <TouchableOpacity
        activeOpacity={0.85}
        onPress={
          onPress ||
          (() =>
            hasDetails
              ? setOpen(o => !o)
              : acts.length > 0 && setMenu(true))
        }
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
          padding: 10,
        }}
      >
        {avatar}
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text
            style={{ fontSize: 13, fontFamily: FONT.bold, color: C.black }}
            numberOfLines={2}
          >
            {title}
          </Text>
          {!!sub && (
            <Text style={{ fontSize: 11, color: '#64748B' }} numberOfLines={1}>
              {sub}
            </Text>
          )}
        </View>
        <View
          style={{
            minWidth: 140,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 6,
          }}
        >
          <View style={{ flex: 1, alignItems: 'flex-start' }}>{status}</View>
          {right}
          {acts.length > 0 && (
            <TouchableOpacity
              onPress={() => setMenu(true)}
              hitSlop={10}
              style={{
                width: 28,
                height: 28,
                alignItems: 'center',
                justifyContent: 'center',
              }}
              accessibilityLabel="More actions"
            >
              <EllipsisVertical size={18} color="#475569" />
            </TouchableOpacity>
          )}
          {hasDetails && (
            <TouchableOpacity
              onPress={() => setOpen(o => !o)}
              hitSlop={8}
              accessibilityLabel={open ? 'Hide details' : 'Show details'}
            >
              {open ? (
                <ChevronUp size={18} color={C.primary} />
              ) : (
                <ChevronDown size={18} color={C.primary} />
              )}
            </TouchableOpacity>
          )}
        </View>
      </TouchableOpacity>
      <Reveal open={open}>
        <View
          style={{
            flexDirection: 'row',
            flexWrap: 'wrap',
            gap: 12,
            padding: 12,
            backgroundColor: '#F8FAFC',
            borderTopWidth: 1,
            borderTopColor: '#E5E7EB',
          }}
        >
          {shown.map(([k, v]) => (
            <View
              key={k}
              style={{ width: '47%', gap: 4, alignItems: 'flex-start' }}
            >
              <Text
                style={{ fontSize: 9, color: '#64748B', letterSpacing: 0.6 }}
              >
                {k}
              </Text>
              {typeof v === 'string' || typeof v === 'number' ? (
                <Text style={{ fontSize: 12, color: C.black }}>{v}</Text>
              ) : (
                v
              )}
            </View>
          ))}
          {!!children && <View style={{ width: '100%' }}>{children}</View>}
        </View>
      </Reveal>
      <Sheet visible={menu} title={title} onClose={() => setMenu(false)}>
        {acts.map(a => (
          <TouchableOpacity
            key={a.label}
            onPress={() => {
              setMenu(false);
              // iOS drops a sheet that opens while this one is still closing
              setTimeout(a.onPress, Platform.OS === 'ios' ? 350 : 0);
            }}
            style={{
              paddingVertical: 14,
              borderBottomWidth: 1,
              borderBottomColor: '#E5E7EB',
            }}
          >
            <Text
              style={{
                fontSize: 15,
                fontFamily: FONT.bold,
                color: a.color || C.black,
              }}
            >
              {a.label}
            </Text>
          </TouchableOpacity>
        ))}
      </Sheet>
    </View>
  );
}
