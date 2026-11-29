import type {Role} from './model';

// «Как это работает» (the owner's ask of 2026-11-29: short clips of our own app, with real-sounding names, so that
// a guest, an owner and a cleaner see the system they sign up for). Each scene is a few seconds of the real app,
// recorded on the stand with Данияр (guest), Мадина (owner) and Сауле (cleaner); the clips are mobile/assets/intro/.
// The words are short and plain: what the person does and what the service does for them.
// A role's scenes go in the order of a booking. The first entry into the role shows only those marked «first»
// (about a minute, so that it is watched to the end); the menu page «Как это работает» plays them all.
// The second shoot (2026-11-29, the owner's «роликов не мало?») added the listing, the chats, the questions to the
// ИИ-администратор, the cleaner's day and earnings.
export type IntroScene={clip:string;title:string;text:string;first?:boolean};

// Raise it when the clips change enough to be shown again to everyone.
export const INTRO_VERSION=1;
export const introKey=(role:Role)=>'aiqonaq-intro-'+role+'-v'+INTRO_VERSION;
export const introRoleName:Record<Role,string>=/* i18n */{guest:'Гость',owner:'Владелец',cleaner:'Исполнитель'};

export const INTRO:Record<Role,IntroScene[]>=/* i18n */{
 guest:[
  {clip:'guest-map',first:true,title:'Выберите место на карте',text:'Цены и свободные варианты видны сразу. Список сортируется по цене и расстоянию.'},
  {clip:'guest-page',title:'Страница жилья',text:'Фото, цена, правила и гарантия заселения. Видно, подтвердил ли владелец личность.'},
  {clip:'guest-request',first:true,title:'Отправьте заявку',text:'Сумма, депозит и условия видны до отправки. Владелец отвечает в течение 15 минут.'},
  {clip:'guest-chat',title:'Чат с владельцем',text:'Вопросы по брони решаются в чате. Звонок тоже идёт внутри приложения.'},
  {clip:'guest-route',first:true,title:'Адрес и маршрут',text:'После подтверждения в брони появляются адрес и маршрут на машине или пешком.'},
  {clip:'guest-way',title:'В пути',text:'Приложение ведёт по поворотам и сообщает, когда вы на месте.'},
  {clip:'guest-pay',first:true,title:'Оплата владельцу напрямую',text:'Перевод на Kaspi по реквизитам из брони. Сервис деньги за жильё не принимает.'},
  {clip:'guest-ask',first:true,title:'Вопрос ИИ-администратору',text:'Спросите, например, где взять ключи. Ответ приходит сразу и относится к вашей брони.'},
  {clip:'guest-checkin',first:true,title:'Заселение без встречи',text:'Перед заездом откроется «Как заселиться». На месте проведите «Я заселился».'},
  {clip:'guest-checkout',first:true,title:'Выезд',text:'Проведите «Я выехал». Владелец проверит жильё и вернёт депозит.'},
  {clip:'guest-return',title:'Возврат депозита и отзыв',text:'Подтвердите возврат депозита и оцените проживание. Расчёт по брони закрыт.'},
  {clip:'guest-categories',title:'Не только жильё',text:'Баня, банкетный зал, досуг, спорт и авто бронируются так же: выбор в «Что ищете».'},
  {clip:'guest-bath',title:'Баня по часам',text:'Выберите часы. Сумма, депозит и условия видны до заявки.'},
  {clip:'guest-hall',title:'Банкетный зал',text:'Цена за гостя. Итог за всех гостей приложение считает само.'},
  {clip:'guest-roles',title:'Три роли в одном аккаунте',text:'Гость, владелец и исполнитель переключаются в одно касание.'},
 ],
 owner:[
  {clip:'owner-add',first:true,title:'Добавление объекта',text:'Расскажите об объекте своими словами. ИИ-администратор заполнит поля, останется проверить.'},
  {clip:'owner-publish',title:'Публикация',text:'Адрес, фото и предпросмотр глазами гостя. После публикации объект появляется на карте.'},
  {clip:'owner-request',first:true,title:'Заявка с оценкой риска',text:'ИИ-администратор проверяет гостя. После подтверждения брони уборка публикуется сама.'},
  {clip:'owner-cleaner',first:true,title:'Выбор исполнителя',text:'Исполнители откликаются на уборку. В отклике опыт, график и проверка личности.'},
  {clip:'owner-chat',title:'Чат с гостем',text:'Гость пишет вам в приложении. Звонок тоже идёт внутри приложения.'},
  {clip:'owner-payment',first:true,title:'Оплата от гостя',text:'Гость платит вам напрямую на Kaspi. Проверьте поступление и подтвердите.'},
  {clip:'owner-checkin',title:'Заселение',text:'Гость отмечает заселение, вы подтверждаете. Начинается отсчёт до выезда.'},
  {clip:'owner-checkout',title:'Выезд без поездки',text:'Если вы не ответили за полчаса, выезд гостя подтверждает ИИ-администратор.'},
  {clip:'owner-deposit',title:'Возврат депозита',text:'Отметьте, что жильё в порядке, и верните депозит гостю напрямую.'},
  {clip:'owner-acceptance',first:true,title:'Приёмка уборки',text:'Отчёт по чек-листу приходит после уборки. Примите работу или верните на доработку.'},
  {clip:'owner-pay-cleaner',first:true,title:'Оплата исполнителю',text:'Переведите оплату исполнителю напрямую, отметьте перевод и оцените работу.'},
  {clip:'owner-ask',title:'Вопрос ИИ-администратору',text:'Спросите, что требует внимания. В ответе неподтверждённые оплаты и план на день.'},
  {clip:'owner-rules',title:'Правила автопилота',text:'Задайте, через сколько минут без вашего ответа ИИ-администратор действует сам.'},
  {clip:'owner-autopilot',first:true,title:'Автопилот',text:'ИИ-администратор отвечает на заявки, выбирает исполнителей и принимает уборки по вашим правилам. Входит в тариф 4% с заселения.'},
  {clip:'owner-report',title:'Отчёт автопилота',text:'Всё, что ИИ-администратор сделал без вас, собрано в одном списке.'},
 ],
 cleaner:[
  {clip:'cleaner-offer',first:true,title:'Уборки рядом',text:'Район, время и оплата видны заранее. Проведите по кнопке, и отклик уйдёт владельцу.'},
  {clip:'cleaner-day',first:true,title:'Мой день',text:'Уборки на день собраны в маршрут: время, расстояние и сумма. Рядом план на неделю.'},
  {clip:'cleaner-start',first:true,title:'Начало уборки',text:'Адрес, время и оплата в одной карточке. После свайпа идёт таймер уборки.'},
  {clip:'cleaner-report',first:true,title:'Чек-лист и отчёт',text:'Отметьте пункты и отправьте отчёт. После приёмки владелец переводит оплату вам напрямую.'},
  {clip:'cleaner-earnings',first:true,title:'Заработок',text:'Заработок за неделю по дням. Видно, какие уборки оплачены и какие ждут оплаты.'},
 ],
};
// The first entry into a role: the short set.
export const firstScenes=(role:Role)=>INTRO[role].filter(scene=>scene.first);
