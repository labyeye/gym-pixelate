import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  BackHandler,
  Easing,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  AlertTriangle,
  CheckCircle2,
  Info,
  XCircle,
} from 'lucide-react-native';
import { C, FONT } from '../theme';

/*
 * In-app replacement for React Native's Alert.alert, in the NestGym brutalist style (same look as the
 * web confirm modal). Same call shape, so swapping is a rename:
 *
 *   showAlert('Delete member?', 'This cannot be undone.', [
 *     { text: 'Cancel', style: 'cancel' },
 *     { text: 'Delete', style: 'destructive', onPress: remove },
 *   ]);
 *   showAlert('Saved');                                  // single OK
 *   await confirmAsync({ title, message, confirmText, tone: 'danger' })  -> true / false
 *
 * Variant (icon + colour) is guessed: a destructive button -> warning, a title with "fail"/"error"/
 * "couldn't" -> error, "saved"/"done"/"sent"/"success" -> success; pass { variant } in options to force it.
 */
export type AlertButton = {
  text?: string;
  onPress?: () => void;
  style?: 'default' | 'cancel' | 'destructive';
};
type Variant = 'success' | 'error' | 'warning' | 'info';
type AlertReq = {
  id: number;
  title: string;
  message?: string;
  buttons: AlertButton[];
  variant: Variant;
  cancelable: boolean;
};

// The most recently mounted host shows alerts, so one opened from inside a Sheet appears above it.
const hosts: ((r: AlertReq) => void)[] = [];
const queue: AlertReq[] = [];
let nextId = 0;

function guessVariant(title: string, buttons: AlertButton[]): Variant {
  if (buttons.some(b => b.style === 'destructive')) return 'warning';
  const t = title.toLowerCase();
  if (
    /(fail|error|couldn|could not|can't|cannot|invalid|wrong|denied|not )/.test(
      t,
    )
  )
    return 'error';
  if (
    /(saved|done|sent|success|added|updated|deleted|restored|copied|welcome)/.test(
      t,
    )
  )
    return 'success';
  return 'info';
}

export function showAlert(
  title: string,
  message?: string,
  buttons?: AlertButton[],
  options?: { cancelable?: boolean; variant?: Variant },
) {
  const b = buttons?.length ? buttons : [{ text: 'OK' }];
  const req: AlertReq = {
    id: ++nextId,
    title,
    message,
    buttons: b,
    variant: options?.variant || guessVariant(title, b),
    cancelable: options?.cancelable ?? b.some(x => x.style === 'cancel'),
  };
  const host = hosts[hosts.length - 1];
  if (host) host(req);
  else queue.push(req); // before the app has mounted: shown by the first host
}

/** Promise form: resolves true on confirm, false on cancel / back. */
export function confirmAsync(o: {
  title: string;
  message?: string;
  confirmText?: string;
  cancelText?: string;
  tone?: 'danger' | 'primary';
}): Promise<boolean> {
  return new Promise(resolve =>
    showAlert(
      o.title,
      o.message,
      [
        {
          text: o.cancelText || 'Cancel',
          style: 'cancel',
          onPress: () => resolve(false),
        },
        {
          text: o.confirmText || 'Confirm',
          style: o.tone === 'danger' ? 'destructive' : 'default',
          onPress: () => resolve(true),
        },
      ],
      { cancelable: true },
    ),
  );
}

const ICON = {
  success: { Icon: CheckCircle2, color: '#00A36C', bg: '#E8FFF5' },
  error: { Icon: XCircle, color: '#DC2626', bg: '#FEF2F2' },
  warning: { Icon: AlertTriangle, color: '#EA580C', bg: '#FFF7ED' },
  info: { Icon: Info, color: C.primary, bg: '#EFF6FF' },
};

