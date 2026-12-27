/** The calendar day here (its local midnight), moving on at midnight (Today, Yesterday). */
import * as React from "react";
import { AppState } from "react-native";

const today = () => new Date(Date.now()).setHours(0, 0, 0, 0);

export function useLocalDay(): number {
  const [day, setDay] = React.useState(today);
  React.useEffect(() => {
    const now = new Date(Date.now());
    const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime();
    const timer = setTimeout(() => setDay(today()), midnight - now.getTime() + 100);
    // A timer does not run while the app is in the background.
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") setDay(today());
    });
    return () => {
      clearTimeout(timer);
      sub.remove();
    };
  }, [day]);
  return day;
}
