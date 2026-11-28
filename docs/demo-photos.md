# Фото тестовых объектов

Тестовые объекты боевой базы (id `a10e0000-0000-4000-8001-…`) показывают реальные фото своего типа: квартира, студия, дом, хостел, гостиница, база отдыха, баня, сауна, банкетный зал, кафе, а с 2026-11-28 и все виды «Досуг», «Спорт», «Авто» (лофт, фотостудия, конференц-зал, караоке, детская комната, юрта, квест, поле, корт, спортзал, бильярд, игровой клуб, автомойка, шиномонтаж, автосервис, детейлинг).

Тестовые места этих видов в Павлодаре (по одному на вид, 17 мест) записывает `scripts/demo-venues/seed-demo-venues.mjs` из `scripts/demo-venues/demo-venues.sql` (строит `build-demo-venues.mjs` кодом сервиса) в том же workflow перед фото. Фото для новых видов подобраны workflow «Pick photos for the test listings» (`scripts/demo-photos/pick-commons.mjs`: поиск в Commons, только свободные лицензии, листы для выбора на глаз).

- Список фото по типам и авторы: `scripts/demo-photos/photos.json`. Все фото со свободными лицензиями (CC0, CC BY, CC BY-SA) с Wikimedia Commons; фото уменьшены до 1280 px, другие изменения не вносились.
- Загрузка: workflow «Photos of the test listings» (`.github/workflows/demo-photos.yml`) запускается сам после слияния в main, если меняется список или скрипт; можно запустить вручную. Скрипт `scripts/demo-photos/seed-demo-photos.mjs` даёт каждому объекту 4 своих копии (фото владельца объекта, свой объект в R2), повторный запуск ничего не дублирует.
- Отпечатки этих фото (`media_prints`) пустые: одно и то же фото у разных тестовых объектов не считается кражей фото. Для настоящих объявлений проверка работает как раньше.

## Авторы

