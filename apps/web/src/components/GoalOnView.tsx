"use client";

import { useEffect, useRef } from "react";
import { ANALYTICS_READY_EVENT, reachGoal, reachMetrikaGoal, type Goal } from "@/lib/analytics";

// Цель при открытии страницы — один раз за показ, даже если эффект запустится повторно
export function GoalOnView({ goal }: { goal: Goal }) {
  const delivery = useRef({ goal, recorded: false, sent: false });
  useEffect(() => {
    if (delivery.current.goal !== goal) delivery.current = { goal, recorded: false, sent: false };
    const current = delivery.current;
    const send = () => {
      if (current.sent) return;
      if (!current.recorded) {
        current.recorded = true;
        current.sent = reachGoal(goal);
      } else {
        current.sent = reachMetrikaGoal(goal);
      }
    };
    window.addEventListener(ANALYTICS_READY_EVENT, send);
    send();
    return () => window.removeEventListener(ANALYTICS_READY_EVENT, send);
  }, [goal]);
  return null;
}
