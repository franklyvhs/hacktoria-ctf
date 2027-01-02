"use client";

import { useEffect, useState } from "react";

/**
 * Renders event times in the VISITOR's local timezone (e.g. "16:00 IST" for
 * someone in India), with the zone abbreviation so VPN/off-by-timezone cases
 * are instantly visible. Server-renders in UTC first (the canonical zone) and
 * swaps to local time in the browser, so hydration never mismatches.
 */

type DayTime = { day: string; time: string; zone: string };

function dayTime(iso: string, timeZone?: string): DayTime {
  const opts: Intl.DateTimeFormatOptions = {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    hourCycle: "h23",
    timeZoneName: "short",
  };
  if (timeZone) opts.timeZone = timeZone;
  const parts = new Intl.DateTimeFormat("en-GB", opts).formatToParts(
    new Date(iso)
  );
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return {
    day: get("day") + "." + get("month") + "." + get("year"),
    time: get("hour") + ":" + get("minute"),
    zone: get("timeZoneName"),
  };
}

function render(startsAt: string, endsAt: string | undefined, timeZone?: string): string {
  const start = dayTime(startsAt, timeZone);
  if (!endsAt) {
    return start.day + " - " + start.time + " " + start.zone;
  }
  const end = dayTime(endsAt, timeZone);
  if (start.day === end.day) {
    return start.day + " - " + start.time + " \u2192 " + end.time + " " + end.zone;
  }
  return (
    start.day +
    " - " +
    start.time +
    " " +
    start.zone +
    " \u2192 " +
    end.day +
    " - " +
    end.time +
    " " +
    end.zone
  );
}

export default function LocalTime({
  startsAt,
  endsAt,
}: {
  startsAt: string;
  endsAt?: string;
}) {
  const [text, setText] = useState(() => render(startsAt, endsAt, "UTC"));

  useEffect(() => {
    setText(render(startsAt, endsAt));
  }, [startsAt, endsAt]);

  return <>{text}</>;
}
