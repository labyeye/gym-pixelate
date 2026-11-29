import React, { useEffect, useState } from 'react';
import {
  Image,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  BadgeCheck,
  ChevronDown,
  ChevronRight,
  Fingerprint,
  KeyRound,
  ListChecks,
  Lock,
  MonitorSmartphone,
  ShieldCheck,
  Smartphone,
  Trash2,
  UserX,
} from 'lucide-react-native';
import { Passkey } from 'react-native-passkey';
import { authAPI, setToken } from '../api/api';
import { useFetch } from '../hooks/useFetch';
import { useAuth } from '../contexts/AuthContext';
import { C, FONT, S } from '../theme';
import { Btn, Input, Loader, Screen, brut, notify } from '../components/ui';
import { disableLock, enableLock, lockEnabled } from '../security/appLock';
import PasswordChecklist from '../components/PasswordChecklist';
import { fmtDate, fmtDateTime } from '../utils/format';
import { showAlert } from '../components/AppAlert';

/** One settings row: icon, title, one-line status; tap to show its controls. */
function Section({
  icon: Icon,
  title,
  status,
  ok,
  danger,
  open,
  onToggle,
  last,
  children,
}: {
  icon: any;
  title: string;
  status?: string;
  ok?: boolean;
  danger?: boolean;
  open: boolean;
  onToggle: () => void;
  last?: boolean;
  children: React.ReactNode;
}) {
  const tint = danger ? C.danger : C.primary;
  return (
    <View style={[!last && st.divider]}>
      <TouchableOpacity
        style={st.row}
        activeOpacity={0.7}
        onPress={onToggle}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
      >
        <View style={[st.icon, { backgroundColor: tint + '14' }]}>
          <Icon size={18} color={tint} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[st.title, danger && { color: C.danger }]}>{title}</Text>
          {!!status && (
            <Text
              style={[
                st.status,
                ok === true && { color: '#15803D' },
                ok === false && { color: '#C2410C' },
              ]}
              numberOfLines={1}
            >
              {status}
            </Text>
          )}
        </View>
        {open ? (
          <ChevronDown size={18} color="#6B7280" />
        ) : (
          <ChevronRight size={18} color="#6B7280" />
        )}
      </TouchableOpacity>
      {open && <View style={st.body}>{children}</View>}
    </View>
  );
}

const Hint = ({ children }: { children: React.ReactNode }) => (
  <Text style={st.hint}>{children}</Text>
);

