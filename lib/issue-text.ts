import {t} from './i18n';
// An appeal added to later keeps one text: «…\nДополнение: …» (lib/service.ts, issueWrite). The newest addition is what
// the participant needs now (Q-730: «горячей воды нет» behind an old «предоплата мимо брони»), so the administrator's
// rows show it first and the AI triages the topic by it.
export const ISSUE_ADDITION='\nДополнение: ';
export function latestIssue(description:string):{text:string;added:boolean}{
 const parts=String(description||'').split(ISSUE_ADDITION);
 return parts.length>1?{text:parts[parts.length-1].trim(),added:true}:{text:parts[0],added:false};
}
/** The row title of an appeal for the administrator: the newest addition first, marked as one. */
export function issueTitle(description:string){const l=latestIssue(description);return l.added?t('Дополнение')+': '+l.text:l.text;}
