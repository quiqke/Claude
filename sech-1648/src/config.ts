export type ResKind = 'food' | 'wood' | 'gold' | 'iron';
export type Res = Record<ResKind, number>;
export type UnitKind = 'villager' | 'pike' | 'musket' | 'cavalry' | 'cannon';
export type BuildingKind = 'townhall' | 'house' | 'mill' | 'forge' | 'barracks' | 'stable' | 'artillery' | 'tower';
export type Team = 0 | 1;

export const RES_KINDS: ResKind[] = ['food', 'wood', 'gold', 'iron'];
export const RES_NAMES: Record<ResKind, string> = { food: 'Еда', wood: 'Дерево', gold: 'Золото', iron: 'Железо и порох' };

export interface UnitStats {
  names: [string, string];
  desc: string;
  hp: number;
  speed: number;
  armor: number;
  radius: number;
  aggro: number;
  melee?: { dmg: number; range: number; cd: number; bonusVsCav?: number; vsBuilding: number };
  ranged?: { dmg: number; range: number; reload: number; minRange?: number; splash?: number; vsBuilding: number };
  cost: Partial<Res>;
  time: number;
  pop: number;
  capturable: boolean;
  military: boolean;
}

export const UNITS: Record<UnitKind, UnitStats> = {
  villager: {
    names: ['Селянин', 'Хлоп'], desc: 'Добывает ресурсы и строит. Беззащитного селянина враг может захватить.',
    hp: 55, speed: 4.6, armor: 0, radius: 0.55, aggro: 0,
    melee: { dmg: 3, range: 1.2, cd: 1.4, vsBuilding: 2 },
    cost: { food: 50 }, time: 9, pop: 1, capturable: true, military: false,
  },
  pike: {
    names: ['Пикинёр', 'Пикинёр'], desc: 'Длинная пика. Прочный строй, двойной урон по коннице.',
    hp: 130, speed: 4.2, armor: 3, radius: 0.6, aggro: 13,
    melee: { dmg: 12, range: 2.6, cd: 1.3, bonusVsCav: 2.2, vsBuilding: 6 },
    cost: { food: 40, wood: 20, iron: 5 }, time: 7, pop: 1, capturable: false, military: true,
  },
  musket: {
    names: ['Сердюк', 'Мушкетёр'], desc: 'Мушкет: залп на 26 шагов, долгая перезарядка. Лучше всего в шеренге.',
    hp: 95, speed: 4.2, armor: 1, radius: 0.6, aggro: 26,
    melee: { dmg: 5, range: 1.4, cd: 1.5, vsBuilding: 3 },
    ranged: { dmg: 38, range: 26, reload: 5.5, vsBuilding: 4 },
    cost: { food: 50, wood: 20, gold: 10, iron: 15 }, time: 9, pop: 1, capturable: false, military: true,
  },
  cavalry: {
    names: ['Конный казак', 'Рейтар'], desc: 'Быстрая конница с саблями. Сокрушительный чардж с разгона.',
    hp: 170, speed: 9.5, armor: 2, radius: 1.0, aggro: 16,
    melee: { dmg: 16, range: 1.9, cd: 1.1, vsBuilding: 5 },
    cost: { food: 100, wood: 20, gold: 40, iron: 15 }, time: 13, pop: 2, capturable: false, military: true,
  },
  cannon: {
    names: ['Полевая пушка', 'Пушка'], desc: 'Бьёт ядрами далеко и по площади. Без охраны её захватит враг!',
    hp: 220, speed: 2.8, armor: 4, radius: 1.3, aggro: 52,
    ranged: { dmg: 95, range: 52, reload: 8.5, minRange: 7, splash: 4.2, vsBuilding: 140 },
    cost: { wood: 150, gold: 200, iron: 150 }, time: 22, pop: 3, capturable: true, military: false,
  },
};

export interface BuildingStats {
  names: [string, string];
  desc: string;
  hp: number;
  radius: number;
  cost: Partial<Res>;
  time: number;
  popCap: number;
  trains: UnitKind[];
  dropoff: ResKind[];
}

export const BUILDINGS: Record<BuildingKind, BuildingStats> = {
  townhall: { names: ['Курень', 'Ратуша'], desc: 'Нанимает селян, принимает все ресурсы. Потеря Куреня — поражение.', hp: 2600, radius: 6.8, cost: { wood: 400, food: 200, gold: 100 }, time: 60, popCap: 20, trains: ['villager'], dropoff: ['food', 'wood', 'gold', 'iron'] },
  house: { names: ['Хата', 'Дом'], desc: 'Белёная мазанка. +15 к лимиту населения.', hp: 600, radius: 3.6, cost: { wood: 90 }, time: 18, popCap: 15, trains: [], dropoff: [] },
  mill: { names: ['Ветряная мельница', 'Мельница'], desc: 'Вокруг вырастает пшеничное поле. Принимает еду.', hp: 700, radius: 3.6, cost: { wood: 120 }, time: 22, popCap: 0, trains: [], dropoff: ['food'] },
  forge: { names: ['Кузница', 'Кузница'], desc: 'Куёт железо и готовит порох: +1 железо в секунду.', hp: 800, radius: 4.0, cost: { wood: 150, gold: 50 }, time: 25, popCap: 0, trains: [], dropoff: ['iron', 'gold'] },
  barracks: { names: ['Казарма', 'Казарма'], desc: 'Пикинёры и сердюки. Shift+клик — заказ пачкой по 5.', hp: 1800, radius: 6.4, cost: { wood: 200, gold: 50 }, time: 35, popCap: 0, trains: ['pike', 'musket'], dropoff: [] },
  stable: { names: ['Конюшня', 'Конюшня'], desc: 'Конные казаки — быстрые, с мощным чарджем.', hp: 1600, radius: 6.4, cost: { wood: 250, gold: 100 }, time: 40, popCap: 0, trains: ['cavalry'], dropoff: [] },
  artillery: { names: ['Артиллерийский двор', 'Артиллерийский двор'], desc: 'Отливает полевые пушки.', hp: 1700, radius: 6.4, cost: { wood: 300, gold: 200, iron: 100 }, time: 45, popCap: 0, trains: ['cannon'], dropoff: [] },
  tower: { names: ['Сторожевая башня', 'Башня'], desc: 'Сама обстреливает врагов в радиусе 24 шагов.', hp: 1000, radius: 2.6, cost: { wood: 150, iron: 50 }, time: 25, popCap: 0, trains: [], dropoff: [] },
};

export const BUILD_ORDER: BuildingKind[] = ['townhall', 'house', 'mill', 'forge', 'barracks', 'stable', 'artillery', 'tower'];
export const TOWER = { range: 24, dmg: 24, cd: 1.7 };
export const MAX_POP = 300;
export const CARRY = 10;
export const GATHER_RATE: Record<ResKind, number> = { food: 1.25, wood: 1.0, gold: 0.75, iron: 0.85 };

export const TEAM_NAMES = ['Запорожцы', 'Коронное войско'];
