import Ionicons from '@expo/vector-icons/Ionicons';
import { C } from '@/theme';

export type IconName = keyof typeof Ionicons.glyphMap;

type Props = { name: IconName; size?: number; color?: string };

export default function Icon({ name, size = 22, color = C.text }: Props) {
  return <Ionicons name={name} size={size} color={color} />;
}
