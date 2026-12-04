import {t} from '../../lib/i18n';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { h } from './SheetParts';
import { C, type } from './styles';
import { T } from './tokens';
import { addDays } from '../../lib/map-search-request';

// A month of days to pick the day of a stay far ahead (2026-12-04: the chips show only a week).
// Days before `from` and after `to` are greyed; the month turns with the arrows, from the month of `from` to that of `to`.
const MONTHS = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
// For a day read aloud: «20 февраля».
const OF_MONTH = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const HEAD = ['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс'];

const monthOf = (date: string) => date.slice(0, 7);
const shiftMonth = (month: string, by: number) => {
  const [y, m] = month.split('-').map(Number), at = y * 12 + m - 1 + by;
  return Math.floor(at / 12) + '-' + String(at % 12 + 1).padStart(2, '0');
};

export function DayCalendar({ value, from, to, onPick, disabled }: { value: string; from: string; to: string; onPick: (date: string) => void; disabled?: boolean }) {
  const [month, setMonth] = useState(monthOf(value < from ? from : value));
  const first = month + '-01', lead = (new Date(first + 'T00:00:00Z').getUTCDay() + 6) % 7;
  const days = Array.from({ length: 42 }, (_, i) => addDays(first, i - lead)).filter((d, i) => i < 35 || monthOf(addDays(first, 35 - lead)) === month);
  const canBack = month > monthOf(from), canNext = month < monthOf(to);
  const [y, m] = month.split('-').map(Number);
  const arrow = (sign: string, label: string, on: boolean, by: number) => <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !on || disabled }} disabled={!on || disabled} onPress={() => setMonth(shiftMonth(month, by))} style={({ pressed }) => [c.arrow, (!on || pressed) && h.dim]}><Text style={[c.arrowText, !on && c.off]}>{sign}</Text></Pressable>;
  return <View style={c.box}>
    <View style={c.top}>{arrow('‹', t('Предыдущий месяц'), canBack, -1)}<Text style={c.month}>{t(MONTHS[m - 1]) + ' ' + y}</Text>{arrow('›', t('Следующий месяц'), canNext, 1)}</View>
    <View style={c.row}>{HEAD.map(d => <Text key={d} style={c.head}>{t(d)}</Text>)}</View>
    <View style={c.grid}>{days.map(d => {
      const inMonth = monthOf(d) === month, open = inMonth && d >= from && d <= to, on = d === value;
      return <View key={d} style={c.cell}>{inMonth && <Pressable accessibilityRole="button" accessibilityLabel={Number(d.slice(8)) + ' ' + t(OF_MONTH[m - 1])} accessibilityState={{ selected: on, disabled: !open || disabled }} disabled={!open || disabled} onPress={() => onPick(d)} style={({ pressed }) => [c.day, on && c.dayOn, pressed && h.dim]}>
        <Text style={[c.dayText, !open && c.off, on && c.dayTextOn]}>{Number(d.slice(8))}</Text>
      </Pressable>}</View>;
    })}</View>
  </View>;
}

const c = StyleSheet.create({
  box: { gap: 4 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  month: { ...type.body, color: C.ink, fontWeight: '600' },
  arrow: { width: T.control.touch, height: T.control.touch, alignItems: 'center', justifyContent: 'center' },
  arrowText: { fontSize: 26, lineHeight: 28, color: C.ink },
  row: { flexDirection: 'row' },
  head: { flex: 1, textAlign: 'center', ...type.caption, color: C.muted },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: '14.2857%', alignItems: 'center', paddingVertical: 2 },
  day: { width: 40, height: 40, borderRadius: T.radius.full, alignItems: 'center', justifyContent: 'center' },
  dayOn: { backgroundColor: C.ink },
  dayText: { ...type.label, color: C.ink },
  dayTextOn: { color: C.surface, fontWeight: '600' },
  off: { color: C.lineStrong }
});
