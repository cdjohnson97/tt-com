/** Qui répond pour TT.com. Lu au moment d'afficher la page, pour changer sans reconstruire. */
export const Contact = () => process.env.CONTACT ? <p>Pour nous écrire : <b>{process.env.CONTACT}</b></p> : <p className="notice">Contact de TT.com : à compléter avant l'ouverture.</p>;
