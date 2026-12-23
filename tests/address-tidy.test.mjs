// Q-054: an address on a card is written short: «д. 3, кв. 67», not «дом 3, квартира 67».
import {test} from 'node:test';import assert from 'node:assert/strict';
import {load} from './helpers/platform.mjs';
const {tidyAddress}=await load('address-text');
test('«дом» and «квартира» are written short on a card',()=>{
 assert.equal(tidyAddress('Вымышленный проезд Тестовый, дом 3, квартира 67'),'Вымышленный проезд Тестовый, д. 3, кв. 67');
 assert.equal(tidyAddress('Толстого, 5, кв. 12'),'Толстого, 5, кв. 12');
 assert.equal(tidyAddress('улица Квартирная, 4'),'улица Квартирная, 4','a word inside a name is kept');
});
