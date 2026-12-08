/** Session flag set once the landing page intro has played. */
export const INTRO_SEEN_KEY = "metrix-intro-seen";

/**
 * Runs inline, before first paint: hides the server-rendered intro for visitors who have seen it or
 * asked for reduced motion, so it never flashes. The intro stays hidden without JavaScript too (see
 * the <noscript> rule beside it), otherwise it could never be dismissed.
 */
export const INTRO_SCRIPT = `try{if(matchMedia("(prefers-reduced-motion: reduce)").matches||sessionStorage.getItem("${INTRO_SEEN_KEY}")){document.head.insertAdjacentHTML("beforeend","<style>.mx-intro-sheet{display:none}</style>")}}catch(e){}`;
