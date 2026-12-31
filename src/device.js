// iPad i altres pantalles tàctils. «?app» força el mode d'app en un ordinador, per fer proves.
export const TOUCH = navigator.maxTouchPoints > 1, FORCED = new URLSearchParams(location.search).has('app'), APP = TOUCH || FORCED;
export const HOME = FORCED || navigator.standalone === true || matchMedia('(display-mode: standalone),(display-mode: fullscreen)').matches;
