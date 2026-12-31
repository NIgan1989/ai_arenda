import { t } from '../../lib/i18n';
import React, { useRef, useState } from 'react';
import { PanResponder, Pressable, StyleSheet, Text, TextInput, View, type LayoutChangeEvent } from 'react-native';
import { C, type } from './styles';
import { T } from './tokens';

// The price of the guest's search as one slider «от — до» over the prices of the places found (design D-002,
// Turo and Klook filters): the bars show how many places cost each step, the part between the thumbs is dark, and
// the two pills under it take any number. An empty end means «any».
type Props = {
  min: number; // the cheapest and the dearest price found without a price (form-count.ts)
  max: number;
  bars: number[];
  prices?: number[]; // D-092: few prices: a dot per place on the line and quick chips «до N · k» instead of bars
  from: string; // '' for no lower end
  to: string; // '' for no upper end
  onChange: (from: string, to: string) => void;
  disabled?: boolean;
  unit: string; // «за сутки», «в час», «на гостя»: read by a screen reader with the numbers
};

const THUMB = 28;
const money = (v: number) => new Intl.NumberFormat('ru-RU').format(v).replace(/\s/g, ' ');
// A thumb moves by a round step: 500 ₸ under 20 000, 1 000 above.
const step = (v: number) => (v >= 20000 ? 1000 : v >= 2000 ? 500 : 100);
const snap = (v: number) => Math.round(v / step(v)) * step(v);

export function PriceRange({ min, max, bars, prices, from, to, onChange, disabled, unit }: Props) {
  const [width, setWidth] = useState(0);
  const span = Math.max(1, max - min);
  const low = from ? Math.min(Math.max(Number(from), min), max) : min;
  const high = to ? Math.max(Math.min(Number(to), max), min) : max;
  const at = (v: number) => ((v - min) / span) * Math.max(0, width - THUMB);
  // The handlers read the latest values through a ref: the responders are made once.
  // The geometry (width, min, max) is read there too: the first render has no width yet.
  const latest = useRef({ low, high, width, from, to, onChange, disabled, min, max, span });
  latest.current = { low, high, width, from, to, onChange, disabled, min, max, span };
  const start = useRef({ x: 0 });
  const thumb = (which: 'low' | 'high') => PanResponder.create({
    onStartShouldSetPanResponder: () => !latest.current.disabled,
    onMoveShouldSetPanResponder: () => !latest.current.disabled,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: () => { const l = latest.current; start.current.x = ((which === 'low' ? l.low : l.high) - l.min) / l.span * Math.max(0, l.width - THUMB); },
    onPanResponderMove: (_e, g) => {
      const l = latest.current, room = Math.max(1, l.width - THUMB), x = Math.min(Math.max(0, start.current.x + g.dx), room), v = snap(l.min + (x / room) * l.span);
      if (which === 'low') { const next = Math.min(v, l.high); l.onChange(next <= l.min ? '' : String(next), l.to); }
      else { const next = Math.max(v, l.low); l.onChange(l.from, next >= l.max ? '' : String(next)); }
    }
  });
  const lowPan = useRef(thumb('low')).current, highPan = useRef(thumb('high')).current;
  const tallest = Math.max(1, ...bars);
  // D-055/D-074: «от» and «до» are two equal fields in one row (Turo), label above the amount; neither leaves the screen.
  const field = (label: string, value: string, set: (v: string) => void, hint: number) => <View style={p.field}>
    <Text style={p.fieldLabel}>{label}</Text>
    <View style={p.fieldRow}><TextInput
      accessibilityLabel={t('Цена {label}, тенге', { label })}
      style={p.fieldInput}
      keyboardType="number-pad"
      maxLength={9}
      placeholder={money(hint)}
      placeholderTextColor={C.ink}
      value={value ? money(Number(value)) : ''}
      onChangeText={text => set(text.replace(/[^\d]/g, ''))}
      editable={!disabled}
    />
    <Text style={p.fieldUnit}>₸</Text></View>
  </View>;
  // D-092 (Klook, ASOS): with few places two round budgets that each find some of them, and «любая · N».
  const few = !!prices && prices.length > 0;
  const quick = few ? [...new Set([0.25, 0.6].map(q => { const v = prices![Math.min(prices!.length - 1, Math.floor((prices!.length - 1) * q))]; return Math.ceil((v + 1) / 1000) * 1000; }))].filter(v => v < max) : [];
  const chip = (title: string, on: boolean, press: () => void) => <Pressable key={title} accessibilityRole="radio" accessibilityState={{ checked: on, disabled }} disabled={disabled} onPress={press} style={({ pressed }) => [p.chip, on && p.chipOn, pressed && p.dim]}><Text style={[p.chipText, on && p.chipTextOn]}>{title}</Text></Pressable>;
  return <View style={p.box}>
    {few && <View style={p.chips} accessibilityRole="radiogroup" accessibilityLabel={t('Цена')}>
      {quick.map(v => chip(t('до {sum}', { sum: money(v) }) + ' · ' + prices!.filter(x => x <= v).length, !from && to === String(v), () => onChange('', String(v))))}
      {chip(t('любая') + ' · ' + prices!.length, !from && !to, () => onChange('', ''))}
    </View>}
    {!few && <View style={p.bars} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">{bars.map((n, i) => {
      const edge = min + (span * (i + 0.5)) / bars.length, inside = edge >= low && edge <= high;
      return <View key={i} style={[p.bar, { height: 3 + (n / tallest) * 53 }, inside && n > 0 ? p.barIn : p.barOut]} />;
    })}</View>}
    <View style={p.track} onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}>
      <View style={p.rail} />
      {width > 0 && <View style={[p.railOn, { left: at(low) + THUMB / 2, width: Math.max(0, at(high) - at(low)) }]} />}
      {width > 0 && few && prices!.map((v, i) => <View key={i} pointerEvents="none" style={[p.dot, { left: at(v) + THUMB / 2 - 5 }, (v < low || v > high) && p.dotOut]} />)}
      {width > 0 && <View {...lowPan.panHandlers} accessible accessibilityRole="adjustable" accessibilityLabel={t('Цена от: {v} ₸ {unit}', { v: money(low), unit })}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={e => { const v = snap(low + (e.nativeEvent.actionName === 'increment' ? 1 : -1) * step(low)); onChange(v <= min ? '' : String(Math.min(v, high)), to); }}
        style={[p.thumb, { left: at(low) }]} />}
      {width > 0 && <View {...highPan.panHandlers} accessible accessibilityRole="adjustable" accessibilityLabel={t('Цена до: {v} ₸ {unit}', { v: money(high), unit })}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={e => { const v = snap(high + (e.nativeEvent.actionName === 'increment' ? 1 : -1) * step(high)); onChange(from, v >= max ? '' : String(Math.max(v, low))); }}
        style={[p.thumb, { left: at(high) }]} />}
    </View>
    {few && <Text style={p.note}>{t('Точка — свободное жильё по этой цене')}</Text>}
    <View style={p.fields}>
      {field(t('от'), from, v => onChange(v, to), min)}
      {field(t('до'), to, v => onChange(from, v), max)}
    </View>
  </View>;
}

