import {one} from './operation-core';

// Тестовые участники (решение Дулата 2026-12-10, миграция 0121). Цифровой сотрудник «Оживление» каждый день
// регистрирует участников всех ролей через обычное приложение и проходит их дела, а workflow synthetic-users.yml
// сразу ставит им profiles.synthetic=1. Они живут в «закрытом мире»: видят только объекты, уборки и людей с той же
// пометкой, настоящие люди их не видят, админ видит всех с пометкой «Тестовый». Деньги (комиссии, сборы) для них
// не пишутся, в отзывы, рейтинги и цифры сервиса они не входят. Триггеры миграции 0121 не дают брони, отклику
// или назначению пересечь границу миров, даже если какой-то запрос забудет фильтр.

const ID=/^[A-Za-z0-9_-]{0,100}$/;
/** Мир участника в SQL: 1 тестовый, 0 настоящий (и для гостя без входа). `expr` — доверенный SQL (столбец). */
export const worldOf=(expr:string)=>`COALESCE((SELECT synthetic FROM profiles WHERE id=${expr}),0)`;
/** Условие «тот же мир, что у зрителя»: зритель передаётся id, а не параметром, чтобы фрагмент встраивался в любой
 *  запрос без сдвига параметров. Пустой id — гость без входа (настоящий мир). */
export function sameWorldSql(ownerExpr:string,viewer:string){
 // An id of another shape (a system actor) never names a profile: it reads as the real world.
 const id=ID.test(viewer)?viewer:'';
 return `${worldOf(ownerExpr)}=${worldOf(`'${id}'`)}`;
}
/** Только настоящие участники (для отзывов, цифр, денег). */
export const realSql=(expr:string)=>`${worldOf(expr)}=0`;

/** «Бесплатно до 50 000 участников» (решение 2026-12-10, вместо «14 дней бесплатно»): пока настоящих участников
 *  меньше platform_billing.free_until_users, комиссии и сборы пишутся бесплатными. 0 — порог выключен. */
export const launchFreeSql=()=>`(COALESCE((SELECT free_until_users FROM platform_billing WHERE id='global'),0)>(SELECT COUNT(*) FROM profiles WHERE synthetic=0))`;
export async function launchFree(db:D1Database){
 const r=await one(db,`SELECT COALESCE((SELECT free_until_users FROM platform_billing WHERE id='global'),0) until,(SELECT COUNT(*) FROM profiles WHERE synthetic=0) real`);
 const until=Number(r?.until||0),real=Number(r?.real||0);
 return {on:until>real,until,real};
}
export async function isSynthetic(db:D1Database,userId:string){
 return !!(await one(db,'SELECT synthetic FROM profiles WHERE id=?',userId))?.synthetic;
}
