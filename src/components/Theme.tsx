import { Icon } from './Icon';
import { ThemeToggle } from './ThemeToggle';
export const Theme = ({ text }: { text?: string }) => <ThemeToggle moon={<Icon name="dark_mode" />} sun={<Icon name="light_mode" />} text={text} />;
