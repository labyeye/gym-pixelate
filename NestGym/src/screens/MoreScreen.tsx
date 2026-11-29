import React, { useState } from 'react';
import {
  Image,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { ChevronRight, LogOut, Search, Star, User } from 'lucide-react-native';
import { useAuth } from '../contexts/AuthContext';
import { navGroupsForRole } from '../navigation/navConfig';
import { C, FONT } from '../theme';
import { Screen } from '../components/ui';
import { showAlert } from '../components/AppAlert';

const DESC: Record<string, string> = {
  Members: 'Profiles, plans & dues',
  Plans: 'Fees & membership plans',
  Lockers: 'Assign & track lockers',
  Classes: 'Group class schedule',
  PersonalTraining: 'PT packages & sessions',
  WorkoutDiet: 'Workout & diet plans',
  Measurements: 'Body progress tracking',
  Trainers: 'Trainer team & clients',
  Invoices: 'Bills, payments & refunds',
  Pos: 'Sell products at the desk',
  Coupons: 'Offers & discount codes',
  Reports: 'Revenue, dues & renewals',
  Expenses: 'Track gym spending',
  Staff: 'Staff, salary & payroll',
  Equipment: 'Machines & service due',
  Announcements: 'Notices for members',
  Subscription: 'Your NestGym plan',
  Credits: 'WhatsApp balance & usage',
  Trash: 'Restore deleted members, plans & products',
  Security: 'Password, 2FA & devices',
  Settings: 'Gym & app configuration',
};
const COLORS = [
  C.primary,
  C.secondary,
  '#00C48C',
  '#A855F7',
  '#14B8A6',
  '#000000',
];

export default function MoreScreen() {
  const nav = useNavigation<any>();
  const { user, tenant, modules, logout } = useAuth();
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const sections = navGroupsForRole(user!.role, modules)
    .filter(g => g.label !== 'Overview')
    .map(g => ({
      ...g,
      items: g.items.filter(
        i =>
          !q ||
          i.title.toLowerCase().includes(q) ||
          (DESC[i.route] || '').toLowerCase().includes(q),
      ),
    }))
    .filter(g => g.items.length);

  const confirmLogout = () =>
    showAlert('Logout', 'Are you sure?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Logout', style: 'destructive', onPress: () => logout() },
    ]);

  return (
    <Screen
      title="More"
      search={{
        value: query,
        onChange: setQuery,
        placeholder: 'Search features…',
      }}
    >
      {/* Compact profile hero (NestLeads style) */}
      <View style={styles.hero}>
        <View>
          <View style={styles.avatar}>
            {user?.avatar ? (
              <Image source={{ uri: user.avatar }} style={styles.avatarImg} />
            ) : (
              <Text style={styles.avatarText}>
                {(user?.name || 'U')[0].toUpperCase()}
              </Text>
            )}
          </View>
          <View style={styles.starBadge}>
            <Star size={11} color="#000" fill="#000" />
          </View>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.name} numberOfLines={1}>
            {user?.name || 'User'}
          </Text>
          <Text style={styles.email} numberOfLines={1}>
            {user?.email || tenant?.name || 'NestGym'}
          </Text>
          <View style={styles.rolePill}>
            <Text style={styles.roleText}>
              {(user?.role || '').replace(/_/g, ' ').toUpperCase()}
            </Text>
          </View>
        </View>
        <TouchableOpacity
          style={[styles.iconBtn, { backgroundColor: '#eff6ff' }]}
          onPress={() => nav.navigate('Settings')}
          accessibilityLabel="Settings"
        >
          <User size={18} color={C.primary} />
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.iconBtn, { backgroundColor: '#fef2f2' }]}
          onPress={confirmLogout}
          accessibilityLabel="Logout"
        >
          <LogOut size={18} color={C.danger} />
        </TouchableOpacity>
      </View>

      {/* Grouped list cards (NestLeads style) */}
      {sections.map((g, gi) => {
        const color = COLORS[gi % COLORS.length];
        return (
          <View key={g.label} style={{ marginBottom: 22 }}>
            <View style={styles.sectionHead}>
              <View style={[styles.sectionBar, { backgroundColor: color }]} />
              <Text style={styles.sectionTitle}>{g.label}</Text>
              <View style={styles.sectionLine} />
              <Text style={styles.sectionCount}>{g.items.length}</Text>
            </View>
            <View style={styles.listCard}>
              {g.items.map((it, idx) => (
                <TouchableOpacity
                  key={it.route}
                  style={[
                    styles.listRow,
                    idx < g.items.length - 1 && styles.listRowDivider,
                  ]}
                  activeOpacity={0.7}
                  onPress={() => nav.navigate(it.route)}
                >
                  <View style={styles.listIcon}>
                    <it.icon size={22} color={color} />
                  </View>
                  <Text style={styles.listLabel} numberOfLines={1}>
                    {it.title}
                  </Text>
                  <ChevronRight size={18} color="#6B7280" />
                </TouchableOpacity>
              ))}
            </View>
          </View>
        );
      })}

      {sections.length === 0 && (
        <View style={{ alignItems: 'center', paddingVertical: 40, gap: 8 }}>
          <Search size={36} color="#cbd5e1" />
          <Text
            style={{ fontFamily: FONT.bold, fontSize: 14, color: '#64748b' }}
          >
            No features match "{query}"
          </Text>
        </View>
      )}
      <Text style={styles.version}>NestGym v1.0.0</Text>
    </Screen>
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
  hero: {
    ...box,
    backgroundColor: '#fff',
    padding: 14,
    marginBottom: 22,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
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
  avatarImg: { width: '100%', height: '100%' },
  starBadge: {
    position: 'absolute',
    bottom: -4,
    right: -4,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#FFDE00',
    borderWidth: 2,
    borderColor: '#000',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: '#fff', fontSize: 22, fontFamily: FONT.bold },
  iconBtn: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#000',
    borderRadius: 8,
  },
  listCard: { ...box, backgroundColor: '#fff', overflow: 'hidden' },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  listRowDivider: { borderBottomWidth: 1, borderBottomColor: '#E5E7EB' },
  listIcon: { width: 28, alignItems: 'center', justifyContent: 'center' },
  listLabel: { flex: 1, fontSize: 15, fontFamily: FONT.medium, color: '#000' },
  sectionBar: { width: 4, height: 16, borderRadius: 2 },
  sectionCount: { fontSize: 11, fontFamily: FONT.bold, color: '#6B7280' },
  name: { fontSize: 16, fontFamily: FONT.bold, color: '#000' },
  email: {
    fontSize: 12,
    color: '#64748b',
    fontFamily: FONT.semiBold,
    marginTop: 2,
  },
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
  sectionHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 10,
  },
  sectionTitle: {
    fontSize: 13,
    fontFamily: FONT.bold,
    color: '#000',
    letterSpacing: 0.3,
  },
  sectionLine: { flex: 1, height: 1, backgroundColor: '#E5E7EB' },
  version: {
    textAlign: 'center',
    fontSize: 11,
    color: C.textLight,
    fontFamily: FONT.medium,
  },
});
