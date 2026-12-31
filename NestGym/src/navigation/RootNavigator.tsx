import React, { useEffect, useRef, useState } from 'react';
import { API_BASE_URL as TRACK_BASE } from '../config/env';
import {
  initUsageTracker,
  setUsageIdentity,
  trackNavState,
} from '../utils/usageTracker';
import { Image, Text, View } from 'react-native';
import { NavigationContainer, createNavigationContainerRef } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import CustomTabBar from '../components/common/CustomTabBar';
import { useAuth } from '../contexts/AuthContext';
import { C, FONT } from '../theme';
import Pop from '../components/motion/Pop';
import FadeInUp from '../components/motion/FadeInUp';
import { canOpen } from './navConfig';
import SecurityScreen from '../screens/SecurityScreen';
import LoginScreen from '../screens/auth/LoginScreen';
import ForgotPasswordScreen from '../screens/auth/ForgotPasswordScreen';
import IntroOnboardingScreen from '../screens/auth/IntroOnboardingScreen';
import OnboardingScreen from '../screens/OnboardingScreen';
import WelcomeScreen from '../screens/WelcomeScreen';
import DashboardScreen from '../screens/DashboardScreen';
import MembersScreen from '../screens/MembersScreen';
import MemberProfileScreen from '../screens/MemberProfileScreen';
import InvoicesScreen from '../screens/InvoicesScreen';
import MembershipsScreen from '../screens/MembershipsScreen';
import InvoiceDetailScreen from '../screens/InvoiceDetailScreen';
import ReportsScreen from '../screens/ReportsScreen';
import SettingsScreen from '../screens/SettingsScreen';
import SupportScreen from '../screens/SupportScreen';
import VaultScreen from '../screens/VaultScreen';
import TrashScreen from '../screens/TrashScreen';
import SubscriptionScreen from '../screens/SubscriptionScreen';
import CreditsScreen from '../screens/CreditsScreen';
import MemberPortalScreen from '../screens/MemberPortalScreen';
import MoreScreen from '../screens/MoreScreen';
import {
  AnnouncementsScreen,
  CouponsScreen,
  EquipmentScreen,
  ExpensesScreen,
  LockersScreen,
  MeasurementsScreen,
  PlansScreen,
} from '../screens/gym/Resources';
import { StaffScreen, TrainersScreen } from '../screens/gym/TeamScreens';
import MyAttendanceScreen from '../screens/gym/MyAttendanceScreen';
import MyProfileScreen from '../screens/gym/MyProfileScreen';
import {
  ClassesScreen,
  PersonalTrainingScreen,
} from '../screens/gym/TrainingScreens';
import WorkoutDietScreen from '../screens/gym/WorkoutDietScreen';
import PosScreen from '../screens/gym/PosScreen';

initUsageTracker(TRACK_BASE);
const navRef = createNavigationContainerRef();

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();

// Screens reachable from the "More" menu, keyed by the route name in navConfig.
// (Members / Invoices are bottom tabs, so they are not repeated here.)
const MORE_SCREENS: Record<string, React.ComponentType<any>> = {
  Lockers: LockersScreen,
  Classes: ClassesScreen,
  PersonalTraining: PersonalTrainingScreen,
  WorkoutDiet: WorkoutDietScreen,
  Measurements: MeasurementsScreen,
  Trainers: TrainersScreen,
  Pos: PosScreen,
  Coupons: CouponsScreen,
  Reports: ReportsScreen,
  Expenses: ExpensesScreen,
  Staff: StaffScreen,
  MyAttendance: MyAttendanceScreen,
  Equipment: EquipmentScreen,
  Plans: PlansScreen,
  Announcements: AnnouncementsScreen,
  Subscription: SubscriptionScreen,
  Credits: CreditsScreen,
  Support: SupportScreen,
  Vault: VaultScreen,
  Trash: TrashScreen,
  Settings: SettingsScreen,
  Security: SecurityScreen,
};

