import { View } from "react-native";
import { Avatar } from "@/components/ui/avatar";
import { cn } from "@/lib/cn";

interface Avatar32Props {
  name: string;
  photoUrl?: string | null;
  className?: string;
}

/**
 * The legacy list-row face, now a thin wrapper of the one square `Avatar`
 * (PFA M-2, design sheet SHIP AV-1-1). The class it replaced was `w-8 h-8`,
 * which is 28 px on native (NativeWind rem = 14 px), so it draws `Avatar`
 * at 28: the same box, the same "F·L" initials, now with expo-image caching
 * and the load-failure fallback. A caller's `className` still lands on an
 * outer clip box. Every caller prints the name beside the face, so the face
 * is decorative: hidden from screen readers, no second stop per row.
 */
export function Avatar32({ name, photoUrl, className }: Avatar32Props) {
  const face = <Avatar size={28} name={name} photoUrl={photoUrl} decorative />;
  if (!className) return face;
  return <View className={cn("overflow-hidden", className)}>{face}</View>;
}
