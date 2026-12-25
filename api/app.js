// Бэкенд сайта «Платина года» (Vercel). Секреты только из Environment Variables:
// ADMIN_PASSWORD, STEAM_API_KEY (нужен лишь админу), Upstash Redis (UPSTASH_REDIS_REST_URL/TOKEN или KV_REST_API_URL/TOKEN)
const crypto = require("crypto");
const E = process.env;
const RU = () => E.UPSTASH_REDIS_REST_URL || E.KV_REST_API_URL;
const RT = () => E.UPSTASH_REDIS_REST_TOKEN || E.KV_REST_API_TOKEN;
const S = "https://api.steampowered.com/";

const PRIV = "Игр не видно: открой в Steam настройки приватности (профиль и «Сведения об играх» — публичные)";
async function owned(id) {
  const g = await get(`${S}IPlayerService/GetOwnedGames/v1/?key=${E.STEAM_API_KEY}&steamid=${id}&include_appinfo=1&include_played_free_games=1`);
  return ((g.response && g.response.games) || []).map((x) => ({ appid: x.appid, name: x.name, playtime: x.playtime_forever }));
}
async function achv(id, ids) {
  const out = {};
  await Promise.all(ids.map(async (a) => {
    try {
      const r = await get(`${S}ISteamUserStats/GetPlayerAchievements/v1/?key=${E.STEAM_API_KEY}&steamid=${id}&appid=${a}`);
      const l = (r.playerstats && r.playerstats.achievements) || [];
      out[a] = { total: l.length, got: l.filter((x) => x.achieved === 1).length };
    } catch (e) { out[a] = { total: 0, got: 0 }; }
  }));
  return out;
}
async function wheelFor(u) {
  if (u && u.steam) {
    const pc = jp(await rd("GET", "pc:" + u.id), []);
    if (pc.length) return { source: "steam", list: pc.map(([a, n]) => ({ name: n, appid: a })) };
  }
  return { source: "admin", list: jp(await rd("GET", "wheel:list"), []) };
}
async function rd(...c) {
  if (!RU() || !RT()) throw new Error("База данных не подключена (Upstash Redis)");
  const r = await fetch(RU(), { method: "POST", headers: { Authorization: "Bearer " + RT() }, body: JSON.stringify(c.map(String)) });
  const j = await r.json();
  if (j.error) throw new Error("БД: " + j.error);
  return j.result;
}
const jp = (s, d) => { try { return s ? JSON.parse(s) : d; } catch (e) { return d; } };
const get = async (u) => { const r = await fetch(u); if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); };
const clean = (v, n) => String(v || "").replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, n);
const today = () => new Date().toISOString().slice(0, 10);
const year = () => new Date().getUTCFullYear();
const STREAK = [{ c: 10, x: 5 }, { c: 15, x: 5 }, { c: 20, x: 10 }, { c: 25, x: 10 }, { c: 30, x: 15 }, { c: 40, x: 20 }, { c: 100, x: 50 }];
const MS = [{ p: 50, c: 50 }, { p: 150, c: 100 }, { p: 300, c: 200 }, { p: 600, c: 350 }, { p: 1000, c: 600 }, { p: 1500, c: 1000, item: "p9" }];
const seasonNow = () => { const d = new Date(), m = d.getUTCMonth(), day = d.getUTCDate(), y = d.getUTCFullYear(); if (m === 11 || (m === 10 && day >= 20)) return y; if (m === 0 && day <= 20) return y - 1; return null; };
const yp = (u, n) => { const s = seasonNow(); if (s === null || !n) return; if (!u.yp || u.yp.s !== s) u.yp = { s, p: 0, c: [] }; u.yp.p += n; u._yd = (u._yd || 0) + n; };
const lvl = (xp) => 1 + Math.floor(Math.sqrt((xp || 0) / 40));
/* --- проверка названий на 18+ (один и тот же код на сервере и на сайте) ---
   0 = чисто, 1 = ставим метку 18+, 2 = слишком жёстко, такое не пропускаем */
