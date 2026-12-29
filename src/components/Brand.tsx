import { Link } from './Link';
/** Le logo et le nom, qui ramènent à l'accueil. */
export function Brand() {
	return <Link className="brand" href="/"><span className="mark" /><span>TT<i>.com</i></span></Link>;
}
