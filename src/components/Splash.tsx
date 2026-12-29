import { LOGO } from '@/lib/logo';
import { InlineScript } from './InlineScript';
// Une fois par ouverture du site ; l'application Android joue la sienne (mobile/www/lancement.html). Un toucher la passe. Sans animation si le téléphone demande moins de mouvements.
const START = `try{if(!/TTcomApp/.test(navigator.userAgent)&&!sessionStorage.getItem('tt-lance')){sessionStorage.setItem('tt-lance','1');if(!matchMedia('(prefers-reduced-motion: reduce)').matches){var c=document.documentElement.classList,f=function(){c.remove('lancement');removeEventListener('pointerdown',f);removeEventListener('keydown',f)};c.add('lancement');setTimeout(f,4050);addEventListener('pointerdown',f);addEventListener('keydown',f)}}}catch(e){}`;
export function Splash() {
	return <><InlineScript html={START} /><div className="splash" aria-hidden="true"><div dangerouslySetInnerHTML={{ __html: LOGO }} /><p>TT<i>.com</i></p></div></>;
}
