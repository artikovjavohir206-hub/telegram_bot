const TelegramBot = require("node-telegram-bot-api");
const axios = require("axios");

require("dotenv").config();

const TOKEN = process.env.BOT_TOKEN;
const EXCHANGE_API_KEY = process.env.EXCHANGE_API_KEY;

if (!TOKEN) {
  console.error("❌ BOT_TOKEN topilmadi! .env faylini tekshiring.");
  process.exit(1);
}

const bot = new TelegramBot(TOKEN, { polling: true });

// Valyutalar
const CURRENCIES = {
  "🇺🇸 Dollar": { code: "USD", flag: "🇺🇸" },
  "🇪🇺 Evro":   { code: "EUR", flag: "🇪🇺" },
  "🇷🇺 Rubl":   { code: "RUB", flag: "🇷🇺" },
  "🇦🇪 Dirham": { code: "AED", flag: "🇦🇪" },
};

// Valyuta kursini internet orqali olish
async function getExchangeRate(currencyCode) {
  try {
    const url = EXCHANGE_API_KEY
      ? `https://v6.exchangerate-api.com/v6/${EXCHANGE_API_KEY}/latest/UZS`
      : `https://open.er-api.com/v6/latest/UZS`;

    const response = await axios.get(url, { timeout: 10000 });
    const data = response.data;

    if (!data.rates) throw new Error("API xatosi");

    const rate = data.rates[currencyCode];
    if (!rate) throw new Error("Kurs topilmadi");

    const uzsPerUnit = Math.round(1 / rate);
    return {
      uzsPerUnit,
      date: data.time_last_update_utc || new Date().toUTCString(),
    };
  } catch (error) {
    console.error(`Kurs olishda xato (${currencyCode}):`, error.message);
    return null;
  }
}

// Sanani o'zbek formatida chiqarish
function formatDate(dateStr) {
  try {
    return new Date(dateStr).toLocaleDateString("uz-UZ", {
      year: "numeric",
      month: "long",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return new Date().toLocaleDateString("uz-UZ");
  }
}

// ========== REPLY KLAVIATURALAR ==========

// Bosh sahifa — faqat "💱 Valyutalar" tugmasi
const mainKeyboard = {
  reply_markup: {
    keyboard: [
      [{ text: "💱 Valyutalar" }]
    ],
    resize_keyboard: true,
    persistent: true,
  },
};

// Valyutalar sahifasi — 4 valyuta + Orqaga
const currencyKeyboard = {
  reply_markup: {
    keyboard: [
      [{ text: "🇺🇸 Dollar" }, { text: "🇪🇺 Evro" }],
      [{ text: "🇷🇺 Rubl" },   { text: "🇦🇪 Dirham" }],
      [{ text: "⬅️ Orqaga" }],
    ],
    resize_keyboard: true,
    persistent: true,
  },
};

// ========== BOT HANDLERLAR ==========

// /start komandasi
bot.onText(/\/start/, (msg) => {
  const chatId    = msg.chat.id;
  const firstName = msg.from.first_name || "foydalanuvchi";

  bot.sendMessage(
    chatId,
    `👋 Salom, <b>${firstName}</b>!\n\n` +
    `Paneldagi tugmani bosish orqali o'zingizga kerakli ` +
    `valyutalarning bugungi kurslarini bilib olishingiz mumkin 👇`,
    { parse_mode: "HTML", ...mainKeyboard }
  );
});

// "💱 Valyutalar" tugmasi
bot.onText(/^💱 Valyutalar$/, (msg) => {
  bot.sendMessage(
    msg.chat.id,
    `💱 <b>Valyutalar</b>\n\nQaysi valyuta kursini ko'rmoqchisiz?`,
    { parse_mode: "HTML", ...currencyKeyboard }
  );
});

// Valyuta tugmalari bosilganda kursni chiqarish
bot.onText(/^(🇺🇸 Dollar|🇪🇺 Evro|🇷🇺 Rubl|🇦🇪 Dirham)$/, async (msg, match) => {
  const chatId   = msg.chat.id;
  const label    = match[1];
  const currency = CURRENCIES[label];

  if (!currency) return;

  // Yuklanmoqda xabari
  const loadingMsg = await bot.sendMessage(chatId, "⏳ Kurs yuklanmoqda...");

  const result = await getExchangeRate(currency.code);

  if (!result) {
    return bot.editMessageText(
      "❌ Kursni olishda xatolik yuz berdi. Keyinroq urinib ko'ring.",
      { chat_id: chatId, message_id: loadingMsg.message_id }
    );
  }

  const text =
    `${currency.flag} <b>${label}</b>\n\n` +
    `📊 <b>Bugungi kurs:</b>\n` +
    `━━━━━━━━━━━━━━━━━\n` +
    `1 ${currency.code} = <b>${result.uzsPerUnit.toLocaleString()} UZS</b>\n` +
    `━━━━━━━━━━━━━━━━━\n` +
    `🕐 <i>${formatDate(result.date)}</i>`;

  bot.editMessageText(text, {
    chat_id: chatId,
    message_id: loadingMsg.message_id,
    parse_mode: "HTML",
  });
});

// "⬅️ Orqaga" — bosh sahifaga qaytish
bot.onText(/^⬅️ Orqaga$/, (msg) => {
  bot.sendMessage(
    msg.chat.id,
    `🏠 <b>Bosh sahifa</b>\n\nPaneldagi tugmani bosing 👇`,
    { parse_mode: "HTML", ...mainKeyboard }
  );
});

// Noto'g'ri xabar kelsa
bot.on("message", (msg) => {
  const knownCommands = [
    "/start",
    "💱 Valyutalar",
    "⬅️ Orqaga",
    "🇺🇸 Dollar",
    "🇪🇺 Evro",
    "🇷🇺 Rubl",
    "🇦🇪 Dirham",
  ];

  if (msg.text && !knownCommands.includes(msg.text)) {
    bot.sendMessage(
      msg.chat.id,
      "❓ Tushunmadim. Iltimos, pastdagi tugmalardan foydalaning.",
      mainKeyboard
    );
  }
});

// Xatolarni ushlash
bot.on("polling_error", (err) => {
  console.error("Polling xatosi:", err.message);
});

console.log("✅ Bot ishga tushdi! (nodemon monitoring yoqilgan)");
