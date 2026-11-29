import type {Role} from './model';

// «Как это работает» (the owner's ask of 2026-11-29: short clips of our own app, with real-sounding names, so that
// a guest, an owner and a cleaner see the system they sign up for). Each scene is a few seconds of the real app,
// recorded on the stand with Данияр (guest), Мадина (owner) and Сауле (cleaner); the clips are mobile/assets/intro/.
// The words are short and plain: what the person does and what the service does for them.
export type IntroScene={clip:string;title:string;text:string};

// Raise it when the clips change enough to be shown again to everyone.
export const INTRO_VERSION=1;
export const introKey=(role:Role)=>'aiqonaq-intro-'+role+'-v'+INTRO_VERSION;
export const introRoleName:Record<Role,string>=/* i18n */{guest:'Гость',owner:'Владелец',cleaner:'Исполнитель'};

export const INTRO:Record<Role,IntroScene[]>=/* i18n */{
 guest:[
  {clip:'guest-map',title:'Выберите место на карте',text:'Цены и свободные варианты видны сразу. Список сортируется по цене и расстоянию.'},
  {clip:'guest-request',title:'Отправьте заявку',text:'Сумма, депозит и условия видны до отправки. Владелец отвечает в течение 15 минут.'},
  {clip:'guest-route',title:'Адрес и маршрут',text:'После подтверждения в брони появляются адрес и маршрут на машине или пешком.'},
  {clip:'guest-pay',title:'Оплата владельцу напрямую',text:'Перевод на Kaspi по реквизитам из брони. Сервис деньги за жильё не принимает.'},
  {clip:'guest-checkin',title:'Заселение без встречи',text:'Перед заездом откроется «Как заселиться». На месте проведите «Я заселился».'},
  {clip:'guest-checkout',title:'Выезд',text:'Проведите «Я выехал». Владелец проверит жильё и вернёт депозит.'},
 ],
 owner:[
  {clip:'owner-request',title:'Заявка с оценкой риска',text:'ИИ-администратор проверяет гостя. После подтверждения брони уборка публикуется сама.'},
  {clip:'owner-payment',title:'Оплата от гостя',text:'Гость платит вам напрямую на Kaspi. Проверьте поступление и подтвердите.'},
  {clip:'owner-cleaner',title:'Выбор исполнителя',text:'Исполнители откликаются на уборку. В отклике опыт, график и проверка личности.'},
  {clip:'owner-acceptance',title:'Приёмка уборки',text:'Отчёт по чек-листу приходит после уборки. Примите работу или верните на доработку.'},
  {clip:'owner-pay-cleaner',title:'Оплата исполнителю',text:'Переведите оплату исполнителю напрямую, отметьте перевод и оцените работу.'},
  {clip:'owner-autopilot',title:'Автопилот',text:'ИИ-администратор отвечает на заявки, выбирает исполнителей и принимает уборки по вашим правилам. Входит в тариф 4% с заселения.'},
  {clip:'owner-report',title:'Отчёт автопилота',text:'Всё, что ИИ-администратор сделал без вас, собрано в одном списке.'},
 ],
 cleaner:[
  {clip:'cleaner-offer',title:'Уборки рядом',text:'Район, время и оплата видны заранее. Проведите по кнопке, и отклик уйдёт владельцу.'},
  {clip:'cleaner-start',title:'Начало уборки',text:'Адрес, время и оплата в одной карточке. После свайпа идёт таймер уборки.'},
  {clip:'cleaner-report',title:'Чек-лист и отчёт',text:'Отметьте пункты и отправьте отчёт. После приёмки владелец переводит оплату вам напрямую.'},
 ],
};