const p = StyleSheet.create({
  box: { gap: 4 },
  bars: { height: 56, flexDirection: 'row', alignItems: 'flex-end', gap: 2, paddingHorizontal: THUMB / 2 },
  bar: { flex: 1, borderTopLeftRadius: 1, borderTopRightRadius: 1 },
  barIn: { backgroundColor: C.ink },
  barOut: { backgroundColor: C.line },
  track: { height: THUMB + 8, justifyContent: 'center' },
  rail: { position: 'absolute', left: THUMB / 2, right: THUMB / 2, height: 2, backgroundColor: C.line },
  railOn: { position: 'absolute', height: 3, backgroundColor: C.ink },
  thumb: { position: 'absolute', top: 4, width: THUMB, height: THUMB, borderRadius: THUMB / 2, backgroundColor: C.surface, borderWidth: 1, borderColor: C.lineStrong, shadowColor: C.ink, shadowOpacity: 0.12, shadowRadius: 4, shadowOffset: { width: 0, height: 1 }, elevation: 2 },
  fields: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, marginTop: 4 },
  field: { flex: 1, minWidth: 0, minHeight: T.control.compact, justifyContent: 'center', gap: 2, borderWidth: 1, borderColor: C.lineStrong, borderRadius: T.radius.md, paddingHorizontal: 12, paddingVertical: 6, backgroundColor: C.surface },
  fieldLabel: { ...type.caption, color: C.muted },
  fieldRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  fieldUnit: { ...type.label, color: C.ink },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 },
  chip: { minHeight: T.control.compact, justifyContent: 'center', paddingHorizontal: 14, borderRadius: T.radius.full, borderWidth: 1, borderColor: C.lineStrong, backgroundColor: C.surface },
  chipOn: { backgroundColor: C.ink, borderColor: C.ink },
  chipText: { ...type.label, color: C.inkSoft },
  chipTextOn: { color: C.surface, fontWeight: '600' },
  dim: { opacity: 0.6 },
  dot: { position: 'absolute', top: THUMB / 2 + 4 - 5, width: 10, height: 10, borderRadius: 5, backgroundColor: C.ink, borderWidth: 2, borderColor: C.surface },
  dotOut: { backgroundColor: C.lineStrong },
  note: { ...type.caption, color: C.muted, textAlign: 'center' },
  fieldInput: { ...type.label, color: C.ink, flex: 1, minWidth: 0, padding: 0, fontWeight: '600' }
});
