import React, { useMemo, useState } from "react";
import { StyleSheet, Switch, Text, TouchableOpacity, View } from "react-native";
import { Clock, Copy } from "phosphor-react-native";
import { Button, ChipRow, InputField } from "@/components/ui/AppPrimitives";
import {
  DAY_CODES,
  type DayCode,
  parseHoursValue,
  serializeHoursValue,
  type WeeklyHours,
} from "@/core/utils/availability";
import { colors, radii, spacing, typography } from "@/theme/tokens";

const SLOT_DURATIONS = [
  { value: "15", label: "15m" },
  { value: "20", label: "20m" },
  { value: "30", label: "30m" },
  { value: "45", label: "45m" },
  { value: "60", label: "60m" },
];

export function WeeklyHoursEditor({
  value,
  onChange,
  onSave,
  saving = false,
}: {
  value?: string;
  onChange?: (serialized: string) => void;
  onSave?: (serialized: string) => void | Promise<void>;
  saving?: boolean;
}) {
  const [schedule, setSchedule] = useState<WeeklyHours>(() => parseHoursValue(value));

  const update = (next: WeeklyHours) => {
    setSchedule(next);
    onChange?.(serializeHoursValue(next));
  };

  const toggleDayOpen = (day: DayCode) => {
    const cur = schedule.days[day];
    update({
      ...schedule,
      days: {
        ...schedule.days,
        [day]: {
          open: !cur.open,
          ranges: cur.ranges.length > 0 ? cur.ranges : [{ from: "09:00", to: "19:00" }],
        },
      },
    });
  };

  const setDayTime = (day: DayCode, rangeIdx: number, field: "from" | "to", val: string) => {
    const cur = schedule.days[day];
    const nextRanges = cur.ranges.map((r, i) => (i === rangeIdx ? { ...r, [field]: val } : r));
    update({
      ...schedule,
      days: { ...schedule.days, [day]: { ...cur, ranges: nextRanges } },
    });
  };

  const toggleSplitShift = (day: DayCode) => {
    const cur = schedule.days[day];
    const nextRanges =
      cur.ranges.length > 1
        ? [cur.ranges[0]]
        : [cur.ranges[0] ?? { from: "09:00", to: "13:30" }, { from: "15:00", to: "20:00" }];
    update({
      ...schedule,
      days: { ...schedule.days, [day]: { ...cur, open: true, ranges: nextRanges } },
    });
  };

  const copyMonToWeekdays = () => {
    const mon = schedule.days.Mon;
    const nextDays = { ...schedule.days };
    (["Tue", "Wed", "Thu", "Fri", "Sat"] as DayCode[]).forEach((d) => {
      nextDays[d] = { open: mon.open, ranges: mon.ranges.map((r) => ({ ...r })) };
    });
    update({ ...schedule, days: nextDays });
  };

  const serialized = useMemo(() => serializeHoursValue(schedule), [schedule]);

  return (
    <View style={styles.root}>
      <View style={styles.switchRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.label}>Open 24 × 7</Text>
          <Text style={typography.small}>Always open with continuous slots every day</Text>
        </View>
        <Switch
          value={schedule.mode === "24x7"}
          onValueChange={(v) => update({ ...schedule, mode: v ? "24x7" : "weekly" })}
          trackColor={{ false: colors.ink200, true: colors.brand400 }}
          thumbColor={colors.white}
        />
      </View>

      <View style={styles.section}>
        <View style={styles.rowBetween}>
          <View style={styles.rowGap}>
            <Clock size={16} color={colors.brand600} />
            <Text style={styles.label}>Appointment slot duration</Text>
          </View>
        </View>
        <ChipRow
          options={SLOT_DURATIONS}
          value={String(schedule.slotDurationMin || 30)}
          onChange={(v) => update({ ...schedule, slotDurationMin: Number(v) || 30 })}
        />
      </View>

      {schedule.mode === "weekly" ? (
        <View style={styles.daysList}>
          <View style={styles.rowBetween}>
            <Text style={styles.label}>Weekly Hours (24h HH:MM)</Text>
            <TouchableOpacity onPress={copyMonToWeekdays} style={styles.copyBtn}>
              <Copy size={13} color={colors.brand700} />
              <Text style={styles.copyBtnText}>Copy Mon → Sat</Text>
            </TouchableOpacity>
          </View>

          {DAY_CODES.map((day) => {
            const ds = schedule.days[day];
            return (
              <View key={day} style={styles.dayCard}>
                <View style={styles.dayTop}>
                  <Text style={styles.dayTitle}>{day}</Text>
                  <TouchableOpacity onPress={() => toggleSplitShift(day)} style={styles.splitBtn}>
                    <Text style={styles.splitBtnText}>
                      {ds.ranges.length > 1 ? "Single shift" : "+ Lunch break"}
                    </Text>
                  </TouchableOpacity>
                  <Switch
                    value={ds.open}
                    onValueChange={() => toggleDayOpen(day)}
                    trackColor={{ false: colors.ink200, true: colors.brand400 }}
                    thumbColor={colors.white}
                  />
                </View>

                {ds.open ? (
                  ds.ranges.map((rng, idx) => (
                    <View key={idx} style={styles.rangeRow}>
                      <InputField
                        value={rng.from}
                        onChangeText={(val) => setDayTime(day, idx, "from", val)}
                        placeholder="09:00"
                        style={{ flex: 1 }}
                      />
                      <Text style={styles.dash}>to</Text>
                      <InputField
                        value={rng.to}
                        onChangeText={(val) => setDayTime(day, idx, "to", val)}
                        placeholder="19:00"
                        style={{ flex: 1 }}
                      />
                    </View>
                  ))
                ) : (
                  <Text style={styles.closedNote}>Closed all day</Text>
                )}
              </View>
            );
          })}
        </View>
      ) : null}

      {onSave ? (
        <Button label="Save Working Hours" loading={saving} onPress={() => void onSave(serialized)} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: spacing.md },
  switchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    padding: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.line,
  },
  section: { gap: spacing.xs },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  rowGap: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  label: { fontSize: 13.5, fontWeight: "700", color: colors.ink900 },
  copyBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radii.pill,
    backgroundColor: colors.brand50,
  },
  copyBtnText: { fontSize: 11.5, fontWeight: "700", color: colors.brand700 },
  daysList: { gap: spacing.xs },
  dayCard: {
    padding: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.line,
    gap: spacing.xs,
  },
  dayTop: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  dayTitle: { fontSize: 14, fontWeight: "800", color: colors.ink900, width: 38 },
  splitBtn: {
    marginRight: "auto",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: radii.pill,
    backgroundColor: colors.ink100,
  },
  splitBtnText: { fontSize: 11, fontWeight: "700", color: colors.ink700 },
  rangeRow: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  dash: { fontSize: 12.5, fontWeight: "700", color: colors.ink500 },
  closedNote: { fontSize: 12, color: colors.ink500, fontStyle: "italic" },
});

