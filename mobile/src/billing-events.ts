// The service card was linked or unlinked (Q-557): the lines that ask for a card change at once, not at the next poll.
type Listener=(card:boolean)=>void;
const listeners=new Set<Listener>();
export function onCardChange(fn:Listener){listeners.add(fn);return ()=>{listeners.delete(fn);};}
export function cardChanged(card:boolean){listeners.forEach(fn=>fn(card));}
