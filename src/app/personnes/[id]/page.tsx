import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { Header } from '@/components/Header';
import { Link } from '@/components/Link';
import { Person } from '@/components/Person';
import { getDb } from '@/lib/server/db';
import { getMe, isId } from '@/lib/server/session';
import { publicProfile } from '@/lib/server/users';
type Props = { params: Promise<{ id: string }> };
const find = cache(async (id: string) => (isId(id) ? publicProfile(await getDb(), id) : null));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
	const person = await find((await params).id);
	return person ? { title: person.name } : {};
}

export default async function PublicProfilePage({ params }: Props) {
	const person = await find((await params).id);
	if (!person) notFound();
	return <><Header title="Profil" back="/" narrow /><main className="page tight wrap narrow"><Person person={person} />{!person.example && (await getMe())?.id !== person.id && <Link className="link quiet" href={`/signaler/personne/${person.id}`}>Signaler cette personne</Link>}</main></>;
}