const AD_LAT = { a: "а", c: "с", e: "е", h: "н", k: "к", m: "м", o: "о", p: "р", t: "т", x: "х", y: "у" };
const AD_PRE = "(?:на|по|вы|за|от|отъ|до|под|подъ|пере|при|про|раз|рас|разъ|с|съ|у|об|объ|воз|вз|не|ни|о|ну|да|а|и)?";
const AD_HARD = [
  new RegExp("^" + AD_PRE + "(?:хуй|хуе|хуё|хуя|хуи|пизд|пезд|бляд|блят|блеат|залуп|мудак|мудил|мудозв|пидор|пидар|пидр|гандон|шлюх|ублюд|[её]б(?:ат|ан|ал|аш|уч|ыр|ну|ис|ло|ла|еш|ёш|ёт|ол))"),
  /^педик(?:а|и|у|е|ом|ов)?$/, /^педофил/, /^педо$/, /^зоофил/, /^некрофил/, /^инцест/, /^изнасил/, /^насилова/,
  /^нигг(?:ер|а)/, /^хач(?:и|ей|ам|ами)?$/, /^чурк(?:а|и|ам|ой|у)?$/, /^жид(?:ы|ов|ам|яр[а-я]*)?$/,
  /^лоли(?:к[а-я]*)?$/, /^шота(?:кон)?$/,
  /^f+u+c+k/, /^fck/, /^cunt/, /^nigg/, /^fagg?ots?$/, /^fag$/, /^retard/, /^rap(?:e|ed|er|ist|ing)$/, /^whore/, /^slut/,
  /^pedo/, /^kys$/, /^loli(?:con)?$/, /^shota(?:con)?$/, /^childporn/, /^zoophil/, /^necrophil/, /^incest/,
  /^pizd/, /^blyad/, /^blyat/, /^huy/, /^khuy/, /^xuy/, /^nahuy/, /^ebat/, /^eban/, /^pidor/, /^pidar/, /^pidr/, /^mudak/, /^gandon/, /^zalup/, /^shlyu(?:x|kh)/,
];
const AD_SOFT = [
  /^секс(?:а|у|е|ом|ы|ов|уальн[а-я]*|апил|ист[а-я]*)?$/,
  /^(?:порн|эрот|хентай|бдсм|фетиш|мастурб|оргазм|проститут|стриптиз|расчлен|садизм|садист|наркот|наркоман|героин|кокаин|трахат|трахн|трахал|дерьм|говн|жоп|срак|ссат|ссан|обнажен|обнажён|интим|бордел|шлюшк|сучк)/,
  /^(?:голая|голые|голый|голых|голой|голыми|голого|голышом|сука|суки|суке|суку|сукой|бля)$/,
  /^(?:sex|sexy|sexual|sexually|sexting|porn|porno|pornhub|nsfw|xxx|nude|nudes|naked|erotic|erotica|lewd|ecchi|hentai|boob|boobs|tits|titty|ass|asses|gore|bdsm|fetish|orgy|stripper|strip|brothel|kinky|kink|milf|onlyfans|shit|shitty|bullshit|bitch|dick|dicks|cock|pussy|penis|vagina|cum|cumshot|adult|adults|suka)$/,
];
const AD_PHRASE = /убей\s*себя|убейся|сдохни|сдохните|kill\s*your\s*self|(?:sieg|зиг)\s*(?:heil|хайль)|heil\s*hitler|хайль\s*гитлер|white\s*power|(?:^|\D)1488(?:\D|$)|детск[а-я]*\s*порн|child\s*porn/;
const AD_MARK = /(?:^|[^0-9])(?:18|21)\s*\+|\+\s*18(?:[^0-9]|$)|18\s*плюс|18\s*plus|для\s*взрослых|adults?\s*only|(?:^|[^a-z])r-?18(?:[^0-9a-z]|$)/;
function adVariants(tk) {
  const v = new Set([tk]), cyr = /[а-яё]/.test(tk), lat = /[a-z]/.test(tk);
  let t = tk;
  if (cyr && lat) t = [...t].map((c) => AD_LAT[c] || c).join("");
  t = t.replace(/0/g, cyr ? "о" : "o");
  v.add(t); v.add(t.replace(/(.)\1+/gu, "$1"));
  return v;
}
function adultLevel(txt) {
  const raw = String(txt || "").toLowerCase().replace(/(\p{L})[*@#$](?=\p{L})/gu, "$1");
  if (AD_PHRASE.test(raw)) return 2;
  let lvl = AD_MARK.test(raw) ? 1 : 0;
  const tk = raw.split(/[^\p{L}\p{N}]+/u).filter(Boolean), extra = [];
  for (let i = 0; i < tk.length;) {
    if (tk[i].length === 1) { let j = i; while (j < tk.length && tk[j].length === 1) j++; if (j - i >= 3) extra.push(tk.slice(i, j).join("")); i = j; } else i++;
  }
  for (const w of [...tk, ...extra]) for (const x of adVariants(w)) {
    if (AD_HARD.some((r) => r.test(x))) return 2;
    if (!lvl && AD_SOFT.some((r) => r.test(x))) lvl = 1;
  }
  return lvl;
}
const norm = (s) => String(s || "").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
const sign = (v) => crypto.createHmac("sha256", E.SESSION_SECRET || E.ADMIN_PASSWORD || "x").update(v).digest("hex").slice(0, 32);
const hash = (p, salt) => crypto.scryptSync(p, salt, 32).toString("hex");
function uidOf(req) {
  const m = (req.headers.cookie || "").match(/(?:^|;\s*)sid=([a-f0-9]{12})\.([a-f0-9]{32})/);
  if (!m) return null;
  const a = Buffer.from(m[2]), b = Buffer.from(sign(m[1]));
  return a.length === b.length && crypto.timingSafeEqual(a, b) ? m[1] : null;
}
const ITEMS = [
  { id: "f1", t: "frame", n: "Золотая рамка", p: 150, v: "linear-gradient(135deg,#ffe08a,#f2a33c)" },
  { id: "f2", t: "frame", n: "Ледяная рамка", p: 100, v: "linear-gradient(135deg,#bdeaff,#4aa8ff)" },
  { id: "f3", t: "frame", n: "Неоновая рамка", p: 200, v: "linear-gradient(135deg,#ff4ecd,#7a5cff)" },
  { id: "f4", t: "frame", n: "Радужная рамка", p: 400, v: "conic-gradient(#ff5e5e,#ffd24a,#5eff8a,#4ac8ff,#b45eff,#ff5e5e)" },
  { id: "b1", t: "banner", n: "Закат", p: 120, v: "linear-gradient(120deg,#ff7e5f,#6a3093)" },
  { id: "b2", t: "banner", n: "Океан", p: 120, v: "linear-gradient(120deg,#0f4c81,#2dd4bf)" },
  { id: "b3", t: "banner", n: "Ночь", p: 100, v: "linear-gradient(120deg,#0b1020,#3b2a7a)" },
  { id: "b4", t: "banner", n: "Огонь", p: 250, v: "linear-gradient(120deg,#ff3d00,#ffb300)" },
  { id: "c1", t: "color", n: "Золотой ник", p: 80, v: "#f2c14e" },
  { id: "c2", t: "color", n: "Голубой ник", p: 80, v: "#7fd4ff" },
  { id: "c3", t: "color", n: "Розовый ник", p: 80, v: "#ff7ad9" },
  { id: "c4", t: "color", n: "Лаймовый ник", p: 80, v: "#b6ff5e" },
  { id: "g1", t: "badge", n: "Геймер", p: 80, v: "🎮" },
  { id: "g2", t: "badge", n: "Звезда", p: 100, v: "⭐" },
  { id: "g3", t: "badge", n: "Огонь", p: 120, v: "🔥" },
  { id: "g4", t: "badge", n: "Алмаз", p: 250, v: "💎" },
  { id: "g5", t: "badge", n: "Корона", p: 300, v: "👑" },
  { id: "f5", t: "frame", n: "Изумрудная рамка", p: 180, v: "linear-gradient(135deg,#5eff9a,#0a8f4d)" },
  { id: "f6", t: "frame", n: "Кровавая рамка", p: 220, v: "linear-gradient(135deg,#ff5e5e,#7a0a0a)" },
  { id: "f7", t: "frame", n: "Космос", p: 350, v: "conic-gradient(from 90deg,#7a5cff,#2dd4bf,#ff4ecd,#7a5cff)" },
  { id: "f8", t: "frame", n: "Платиновая рамка", p: 500, v: "linear-gradient(135deg,#f5fbff,#9fb4c7,#f5fbff)" },
  { id: "b5", t: "banner", n: "Лес", p: 130, v: "linear-gradient(120deg,#0a3d2a,#4caf50)" },
  { id: "b6", t: "banner", n: "Неоновый город", p: 200, v: "linear-gradient(120deg,#ff2a9a,#2a5cff)" },
  { id: "b7", t: "banner", n: "Золотая жила", p: 300, v: "linear-gradient(120deg,#8a6417,#ffd96a,#8a6417)" },
  { id: "b8", t: "banner", n: "Галактика", p: 350, v: "radial-gradient(circle at 20% 30%,#7a5cff,#0b0f2a 70%)" },
  { id: "c5", t: "color", n: "Красный ник", p: 80, v: "#ff6b6b" },
  { id: "c6", t: "color", n: "Фиолетовый ник", p: 100, v: "#b58cff" },
  { id: "c7", t: "color", n: "Оранжевый ник", p: 100, v: "#ff9d3c" },
  { id: "c8", t: "color", n: "Мятный ник", p: 120, v: "#5effc8" },
  { id: "g6", t: "badge", n: "Дракон", p: 150, v: "🐉" },
  { id: "g7", t: "badge", n: "Мишень", p: 150, v: "🎯" },
  { id: "g8", t: "badge", n: "Кубок", p: 200, v: "🏆" },
  { id: "g9", t: "badge", n: "Череп", p: 200, v: "☠️" },
  { id: "g10", t: "badge", n: "Лиса", p: 150, v: "🦊" },
  { id: "g11", t: "badge", n: "Радуга", p: 180, v: "🌈" },
  { id: "p1", t: "prefix", n: "Префикс «Новичок»", p: 60, v: "[Новичок]", pc: "#8b90a3" },
  { id: "p2", t: "prefix", n: "Префикс «Охотник»", p: 150, v: "[Охотник]", pc: "#7fd4ff" },
  { id: "p3", t: "prefix", n: "Префикс «Платинщик»", p: 300, v: "[Платинщик]", pc: "#f2c14e" },
  { id: "p4", t: "prefix", n: "Префикс «Легенда»", p: 800, v: "[Легенда]", pc: "#ff9d3c" },
  { id: "p5", t: "prefix", n: "Эксклюзив «100%»", p: 600, v: "[100%]", pc: "#6bff95", max: 25 },
  { id: "p8", t: "prefix", n: "Эксклюзив «Король турнира»", p: 1200, v: "[Король турнира]", pc: "#ffd54a", max: 10 },
  { id: "p6", t: "prefix", n: "Эксклюзив «Основатель»", p: 1500, v: "[Основатель]", pc: "#ff4ecd", max: 10 },
  { id: "p7", t: "prefix", n: "Эксклюзив «Босс платин»", p: 2000, v: "[Босс платин]", pc: "#ff5e5e", max: 5 },
  { id: "p9", t: "prefix", n: "Награда «Очки года»", p: 0, v: "[Новогодний]", pc: "#ff4d4d", ev: true },
  { id: "f9", t: "frame", n: "Лавовая рамка", p: 260, v: "linear-gradient(135deg,#ff6a00,#ee0979)" },
  { id: "f10", t: "frame", n: "Сакура", p: 220, v: "linear-gradient(135deg,#ffd1e8,#ff7ab8)" },
  { id: "f11", t: "frame", n: "Тёмная материя", p: 320, v: "conic-gradient(from 0deg,#111,#5a2d82,#111,#2d5a82,#111)" },
  { id: "f12", t: "frame", n: "Молния", p: 280, v: "linear-gradient(135deg,#fff36b,#4aa8ff)" },
  { id: "f13", t: "frame", n: "Матрица", p: 240, v: "linear-gradient(135deg,#00ff6a,#003d1a)" },
  { id: "f14", t: "frame", n: "Бронзовая рамка", p: 90, v: "linear-gradient(135deg,#d7a36b,#8a5a2b)" },
  { id: "f15", t: "frame", n: "Серебряная рамка", p: 140, v: "linear-gradient(135deg,#f2f2f2,#9aa4b2)" },
  { id: "f16", t: "frame", n: "Аврора", p: 420, v: "conic-gradient(from 45deg,#2dd4bf,#7a5cff,#ff4ecd,#2dd4bf)" },
  { id: "b9", t: "banner", n: "Синтвейв", p: 220, v: "linear-gradient(120deg,#ff00cc,#3333ff)" },
  { id: "b10", t: "banner", n: "Пустыня", p: 140, v: "linear-gradient(120deg,#f7b733,#fc4a1a)" },
  { id: "b11", t: "banner", n: "Северное сияние", p: 320, v: "linear-gradient(120deg,#0b1020,#1fa28a,#7a5cff)" },
  { id: "b12", t: "banner", n: "Вулкан", p: 260, v: "linear-gradient(120deg,#200122,#ff3d00)" },
  { id: "b13", t: "banner", n: "Мята", p: 110, v: "linear-gradient(120deg,#11998e,#38ef7d)" },
  { id: "b14", t: "banner", n: "Сумерки", p: 150, v: "linear-gradient(120deg,#232526,#414345)" },
  { id: "b15", t: "banner", n: "Конфетти", p: 200, v: "linear-gradient(120deg,#ff9a9e,#fad0c4,#a1c4fd)" },
  { id: "b16", t: "banner", n: "Чёрная дыра", p: 400, v: "radial-gradient(circle at 70% 40%,#000 10%,#2b1055 45%,#0b0f2a 80%)" },
  { id: "c9", t: "color", n: "Бирюзовый ник", p: 100, v: "#2dd4bf" },
  { id: "c10", t: "color", n: "Белый ник", p: 60, v: "#ffffff" },
  { id: "c11", t: "color", n: "Золотистый ник", p: 140, v: "#ffd54a" },
  { id: "c12", t: "color", n: "Кроваво-красный ник", p: 120, v: "#e63946" },
  { id: "c13", t: "color", n: "Небесный ник", p: 100, v: "#4aa8ff" },
  { id: "c14", t: "color", n: "Лавандовый ник", p: 100, v: "#c9b6ff" },
  { id: "c15", t: "color", n: "Персиковый ник", p: 100, v: "#ffb38a" },
  { id: "c16", t: "color", n: "Неоново-зелёный ник", p: 140, v: "#39ff14" },
  { id: "g12", t: "badge", n: "Молния", p: 120, v: "⚡" },
  { id: "g13", t: "badge", n: "Тыква", p: 130, v: "🎃" },
  { id: "g14", t: "badge", n: "Снежинка", p: 100, v: "❄️" },
  { id: "g15", t: "badge", n: "Ёлка", p: 110, v: "🎄" },
  { id: "g16", t: "badge", n: "Шар", p: 180, v: "🔮" },
  { id: "g17", t: "badge", n: "Мозг", p: 150, v: "🧠" },
  { id: "g18", t: "badge", n: "Джойстик", p: 100, v: "🕹️" },
  { id: "g19", t: "badge", n: "Щит", p: 160, v: "🛡️" },
  { id: "g20", t: "badge", n: "Мечи", p: 170, v: "⚔️" },
  { id: "g21", t: "badge", n: "Медаль", p: 190, v: "🏅" },
  { id: "g22", t: "badge", n: "Луна", p: 130, v: "🌙" },
  { id: "g23", t: "badge", n: "Солнце", p: 130, v: "☀️" },
  { id: "g24", t: "badge", n: "Клевер", p: 140, v: "🍀" },
  { id: "g25", t: "badge", n: "Сова", p: 150, v: "🦉" },
  { id: "g26", t: "badge", n: "Волк", p: 200, v: "🐺" },
  { id: "g27", t: "badge", n: "Орёл", p: 200, v: "🦅" },
  { id: "g28", t: "badge", n: "Осьминог", p: 220, v: "🐙" },
  { id: "g29", t: "badge", n: "Робот", p: 160, v: "🤖" },
  { id: "g30", t: "badge", n: "Призрак", p: 160, v: "👻" },
  { id: "p10", t: "prefix", n: "Префикс «Тень»", p: 250, v: "[Тень]", pc: "#a0a6b8" },
  { id: "p11", t: "prefix", n: "Префикс «Ветеран»", p: 400, v: "[Ветеран]", pc: "#7fd4ff" },
  { id: "p13", t: "prefix", n: "Префикс «Мастер»", p: 500, v: "[Мастер]", pc: "#b58cff" },
  { id: "p14", t: "prefix", n: "Префикс «Профи»", p: 350, v: "[Профи]", pc: "#4dff88" },
  { id: "p15", t: "prefix", n: "Префикс «Дед Мороз»", p: 700, v: "[Дед Мороз]", pc: "#e63946" },
  { id: "p16", t: "prefix", n: "Префикс «Снегурочка»", p: 700, v: "[Снегурочка]", pc: "#7fd4ff" },
  { id: "p17", t: "prefix", n: "Префикс «Чемпион»", p: 900, v: "[Чемпион]", pc: "#ffd54a" },
  { id: "p18", t: "prefix", n: "Эксклюзив «Алмазный»", p: 1800, v: "[Алмазный]", pc: "#6be7ff", max: 8 },
  { id: "p19", t: "prefix", n: "Эксклюзив «Первый»", p: 1000, v: "[Первый]", pc: "#ffd700", max: 3 },
  { id: "p20", t: "prefix", n: "Эксклюзив «Платиновый бог»", p: 3000, v: "[Платиновый бог]", pc: "#f5fbff", max: 3 },
  { id: "e1", t: "effect", n: "Мягкое свечение", p: 200, v: "0 0 8px currentColor" },
  { id: "e2", t: "effect", n: "Неоновое свечение", p: 350, v: "0 0 4px #fff,0 0 12px currentColor,0 0 24px currentColor" },
  { id: "e3", t: "effect", n: "Тень", p: 120, v: "2px 2px 0 #000" },
  { id: "e4", t: "effect", n: "Огненный контур", p: 300, v: "0 0 6px #ff6a00,0 -2px 10px #ff3d00" },
  { id: "e5", t: "effect", n: "Ледяной контур", p: 300, v: "0 0 6px #7fd4ff,0 0 12px #4aa8ff" },
  { id: "e6", t: "effect", n: "Золотое сияние", p: 450, v: "0 0 10px #ffd166,0 0 22px #ff9d3c" },
  { id: "e7", t: "effect", n: "Радужный отблеск", p: 500, v: "-1px 0 #ff4d4d,1px 0 #4dc3ff,0 0 10px #ff4ecd" },
  { id: "e8", t: "effect", n: "Призрачное мерцание", p: 260, v: "0 0 14px #ffffffaa" },
];
// Минимальный уровень для покупки: чем дороже предмет, тем выше нужный уровень (награды ивентов не затрагиваются).
// Хочешь поменять: правь пары [цена от, уровень].
const LV_GATES = [[2000, 8], [1200, 7], [800, 6], [500, 5], [350, 4], [300, 3]];
ITEMS.forEach((i) => { if (i.ev || i.lv) return; const g = LV_GATES.find(([p]) => i.p >= p); if (g) i.lv = g[1]; });
const itm = (u, t) => ITEMS.find((i) => i.id === (u.eq || {})[t]);
const shuffle = (a) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const colorOk = (c) => /^#[0-9a-fA-F]{6}$/.test(String(c));
function cleanTL(b) {
  const title = clean(b.title, 60);
  if (!title) throw new Error("Нужно название");
  const tiers = (Array.isArray(b.tiers) ? b.tiers : []).slice(0, 8).map((t) => ({ n: clean(t && t.n, 12) || "?", c: colorOk(t && t.c) ? t.c : "#8b90a3", items: (Array.isArray(t && t.items) ? t.items : []).map((x) => clean(x, 40)).filter(Boolean).slice(0, 60) }));
  if (!tiers.length) throw new Error("Нужен хотя бы один ряд");
  const pool = (Array.isArray(b.pool) ? b.pool : []).map((x) => clean(x, 40)).filter(Boolean).slice(0, 80);
  if (tiers.reduce((a, t) => a + t.items.length, 0) + pool.length > 80) throw new Error("Слишком много элементов (максимум 80)");
  return { title, tiers, pool };
}
const val = (u, t) => { const it = ITEMS.find((i) => i.id === (u.eq || {})[t]); return it ? it.v : null; };
const pub = (u) => ({ id: u.id, name: u.name, bio: u.bio || "", xp: u.xp || 0, av: u.av || 0, st: u.steam ? 1 : 0, pl: u.steam ? u.steam.pl || 0 : 0, created: u.created, eq: { frame: val(u, "frame"), banner: val(u, "banner"), color: val(u, "color"), badge: val(u, "badge"), prefix: val(u, "prefix"), fx: val(u, "effect"), pcol: (itm(u, "prefix") || {}).pc || null } });
const priv = (u) => ({ ...pub(u), coins: u.coins || 0, own: u.own || [], eqIds: u.eq || {}, streak: u.streak || 0, last: u.last || "", sc: u.steam && u.steam.ts ? 1 : 0, gm: u.google ? u.google.m : "", hp: u.hash ? 1 : 0, yp: u.yp && u.yp.s === seasonNow() ? { p: u.yp.p, c: u.yp.c } : { p: 0, c: [] } });
const getU = async (id) => jp(await rd("GET", "u:" + id), null);
const put = async (u) => {
  const d = u._yd || 0; delete u._yd;
  await rd("SET", "u:" + u.id, JSON.stringify(u)); await rd("ZADD", "lbx", u.xp || 0, u.id);
  if (u.yp && u.yp.s === seasonNow()) { await rd("ZADD", "ypz:" + u.yp.s, u.yp.p, u.id); if (d) await rd("INCRBY", "ypt:" + u.yp.s, d); }
};
const getBr = async () => jp(await rd("GET", "bracket:" + year()), null) || (year() === 2026 ? jp(await rd("GET", "bracket"), null) : null);
const setBr = (d) => rd("SET", "bracket:" + year(), typeof d === "string" ? d : JSON.stringify(d));
const ACH_EMO = ["🏆", "⭐", "💎", "🔥", "⚔️", "🛡️", "🎯", "👑", "💀", "🐉", "🧠", "⚡", "🕹️", "🗝️", "🏁", "🎖️"];
const DEV_MAX = 2;
const DEV_MSG = "С этого устройства уже создано 2 аккаунта, это максимум. Войди в один из них";
const eqs = (a, c) => a.length === c.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(c));
const mkTicket = (o) => { const p = Buffer.from(JSON.stringify({ ...o, x: Date.now() + 900000 })).toString("base64url"); return p + "." + sign("gt:" + p); };
const readTicket = (t) => { const [p, g] = String(t || "").split("."); if (!p || !g || !eqs(g, sign("gt:" + p))) return null; const o = jp(Buffer.from(p, "base64url").toString(), null); return o && o.x > Date.now() ? o : null; };
const maskEmail = (e) => { const [a, d] = String(e || "").split("@"); return a ? a[0] + "***@" + (d || "") : ""; };
// Вход через Google: сайт получает от Google подписанный id_token и проверяет его у Google. Нужна переменная GOOGLE_CLIENT_ID.
async function googleVerify(cred) {
  if (!E.GOOGLE_CLIENT_ID) throw new Error("Вход через Google пока не настроен на сервере");
  const r = await fetch("https://oauth2.googleapis.com/tokeninfo?id_token=" + encodeURIComponent(String(cred || "")));
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.aud !== E.GOOGLE_CLIENT_ID || !/^(https:\/\/)?accounts\.google\.com$/.test(j.iss || "") || String(j.email_verified) !== "true" || +j.exp * 1000 < Date.now() || !j.sub) throw new Error("Google не подтвердил вход, попробуй ещё раз");
  return { sub: String(j.sub), email: String(j.email || "") };
}
const ids8 = (a) => (a || []).map(Number).filter(Number.isInteger).slice(0, 8);