export function AlertHost() {
  const [list, setList] = useState<AlertReq[]>([]);
  const cur = list[0];
  const anim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const push = (r: AlertReq) => setList(l => [...l, r]);
    hosts.push(push);
    if (hosts.length === 1 && queue.length) setList(queue.splice(0));
    return () => {
      const i = hosts.lastIndexOf(push);
      if (i >= 0) hosts.splice(i, 1);
    };
  }, []);

  useEffect(() => {
    if (!cur) return;
    anim.setValue(0);
    Animated.timing(anim, {
      toValue: 1,
      duration: 180,
      easing: Easing.out(Easing.back(1.4)),
      useNativeDriver: true,
    }).start();
  }, [cur, anim]);

  const close = (b?: AlertButton) => {
    setList(l => l.slice(1));
    // run after the modal starts closing, so a follow-up alert / navigation isn't swallowed
    if (b?.onPress) setTimeout(b.onPress, 60);
  };
  const cancelBtn = cur?.buttons.find(b => b.style === 'cancel');
  const dismiss = () => {
    if (cur?.cancelable) close(cancelBtn);
  };

  useEffect(() => {
    if (!cur) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      dismiss();
      return true;
    });
    return () => sub.remove();
  });

  if (!cur) return null;
  const v = ICON[cur.variant];
  // Alert.alert puts the cancel button first; keep "Cancel" left, main action right
  const btns = [...cur.buttons].sort(
    (a, b) => (a.style === 'cancel' ? -1 : 0) - (b.style === 'cancel' ? -1 : 0),
  );
  const stack = btns.length > 2;
  return (
    <Modal
      transparent
      visible
      animationType="fade"
      onRequestClose={dismiss}
      statusBarTranslucent
    >
      <Pressable style={s.overlay} onPress={dismiss}>
        <Animated.View
          style={[
            s.card,
            {
              opacity: anim,
              transform: [
                {
                  scale: anim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0.92, 1],
                  }),
                },
              ],
            },
          ]}
        >
          <Pressable>
            <View style={s.body}>
              <View
                style={[
                  s.iconWrap,
                  { backgroundColor: v.bg, borderColor: v.color },
                ]}
              >
                <v.Icon size={22} color={v.color} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={s.title}>{cur.title}</Text>
                {!!cur.message && <Text style={s.msg}>{cur.message}</Text>}
              </View>
            </View>
            <View style={[s.footer, stack && { flexDirection: 'column' }]}>
              {btns.map((b, i) => {
                const primary =
                  !stack && i === btns.length - 1 && b.style !== 'cancel';
                const danger = b.style === 'destructive';
                return (
                  <TouchableOpacity
                    key={i}
                    onPress={() => close(b)}
                    activeOpacity={0.8}
                    style={[
                      s.btn,
                      !stack && { flex: 1 },
                      danger
                        ? { backgroundColor: '#DC2626' }
                        : primary || (stack && b.style !== 'cancel')
                          ? { backgroundColor: C.primary }
                          : { backgroundColor: C.white },
                    ]}
                    accessibilityRole="button"
                  >
                    <Text
                      style={[
                        s.btnText,
                        {
                          color:
                            danger || primary || (stack && b.style !== 'cancel')
                              ? C.white
                              : C.black,
                        },
                      ]}
                    >
                      {b.text || 'OK'}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </Pressable>
        </Animated.View>
      </Pressable>
    </Modal>
  );
}

const s = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 400,
    backgroundColor: C.white,
    borderWidth: 2,
    borderRightWidth: 5,
    borderBottomWidth: 5,
    borderColor: '#0A0A0A',
    borderRadius: 10,
    overflow: 'hidden',
  },
  body: { flexDirection: 'row', gap: 12, padding: 18 },
  iconWrap: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontFamily: FONT.bold, fontSize: 16, color: C.black },
  msg: { fontSize: 13.5, color: '#475569', marginTop: 4, lineHeight: 19 },
  footer: {
    flexDirection: 'row',
    gap: 10,
    padding: 12,
    borderTopWidth: 2,
    borderTopColor: '#0A0A0A',
    backgroundColor: '#F8FAFC',
  },
  btn: {
    borderWidth: 2,
    borderColor: '#0A0A0A',
    borderRadius: 8,
    paddingVertical: 11,
    paddingHorizontal: 14,
    alignItems: 'center',
  },
  btnText: { fontFamily: FONT.bold, fontSize: 14 },
});
