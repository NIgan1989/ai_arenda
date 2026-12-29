import type {Role} from './domain';

// Q-882: questions about the account itself (deletion, password, language, role, notices) are answered by rules, without
// the AI model and without its permission: a short way to the screen and the button of that screen under the answer.
// The screens are ids of lib/assistant-screens.ts.
export function accountHelp(text:string,role:Role):{text:string;screen:string}|null{
 const s=String(text||'').toLowerCase();
 if(/удал[а-яё]*\s+(?:мой\s+|свой\s+)?(?:аккаунт|профил|учётн|учетн)|(?:аккаунт|профил)[а-яё]*\s+удал/.test(s))
  return {text:'Удалить аккаунт: Меню → Настройки → «Данные и безопасность» → «Удалить аккаунт». Сначала завершите брони и уборки, которые ещё идут.',screen:'safety'};
 // Codex PR #432: «пароль от Wi-Fi», «код от двери» are the stay's, not the account's: only a password to sign in.
 if(!/wi-?fi|вай-?фай|вайфай|сейф|дом[оа]фон|двер|замк|ключ/.test(s)&&/(?:сменить|поменять|забыл|забыла|восстанов|сброс|изменить|новый|не\s+помню)[а-яё]*\s+(?:мой\s+)?парол|парол[а-яё]*\s+(?:от\s+(?:аккаунт|приложени|входа)|не\s+подход)|выйти\s+(?:со?|из)\s+(?:все|друг)|(?:вход[а-яё]*\s+и\s+)?устройств|кто\s+вош[её]л/.test(s))
  return {text:'Пароль и устройства: Меню → Настройки → «Данные и безопасность» → «Вход и устройства». Там видно, где вы вошли, и можно выйти с других устройств.',screen:'safety'};
 if(/(?:язык|тіл|казах|қазақ|english|англ)/.test(s)&&/смен|помен|переключ|выбр|постав|ауыстыр/.test(s))
  return {text:'Язык: Меню → «Язык», выберите русский, қазақша или English.',screen:'profile'};
 if(/(?:смен|помен|переключ|друг)[а-яё]*\s+рол|рол[а-яё]*\s+(?:смен|помен)|стать\s+(?:владельц|исполнител|гост)|режим\s+(?:владельц|гост)/.test(s))
  return {text:role==='guest'?'Роль: Меню → «Сменить роль». Сдавать жильё — «Владелец», убирать — «Исполнитель». Имя и фото общие для всех ролей.':'Роль: Меню → «Сменить роль». Имя и фото общие для всех ролей.',screen:'profile'};
 if(/уведомлен|пуш|push|телеграм|telegram|не\s+приход[а-яё]*\s+(?:сообщ|оповещ)/.test(s))
  return {text:'Уведомления: Меню → Настройки → «Куда сообщать» — телефон и Telegram. Все прошлые уведомления в Меню → «Уведомления».',screen:'settings'};
 return null;
}
