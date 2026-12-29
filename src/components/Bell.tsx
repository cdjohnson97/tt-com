import { Badge } from './Counts';
import { Icon } from './Icon';
import { Link } from './Link';
export const Bell = () => <Link className="bell" href="/notifications" aria-label="Notifications"><Icon name="notifications" /><Badge of="avis" /></Link>;
