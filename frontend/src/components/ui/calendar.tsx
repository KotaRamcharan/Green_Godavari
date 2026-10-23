"use client"

import * as React from "react"
import { ChevronLeft, ChevronRight } from "lucide-react"
import { DayPicker } from "react-day-picker"

import { cn } from "@/lib/utils"

export type CalendarProps = React.ComponentProps<typeof DayPicker> & {
  startMonth?: Date
  endMonth?: Date
}

function Calendar({
  className,
  classNames,
  showOutsideDays = true,
  startMonth,
  endMonth,
  ...props
}: CalendarProps) {
  return (
    <DayPicker
      showOutsideDays={showOutsideDays}
      className={cn("gg-calendar", className)}
      fromMonth={startMonth || (props as any).fromMonth}
      toMonth={endMonth || (props as any).toMonth}
      classNames={{
        months: "rdp-months",
        month: "rdp-month",
        caption: "rdp-caption",
        caption_label: "rdp-caption_label",
        nav: "rdp-nav",
        nav_button: "rdp-nav_button",
        nav_button_previous: "rdp-nav_button_previous",
        nav_button_next: "rdp-nav_button_next",
        table: "rdp-table",
        head_row: "rdp-head_row",
        head_cell: "rdp-head_cell",
        row: "rdp-row",
        cell: "rdp-cell",
        day: "rdp-day",
        day_selected: "rdp-day_selected",
        day_today: "rdp-day_today",
        day_outside: "rdp-day_outside",
        day_range_start: "rdp-day_range_start",
        day_range_end: "rdp-day_range_end",
        day_range_middle: "rdp-day_range_middle",
        day_disabled: "rdp-day_disabled",
        day_hidden: "rdp-day_hidden invisible",
        ...classNames,
      }}
      components={{
        IconLeft: ({ className: _c, ...iconProps }: any) => (
          <ChevronLeft size={15} {...iconProps} />
        ),
        IconRight: ({ className: _c, ...iconProps }: any) => (
          <ChevronRight size={15} {...iconProps} />
        ),
      } as any}
      {...props}
    />
  )
}
Calendar.displayName = "Calendar"

export { Calendar }
