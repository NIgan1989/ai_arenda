import {API_URL} from './api';
import type {Role} from './model';

// The film of a role (the owner's ask of 2026-11-30: «будто его нарисовали … сними красивый ролик не быстрый, а реально
// показывающий все этапы … как с длинным видео, сверху описание, снизу видео»). One upright film per role: the real app on
// the real map of Pavlodar, at its own pace, each step written above the phone, with a calm music of our own. It streams
// from our site in six-second parts (HLS), like the film of the service (HowItWorks.tsx). A role with a film is offered
// the film on its first entry instead of the short clips (RoleIntro.tsx); the others keep the clips until theirs is shot.
// 2026-12-02 (a tester: «слишком долго, такое никто не смотрит»): each role also has a short film under a minute, in the
// style of a launch video: the camera goes to the finger, quick cuts, two or three words on screen. The card over the map
// plays the short one; the long one stays on the menu page as «Подробно».
export type RoleFilm={url:string;poster:number;length:string;note:string;short:{url:string;length:string;note:string}};
export const ROLE_FILMS:Partial<Record<Role,RoleFilm>>=/* i18n */{
 guest:{url:API_URL+'/video/role-guest/index.m3u8',poster:require('../assets/intro/guest-film-poster.jpg'),length:'5:25',note:'Путь гостя: поиск, бронь, дорога, оплата, заселение, выезд и отзыв.',short:{url:API_URL+'/video/role-guest-short/index.m3u8',length:'0:50',note:'Найти, забронировать, оплатить и заселиться.'}},
 owner:{url:API_URL+'/video/role-owner/index.m3u8',poster:require('../assets/intro/owner-film-poster.jpg'),length:'8:24',note:'Путь владельца: объект, заявка, исполнитель, заселение, выезд, уборка и автопилот.',short:{url:API_URL+'/video/role-owner-short/index.m3u8',length:'0:42',note:'Заявки, уборка и автопилот за минуту.'}},
 cleaner:{url:API_URL+'/video/role-cleaner/index.m3u8',poster:require('../assets/intro/cleaner-film-poster.jpg'),length:'7:26',note:'Путь исполнителя: предложение, назначение, дорога, уборка, отчёт, оплата и ИИ.',short:{url:API_URL+'/video/role-cleaner-short/index.m3u8',length:'0:26',note:'Взять уборку, отчитаться и получить оплату.'}},
};