module.exports = async (req, res) => {
  const q = req.query || {};
  let b = req.body;
  if (typeof b === "string") b = jp(b, {});
  b = b || {};
  const act = req.method === "POST" ? b.action : q.action;
  const ck = [];
  const out = (c, o) => { if (ck.length) res.setHeader("Set-Cookie", ck); return res.status(c).json(o); };
  const origin = "https://" + (req.headers["x-forwarded-host"] || req.headers.host);
  const go = (u) => { if (ck.length) res.setHeader("Set-Cookie", ck); res.statusCode = 302; res.setHeader("Location", u); res.end(); };
  const ip = String(req.headers["x-forwarded-for"] || "?").split(",")[0].trim();
  const cookie = (id) => { ck.push(`sid=${id ? id + "." + sign(id) : ""}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${id ? 2592000 : 0}`); };
  const uid = uidOf(req);
  const dvm = (req.headers.cookie || "").match(/(?:^|;\s*)dv=([a-f0-9]{16})/), dv = dvm ? dvm[1] : crypto.randomBytes(8).toString("hex");
  if (!dvm) ck.push(`dv=${dv}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=157680000`);
  // «устройство» = cookie dv и/или id из localStorage браузера; на каждом можно создать не больше DEV_MAX аккаунтов
  const devIds = () => { const l = /^[a-f0-9]{16,32}$/.test(String(b.dvl || "")) ? String(b.dvl) : ""; return [...new Set([dv, l].filter(Boolean))]; };
  const devOk = async () => { for (const d of devIds()) if (+(await rd("SCARD", "dev:" + d)) >= DEV_MAX) return false; return true; };
  const devAdd = async (id) => { for (const d of devIds()) await rd("SADD", "dev:" + d, id); };
  try {
    /* ================= GET ================= */
    if (req.method === "GET") {
      if (act === "ping") return out(200, { ok: true, adminPassword: !!E.ADMIN_PASSWORD, steamKey: !!E.STEAM_API_KEY, database: !!(RU() && RT()) });
      if (act === "yearevent") {
        const s = seasonNow();
        if (s === null) return out(200, { active: false });
        try {
          const z = await rd("ZREVRANGE", "ypz:" + s, 0, 9, "WITHSCORES"), ids = [], sc = [];
          for (let i = 0; i < z.length; i += 2) { ids.push(z[i]); sc.push(+z[i + 1]); }
          const us = ids.length ? await rd("MGET", ...ids.map((i) => "u:" + i)) : [];
          return out(200, { active: true, season: s, ms: MS, total: +(await rd("GET", "ypt:" + s)) || 0, top: us.map((x, i) => jp(x, null) && { ...pub(jp(x, null)), p: sc[i] }).filter(Boolean) });
        } catch (e) { return out(200, { active: true, season: s, ms: MS, total: 0, top: [] }); }
      }
      if (act === "rating") {
        try {
          const z = await rd("ZREVRANGE", "plr", 0, 99, "WITHSCORES"), ids = [], sc = [];
          for (let i = 0; i < z.length; i += 2) { ids.push(z[i]); sc.push(+z[i + 1]); }
          const us = ids.length ? await rd("MGET", ...ids.map((i) => "u:" + i)) : [];
          return out(200, { list: us.map((x, i) => jp(x, null) && { ...pub(jp(x, null)), pl: sc[i] }).filter(Boolean) });
        } catch (e) { return out(200, { list: [] }); }
      }
      if (act === "steam_login") {
        const p = new URLSearchParams({ "openid.ns": "http://specs.openid.net/auth/2.0", "openid.mode": "checkid_setup", "openid.return_to": origin + "/api/app?action=steam_login_cb", "openid.realm": origin, "openid.identity": "http://specs.openid.net/auth/2.0/identifier_select", "openid.claimed_id": "http://specs.openid.net/auth/2.0/identifier_select" });
        return go("https://steamcommunity.com/openid/login?" + p);
      }
      if (act === "steam_login_cb") {
        const v = new URLSearchParams();
        for (const k in q) if (k.startsWith("openid.")) v.set(k, String(q[k]));
        v.set("openid.mode", "check_authentication");
        const m = String(q["openid.claimed_id"] || "").match(/^https:\/\/steamcommunity\.com\/openid\/id\/(\d{17})$/);
        if (!m || q["openid.return_to"] !== origin + "/api/app?action=steam_login_cb") return go("/?serr=fail");
        const t = await (await fetch("https://steamcommunity.com/openid/login", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: v })).text();
        if (!/is_valid\s*:\s*true/.test(t)) return go("/?serr=fail");
        const owner = await rd("GET", "sl:" + m[1]), ou = owner ? await getU(owner) : null;
        if (!ou) return go("/?serr=nolink");
        cookie(ou.id); await rd("SET", "rec:" + ou.id, "1", "EX", 1800);
        return go("/?steam=login#profile");
      }
      if (act === "steam_link") {
        if (!uid) return go("/?serr=nologin#rating");
        const p = new URLSearchParams({ "openid.ns": "http://specs.openid.net/auth/2.0", "openid.mode": "checkid_setup", "openid.return_to": origin + "/api/app?action=steam_cb", "openid.realm": origin, "openid.identity": "http://specs.openid.net/auth/2.0/identifier_select", "openid.claimed_id": "http://specs.openid.net/auth/2.0/identifier_select" });
        return go("https://steamcommunity.com/openid/login?" + p);
      }
      if (act === "steam_cb") {
        if (!uid) return go("/?serr=nologin#rating");
        const v = new URLSearchParams();
        for (const k in q) if (k.startsWith("openid.")) v.set(k, String(q[k]));
        v.set("openid.mode", "check_authentication");
        const m = String(q["openid.claimed_id"] || "").match(/^https:\/\/steamcommunity\.com\/openid\/id\/(\d{17})$/);
        if (!m || q["openid.return_to"] !== origin + "/api/app?action=steam_cb") return go("/?serr=fail#rating");
        const t = await (await fetch("https://steamcommunity.com/openid/login", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: v })).text();
        if (!/is_valid\s*:\s*true/.test(t)) return go("/?serr=fail#rating");
        const sid = m[1], owner = await rd("GET", "sl:" + sid);
        if (owner && owner !== uid) return go("/?serr=taken#rating");
        const u = await getU(uid);
        if (!u) return go("/#rating");
        const sm = await get(`${S}ISteamUser/GetPlayerSummaries/v2/?key=${E.STEAM_API_KEY}&steamids=${sid}`);
        const pl = (sm.response.players || [])[0] || {};
        if (u.steam && u.steam.id !== sid) await rd("DEL", "sl:" + u.steam.id);
        u.steam = { id: sid, name: clean(pl.personaname || "Steam", 40), pl: (u.steam && u.steam.id === sid && u.steam.pl) || 0 };
        await rd("SET", "sl:" + sid, uid); await put(u); await rd("ZADD", "plr", u.steam.pl, uid);
        return go("/?steam=ok#rating");
      }
      if (act === "platinums") {
        const u = /^[a-f0-9]{12}$/.test(String(q.id)) ? await getU(q.id) : null;
        if (!u || !u.steam) return out(200, { linked: false, games: [] });
        return out(200, { linked: true, name: u.steam.name, games: jp(await rd("GET", "pl:" + u.id), []).map(([a, n]) => ({ a, n })) });
      }
      if (act === "blogimg") {
        const id = String(q.id || "");
        const d = /^[a-f0-9]{8}$/.test(id) ? await rd("GET", "blimg:" + id) : null;
        if (!d) return out(404, { error: "нет" });
        res.setHeader("Content-Type", "image/jpeg"); res.setHeader("Cache-Control", "public, max-age=3600");
        return res.status(200).send(Buffer.from(d.split(",")[1], "base64"));
      }
      if (act === "blog") {
        try {
          const ids = await rd("LRANGE", "bls", 0, 29), r = ids.length ? await rd("MGET", ...ids.map((i) => "bl:" + i)) : [];
          const posts = r.map((x) => jp(x, null)).filter(Boolean), uids = [...new Set(posts.map((x) => x.uid))];
          const us = uids.length ? await rd("MGET", ...uids.map((i) => "u:" + i)) : [], au = {};
          uids.forEach((id, i) => { const u = jp(us[i], null); if (u) au[id] = pub(u); });
          return out(200, { posts: posts.map((x) => ({ ...x, author: au[x.uid] || { id: x.uid, name: x.name, eq: {} } })) });
        } catch (e) { return out(200, { posts: [] }); }
      }
      if (act === "goty") {
        const y = year();
        try {
          const noms = jp(await rd("GET", "gy:" + y), []), z = await rd("ZREVRANGE", "gyz:" + y, 0, -1, "WITHSCORES"), cnt = {};
          for (let i = 0; i < z.length; i += 2) cnt[z[i]] = +z[i + 1];
          const my = uid ? await rd("GET", `gyu:${y}:${uid}`) : null;
          return out(200, { year: y, closed: !!(await rd("GET", "gyc:" + y)), my, list: noms.map((n) => ({ ...n, v: Math.max(0, cnt[n.id] || 0) })).sort((a, b) => b.v - a.v) });
        } catch (e) { return out(200, { year: y, closed: false, my: null, list: [] }); }
      }
      if (act === "polls") {
        try {
          const ids = await rd("LRANGE", "pos", 0, 29), ps = ids.length ? (await rd("MGET", ...ids.map((i) => "po:" + i))).map((x) => jp(x, null)).filter(Boolean) : [], now = Date.now();
          const rows = await Promise.all(ps.map(async (p) => {
            const z = await rd("ZREVRANGE", "poc:" + p.id, 0, -1, "WITHSCORES"), c = p.opts.map(() => 0);
            for (let i = 0; i < z.length; i += 2) c[+z[i]] = +z[i + 1];
            const my = uid ? await rd("GET", `pou:${p.id}:${uid}`) : null;
            return { id: p.id, uid: p.uid, name: p.name, q: p.q, end: p.end, ended: !!(p.end && p.end < now), opts: p.opts.map((t, i) => ({ t, c: c[i] })), my: my === null ? -1 : +my };
          }));
          return out(200, { polls: rows });
        } catch (e) { return out(200, { polls: [] }); }
      }
      if (act === "library") {
        if (!uid) return out(401, { error: "Войди, чтобы видеть библиотеку" });
        return out(200, { lib: jp(await rd("GET", "lib:" + uid), []).map(([a, n, m, t, g]) => ({ a, n, m, t, g })) });
      }
      if (act === "clubs") {
        try {
          const ids = await rd("LRANGE", "cls", 0, 99), r = ids.length ? await rd("MGET", ...ids.map((i) => "cl:" + i)) : [];
          const mine = uid ? await rd("SMEMBERS", "clu:" + uid) : [];
          return out(200, { clubs: r.map((x) => jp(x, null)).filter(Boolean).filter((c) => adultLevel(c.name + " " + (c.desc || "")) < 2).map((c) => ({ id: c.id, name: c.name, desc: c.desc, emoji: c.emoji, color: c.color, n: c.n || 0, owner: c.ownerName })), mine });
        } catch (e) { return out(200, { clubs: [], mine: [] }); }
      }
      if (act === "club") {
        const c = /^[a-f0-9]{8}$/.test(String(q.id)) ? jp(await rd("GET", "cl:" + q.id), null) : null;
        if (!c || adultLevel(c.name + " " + (c.desc || "")) === 2) return out(404, { error: "Клуб не найден" });
        const mem = await rd("SMEMBERS", "clm:" + c.id), us = mem.length ? await rd("MGET", ...mem.slice(0, 80).map((i) => "u:" + i)) : [];
        return out(200, { club: c, joined: !!uid && mem.includes(uid), members: us.map((x) => jp(x, null)).filter(Boolean).map(pub) });
      }
      if (act === "clubchat") {
        const id = String(q.id || "");
        if (!/^[a-f0-9]{8}$/.test(id)) return out(404, { error: "Клуб не найден" });
        if (!uid || !(await rd("SISMEMBER", "clm:" + id, uid))) return out(403, { error: "Чат клуба видят только участники" });
        return out(200, { messages: (await rd("LRANGE", "clc:" + id, 0, 59)).map((x) => jp(x, null)).filter(Boolean).reverse() });
      }
      if (act === "bestclub") {
        // лучший клуб: больше всего участников, при равенстве выигрывает тот, где активнее чат, потом более старый. Клубы с меткой 18+ на главную не попадают
        try {
          const ids = await rd("LRANGE", "cls", 0, 199), r = ids.length ? await rd("MGET", ...ids.map((i) => "cl:" + i)) : [];
          const cl = r.map((x) => jp(x, null)).filter(Boolean).filter((c) => adultLevel(c.name + " " + (c.desc || "")) === 0);
          if (!cl.length) return out(200, { club: null });
          const top = Math.max(...cl.map((c) => c.n || 0)), tied = cl.filter((c) => (c.n || 0) === top).slice(0, 20);
          for (const c of tied) c.act = +(await rd("LLEN", "clc:" + c.id)) || 0;
          tied.sort((a, b) => b.act - a.act || (a.ts || 0) - (b.ts || 0));
          const c = tied[0];
          return out(200, { club: { id: c.id, name: c.name, desc: c.desc, emoji: c.emoji, color: c.color, n: c.n || 0, owner: c.ownerName, msgs: c.act } });
        } catch (e) { return out(200, { club: null }); }
      }
      if (act === "ca_list") {
        try {
          const app = Math.floor(+q.app) || 0;
          let ids;
          if (q.mine === "1") ids = uid ? (await rd("SMEMBERS", "cau:" + uid)).slice(0, 60) : [];
          else ids = await rd("LRANGE", app ? "cag:" + app : "cas", 0, 79);
          const r = ids.length ? await rd("MGET", ...ids.map((i) => "ca:" + i)) : [];
          const items = r.map((x) => jp(x, null)).filter(Boolean)
            .map((c) => ({ id: c.id, uid: c.uid, un: c.un, app: c.app, g: c.g, name: c.name, desc: c.desc, e: c.e, df: c.df, n: c.n || 0, ts: c.ts || 0 }))
            .filter((c) => adultLevel(c.name + " " + c.desc + " " + c.g) < 2).sort((a, b) => b.ts - a.ts);
          const dn = uid ? new Set(await rd("SMEMBERS", "cad:" + uid)) : new Set();
          return out(200, { items, done: items.filter((c) => dn.has(c.id)).map((c) => c.id) });
        } catch (e) { return out(200, { items: [], done: [] }); }
      }
      if (act === "avatar" || act === "dimg") {
        const id = String(act === "avatar" ? q.id : q.d);
        if (!(act === "avatar" ? /^[a-f0-9]{12}$/ : /^\d{4}-\d{2}-\d{2}$/).test(id) || (act === "dimg" && id > today())) return out(404, { error: "нет" });
        const d = await rd("GET", (act === "avatar" ? "av:" : "dimg:") + id);
        if (!d) return out(404, { error: "нет" });
        res.setHeader("Content-Type", "image/jpeg");
        res.setHeader("Cache-Control", "public, max-age=300");
        return res.status(200).send(Buffer.from(d.split(",")[1], "base64"));
      }
      if (act === "news") { try { return out(200, { news: jp(await rd("GET", "news"), []) }); } catch (e) { return out(200, { news: [] }); } }
      if (act === "bracket") { try { return out(200, { data: await getBr(), year: year() }); } catch (e) { return out(200, { data: null, year: year() }); } }
      if (act === "cfg") { let c = {}; try { c = jp(await rd("GET", "sitecfg"), {}); } catch (e) {} return out(200, { gid: E.GOOGLE_CLIENT_ID || "", tg: c.tg || "", year: year(), streak: STREAK, season: seasonNow(), ms: MS }); }
      if (act === "shop") {
        const sold = {};
        try { const m = ITEMS.filter((i) => i.max); const r = await rd("MGET", ...m.map((i) => "sold:" + i.id)); m.forEach((i, k) => { sold[i.id] = +r[k] || 0; }); } catch (e) {}
        return out(200, { items: ITEMS, sold });
      }
      if (act === "tierlists") {
        try {
          const ids = await rd("LRANGE", "tls", 0, 59), r = ids.length ? await rd("MGET", ...ids.map((i) => "tl:" + i)) : [];
          return out(200, { lists: r.map((x) => jp(x, null)).filter(Boolean).map((t) => ({ id: t.id, uid: t.uid, name: t.name, title: t.title, likes: t.likes || 0, n: t.tiers.reduce((a, z) => a + z.items.length, 0) + t.pool.length })) });
        } catch (e) { return out(200, { lists: [] }); }
      }
      if (act === "tierlist") {
        const t = /^[a-f0-9]{8}$/.test(String(q.id)) ? jp(await rd("GET", "tl:" + q.id), null) : null;
        return t ? out(200, { tl: t }) : out(404, { error: "Не найден" });
      }
      if (act === "me") { if (!uid) return out(200, { me: null }); const u = await getU(uid); return out(200, { me: u ? priv(u) : null }); }
      if (act === "members") {
        try {
          const z = await rd("ZREVRANGE", "lbx", 0, 99), us = z.length ? await rd("MGET", ...z.map((i) => "u:" + i)) : [];
          return out(200, { members: us.map((x) => jp(x, null)).filter(Boolean).map(pub) });
        } catch (e) { return out(200, { members: [] }); }
      }
      if (act === "profile") {
        const u = /^[a-f0-9]{12}$/.test(String(q.id)) ? await getU(q.id) : null;
        if (!u) return out(404, { error: "Профиль не найден" });
        return out(200, { profile: { ...pub(u), given: +(await rd("ZSCORE", "ftop", u.id)) || 0 } });
      }
      if (act === "chat") {
        try { return out(200, { messages: (await rd("LRANGE", "chat", 0, 59)).map((x) => jp(x, null)).filter(Boolean).reverse() }); }
        catch (e) { return out(200, { messages: [] }); }
      }
      if (act === "fund") {
        try {
          const z = await rd("ZREVRANGE", "ftop", 0, 9, "WITHSCORES"), ids = [], sc = [];
          for (let i = 0; i < z.length; i += 2) { ids.push(z[i]); sc.push(+z[i + 1]); }
          const us = ids.length ? await rd("MGET", ...ids.map((i) => "u:" + i)) : [];
          return out(200, {
            total: +(await rd("GET", "fund")) || 0,
            cfg: jp(await rd("GET", "fundcfg"), { title: "Фонд сообщества", target: 10000 }),
            top: ids.map((id, i) => { const u = jp(us[i], {}); return { id, name: u.name || "Игрок", av: u.av || 0, amount: sc[i] }; }),
          });
        } catch (e) { return out(200, { total: 0, cfg: { title: "Фонд сообщества", target: 10000 }, top: [] }); }
      }
      return out(400, { error: "Неизвестное действие" });
    }
    if (req.method !== "POST") return out(405, { error: "Метод не поддерживается" });

    /* ================= публичное ================= */
    if (act === "register") {
      const name = clean(b.name, 20).replace(/\s+/g, " "), pw = String(b.password || "");
      if (!/^[\p{L}\p{N}_\- ]{3,20}$/u.test(name)) return out(400, { error: "Ник: 3–20 символов, буквы, цифры, _ - и пробел" });
      if (pw.length < 6 || pw.length > 64) return out(400, { error: "Пароль: от 6 до 64 символов" });
      if (!(await devOk())) return out(403, { error: DEV_MSG });
      if (!(await rd("SET", "rr:" + ip, "1", "EX", 60, "NX"))) return out(429, { error: "Подожди минуту перед новой регистрацией" });
      const id = crypto.randomBytes(6).toString("hex"), salt = crypto.randomBytes(8).toString("hex");
      if (!(await rd("SET", "un:" + name.toLowerCase(), id, "NX"))) return out(409, { error: "Такой ник уже занят" });
      await put({ id, name, salt, hash: hash(pw, salt), bio: "", xp: 0, coins: 50, own: [], eq: {}, av: 0, created: Date.now(), dv: devIds() });
      await devAdd(id); cookie(id);
      return out(200, { ok: true });
    }
    if (act === "login") {
      {
        const k = "la:" + ip, n = +(await rd("INCR", k));
        if (n === 1) await rd("EXPIRE", k, 600);
        if (n > 15) return out(429, { error: "Слишком много попыток, подожди 10 минут" });
        const id = await rd("GET", "un:" + clean(b.name, 20).toLowerCase()), u = id ? await getU(id) : null;
        if (u && !u.hash) return out(401, { error: "У этого аккаунта нет пароля. Войди через Google или Steam" });
        const ok = u && (() => { const a = Buffer.from(hash(String(b.password || ""), u.salt)), c = Buffer.from(u.hash); return a.length === c.length && crypto.timingSafeEqual(a, c); })();
        if (!ok) return out(401, { error: "Неверный ник или пароль" });
        cookie(u.id);
        return out(200, { ok: true });
      }
    }
    if (act === "google_login") {
      let g; try { g = await googleVerify(b.credential); } catch (e) { return out(400, { error: e.message }); }
      const gid = await rd("GET", "gl:" + g.sub), gu = gid ? await getU(gid) : null;
      if (gu) { cookie(gu.id); await rd("SET", "rec:" + gu.id, "1", "EX", 1800); return out(200, { ok: true, name: gu.name }); }
      return out(200, { ok: true, need_name: true, ticket: mkTicket({ s: g.sub, m: maskEmail(g.email) }) });
    }
    if (act === "google_register") {
      const t = readTicket(b.ticket);
      if (!t) return out(400, { error: "Подтверждение Google устарело, нажми кнопку Google ещё раз" });
      const name = clean(b.name, 20).replace(/\s+/g, " ");
      if (!/^[\p{L}\p{N}_\- ]{3,20}$/u.test(name)) return out(400, { error: "Ник: 3–20 символов, буквы, цифры, _ - и пробел" });
      if (!(await devOk())) return out(403, { error: DEV_MSG });
      const id = crypto.randomBytes(6).toString("hex");
      if (!(await rd("SET", "un:" + name.toLowerCase(), id, "NX"))) return out(409, { error: "Такой ник уже занят" });
      if (!(await rd("SET", "rr:" + ip, "1", "EX", 60, "NX"))) { await rd("DEL", "un:" + name.toLowerCase()); return out(429, { error: "Подожди минуту перед новой регистрацией" }); }
      if (!(await rd("SET", "gl:" + t.s, id, "NX"))) { await rd("DEL", "un:" + name.toLowerCase()); return out(409, { error: "Этот Google уже привязан к профилю, нажми кнопку Google ещё раз" }); }
      await put({ id, name, salt: "", hash: "", google: { sub: t.s, m: t.m }, bio: "", xp: 0, coins: 50, own: [], eq: {}, av: 0, created: Date.now(), dv: devIds() });
      await devAdd(id); cookie(id);
      return out(200, { ok: true });
    }
    if (act === "logout") { cookie(null); return out(200, { ok: true }); }
    if (act === "bracket_add") {
      const t = clean(b.game, 60), u = clean(b.name, 30);
      if (!t || !u) return out(400, { error: "Впиши название игры и своё имя" });
      const d = (await getBr()) || { x: {}, n: Array.from({ length: 16 }, () => ({ t: "", a: 0, u: "" })), w: [Array(8).fill(null), Array(4).fill(null), Array(2).fill(null), [null]] };
      const i = d.n.findIndex((x) => !x || !String(x.t || "").trim());
      if (i < 0) return out(409, { error: "Все 16 мест уже заняты" });
      if (!(await rd("SET", "rl:" + ip, "1", "EX", 600, "NX"))) return out(429, { error: "Подожди 10 минут перед следующей заявкой" });
      d.n[i] = { t, a: 0, u };
      await setBr(d);
      return out(200, { ok: true });
    }

    /* ================= игра дня: состояние (можно без входа) ================= */
    if (act === "daily_state") {
      const d = today(), rec = jp(await rd("GET", "daily:" + d), null);
      if (!rec) return out(200, { has: false });
      const p = uid ? jp(await rd("GET", `dp:${d}:${uid}`), { t: 0, s: 0 }) : { t: 0, s: 0 };
      return out(200, { has: true, date: d, tries: p.t, max: 5, state: p.s, login: !!uid, reward: rec.reward, total: rec.hints.length,
        hints: p.s ? rec.hints : rec.hints.slice(0, p.t), answer: p.s ? rec.show : undefined, img: !!rec.img });
    }

    if (act === "event_state") {
      const evs = jp(await rd("GET", "events"), []), n = today();
      const fl = uid && evs.length ? await rd("MGET", ...evs.map((e) => `ev:${e.id}:${uid}`)) : [];
      return out(200, { login: !!uid, events: evs.map((e, i) => ({ id: e.id, title: e.title, desc: e.desc, coins: e.coins, xp: e.xp, end: e.end, left: e.max ? Math.max(0, e.max - (e.taken || 0)) : null, over: !!(e.end && e.end < n), done: !!fl[i] })) });
    }

    if (act === "wheel_state") {
      let next = 0, last = null, u = null;
      if (uid) { const t = +(await rd("PTTL", "wc:" + uid)); if (t > 0) next = Date.now() + t; u = await getU(uid); last = (u && u.wheel) || null; }
      const w = await wheelFor(u);
      return out(200, { login: !!uid, source: w.source, count: w.list.length, next, last, sample: shuffle(w.list).slice(0, 12).map((g) => ({ n: g.name, a: g.appid || 0 })) });
    }
    if (act === "poll_del") {
      const id = String(b.id || ""), p = /^[a-f0-9]{8}$/.test(id) ? jp(await rd("GET", "po:" + id), null) : null;
      if (!p) return out(200, { ok: true });
      const adm = E.ADMIN_PASSWORD && b.password === E.ADMIN_PASSWORD;
      if (!adm && p.uid !== uid) return out(403, { error: "Это не твой опрос" });
      await rd("DEL", "po:" + id); await rd("DEL", "poc:" + id); await rd("LREM", "pos", 0, id); await rd("SREM", "pomy:" + p.uid, id);
      return out(200, { ok: true });
    }
    if (act === "club_del") {
      const id = String(b.id || ""), c = /^[a-f0-9]{8}$/.test(id) ? jp(await rd("GET", "cl:" + id), null) : null;
      if (!c) return out(200, { ok: true });
      const adm = E.ADMIN_PASSWORD && b.password === E.ADMIN_PASSWORD;
      if (!adm && c.owner !== uid) return out(403, { error: "Это не твой клуб" });
      for (const m of await rd("SMEMBERS", "clm:" + id)) await rd("SREM", "clu:" + m, id);
      await rd("SREM", "clo:" + c.owner, id); await rd("DEL", "cl:" + id); await rd("DEL", "clm:" + id); await rd("DEL", "clc:" + id);
      await rd("DEL", "cln:" + String(c.name).toLowerCase()); await rd("LREM", "cls", 0, id);
      return out(200, { ok: true });
    }
    if (act === "blog_del") {
      const id = String(b.id || ""), t = /^[a-f0-9]{8}$/.test(id) ? jp(await rd("GET", "bl:" + id), null) : null;
      if (!t) return out(200, { ok: true });
      const adm = E.ADMIN_PASSWORD && b.password === E.ADMIN_PASSWORD;
      if (!adm && t.uid !== uid) return out(403, { error: "Это не твой пост" });
      await rd("DEL", "bl:" + id); await rd("DEL", "blimg:" + id); await rd("DEL", "bll:" + id); await rd("LREM", "bls", 0, id); await rd("SREM", "blu:" + t.uid, id);
      return out(200, { ok: true });
    }
    if (act === "tl_del") {
      const id = String(b.id || ""), t = /^[a-f0-9]{8}$/.test(id) ? jp(await rd("GET", "tl:" + id), null) : null;
      if (!t) return out(200, { ok: true });
      const adm = E.ADMIN_PASSWORD && b.password === E.ADMIN_PASSWORD;
      if (!adm && t.uid !== uid) return out(403, { error: "Это не твой тир-лист" });
      await rd("DEL", "tl:" + id); await rd("LREM", "tls", 0, id); await rd("SREM", "tlu:" + t.uid, id); await rd("DEL", "tll:" + id);
      return out(200, { ok: true });
    }

    if (act === "ca_del") {
      const id = String(b.id || ""), c = /^[a-f0-9]{8}$/.test(id) ? jp(await rd("GET", "ca:" + id), null) : null;
      if (!c) return out(200, { ok: true });
      const adm = E.ADMIN_PASSWORD && b.password === E.ADMIN_PASSWORD;
      if (!adm && c.uid !== uid) return out(403, { error: "Это не твоё достижение" });
      for (const m of (await rd("SMEMBERS", "caw:" + id)).slice(0, 500)) await rd("SREM", "cad:" + m, id);
      await rd("DEL", "ca:" + id); await rd("DEL", "caw:" + id); await rd("LREM", "cas", 0, id); await rd("LREM", "cag:" + c.app, 0, id); await rd("SREM", "cau:" + c.uid, id);
      if (c.k) await rd("DEL", c.k);
      return out(200, { ok: true });
    }

    /* ================= действия игрока ================= */
    const UA = ["me_update", "avatar_set", "daily_bonus", "daily_guess", "shop_buy", "shop_equip", "chat_send", "fund_give", "event_claim", "tl_save", "tl_like", "wheel_spin", "yp_claim", "steam_unlink", "my_games", "my_achv", "my_done", "blog_post", "blog_like", "club_create", "club_join", "club_leave", "club_chat_send", "club_edit", "ca_create", "ca_done", "google_link", "pw_set", "gy_vote", "gy_nominate", "poll_create", "poll_vote"];
    if (UA.includes(act)) {
      if (!uid) return out(401, { error: "Сначала войди или зарегистрируйся" });
      const u = await getU(uid);
      if (!u) return out(401, { error: "Профиль не найден" });
      if (act === "me_update") { u.bio = clean(b.bio, 200); await put(u); return out(200, { ok: true }); }
      if (act === "avatar_set") {
        const im = String(b.img || "");
        if (!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(im) || im.length > 90000) return out(400, { error: "Картинка слишком большая" });
        await rd("SET", "av:" + u.id, im); u.av = Date.now(); await put(u);
        return out(200, { ok: true });
      }
      if (act === "daily_bonus") {
        const d = today();
        if (u.last === d) return out(200, { got: 0 });
        const y = new Date(Date.now() - 864e5).toISOString().slice(0, 10);
        u.streak = u.last === y ? (u.streak || 0) + 1 : 1;
        u.last = d;
        const r = STREAK[(u.streak - 1) % 7];
        u.coins = (u.coins || 0) + r.c; u.xp = (u.xp || 0) + r.x; yp(u, 10); await put(u);
        return out(200, { got: r.c, xp: r.x, streak: u.streak, day: (u.streak - 1) % 7 + 1 });
      }
      if (act === "daily_guess") {
        const d = today(), rec = jp(await rd("GET", "daily:" + d), null);
        if (!rec) return out(404, { error: "Сегодня игры нет" });
        const key = `dp:${d}:${u.id}`, p = jp(await rd("GET", key), { t: 0, s: 0 });
        if (p.s) return out(200, { state: p.s });
        const g = norm(b.guess);
        if (!g) return out(400, { error: "Впиши ответ" });
        let reward = 0;
        if (rec.ans.includes(g)) { p.s = 1; reward = Math.max(20, rec.reward - 20 * p.t); u.coins = (u.coins || 0) + reward; u.xp = (u.xp || 0) + 30; yp(u, 30); await put(u); }
        else { p.t++; if (p.t >= 5) p.s = 2; }
        await rd("SET", key, JSON.stringify(p), "EX", 172800);
        return out(200, { correct: p.s === 1, state: p.s, reward });
      }
      if (act === "shop_buy") {
        const it = ITEMS.find((i) => i.id === b.item);
        if (!it) return out(404, { error: "Нет такого товара" });
        if (it.ev) return out(400, { error: "Этот префикс выдаётся только за награды ивента" });
        u.own = u.own || [];
        if (u.own.includes(it.id)) return out(400, { error: "Уже куплено" });
        if (lvl(u.xp) < (it.lv || 1)) return out(400, { error: `Этот предмет открывается с ${it.lv} уровня, у тебя ${lvl(u.xp)}` });
        if ((u.coins || 0) < it.p) return out(400, { error: "Не хватает монет" });
        if (it.max && +(await rd("INCR", "sold:" + it.id)) > it.max) { await rd("DECR", "sold:" + it.id); return out(400, { error: "Этот эксклюзив уже раскуплен" }); }
        u.coins -= it.p; u.own.push(it.id); u.eq = u.eq || {}; if (!u.eq[it.t]) u.eq[it.t] = it.id;
        await put(u);
        return out(200, { ok: true });
      }
      if (act === "shop_equip") {
        u.eq = u.eq || {};
        if (b.off && ["frame", "banner", "color", "badge", "prefix", "effect"].includes(b.off)) delete u.eq[b.off];
        else { const it = ITEMS.find((i) => i.id === b.item); if (!it || !(u.own || []).includes(it.id)) return out(400, { error: "Сначала купи" }); u.eq[it.t] = it.id; }
        await put(u);
        return out(200, { ok: true });
      }
      if (act === "chat_send") {
        const text = clean(b.text, 300);
        if (!text) return out(400, { error: "Пустое сообщение" });
        if (!(await rd("SET", "cr:" + u.id, "1", "PX", 1500, "NX"))) return out(429, { error: "Не так быстро" });
        await rd("LPUSH", "chat", JSON.stringify({ id: Date.now().toString(36) + crypto.randomBytes(2).toString("hex"), uid: u.id, name: u.name, av: u.av || 0, col: val(u, "color"), badge: val(u, "badge"), pre: val(u, "prefix"), fx: val(u, "effect"), st: u.steam ? 1 : 0, pcol: (itm(u, "prefix") || {}).pc || null, text, ts: Date.now() }));
        await rd("LTRIM", "chat", 0, 99);
        if (await rd("SET", "cx:" + u.id, "1", "EX", 60, "NX")) { u.xp = (u.xp || 0) + 2; yp(u, 1); await put(u); }
        return out(200, { ok: true });
      }
      if (act === "event_claim") {
        const c = +(await rd("INCR", "ea:" + u.id));
        if (c === 1) await rd("EXPIRE", "ea:" + u.id, 600);
        if (c > 10) return out(429, { error: "Слишком много попыток, подожди 10 минут" });
        const code = norm(b.code);
        if (!code) return out(400, { error: "Впиши ключ" });
        const evs = jp(await rd("GET", "events"), []), e = evs.find((x) => x.code === code);
        if (!e) return out(404, { error: "Такого ключа нет" });
        if (e.end && e.end < today()) return out(400, { error: "Этот ивент уже закончился" });
        if (e.max && (e.taken || 0) >= e.max) return out(400, { error: "Награды по этому ключу закончились" });
        if (!(await rd("SET", `ev:${e.id}:${u.id}`, "1", "NX"))) return out(409, { error: "Ты уже забрал награду за этот ключ" });
        e.taken = (e.taken || 0) + 1;
        await rd("SET", "events", JSON.stringify(evs));
        u.coins = (u.coins || 0) + e.coins; u.xp = (u.xp || 0) + e.xp; yp(u, 20); await put(u);
        return out(200, { ok: true, title: e.title, coins: e.coins, xp: e.xp });
      }
      if (act === "tl_save") {
        let d; try { d = cleanTL(b); } catch (e) { return out(400, { error: e.message }); }
        if (b.id) {
          const old = /^[a-f0-9]{8}$/.test(String(b.id)) ? jp(await rd("GET", "tl:" + b.id), null) : null;
          if (!old || old.uid !== u.id) return out(403, { error: "Это не твой тир-лист" });
          Object.assign(old, d); await rd("SET", "tl:" + old.id, JSON.stringify(old));
          return out(200, { ok: true, id: old.id });
        }
        if (+(await rd("SCARD", "tlu:" + u.id)) >= 10) return out(400, { error: "Можно хранить до 10 своих тир-листов" });
        if (!(await rd("SET", "tlr:" + u.id, "1", "PX", 5000, "NX"))) return out(429, { error: "Не так быстро" });
        const id = crypto.randomBytes(4).toString("hex");
        await rd("SET", "tl:" + id, JSON.stringify({ id, uid: u.id, name: u.name, ...d, likes: 0, ts: Date.now() }));
        await rd("LPUSH", "tls", id); await rd("LTRIM", "tls", 0, 199); await rd("SADD", "tlu:" + u.id, id); yp(u, 15); await put(u);
        return out(200, { ok: true, id });
      }
      if (act === "tl_like") {
        const t = /^[a-f0-9]{8}$/.test(String(b.id)) ? jp(await rd("GET", "tl:" + b.id), null) : null;
        if (!t) return out(404, { error: "Не найден" });
        if (!(await rd("SADD", "tll:" + t.id, u.id))) return out(400, { error: "Ты уже поставил лайк" });
        t.likes = (t.likes || 0) + 1; await rd("SET", "tl:" + t.id, JSON.stringify(t));
        return out(200, { likes: t.likes });
      }
      if (act === "wheel_spin") {
        const list = (await wheelFor(u)).list;
        if (!list.length) return out(404, { error: u.steam ? "Колесо пусто: заполни его из библиотеки Steam на этой странице" : "Колесо пока пустое, админ скоро добавит игры" });
        if (!(await rd("SET", "wc:" + u.id, String(Date.now()), "NX", "PX", 3 * 864e5))) {
          const t = +(await rd("PTTL", "wc:" + u.id));
          return out(429, { error: "Колесо перезаряжается", next: Date.now() + Math.max(0, t) });
        }
        const win = list[crypto.randomInt(list.length)];
        u.wheel = { game: win.name, appid: win.appid || 0, ts: Date.now() }; yp(u, 10); await put(u);
        return out(200, { game: win.name, appid: win.appid || 0, segs: shuffle([win, ...shuffle(list.filter((g) => g !== win)).slice(0, 11)]).map((g) => ({ n: g.name, a: g.appid || 0 })), next: Date.now() + 3 * 864e5 });
      }
      if (act === "yp_claim") {
        const s = seasonNow();
        if (s === null) return out(400, { error: "Ивент сейчас не идёт" });
        if (!u.yp || u.yp.s !== s) u.yp = { s, p: 0, c: [] };
        const i = Math.floor(+b.i), m = MS[i];
        if (!m) return out(400, { error: "Нет такой награды" });
        if (u.yp.p < m.p) return out(400, { error: "Пока не хватает очков" });
        if (u.yp.c.includes(i)) return out(400, { error: "Награда уже получена" });
        u.yp.c.push(i); u.coins = (u.coins || 0) + m.c;
        if (m.item) { u.own = u.own || []; if (!u.own.includes(m.item)) { u.own.push(m.item); u.eq = u.eq || {}; const it = ITEMS.find((x) => x.id === m.item); if (it && !u.eq[it.t]) u.eq[it.t] = it.id; } }
        await put(u);
        return out(200, { ok: true, coins: m.c, item: !!m.item });
      }
      if (act === "steam_unlink") {
        if (u.steam) { await rd("DEL", "sl:" + u.steam.id); await rd("ZREM", "plr", u.id); await rd("DEL", "pl:" + u.id); await rd("DEL", "pn:" + u.id); await rd("DEL", "pc:" + u.id); await rd("DEL", "lib:" + u.id); await rd("DEL", "pt:" + u.id); delete u.steam; await put(u); }
        return out(200, { ok: true });
      }
      if (act === "my_games") {
        if (!u.steam) return out(400, { error: "Сначала подключи Steam" });
        if (await rd("GET", "cd:" + u.id)) return out(429, { error: "Подожди пару минут перед повторной проверкой" });
        const list = await owned(u.steam.id);
        if (!list.length) return out(403, { error: PRIV });
        await rd("SET", "cd:" + u.id, "1", "EX", 300); await rd("SET", "pl:" + u.id, "[]"); await rd("SET", "pc:" + u.id, "[]");
        await rd("SET", "pn:" + u.id, JSON.stringify(Object.fromEntries(list.map((g) => [g.appid, g.name]))), "EX", 3600);
        await rd("SET", "pt:" + u.id, JSON.stringify(Object.fromEntries(list.map((g) => [g.appid, g.playtime]))), "EX", 3600); await rd("SET", "lib:" + u.id, "[]");
        return out(200, { games: list });
      }
      if (act === "my_achv") {
        if (!u.steam) return out(400, { error: "Сначала подключи Steam" });
        const ids = ids8(b.appids), r = await achv(u.steam.id, ids), pl = ids.filter((a) => r[a].total > 0 && r[a].got === r[a].total);
        if (pl.length) {
          const cur = jp(await rd("GET", "pl:" + u.id), []), nm = jp(await rd("GET", "pn:" + u.id), {});
          for (const a of pl) if (!cur.some((x) => x[0] === a)) cur.push([a, clean(nm[a] || ("Игра " + a), 60)]);
          await rd("SET", "pl:" + u.id, JSON.stringify(cur.slice(0, 300)));
        }
        const cand = ids.filter((a) => r[a].total > 0 && r[a].got < r[a].total);
        if (cand.length) {
          const pc = jp(await rd("GET", "pc:" + u.id), []), nm = jp(await rd("GET", "pn:" + u.id), {});
          for (const a of cand) if (!pc.some((x) => x[0] === a)) pc.push([a, clean(nm[a] || ("Игра " + a), 60)]);
          await rd("SET", "pc:" + u.id, JSON.stringify(pc.slice(0, 400)));
        }
        {
          const lib = jp(await rd("GET", "lib:" + u.id), []), nm = jp(await rd("GET", "pn:" + u.id), {}), pt = jp(await rd("GET", "pt:" + u.id), {});
          for (const a of ids) if (!lib.some((x) => x[0] === a)) lib.push([a, clean(nm[a] || ("Игра " + a), 60), Math.floor(+pt[a] || 0), r[a].total, r[a].got]);
          await rd("SET", "lib:" + u.id, JSON.stringify(lib.slice(0, 800)));
        }
        return out(200, { found: pl.length });
      }
      if (act === "my_done") {
        if (!u.steam) return out(400, { error: "Сначала подключи Steam" });
        const count = jp(await rd("GET", "pl:" + u.id), []).length;
        u.steam.pl = count; u.steam.ts = Date.now(); await put(u); await rd("ZADD", "plr", count, u.id);
        return out(200, { count });
      }
      if (act === "club_create") {
        const name = clean(b.name, 30).replace(/\s+/g, " "), desc = clean(b.desc, 200), emoji = clean(b.emoji, 8) || "🎮", color = colorOk(b.color) ? b.color : "#f2c14e";
        if (name.length < 3) return out(400, { error: "Название клуба: от 3 до 30 символов" });
        if (adultLevel(name + " " + desc) === 2) return out(400, { error: "Слишком жёсткое название или описание, такое на сайте не пропускаем. Придумай другое" });
        if (+(await rd("SCARD", "clo:" + u.id)) >= 3) return out(400, { error: "Можно владеть не более чем 3 клубами" });
        if ((u.coins || 0) < 100) return out(400, { error: "Создание клуба стоит 100 монет" });
        if (!(await rd("SET", "clr:" + u.id, "1", "PX", 30000, "NX"))) return out(429, { error: "Подожди полминуты перед созданием следующего клуба" });
        if (!(await rd("SET", "cln:" + name.toLowerCase(), "1", "NX"))) return out(409, { error: "Клуб с таким названием уже есть" });
        const id = crypto.randomBytes(4).toString("hex");
        await rd("SET", "cl:" + id, JSON.stringify({ id, owner: u.id, ownerName: u.name, name, desc, emoji, color, n: 1, ts: Date.now() }));
        await rd("LPUSH", "cls", id); await rd("LTRIM", "cls", 0, 199);
        await rd("SADD", "clo:" + u.id, id); await rd("SADD", "clm:" + id, u.id); await rd("SADD", "clu:" + u.id, id);
        u.coins -= 100; await put(u);
        return out(200, { ok: true, id });
      }
      if (act === "club_join" || act === "club_leave") {
        const c = /^[a-f0-9]{8}$/.test(String(b.id)) ? jp(await rd("GET", "cl:" + b.id), null) : null;
        if (!c) return out(404, { error: "Клуб не найден" });
        if (act === "club_join") {
          if (+(await rd("SCARD", "clu:" + u.id)) >= 10) return out(400, { error: "Можно состоять максимум в 10 клубах" });
          if (await rd("SADD", "clm:" + c.id, u.id)) { await rd("SADD", "clu:" + u.id, c.id); c.n = (c.n || 0) + 1; await rd("SET", "cl:" + c.id, JSON.stringify(c)); }
        } else {
          if (c.owner === u.id) return out(400, { error: "Владелец не может выйти из клуба, можно только удалить его" });
          if (await rd("SREM", "clm:" + c.id, u.id)) { await rd("SREM", "clu:" + u.id, c.id); c.n = Math.max(0, (c.n || 1) - 1); await rd("SET", "cl:" + c.id, JSON.stringify(c)); }
        }
        return out(200, { ok: true, n: c.n });
      }
      if (act === "club_edit") {
        const c = /^[a-f0-9]{8}$/.test(String(b.id)) ? jp(await rd("GET", "cl:" + b.id), null) : null;
        if (!c || c.owner !== u.id) return out(403, { error: "Это не твой клуб" });
        c.desc = clean(b.desc, 200); c.emoji = clean(b.emoji, 8) || c.emoji; if (colorOk(b.color)) c.color = b.color;
        if (adultLevel(c.name + " " + c.desc) === 2) return out(400, { error: "Слишком жёсткое описание, такое на сайте не пропускаем. Перепиши его" });
        await rd("SET", "cl:" + c.id, JSON.stringify(c));
        return out(200, { ok: true });
      }
      if (act === "club_chat_send") {
        const id = String(b.id || ""), text = clean(b.text, 300);
        if (!/^[a-f0-9]{8}$/.test(id) || !(await rd("SISMEMBER", "clm:" + id, u.id))) return out(403, { error: "Пиши в чат после вступления в клуб" });
        if (!text) return out(400, { error: "Пустое сообщение" });
        if (!(await rd("SET", "ccr:" + u.id, "1", "PX", 1500, "NX"))) return out(429, { error: "Не так быстро" });
        await rd("LPUSH", "clc:" + id, JSON.stringify({ id: Date.now().toString(36) + crypto.randomBytes(2).toString("hex"), uid: u.id, name: u.name, av: u.av || 0, col: val(u, "color"), badge: val(u, "badge"), pre: val(u, "prefix"), pcol: (itm(u, "prefix") || {}).pc || null, fx: val(u, "effect"), st: u.steam ? 1 : 0, text, ts: Date.now() }));
        await rd("LTRIM", "clc:" + id, 0, 99);
        return out(200, { ok: true });
      }
      if (act === "google_link") {
        let g; try { g = await googleVerify(b.credential); } catch (e) { return out(400, { error: e.message }); }
        const own = await rd("GET", "gl:" + g.sub);
        if (own && own !== u.id) return out(409, { error: "Этот Google уже привязан к другому профилю" });
        if (u.google && u.google.sub !== g.sub) await rd("DEL", "gl:" + u.google.sub);
        await rd("SET", "gl:" + g.sub, u.id); u.google = { sub: g.sub, m: maskEmail(g.email) }; await put(u);
        return out(200, { ok: true, m: u.google.m });
      }
      if (act === "pw_set") {
        const pw = String(b.nw || "");
        if (pw.length < 6 || pw.length > 64) return out(400, { error: "Пароль: от 6 до 64 символов" });
        const k = "pwa:" + u.id, n = +(await rd("INCR", k));
        if (n === 1) await rd("EXPIRE", k, 600);
        if (n > 10) return out(429, { error: "Слишком много попыток, подожди 10 минут" });
        // старый пароль не нужен, если человек только что вошёл через Google или Steam (восстановление доступа)
        if (u.hash && !(await rd("GET", "rec:" + u.id)) && !eqs(hash(String(b.old || ""), u.salt), u.hash)) return out(401, { error: "Текущий пароль неверный" });
        u.salt = crypto.randomBytes(8).toString("hex"); u.hash = hash(pw, u.salt); await put(u); await rd("DEL", "rec:" + u.id);
        return out(200, { ok: true });
      }
      if (act === "ca_create") {
        if (!u.steam) return out(400, { error: "Сначала подключи Steam" });
        const app = Math.floor(+b.app) || 0;
        if (app <= 0) return out(400, { error: "Выбери игру из своей библиотеки" });
        const lib = jp(await rd("GET", "lib:" + u.id), []), nm = jp(await rd("GET", "pn:" + u.id), {}), row = lib.find((x) => x[0] === app);
        const game = clean(row ? row[1] : nm[app], 60);
        if (!game) return out(400, { error: "Этой игры нет в твоей библиотеке Steam" });
        const name = clean(b.name, 40).replace(/\s+/g, " "), desc = clean(b.desc, 140), emoji = ACH_EMO.includes(b.emoji) ? b.emoji : "🏆", df = ["easy", "mid", "hard", "plat"].includes(b.diff) ? b.diff : "mid";
        if (name.length < 3) return out(400, { error: "Название достижения: от 3 до 40 символов" });
        if (adultLevel(game) === 2) return out(400, { error: "Для этой игры нельзя создавать достижения" });
        if (adultLevel(name + " " + desc) === 2) return out(400, { error: "Слишком жёсткое название или описание, такое на сайте не пропускаем. Придумай другое" });
        if (+(await rd("SCARD", "cau:" + u.id)) >= 25) return out(400, { error: "Можно создать не больше 25 своих достижений. Удали старые" });
        if (!(await rd("SET", "car:" + u.id, "1", "PX", 15000, "NX"))) return out(429, { error: "Подожди пару секунд перед следующим достижением" });
        const k = "cax:" + app + ":" + norm(name);
        if (!(await rd("SET", k, "1", "NX"))) return out(409, { error: "Такое достижение для этой игры уже есть" });
        const id = crypto.randomBytes(4).toString("hex");
        await rd("SET", "ca:" + id, JSON.stringify({ id, uid: u.id, un: u.name, app, g: game, name, desc, e: emoji, df, n: 0, ts: Date.now(), k }));
        await rd("LPUSH", "cas", id); await rd("LTRIM", "cas", 0, 299);
        await rd("LPUSH", "cag:" + app, id); await rd("LTRIM", "cag:" + app, 0, 99);
        await rd("SADD", "cau:" + u.id, id);
        return out(200, { ok: true, id });
      }
      if (act === "ca_done") {
        const id = String(b.id || ""), c = /^[a-f0-9]{8}$/.test(id) ? jp(await rd("GET", "ca:" + id), null) : null;
        if (!c) return out(404, { error: "Достижение не найдено" });
        if (!(await rd("SET", "cdr:" + u.id, "1", "PX", 600, "NX"))) return out(429, { error: "Не так быстро" });
        if (b.on) { if (await rd("SADD", "caw:" + id, u.id)) await rd("SADD", "cad:" + u.id, id); }
        else if (await rd("SREM", "caw:" + id, u.id)) await rd("SREM", "cad:" + u.id, id);
        c.n = +(await rd("SCARD", "caw:" + id)) || 0; await rd("SET", "ca:" + id, JSON.stringify(c));
        return out(200, { ok: true, n: c.n });
      }
      if (act === "gy_vote") {
        const y = year();
        if (await rd("GET", "gyc:" + y)) return out(400, { error: "Голосование за игру года закрыто" });
        const id = String(b.id || "");
        if (!jp(await rd("GET", "gy:" + y), []).some((n) => n.id === id)) return out(404, { error: "Такого номинанта нет" });
        const old = await rd("GET", `gyu:${y}:${u.id}`);
        if (old === id) return out(200, { ok: true });
        if (old) await rd("ZINCRBY", "gyz:" + y, -1, old);
        await rd("ZINCRBY", "gyz:" + y, 1, id); await rd("SET", `gyu:${y}:${u.id}`, id);
        if (!old) { u.xp = (u.xp || 0) + 5; yp(u, 5); await put(u); }
        return out(200, { ok: true });
      }
      if (act === "gy_nominate") {
        const y = year();
        if (await rd("GET", "gyc:" + y)) return out(400, { error: "Голосование за игру года закрыто" });
        const name = clean(b.name, 60), appid = Math.max(0, parseInt(b.appid, 10) || 0);
        if (name.length < 2) return out(400, { error: "Впиши название игры" });
        const noms = jp(await rd("GET", "gy:" + y), []);
        if (noms.some((x) => x.name.toLowerCase() === name.toLowerCase())) return out(409, { error: "Эта игра уже есть в списке, проголосуй за неё" });
        if (noms.length >= 60) return out(400, { error: "Список номинантов заполнен" });
        const k = `gyn:${y}:${u.id}:${today()}`, n = +(await rd("INCR", k));
        if (n === 1) await rd("EXPIRE", k, 172800);
        if (n > 2) return out(429, { error: "Можно предложить не больше 2 игр в день" });
        noms.push({ id: crypto.randomBytes(3).toString("hex"), name, appid, by: u.name });
        await rd("SET", "gy:" + y, JSON.stringify(noms));
        return out(200, { ok: true });
      }
      if (act === "poll_create") {
        const q = clean(b.q, 120), opts = [...new Set((Array.isArray(b.opts) ? b.opts : []).map((x) => clean(x, 40)).filter(Boolean))].slice(0, 6);
        if (q.length < 5) return out(400, { error: "Вопрос: от 5 символов" });
        if (opts.length < 2) return out(400, { error: "Нужно хотя бы 2 разных варианта ответа" });
        if (+(await rd("SCARD", "pomy:" + u.id)) >= 10) return out(400, { error: "Можно хранить до 10 своих опросов, удали старые" });
        if (!(await rd("SET", "por:" + u.id, "1", "PX", 60000, "NX"))) return out(429, { error: "Подожди минуту перед следующим опросом" });
        const days = [1, 3, 7].includes(+b.days) ? +b.days : 0, id = crypto.randomBytes(4).toString("hex");
        await rd("SET", "po:" + id, JSON.stringify({ id, uid: u.id, name: u.name, q, opts, ts: Date.now(), end: days ? Date.now() + days * 864e5 : 0 }));
        await rd("LPUSH", "pos", id); await rd("LTRIM", "pos", 0, 99); await rd("SADD", "pomy:" + u.id, id);
        return out(200, { ok: true, id });
      }
      if (act === "poll_vote") {
        const p = /^[a-f0-9]{8}$/.test(String(b.id)) ? jp(await rd("GET", "po:" + b.id), null) : null;
        if (!p) return out(404, { error: "Опрос не найден" });
        if (p.end && p.end < Date.now()) return out(400, { error: "Опрос уже закончился" });
        const i = Math.floor(+b.i);
        if (!(i >= 0 && i < p.opts.length)) return out(400, { error: "Нет такого варианта" });
        if (!(await rd("SET", `pou:${p.id}:${u.id}`, String(i), "NX"))) return out(400, { error: "Ты уже голосовал в этом опросе" });
        await rd("ZINCRBY", "poc:" + p.id, 1, String(i));
        return out(200, { ok: true });
      }
      if (act === "blog_post") {
        const game = clean(b.game, 60), text = String(b.text || "").replace(/[\u0000-\u0009\u000b-\u001f<>]/g, "").trim().slice(0, 1500), im = String(b.img || "");
        if (!game || text.length < 10) return out(400, { error: "Впиши игру и расскажи о прохождении (хотя бы 10 символов)" });
        if (im && (!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(im) || im.length > 250000)) return out(400, { error: "Картинка слишком большая" });
        if (+(await rd("SCARD", "blu:" + u.id)) >= 20) return out(400, { error: "Можно хранить до 20 своих постов, удали старые" });
        if (!(await rd("SET", "blr:" + u.id, "1", "PX", 60000, "NX"))) return out(429, { error: "Подожди минуту перед следующим постом" });
        const id = crypto.randomBytes(4).toString("hex");
        if (im) await rd("SET", "blimg:" + id, im);
        await rd("SET", "bl:" + id, JSON.stringify({ id, uid: u.id, name: u.name, game, text, img: !!im, likes: 0, ts: Date.now() }));
        await rd("LPUSH", "bls", id); await rd("LTRIM", "bls", 0, 99); await rd("SADD", "blu:" + u.id, id);
        let bonus = false;
        if (await rd("SET", `blb:${u.id}:${today()}`, "1", "EX", 172800, "NX")) { u.xp = (u.xp || 0) + 15; yp(u, 15); await put(u); bonus = true; }
        return out(200, { ok: true, id, bonus });
      }
      if (act === "blog_like") {
        const t = /^[a-f0-9]{8}$/.test(String(b.id)) ? jp(await rd("GET", "bl:" + b.id), null) : null;
        if (!t) return out(404, { error: "Пост не найден" });
        if (!(await rd("SADD", "bll:" + t.id, u.id))) return out(400, { error: "Ты уже поставил лайк" });
        t.likes = (t.likes || 0) + 1; await rd("SET", "bl:" + t.id, JSON.stringify(t));
        return out(200, { likes: t.likes });
      }
      if (act === "fund_give") {
        const n = Math.floor(+b.amount);
        if (!(n >= 1) || n > (u.coins || 0)) return out(400, { error: "Столько монет у тебя нет" });
        u.coins -= n; u.xp = (u.xp || 0) + Math.floor(n / 5); yp(u, Math.max(1, Math.floor(n / 10))); await put(u);
        await rd("INCRBY", "fund", n); await rd("ZINCRBY", "ftop", n, u.id);
        return out(200, { ok: true });
      }
    }

    /* ================= админ (пароль) ================= */
    if (!E.ADMIN_PASSWORD) return out(500, { error: "В настройках хостинга не задан ADMIN_PASSWORD" });
    if (!b.password || b.password !== E.ADMIN_PASSWORD) return out(401, { error: "Неверный пароль" });
    if (act === "admin_login") return out(200, { ok: true });
    if (act === "steam_links") {
      const ids = [...new Set([...(await rd("ZREVRANGE", "plr", 0, 499)), ...(await rd("ZREVRANGE", "lbx", 0, 999))])];
      const us = ids.length ? await rd("MGET", ...ids.map((i) => "u:" + i)) : [];
      return out(200, { links: us.map((x) => jp(x, null)).filter((u) => u && u.steam).map((u) => ({ id: u.id, name: u.name, sid: u.steam.id, sn: u.steam.name || "", pl: u.steam.pl || 0 })) });
    }
    if (act === "steam_unbind") {
      const u = /^[a-f0-9]{12}$/.test(String(b.id)) ? await getU(b.id) : null;
      if (!u) return out(404, { error: "Профиль не найден" });
      if (u.steam) { for (const k of ["sl:" + u.steam.id, "pl:" + u.id, "pn:" + u.id, "pc:" + u.id, "lib:" + u.id, "pt:" + u.id]) await rd("DEL", k); await rd("ZREM", "plr", u.id); delete u.steam; await put(u); }
      return out(200, { ok: true });
    }
    if (act === "user_pw") {
      const u = /^[a-f0-9]{12}$/.test(String(b.id)) ? await getU(b.id) : null, pw = String(b.nw || "");
      if (!u) return out(404, { error: "Профиль не найден" });
      if (pw.length < 6 || pw.length > 64) return out(400, { error: "Пароль: от 6 до 64 символов" });
      u.salt = crypto.randomBytes(8).toString("hex"); u.hash = hash(pw, u.salt); await put(u); await rd("DEL", "rec:" + u.id);
      return out(200, { ok: true });
    }
    if (act === "news_add") {
      const title = clean(b.title, 120), text = String(b.text || "").trim().slice(0, 5000);
      if (!title) return out(400, { error: "Нужен заголовок" });
      const n = jp(await rd("GET", "news"), []);
      n.unshift({ id: Date.now().toString(36), title, text, date: new Date().toISOString() });
      await rd("SET", "news", JSON.stringify(n.slice(0, 100)));
      return out(200, { ok: true });
    }
    if (act === "news_del") { await rd("SET", "news", JSON.stringify(jp(await rd("GET", "news"), []).filter((x) => x.id !== b.id))); return out(200, { ok: true }); }
    if (act === "bracket_set") {
      const d = b.data, s = JSON.stringify(d || {});
      if (!d || !Array.isArray(d.n) || d.n.length !== 16 || !Array.isArray(d.w) || d.w.length !== 4 || s.length > 30000) return out(400, { error: "Плохие данные сетки" });
      await setBr(s);
      return out(200, { ok: true });
    }
    if (act === "site_cfg") {
      const tg = String(b.tg || "").trim();
      if (tg && !/^https:\/\/(t|telegram)\.me\/[\w\-+\/.@]+$/i.test(tg)) return out(400, { error: "Нужна ссылка вида https://t.me/название" });
      await rd("SET", "sitecfg", JSON.stringify({ tg }));
      return out(200, { ok: true });
    }
    if (act === "event_list") return out(200, { events: jp(await rd("GET", "events"), []) });
    if (act === "event_add") {
      const title = clean(b.title, 80), desc = clean(b.desc, 300), show = clean(b.code, 40), code = norm(show);
      const coins = Math.min(5000, Math.max(0, Math.floor(+b.coins) || 0)), xp = Math.min(5000, Math.max(0, Math.floor(+b.xp) || 0));
      const end = /^\d{4}-\d{2}-\d{2}$/.test(String(b.end || "")) ? String(b.end) : "";
      const max = Math.min(100000, Math.max(0, Math.floor(+b.max) || 0));
      if (!title) return out(400, { error: "Нужно название ивента" });
      if (code.length < 3) return out(400, { error: "Ключ должен быть хотя бы из 3 символов" });
      if (!coins && !xp) return out(400, { error: "Укажи награду: монеты или XP" });
      const evs = jp(await rd("GET", "events"), []);
      if (evs.some((e) => e.code === code)) return out(409, { error: "Такой ключ уже есть" });
      evs.unshift({ id: Date.now().toString(36) + crypto.randomBytes(2).toString("hex"), title, desc, code, show, coins, xp, end, max, taken: 0 });
      await rd("SET", "events", JSON.stringify(evs.slice(0, 50)));
      return out(200, { ok: true });
    }
    if (act === "event_del") { await rd("SET", "events", JSON.stringify(jp(await rd("GET", "events"), []).filter((e) => e.id !== b.id))); return out(200, { ok: true }); }
    if (act === "wheel_list") return out(200, { list: jp(await rd("GET", "wheel:list"), []) });
    if (act === "wheel_set") {
      const seen = new Set(), list = [];
      for (const line of String(b.lines || "").split("\n")) {
        const [n, a] = line.split("|"), name = clean(n, 60);
        if (!name || seen.has(name.toLowerCase())) continue;
        seen.add(name.toLowerCase()); list.push({ name, appid: Math.max(0, parseInt(a, 10) || 0) });
      }
      await rd("SET", "wheel:list", JSON.stringify(list.slice(0, 150)));
      return out(200, { ok: true, count: Math.min(150, list.length) });
    }
    if (act === "gy_admin_add") {
      const y = year(), noms = jp(await rd("GET", "gy:" + y), []);
      for (const line of String(b.lines || "").split("\n")) {
        const [n, a] = line.split("|"), name = clean(n, 60);
        if (!name || noms.length >= 60 || noms.some((x) => x.name.toLowerCase() === name.toLowerCase())) continue;
        noms.push({ id: crypto.randomBytes(3).toString("hex"), name, appid: Math.max(0, parseInt(a, 10) || 0), by: "админ" });
      }
      await rd("SET", "gy:" + y, JSON.stringify(noms));
      return out(200, { ok: true, count: noms.length });
    }
    if (act === "gy_del") {
      const y = year();
      await rd("SET", "gy:" + y, JSON.stringify(jp(await rd("GET", "gy:" + y), []).filter((n) => n.id !== b.id)));
      await rd("ZREM", "gyz:" + y, String(b.id));
      return out(200, { ok: true });
    }
    if (act === "gy_close") {
      const y = year();
      if (b.closed) await rd("SET", "gyc:" + y, "1"); else await rd("DEL", "gyc:" + y);
      return out(200, { ok: true });
    }
    if (act === "daily_set") {
      const date = String(b.date || ""), ans = String(b.answers || "").split(/[|,]/).map((x) => x.trim()).filter(Boolean);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return out(400, { error: "Нужна дата" });
      if (!ans.length) return out(400, { error: "Впиши хотя бы один правильный ответ" });
      const hints = (b.hints || []).map((h) => clean(h, 200)).filter(Boolean).slice(0, 3);
      const rec = { ans: ans.map(norm).filter(Boolean), show: ans[0], hints, reward: Math.min(1000, Math.max(20, Math.floor(+b.reward) || 100)), img: false };
      const old = jp(await rd("GET", "daily:" + date), null);
      if (b.img) {
        const im = String(b.img);
        if (!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(im) || im.length > 500000) return out(400, { error: "Картинка слишком большая" });
        await rd("SET", "dimg:" + date, im); rec.img = true;
      } else if (old && old.img) rec.img = true;
      await rd("SET", "daily:" + date, JSON.stringify(rec));
      return out(200, { ok: true });
    }
    if (act === "user_del") {
      const u = /^[a-f0-9]{12}$/.test(String(b.id)) ? await getU(b.id) : null;
      if (u) { await rd("DEL", "u:" + u.id); await rd("DEL", "un:" + u.name.toLowerCase()); await rd("DEL", "av:" + u.id); await rd("ZREM", "lbx", u.id); await rd("ZREM", "ftop", u.id);
        if (u.steam) await rd("DEL", "sl:" + u.steam.id); if (u.google) await rd("DEL", "gl:" + u.google.sub);
        await rd("ZREM", "plr", u.id); for (const d of u.dv || []) await rd("SREM", "dev:" + d, u.id); }
      return out(200, { ok: true });
    }
    if (act === "user_grant") {
      const u = /^[a-f0-9]{12}$/.test(String(b.id)) ? await getU(b.id) : null;
      if (!u) return out(404, { error: "Профиль не найден" });
      u.coins = Math.max(0, (u.coins || 0) + Math.max(-1e6, Math.min(1e6, Math.floor(+b.coins) || 0)));
      await put(u);
      return out(200, { ok: true });
    }
    if (act === "fund_cfg") {
      await rd("SET", "fundcfg", JSON.stringify({ title: clean(b.title, 80) || "Фонд сообщества", target: Math.max(1, Math.floor(+b.target) || 10000) }));
      return out(200, { ok: true });
    }
    if (act === "chat_del") {
      const rest = (await rd("LRANGE", "chat", 0, 99)).filter((x) => (jp(x, {}) || {}).id !== b.id);
      await rd("DEL", "chat");
      if (rest.length) await rd("RPUSH", "chat", ...rest);
      return out(200, { ok: true });
    }
    if (!E.STEAM_API_KEY) return out(500, { error: "В настройках хостинга не задан STEAM_API_KEY" });
    if (act === "games") {
      const t = String(b.profile || "").trim().replace(/\/+$/, ""), m = t.match(/profiles\/(\d{17})/);
      let id = m ? m[1] : (/^\d{17}$/.test(t) ? t : null);
      if (!id) {
        const v = (t.match(/\/id\/([^/?#]+)/) || [null, t])[1];
        const r = await get(`${S}ISteamUser/ResolveVanityURL/v1/?key=${E.STEAM_API_KEY}&vanityurl=${encodeURIComponent(v)}`);
        if (r.response.success !== 1) return out(404, { error: "Профиль не найден" });
        id = r.response.steamid;
      }
      const g = await get(`${S}IPlayerService/GetOwnedGames/v1/?key=${E.STEAM_API_KEY}&steamid=${id}&include_appinfo=1&include_played_free_games=1`);
      const list = ((g.response && g.response.games) || []).map((x) => ({ appid: x.appid, name: x.name, playtime: x.playtime_forever }));
      if (!list.length) return out(403, { error: "Игр не видно: профиль и «Сведения об играх» в Steam должны быть публичными" });
      return out(200, { steamid: id, games: list });
    }
    if (act === "achv") {
      if (!/^\d{17}$/.test(String(b.steamid))) return out(400, { error: "Плохой steamid" });
      const res2 = {};
      await Promise.all(ids8(b.appids).map(async (a) => {
        try {
          const r = await get(`${S}ISteamUserStats/GetPlayerAchievements/v1/?key=${E.STEAM_API_KEY}&steamid=${b.steamid}&appid=${a}`);
          const l = (r.playerstats && r.playerstats.achievements) || [];
          res2[a] = { total: l.length, got: l.filter((x) => x.achieved === 1).length };
        } catch (e) { res2[a] = { total: 0, got: 0 }; }
      }));
      return out(200, { results: res2 });
    }
    return out(400, { error: "Неизвестное действие" });
  } catch (e) {
    return out(502, { error: e.message });
  }
};
