import { useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import AppText from './AppText';
import Icon, { type IconName } from './Icon';
import { C, SHADOW } from '@/theme';

type Chip = { label: string; icon?: IconName };

// Rangée de filtres (chips) défilant horizontalement
export function FilterChips({ chips, selected, onChange, wrap }: { chips: Chip[]; selected: number; onChange: (i: number) => void; wrap?: boolean }) {
  const items = chips.map((c, i) => {
    const on = i === selected;
    return (
      <Pressable key={c.label} onPress={() => onChange(i)} style={[styles.chip, on ? styles.chipOn : styles.chipOff]}>
        {c.icon ? <Icon name={c.icon} size={18} color={on ? C.white : C.text} /> : null}
        <AppText variant="chip" color={on ? C.white : C.text}>{c.label}</AppText>
      </Pressable>
    );
  });
  if (wrap) return <View style={styles.wrap}>{items}</View>;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }} style={{ marginRight: -20 }}>
      {items}
    </ScrollView>
  );
}

// Choix multiple (chips sélectionnables)
export function MultiChips({ labels, initial = [] }: { labels: string[]; initial?: number[] }) {
  const [sel, setSel] = useState<number[]>(initial);
  return (
    <View style={styles.wrap}>
      {labels.map((l, i) => {
        const on = sel.includes(i);
        return (
          <Pressable key={l} onPress={() => setSel(on ? sel.filter((x) => x !== i) : [...sel, i])} style={[styles.chip, on ? styles.chipOn : styles.chipOff]}>
            <AppText variant="chip" color={on ? C.white : C.text}>{l}</AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

// Onglets segmentés (2 ou 3 options)
export function Segmented({ options, selected, onChange }: { options: string[]; selected: number; onChange: (i: number) => void }) {
  return (
    <View style={styles.seg}>
      {options.map((o, i) => (
        <Pressable key={o} onPress={() => onChange(i)} style={[styles.segItem, i === selected && styles.segOn]}>
          <AppText variant="chip" color={i === selected ? C.text : C.text2}>{o}</AppText>
        </Pressable>
      ))}
    </View>
  );
}

export function Checkbox({ checked, onPress }: { checked: boolean; onPress?: () => void }) {
  return (
    <Pressable onPress={onPress} hitSlop={8} style={[styles.check, checked ? { backgroundColor: C.p500 } : { borderWidth: 1.5, borderColor: C.line }]}>
      {checked ? <Icon name="checkmark" size={15} color={C.white} /> : null}
    </Pressable>
  );
}

export function Radio({ on }: { on: boolean }) {
  return (
    <View style={[styles.radio, { borderColor: on ? C.p500 : C.line }]}>
      {on ? <View style={styles.radioDot} /> : null}
    </View>
  );
}

// Liste de choix unique (motifs de signalement, langue, dates…)
export function RadioList({ options, selected, onChange }: { options: string[]; selected: number; onChange: (i: number) => void }) {
  return (
    <View style={{ gap: 8 }}>
      {options.map((o, i) => {
        const on = i === selected;
        return (
          <Pressable key={o} onPress={() => onChange(i)} style={[styles.option, on ? { backgroundColor: C.p50, borderColor: C.p200 } : null]}>
            <Radio on={on} />
            <AppText variant="bodyM" style={{ flex: 1 }}>{o}</AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

type RadioCardProps = { title: string; subtitle: string; icon?: IconName; selected: boolean; onPress: () => void };

export function RadioCard({ title, subtitle, icon = 'business-outline', selected, onPress }: RadioCardProps) {
  return (
    <Pressable onPress={onPress} style={[styles.radioCard, selected && { backgroundColor: C.p50, borderColor: C.p500, borderWidth: 1.5 }]}>
      <View style={[styles.tile, { backgroundColor: selected ? C.white : C.p50 }]}>
        <Icon name={icon} size={22} color={C.p500} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <AppText variant="title">{title}</AppText>
        <AppText variant="caption" color={C.text2}>{subtitle}</AppText>
      </View>
      <Radio on={selected} />
    </Pressable>
  );
}

export function Accordion({ question, children, initiallyOpen }: { question: string; children: ReactNode; initiallyOpen?: boolean }) {
  const [open, setOpen] = useState(!!initiallyOpen);
  return (
    <Pressable onPress={() => setOpen(!open)} style={styles.accordion}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <AppText variant="bodyM" style={{ flex: 1 }}>{question}</AppText>
        <Icon name={open ? 'chevron-up' : 'chevron-down'} size={20} color={C.text2} />
      </View>
      {open ? <AppText variant="caption" color={C.text2}>{children}</AppText> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: { height: 40, borderRadius: 100, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 6 },
  chipOn: { backgroundColor: C.p500 },
  chipOff: { backgroundColor: C.white, borderWidth: 1, borderColor: C.border },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  seg: { flexDirection: 'row', backgroundColor: C.segTrack, borderRadius: 100, padding: 4, gap: 4 },
  segItem: { flex: 1, height: 36, borderRadius: 100, alignItems: 'center', justifyContent: 'center' },
  segOn: { backgroundColor: C.white, boxShadow: SHADOW.soft },
  check: { width: 22, height: 22, borderRadius: 7, alignItems: 'center', justifyContent: 'center', backgroundColor: C.white },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', backgroundColor: C.white },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: C.p500 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: C.border, backgroundColor: C.white },
  radioCard: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, borderRadius: 20, borderWidth: 1, borderColor: C.border, backgroundColor: C.white },
  tile: { width: 46, height: 46, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  accordion: { backgroundColor: C.white, borderRadius: 16, paddingVertical: 16, paddingHorizontal: 18, gap: 10, boxShadow: SHADOW.card }
});
