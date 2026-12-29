'use client';
/** Un petit script lancé avant le premier affichage. Voir le guide Next « preventing-flash-before-hydration ». */
export function InlineScript({ html }: { html: string }) {
	return <script type={typeof window === 'undefined' ? 'text/javascript' : 'text/plain'} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: html }} />;
}
