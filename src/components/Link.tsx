import NextLink from 'next/link';
import type { ComponentProps } from 'react';
/** Lien sans chargement anticipé : on ne dépense pas les données mobiles pour une page peut-être jamais ouverte. */
export const Link = (props: ComponentProps<typeof NextLink>) => <NextLink prefetch={false} {...props} />;
