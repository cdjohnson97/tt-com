import { sql, type SQL } from 'drizzle-orm';
import type { AnyPgColumn } from 'drizzle-orm/pg-core';
/**
 * À mettre autour d'une sous-requête lue comme une colonne. Quand une lecture ne porte que sur une table,
 * Drizzle retire le nom de table des colonnes du premier niveau : « businesses.id » deviendrait « id »
 * et désignerait la table de la sous-requête.
 */
export const whole = <T>(query: SQL<T>): SQL<T> => sql<T>`${query}`;

/** À ajouter à toute liste publique : rien d'une personne suspendue n'y paraît. */
export const notSuspended = (owner: AnyPgColumn) => whole(sql<boolean>`not exists (select 1 from users su where su.id = ${owner} and su.suspended_at is not null)`);
