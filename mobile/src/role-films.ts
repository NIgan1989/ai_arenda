import {API_URL} from './api';
import type {Role} from './model';

// The film of a role (the owner's ask of 2026-11-30: «будто его нарисовали … сними красивый ролик не быстрый, а реально
// показывающий все этапы … как с длинным видео, сверху описание, снизу видео»). One upright film per role: the real app on
// the real map of Pavlodar, at its own pace, each step written above the phone, with a calm music of our own. It streams
// from our site in six-second parts (HLS), like the film of the service (HowItWorks.tsx). A role with a film is offered
// the film on its first entry instead of the short clips (RoleIntro.tsx); the others keep the clips until theirs is shot.
export type RoleFilm={url:string;poster:number;length:string;note:string};
export const ROLE_FILMS:Partial<Record<Role,RoleFilm>>=/* i18n */{
 guest:{url:API_URL+'/video/role-guest/index.m3u8',poster:require('../assets/intro/guest-film-poster.jpg'),length:'5:25',note:'Путь гостя: поиск, бронь, дорога, оплата, заселение, выезд и отзыв.'},
 owner:{url:API_URL+'/video/role-owner/index.m3u8',poster:require('../assets/intro/owner-film-poster.jpg'),length:'8:24',note:'Путь владельца: объект, заявка, исполнитель, заселение, выезд, уборка и автопилот.'},
 cleaner:{url:API_URL+'/video/role-cleaner/index.m3u8',poster:require('../assets/intro/cleaner-film-poster.jpg'),length:'7:26',note:'Путь исполнителя: предложение, назначение, дорога, уборка, отчёт, оплата и ИИ.'},
};
