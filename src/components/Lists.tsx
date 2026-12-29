'use client';
import { createContext, useContext, type ReactNode } from 'react';
import type { Lists } from '@/lib/catalog';
const Context = createContext<Lists>({ cities: [], categories: [] });
/** Villes et catégories pour les formulaires, données une fois par la page. */
export const ListsProvider = ({ value, children }: { value: Lists; children: ReactNode }) => <Context value={value}>{children}</Context>;
export const useLists = () => useContext(Context);
