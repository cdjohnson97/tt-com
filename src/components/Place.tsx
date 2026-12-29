import { formatPlace } from '@/lib/format';
import { getPlace } from '@/lib/server/session';
import { Icon } from './Icon';
import { Link } from './Link';
export async function Place() {
	const { city, district } = await getPlace();
	return <Link className="chip tap place" href="/lieu"><Icon name="location_on" size={16} /><span>{formatPlace(city, district)}</span><Icon name="keyboard_arrow_down" size={16} /></Link>;
}