| Фото | Автор | Лицензия | Источник |
|---|---|---|---|
| JPAD living room.jpg | Jannahplace | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:JPAD_living_room.jpg |
| Living room (Unsplash).jpg | Jarosław Ceborski jarson | CC0 | https://commons.wikimedia.org/wiki/File:Living_room_(Unsplash).jpg |
| Brier Living Room.jpg | ChrisCaparro | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Brier_Living_Room.jpg |
| Biliothèque ALBI et bureau VOLGA.jpg | TEMAHOME President | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Bilioth%C3%A8que_ALBI_et_bureau_VOLGA.jpg |
| Brand.Darina.jpg | N.faskhutdinova | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Brand.Darina.jpg |
| Bedroom with marine puzzles on wall.jpg | aismallard | CC BY-SA 3.0 | https://commons.wikimedia.org/wiki/File:Bedroom_with_marine_puzzles_on_wall.jpg |
| Holiday Inn Moscow Sokolniki, interiors (8034785305).jpg | jimmyweee | CC BY 2.0 | https://commons.wikimedia.org/wiki/File:Holiday_Inn_Moscow_Sokolniki,_interiors_(8034785305).jpg |
| Lake Bedroom Guatemala 2018.jpg | jjmusgrove | CC BY 2.0 | https://commons.wikimedia.org/wiki/File:Lake_Bedroom_Guatemala_2018.jpg |
| Bedroom of guesthouse.jpg | Fquasie | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Bedroom_of_guesthouse.jpg |
| Dacha with blackened wood siding (Moscow Oblast, Russia, Sept 2026) 02.jpg | Retired electrician | CC0 | https://commons.wikimedia.org/wiki/File:Dacha_with_blackened_wood_siding_(Moscow_Oblast,_Russia,_Sept_2026)_02.jpg |
| Alabuga.jpg | Julia172010 | CC BY-SA 3.0 | https://commons.wikimedia.org/wiki/File:Alabuga.jpg |
| Kornienko house.jpg | Master lpc | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Kornienko_house.jpg |
| House in Karaganda.jpg | Aiviq-2 | CC BY 3.0 | https://commons.wikimedia.org/wiki/File:House_in_Karaganda.jpg |
| Dacha with blackened wood siding (Moscow Oblast, Russia, Sept 2026) 06.jpg | Retired electrician | CC0 | https://commons.wikimedia.org/wiki/File:Dacha_with_blackened_wood_siding_(Moscow_Oblast,_Russia,_Sept_2026)_06.jpg |
| 20230520 Hotel room in Saint Petersburg 05.jpg | Sergey A. | CC BY 4.0 | https://commons.wikimedia.org/wiki/File:20230520_Hotel_room_in_Saint_Petersburg_05.jpg |
| Qsh twin (10942953985).jpg | Barnacles Budget Accommodation from Ireland | CC BY 2.0 | https://commons.wikimedia.org/wiki/File:Qsh_twin_(10942953985).jpg |
| Bunked double bed with a wooden frame. (51539646151).jpg | Nenad Stojkovic | CC BY 2.0 | https://commons.wikimedia.org/wiki/File:Bunked_double_bed_with_a_wooden_frame._(51539646151).jpg |
| Bunk bed (wooden).jpg | Steven Pavlov | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Bunk_bed_(wooden).jpg |
| The cabin.jpg | Gsanjeev | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:The_cabin.jpg |
| Bunk beds (panoramio (1297)).jpg | logan watson | CC BY 3.0 | https://commons.wikimedia.org/wiki/File:Bunk_beds_(panoramio_(1297)).jpg |
| The Grove Lobby.jpg | Rockwell Land | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:The_Grove_Lobby.jpg |
| Chzlobby.JPG | ZaraHotels | CC BY-SA 3.0 | https://commons.wikimedia.org/wiki/File:Chzlobby.JPG |
| MezzanineHotelChristianiaTeater.jpg | Orjanarvola | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:MezzanineHotelChristianiaTeater.jpg |
| Harvia Ventura sauna.jpg | Johnnidian | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Harvia_Ventura_sauna.jpg |
| Sauna in Meremäe, Setomaa.jpg | Klarqa | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Sauna_in_Merem%C3%A4e,_Setomaa.jpg |
| Sha2017-sauna.jpg | Korrupt | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Sha2017-sauna.jpg |
| Saunaskäik..jpg | Sillerkiil | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Saunask%C3%A4ik..jpg |
| Ribka.jpg | PressGPNS | CC BY-SA 3.0 | https://commons.wikimedia.org/wiki/File:Ribka.jpg |
| Swimming pool Gan Shmuel.jpg | Laliv g | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Swimming_pool_Gan_Shmuel.jpg |
| Seaside sauna in Kirkkonummi.jpg | JIP | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Seaside_sauna_in_Kirkkonummi.jpg |
| Puri Bali Grand Ballroom at Paradisus by Meliá Bali.jpg | Paradisus Bali | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Puri_Bali_Grand_Ballroom_at_Paradisus_by_Meli%C3%A1_Bali.jpg |
| Event Hall in Colombia.jpg | PapiPijuan | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Event_Hall_in_Colombia.jpg |
| Fnp venues.jpg | Fnpvenues11 | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Fnp_venues.jpg |
| M4ROOT.00 00 26 19.Still004.jpg | Mahmoud123hissein | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:M4ROOT.00_00_26_19.Still004.jpg |
| Banqueting Room of the Adelaide Town Hall, June 2026 (DSCF7369).jpg | Yu Chu Chin | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Banqueting_Room_of_the_Adelaide_Town_Hall,_June_2026_(DSCF7369).jpg |
| Restaurant in Place D'Youville, Quebec City.jpg | Wilfredor | CC0 | https://commons.wikimedia.org/wiki/File:Restaurant_in_Place_D%27Youville,_Quebec_City.jpg |
| Restaurant Näsinneula.jpg | kallerna | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Restaurant_N%C3%A4sinneula.jpg |
| Restaurant interior - geograph.org.uk - 6262847.jpg | Bob Harvey | CC BY-SA 2.0 | https://commons.wikimedia.org/wiki/File:Restaurant_interior_-_geograph.org.uk_-_6262847.jpg |
| Interior of a Chinese restaurant in Kolkata.jpg | Kritzolina | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Interior_of_a_Chinese_restaurant_in_Kolkata.jpg |
| Canada IMG 2314 (6276076764).jpg | Roger | CC BY 2.0 | https://commons.wikimedia.org/wiki/File:Canada_IMG_2314_(6276076764).jpg |
| With hurricanes causing substantial damage to the aging Flamingo lodge and cottages at Everglades National Park in Florida, they (8b6ff627-8a0b-4254-ba88-e182c447cae8).jpg | NPS | Public domain | https://commons.wikimedia.org/wiki/File:With_hurricanes_causing_substantial_damage_to_the_aging_Flamingo_lodge_and_cottages_at_Everglades_National_Park_in_Florida,_they_(8b6ff627-8a0b-4254-ba88-e182c447cae8).jpg |
| Modern log cabin across from the Red Dog Cemetery.jpg | Cullen328 | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Modern_log_cabin_across_from_the_Red_Dog_Cemetery.jpg |
| Blockhütte im Nußlocher Wald.jpg | Michael Linnenbach | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Blockh%C3%BCtte_im_Nu%C3%9Flocher_Wald.jpg |
| Brothaus Schlachthof-0461.jpg | Plsmdt | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Brothaus_Schlachthof-0461.jpg |
| Loft op Strijp-S.jpg | Lennart Tange | CC BY 2.0 | https://commons.wikimedia.org/wiki/File:Loft_op_Strijp-S.jpg |
| Ilse Crawford's London loft, bedroom detail 2 - Flickr - audinou.jpg | audinou from Paris, France | CC BY 2.0 | https://commons.wikimedia.org/wiki/File:Ilse_Crawford%27s_London_loft,_bedroom_detail_2_-_Flickr_-_audinou.jpg |
| Small conference room (Unsplash).jpg | Crew crew | CC0 | https://commons.wikimedia.org/wiki/File:Small_conference_room_(Unsplash).jpg |
| PhotoSEL LS21E52 Softbox Studio Lighting Kit (2).jpg | Katie Chan | CC BY-SA 3.0 | https://commons.wikimedia.org/wiki/File:PhotoSEL_LS21E52_Softbox_Studio_Lighting_Kit_(2).jpg |
| Professionelle Produktfotografie im Fotostudio.jpg | Klaus Ohlenschläger | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Professionelle_Produktfotografie_im_Fotostudio.jpg |
| Photographic studio (Unsplash).jpg | Alexander Dummer 4dgraphic | CC0 | https://commons.wikimedia.org/wiki/File:Photographic_studio_(Unsplash).jpg |
| Photography studio, Heritage Conservation Centre, Singapore - 20141125.jpg | Smuconlaw | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Photography_studio,_Heritage_Conservation_Centre,_Singapore_-_20141125.jpg |
| Chairs-2181923.jpg | Pexels | CC0 | https://commons.wikimedia.org/wiki/File:Chairs-2181923.jpg |
| Conference room table (Unsplash).jpg | Breather breather | CC0 | https://commons.wikimedia.org/wiki/File:Conference_room_table_(Unsplash).jpg |
| Chairs in a meeting room (Unsplash).jpg | Breather breather | CC0 | https://commons.wikimedia.org/wiki/File:Chairs_in_a_meeting_room_(Unsplash).jpg |
| Stasi.conference.2.JPG | Stiangutten | CC BY-SA 3.0 | https://commons.wikimedia.org/wiki/File:Stasi.conference.2.JPG |
| Karaoke in Nha Trang.jpg | Christophe95 | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Karaoke_in_Nha_Trang.jpg |
| Karaoke-Harbin6303733.jpg | 松岡明芳 | CC BY-SA 3.0 | https://commons.wikimedia.org/wiki/File:Karaoke-Harbin6303733.jpg |
| TRA 35DC10507 hellokitty KTV room 20190828.jpg | Rsa | CC BY-SA 3.0 | https://commons.wikimedia.org/wiki/File:TRA_35DC10507_hellokitty_KTV_room_20190828.jpg |
| Bellis Karaoke Box, Novosibirsk 01.jpg | К.Артём.1 | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Bellis_Karaoke_Box,_Novosibirsk_01.jpg |
| Kletterlabyrinth Indoorplayground.jpg | Andre Kaiser | CC BY-SA 3.0 | https://commons.wikimedia.org/wiki/File:Kletterlabyrinth_Indoorplayground.jpg |
| Indoor playground, Novosibirsk 1.jpg | К.Артём.1 | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Indoor_playground,_Novosibirsk_1.jpg |
| HK SKD Sai Kung TKO LOHAS mall shop Sunday Island indoor playground July 2026 N13P 03.jpg | Monday BB Kingdom 200226 | CC0 | https://commons.wikimedia.org/wiki/File:HK_SKD_Sai_Kung_TKO_LOHAS_mall_shop_Sunday_Island_indoor_playground_July_2026_N13P_03.jpg |
| HK SKD Sai Kung TKO LOHAS mall shop Sunday Island indoor playground July 2026 N13P 02.jpg | Monday BB Kingdom 200226 | CC0 | https://commons.wikimedia.org/wiki/File:HK_SKD_Sai_Kung_TKO_LOHAS_mall_shop_Sunday_Island_indoor_playground_July_2026_N13P_02.jpg |
| Yurt interior replica at Almaty Central State Museum of Kazakhstan.jpg | Nurken | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Yurt_interior_replica_at_Almaty_Central_State_Museum_of_Kazakhstan.jpg |
| Paris.Yourte Kazakh.jpg | Popolon | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Paris.Yourte_Kazakh.jpg |
| Kazah Jurt2.jpg | Alexandr frolov | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Kazah_Jurt2.jpg |
| Yurt at the Foot of the Cliffs, Aktobe Region, Kazakhstan.jpg | Danatleg122 | CC BY 4.0 | https://commons.wikimedia.org/wiki/File:Yurt_at_the_Foot_of_the_Cliffs,_Aktobe_Region,_Kazakhstan.jpg |
| Escape Room - "The Expedition" (Escape Quest Bethesda).jpg | Hudson Bloom | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Escape_Room_-_%22The_Expedition%22_(Escape_Quest_Bethesda).jpg |
| Escape Quest - The Black Widow 1.jpg | Hudson Bloom | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Escape_Quest_-_The_Black_Widow_1.jpg |
| Room Escape Games in Guangde.jpg | 深鸣 | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Room_Escape_Games_in_Guangde.jpg |
| Escaperoom.jpg | Dumas1897 | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Escaperoom.jpg |
| St. George's indoor pitch 2015-01-24.jpg | U.S. Air Force photo by Staff Sgt. Emerson Nuñez | Public domain | https://commons.wikimedia.org/wiki/File:St._George%27s_indoor_pitch_2015-01-24.jpg |
| Fußballspiel, Halle, Sportstrasse, 2026 Rácalmás.jpg | Globetrotter19 | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Fu%C3%9Fballspiel,_Halle,_Sportstrasse,_2026_R%C3%A1calm%C3%A1s.jpg |
| Bong da mini.jpg | Nguyendinh Deptrai | CC0 | https://commons.wikimedia.org/wiki/File:Bong_da_mini.jpg |
| Campetto da calcio, Lagaccio, campo dell'amicizia.jpg | Paolo Benvenuto | CC BY-SA 3.0 | https://commons.wikimedia.org/wiki/File:Campetto_da_calcio,_Lagaccio,_campo_dell%27amicizia.jpg |
| AEC Indoor Tennis Courts.jpg | Seyhan668 | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:AEC_Indoor_Tennis_Courts.jpg |
| Universityofbath indoor tennis courts arp.jpg | Adrian Pingstone (Arpingstone) | Public domain | https://commons.wikimedia.org/wiki/File:Universityofbath_indoor_tennis_courts_arp.jpg |
| Indoor courts, Nottingham Tennis Centre - geograph.org.uk - 7416678.jpg | Bryn Holmes | CC BY-SA 2.0 | https://commons.wikimedia.org/wiki/File:Indoor_courts,_Nottingham_Tennis_Centre_-_geograph.org.uk_-_7416678.jpg |
| The Indoor Tennis Court.jpg | Triplph10 | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:The_Indoor_Tennis_Court.jpg |
| Calhan Colorado High School Gymnasium by David Shankbone.jpg | David Shankbone | CC BY-SA 3.0 | https://commons.wikimedia.org/wiki/File:Calhan_Colorado_High_School_Gymnasium_by_David_Shankbone.jpg |
| Sports Hall, interior, 2020 Göd.jpg | Globetrotter19 | CC BY-SA 3.0 | https://commons.wikimedia.org/wiki/File:Sports_Hall,_interior,_2020_G%C3%B6d.jpg |
| Gym at Jedburgh Grammar School 2022.jpg | Victuallers | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Gym_at_Jedburgh_Grammar_School_2022.jpg |
| Interior overview of the indoor sports hall at OAU Gymnasium.jpg | Eminence190 | CC0 | https://commons.wikimedia.org/wiki/File:Interior_overview_of_the_indoor_sports_hall_at_OAU_Gymnasium.jpg |
| Instal.lacions Club Billar Barcelona.jpg | Club Billar Barcelona | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Instal.lacions_Club_Billar_Barcelona.jpg |
| Cybinka Zacisze (2).jpg | MOs810 | CC BY-SA 3.0 | https://commons.wikimedia.org/wiki/File:Cybinka_Zacisze_(2).jpg |
| DFC 1080 A pair of hands setting a rack of colorful billiard balls on a blue pool table ready for the break.jpg | PattayaPatrol | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:DFC_1080_A_pair_of_hands_setting_a_rack_of_colorful_billiard_balls_on_a_blue_pool_table_ready_for_the_break.jpg |
| DSC 6751 A blue-and-white billiard ball sits on a red felt pool table soft bar lights and a TV blurred in the background.jpg | PattayaPatrol | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:DSC_6751_A_blue-and-white_billiard_ball_sits_on_a_red_felt_pool_table_soft_bar_lights_and_a_TV_blurred_in_the_background.jpg |
| Customers in 85 Game Club.jpg | Zadeh85 | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Customers_in_85_Game_Club.jpg |
| 2020-03-08 08.24.45 PC bang in South Korea.jpg | MatthieuRicard | CC0 | https://commons.wikimedia.org/wiki/File:2020-03-08_08.24.45_PC_bang_in_South_Korea.jpg |
| 2020-03-08 08.21.18 PC bang in South Korea.jpg | MatthieuRicard | CC0 | https://commons.wikimedia.org/wiki/File:2020-03-08_08.21.18_PC_bang_in_South_Korea.jpg |
| T1 Base Camp PC bang interior - 2023-07-21.jpg | Wvdp | CC0 | https://commons.wikimedia.org/wiki/File:T1_Base_Camp_PC_bang_interior_-_2023-07-21.jpg |
| Virino lavas la aŭton Honda CR-V en aŭtolavejo (Tjumeno).jpg | RG72 | CC BY 4.0 | https://commons.wikimedia.org/wiki/File:Virino_lavas_la_a%C5%ADton_Honda_CR-V_en_a%C5%ADtolavejo_(Tjumeno).jpg |
| Auto wash interior.jpg | CurranH (talk) (Uploads) | Public domain | https://commons.wikimedia.org/wiki/File:Auto_wash_interior.jpg |
| Mobile Wash partner washing a car.jpg | Juanacosta84 | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Mobile_Wash_partner_washing_a_car.jpg |
| Fundraiser Car Wash DVIDS93954.jpg | Spc. Eric Liesse | Public domain | https://commons.wikimedia.org/wiki/File:Fundraiser_Car_Wash_DVIDS93954.jpg |
| Inside a Tire Shop.jpg | Visitor7 | CC BY-SA 3.0 | https://commons.wikimedia.org/wiki/File:Inside_a_Tire_Shop.jpg |
| Mount Demount Arm.JPG | Flippin504 | CC BY 3.0 | https://commons.wikimedia.org/wiki/File:Mount_Demount_Arm.JPG |
| Changing car tire 20170513 01.jpg | Santeri Viinamäki | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Changing_car_tire_20170513_01.jpg |
| Changing car tire 20170513 02.jpg | Santeri Viinamäki | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Changing_car_tire_20170513_02.jpg |
| Car repair in an auto shop with tools and equipment present on the floor and a partially disassembled vehicle on a lift.jpg | Shixart1985 | CC BY 2.0 | https://commons.wikimedia.org/wiki/File:Car_repair_in_an_auto_shop_with_tools_and_equipment_present_on_the_floor_and_a_partially_disassembled_vehicle_on_a_lift.jpg |
| Hebebühne der Fa. Auto-TITAN Oranienburg mit Volkswagen T2 2008.jpg | Bukk | Public domain | https://commons.wikimedia.org/wiki/File:Hebeb%C3%BChne_der_Fa._Auto-TITAN_Oranienburg_mit_Volkswagen_T2_2008.jpg |
| Vehicle inspection - buildings.JPG | This photograph was taken by Roman Zázvorka and released under the license(s) stated below. You are free to use it as lo | CC BY-SA 3.0 | https://commons.wikimedia.org/wiki/File:Vehicle_inspection_-_buildings.JPG |
| Oliewissel Mercedes.jpg | Roelandpieter | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Oliewissel_Mercedes.jpg |
| Detailerzy przy Mustangu.jpg | Caroseria | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Detailerzy_przy_Mustangu.jpg |
| AZ Auto Detailing.jpg | AZ Auto Detailing | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:AZ_Auto_Detailing.jpg |
| Cleaning interior.jpg | Juanacosta84 | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Cleaning_interior.jpg |
| Headlight restoring in Zone D 2nd gate Apo, Abuja.jpg | Ransome Telli | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Headlight_restoring_in_Zone_D_2nd_gate_Apo,_Abuja.jpg |
