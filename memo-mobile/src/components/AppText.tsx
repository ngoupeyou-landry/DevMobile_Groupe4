import { Text, type TextProps, type TextStyle, type StyleProp } from 'react-native';
import { C, TYPE, type TypeName } from '@/theme';

type Props = TextProps & {
  variant?: TypeName;
  color?: string;
  center?: boolean;
  style?: StyleProp<TextStyle>;
};

// Texte de l'application avec la typographie du design system
export default function AppText({ variant = 'body', color = C.text, center, style, ...rest }: Props) {
  return <Text {...rest} style={[TYPE[variant], { color }, center && { textAlign: 'center' }, style]} />;
}
