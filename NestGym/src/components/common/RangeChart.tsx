import React, { useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { C, FONT } from '../../theme';
import FadeInUp from '../motion/FadeInUp';
import Svg, {
  Circle,
  Defs,
  LinearGradient,
  Stop,
  Line as SvgLine,
  Path,
  Rect,
  Text as SvgText,
} from 'react-native-svg';

export interface Point {
  /** yyyy-mm-dd for daily points, "Oct 26" style label for monthly points */
  key: string;
  value: number;
}

const RANGES = [
  { m: 1, label: '1M' },
  { m: 3, label: '3M' },
  { m: 6, label: '6M' },
];

/**
 * Dashboard graph card with 1M / 3M / 6M buttons top right. Default is the last 7 days (daily bars);
 * 1M = the last 30 days (daily), 3M / 6M = monthly bars. Tap the active button again to go back to 7 days.
 */
export default function RangeChart({
  title,
  color,
  daily,
  monthly,
  format = (n: number) => String(n),
  delay = 0,
}: {
  title: string;
  color: string;
  /** oldest first, 30 entries */
  daily: Point[];
  /** oldest first, 12 entries */
  monthly: Point[];
  format?: (n: number) => string;
  delay?: number;
}) {
  const [range, setRange] = useState<number | null>(null);
  const weekday = (k: string) =>
    new Date(k).toLocaleDateString('en-IN', { weekday: 'short' }).slice(0, 2);
  let points: { label: string; value: number }[];
  let caption: string;
  if (range === null) {
    points = daily
      .slice(-7)
      .map(p => ({ label: weekday(p.key), value: p.value }));
    caption = 'last 7 days';
  } else if (range === 1) {
    points = daily.map((p, i) => ({
      label: i % 5 === daily.length % 5 ? String(Number(p.key.slice(8))) : '',
      value: p.value,
    }));
    caption = 'last 30 days';
  } else {
    points = monthly
      .slice(-range)
      .map(p => ({ label: p.key.split(' ')[0], value: p.value }));
    caption = `last ${range} months`;
  }
  const total = points.reduce((s, p) => s + p.value, 0);
  return (
    <FadeInUp delay={delay} style={s.card}>
      <View style={s.head}>
        <View style={{ flex: 1 }}>
          <Text style={s.title} numberOfLines={1}>
            {title}
          </Text>
          <Text style={s.sub}>
            {format(Math.round(total))} · {caption}
          </Text>
        </View>
        <View style={{ flexDirection: 'row', gap: 6 }}>
          {RANGES.map(r => (
            <TouchableOpacity
              key={r.m}
              onPress={() => setRange(range === r.m ? null : r.m)}
              style={[s.pill, range === r.m && { backgroundColor: C.primary }]}
              accessibilityRole="button"
            >
              <Text style={[s.pillText, range === r.m && { color: C.white }]}>
                {r.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>
      <LineChart points={points} color={color} format={format} />
    </FadeInUp>
  );
}

/**
 * Smooth curve through the points (monotone cubic, same idea as recharts' "monotone"):
 * bends between points but never overshoots, so a 0 day never dips below the axis.
 */
function smoothPath(p: number[][]) {
  const n = p.length;
  if (!n) return '';
  const f = (v: number) => v.toFixed(1);
  if (n < 3)
    return p
      .map(([px, py], i) => `${i ? 'L' : 'M'}${f(px)},${f(py)}`)
      .join(' ');
  const dx = p.slice(1).map((q, i) => q[0] - p[i][0]);
  const sl = p.slice(1).map((q, i) => (q[1] - p[i][1]) / (dx[i] || 1));
  const m = p.map((_, i) =>
    i === 0
      ? sl[0]
      : i === n - 1
        ? sl[n - 2]
        : sl[i - 1] * sl[i] <= 0
          ? 0
          : (3 * (dx[i - 1] + dx[i])) /
            ((2 * dx[i] + dx[i - 1]) / sl[i - 1] +
              (dx[i] + 2 * dx[i - 1]) / sl[i]),
  );
  let d = `M${f(p[0][0])},${f(p[0][1])}`;
  for (let i = 0; i < n - 1; i++) {
    const h = dx[i] / 3;
    d += ` C${f(p[i][0] + h)},${f(p[i][1] + m[i] * h)} ${f(p[i + 1][0] - h)},${f(
      p[i + 1][1] - m[i + 1] * h,
    )} ${f(p[i + 1][0])},${f(p[i + 1][1])}`;
  }
  return d;
}

/** Line chart matching the web dashboard (recharts LineChart: dashed grid, 3px line, outlined dots). */
function LineChart({
  points,
  color,
  format,
}: {
  points: { label: string; value: number }[];
  color: string;
  format: (n: number) => string;
}) {
  const [w, setW] = useState(0);
  const [sel, setSel] = useState<number | null>(null);
  const H = 160;
  const padL = 44;
  const padR = 10;
  const padT = 10;
  const padB = 22;
  const max = Math.max(1, ...points.map(p => p.value));
  const n = points.length;
  const x = (i: number) =>
    padL + (n <= 1 ? (w - padL - padR) / 2 : (i * (w - padL - padR)) / (n - 1));
  const y = (v: number) => padT + (1 - v / max) * (H - padT - padB);
  const d = smoothPath(points.map((p, i) => [x(i), y(p.value)]));
  const base = y(0);
  const area =
    n > 1
      ? `${d} L${x(n - 1).toFixed(1)},${base} L${x(0).toFixed(1)},${base} Z`
      : '';
  const gradId = `rc-${color.replace('#', '')}`;
  const ticks = [0, 0.5, 1].map(t => Math.round(max * t));
  const short = (v: number) => {
    const s = format(v);
    return s.length > 7 && v >= 1000 ? format(Math.round(v / 1000)) + 'k' : s;
  };
  return (
    <View
      onLayout={e => setW(e.nativeEvent.layout.width)}
      style={{ height: H }}
    >
      {w > 0 && (
        <Svg width={w} height={H}>
          <Defs>
            <LinearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={color} stopOpacity={0.35} />
              <Stop offset="1" stopColor={color} stopOpacity={0.02} />
            </LinearGradient>
          </Defs>
          {ticks.map((t, i) => (
            <React.Fragment key={i}>
              <SvgLine
                x1={padL}
                x2={w - padR}
                y1={y(t)}
                y2={y(t)}
                stroke="#E5E7EB"
                strokeDasharray="3 3"
              />
              <SvgText
                x={padL - 6}
                y={y(t) + 3}
                fontSize={9}
                fontWeight="700"
                fill={C.black}
                textAnchor="end"
              >
                {short(t)}
              </SvgText>
            </React.Fragment>
          ))}
          {!!area && <Path d={area} fill={`url(#${gradId})`} />}
          <Path
            d={d}
            stroke={color}
            strokeWidth={3}
            fill="none"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
          {points.map((p, i) => (
            <React.Fragment key={i}>
              {n <= 31 && (
                <Circle
                  cx={x(i)}
                  cy={y(p.value)}
                  r={sel === i ? 5 : 3}
                  fill={color}
                  stroke="#0A0A0A"
                  strokeWidth={1.5}
                />
              )}
              {!!p.label && (
                <SvgText
                  x={x(i)}
                  y={H - 6}
                  fontSize={10}
                  fontWeight="700"
                  fill={C.black}
                  textAnchor="middle"
                >
                  {p.label}
                </SvgText>
              )}
              <Rect
                x={x(i) - 12}
                y={0}
                width={24}
                height={H}
                fill="transparent"
                onPress={() => setSel(sel === i ? null : i)}
              />
            </React.Fragment>
          ))}
          {sel !== null && points[sel] && (
            <SvgText
              x={Math.min(Math.max(x(sel), padL + 30), w - 30)}
              y={Math.max(y(points[sel].value) - 10, 12)}
              fontSize={11}
              fontWeight="700"
              fill={C.black}
              textAnchor="middle"
            >
              {format(points[sel].value)}
            </SvgText>
          )}
        </Svg>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  card: {
    backgroundColor: C.white,
    borderWidth: 2,
    borderRadius: 8,
    borderRightWidth: 4,
    borderBottomWidth: 4,
    borderRightColor: '#0A0A0A',
    borderBottomColor: '#0A0A0A',
    borderColor: C.black,
    padding: 12,
    marginTop: 12,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 10,
  },
  title: {
    fontFamily: FONT.bold,
    fontSize: 13,
    color: C.black,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  sub: { fontFamily: FONT.medium, fontSize: 11, color: C.black, marginTop: 2 },
  pill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: C.black,
    backgroundColor: C.white,
  },
  pillText: { fontFamily: FONT.bold, fontSize: 11, color: C.black },
});
