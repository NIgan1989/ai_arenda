// Q-187: a long text is cut at a word with «…», not in the middle of one («…жалуются на шум. П»).
export const clip=(text:string,max:number)=>{const v=String(text||'').replace(/\s+/g,' ').trim();if(v.length<=max)return v;const cut=v.slice(0,max-1),space=cut.lastIndexOf(' ');return (space>max/2?cut.slice(0,space):cut).replace(/[\s,.;:·—-]+$/,'')+'…';};