// Account security for the signed-in user: verification, app lock, 2FA, backup codes, passkeys, password, devices.
export default function SecurityScreen() {
  const me = useFetch(async () => ((await authAPI.getMe()) as any).data, []);
  const u: any = me.data || {};
  const codes = useFetch(
    async () => ((await authAPI.backupCodesStatus()) as any).data,
    [u.twoFactorEnabled],
    !!u.twoFactorEnabled,
  );
  const passkeys = useFetch(
    async () => ((await authAPI.passkeyList()) as any).data as any[],
    [],
  );
  const sessions = useFetch(
    async () => ((await authAPI.sessions()) as any).data as any[],
    [],
  );

  const { logout } = useAuth();
  const [openKey, setOpenKey] = useState<string | null>(null);
  const toggle = (k: string) => () => setOpenKey(o => (o === k ? null : k));
  const [delPw, setDelPw] = useState('');
  const [busy, setBusy] = useState('');
  const [lockOn, setLockOn] = useState(false);
  useEffect(() => {
    lockEnabled().then(setLockOn);
  }, []);
  const act = async (key: string, fn: () => Promise<void>, ok?: string) => {
    setBusy(key);
    try {
      await fn();
      if (ok) notify.success(ok);
    } catch (e: any) {
      notify.error('Could not do that', e.message);
    } finally {
      setBusy('');
    }
  };

  const [emailSent, setEmailSent] = useState(false);
  const [emailCode, setEmailCode] = useState('');
  const [phoneSent, setPhoneSent] = useState(false);
  const [phoneCode, setPhoneCode] = useState('');
  const [setup, setSetup] = useState<{ secret: string; qr: string } | null>(
    null,
  );
  const [tfaCode, setTfaCode] = useState('');
  const [shown, setShown] = useState<string[] | null>(null);
  const [offPw, setOffPw] = useState('');
  const [offCode, setOffCode] = useState('');
  const [regenPw, setRegenPw] = useState('');
  const [pw, setPw] = useState({ current: '', next: '', again: '' });

  const addPasskey = () =>
    act(
      'pk',
      async () => {
        if (!Passkey.isSupported())
          throw new Error('Passkeys are not supported on this device.');
        const { data: o }: any = await authAPI.passkeyRegisterOptions();
        let result: any;
        try {
          result = await Passkey.create({
            rp: o.rp,
            user: o.user,
            challenge: o.challenge,
            pubKeyCredParams: o.pubKeyCredParams,
            timeout: o.timeout,
            excludeCredentials: o.excludeCredentials,
            authenticatorSelection: o.authenticatorSelection,
            attestation: o.attestation,
          } as any);
        } catch (e: any) {
          if (e?.error === 'UserCancelled' || e?.name === 'NotAllowedError')
            return;
          throw e;
        }
        await authAPI.passkeyRegister({
          challengeToken: o.challengeToken,
          name: Platform.OS === 'ios' ? 'iPhone' : 'Android phone',
          id: result.id,
          rawId: result.rawId,
          type: 'public-key',
          response: {
            clientDataJSON: result.response.clientDataJSON,
            attestationObject: result.response.attestationObject,
          },
          clientExtensionResults: {},
        });
        passkeys.reload();
      },
      'Passkey added',
    );

  const removePasskey = (id: string) =>
    showAlert('Remove passkey', 'You will no longer be able to use it.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: () =>
          act(
            'pk' + id,
            async () => {
              await authAPI.passkeyDelete(id);
              passkeys.reload();
            },
            'Passkey removed',
          ),
      },
    ]);

  if (me.loading && !me.data) {
    return (
      <Screen title="Security" back>
        <Loader />
      </Screen>
    );
  }

  const pkCount = (passkeys.data || []).length;
  const devCount = (sessions.data || []).length;
  const verified = !!u.emailVerified && (!u.phone || !!u.phoneVerified);
  const checks = [verified, lockOn, !!u.twoFactorEnabled, pkCount > 0];
  const score = checks.filter(Boolean).length;
  const scoreColor = score >= 3 ? '#15803D' : score >= 2 ? '#C2410C' : C.danger;

  return (
    <Screen
      title="Security"
      back
      refreshing={me.loading}
      onRefresh={() => {
        me.reload();
        sessions.reload();
        passkeys.reload();
      }}
    >
      {/* Summary */}
      <View style={[brut({ backgroundColor: C.white }), st.summary]}>
        <View style={[st.summaryIcon, { borderColor: scoreColor }]}>
          <ShieldCheck size={22} color={scoreColor} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={st.summaryTitle}>
            {score} of {checks.length} protections on
          </Text>
          <Text style={st.status}>
            {score >= 3
              ? 'Your account is well protected.'
              : 'Turn on two-factor and a passkey for stronger protection.'}
          </Text>
        </View>
      </View>

      <Text style={st.groupLabel}>Sign-in</Text>
      <View style={[brut({ backgroundColor: C.white }), st.card]}>
        <Section
          icon={BadgeCheck}
          title="Email & WhatsApp"
          status={
            verified
              ? 'Verified'
              : !u.emailVerified
                ? 'Email not verified'
                : 'WhatsApp number not verified'
          }
          ok={verified}
          open={openKey === 'verify'}
          onToggle={toggle('verify')}
        >
          <View style={S.rowBetween}>
            <Text style={st.k}>Email</Text>
            <Text style={st.v} numberOfLines={1}>
              {u.email} {u.emailVerified ? '✓' : ''}
            </Text>
          </View>
          {!u.emailVerified &&
            (!emailSent ? (
              <Btn
                small
                label="Send code"
                busy={busy === 'email'}
                onPress={() =>
                  act(
                    'email',
                    async () => {
                      await authAPI.sendEmailVerifyOtp(u.email);
                      setEmailSent(true);
                    },
                    'Code sent to your email',
                  )
                }
              />
            ) : (
              <>
                <Input
                  label="Email code"
                  keyboardType="number-pad"
                  maxLength={6}
                  value={emailCode}
                  onChangeText={t => setEmailCode(t.replace(/\D/g, ''))}
                />
                <Btn
                  small
                  label="Verify email"
                  busy={busy === 'email'}
                  disabled={emailCode.length < 6}
                  onPress={() =>
                    act(
                      'email',
                      async () => {
                        await authAPI.verifyEmailOtp(emailCode);
                        setEmailSent(false);
                        setEmailCode('');
                        me.reload();
                      },
                      'Email verified',
                    )
                  }
                />
              </>
            ))}
          <View style={[S.rowBetween, { marginTop: 12 }]}>
            <Text style={st.k}>WhatsApp</Text>
            <Text style={st.v} numberOfLines={1}>
              {u.phone
                ? `${u.phone} ${u.phoneVerified ? '✓' : ''}`
                : 'Add in your profile'}
            </Text>
          </View>
          {!!u.phone &&
            !u.phoneVerified &&
            (!phoneSent ? (
              <Btn
                small
                label="Send code on WhatsApp"
                busy={busy === 'phone'}
                onPress={() =>
                  act(
                    'phone',
                    async () => {
                      await authAPI.sendPhoneVerifyOtp();
                      setPhoneSent(true);
                    },
                    'Code sent on WhatsApp',
                  )
                }
              />
            ) : (
              <>
                <Input
                  label="WhatsApp code"
                  keyboardType="number-pad"
                  maxLength={6}
                  value={phoneCode}
                  onChangeText={t => setPhoneCode(t.replace(/\D/g, ''))}
                />
                <Btn
                  small
                  label="Verify number"
                  busy={busy === 'phone'}
                  disabled={phoneCode.length < 6}
                  onPress={() =>
                    act(
                      'phone',
                      async () => {
                        await authAPI.verifyPhoneOtp(phoneCode);
                        setPhoneSent(false);
                        setPhoneCode('');
                        me.reload();
                      },
                      'Phone verified',
                    )
                  }
                />
              </>
            ))}
          <Hint>Used to recover your password.</Hint>
        </Section>

        <Section
          icon={Lock}
          title="Change password"
          status="Signs out your other devices"
          open={openKey === 'pw'}
          onToggle={toggle('pw')}
        >
          <Input
            label="Current password"
            secureTextEntry
            autoCapitalize="none"
            value={pw.current}
            onChangeText={t => setPw({ ...pw, current: t })}
          />
          <Input
            label="New password"
            secureTextEntry
            autoCapitalize="none"
            value={pw.next}
            onChangeText={t => setPw({ ...pw, next: t })}
          />
          {!!pw.next && <PasswordChecklist password={pw.next} />}
          <Input
            label="Repeat new password"
            secureTextEntry
            autoCapitalize="none"
            value={pw.again}
            onChangeText={t => setPw({ ...pw, again: t })}
          />
          <Btn
            label="Update password"
            busy={busy === 'pw'}
            disabled={!pw.current || !pw.next}
            onPress={() =>
              act(
                'pw',
                async () => {
                  if (pw.next !== pw.again)
                    throw new Error('The new passwords do not match');
                  const r: any = await authAPI.changePassword(
                    pw.current,
                    pw.next,
                  );
                  if (r.data?.token) await setToken(r.data.token); // this device keeps its session; the others are signed out
                  setPw({ current: '', next: '', again: '' });
                  sessions.reload();
                },
                'Password changed. Other devices were signed out.',
              )
            }
          />
        </Section>

        <Section
          icon={Fingerprint}
          title="Passkeys"
          status={pkCount ? `${pkCount} added` : 'None added'}
          ok={pkCount > 0}
          open={openKey === 'pk'}
          onToggle={toggle('pk')}
        >
          <Hint>Sign in with fingerprint, face or screen lock.</Hint>
          {(passkeys.data || []).map((p: any) => (
            <View key={p._id} style={st.item}>
              <KeyRound size={16} color={C.primary} />
              <View style={{ flex: 1 }}>
                <Text style={st.v}>{p.name}</Text>
                <Text style={st.status}>
                  Added {fmtDate(p.createdAt)}
                  {p.lastUsedAt ? ` · used ${fmtDate(p.lastUsedAt)}` : ''}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => removePasskey(p._id)}
                hitSlop={8}
                accessibilityLabel="Remove passkey"
              >
                <Trash2 size={18} color={C.danger} />
              </TouchableOpacity>
            </View>
          ))}
          <Btn
            small
            label="Add passkey"
            busy={busy === 'pk'}
            onPress={addPasskey}
          />
        </Section>

        <Section
          icon={ShieldCheck}
          title="Two-factor authentication"
          status={u.twoFactorEnabled ? 'On' : 'Off'}
          ok={!!u.twoFactorEnabled}
          open={openKey === '2fa'}
          onToggle={toggle('2fa')}
          last={!u.twoFactorEnabled}
        >
          {!u.twoFactorEnabled && !setup && (
            <>
              <Hint>Ask for an authenticator app code at sign-in.</Hint>
              <Btn
                small
                label="Turn on"
                busy={busy === '2fa'}
                onPress={() =>
                  act('2fa', async () =>
                    setSetup(((await authAPI.setup2FA()) as any).data),
                  )
                }
              />
            </>
          )}
          {!u.twoFactorEnabled && !!setup && (
            <>
              <Hint>Scan in your authenticator app, or enter the key.</Hint>
              <Image source={{ uri: setup.qr }} style={st.qr} />
              <Text selectable style={[st.status, st.center]}>
                {setup.secret}
              </Text>
              <Input
                label="6-digit code"
                keyboardType="number-pad"
                maxLength={6}
                value={tfaCode}
                onChangeText={t => setTfaCode(t.replace(/\D/g, ''))}
              />
              <View style={st.btnRow}>
                <Btn
                  small
                  light
                  label="Cancel"
                  onPress={() => setSetup(null)}
                />
                <Btn
                  small
                  label="Confirm"
                  busy={busy === '2fa'}
                  disabled={tfaCode.length < 6}
                  onPress={() =>
                    act(
                      '2fa',
                      async () => {
                        const r: any = await authAPI.confirm2FA(tfaCode);
                        setShown(r.data.backupCodes);
                        setSetup(null);
                        setTfaCode('');
                        me.reload();
                      },
                      'Two-factor is on',
                    )
                  }
                />
              </View>
            </>
          )}
          {!!u.twoFactorEnabled && (
            <>
              <Hint>To turn off, confirm your password and a code.</Hint>
              <Input
                label="Password"
                secureTextEntry
                autoCapitalize="none"
                value={offPw}
                onChangeText={setOffPw}
              />
              <Input
                label="Authenticator or backup code"
                autoCapitalize="characters"
                value={offCode}
                onChangeText={setOffCode}
              />
              <Btn
                small
                light
                label="Turn off"
                busy={busy === '2fa'}
                disabled={!offPw || !offCode}
                onPress={() =>
                  act(
                    '2fa',
                    async () => {
                      await authAPI.disable2FA(offPw, offCode.trim());
                      setOffPw('');
                      setOffCode('');
                      me.reload();
                    },
                    'Two-factor is off',
                  )
                }
              />
            </>
          )}
        </Section>

        {!!u.twoFactorEnabled && (
          <Section
            icon={ListChecks}
            title="Backup codes"
            status={
              codes.data ? `${codes.data.remaining} unused` : 'For lost devices'
            }
            ok={codes.data ? codes.data.remaining > 0 : undefined}
            open={openKey === 'codes' || !!shown}
            onToggle={toggle('codes')}
            last
          >
            {!!shown && (
              <View style={st.codes}>
                <Text style={st.k}>Save these now. Shown only once.</Text>
                {shown.map(c => (
                  <Text key={c} selectable style={st.code}>
                    {c}
                  </Text>
                ))}
              </View>
            )}
            <Hint>New codes replace the old ones.</Hint>
            <Input
              label="Password"
              secureTextEntry
              autoCapitalize="none"
              value={regenPw}
              onChangeText={setRegenPw}
            />
            <Btn
              small
              label="Generate new codes"
              busy={busy === 'codes'}
              disabled={!regenPw}
              onPress={() =>
                act(
                  'codes',
                  async () => {
                    setShown(
                      ((await authAPI.generateBackupCodes(regenPw)) as any).data
                        .codes,
                    );
                    setRegenPw('');
                    codes.reload();
                  },
                  'New codes ready',
                )
              }
            />
          </Section>
        )}
      </View>

      <Text style={st.groupLabel}>This device</Text>
      <View style={[brut({ backgroundColor: C.white }), st.card]}>
        <Section
          icon={Smartphone}
          title="App lock"
          status={lockOn ? 'On' : 'Off'}
          ok={lockOn}
          open={openKey === 'lock'}
          onToggle={toggle('lock')}
        >
          <Hint>Require fingerprint, face or passcode to open NestGym.</Hint>
          <Btn
            small
            label={lockOn ? 'Turn off' : 'Turn on'}
            light={lockOn}
            busy={busy === 'lock'}
            onPress={() =>
              act('lock', async () => {
                if (lockOn) await disableLock();
                else if (!(await enableLock()))
                  throw new Error(
                    'Set a screen lock (passcode or fingerprint) on your phone first.',
                  );
                setLockOn(!lockOn);
              })
            }
          />
        </Section>
        <Section
          icon={MonitorSmartphone}
          title="Signed-in devices"
          status={`${devCount} active`}
          open={openKey === 'dev'}
          onToggle={toggle('dev')}
          last
        >
          {(sessions.data || []).map((s: any) => (
            <View key={s._id} style={st.item}>
              <View style={{ flex: 1 }}>
                <Text style={st.v}>
                  {s.deviceName}
                  {s.current ? ' · This device' : ''}
                </Text>
                <Text style={st.status}>
                  {s.platform} · {s.ip || 'unknown IP'} ·{' '}
                  {fmtDateTime(s.lastActiveAt)}
                </Text>
              </View>
              {!s.current && (
                <Btn
                  small
                  light
                  label="Sign out"
                  onPress={() =>
                    act(
                      's' + s._id,
                      async () => {
                        await authAPI.removeSession(s._id);
                        sessions.reload();
                      },
                      'Device signed out',
                    )
                  }
                />
              )}
            </View>
          ))}
          {devCount > 1 && (
            <Btn
              small
              light
              label="Sign out all other devices"
              onPress={() =>
                act(
                  'others',
                  async () => {
                    await authAPI.removeOtherSessions();
                    sessions.reload();
                  },
                  'Signed out of other devices',
                )
              }
            />
          )}
        </Section>
      </View>

      <Text style={st.groupLabel}>Danger zone</Text>
      <View style={[brut({ backgroundColor: C.white }), st.card]}>
        <Section
          icon={UserX}
          title="Delete account"
          status="Permanent and cannot be undone"
          danger
          open={openKey === 'del'}
          onToggle={toggle('del')}
          last
        >
          <Hint>
            Erases your login and personal details. Issued invoices are kept as
            required by law. Gym owners: gym data is deleted within 30 days.
          </Hint>
          <Input
            label="Confirm with your password"
            secureTextEntry
            autoCapitalize="none"
            value={delPw}
            onChangeText={setDelPw}
          />
          <Btn
            label="Delete my account"
            danger
            busy={busy === 'del'}
            disabled={!delPw}
            onPress={() =>
              showAlert('Delete account?', 'This cannot be undone.', [
                { text: 'Cancel', style: 'cancel' },
                {
                  text: 'Delete',
                  style: 'destructive',
                  onPress: () =>
                    act('del', async () => {
                      await authAPI.deleteAccount(delPw);
                      logout();
                    }),
                },
              ])
            }
          />
        </Section>
      </View>
    </Screen>
  );
}