function Tabs() {
  const { user, modules } = useAuth();
  const role = user!.role;
  const tabs: [string, string, React.ComponentType<any>][] = [
    [
      'Dashboard',
      'Home',
      ['trainer', 'receptionist', 'accountant'].includes(role)
        ? MyProfileScreen
        : DashboardScreen,
    ],
    ...(canOpen(role, 'Members', modules)
      ? [['Members', 'Members', MembersScreen] as any]
      : []),
    ...(canOpen(role, 'Invoices', modules)
      ? [['Invoices', 'Billing', InvoicesScreen] as any]
      : []),
    ['More', 'More', MoreScreen],
  ];
  // staff with self-attendance on get it as the raised centre button (like NestHR employees)
  const staffRole = ['trainer', 'receptionist', 'accountant'].includes(role);
  const selfAtt =
    (modules as any)?.[role === 'trainer' ? 'trainerAttendance' : 'staffAttendance'] === true;
  if (staffRole && selfAtt)
    tabs.splice(Math.min(2, tabs.length - 1), 0, [
      'MyAttendance',
      'Attendance',
      MyAttendanceScreen,
    ]);
  // Membership status sits in the raised centre button (needs 5 tabs for the notch); Plans live in More
  if (!(staffRole && selfAtt) && canOpen(role, 'Memberships', modules))
    tabs.splice(Math.min(2, tabs.length - 1), 0, [
      'Memberships',
      'Status',
      MembershipsScreen,
    ]);
  return (
    <Tab.Navigator
      tabBar={props => <CustomTabBar {...props} />}
      screenOptions={{ headerShown: false }}
    >
      {tabs.map(([name, label, comp]) => (
        <Tab.Screen
          key={name}
          name={name}
          component={comp}
          options={{ tabBarLabel: label }}
        />
      ))}
    </Tab.Navigator>
  );
}

export default function RootNavigator() {
  const { user, tenant, modules, isAuthenticated, isLoading } = useAuth();
  setUsageIdentity(user);
  // new owners finish the onboarding wizard (gym details) before anything else,
  // then see the welcome page once
  const needsOnboarding =
    isAuthenticated &&
    user?.role === 'gym_owner' &&
    !!tenant &&
    tenant.onboarded === false;
  const wasOnboarding = useRef(false);
  const [welcome, setWelcome] = useState(false);
  useEffect(() => {
    if (needsOnboarding) wasOnboarding.current = true;
    else if (wasOnboarding.current && isAuthenticated) {
      wasOnboarding.current = false;
      setWelcome(true);
    }
  }, [needsOnboarding, isAuthenticated]);
  if (isLoading) {
    return (
      <View
        style={{
          flex: 1,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: '#F0F6FF',
        }}
      >
        <Pop>
          <Image
            source={require('../assets/logo_long.png')}
            style={{ width: 220, height: 80 }}
            resizeMode="contain"
          />
        </Pop>
        <FadeInUp delay={300} distance={10}>
          <Text
            style={{
              fontFamily: FONT.bold,
              marginTop: 6,
              color: C.black,
              fontSize: 12,
              textTransform: 'uppercase',
            }}
          >
            Loading…
          </Text>
        </FadeInUp>
      </View>
    );
  }
  return (
    <NavigationContainer
      ref={navRef}
      onReady={() => trackNavState(navRef.getRootState())}
      onStateChange={trackNavState}
    >
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        {!isAuthenticated ? (
          <>
            <Stack.Screen
              name="IntroOnboarding"
              component={IntroOnboardingScreen}
            />
            <Stack.Screen name="Login" component={LoginScreen} />
            <Stack.Screen
              name="ForgotPassword"
              component={ForgotPasswordScreen}
            />
          </>
        ) : needsOnboarding ? (
          <Stack.Screen name="Onboarding" component={OnboardingScreen} />
        ) : welcome ? (
          <Stack.Screen name="Welcome">
            {() => <WelcomeScreen onDone={() => setWelcome(false)} />}
          </Stack.Screen>
        ) : user!.role === 'member' ? (
          <Stack.Screen name="Portal" component={MemberPortalScreen} />
        ) : (
          <>
            <Stack.Screen name="Main" component={Tabs} />
            {Object.entries(MORE_SCREENS)
              .filter(
                ([route]) =>
                  route === 'Settings' ||
                  route === 'Support' ||
                  route === 'Security' ||
                  canOpen(user!.role, route, modules),
              )
              .map(([route, comp]) => (
                <Stack.Screen key={route} name={route} component={comp} />
              ))}
            <Stack.Screen
              name="MemberProfile"
              component={MemberProfileScreen}
            />
            {/* staff's own pages (profile, salary, leaves…) opened from their home */}
            <Stack.Screen name="MySection" component={MyProfileScreen} />
            <Stack.Screen
              name="InvoiceDetail"
              component={InvoiceDetailScreen}
            />
          </>
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
}
