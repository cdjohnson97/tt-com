import { Header } from '@/components/Header';
import { Link } from '@/components/Link';
export const Problem = ({ title, text }: { title: string; text: string }) => (
	<><Header title={title} narrow /><main className="page tight wrap narrow"><p>{text}</p><Link className="btn primary" href="/">Retour à l'accueil</Link></main></>
);