const st = StyleSheet.create({
  summary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    marginBottom: 6,
  },
  summaryIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  summaryTitle: { fontFamily: FONT.bold, fontSize: 15, color: C.black },
  groupLabel: {
    fontFamily: FONT.bold,
    fontSize: 11,
    color: '#6B7280',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    marginTop: 18,
    marginBottom: 8,
  },
  card: { overflow: 'hidden' },
  divider: { borderBottomWidth: 1, borderBottomColor: '#E5E7EB' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 13,
  },
  icon: {
    width: 34,
    height: 34,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontFamily: FONT.bold, fontSize: 14, color: C.black },
  status: { fontFamily: FONT.medium, fontSize: 12, color: '#6B7280' },
  body: { paddingHorizontal: 14, paddingBottom: 14, gap: 8 },
  hint: { fontFamily: FONT.medium, fontSize: 12, color: '#6B7280' },
  k: { fontFamily: FONT.bold, fontSize: 12, color: C.black },
  v: { fontFamily: FONT.medium, fontSize: 13, color: C.black, flexShrink: 1 },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  qr: { width: 170, height: 170, alignSelf: 'center' },
  center: { textAlign: 'center' },
  btnRow: { flexDirection: 'row', gap: 8 },
  codes: {
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: C.black,
    padding: 10,
    gap: 2,
  },
  code: {
    fontFamily: FONT.medium,
    fontSize: 14,
    color: C.black,
    letterSpacing: 1,
  },
});
