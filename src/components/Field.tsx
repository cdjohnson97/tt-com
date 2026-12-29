import type { ReactNode } from 'react';
export const Field = ({ label, error, children }: { label: string; error?: string; children: ReactNode }) => (
	<label className="field"><span>{label}</span>{children}{error && <span className="err" role="alert">{error}</span>}</label>
);
export const Problem = ({ text }: { text?: string }) => (text ? <p className="notice bad" role="alert">{text}</p> : null);
