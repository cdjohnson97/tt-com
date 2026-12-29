import type { ApplicationStatus } from '@/lib/server/db/schema';
const LABELS: Record<ApplicationStatus, [text: string, style: string]> = { sent: ['Envoyée', ''], chosen: ['Choisie', 'ok'], rejected: ['Non retenue', 'off'], withdrawn: ['Retirée', 'off'] };
export const ApplicationChip = ({ status }: { status: ApplicationStatus }) => <span className={`chip ${LABELS[status][1]}`}>{LABELS[status][0]}</span>;
