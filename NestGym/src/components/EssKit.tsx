// Owner-dashboard look (DashboardScreen / MoreScreen) for the member app and the staff home: one overview card
// with tabs, two money cards, plain list panels and grouped menu rows. Owner screens keep their own copies.
import React, { useState } from 'react';
import {
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { ChevronRight } from 'lucide-react-native';
import { C, FONT, S } from '../theme';
import FadeInUp from './motion/FadeInUp';
import AnimatedNumber from './motion/AnimatedNumber';

type Icon = React.ComponentType<{ size?: number; color?: string }>;

export const SectionLabel = ({ children }: { children: React.ReactNode }) => (
  <Text style={styles.sectionLabel}>{children}</Text>
);

/** Owner "Overview" card: pill tabs on top, one big number underneath. */
export function OverviewCard({
  items,
}: {
  items: {
    label: string;
    title: string;
    sub: string;
    value: number;
    suffix?: string;
    icon: Icon;
    color: string;
    onPress?: () => void;
  }[];
}) {
  const [tab, setTab] = useState(0);
  const t = items[Math.min(tab, items.length - 1)];
  if (!t) return null;
  const Ico = t.icon;
  return (
    <FadeInUp style={styles.todayCard}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
        {items.map((it, i) => {
          const on = it === t;
          return (
            <TouchableOpacity
              key={it.label}
              activeOpacity={0.8}
              onPress={() => setTab(i)}
              style={[styles.todayTab, on && { backgroundColor: it.color, borderColor: C.black }]}
            >
              <Text style={[styles.todayTabText, on && { color: C.white }]}>{it.label}</Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
      <TouchableOpacity activeOpacity={0.85} disabled={!t.onPress} onPress={t.onPress} style={styles.todayBody}>
        <View style={[styles.todayIcon, { backgroundColor: t.color + '1A', borderColor: t.color }]}>
          <Ico size={20} color={t.color} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.todayLabel}>{t.title}</Text>
          <View style={styles.todayNumRow}>
            {Number.isInteger(t.value) ? (
              <AnimatedNumber key={t.label} style={[styles.todayNum, { color: t.color }]} value={t.value} />
            ) : (
              // AnimatedNumber rounds; 72.5 kg must stay 72.5
              <Text style={[styles.todayNum, { color: t.color }]}>{t.value}</Text>
            )}
            {!!t.suffix && <Text style={[styles.todayNum, { color: t.color }]}>{t.suffix}</Text>}
            <Text style={styles.todayOf}>{t.sub}</Text>
          </View>
        </View>
      </TouchableOpacity>
    </FadeInUp>
  );
}

/** Owner "Collected today / This month" pair. */
export function MoneyCards({
  items,
}: {
  items: { label: string; value: string; color: string; onPress?: () => void }[];
}) {
  return (
    <View style={{ flexDirection: 'row', marginTop: 10 }}>
      {items.map((p, i) => (
        <FadeInUp key={p.label} delay={140 + i * 70} style={styles.payCard}>
          <TouchableOpacity disabled={!p.onPress} onPress={p.onPress} activeOpacity={0.85}>
            <Text style={styles.payLabel}>{p.label}</Text>
            <Text style={[styles.payValue, { color: p.color }]} numberOfLines={1} adjustsFontSizeToFit>
              {p.value}
            </Text>
          </TouchableOpacity>
        </FadeInUp>
      ))}
    </View>
  );
}

/** Owner list row: bold left text, small right text. */
export function ListRow({
  left,
  right,
  color,
  onPress,
}: {
  left: string;
  right?: string;
  color?: string;
  onPress?: () => void;
}) {
  return (
    <TouchableOpacity disabled={!onPress} onPress={onPress} style={[S.rowBetween, styles.listRow]}>
      <Text style={[S.body, { flex: 1, fontFamily: FONT.bold }]} numberOfLines={1}>
        {left}
      </Text>
      {!!right && <Text style={[S.small, { color: color || C.black, maxWidth: '55%' }]} numberOfLines={1}>{right}</Text>}
    </TouchableOpacity>
  );
}

/** More-screen profile card: avatar, name, one line, role pill, optional buttons on the right. */
export function MiniHero({
  avatar,
  name,
  sub,
  pill,
  right,
}: {
  avatar?: string;
  name: string;
  sub?: string;
  pill?: string;
  right?: React.ReactNode;
}) {
  return (
    <View style={styles.hero}>
      <View style={styles.avatar}>
        {avatar ? (
          <Image source={{ uri: avatar }} style={{ width: '100%', height: '100%' }} />
        ) : (
          <Text style={styles.avatarText}>{(name || 'U')[0].toUpperCase()}</Text>
        )}
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.heroName} numberOfLines={1}>
          {name}
        </Text>
        {!!sub && (
          <Text style={styles.heroSub} numberOfLines={1}>
            {sub}
          </Text>
        )}
        {!!pill && (
          <View style={styles.rolePill}>
            <Text style={styles.roleText}>{pill.toUpperCase()}</Text>
          </View>
        )}
      </View>
      {right}
    </View>
  );
}

const GROUP_COLORS = [C.primary, C.secondary, '#00C48C', '#A855F7'];

/** More-screen grouped list: coloured section bar, rows with icon + chevron. */
export function MenuList({
  groups,
}: {
  groups: { label: string; items: { title: string; icon: Icon; onPress: () => void; danger?: boolean }[] }[];
}) {
  return (
    <>
      {groups
        .filter(g => g.items.length)
        .map((g, gi) => {
          const color = GROUP_COLORS[gi % GROUP_COLORS.length];
          return (
            <View key={g.label} style={{ marginBottom: 22 }}>
              <View style={styles.sectionHead}>
                <View style={[styles.sectionBar, { backgroundColor: color }]} />
                <Text style={styles.sectionTitle}>{g.label}</Text>
                <View style={styles.sectionLine} />
              </View>
              <View style={styles.listCard}>
                {g.items.map((it, i) => (
                  <TouchableOpacity
                    key={it.title}
                    style={[styles.menuRow, i < g.items.length - 1 && styles.menuDivider]}
                    activeOpacity={0.7}
                    onPress={it.onPress}
                  >
                    <View style={{ width: 28, alignItems: 'center' }}>
                      <it.icon size={22} color={it.danger ? C.danger : color} />
                    </View>
                    <Text style={[styles.menuLabel, it.danger && { color: C.danger }]} numberOfLines={1}>
                      {it.title}
                    </Text>
                    <ChevronRight size={18} color="#6B7280" />
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          );
        })}
    </>
  );
}

/** Orange / red strip on top of the home screen (same as the owner's trial banner). */
export function Banner({ text, tone = 'warn', onPress }: { text: string; tone?: 'warn' | 'bad'; onPress?: () => void }) {
  return (
    <TouchableOpacity
      disabled={!onPress}
      onPress={onPress}
      style={[styles.banner, { backgroundColor: tone === 'bad' ? '#FEE2E2' : '#FFF1E6' }]}
    >
      <Text style={S.body}>{text}</Text>
    </TouchableOpacity>
  );
}

const box = {
  borderWidth: 2,
  borderRadius: 8,
  borderRightWidth: 4,
  borderBottomWidth: 4,
  borderRightColor: '#0A0A0A',
  borderBottomColor: '#0A0A0A',
  borderColor: '#000',
} as const;

const styles = StyleSheet.create({
  sectionLabel: {
    fontSize: 11,
    fontWeight: '400',
    textTransform: 'uppercase',
    color: C.textMuted,
    marginBottom: 10,
    marginTop: 10,
    letterSpacing: 0.5,
  },
  todayCard: {
    ...box,
    borderRightWidth: 5,
    borderBottomWidth: 5,
    backgroundColor: C.white,
    padding: 12,
    gap: 14,
    marginBottom: 8,
  },
  todayTab: {
    borderWidth: 2,
    borderColor: '#D1D5DB',
    borderRadius: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: C.white,
  },
  todayTabText: { fontFamily: FONT.bold, fontSize: 12, color: C.black },
  todayBody: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  todayIcon: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderRadius: 50,
  },
  todayLabel: { fontSize: 10, color: C.textMuted, textTransform: 'capitalize', letterSpacing: 0.6 },
  todayNumRow: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  todayNum: { fontSize: 34, fontWeight: '400', lineHeight: 40 },
  todayOf: { fontSize: 12, color: C.textMuted, flexShrink: 1 },
  payCard: { ...box, flex: 1, backgroundColor: C.white, padding: 16, marginBottom: 12, marginHorizontal: 4 },
  payLabel: { fontFamily: FONT.bold, fontSize: 12, color: C.black, textTransform: 'uppercase' },
  payValue: { fontFamily: FONT.bold, fontSize: 26, fontWeight: '400', marginVertical: 4 },
  listRow: { borderBottomWidth: 1, borderBottomColor: '#E5E7EB', paddingBottom: 6, gap: 8 },
  hero: { ...box, backgroundColor: '#fff', padding: 14, marginBottom: 22, flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: {
    width: 56,
    height: 56,
    backgroundColor: C.primary,
    borderWidth: 2,
    borderRightWidth: 4,
    borderBottomWidth: 4,
    borderRightColor: '#0A0A0A',
    borderBottomColor: '#0A0A0A',
    borderRadius: 50,
    borderColor: '#000',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarText: { color: '#fff', fontSize: 22, fontFamily: FONT.bold },
  heroName: { fontSize: 16, fontFamily: FONT.bold, color: '#000' },
  heroSub: { fontSize: 12, color: '#64748b', fontFamily: FONT.semiBold, marginTop: 2 },
  rolePill: {
    alignSelf: 'flex-start',
    marginTop: 8,
    backgroundColor: '#FFDE00',
    borderWidth: 2,
    borderColor: '#000',
    borderRadius: 4,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  roleText: { fontSize: 10, fontFamily: FONT.bold, color: '#000' },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 },
  sectionBar: { width: 4, height: 16, borderRadius: 2 },
  sectionTitle: { fontSize: 13, fontFamily: FONT.bold, color: '#000', letterSpacing: 0.3 },
  sectionLine: { flex: 1, height: 1, backgroundColor: '#E5E7EB' },
  listCard: { ...box, backgroundColor: '#fff', overflow: 'hidden' },
  menuRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 14, paddingVertical: 14 },
  menuDivider: { borderBottomWidth: 1, borderBottomColor: '#E5E7EB' },
  menuLabel: { flex: 1, fontSize: 15, fontFamily: FONT.medium, color: '#000' },
  banner: { ...box, padding: 12, marginBottom: 14 },
});
