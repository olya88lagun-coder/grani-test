"use client";

import { useEffect, useRef } from "react";
import { ANALYTICS_READY_EVENT, reachGoal, reachMetrikaGoal, type Goal } from "@/lib/analytics";

// Цель при открытии страницы — один раз за показ, даже если эффект запустится повторно
export function GoalOnView({ goal, targetId }: { goal: Goal; targetId?: string }) {
  const delivery = useRef({ goal, recorded: false, sent: false });
  useEffect(() => {
    if (delivery.current.goal !== goal) delivery.current = { goal, recorded: false, sent: false };
    const current = delivery.current;
    let visible = !targetId;
    const send = () => {
      if (!visible) return;
      if (current.sent) return;
      if (!current.recorded) {
        current.recorded = true;
        current.sent = reachGoal(goal);
      } else {
        current.sent = reachMetrikaGoal(goal);
      }
    };
    window.addEventListener(ANALYTICS_READY_EVENT, send);
    const target = targetId ? document.getElementById(targetId) : null;
    const observer: IntersectionObserver | null = target && typeof IntersectionObserver !== "undefined" ? new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting && entry.intersectionRatio >= 0.1)) return;
      visible = true;
      send();
      observer?.disconnect();
    }, { threshold: 0.1 }) : null;
    if (target && observer) observer.observe(target);
    send();
    return () => { observer?.disconnect(); window.removeEventListener(ANALYTICS_READY_EVENT, send); };
  }, [goal, targetId]);
  return null;
}
