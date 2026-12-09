const crypto = require("node:crypto");
const ExcelJS = require("exceljs");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const OPINION_FORM_20261111 = require("./public/opinion-form-rollout");

loadEnvFile(path.join(__dirname, ".env"));

const PORT = Number(process.env.PORT || 3000);
const SHEET_ID = process.env.GOOGLE_SHEET_ID || "";
const BASE_RANGE = process.env.GOOGLE_BASE_RANGE || "Base_Dashboard!A:Y";
const SALES_RANGE = process.env.GOOGLE_SALES_RANGE || process.env.GOOGLE_LANCAMENTOS_RANGE || "Lancamento_Vendas!A:Y";
const OTHER_CHANNELS_RANGE = process.env.GOOGLE_OTHER_CHANNELS_RANGE || "'teste lancamento_vendas'!A:T";
const HISTORICAL_CHANNELS_RANGE = process.env.GOOGLE_HISTORICAL_CHANNELS_RANGE || "'Historico_Canais_AA'!A:Y";
const BI_SALES_RANGE = process.env.GOOGLE_BI_SALES_RANGE || "Lancamento_Vendas!A:S";
const BI_OTHER_CHANNELS_RANGE = process.env.GOOGLE_BI_OTHER_CHANNELS_RANGE || "'teste lancamento_vendas'!A:S";
const BI_HISTORICAL_CHANNELS_RANGE = process.env.GOOGLE_BI_HISTORICAL_CHANNELS_RANGE || "'Historico_Canais_AA'!A:S";
const BI_KPI_2025_RANGE = process.env.GOOGLE_BI_KPI_2025_RANGE || "'base kpi 2025'!A:X";
const BI_KPI_2026_RANGE = process.env.GOOGLE_BI_KPI_2026_RANGE || "'base kpi 2026'!A:Y";
const KPI_OCCUPANCY_RANGE = process.env.GOOGLE_KPI_OCCUPANCY_RANGE || "'KPI Ocupacao Diaria'!A:G";
const BI_KPI_CACHE_TTL_MS = Number(process.env.BI_KPI_CACHE_TTL_SECONDS || 300) * 1000;
const KPI_CAPTURED_AT_METADATA_KEY = "sueds.kpi.full.last_captured_at";
const METAS_RANGE = process.env.GOOGLE_METAS_RANGE || "Metas!A:H";
const JUNIPER_RANGE = process.env.GOOGLE_JUNIPER_RANGE || "Metas!O29:P33";
const CVC_RANGE = process.env.GOOGLE_CVC_RANGE || "Metas!R29:S33";
const CARTS_RANGE = process.env.GOOGLE_CARTS_RANGE || "'Recuperação de carrinhos'!A:U";
const ASKSUITE_RANGE = process.env.GOOGLE_ASKSUITE_RANGE || "Asksuite_Atendimentos!A:H";
const DESKHOTEL_ATTENDANTS_RANGE = process.env.GOOGLE_DESKHOTEL_ATTENDANTS_RANGE || "'Atendimentos Deskhotel'!A:I";
const ASKSUITE_MARKET_RANGE = process.env.GOOGLE_ASKSUITE_MARKET_RANGE || "Asksuite_Detalhado!A:L";
const OPERATIONAL_SHEET_ID = process.env.GOOGLE_OPERATIONAL_SHEET_ID || "";
const OPINIONS_RANGE = (process.env.GOOGLE_OPINIONS_RANGE || "Opinarios!A:AZ")
  .replace(/^((?:'Opinarios'|Opinarios)!A:)(?:AG|AK|AL)$/i, "$1AZ");
const OPINION_OMR_TOKEN = process.env.OPINION_OMR_TOKEN || "";
const OPINION_UPLOAD_TOKEN = process.env.OPINION_UPLOAD_TOKEN || "";
const OPINION_APPS_SCRIPT_UPLOAD_URL = process.env.OPINION_APPS_SCRIPT_UPLOAD_URL || "";
const OPINION_UPLOAD_MAX_BYTES = Math.min(Number(process.env.OPINION_UPLOAD_MAX_BYTES || 4000000), 4200000);
const OPINION_UPLOAD_SESSION_TTL_SECONDS = Math.min(Math.max(Number(process.env.OPINION_UPLOAD_SESSION_TTL_SECONDS || 43200), 900), 86400);
const OPINION_DEVICE_COOKIE = "sueds_opinion_device";
const OPINION_DEVICE_COOKIE_TTL_SECONDS = 365 * 24 * 60 * 60;
const OPINION_UPLOAD_FOLDERS = {
  "sueds-cabralia": process.env.GOOGLE_OPINIONS_CABRALIA_FOLDER_ID || "1gdXUPVxGVwMkBcGmBZEnWUr1htBfiqQB",
  "sueds-segundo-sol": process.env.GOOGLE_OPINIONS_SEGUNDO_SOL_FOLDER_ID || "1hyG0LVE4VDXo66OD8uFbF2GpA4t0GCX9",
  "sueds-plaza": process.env.GOOGLE_OPINIONS_PLAZA_FOLDER_ID || "16eaSsuRagT5ZYYVz34t5-Bzkvxf0UQZG",
  "sueds-premium": process.env.GOOGLE_OPINIONS_PREMIUM_FOLDER_ID || "1ZuTuwFPW9A20gC5QoVi1WMRrP7jJ_JSP",
  "sueds-trancoso": process.env.GOOGLE_OPINIONS_TRANCOSO_FOLDER_ID || "16ELXw9BvEK5_14p8u8KONbfI6dO0-Drv",
  "casas-sueds-arraial": process.env.GOOGLE_OPINIONS_CASAS_ARRAIAL_FOLDER_ID || "1wiz8oQppH3wduzqezvyg_ePsE6JxhVXD"
};
const CACHE_TTL_MS = Number(process.env.CACHE_TTL_SECONDS || 60) * 1000;
const TIME_ZONE = "America/Sao_Paulo";
const DATE_KEY_FORMATTER = new Intl.DateTimeFormat("en-CA", {
  timeZone: TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit"
});
const DEFAULT_SUPABASE_URL = "https://pjcmjytiovuukbkewxjj.supabase.co";
const SUPABASE_URL = DEFAULT_SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = String(process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
const CRON_SECRET = process.env.CRON_SECRET || "";
const GESTORES_ACCESS_TOKEN = process.env.GESTORES_ACCESS_TOKEN || "";
const OPERATIONAL_ACCESS_SECRET = process.env.OPERATIONAL_ACCESS_SECRET || GESTORES_ACCESS_TOKEN || OPINION_UPLOAD_TOKEN || "sueds-operational-local";
const OPERATIONAL_ACCESS_SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const SELLER_ACCESS_SECRET = process.env.SELLER_ACCESS_SECRET || OPERATIONAL_ACCESS_SECRET;
const SELLER_ACCESS_SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const SELLER_REMEMBER_SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const SELLER_ACCESS_USERS = {
  amanda: {
    displayName: "Amanda Melgaco",
    salt: "532db313cf2e931d3276fc35f40f1e36",
    hash: "a81952a496bd4eccf49bc3c88523af18454ecce3dcd9bba73c6c83d37f22d650"
  },
  aline: {
    displayName: "Aline Nunes",
    salt: "7c4ea4f683848771485b3362aa3a1005",
    hash: "0d9c313acfda5f8864ea3764db052ac6e6a450d4c71bc1192d0983f5a7b3c78c"
  },
  emanoel: {
    displayName: "Emanoel Cesar",
    salt: "f95b1ab67c6e80dbf2ff4f5c68d5c891",
    hash: "607af5dbcf5e9d121f84b5829e31964a9c487cedb3c558e9c12a7d020466baae"
  },
  julia: {
    displayName: "Julia Reche",
    salt: "e266165d65975a1aaefca8ecc7ed7b86",
    hash: "5b2e94d5e9f7b934f72bf9ceb4691eecb558bc3154e7b058fe8a210355f998b6"
  },
  tatiana: {
    displayName: "Tatiana Vieira",
    salt: "d2a968a5a4f45bc2003b20ad87bce951",
    hash: "5a6f0f493e4892f67884db8e7ec48d6dd60c56ad6271495186f571f40abed14d"
  }
};
const OPERATIONAL_PLAZA_USERS = {
  joctan: {
    displayName: "Joctan",
    salt: "b7a4185cf3fd8023439b6e2794a0df92",
    hash: "ded806dc70719d20556907b8164a9271766417906647b3e6f2c1fe6c55113ce3"
  },
  rafaela: {
    displayName: "Rafaela",
    salt: "7a85c637638ecd482d68b8c472952da5",
    hash: "6f49635a6c766f48876060da9d2ece8b994b6376a1f7eb83f56107fddb9f10a6"
  },
  bete: {
    displayName: "Bete",
    salt: "bf295ab7176ba55fcde08d630277a4e6",
    hash: "8d7ebd72ec3fafe205d2702bf50aebfb21dc2c8fb216e451acc83daec7d953de"
  },
  marcio: {
    displayName: "Marcio",
    salt: "011361dde9e6684ac0241c5b53e075ff",
    hash: "fc99bb641a522ffa06bc9343b654f5d3fee098095077181bd122b95cacaea377"
  }
};
const GA4_SITE_PROPERTY_ID = process.env.GOOGLE_ANALYTICS_SITE_PROPERTY_ID || process.env.GOOGLE_ANALYTICS_PROPERTY_ID || "";
const GA4_OMNIBEES_PROPERTY_ID = process.env.GOOGLE_ANALYTICS_OMNIBEES_PROPERTY_ID || "";
const GOOGLE_ADS_API_VERSION = process.env.GOOGLE_ADS_API_VERSION || "v24";
const GOOGLE_ADS_CUSTOMER_ID = (process.env.GOOGLE_ADS_CUSTOMER_ID || "").replace(/\D/g, "");
const GOOGLE_ADS_LOGIN_CUSTOMER_ID = (process.env.GOOGLE_ADS_LOGIN_CUSTOMER_ID || "").replace(/\D/g, "");
const GOOGLE_ADS_DEVELOPER_TOKEN = process.env.GOOGLE_ADS_DEVELOPER_TOKEN || "";
const GOOGLE_ADS_CLIENT_ID = process.env.GOOGLE_ADS_CLIENT_ID || "";
const GOOGLE_ADS_CLIENT_SECRET = process.env.GOOGLE_ADS_CLIENT_SECRET || "";
const GOOGLE_ADS_REFRESH_TOKEN = process.env.GOOGLE_ADS_REFRESH_TOKEN || "";
const META_ADS_API_VERSION = process.env.META_ADS_API_VERSION || "v23.0";
const META_ADS_ACCOUNT_ID = (process.env.META_ADS_ACCOUNT_ID || "").replace(/^act_/i, "").replace(/\D/g, "");
const META_ADS_ACCESS_TOKEN = process.env.META_ADS_ACCESS_TOKEN || "";
const META_ADS_CONVERSION_ACTIONS = (process.env.META_ADS_CONVERSION_ACTIONS || "purchase,omni_purchase,offsite_conversion.fb_pixel_purchase")
  .split(",")
  .map((action) => action.trim())
  .filter(Boolean);
const META_INSTAGRAM_API_VERSION = process.env.META_INSTAGRAM_API_VERSION || META_ADS_API_VERSION;
const META_INSTAGRAM_BUSINESS_ID = String(process.env.META_INSTAGRAM_BUSINESS_ID || "").replace(/\D/g, "");
const META_INSTAGRAM_ACCESS_TOKEN = process.env.META_INSTAGRAM_ACCESS_TOKEN || "";
const META_INSTAGRAM_ACCOUNT_IDS = (process.env.META_INSTAGRAM_ACCOUNT_IDS || "")
  .split(",")
  .map((value) => value.trim().replace(/\D/g, ""))
  .filter(Boolean);
const VETOR_TRADE_API_URL = (process.env.VETOR_TRADE_API_URL || "").replace(/\/$/, "");
const VETOR_TRADE_SHARED_TOKEN = process.env.VETOR_TRADE_SHARED_TOKEN || "";
const TV_MESSAGES_SHEET = process.env.GOOGLE_TV_MESSAGES_SHEET || "Mensagens_TV";
const TV_MESSAGES_HEADERS = ["Criado Em", "Mensagem", "Valida Ate", "Status"];

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon"
};

const tokenCache = new Map();
let dataCache = { expiresAt: 0, payload: null };
let biReportsDataCache = { expiresAt: 0, payload: null };
let biKpiReportsDataCache = { expiresAt: 0, payload: null };
let biKpiReportsLoadingPromise = null;
const biKpiReportsPayloadCache = new Map();
let analyticsCache = { expiresAt: 0, payload: null };
let operationalCache = { expiresAt: 0, payload: null };
let googleAdsCache = { expiresAt: 0, key: "", payload: null };
let metaAdsCache = { expiresAt: 0, key: "", payload: null };
let metaInstagramCache = { expiresAt: 0, key: "", payload: null };
let tvMessagesSheetReady = false;

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return;

  const lines = fs.readFileSync(filePath, "utf8").split(/\r?\n/);
  lines.forEach((line) => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) return;

    const equalsAt = trimmed.indexOf("=");
    if (equalsAt === -1) return;

    const key = trimmed.slice(0, equalsAt).trim();
    let value = trimmed.slice(equalsAt + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = value;
  });
}

function json(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store"
  });
  res.end(body);
}

function notFound(res) {
  json(res, 404, { error: "not_found" });
}

function forbidden(res) {
  json(res, 401, { error: "unauthorized" });
}

function getHeader(req, name) {
  const value = req.headers[name.toLowerCase()];
  return Array.isArray(value) ? value[0] : value || "";
}

function hasManagerAccess(req, url) {
  if (req.portalProfile?.roles?.includes("admin_geral") || req.portalProfile?.environments?.some((environment) => ["painel_gestores", "marketing_competitividade"].includes(environment))) return true;
  if (!GESTORES_ACCESS_TOKEN) return true;
  const provided = getHeader(req, "x-dashboard-token") || url.searchParams.get("access_token") || "";
  if (!provided) return false;
  const expectedBuffer = Buffer.from(GESTORES_ACCESS_TOKEN);
  const providedBuffer = Buffer.from(provided);
  return expectedBuffer.length === providedBuffer.length && crypto.timingSafeEqual(expectedBuffer, providedBuffer);
}

function normalizeAccessUsername(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
}

function safeEqualText(left, right) {
  const leftBuffer = Buffer.from(String(left || ""));
  const rightBuffer = Buffer.from(String(right || ""));
  return leftBuffer.length === rightBuffer.length && crypto.timingSafeEqual(leftBuffer, rightBuffer);
}

function authenticateOperationalUser(username, password) {
  const key = normalizeAccessUsername(username);
  const user = OPERATIONAL_PLAZA_USERS[key];
  if (!user || !password) return null;
  const hash = crypto.pbkdf2Sync(String(password), user.salt, 120000, 32, "sha256").toString("hex");
  if (!safeEqualText(hash, user.hash)) return null;
  return {
    role: "plaza",
    username: key,
    displayName: user.displayName,
    hotel: "sueds-plaza"
  };
}

function signOperationalSession(profile) {
  const payload = base64url(JSON.stringify({
    role: profile.role,
    username: profile.username,
    displayName: profile.displayName,
    hotel: profile.hotel,
    expiresAt: Date.now() + OPERATIONAL_ACCESS_SESSION_TTL_MS
  }));
  const signature = base64url(
    crypto.createHmac("sha256", OPERATIONAL_ACCESS_SECRET).update(payload).digest()
  );
  return `sueds-operacional.${payload}.${signature}`;
}

function parseOperationalSession(token) {
  const match = String(token || "").match(/^sueds-operacional\.([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)$/);
  if (!match) return null;
  const expectedSignature = base64url(
    crypto.createHmac("sha256", OPERATIONAL_ACCESS_SECRET).update(match[1]).digest()
  );
  if (!safeEqualText(expectedSignature, match[2])) return null;

  try {
    const encoded = match[1].replace(/-/g, "+").replace(/_/g, "/");
    const payload = JSON.parse(Buffer.from(encoded, "base64").toString("utf8"));
    if (payload.role !== "plaza" || payload.hotel !== "sueds-plaza") return null;
    if (!Number.isFinite(Number(payload.expiresAt)) || Number(payload.expiresAt) <= Date.now()) return null;
    if (!OPERATIONAL_PLAZA_USERS[normalizeAccessUsername(payload.username)]) return null;
    return payload;
  } catch {
    return null;
  }
}

function operationalAccessProfile(req, url, requireAuthentication = false) {
  if (req.portalProfile?.roles?.includes("admin_geral") || req.portalProfile?.environments?.includes("opinarios_rede")) {
    return { role: "manager", username: "gestor", displayName: req.portalProfile.name || "Gestor", hotel: "*", hotels: ["*"] };
  }
  if (req.portalProfile?.environments?.includes("opinarios_hotel")) {
    const hotelCodes = (req.portalProfile.hotels || []).map((hotel) => hotel.code);
    const hotelSlugs = hotelCodes.map((code) => ({
      PLAZA: "sueds-plaza",
      CABRALIA: "sueds-cabralia",
      SEGUNDO_SOL: "sueds-segundo-sol",
      PREMIUM: "sueds-premium",
      TRANCOSO: "sueds-trancoso",
      CASAS: "casas-sueds-arraial"
    })[code]).filter(Boolean);
    if (hotelSlugs.length) {
      return { role: "leader", username: normalizeAccessUsername(req.portalProfile.email), displayName: req.portalProfile.name, hotel: hotelSlugs[0], hotels: hotelSlugs };
    }
  }
  const provided = getHeader(req, "x-dashboard-token");
  if (requireAuthentication && GESTORES_ACCESS_TOKEN && safeEqualText(provided, GESTORES_ACCESS_TOKEN)) {
    return { role: "manager", username: "gestor", displayName: "Gestor", hotel: "*" };
  }
  if (requireAuthentication) return parseOperationalSession(provided);
  if (hasManagerAccess(req, url)) {
    return { role: "manager", username: "gestor", displayName: "Gestor", hotel: "*" };
  }
  return parseOperationalSession(provided || url.searchParams.get("access_token"));
}

function authenticateSellerUser(username, password) {
  const key = normalizeAccessUsername(username);
  const user = SELLER_ACCESS_USERS[key];
  if (!user || !password) return null;
  const hash = crypto.pbkdf2Sync(String(password), user.salt, 120000, 32, "sha256").toString("hex");
  if (!safeEqualText(hash, user.hash)) return null;
  return {
    role: "seller",
    username: key,
    displayName: user.displayName
  };
}

function portalSellerAccessProfile(profile = {}) {
  const profileName = String(profile.name || "").trim();
  if ((profile.roles || []).includes("gestor_unidade")) {
    return {
      role: "leader",
      username: normalizeAccessUsername(profile.email),
      displayName: profileName || "Líder"
    };
  }
  const nameKey = comparableKey(profileName);
  const emailLocalPart = normalizeAccessUsername(profile.email).split("@")[0];
  const emailTokens = emailLocalPart.split(/[^a-z0-9]+/).filter(Boolean);
  const matches = Object.entries(SELLER_ACCESS_USERS).filter(([username, seller]) => {
    const sellerNameKey = comparableKey(seller.displayName);
    const sellerFirstName = sellerNameKey.split(/\s+/)[0];
    return nameKey === sellerNameKey
      || nameKey === sellerFirstName
      || nameKey.startsWith(`${sellerNameKey} `)
      || emailLocalPart === username
      || emailTokens.includes(username);
  });

  if (matches.length === 1) {
    const [username, seller] = matches[0];
    return { role: "seller", username, displayName: seller.displayName };
  }

  return {
    role: "seller",
    username: normalizeAccessUsername(profile.email),
    displayName: profileName || "Vendedor"
  };
}

function signSellerSession(profile, remember = false) {
  const expiresAt = Date.now() + (remember ? SELLER_REMEMBER_SESSION_TTL_MS : SELLER_ACCESS_SESSION_TTL_MS);
  const payload = base64url(JSON.stringify({
    role: profile.role,
    username: profile.username,
    displayName: profile.displayName,
    expiresAt
  }));
  const signature = base64url(
    crypto.createHmac("sha256", SELLER_ACCESS_SECRET).update(payload).digest()
  );
  return `sueds-vendedores.${payload}.${signature}`;
}

function parseSellerSession(token) {
  const match = String(token || "").match(/^sueds-vendedores\.([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)$/);
  if (!match) return null;
  const expectedSignature = base64url(
    crypto.createHmac("sha256", SELLER_ACCESS_SECRET).update(match[1]).digest()
  );
  if (!safeEqualText(expectedSignature, match[2])) return null;

  try {
    const encoded = match[1].replace(/-/g, "+").replace(/_/g, "/");
    const payload = JSON.parse(Buffer.from(encoded, "base64").toString("utf8"));
    if (!Number.isFinite(Number(payload.expiresAt)) || Number(payload.expiresAt) <= Date.now()) return null;
    if (payload.role === "manager") {
      return {
        role: "manager",
        username: "gestor",
        displayName: "Gestor",
        expiresAt: Number(payload.expiresAt)
      };
    }
    const username = normalizeAccessUsername(payload.username);
    if (payload.role !== "seller" || !SELLER_ACCESS_USERS[username]) return null;
    return {
      role: "seller",
      username,
      displayName: SELLER_ACCESS_USERS[username].displayName,
      expiresAt: Number(payload.expiresAt)
    };
  } catch {
    return null;
  }
}

function sellerAccessProfile(req, url) {
  if (req.portalProfile?.roles?.includes("admin_geral")) {
    return { role: "manager", username: "gestor", displayName: req.portalProfile.name || "Gestor" };
  }
  if (url.searchParams.get("action") === "export-tickets" && req.portalProfile?.environments?.includes("mesas_vip_reveillon")) {
    return { role: "vip_export", username: normalizeAccessUsername(req.portalProfile.email), displayName: req.portalProfile.name || "Mesas VIP" };
  }
  if (req.portalProfile?.environments?.includes("ranking_vendedores")) {
    return portalSellerAccessProfile(req.portalProfile);
  }
  if (GESTORES_ACCESS_TOKEN && hasManagerAccess(req, url)) {
    return { role: "manager", username: "gestor", displayName: "Gestor" };
  }
  const provided = getHeader(req, "x-dashboard-token") || url.searchParams.get("access_token") || "";
  return parseSellerSession(provided);
}

function base64url(value) {
  return Buffer.from(value)
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

function getServiceAccount() {
  if (process.env.GOOGLE_SERVICE_ACCOUNT_JSON) {
    return JSON.parse(process.env.GOOGLE_SERVICE_ACCOUNT_JSON);
  }

  if (process.env.GOOGLE_APPLICATION_CREDENTIALS) {
    const file = fs.readFileSync(process.env.GOOGLE_APPLICATION_CREDENTIALS, "utf8");
    return JSON.parse(file);
  }

  const clientEmail = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL;
  const privateKey = (process.env.GOOGLE_PRIVATE_KEY || "").replace(/\\n/g, "\n");

  if (!clientEmail || !privateKey) return null;
  return { client_email: clientEmail, private_key: privateKey };
}

async function getAccessToken(scope = "https://www.googleapis.com/auth/spreadsheets.readonly") {
  const cached = tokenCache.get(scope);
  if (cached?.accessToken && Date.now() < cached.expiresAt - 30000) {
    return cached.accessToken;
  }

  const account = getServiceAccount();
  if (!account) {
    throw new Error("Google credentials are not configured");
  }

  const now = Math.floor(Date.now() / 1000);
  const header = { alg: "RS256", typ: "JWT" };
  const claim = {
    iss: account.client_email,
    scope,
    aud: "https://oauth2.googleapis.com/token",
    exp: now + 3600,
    iat: now
  };

  const unsigned = `${base64url(JSON.stringify(header))}.${base64url(JSON.stringify(claim))}`;
  const signature = crypto
    .createSign("RSA-SHA256")
    .update(unsigned)
    .sign(account.private_key, "base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");

  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: `${unsigned}.${signature}`
    })
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Google token request failed: ${response.status} ${text}`);
  }

  const payload = await response.json();
  tokenCache.set(scope, {
    accessToken: payload.access_token,
    expiresAt: Date.now() + Number(payload.expires_in || 3600) * 1000
  });
  return payload.access_token;
}

async function getSheetValues(range, sheetId = SHEET_ID) {
  const token = await getAccessToken("https://www.googleapis.com/auth/spreadsheets.readonly");
  const url = new URL(`https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values/${encodeURIComponent(range)}`);
  url.searchParams.set("majorDimension", "ROWS");
  url.searchParams.set("valueRenderOption", "UNFORMATTED_VALUE");
  url.searchParams.set("dateTimeRenderOption", "FORMATTED_STRING");

  const response = await fetch(url, {
    headers: { authorization: `Bearer ${token}` }
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Google Sheets request failed: ${response.status} ${text}`);
  }

  const payload = await response.json();
  return payload.values || [];
}

async function getSheetValueRanges(ranges, sheetId = SHEET_ID) {
  const token = await getAccessToken("https://www.googleapis.com/auth/spreadsheets.readonly");
  const url = new URL(`https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values:batchGet`);
  ranges.forEach((range) => url.searchParams.append("ranges", range));
  url.searchParams.set("majorDimension", "ROWS");
  url.searchParams.set("valueRenderOption", "UNFORMATTED_VALUE");
  url.searchParams.set("dateTimeRenderOption", "FORMATTED_STRING");

  const response = await fetch(url, {
    headers: { authorization: `Bearer ${token}` }
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Google Sheets batch request failed: ${response.status} ${text}`);
  }

  const payload = await response.json();
  return (payload.valueRanges || []).map((item) => item.values || []);
}

function sheetRange(range) {
  return encodeURIComponent(range);
}

async function sheetsRequest(pathname, options = {}, scope = "https://www.googleapis.com/auth/spreadsheets") {
  if (!SHEET_ID) throw new Error("GOOGLE_SHEET_ID nao configurado");
  return sheetsRequestForSpreadsheet(SHEET_ID, pathname, options, scope);
}

async function sheetsRequestForSpreadsheet(sheetId, pathname, options = {}, scope = "https://www.googleapis.com/auth/spreadsheets") {
  if (!sheetId) throw new Error("GOOGLE_SHEET_ID nao configurado");
  const token = await getAccessToken(scope);
  const response = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${sheetId}${pathname}`, {
    ...options,
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
      ...(options.headers || {})
    }
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Google Sheets request failed: ${response.status} ${text}`);
  }

  if (response.status === 204) return null;
  return response.json();
}

function kpiCapturedAt(metadata = []) {
  const value = metadata.find((item) => item?.metadataKey === KPI_CAPTURED_AT_METADATA_KEY)?.metadataValue || "";
  const timestamp = Date.parse(value);
  return Number.isNaN(timestamp) ? "" : new Date(timestamp).toISOString();
}

async function loadKpiCapturedAt() {
  const payload = await sheetsRequestForSpreadsheet(
    SHEET_ID,
    "?fields=developerMetadata(metadataKey,metadataValue)",
    {},
    "https://www.googleapis.com/auth/spreadsheets.readonly"
  );
  return kpiCapturedAt(payload.developerMetadata || []);
}

function todayIsoSaoPaulo() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(new Date());
}

function nowLabelSaoPaulo() {
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: TIME_ZONE,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  }).format(new Date());
}

function normalizeIsoDate(value) {
  const text = String(value || "").trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text;
  const match = text.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (match) return `${match[3]}-${match[2]}-${match[1]}`;
  return "";
}

function formatIsoDateBr(value) {
  const iso = normalizeIsoDate(value);
  if (!iso) return "";
  const [year, month, day] = iso.split("-");
  return `${day}/${month}/${year}`;
}

function isMissingSheetError(error) {
  return /Unable to parse range|not found|Cannot find/i.test(String(error?.message || ""));
}

function tvMessageErrorMessage(error) {
  const message = String(error?.message || error || "");
  if (/protected cell|protected range|protected object/i.test(message)) {
    return "A aba de mensagens possui uma protecao que impede a gravacao. Libere a edicao das novas linhas para a service account e tente novamente.";
  }
  if (/403|PERMISSION_DENIED|insufficient|The caller does not have permission/i.test(message)) {
    return "Sem permissao para gravar na planilha. Compartilhe a planilha com a service account como Editor e tente novamente.";
  }
  if (isMissingSheetError(error)) {
    return `A aba ${TV_MESSAGES_SHEET} nao foi encontrada e nao foi possivel criar automaticamente. Crie a aba ou libere permissao de editor para a service account.`;
  }
  if (/invalid|invalido|vazia|Payload/i.test(message)) return message;
  return message || "Falha interna ao publicar mensagem.";
}

async function ensureTvMessagesSheet() {
  if (tvMessagesSheetReady) return;

  const workbook = await sheetsRequest("?fields=sheets.properties.title", {}, "https://www.googleapis.com/auth/spreadsheets.readonly");
  const exists = (workbook.sheets || []).some((sheet) => sheet.properties?.title === TV_MESSAGES_SHEET);

  if (exists) {
    tvMessagesSheetReady = true;
    return;
  }

  await sheetsRequest(":batchUpdate", {
    method: "POST",
    body: JSON.stringify({
      requests: [{ addSheet: { properties: { title: TV_MESSAGES_SHEET } } }]
    })
  });

  await sheetsRequest(`/values/${sheetRange(`${TV_MESSAGES_SHEET}!A1:D1`)}?valueInputOption=RAW`, {
    method: "PUT",
    body: JSON.stringify({ values: [TV_MESSAGES_HEADERS] })
  });

  tvMessagesSheetReady = true;
}

async function readTvMessages(includeExpired = false) {
  let rows = [];
  try {
    rows = await getSheetValues(`${TV_MESSAGES_SHEET}!A2:D`, SHEET_ID);
  } catch (error) {
    if (isMissingSheetError(error)) return [];
    throw error;
  }

  const today = todayIsoSaoPaulo();
  return rows
    .map((row, index) => {
      const message = String(row[1] || "").trim();
      const expiresAt = normalizeIsoDate(row[2]);
      const status = String(row[3] || "Ativa").trim() || "Ativa";
      const active = Boolean(message) && status.toLowerCase() !== "inativa" && (!expiresAt || expiresAt >= today);
      return {
        id: index + 2,
        createdAt: row[0] || "",
        message,
        expiresAt,
        expiresAtLabel: formatIsoDateBr(expiresAt),
        status,
        active
      };
    })
    .filter((item) => item.message && (includeExpired || item.active));
}

async function appendTvMessage(message, expiresAt) {
  const cleanMessage = String(message || "").replace(/\s+/g, " ").trim();
  if (!cleanMessage) throw new Error("Mensagem vazia");
  if (cleanMessage.length > 180) throw new Error("Mensagem deve ter ate 180 caracteres");

  await ensureTvMessagesSheet();
  await sheetsRequest(`/values/${sheetRange(`${TV_MESSAGES_SHEET}!A:D`)}:append?valueInputOption=RAW&insertDataOption=OVERWRITE`, {
    method: "POST",
    body: JSON.stringify({
      values: [[nowLabelSaoPaulo(), cleanMessage, normalizeIsoDate(expiresAt), "Ativa"]]
    })
  });

  return readTvMessages(true);
}

function readJsonBody(req, maxBytes = 20000) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > maxBytes) {
        reject(new Error("Payload muito grande"));
        req.destroy();
      }
    });
    req.on("end", () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch (error) {
        reject(new Error("JSON invalido"));
      }
    });
    req.on("error", reject);
  });
}

function readBinaryBody(req, maxBytes = OPINION_UPLOAD_MAX_BYTES) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    let settled = false;

    req.on("data", (chunk) => {
      if (settled) return;
      size += chunk.length;
      if (size > maxBytes) {
        settled = true;
        reject(new Error("A foto ultrapassa o limite de 4 MB apos a preparacao."));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      if (settled) return;
      settled = true;
      resolve(Buffer.concat(chunks));
    });
    req.on("error", (error) => {
      if (settled) return;
      settled = true;
      reject(error);
    });
  });
}

async function getFirstAvailableSheetValues(ranges, sheetId = SHEET_ID) {
  let lastError = null;
  for (const range of ranges.filter(Boolean)) {
    try {
      const rows = await getSheetValues(range, sheetId);
      if (rows.length) return rows;
    } catch (error) {
      lastError = error;
    }
  }
  if (lastError) throw lastError;
  return [];
}

async function googleAnalyticsRequest(propertyId, method, body) {
  if (!propertyId) throw new Error("Google Analytics property ID is not configured");

  const token = await getAccessToken("https://www.googleapis.com/auth/analytics.readonly");
  const response = await fetch(`https://analyticsdata.googleapis.com/v1beta/properties/${propertyId}:${method}`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json"
    },
    body: JSON.stringify(body)
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Google Analytics request failed: ${response.status} ${text}`);
  }

  return response.json();
}

function metricValue(row, index = 0) {
  const value = row?.metricValues?.[index]?.value || "0";
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
}

function dimensionValue(row, index = 0) {
  return String(row?.dimensionValues?.[index]?.value || "").trim();
}

async function getRealtimeActiveUsers(propertyId, startMinutesAgo, endMinutesAgo = 0) {
  const payload = await googleAnalyticsRequest(propertyId, "runRealtimeReport", {
    metrics: [{ name: "activeUsers" }],
    minuteRanges: [{ startMinutesAgo, endMinutesAgo }]
  });
  return metricValue(payload.rows?.[0]);
}

async function getRealtimeTopDimension(propertyId, dimensionNames, limit = 4) {
  let lastError = null;
  for (const dimensionName of dimensionNames) {
    try {
      const payload = await googleAnalyticsRequest(propertyId, "runRealtimeReport", {
        dimensions: [{ name: dimensionName }],
        metrics: [{ name: "activeUsers" }],
        limit: String(limit),
        orderBys: [{ metric: { metricName: "activeUsers" }, desc: true }]
      });
      return (payload.rows || [])
        .map((row) => ({ label: dimensionValue(row), activeUsers: metricValue(row) }))
        .filter((row) => row.label)
        .slice(0, limit);
    } catch (error) {
      lastError = error;
    }
  }
  if (lastError) throw lastError;
  return [];
}

function shiftDateYear(value, deltaYears) {
  const [year, month, day] = String(value).split("-").map(Number);
  if (!year || !month || !day) return value;
  const targetYear = year + deltaYears;
  const maxDay = new Date(targetYear, month, 0).getDate();
  return `${targetYear}-${String(month).padStart(2, "0")}-${String(Math.min(day, maxDay)).padStart(2, "0")}`;
}

async function getAnalyticsSummaryForRange(propertyId, startDate, endDate) {
  const payload = await googleAnalyticsRequest(propertyId, "runReport", {
    dateRanges: [{ startDate, endDate }],
    metrics: [
      { name: "totalUsers" },
      { name: "activeUsers" },
      { name: "sessions" },
      { name: "screenPageViews" }
    ]
  });
  const row = payload.rows?.[0];
  return {
    startDate,
    endDate,
    totalUsers: metricValue(row, 0),
    activeUsers: metricValue(row, 1),
    sessions: metricValue(row, 2),
    pageViews: metricValue(row, 3)
  };
}

async function getAnalyticsMonthSummary(propertyId, period = {}) {
  const today = period.date || todayKey();
  const month = period.month || today.slice(0, 7);
  const startDate = `${month}-01`;
  const endDate = today.slice(0, 7) === month ? today : `${month}-${String(daysInMonth(month)).padStart(2, "0")}`;
  const previousStartDate = shiftDateYear(startDate, -1);
  const previousEndDate = shiftDateYear(endDate, -1);
  const [current, previousYear] = await Promise.all([
    getAnalyticsSummaryForRange(propertyId, startDate, endDate),
    getAnalyticsSummaryForRange(propertyId, previousStartDate, previousEndDate)
  ]);
  return { ...current, previousYear };
}

async function getAnalyticsTopDimension(propertyId, method, dimensionNames, period = {}, limit = 5) {
  const today = period.date || todayKey();
  const month = period.month || today.slice(0, 7);
  const startDate = `${month}-01`;
  const endDate = today.slice(0, 7) === month ? today : `${month}-${String(daysInMonth(month)).padStart(2, "0")}`;
  let lastError = null;

  for (const dimensionName of dimensionNames) {
    try {
      const payload = await googleAnalyticsRequest(propertyId, method, {
        dateRanges: [{ startDate, endDate }],
        dimensions: [{ name: dimensionName }],
        metrics: [{ name: "activeUsers" }],
        limit: String(limit),
        orderBys: [{ metric: { metricName: "activeUsers" }, desc: true }]
      });
      return (payload.rows || [])
        .map((row) => ({ label: dimensionValue(row), activeUsers: metricValue(row) }))
        .filter((row) => row.label)
        .slice(0, limit);
    } catch (error) {
      lastError = error;
    }
  }

  if (lastError) throw lastError;
  return [];
}

async function getAnalyticsTodayTopDimension(propertyId, dimensionNames, period = {}, limit = 5) {
  const today = period.date || todayKey();
  let lastError = null;

  for (const dimensionName of dimensionNames) {
    try {
      const payload = await googleAnalyticsRequest(propertyId, "runReport", {
        dateRanges: [{ startDate: today, endDate: today }],
        dimensions: [{ name: dimensionName }],
        metrics: [{ name: "activeUsers" }],
        limit: String(limit),
        orderBys: [{ metric: { metricName: "activeUsers" }, desc: true }]
      });
      return (payload.rows || [])
        .map((row) => ({ label: dimensionValue(row), activeUsers: metricValue(row) }))
        .filter((row) => row.label)
        .slice(0, limit);
    } catch (error) {
      lastError = error;
    }
  }

  if (lastError) throw lastError;
  return [];
}

function emptyAnalyticsProperty(label, propertyId = "") {
  return {
    label,
    propertyId,
    configured: false,
    realtime: { activeUsers30m: 0, activeUsers5m: 0, topPages: [], topSources: [] },
    today: { topSources: [] },
    month: { activeUsers: 0, sessions: 0, pageViews: 0, topPages: [], topSources: [] }
  };
}

async function loadAnalyticsPropertyMetrics(propertyId, label, period = {}) {
  if (!propertyId || !getServiceAccount()) {
    return emptyAnalyticsProperty(label, propertyId);
  }

  try {
    const [
      activeUsers30m,
      activeUsers5m,
      realtimeTopPages,
      realtimeTopSources,
      monthSummary,
      monthTopPages,
      monthTopSources,
      todayTopSources
    ] = await Promise.all([
      getRealtimeActiveUsers(propertyId, 29),
      getRealtimeActiveUsers(propertyId, 4),
      getRealtimeTopDimension(propertyId, ["unifiedPageScreen", "pageTitle", "unifiedScreenName"], 4),
      getRealtimeTopDimension(propertyId, ["sourceMedium", "firstUserSourceMedium", "source", "medium"], 5).catch(() => []),
      getAnalyticsMonthSummary(propertyId, period),
      getAnalyticsTopDimension(propertyId, "runReport", ["pageTitle", "unifiedPageScreen"], period, 5),
      getAnalyticsTopDimension(propertyId, "runReport", ["sessionSourceMedium", "firstUserSourceMedium"], period, 5),
      getAnalyticsTodayTopDimension(propertyId, ["sessionSourceMedium", "firstUserSourceMedium"], period, 5).catch(() => [])
    ]);

    return {
      label,
      propertyId,
      configured: true,
      realtime: {
        activeUsers30m,
        activeUsers5m,
        topPages: realtimeTopPages,
        topSources: realtimeTopSources
      },
      today: {
        topSources: todayTopSources.length ? todayTopSources : realtimeTopSources
      },
      month: {
        ...monthSummary,
        topPages: monthTopPages,
        topSources: monthTopSources
      }
    };
  } catch (error) {
    return {
      ...emptyAnalyticsProperty(label, propertyId),
      configured: true,
      error: error.message
    };
  }
}

async function loadAnalyticsMetrics(period = {}) {
  const cacheKey = JSON.stringify({
    siteProperty: GA4_SITE_PROPERTY_ID,
    omnibeesProperty: GA4_OMNIBEES_PROPERTY_ID,
    date: period.date || "",
    month: period.month || ""
  });

  if (analyticsCache.payload?.cacheKey === cacheKey && Date.now() < analyticsCache.expiresAt) {
    return analyticsCache.payload.data;
  }

  const [site, omnibees] = await Promise.all([
    loadAnalyticsPropertyMetrics(GA4_SITE_PROPERTY_ID, "Site institucional", period),
    loadAnalyticsPropertyMetrics(GA4_OMNIBEES_PROPERTY_ID, "Motor Omnibees", period)
  ]);

  const data = {
    configured: Boolean(site.configured || omnibees.configured),
    site,
    omnibees,
    realtime: site.realtime,
    month: site.month
  };
  analyticsCache = { payload: { cacheKey, data }, expiresAt: Date.now() + CACHE_TTL_MS };
  return data;
}

function googleAdsConfigured() {
  return Boolean(
    GOOGLE_ADS_CUSTOMER_ID &&
    GOOGLE_ADS_DEVELOPER_TOKEN &&
    GOOGLE_ADS_CLIENT_ID &&
    GOOGLE_ADS_CLIENT_SECRET &&
    GOOGLE_ADS_REFRESH_TOKEN
  );
}

async function getGoogleAdsOAuthAccessToken() {
  const cacheKey = "google_ads_oauth";
  const cached = tokenCache.get(cacheKey);
  if (cached?.accessToken && Date.now() < cached.expiresAt - 30000) {
    return cached.accessToken;
  }

  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: GOOGLE_ADS_CLIENT_ID,
      client_secret: GOOGLE_ADS_CLIENT_SECRET,
      refresh_token: GOOGLE_ADS_REFRESH_TOKEN,
      grant_type: "refresh_token"
    })
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(`Google Ads OAuth failed: ${response.status} ${JSON.stringify(payload)}`);
  }

  tokenCache.set(cacheKey, {
    accessToken: payload.access_token,
    expiresAt: Date.now() + Number(payload.expires_in || 3600) * 1000
  });
  return payload.access_token;
}

async function googleAdsSearchStream(query) {
  const accessToken = await getGoogleAdsOAuthAccessToken();
  const customerId = GOOGLE_ADS_CUSTOMER_ID;
  const endpoint = `https://googleads.googleapis.com/${GOOGLE_ADS_API_VERSION}/customers/${customerId}/googleAds:searchStream`;
  const request = async (loginCustomerId = GOOGLE_ADS_LOGIN_CUSTOMER_ID) => {
    const headers = {
      authorization: `Bearer ${accessToken}`,
      "developer-token": GOOGLE_ADS_DEVELOPER_TOKEN,
      "content-type": "application/json"
    };
    if (loginCustomerId) headers["login-customer-id"] = loginCustomerId;
    return fetch(endpoint, {
      method: "POST",
      headers,
      body: JSON.stringify({ query })
    });
  };

  let response = await request();
  let payload = await response.json().catch(() => ({}));
  if (!response.ok && GOOGLE_ADS_LOGIN_CUSTOMER_ID && googleAdsPermissionDenied(payload)) {
    response = await request("");
    payload = await response.json().catch(() => ({}));
  }

  if (!response.ok) {
    throw new Error(`Google Ads request failed: ${response.status} ${JSON.stringify(payload)}`);
  }

  return Array.isArray(payload) ? payload.flatMap((chunk) => chunk.results || []) : [];
}

function googleAdsPermissionDenied(payload) {
  const text = JSON.stringify(payload || {});
  return /USER_PERMISSION_DENIED|PERMISSION_DENIED/i.test(text);
}

function googleAdsMetricNumber(value) {
  const number = Number(value || 0);
  return Number.isFinite(number) ? number : 0;
}

async function googleAdsGeoTargetNames(resourceNames) {
  const ids = [...new Set((resourceNames || [])
    .map((name) => String(name || "").match(/(\d+)$/)?.[1])
    .filter(Boolean))];
  if (!ids.length) return new Map();

  try {
    const query = `
      SELECT
        geo_target_constant.id,
        geo_target_constant.name,
        geo_target_constant.country_code,
        geo_target_constant.target_type
      FROM geo_target_constant
      WHERE geo_target_constant.id IN (${ids.join(", ")})
    `;
    const rows = await googleAdsSearchStream(query);
    return new Map(rows.map((row) => [
      String(row.geoTargetConstant?.resourceName || `geoTargetConstants/${row.geoTargetConstant?.id || ""}`),
      {
        name: String(row.geoTargetConstant?.name || ""),
        countryCode: String(row.geoTargetConstant?.countryCode || ""),
        targetType: String(row.geoTargetConstant?.targetType || "")
      }
    ]));
  } catch (error) {
    return new Map();
  }
}

async function loadGoogleAdsBillingBalance() {
  try {
    const query = `
      SELECT
        customer.currency_code,
        account_budget.id,
        account_budget.name,
        account_budget.status,
        account_budget.adjusted_spending_limit_micros,
        account_budget.adjusted_spending_limit_type,
        account_budget.amount_served_micros,
        account_budget.approved_start_date_time,
        account_budget.proposed_start_date_time,
        account_budget.approved_end_date_time,
        account_budget.approved_end_time_type
      FROM account_budget
      WHERE account_budget.status = 'APPROVED'
      ORDER BY account_budget.approved_start_date_time DESC
    `;
    const rows = await googleAdsSearchStream(query);
    const now = Date.now();
    const row = rows.find((item) => {
      const budget = item.accountBudget || {};
      const startText = String(budget.approvedStartDateTime || budget.proposedStartDateTime || "").replace(" ", "T");
      const endText = String(budget.approvedEndDateTime || "").replace(" ", "T");
      const startTime = startText ? Date.parse(startText) : Number.NEGATIVE_INFINITY;
      const endTime = endText ? Date.parse(endText) : Number.POSITIVE_INFINITY;
      const forever = String(budget.approvedEndTimeType || "").toUpperCase() === "FOREVER";
      return (Number.isNaN(startTime) || startTime <= now) && (forever || Number.isNaN(endTime) || endTime >= now);
    });
    if (!row) {
      return { available: false, value: null, label: "Saldo não disponível", currency: "BRL" };
    }

    const budget = row.accountBudget || {};
    const currency = String(row.customer?.currencyCode || "BRL");
    const isInfinite = String(budget.adjustedSpendingLimitType || "").toUpperCase() === "INFINITE";
    const limitMicros = googleAdsMetricNumber(budget.adjustedSpendingLimitMicros);
    const servedMicros = googleAdsMetricNumber(budget.amountServedMicros);
    if (isInfinite || !limitMicros) {
      return {
        available: false,
        value: null,
        label: isInfinite ? "Limite sem valor definido" : "Saldo não disponível",
        currency,
        budgetName: String(budget.name || "")
      };
    }

    return {
      available: true,
      value: marketRound(Math.max(0, limitMicros - servedMicros) / 1000000, 2),
      label: "Saldo do orçamento",
      currency,
      limit: marketRound(limitMicros / 1000000, 2),
      amountServed: marketRound(servedMicros / 1000000, 2),
      budgetName: String(budget.name || "")
    };
  } catch (error) {
    return { available: false, value: null, label: "Saldo não disponível", currency: "BRL", error: error.message };
  }
}

async function loadGoogleAdsMetrics(period = {}) {
  const dateRange = period.startDate && period.endDate
    ? { month: period.month || "custom", startDate: period.startDate, endDate: period.endDate }
    : marketDateRangeForMonth(period.month);
  const { month, startDate, endDate } = dateRange;
  const cacheKey = JSON.stringify({ month, startDate, endDate, customerId: GOOGLE_ADS_CUSTOMER_ID, version: GOOGLE_ADS_API_VERSION });
  if (googleAdsCache.key === cacheKey && googleAdsCache.payload && Date.now() < googleAdsCache.expiresAt) {
    return googleAdsCache.payload;
  }

  if (!googleAdsConfigured()) {
    return {
      configured: false,
      source: "demo",
      campaigns: [],
      keywords: [],
      geoCities: [],
      summary: { spend: 0, clicks: 0, impressions: 0, conversions: 0, conversionValue: 0 }
    };
  }

  try {
    const campaignQuery = `
      SELECT
        campaign.id,
        campaign.name,
        metrics.impressions,
        metrics.clicks,
        metrics.cost_micros,
        metrics.conversions,
        metrics.conversions_value
      FROM campaign
      WHERE segments.date BETWEEN '${startDate}' AND '${endDate}'
        AND campaign.status != 'REMOVED'
      ORDER BY metrics.cost_micros DESC
    `;
    const accountSummaryQuery = `
      SELECT
        metrics.impressions,
        metrics.clicks,
        metrics.cost_micros,
        metrics.conversions,
        metrics.conversions_value
      FROM customer
      WHERE segments.date BETWEEN '${startDate}' AND '${endDate}'
    `;
    const keywordQuery = `
      SELECT
        campaign.id,
        campaign.name,
        ad_group.name,
        ad_group_criterion.keyword.text,
        metrics.impressions,
        metrics.clicks,
        metrics.cost_micros,
        metrics.conversions,
        metrics.conversions_value
      FROM keyword_view
      WHERE segments.date BETWEEN '${startDate}' AND '${endDate}'
        AND campaign.status != 'REMOVED'
        AND ad_group.status != 'REMOVED'
        AND ad_group_criterion.status != 'REMOVED'
      ORDER BY metrics.cost_micros DESC
    `;
    const cityQuery = `
      SELECT
        segments.geo_target_city,
        geographic_view.location_type,
        metrics.impressions,
        metrics.clicks,
        metrics.cost_micros,
        metrics.conversions,
        metrics.conversions_value
      FROM geographic_view
      WHERE segments.date BETWEEN '${startDate}' AND '${endDate}'
      ORDER BY metrics.cost_micros DESC
    `;
    const [results, accountSummaryResults, keywordResults, billing] = await Promise.all([
      googleAdsSearchStream(campaignQuery),
      googleAdsSearchStream(accountSummaryQuery).catch(() => []),
      googleAdsSearchStream(keywordQuery).catch(() => []),
      loadGoogleAdsBillingBalance()
    ]);
    const cityResults = await googleAdsSearchStream(cityQuery).catch(() => []);
    const cityNameMap = await googleAdsGeoTargetNames(cityResults.map((row) => row.segments?.geoTargetCity));
    const campaigns = results.map((row) => {
      const spend = googleAdsMetricNumber(row.metrics?.costMicros) / 1000000;
      const clicks = googleAdsMetricNumber(row.metrics?.clicks);
      const impressions = googleAdsMetricNumber(row.metrics?.impressions);
      const conversions = googleAdsMetricNumber(row.metrics?.conversions);
      const conversionValue = googleAdsMetricNumber(row.metrics?.conversionsValue);
      return {
        id: String(row.campaign?.id || ""),
        label: String(row.campaign?.name || "Campanha sem nome"),
        spend: marketRound(spend, 2),
        clicks,
        impressions,
        conversions: marketRound(conversions, 2),
        conversionValue: marketRound(conversionValue, 2),
        costPerClick: marketRound(marketSafeDiv(spend, clicks), 2),
        costPerConversion: marketRound(marketSafeDiv(spend, conversions), 2),
        roas: marketRound(marketSafeDiv(conversionValue, spend), 2)
      };
    });
    const keywords = keywordResults
      .map((row) => {
        const spend = googleAdsMetricNumber(row.metrics?.costMicros) / 1000000;
        const clicks = googleAdsMetricNumber(row.metrics?.clicks);
        const impressions = googleAdsMetricNumber(row.metrics?.impressions);
        const conversions = googleAdsMetricNumber(row.metrics?.conversions);
        const conversionValue = googleAdsMetricNumber(row.metrics?.conversionsValue);
        return {
          keyword: String(row.adGroupCriterion?.keyword?.text || "Palavra-chave sem nome"),
          campaign: String(row.campaign?.name || "Campanha sem nome"),
          adGroup: String(row.adGroup?.name || "Grupo sem nome"),
          spend: marketRound(spend, 2),
          clicks,
          impressions,
          conversions: marketRound(conversions, 2),
          conversionValue: marketRound(conversionValue, 2),
          costPerClick: marketRound(marketSafeDiv(spend, clicks), 2),
          costPerConversion: marketRound(marketSafeDiv(spend, conversions), 2),
          roas: marketRound(marketSafeDiv(conversionValue, spend), 2)
        };
      })
      .filter((row) => row.spend || row.clicks || row.conversions || row.conversionValue);
    const cityTotals = new Map();
    cityResults.forEach((row) => {
      const cityResource = String(row.segments?.geoTargetCity || "");
      const cityInfo = cityNameMap.get(cityResource);
      const label = cityInfo?.name || "Cidade não informada";
      const key = `${label}|${cityInfo?.countryCode || ""}`;
      const current = cityTotals.get(key) || {
        city: label,
        countryCode: cityInfo?.countryCode || "",
        targetType: cityInfo?.targetType || "",
        locationType: "MATCHED_LOCATION",
        spend: 0,
        clicks: 0,
        impressions: 0,
        conversions: 0,
        conversionValue: 0
      };
      current.spend += googleAdsMetricNumber(row.metrics?.costMicros) / 1000000;
      current.clicks += googleAdsMetricNumber(row.metrics?.clicks);
      current.impressions += googleAdsMetricNumber(row.metrics?.impressions);
      current.conversions += googleAdsMetricNumber(row.metrics?.conversions);
      current.conversionValue += googleAdsMetricNumber(row.metrics?.conversionsValue);
      cityTotals.set(key, current);
    });
    const geoCities = [...cityTotals.values()]
      .map((row) => ({
        ...row,
        spend: marketRound(row.spend, 2),
        conversions: marketRound(row.conversions, 2),
        conversionValue: marketRound(row.conversionValue, 2),
        costPerClick: marketRound(marketSafeDiv(row.spend, row.clicks), 2),
        costPerConversion: marketRound(marketSafeDiv(row.spend, row.conversions), 2),
        roas: marketRound(marketSafeDiv(row.conversionValue, row.spend), 2)
      }))
      .filter((row) => row.spend || row.clicks || row.conversions || row.conversionValue)
      .sort((a, b) => b.spend - a.spend);
    const campaignSummary = {
      spend: campaigns.reduce((total, row) => total + row.spend, 0),
      clicks: campaigns.reduce((total, row) => total + row.clicks, 0),
      impressions: campaigns.reduce((total, row) => total + row.impressions, 0),
      conversions: campaigns.reduce((total, row) => total + row.conversions, 0),
      conversionValue: campaigns.reduce((total, row) => total + row.conversionValue, 0)
    };
    const accountSummary = accountSummaryResults.reduce((total, row) => ({
      spend: total.spend + googleAdsMetricNumber(row.metrics?.costMicros) / 1000000,
      clicks: total.clicks + googleAdsMetricNumber(row.metrics?.clicks),
      impressions: total.impressions + googleAdsMetricNumber(row.metrics?.impressions),
      conversions: total.conversions + googleAdsMetricNumber(row.metrics?.conversions),
      conversionValue: total.conversionValue + googleAdsMetricNumber(row.metrics?.conversionsValue)
    }), { spend: 0, clicks: 0, impressions: 0, conversions: 0, conversionValue: 0 });
    const summarySource = accountSummaryResults.length ? accountSummary : campaignSummary;
    const summary = {
      spend: marketRound(summarySource.spend, 2),
      clicks: Math.round(summarySource.clicks),
      impressions: Math.round(summarySource.impressions),
      conversions: marketRound(summarySource.conversions, 2),
      conversionValue: marketRound(summarySource.conversionValue, 2),
      campaignSpend: marketRound(campaignSummary.spend, 2),
      accountSpend: marketRound(accountSummary.spend, 2),
      source: accountSummaryResults.length ? "customer" : "campaign"
    };
    const payload = {
      configured: true,
      source: "google_ads_api",
      apiVersion: GOOGLE_ADS_API_VERSION,
      customerId: GOOGLE_ADS_CUSTOMER_ID,
      period: { month, startDate, endDate },
      campaigns,
      keywords,
      geoCities,
      billing,
      summary
    };
    googleAdsCache = { key: cacheKey, payload, expiresAt: Date.now() + CACHE_TTL_MS };
    return payload;
  } catch (error) {
    return {
      configured: true,
      source: "error",
      error: error.message,
      campaigns: [],
      keywords: [],
      geoCities: [],
      summary: { spend: 0, clicks: 0, impressions: 0, conversions: 0, conversionValue: 0 }
    };
  }
}

function areContiguousMonths(months = []) {
  const ascending = normalizeMarketMonthList(months).sort((a, b) => a.localeCompare(b));
  if (ascending.length <= 1) return true;
  for (let index = 1; index < ascending.length; index += 1) {
    const previous = ascending[index - 1].split("-").map(Number);
    const current = ascending[index].split("-").map(Number);
    const expectedYear = previous[1] === 12 ? previous[0] + 1 : previous[0];
    const expectedMonth = previous[1] === 12 ? 1 : previous[1] + 1;
    if (current[0] !== expectedYear || current[1] !== expectedMonth) return false;
  }
  return true;
}

function combineGoogleAdsRows(rows = [], keyGetter = (row) => row.label || row.keyword || row.city || "") {
  const totals = new Map();
  rows.forEach((row) => {
    const key = keyGetter(row);
    if (!key) return;
    const current = totals.get(key) || { ...row, spend: 0, clicks: 0, impressions: 0, conversions: 0, conversionValue: 0 };
    current.spend += Number(row.spend || 0);
    current.clicks += Number(row.clicks || 0);
    current.impressions += Number(row.impressions || 0);
    current.conversions += Number(row.conversions || 0);
    current.conversionValue += Number(row.conversionValue || 0);
    totals.set(key, current);
  });

  return [...totals.values()]
    .map((row) => ({
      ...row,
      spend: marketRound(row.spend, 2),
      conversions: marketRound(row.conversions, 2),
      conversionValue: marketRound(row.conversionValue, 2),
      costPerClick: marketRound(marketSafeDiv(row.spend, row.clicks), 2),
      costPerConversion: marketRound(marketSafeDiv(row.spend, row.conversions), 2),
      roas: marketRound(marketSafeDiv(row.conversionValue, row.spend), 2)
    }))
    .sort((a, b) => Number(b.spend || 0) - Number(a.spend || 0));
}

async function loadGoogleAdsMetricsForMonths(months = []) {
  const selectedMonths = normalizeMarketMonthList(months);
  if (!selectedMonths.length) return loadGoogleAdsMetrics({});
  if (selectedMonths.length === 1) return loadGoogleAdsMetrics({ month: selectedMonths[0] });

  if (areContiguousMonths(selectedMonths)) {
    const startMonth = [...selectedMonths].sort((a, b) => a.localeCompare(b))[0];
    const endMonth = [...selectedMonths].sort((a, b) => b.localeCompare(a))[0];
    const payload = await loadGoogleAdsMetrics({
      month: selectedMonths.join(","),
      startDate: `${startMonth}-01`,
      endDate: `${endMonth}-${String(daysInMonth(endMonth)).padStart(2, "0")}`
    });
    return {
      ...payload,
      period: {
        ...(payload.period || {}),
        months: selectedMonths,
        startDate: `${startMonth}-01`,
        endDate: `${endMonth}-${String(daysInMonth(endMonth)).padStart(2, "0")}`
      }
    };
  }

  const payloads = await Promise.all(selectedMonths.map((month) => loadGoogleAdsMetrics({ month })));
  const campaigns = combineGoogleAdsRows(payloads.flatMap((payload) => payload.campaigns || []), (row) => row.label);
  const keywords = combineGoogleAdsRows(
    payloads.flatMap((payload) => payload.keywords || []),
    (row) => `${row.keyword || ""}|${row.campaign || ""}|${row.adGroup || ""}`
  );
  const geoCities = combineGoogleAdsRows(
    payloads.flatMap((payload) => payload.geoCities || []),
    (row) => `${row.city || ""}|${row.countryCode || ""}|${row.locationType || ""}`
  );
  const startMonth = [...selectedMonths].sort((a, b) => a.localeCompare(b))[0];
  const endMonth = [...selectedMonths].sort((a, b) => b.localeCompare(a))[0];
  const summary = {
    spend: marketRound(campaigns.reduce((total, row) => total + Number(row.spend || 0), 0), 2),
    clicks: campaigns.reduce((total, row) => total + Number(row.clicks || 0), 0),
    impressions: campaigns.reduce((total, row) => total + Number(row.impressions || 0), 0),
    conversions: marketRound(campaigns.reduce((total, row) => total + Number(row.conversions || 0), 0), 2),
    conversionValue: marketRound(campaigns.reduce((total, row) => total + Number(row.conversionValue || 0), 0), 2)
  };

  return {
    configured: payloads.some((payload) => payload.configured),
    source: payloads.find((payload) => payload.source === "google_ads_api") ? "google_ads_api" : (payloads[0]?.source || "empty"),
    apiVersion: GOOGLE_ADS_API_VERSION,
    customerId: GOOGLE_ADS_CUSTOMER_ID,
    period: {
      months: selectedMonths,
      startDate: `${startMonth}-01`,
      endDate: `${endMonth}-${String(daysInMonth(endMonth)).padStart(2, "0")}`
    },
    campaigns,
    keywords,
    geoCities,
    billing: payloads.find((payload) => payload.billing)?.billing,
    summary
  };
}

function metaAdsConfigured() {
  return Boolean(META_ADS_ACCOUNT_ID && META_ADS_ACCESS_TOKEN);
}

function metaAdsMetricNumber(value) {
  const number = Number(value || 0);
  return Number.isFinite(number) ? number : 0;
}

function metaAdsActionTotal(actions = [], actionTypes = META_ADS_CONVERSION_ACTIONS) {
  const allowed = new Set(actionTypes.map((action) => marketComparable(action)));
  const values = (actions || []).reduce((items, action) => {
    const type = marketComparable(action.action_type || action.actionType || "");
    if (!allowed.has(type)) return items;
    const value = metaAdsMetricNumber(action.value);
    if (value > 0) items.push(value);
    return items;
  }, []);
  return values.length ? Math.max(...values) : 0;
}

function normalizeMetaAdsInsight(row = {}) {
  const spend = metaAdsMetricNumber(row.spend);
  const clicks = metaAdsMetricNumber(row.clicks);
  const impressions = metaAdsMetricNumber(row.impressions);
  const conversions = metaAdsActionTotal(row.actions || []);
  const conversionValue = metaAdsActionTotal(row.action_values || []);
  const id = String(row.ad_id || row.campaign_id || row.account_id || "");
  const locationLabel = String(row.region || row.country || row.publisher_platform || row.platform_position || "");
  const label = String(row.ad_name || row.campaign_name || row.account_name || locationLabel || "Meta Ads");
  return {
    id,
    label,
    campaign: String(row.campaign_name || ""),
    adSet: String(row.adset_name || ""),
    region: String(row.region || ""),
    country: String(row.country || ""),
    spend: marketRound(spend, 2),
    clicks: Math.round(clicks),
    impressions: Math.round(impressions),
    conversions: marketRound(conversions, 2),
    conversionValue: marketRound(conversionValue, 2),
    costPerClick: marketRound(marketSafeDiv(spend, clicks), 2),
    costPerConversion: marketRound(marketSafeDiv(spend, conversions), 2),
    roas: marketRound(marketSafeDiv(conversionValue, spend), 2)
  };
}

async function metaAdsInsightsRequest(params = {}) {
  const url = new URL(`https://graph.facebook.com/${META_ADS_API_VERSION}/act_${META_ADS_ACCOUNT_ID}/insights`);
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") url.searchParams.set(key, value);
  });
  url.searchParams.set("access_token", META_ADS_ACCESS_TOKEN);

  const allRows = [];
  let nextUrl = url.toString();
  while (nextUrl) {
    const response = await fetch(nextUrl);
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(`Meta Ads request failed: ${response.status} ${JSON.stringify(payload)}`);
    }
    allRows.push(...(payload.data || []));
    nextUrl = payload.paging?.next || "";
  }
  return allRows;
}

async function loadMetaAdsBillingBalance() {
  try {
    const url = new URL(`https://graph.facebook.com/${META_ADS_API_VERSION}/act_${META_ADS_ACCOUNT_ID}`);
    url.searchParams.set("fields", "balance,amount_spent,spend_cap,currency,is_prepay_account,account_status");
    url.searchParams.set("access_token", META_ADS_ACCESS_TOKEN);
    const response = await fetch(url);
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(`Meta Ads billing request failed: ${response.status} ${JSON.stringify(payload)}`);
    }

    const currency = String(payload.currency || "BRL");
    const isPrepay = payload.is_prepay_account === true || payload.is_prepay_account === 1 || payload.is_prepay_account === "1";
    return {
      available: payload.balance !== undefined && payload.balance !== null,
      value: marketRound(metaAdsMetricNumber(payload.balance) / 100, 2),
      label: isPrepay ? "Saldo disponível" : "Valor em aberto",
      currency,
      isPrepay,
      amountSpent: marketRound(metaAdsMetricNumber(payload.amount_spent) / 100, 2),
      spendCap: marketRound(metaAdsMetricNumber(payload.spend_cap) / 100, 2)
    };
  } catch (error) {
    return { available: false, value: null, label: "Saldo não disponível", currency: "BRL", error: error.message };
  }
}

async function loadMetaAdsMetrics(period = {}) {
  const dateRange = period.startDate && period.endDate
    ? { month: period.month || "custom", startDate: period.startDate, endDate: period.endDate }
    : marketDateRangeForMonth(period.month);
  const { month, startDate, endDate } = dateRange;
  const cacheKey = JSON.stringify({
    month,
    startDate,
    endDate,
    accountId: META_ADS_ACCOUNT_ID,
    version: META_ADS_API_VERSION,
    actions: META_ADS_CONVERSION_ACTIONS
  });
  if (metaAdsCache.key === cacheKey && metaAdsCache.payload && Date.now() < metaAdsCache.expiresAt) {
    return metaAdsCache.payload;
  }

  if (!metaAdsConfigured()) {
    return {
      configured: false,
      source: "empty",
      campaigns: [],
      ads: [],
      locations: [],
      summary: { spend: 0, clicks: 0, impressions: 0, conversions: 0, conversionValue: 0 }
    };
  }

  try {
    const campaignFields = [
      "campaign_id",
      "campaign_name",
      "spend",
      "clicks",
      "impressions",
      "actions",
      "action_values"
    ].join(",");
    const adFields = [
      "campaign_name",
      "adset_name",
      "ad_id",
      "ad_name",
      "spend",
      "clicks",
      "impressions",
      "actions",
      "action_values"
    ].join(",");
    const locationFields = [
      "account_id",
      "account_name",
      "spend",
      "clicks",
      "impressions",
      "actions",
      "action_values"
    ].join(",");
    const timeRange = JSON.stringify({ since: startDate, until: endDate });
    const [campaignRows, adRows, locationRows, billing] = await Promise.all([
      metaAdsInsightsRequest({
        level: "campaign",
        fields: campaignFields,
        time_range: timeRange,
        limit: "500"
      }),
      metaAdsInsightsRequest({
        level: "ad",
        fields: adFields,
        time_range: timeRange,
        limit: "500"
      }).catch(() => []),
      metaAdsInsightsRequest({
        level: "account",
        fields: locationFields,
        breakdowns: "region",
        time_range: timeRange,
        limit: "500"
      }).catch(() => []),
      loadMetaAdsBillingBalance()
    ]);
    const campaigns = campaignRows
      .map(normalizeMetaAdsInsight)
      .filter((row) => row.spend || row.clicks || row.impressions || row.conversions || row.conversionValue)
      .sort((a, b) => b.spend - a.spend);
    const ads = adRows
      .map(normalizeMetaAdsInsight)
      .filter((row) => row.spend || row.clicks || row.impressions || row.conversions || row.conversionValue)
      .sort((a, b) => b.spend - a.spend);
    const locations = locationRows
      .map(normalizeMetaAdsInsight)
      .map((row) => ({
        ...row,
        label: row.region || row.country || row.label || "Não informado"
      }))
      .filter((row) => row.spend || row.clicks || row.impressions || row.conversions || row.conversionValue)
      .sort((a, b) => b.clicks - a.clicks || b.spend - a.spend);
    const summary = {
      spend: marketRound(campaigns.reduce((total, row) => total + row.spend, 0), 2),
      clicks: campaigns.reduce((total, row) => total + row.clicks, 0),
      impressions: campaigns.reduce((total, row) => total + row.impressions, 0),
      conversions: marketRound(campaigns.reduce((total, row) => total + row.conversions, 0), 2),
      conversionValue: marketRound(campaigns.reduce((total, row) => total + row.conversionValue, 0), 2)
    };
    const payload = {
      configured: true,
      source: "meta_ads_api",
      apiVersion: META_ADS_API_VERSION,
      accountId: META_ADS_ACCOUNT_ID,
      conversionActions: META_ADS_CONVERSION_ACTIONS,
      period: { month, startDate, endDate },
      campaigns,
      ads,
      locations,
      billing,
      summary
    };
    metaAdsCache = { key: cacheKey, payload, expiresAt: Date.now() + CACHE_TTL_MS };
    return payload;
  } catch (error) {
    return {
      configured: true,
      source: "error",
      error: error.message,
      apiVersion: META_ADS_API_VERSION,
      accountId: META_ADS_ACCOUNT_ID,
      campaigns: [],
      ads: [],
      locations: [],
      summary: { spend: 0, clicks: 0, impressions: 0, conversions: 0, conversionValue: 0 }
    };
  }
}

function combineMetaAdsRows(rows = []) {
  return combineGoogleAdsRows(rows, (row) => row.label || row.id || "");
}

function combineMetaAdsAdRows(rows = []) {
  return combineGoogleAdsRows(rows, (row) => `${row.label || row.id || ""}|${row.campaign || ""}|${row.adSet || ""}`);
}

function combineMetaAdsLocationRows(rows = []) {
  return combineGoogleAdsRows(rows, (row) => `${row.label || ""}|${row.region || ""}|${row.country || ""}`);
}

async function loadMetaAdsMetricsForMonths(months = []) {
  const selectedMonths = normalizeMarketMonthList(months);
  if (!selectedMonths.length) return loadMetaAdsMetrics({});
  if (selectedMonths.length === 1) return loadMetaAdsMetrics({ month: selectedMonths[0] });

  if (areContiguousMonths(selectedMonths)) {
    const startMonth = [...selectedMonths].sort((a, b) => a.localeCompare(b))[0];
    const endMonth = [...selectedMonths].sort((a, b) => b.localeCompare(a))[0];
    const payload = await loadMetaAdsMetrics({
      month: selectedMonths.join(","),
      startDate: `${startMonth}-01`,
      endDate: `${endMonth}-${String(daysInMonth(endMonth)).padStart(2, "0")}`
    });
    return {
      ...payload,
      period: {
        ...(payload.period || {}),
        months: selectedMonths,
        startDate: `${startMonth}-01`,
        endDate: `${endMonth}-${String(daysInMonth(endMonth)).padStart(2, "0")}`
      }
    };
  }

  const payloads = await Promise.all(selectedMonths.map((month) => loadMetaAdsMetrics({ month })));
  const campaigns = combineMetaAdsRows(payloads.flatMap((payload) => payload.campaigns || []));
  const ads = combineMetaAdsAdRows(payloads.flatMap((payload) => payload.ads || []));
  const locations = combineMetaAdsLocationRows(payloads.flatMap((payload) => payload.locations || []));
  const startMonth = [...selectedMonths].sort((a, b) => a.localeCompare(b))[0];
  const endMonth = [...selectedMonths].sort((a, b) => b.localeCompare(a))[0];
  const summary = {
    spend: marketRound(campaigns.reduce((total, row) => total + Number(row.spend || 0), 0), 2),
    clicks: campaigns.reduce((total, row) => total + Number(row.clicks || 0), 0),
    impressions: campaigns.reduce((total, row) => total + Number(row.impressions || 0), 0),
    conversions: marketRound(campaigns.reduce((total, row) => total + Number(row.conversions || 0), 0), 2),
    conversionValue: marketRound(campaigns.reduce((total, row) => total + Number(row.conversionValue || 0), 0), 2)
  };

  return {
    configured: payloads.some((payload) => payload.configured),
    source: payloads.find((payload) => payload.source === "meta_ads_api") ? "meta_ads_api" : (payloads[0]?.source || "empty"),
    apiVersion: META_ADS_API_VERSION,
    accountId: META_ADS_ACCOUNT_ID,
    period: {
      months: selectedMonths,
      startDate: `${startMonth}-01`,
      endDate: `${endMonth}-${String(daysInMonth(endMonth)).padStart(2, "0")}`
    },
    campaigns,
    ads,
    locations,
    billing: payloads.find((payload) => payload.billing)?.billing,
    summary
  };
}

function rowsToObjects(rows, options = {}) {
  const [headers = [], ...body] = rows;
  return body
    .map((row) => {
      const item = {};
      headers.forEach((header, index) => {
        if (header) item[String(header).trim()] = row[index] ?? "";
      });
      return item;
    })
    .filter((item) => {
      if (options.keepAnyValue) {
        return Object.values(item).some((value) => value !== "");
      }
      return item["Data Venda"] || item["Codigo Reserva"] || item["Valor Total"];
    });
}

function rowsToObjectsAny(rows) {
  const [headers = [], ...body] = rows;
  return body
    .map((row) => {
      const item = {};
      headers.forEach((header, index) => {
        if (header) item[String(header).trim()] = row[index] ?? "";
      });
      return item;
    })
    .filter((item) => Object.values(item).some((value) => value !== ""));
}

function parseNumber(value) {
  if (typeof value === "number") return value;
  if (!value) return 0;
  const text = String(value).replace(/[R$\s]/g, "").trim();
  // Omnibees/Sheets may return either Brazilian decimals (1.234,56)
  // or plain decimal strings (1234.56). Do not strip the dot in the
  // latter case, otherwise values are inflated by 100x (e.g. 1202.04).
  const normalized = text.includes(",")
    ? text.replace(/\./g, "").replace(",", ".")
    : text;
  const number = Number(normalized);
  return Number.isFinite(number) ? number : 0;
}

function parseDecimalNumber(value) {
  if (typeof value === "number") return value;
  if (!value) return 0;
  const text = String(value).replace(/[R$%\s]/g, "").trim();
  const normalized = text.includes(",") ? text.replace(/\./g, "").replace(",", ".") : text;
  const number = Number(normalized);
  return Number.isFinite(number) ? number : 0;
}

function parseDate(value) {
  if (!value) return null;
  if (value instanceof Date) return value;
  if (typeof value === "number") {
    return new Date(Date.UTC(1899, 11, 30 + value));
  }

  const text = String(value).trim();
  const iso = text.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return new Date(`${iso[1]}-${iso[2]}-${iso[3]}T12:00:00-03:00`);

  const br = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (br) return new Date(`${br[3]}-${br[2].padStart(2, "0")}-${br[1].padStart(2, "0")}T12:00:00-03:00`);

  const brWithoutYear = text.match(/^(\d{1,2})\/(\d{1,2})$/);
  if (brWithoutYear) {
    const currentYear = todayKey().slice(0, 4);
    return new Date(`${currentYear}-${brWithoutYear[2].padStart(2, "0")}-${brWithoutYear[1].padStart(2, "0")}T12:00:00-03:00`);
  }

  const parsed = new Date(text);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function parseDateRange(value) {
  const text = String(value || "").trim();
  const parts = text.split(/\s+a\s+/i);
  const start = parseDate(parts[0]);
  const end = parts.length > 1 ? parseDate(parts[1]) : null;
  return {
    start,
    end,
    isRange: Boolean(start && end)
  };
}

function normalizeTextKey(value) {
  return String(value || "")
    .trim()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function normalizeHotelName(value) {
  const raw = String(value || "").trim();
  const key = normalizeTextKey(raw);
  if (!key) return "";

  const map = [
    ["segundo sol", "SUEDS SEGUNDO SOL"],
    ["cabralia", "SUEDS CABRALIA"],
    ["plaza", "SUEDS PLAZA"],
    ["premium", "SUEDS PREMIUM"],
    ["trancoso", "SUEDS TRANCOSO"],
    ["villa romana", "CASAS SUEDS ARRAIAL"],
    ["vila romana", "CASAS SUEDS ARRAIAL"],
    ["casas", "CASAS SUEDS ARRAIAL"],
    ["arraial", "CASAS SUEDS ARRAIAL"]
  ];
  const match = map.find(([needle]) => key.includes(needle));
  return match ? match[1] : raw;
}

function dateKey(date) {
  return DATE_KEY_FORMATTER.format(date);
}

function monthKey(date) {
  return dateKey(date).slice(0, 7);
}

function todayKey() {
  return dateKey(new Date());
}

function normalizeRecord(item) {
  const saleDate = parseDate(item["Data Venda"]);
  const total = parseNumber(item["Valor Total"]);
  const received = parseNumber(item["Recebido"]);
  const remaining = parseNumber(item["A Receber"]);
  const paymentMethod = String(item["Forma Pagto"] || item["Forma Pagamento"] || "").trim();
  const installments = String(item["Parcelas"] || "").trim();
  // A record without an explicit status must not be counted as confirmed.
  // The other-channels panel is intentionally restricted to confirmed rows.
  const status = String(item["Status"] || "").trim();
  const notes = String(item["Observacoes"] || item["Observações"] || item["Observacao"] || item["Observação"] || "").trim();
  const phone = String(item["Telefone"] || "").trim();
  const email = String(item["Email"] || item["E-mail"] || "").trim();
  const table = String(item["MESA"] || item["Mesa"] || "").trim();
  const mobilityDifficulty = String(item["DIFICULDADE MOBILIDADE?"] || item["Dificuldade mobilidade?"] || item["Dificuldade de mobilidade"] || "").trim();
  const checkin = String(item["Checkin"] || item["Check-in"] || "").trim();
  const checkout = String(item["Checkout"] || item["Check-out"] || "").trim();
  const days = String(item["Diar"] || item["Diarias"] || item["Diárias"] || "").trim();
  const uh = String(item["UH's"] || item["UHs"] || item["UH"] || "").trim();
  const adults = String(item["Adult"] || item["Adultos"] || "").trim();
  const children = String(item["Crian"] || item["Criancas"] || item["Crianças"] || "").trim();
  const roomType = String(item["Tipo de Apto"] || item["Tipo Apto"] || item["Acomodacao"] || item["Acomodação"] || "").trim();
  const rawChannel = String(item["Canal"] || "").trim();
  const channel = String(item["Canal Detalhado"] || rawChannel).trim();
  const routing = require("./lib/sales-routing");
  const affiliate = routing.isAffiliate(rawChannel || channel)
    ? String(item["Afiliado"] || routing.deskhotelAffiliate(item["Origem"])?.name
      || routing.deskhotelAffiliate(notes.split(/\r?\n/).find(line => /^\s*afiliado\s*:/i.test(line)))?.name || "").trim()
    : "";
  const seller = isBookingEngineChannel(channel) || require('./lib/sales-routing').isAffiliate(rawChannel || channel)
    ? ""
    : normalizeSellerName(item["Vendedor"] || "");

  return {
    date: saleDate,
    dateKey: saleDate ? dateKey(saleDate) : "",
    monthKey: saleDate ? monthKey(saleDate) : "",
    reservationCode: String(item["Codigo Reserva"] || "").trim(),
    hotel: normalizeHotelName(item["Hotel Normalizado"] || item["Hotel"] || ""),
    channel,
    rawChannel,
    affiliate,
    seller,
    customer: String(item["Cliente"] || "").trim(),
    checkin,
    checkout,
    days,
    uh,
    adults,
    children,
    roomType,
    status,
    paymentMethod,
    installments,
    notes,
    phone,
    email,
    table,
    mobilityDifficulty,
    total,
    received,
    remaining,
    source: String(item["Fonte"] || "").trim()
  };
}

function normalizeSellerName(value) {
  const raw = String(value || "").trim();
  const key = raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase();
  const map = {
    "SITE": "Site",
    "ALINE NUNES": "Aline Nunes",
    "AMANDA MELGACO": "Amanda Melgaco",
    "JULIA RECHE": "Julia Reche",
    "EMANOEL CESAR": "Emanoel Cesar",
    "BETE GERENTE": "Equipe Sueds",
    "EQUIPE SUEDS": "Equipe Sueds",
    "OPERADORAS": "Operadoras",
    "OTAS": "OTAs",
    "ROBO": "Robo"
  };
  if (key.includes("ALINE NUNES")) return "Aline Nunes";
  if (key.includes("AMANDA MELGACO")) return "Amanda Melgaco";
  if (key.includes("JULIA RECHE")) return "Julia Reche";
  if (key.includes("EMANOEL CESAR")) return "Emanoel Cesar";
  if (key === "ALICE (ASSISTENTE VIRTUAL)" || key === "ALICE (ROBO)") return "Robo";
  return map[key] || raw;
}

function normalizeGoal(item) {
  return {
    month: String(item.Mes || "").trim(),
    date: String(item.Data || item.Dia || "").trim(),
    type: String(item["Tipo Meta"] || "").trim(),
    hotel: normalizeHotelName(item.Hotel || ""),
    channel: String(item.Canal || "").trim(),
    seller: normalizeSellerName(item.Responsavel || item.Vendedor || ""),
    revenueGoal: parseNumber(item["Meta Receita"]),
    reservationGoal: parseNumber(item["Meta Reservas"])
  };
}

function isMeaningfulValue(value) {
  const text = String(value || "").trim();
  return text && comparableKey(text) !== "selecione";
}

function normalizeCartRecord(item) {
  const abandonedAt = parseDate(item["Abandono (Data e Hora)"]);
  const responsible = normalizeSellerName(item["Responsável"] || "");
  const status = String(item.STATUS || "").trim();
  const lossReason = String(item["MOTIVO DA PERDA"] || "").trim();
  const alternateChoice = String(item["SE COMPROU OUTRO HOTEL OU DESTINO, QUAL?"] || "").trim();
  const contactValues = [responsible, status, lossReason, alternateChoice];

  return {
    date: abandonedAt,
    dateKey: abandonedAt ? dateKey(abandonedAt) : "",
    monthKey: abandonedAt ? monthKey(abandonedAt) : "",
    hotel: String(item.Hotel || "").trim(),
    customer: String(item.Cliente || "").trim(),
    value: parseNumber(item["Valor total (Com taxas)"]),
    responsible,
    status,
    lossReason,
    alternateChoice,
    contacted: contactValues.some(isMeaningfulValue)
  };
}

function normalizeAsksuiteRecord(item) {
  const parsedRange = parseDateRange(item.Data);
  const parsedDate = parsedRange.start || parseDate(item.Data);
  const parsedEndDate = parsedRange.end;
  const parsedMonth = parsedDate ? monthKey(parsedDate) : "";
  const parsedEndMonth = parsedEndDate ? monthKey(parsedEndDate) : "";
  return {
    date: parsedDate,
    dateKey: parsedDate ? dateKey(parsedDate) : "",
    endDate: parsedEndDate,
    endDateKey: parsedEndDate ? dateKey(parsedEndDate) : "",
    monthKey: parsedMonth,
    isMonthlyTotal: Boolean(parsedRange.isRange && parsedMonth && parsedMonth === parsedEndMonth),
    seller: normalizeSellerName(item.Atendente || ""),
    attendances: parseDecimalNumber(item.Atendimentos),
    chatConvPct: parseDecimalNumber(item["Conv Atendimento %"]),
    opportunities: parseDecimalNumber(item.Oportunidades),
    salesConvPct: parseDecimalNumber(item["Conv Vendas %"]),
    sales: parseDecimalNumber(item.Vendas),
    revenue: parseDecimalNumber(item.Receita)
  };
}

function dedupeAsksuiteRecords(rows) {
  const byKey = new Map();
  rows.forEach((row) => {
    const periodKey = row.isMonthlyTotal ? `${row.monthKey}|mensal` : `${row.dateKey}|diario`;
    const key = `${periodKey}|${comparableKey(row.seller)}`;
    if (!row.dateKey || !row.seller) return;
    byKey.set(key, row);
  });
  return [...byKey.values()];
}

function sum(records, getter) {
  return records.reduce((total, record) => total + getter(record), 0);
}

function daysBetweenDateKeys(startKey, endKey) {
  const start = String(startKey || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const end = String(endKey || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!start || !end) return null;

  const startTime = Date.UTC(Number(start[1]), Number(start[2]) - 1, Number(start[3]));
  const endTime = Date.UTC(Number(end[1]), Number(end[2]) - 1, Number(end[3]));
  return Math.round((endTime - startTime) / 86400000);
}

function buildAdvancePurchase(records) {
  const bands = [
    { key: "veryShort", label: "Muito Curto Prazo", range: "0 a 7 dias", minDays: 0, maxDays: 7 },
    { key: "short", label: "Curto Prazo", range: "8 a 30 dias", minDays: 8, maxDays: 30 },
    { key: "medium", label: "Médio Prazo", range: "31 a 60 dias", minDays: 31, maxDays: 60 },
    { key: "long", label: "Longo Prazo", range: "61 a 89 dias", minDays: 61, maxDays: 89 },
    { key: "superLong", label: "Super Longo Prazo", range: "90 a 180 dias", minDays: 90, maxDays: 180 },
    { key: "megaLong", label: "Mega Longo Prazo", range: "Mais de 180 dias", minDays: 181, maxDays: Infinity }
  ].map((band) => ({ ...band, reservations: 0, revenue: 0 }));

  records.forEach((record) => {
    const checkinDate = parseDate(record.checkin);
    const checkinKey = checkinDate ? dateKey(checkinDate) : "";
    const advanceDays = daysBetweenDateKeys(record.dateKey, checkinKey);
    if (advanceDays === null || advanceDays < 0) return;

    const band = bands.find((item) => advanceDays >= item.minDays && advanceDays <= item.maxDays);
    if (!band) return;
    band.reservations += 1;
    band.revenue += record.total;
  });

  const totalReservations = sum(bands, (band) => band.reservations);
  const totalRevenue = sum(bands, (band) => band.revenue);
  return {
    totalReservations,
    totalRevenue,
    bands: bands.map(({ minDays, maxDays, ...band }) => ({
      ...band,
      sharePct: totalRevenue ? Math.round((band.revenue / totalRevenue) * 1000) / 10 : 0
    }))
  };
}

function metaInstagramConfigured() {
  return Boolean(META_INSTAGRAM_ACCESS_TOKEN && (META_INSTAGRAM_BUSINESS_ID || META_INSTAGRAM_ACCOUNT_IDS.length));
}

async function metaInstagramRequest(resource, params = {}) {
  const url = new URL(`https://graph.facebook.com/${META_INSTAGRAM_API_VERSION}/${String(resource).replace(/^\//, "")}`);
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") url.searchParams.set(key, String(value));
  });
  let response;
  try {
    response = await fetch(url, { headers: { authorization: `Bearer ${META_INSTAGRAM_ACCESS_TOKEN}` } });
  } catch (error) {
    throw new Error(`Meta Instagram indisponivel: ${error.message}`);
  }
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(payload?.error?.message || `Meta Instagram request failed (${response.status})`);
    error.statusCode = response.status;
    error.metaCode = payload?.error?.code;
    throw error;
  }
  return payload;
}

async function metaInstagramRequestAll(resource, params = {}, maxPages = 5) {
  const rows = [];
  let after = "";
  for (let page = 0; page < maxPages; page += 1) {
    const payload = await metaInstagramRequest(resource, { ...params, ...(after ? { after } : {}) });
    rows.push(...(payload.data || []));
    after = payload.paging?.cursors?.after || "";
    if (!after || !payload.paging?.next) break;
  }
  return rows;
}

function metaInstagramInsightValue(rows = [], metric) {
  const row = rows.find((item) => item.name === metric);
  const raw = row?.values?.[0]?.value ?? row?.value ?? 0;
  if (typeof raw === "number") return raw;
  if (raw && typeof raw === "object") return Object.values(raw).reduce((total, value) => total + Number(value || 0), 0);
  return Number(raw || 0);
}

async function loadMetaInstagramMediaInsights(media) {
  const metrics = media.media_product_type === "STORY"
    ? "reach,shares,views,total_interactions"
    : "reach,saved,shares,views,total_interactions";
  try {
    const payload = await metaInstagramRequest(`${media.id}/insights`, { metric: metrics });
    return {
      reach: metaInstagramInsightValue(payload.data, "reach"),
      saved: metaInstagramInsightValue(payload.data, "saved"),
      shares: metaInstagramInsightValue(payload.data, "shares"),
      views: metaInstagramInsightValue(payload.data, "views"),
      interactions: metaInstagramInsightValue(payload.data, "total_interactions")
    };
  } catch (error) {
    return { reach: 0, saved: 0, shares: 0, views: 0, interactions: 0 };
  }
}

function normalizeMetaInstagramPost(media, account, insights = {}) {
  const productType = String(media.media_product_type || "").toUpperCase();
  const mediaType = String(media.media_type || "").toUpperCase();
  const type = productType === "STORY"
    ? "Story"
    : productType === "REELS" ? "Reel" : mediaType === "CAROUSEL_ALBUM" ? "Carrossel" : "Foto";
  const likes = Number(media.like_count || 0);
  const comments = Number(media.comments_count || 0);
  const shares = Number(insights.shares || 0);
  const saved = Number(insights.saved || 0);
  const reach = Number(insights.reach || 0);
  const views = Number(insights.views || reach || 0);
  const interactions = Number(insights.interactions || likes + comments + shares + saved);
  const denominator = reach || Number(account.followers_count || 0);
  return {
    id: String(media.id),
    accountId: String(account.id),
    profile: account.displayName,
    instagram: `@${account.username}`,
    date: media.timestamp,
    type,
    theme: "Conteudo oficial",
    likes,
    comments,
    shares,
    saved,
    reach,
    views,
    interactions,
    engagement: denominator ? (interactions / denominator) * 100 : 0,
    url: media.permalink || `https://www.instagram.com/${account.username}/`,
    thumbnail: media.thumbnail_url || media.media_url || "",
    caption: media.caption || "",
    cta: "",
    audio: "",
    duration: 0,
    hashtags: [...new Set(String(media.caption || "").match(/#[\p{L}\p{N}_]+/gu) || [])]
  };
}

async function discoverMetaInstagramAccounts() {
  const discovered = new Map();
  const addAccount = (account, pageName = "") => {
    if (!account?.id) return;
    discovered.set(String(account.id), { ...account, pageName });
  };
  const addPages = (pages = []) => {
    pages.forEach((page) => addAccount(page.instagram_business_account, page.name));
  };

  META_INSTAGRAM_ACCOUNT_IDS.forEach((id) => addAccount({ id }));
  if (META_INSTAGRAM_BUSINESS_ID) {
    const pageFields = "id,name,instagram_business_account{id,username,name,followers_count,media_count,profile_picture_url}";
    let pageEdgeSucceeded = false;
    for (const edge of ["owned_pages", "client_pages"]) {
      try {
        addPages(await metaInstagramRequestAll(`${META_INSTAGRAM_BUSINESS_ID}/${edge}`, {
          fields: pageFields,
          limit: 100
        }));
        pageEdgeSucceeded = true;
      } catch (error) {
        // Some portfolios do not expose every page edge; the remaining sources still apply.
      }
    }
    try {
      addPages(await metaInstagramRequestAll("me/accounts", { fields: pageFields, limit: 100 }));
      pageEdgeSucceeded = true;
    } catch (error) {
      // System-user tokens may not expose /me/accounts even when page edges are available.
    }
    if (!pageEdgeSucceeded && !META_INSTAGRAM_ACCOUNT_IDS.length) {
      throw new Error("Nenhuma pagina do Meta ficou acessivel para descobrir as contas do Instagram.");
    }
  }

  const accounts = [];
  for (const account of discovered.values()) {
    try {
      const details = account.username
        ? account
        : await metaInstagramRequest(account.id, { fields: "id,username,name,followers_count,media_count,profile_picture_url" });
      accounts.push({ ...account, ...details });
    } catch (error) {
      // An account without current permission is omitted while the remaining accounts continue loading.
    }
  }

  const discoverySource = accounts.find((account) => account.username);
  const connectedUsernames = new Set(accounts.map((account) => marketComparable(account.username)));
  for (const username of ["beachclubsueds"]) {
    if (!discoverySource || connectedUsernames.has(marketComparable(username))) continue;
    try {
      const fields = `business_discovery.username(${username}){id,username,name,followers_count,media_count,profile_picture_url,media.limit(100){id,caption,media_type,media_product_type,permalink,timestamp,like_count,comments_count}}`;
      const payload = await metaInstagramRequest(discoverySource.id, { fields });
      const publicAccount = payload.business_discovery;
      if (publicAccount?.id) {
        accounts.push({
          ...publicAccount,
          publicDiscovery: true,
          discoveredMedia: publicAccount.media?.data || []
        });
      }
    } catch (error) {
      // The official card remains pending when Meta Business Discovery is unavailable.
    }
  }
  return accounts;
}

function metaInstagramDisplayName(account = {}) {
  const key = marketComparable(account.username || account.name || account.pageName || "");
  if (key.includes("trancoso")) return "Sueds Trancoso";
  if (key.includes("beachclub")) return "Beach Club Sueds";
  return "Sueds Hotels";
}

async function buildMetaInstagramPayload(days = 30) {
  const safeDays = Math.min(Math.max(Number(days || 30), 1), 90);
  const cacheKey = String(safeDays);
  if (metaInstagramCache.key === cacheKey && metaInstagramCache.payload && Date.now() < metaInstagramCache.expiresAt) {
    return metaInstagramCache.payload;
  }
  if (!metaInstagramConfigured()) {
    return { ok: true, configured: false, source: "empty", lastUpdated: new Date().toISOString(), accounts: [], posts: [] };
  }

  const accounts = await discoverMetaInstagramAccounts();
  const since = Math.floor((Date.now() - safeDays * 86400000) / 1000);
  const posts = [];
  const normalizedAccounts = [];
  for (const rawAccount of accounts) {
    const account = { ...rawAccount, displayName: metaInstagramDisplayName(rawAccount) };
    const [media, stories] = await Promise.all([
      account.publicDiscovery
        ? Promise.resolve((account.discoveredMedia || []).filter((item) => new Date(item.timestamp).getTime() >= since * 1000))
        : metaInstagramRequestAll(`${account.id}/media`, {
          fields: "id,caption,media_type,media_product_type,media_url,thumbnail_url,permalink,timestamp,like_count,comments_count",
          since,
          limit: 100
        }, 3).catch(() => []),
      account.publicDiscovery
        ? Promise.resolve([])
        : metaInstagramRequestAll(`${account.id}/stories`, {
          fields: "id,caption,media_type,media_product_type,media_url,thumbnail_url,permalink,timestamp",
          limit: 100
        }, 1).catch(() => [])
    ]);
    const recent = [...media, ...stories].slice(0, 100);
    const insightRows = account.publicDiscovery
      ? recent.map(() => ({ reach: 0, saved: 0, shares: 0, views: 0, interactions: 0 }))
      : await Promise.all(recent.map((item) => loadMetaInstagramMediaInsights(item)));
    recent.forEach((item, index) => posts.push(normalizeMetaInstagramPost(item, account, insightRows[index])));
    normalizedAccounts.push({
      id: String(account.id),
      name: account.displayName,
      username: account.username || "",
      followers: Number(account.followers_count || 0),
      mediaCount: Number(account.media_count || 0),
      profilePicture: account.profile_picture_url || "",
      connected: true,
      accessLevel: account.publicDiscovery ? "public" : "insights"
    });
  }

  const payload = {
    ok: true,
    configured: true,
    source: "meta_instagram_graph_api",
    lastUpdated: new Date().toISOString(),
    accounts: normalizedAccounts,
    posts: posts.sort((a, b) => String(b.date).localeCompare(String(a.date)))
  };
  metaInstagramCache = { key: cacheKey, payload, expiresAt: Date.now() + Math.max(CACHE_TTL_MS, 15 * 60 * 1000) };
  return payload;
}

async function loadMetaInstagramComments(mediaId) {
  const safeMediaId = String(mediaId || "").trim();
  if (!/^\d+$/.test(safeMediaId)) {
    const error = new Error("Publicacao invalida.");
    error.statusCode = 400;
    throw error;
  }
  let rows;
  try {
    rows = await metaInstagramRequestAll(`${safeMediaId}/comments`, {
      fields: "id,text,timestamp,username,like_count",
      limit: 100
    }, 3);
  } catch (error) {
    if (!/field|username|like_count/i.test(error.message)) throw error;
    rows = await metaInstagramRequestAll(`${safeMediaId}/comments`, {
      fields: "id,text,timestamp,from",
      limit: 100
    }, 3);
  }
  return rows.map((comment) => ({
    id: String(comment.id || ""),
    text: String(comment.text || ""),
    timestamp: comment.timestamp || "",
    username: String(comment.username || comment.from?.username || comment.from?.name || "Instagram"),
    likes: Number(comment.like_count || 0)
  }));
}

function metaInstagramDailySnapshot(payload) {
  const capturedAt = new Date().toISOString();
  const periodDate = todayKey();
  const posts = payload.posts || [];
  return {
    capturedAt,
    periodDate,
    windowDays: 30,
    source: payload.source,
    accounts: (payload.accounts || []).map((account) => {
      const accountPosts = posts.filter((post) => String(post.accountId) === String(account.id));
      const publications = accountPosts.filter((post) => post.type !== "Story");
      const total = (field) => accountPosts.reduce((sum, post) => sum + Number(post[field] || 0), 0);
      return {
        id: account.id,
        name: account.name,
        username: account.username,
        accessLevel: account.accessLevel,
        followers: Number(account.followers || 0),
        mediaCount: Number(account.mediaCount || 0),
        publications: publications.length,
        reels: accountPosts.filter((post) => post.type === "Reel").length,
        stories: accountPosts.filter((post) => post.type === "Story").length,
        likes: total("likes"),
        comments: total("comments"),
        saved: total("saved"),
        shares: total("shares"),
        reach: total("reach"),
        views: total("views"),
        interactions: total("interactions")
      };
    })
  };
}

async function supabaseSnapshotRequest(pathname, options = {}) {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) throw new Error("Supabase nao configurado.");
  const serviceAuthorization = SUPABASE_SERVICE_ROLE_KEY.startsWith("sb_secret_")
    ? {}
    : { authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}` };
  let response;
  try {
    response = await fetch(`${SUPABASE_URL.replace(/\/$/, "")}/rest/v1/${pathname}`, {
      ...options,
      headers: {
        apikey: SUPABASE_SERVICE_ROLE_KEY,
        ...serviceAuthorization,
        "content-type": "application/json",
        ...(options.headers || {})
      }
    });
  } catch (error) {
    throw new Error(`Supabase snapshots indisponivel: ${error.message}`);
  }
  const text = await response.text();
  if (!response.ok) throw new Error(`Supabase snapshots respondeu ${response.status}: ${text.slice(0, 300)}`);
  return text ? JSON.parse(text) : null;
}

async function saveMetaInstagramDailySnapshot() {
  const payload = await buildMetaInstagramPayload(30);
  if (!payload.configured) throw new Error("Meta Instagram nao configurado.");
  const snapshot = metaInstagramDailySnapshot(payload);
  const queryDate = encodeURIComponent(snapshot.periodDate);
  const existing = await supabaseSnapshotRequest(
    `dashboard_snapshots?source=eq.meta_instagram_daily&period_date=eq.${queryDate}&select=id&order=created_at.desc&limit=1`
  );
  const record = {
    source: "meta_instagram_daily",
    period_month: snapshot.periodDate.slice(0, 7),
    period_date: snapshot.periodDate,
    payload: snapshot,
    created_at: snapshot.capturedAt
  };
  if (existing?.[0]?.id) {
    await supabaseSnapshotRequest(`dashboard_snapshots?id=eq.${existing[0].id}`, {
      method: "PATCH",
      headers: { prefer: "return=minimal" },
      body: JSON.stringify(record)
    });
    return { ...snapshot, operation: "updated" };
  }
  await supabaseSnapshotRequest("dashboard_snapshots", {
    method: "POST",
    headers: { prefer: "return=minimal" },
    body: JSON.stringify(record)
  });
  return { ...snapshot, operation: "inserted" };
}

function hasCronAccess(req) {
  if (!CRON_SECRET) return false;
  const provided = getHeader(req, "authorization").replace(/^Bearer\s+/i, "");
  return safeEqualText(CRON_SECRET, provided);
}

function advancePurchaseChannelLabel(record, source = "direct", month = "") {
  if (source === "direct") {
    const label = normalizeOfficialSalesChannel(record.channel, record, record.monthKey || month);
    return comparableKey(label) === comparableKey("SITE") ? "SITE SUEDS" : label;
  }

  const label = String(record.rawChannel || record.channel || "Não informado").trim();
  return isBookingEngineChannel(label) ? "SITE SUEDS" : label;
}

function normalizeDeskhotelAttendantRecord(item) {
  const rawMonth = item["Mês"] || item.Mes || item.MES || "";
  const monthText = String(rawMonth).trim();
  let month = monthText;
  if (typeof rawMonth === "number") {
    const date = parseDate(rawMonth);
    month = date && !Number.isNaN(date.getTime()) ? date.toISOString().slice(0, 7) : "";
  } else if (/^\d{1,2}\/\d{4}$/.test(monthText)) {
    const [monthPart, year] = monthText.split("/");
    month = `${year}-${monthPart.padStart(2, "0")}`;
  } else if (/^\d{4}-\d{2}-\d{2}$/.test(monthText)) {
    month = monthText.slice(0, 7);
  }
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return null;
  const attendeeName = String(item.Atendente || "").trim();
  const seller = comparableKey(attendeeName) === "amanda sales melgaco"
    ? "Amanda Melgaco"
    : normalizeSellerName(attendeeName);
  if (!seller || comparableKey(seller) === "total") return null;
  const rawConversion = item["% Atend. X Vendas"];
  const conversion = parseDecimalNumber(rawConversion);
  return {
    monthKey: month,
    seller,
    attendances: parseDecimalNumber(item.Atendimentos),
    quotations: parseDecimalNumber(item["Cotações"]),
    sales: parseDecimalNumber(item.Vendas),
    revenue: parseNumber(item["Valor Total"]),
    conversionPct: rawConversion === "" || rawConversion === undefined
      ? null
      : typeof rawConversion === "number" && rawConversion <= 1
        ? rawConversion * 100
        : conversion
  };
}

function buildDeskhotelAttendantMetrics(records, period = {}) {
  const month = period.month || (period.date || todayKey()).slice(0, 7);
  const bySeller = new Map();
  records.filter((row) => row.monthKey === month).forEach((row) => {
    bySeller.set(comparableKey(row.seller), row);
  });
  const sellerMetrics = TEAM_SELLERS.map((seller) => {
    const row = bySeller.get(comparableKey(seller));
    const attendances = row?.attendances || 0;
    const quotations = row?.quotations || 0;
    const sales = row?.sales || 0;
    return {
      name: seller,
      source: "Deskhotel",
      attendances,
      opportunities: quotations,
      sales,
      revenue: row?.revenue || 0,
      conversionPct: row?.conversionPct ?? null
    };
  });
  const attendances = sum(sellerMetrics, (row) => row.attendances);
  const opportunities = sum(sellerMetrics, (row) => row.opportunities);
  const sales = sum(sellerMetrics, (row) => row.sales);
  return [
    ...sellerMetrics,
    {
      name: TEAM_CARD_NAME,
      source: "Deskhotel",
      attendances,
      opportunities,
      sales,
      revenue: sum(sellerMetrics, (row) => row.revenue),
      conversionPct: pct(sales, attendances)
    }
  ];
}

function isCountedSaleStatus(record) {
  const status = comparableKey(record.status);
  if (status === "confirmada") return true;
  return status === "alterada" && comparableKey(record.source) === "omnibees";
}

function advancePurchasePeriodRecords(records, period = {}) {
  const today = period.date || todayKey();
  const requestedMonth = period.month || today.slice(0, 7);
  const isYearToDate = requestedMonth === "ytd";
  const ytdStart = `${today.slice(0, 4)}-01-01`;
  const selectedDay = period.day || "";
  const selectedHotel = period.hotel || "";
  const confirmed = records.filter(isCountedSaleStatus);
  const periodRecords = confirmed.filter((record) => {
    const matchesPeriod = isYearToDate
      ? record.dateKey >= ytdStart && record.dateKey <= today
      : record.monthKey === requestedMonth;
    const matchesDay = !selectedDay || record.dateKey === selectedDay;
    const matchesHotel = !selectedHotel || comparableKey(record.hotel) === comparableKey(selectedHotel);
    return matchesPeriod && matchesDay && matchesHotel;
  });
  const hasHistoricalMayBase = periodRecords.some((record) => (
    record.monthKey === "2026-05" && comparableKey(record.source).includes("historico")
  ));
  return hasHistoricalMayBase
    ? periodRecords.filter((record) => record.monthKey !== "2026-05" || comparableKey(record.source).includes("historico"))
    : periodRecords;
}

function buildAdvancePurchaseByChannel(directRecords, otherChannelRecords, period = {}) {
  const requestedMonth = period.month || (period.date || todayKey()).slice(0, 7);
  const directRows = advancePurchasePeriodRecords(directRecords, period)
    .map((record) => ({
      record,
      label: advancePurchaseChannelLabel(record, "direct", requestedMonth)
    }))
    .filter((item) => item.label);
  const directLabels = new Set(directRows.map((item) => comparableKey(item.label)));
  const otherRows = advancePurchasePeriodRecords(otherChannelRecords, period)
    .map((record) => ({
      record,
      label: advancePurchaseChannelLabel(record, "other", requestedMonth)
    }))
    .filter((item) => item.label)
    .filter((item) => {
      const key = comparableKey(item.label);
      // SITE SUEDS and Central are imported into lancamento_vendas. Prefer that
      // source whenever it is present so the same reservation is not counted twice.
      return !directLabels.has(key)
        || (key !== comparableKey("SITE SUEDS") && key !== comparableKey("CENTRAL DE RESERVAS"));
    });
  const combined = [...directRows, ...otherRows];
  const grouped = groupBy(combined, (item) => item.label);
  const allRecords = combined.map((item) => item.record);
  const withoutGroups = combined
    .filter((item) => comparableKey(item.label) !== comparableKey("GRUPOS"))
    .map((item) => item.record);

  return {
    withGroups: buildAdvancePurchase(allRecords),
    withoutGroups: buildAdvancePurchase(withoutGroups),
    channels: [...grouped.entries()]
      .map(([label, rows]) => ({
        label,
        withGroups: buildAdvancePurchase(rows.map((item) => item.record)),
        withoutGroups: buildAdvancePurchase(
          comparableKey(label) === comparableKey("GRUPOS") ? [] : rows.map((item) => item.record)
        )
      }))
      .sort((a, b) => a.label.localeCompare(b.label, "pt-BR"))
  };
}

function uniqueSummary(rows, getter) {
  const values = Array.from(new Set(
    rows
      .map((row) => String(getter(row) || "").trim())
      .filter(Boolean)
  ));
  return values.join("; ");
}

function salesDetailRow(record, channelLabelForRecord) {
  return {
    dataVenda: record.dateKey,
    codigoReserva: record.reservationCode,
    hotel: record.hotel,
    canal: channelLabelForRecord(record),
    vendedor: record.seller,
    cliente: record.customer,
    checkin: record.checkin,
    checkout: record.checkout,
    diarias: record.days,
    uh: record.uh,
    adultos: record.adults,
    criancas: record.children,
    valorTotal: record.total,
    recebido: record.received,
    aReceber: record.remaining,
    formaPagamento: record.paymentMethod,
    parcelas: record.installments,
    status: record.status,
    fonte: record.source,
    observacoes: record.notes,
    telefone: record.phone,
    email: record.email,
    mesa: record.table,
    dificuldadeMobilidade: record.mobilityDifficulty
  };
}

function groupBy(records, keyGetter) {
  const map = new Map();
  records.forEach((record) => {
    const key = keyGetter(record) || "Nao informado";
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(record);
  });
  return map;
}

function pct(value, target) {
  if (!target) return null;
  return Math.round((value / target) * 1000) / 10;
}

function comparableKey(value) {
  return String(value || "")
    .trim()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function sellerGoal(goals, seller, period, key) {
  const candidates = goals.filter((goal) => comparableKey(goal.seller) === comparableKey(seller));
  const exact = candidates.find((goal) => goal.date === key);
  if (exact) return exact;
  return candidates.find((goal) => goal.month === period) || null;
}

function dimensionGoal(goals, field, label, period) {
  const key = comparableKey(label);
  return goals.find((goal) => goal.month === period && comparableKey(goal[field]) === key) || null;
}

function typedDimensionGoal(goals, field, label, period, type) {
  const key = comparableKey(label);
  const typeKey = comparableKey(type);
  return goals.find((goal) => (
    goal.month === period
    && comparableKey(goal[field]) === key
    && comparableKey(goal.type) === typeKey
  )) || null;
}

function monthsFromYearStart(dateKey) {
  const [year, monthNumber] = String(dateKey || todayKey()).split("-").map(Number);
  if (!year || !monthNumber) return [];
  return Array.from({ length: monthNumber }, (_, index) => `${year}-${String(index + 1).padStart(2, "0")}`);
}

function ytdGoal(goals, matcher, months) {
  const revenueGoal = sum(
    goals.filter((goal) => months.includes(goal.month) && matcher(goal)),
    (goal) => goal.revenueGoal
  );
  return revenueGoal ? { revenueGoal } : null;
}

function sortLabels(labels) {
  return [...labels].filter(Boolean).sort((a, b) => a.localeCompare(b, "pt-BR"));
}

function topCounts(records, getter, limit = 3) {
  return [...groupBy(records, getter).entries()]
    .filter(([label]) => isMeaningfulValue(label))
    .map(([label, rows]) => ({ label, count: rows.length }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, "pt-BR"))
    .slice(0, limit);
}

function daysInMonth(month) {
  const [year, monthNumber] = month.split("-").map(Number);
  if (!year || !monthNumber) return 30;
  return new Date(year, monthNumber, 0).getDate();
}

function businessDaysInMonth(month) {
  const [year, monthNumber] = month.split("-").map(Number);
  if (!year || !monthNumber) return 26;
  const totalDays = daysInMonth(month);
  let businessDays = 0;
  for (let day = 1; day <= totalDays; day += 1) {
    const date = new Date(Date.UTC(year, monthNumber - 1, day, 12));
    if (date.getUTCDay() !== 0) businessDays += 1;
  }
  return businessDays || totalDays;
}

function businessDaysElapsed(month, key) {
  const [year, monthNumber] = month.split("-").map(Number);
  const selectedDay = Number(String(key || "").slice(8, 10));
  if (!year || !monthNumber || !selectedDay) return businessDaysInMonth(month);
  const limit = Math.min(selectedDay, daysInMonth(month));
  let businessDays = 0;
  for (let day = 1; day <= limit; day += 1) {
    const date = new Date(Date.UTC(year, monthNumber - 1, day, 12));
    if (date.getUTCDay() !== 0) businessDays += 1;
  }
  return businessDays;
}

function businessDaysRemaining(month, key) {
  const [year, monthNumber] = month.split("-").map(Number);
  const selectedDay = Number(String(key || "").slice(8, 10));
  if (!year || !monthNumber || !selectedDay) return businessDaysInMonth(month);
  const totalDays = daysInMonth(month);
  const startDay = Math.min(Math.max(selectedDay, 1), totalDays);
  let businessDays = 0;
  for (let day = startDay; day <= totalDays; day += 1) {
    const weekday = new Date(year, monthNumber - 1, day).getDay();
    if (weekday !== 0) businessDays += 1;
  }
  return Math.max(1, businessDays);
}

function isOnOrBeforeDateKey(record, key) {
  return record.dateKey && key && record.dateKey <= key;
}

const TEAM_CARD_NAME = "Equipe Sueds";
const TEAM_CARD_DISPLAY_NAME = "EQUIPE SUEDS";
const TEAM_SELLERS = ["Aline Nunes", "Lara Reis", "Amanda Melgaco", "Tatiana Vieira", "Julia Reche", "Emanoel Cesar"];
const STRATEGIC_CHANNEL_SELLERS = ["Site", "Operadoras", "OTAs", "Robo"];
const ROBOT_SALES_CUTOVER_MONTH = "2026-09";
const OFFICIAL_SALES_CHANNELS = [
  "SITE",
  "CENTRAL DE RESERVAS",
  "INDIVIDUAL",
  "BALCÃO",
  "GRUPOS",
  "RECEPÇÃO"
];
const ADDITIONAL_SALES_CHANNEL_FILTERS = [
  "Azul Viagens",
  "Booking",
  "Orinter Tour e Travel",
  "SITE SUEDS",
  "Cativa Operadora",
  "WebBeds - DU",
  "BestBuy Travel",
  "Incomum Viagens"
];
const HOTEL_OTHER_CHANNELS_GOAL_TYPE = "Hotel - Operadoras + OTAs";
const HOTEL_TOTAL_GOAL_TYPE = "Hotel - Total Geral";
const HOTEL_DIRECT_GOAL_TYPE = "Venda Direta";

function directHotelGoal(goals, label, period) {
  const hotelKey = comparableKey(label);
  const candidates = goals.filter((goal) => (
    goal.month === period
    && comparableKey(goal.hotel) === hotelKey
  ));

  return candidates.find((goal) => comparableKey(goal.type) === comparableKey(HOTEL_DIRECT_GOAL_TYPE))
    || candidates.find((goal) => !comparableKey(goal.type))
    || null;
}

function ytdDirectHotelGoal(goals, label, months) {
  const revenueGoal = sum(months, (period) => directHotelGoal(goals, label, period)?.revenueGoal || 0);
  return revenueGoal ? { revenueGoal } : null;
}

function isTeamCardName(value) {
  return comparableKey(value) === comparableKey(TEAM_CARD_NAME);
}

function sellerRankingSort(a, b) {
  const aIsTeam = isTeamCardName(a.name);
  const bIsTeam = isTeamCardName(b.name);
  if (aIsTeam !== bIsTeam) return aIsTeam ? -1 : 1;
  return b.salesMonth - a.salesMonth;
}

function displaySellerName(value) {
  return isTeamCardName(value) ? TEAM_CARD_DISPLAY_NAME : value;
}

function isBookingEngineChannel(value) {
  const key = comparableKey(value);
  return key.includes("booking engine") || key.includes("bookingengine")
    || key.includes("book engine") || key.includes("be mobile") || key.includes("be mobille");
}

function normalizeOfficialSalesChannel(value, record = {}, month = "") {
  const useHistoricalChannel = month === "2026-05" || month === "2026-06";
  const sourceValue = useHistoricalChannel
    ? (record.rawChannel || value || record.channel)
    : (value || record.channel || record.rawChannel);
  const key = comparableKey(sourceValue);
  if (!key || key === "selecione") return "";
  if (key === "afiliado") return "AFILIADO";
  if (key === "robo" || comparableKey(record.seller) === comparableKey("Robo")) return "Robo";

  if (useHistoricalChannel) {
    if (isBookingEngineChannel(sourceValue) || key === "site") return "SITE";
    if (key.includes("central de reservas")) return "CENTRAL DE RESERVAS";
    if (key.includes("particular") || key.includes("individual")) return "INDIVIDUAL";
    if (key.includes("balcao")) return "BALCÃO";
    if (key.includes("agencia") || key.includes("grupos")) return "GRUPOS";
    if (key.includes("recepcao")) return "RECEPÇÃO";
    return "";
  }

  if (comparableKey(record.seller) === comparableKey("Site")) return "SITE";
  if (isBookingEngineChannel(sourceValue) || key === "site") return "SITE";
  if (key.includes("central de reservas") || key.includes("whatsapp")) return "CENTRAL DE RESERVAS";
  if (key.includes("particular") || key.includes("individual")) return "INDIVIDUAL";
  if (key.includes("balcao")) return "BALCÃO";
  if (key.includes("agencia") || key.includes("grupos")) return "GRUPOS";
  if (key.includes("recepcao")) return "RECEPÇÃO";
  return "";
}

function isImportedSiteSale(record) {
  return !record.seller
    && comparableKey(normalizeOfficialSalesChannel(record.channel, record, record.monthKey)) === comparableKey("SITE");
}

function buildCartRecoveryMetrics(carts, period = {}) {
  const today = period.date || todayKey();
  const month = period.month || today.slice(0, 7);
  const monthCarts = carts.filter((cart) => cart.monthKey === month);

  function metricsForSeller(seller) {
    const sellerCarts = monthCarts.filter((cart) => comparableKey(cart.responsible) === comparableKey(seller));
    return metricsFromCarts(seller, sellerCarts);
  }

  function metricsFromCarts(name, sellerCarts) {
    const contacted = sellerCarts.filter((cart) => cart.contacted);
    const recovered = contacted.filter((cart) => comparableKey(cart.status).includes("recuperado") && !comparableKey(cart.status).includes("nao recuperado"));
    const lost = contacted.filter((cart) => comparableKey(cart.status).includes("nao recuperado"));

    return {
      name,
      contacted: contacted.length,
      recovered: recovered.length,
      lost: lost.length,
      pending: Math.max(0, contacted.length - recovered.length - lost.length),
      recoveryPct: pct(recovered.length, contacted.length),
      statusBreakdown: topCounts(contacted, (cart) => cart.status, 4),
      lossReasons: topCounts(lost, (cart) => cart.lossReason, 3)
    };
  }

  const teamMetrics = TV_SELLER_ORDER
    .filter((seller) => TEAM_SELLERS.includes(seller))
    .map(metricsForSeller);
  const teamCarts = monthCarts.filter((cart) => TEAM_SELLERS.some((seller) => comparableKey(cart.responsible) === comparableKey(seller)));

  return [
    ...teamMetrics,
    metricsFromCarts(TEAM_CARD_NAME, teamCarts)
  ];
}

function buildAsksuiteMetrics(asksuite, period = {}) {
  const today = period.date || todayKey();
  const month = period.month || today.slice(0, 7);
  const monthRows = asksuite.filter((row) => (
    row.monthKey === month && row.monthKey < ROBOT_SALES_CUTOVER_MONTH
  ));

  function rowsForSellerPeriod(seller) {
    const rows = monthRows.filter((row) => comparableKey(row.seller) === comparableKey(seller));
    if (rows.length <= 1) return rows;

    const monthlyTotals = rows
      .filter((row) => row.isMonthlyTotal)
      .sort((a, b) => {
        const scoreA = a.attendances + a.opportunities + a.sales + a.revenue;
        const scoreB = b.attendances + b.opportunities + b.sales + b.revenue;
        return scoreB - scoreA;
      });
    if (monthlyTotals.length) return [monthlyTotals[0]];

    const monthEnd = `${month}-${String(daysInMonth(month)).padStart(2, "0")}`;
    const maxDate = rows.reduce((latest, row) => row.dateKey > latest ? row.dateKey : latest, "");
    const candidates = rows
      .filter((row) => {
        const hasMeaningfulTotal = row.attendances >= 20 || row.opportunities >= 10 || row.sales > 0 || row.revenue > 0;
        const isMonthClosingRow = row.dateKey === monthEnd || (row.dateKey === maxDate && Number(row.dateKey.slice(8, 10)) >= 28);
        return hasMeaningfulTotal && isMonthClosingRow;
      })
      .sort((a, b) => {
        const scoreA = a.attendances + a.opportunities + a.sales + a.revenue;
        const scoreB = b.attendances + b.opportunities + b.sales + b.revenue;
        return scoreB - scoreA;
      });

    return candidates.length ? [candidates[0]] : rows;
  }

  function metricsFromRows(name, rows) {
    const attendances = sum(rows, (row) => row.attendances);
    const opportunities = sum(rows, (row) => row.opportunities);
    const sales = sum(rows, (row) => row.sales);
    const revenue = sum(rows, (row) => row.revenue);

    return {
      name,
      attendances,
      opportunities,
      sales,
      revenue,
      chatConvPct: pct(opportunities, attendances),
      salesConvPct: pct(sales, opportunities)
    };
  }

  const sellerMetrics = TEAM_SELLERS.map((seller) => {
    const rows = rowsForSellerPeriod(seller);
    return metricsFromRows(seller, rows);
  });
  const teamRows = TEAM_SELLERS.flatMap((seller) => rowsForSellerPeriod(seller));

  return [
    ...sellerMetrics,
    metricsFromRows(TEAM_CARD_NAME, teamRows)
  ];
}

function eventTicketProduct(record) {
  const hotel = String(record.hotel || "").trim();
  if (/^(ingresso natal|pista reveillon|vip reveillon|mesa fechada(?: vip)? reveillon)$/.test(comparableKey(hotel))) return hotel;

  const roomType = String(record.roomType || "").trim();
  const key = comparableKey(roomType);
  if (/ingresso.*natal|natal.*ingresso/.test(key)) return roomType;
  if (key.includes("reveillon") && /(?:pista|vip|mesa)/.test(key)) return roomType;
  return "";
}

function isEventTicket(record) {
  return Boolean(eventTicketProduct(record));
}

function ticketQuantity(record) {
  return parseNumber(record.adults) + parseNumber(record.children);
}

function buildMetrics(records, goals, period = {}) {
  const today = period.date || todayKey();
  const requestedMonth = period.month || today.slice(0, 7);
  const isYearToDate = requestedMonth === "ytd";
  const month = requestedMonth;
  const activeMonth = isYearToDate ? today.slice(0, 7) : month;
  const ytdStart = `${today.slice(0, 4)}-01-01`;
  const ytdMonths = isYearToDate ? monthsFromYearStart(today) : [month];
  const selectedDay = period.day || "";
  const goalDate = selectedDay || today;
  const selectedHotel = period.hotel || "";
  const selectedChannel = period.channel || "";
  const selectedDirectChannel = comparableKey(selectedChannel) === comparableKey("SITE SUEDS")
    ? "SITE"
    : selectedChannel;
  const channelLabelForRecord = (record) => normalizeOfficialSalesChannel(record.channel, record, record.monthKey || activeMonth);
  const ticketRecords = records.filter((record) => isEventTicket(record)
    && comparableKey(record.status) === "confirmada"
    && (period.ticketScope === "all"
      ? Boolean(record.dateKey) && record.dateKey <= today
      : isYearToDate ? record.dateKey >= ytdStart && record.dateKey <= today : record.monthKey === month)
    && (!selectedDay || record.dateKey === selectedDay)
    && (!selectedHotel || comparableKey(record.hotel) === comparableKey(selectedHotel))
    && (!selectedDirectChannel || comparableKey(channelLabelForRecord(record)) === comparableKey(selectedDirectChannel)));
  const confirmed = records.filter((record) => !isEventTicket(record) && isCountedSaleStatus(record));
  const rawMonthRecords = confirmed.filter((record) => {
    if (isYearToDate) return record.dateKey >= ytdStart && record.dateKey <= today;
    return record.monthKey === month;
  });
  const hasHistoricalMayBase = rawMonthRecords.some((record) => record.monthKey === "2026-05" && comparableKey(record.source).includes("historico"));
  const monthRecords = hasHistoricalMayBase
    ? rawMonthRecords.filter((record) => record.monthKey !== "2026-05" || comparableKey(record.source).includes("historico"))
    : rawMonthRecords;
  const filteredRecords = monthRecords.filter((record) => {
    const matchesDay = !selectedDay || record.dateKey === selectedDay;
    const matchesHotel = !selectedHotel || comparableKey(record.hotel) === comparableKey(selectedHotel);
    const matchesChannel = !selectedDirectChannel || comparableKey(channelLabelForRecord(record)) === comparableKey(selectedDirectChannel);
    return matchesDay && matchesHotel && matchesChannel;
  });
  const summaryRecords = comparableKey(selectedChannel) === comparableKey("SITE")
    ? filteredRecords
    : filteredRecords.filter((record) => !isImportedSiteSale(record));
  const todayRecords = summaryRecords.filter((record) => record.dateKey === today);
  const selectedSummaryDayRecords = selectedDay ? summaryRecords : todayRecords;
  const monthToDateRecords = summaryRecords.filter((record) => isOnOrBeforeDateKey(record, goalDate));
  const managerTodayRecords = filteredRecords.filter((record) => record.dateKey === today);
  const selectedManagerDayRecords = selectedDay ? filteredRecords : managerTodayRecords;
  const managerMonthToDateRecords = filteredRecords.filter((record) => isOnOrBeforeDateKey(record, goalDate));
  const workdaysInMonth = isYearToDate ? businessDaysElapsed(activeMonth, goalDate) : businessDaysInMonth(month);
  const workdaysElapsed = isYearToDate ? workdaysInMonth : businessDaysElapsed(month, goalDate);
  const workdaysRemaining = isYearToDate ? 1 : businessDaysRemaining(month, goalDate);

  const sellerNames = new Set([
    ...ticketRecords.map((record) => record.seller).filter(Boolean),
    ...filteredRecords.map((record) => record.seller).filter(Boolean),
    ...goals.filter((goal) => ytdMonths.includes(goal.month) || goal.date === goalDate).map((goal) => goal.seller).filter(Boolean)
  ]);

  const recordsBySeller = groupBy(filteredRecords, (record) => record.seller);
  let sellers = [...sellerNames]
    .map((seller) => {
      const allSellerRecords = recordsBySeller.get(seller) || [];
      const sellerRecords = comparableKey(seller) === comparableKey("Robo")
        ? allSellerRecords.filter((record) => (
          isYearToDate
            ? record.monthKey >= ROBOT_SALES_CUTOVER_MONTH
            : month >= ROBOT_SALES_CUTOVER_MONTH
        ))
        : allSellerRecords;
      const dayRecords = selectedDay ? sellerRecords : sellerRecords.filter((record) => record.dateKey === today);
      const mtdRecords = sellerRecords.filter((record) => isOnOrBeforeDateKey(record, goalDate));
      const beforeGoalDateRecords = sellerRecords.filter((record) => record.dateKey && goalDate && record.dateKey < goalDate);
      const goal = isYearToDate
        ? ytdGoal(goals, (item) => comparableKey(item.seller) === comparableKey(seller), ytdMonths)
        : sellerGoal(goals, seller, month, goalDate);
      const dayRevenue = sum(dayRecords, (record) => record.total);
      const mtdRevenue = sum(mtdRecords, (record) => record.total);
      const salesBeforeGoalDate = sum(beforeGoalDateRecords, (record) => record.total);
      const monthRevenue = mtdRevenue;
      const monthlyGoal = goal?.revenueGoal || 0;
      const baseDailyGoal = monthlyGoal ? monthlyGoal / workdaysInMonth : 0;
      const dailyGoal = isYearToDate
        ? baseDailyGoal
        : Math.max(0, monthlyGoal - salesBeforeGoalDate) / workdaysRemaining;
      const mtdGoal = baseDailyGoal * workdaysElapsed;

      return {
        name: seller,
        ticketQuantity: sum(ticketRecords.filter((record) => record.seller === seller), ticketQuantity),
        ticketSales: sum(ticketRecords.filter((record) => record.seller === seller), (record) => record.total),
        salesToday: dayRevenue,
        salesMtd: mtdRevenue,
        salesMonth: monthRevenue,
        reservationsToday: dayRecords.length,
        reservationsMtd: mtdRecords.length,
        reservationsMonth: sellerRecords.length,
        dailyGoal,
        mtdGoal,
        monthlyGoal,
        dailyGoalPct: pct(dayRevenue, dailyGoal),
        mtdGoalPct: pct(mtdRevenue, mtdGoal),
        monthlyGoalPct: pct(monthRevenue, monthlyGoal)
      };
    })
    .sort(sellerRankingSort);

  const teamCard = sellers.find((seller) => seller.name === TEAM_CARD_NAME);
  if (teamCard) {
    const teamSellers = sellers.filter((seller) => TEAM_SELLERS.includes(seller.name));
    const teamSalesToday = sum(teamSellers, (seller) => seller.salesToday);
    const teamSalesMtd = sum(teamSellers, (seller) => seller.salesMtd);
    const teamSalesMonth = sum(teamSellers, (seller) => seller.salesMonth);
    const teamReservationsToday = sum(teamSellers, (seller) => seller.reservationsToday);
    const teamReservationsMtd = sum(teamSellers, (seller) => seller.reservationsMtd);
    const teamReservationsMonth = sum(teamSellers, (seller) => seller.reservationsMonth);
    const teamMonthlyGoal = teamCard.monthlyGoal || sum(teamSellers, (seller) => seller.monthlyGoal);
    const teamBaseDailyGoal = teamMonthlyGoal ? teamMonthlyGoal / workdaysInMonth : 0;
    const teamMtdGoal = teamBaseDailyGoal * workdaysElapsed;
    const teamDailyGoal = isYearToDate
      ? teamMonthlyGoal / workdaysInMonth
      : Math.max(0, teamMonthlyGoal - teamSalesMonth) / workdaysRemaining;
    teamCard.salesToday = teamSalesToday;
    teamCard.salesMtd = teamSalesMtd;
    teamCard.salesMonth = teamSalesMonth;
    teamCard.reservationsToday = teamReservationsToday;
    teamCard.reservationsMtd = teamReservationsMtd;
    teamCard.reservationsMonth = teamReservationsMonth;
    teamCard.ticketQuantity = sum(teamSellers, (seller) => seller.ticketQuantity);
    teamCard.ticketSales = sum(teamSellers, (seller) => seller.ticketSales);
    teamCard.dailyGoal = teamDailyGoal;
    teamCard.mtdGoal = teamMtdGoal;
    teamCard.monthlyGoal = teamMonthlyGoal;
    teamCard.dailyGoalPct = pct(teamSalesToday, teamDailyGoal);
    teamCard.mtdGoalPct = pct(teamSalesMtd, teamMtdGoal);
    teamCard.monthlyGoalPct = pct(teamSalesMonth, teamMonthlyGoal);
  }

  sellers = sellers.sort(sellerRankingSort).map((seller) => ({
    ...seller,
    name: displaySellerName(seller.name)
  }));
  const teamSummarySeller = sellers.find((seller) => isTeamCardName(seller.name));

  const channelLabels = new Set([
    ...OFFICIAL_SALES_CHANNELS,
    "Robo",
    "AFILIADO",
    ...goals
      .filter((goal) => ytdMonths.includes(goal.month) && goal.channel)
      .map((goal) => normalizeOfficialSalesChannel(goal.channel, {}, goal.month || activeMonth))
      .filter(Boolean)
  ]);

  const { isAffiliate, CUTOVER } = require("./lib/sales-routing");
  const affiliateTickets = ticketRecords.filter((record) => (
    isAffiliate(record.rawChannel || record.channel)
    && record.monthKey >= CUTOVER
    && (isYearToDate ? record.dateKey >= ytdStart : record.monthKey === month)
  ));
  const recordsByChannel = groupBy([...filteredRecords, ...affiliateTickets], channelLabelForRecord);
  const channels = [...channelLabels]
    .map((label) => {
      const rows = recordsByChannel.get(label) || [];
      const goal = isYearToDate
        ? ytdGoal(goals, (item) => comparableKey(normalizeOfficialSalesChannel(item.channel, {}, item.month || activeMonth)) === comparableKey(label), ytdMonths)
        : goals.find((item) => item.month === month && comparableKey(normalizeOfficialSalesChannel(item.channel, {}, month)) === comparableKey(label));
      const value = sum(rows, (record) => record.total);
      const mtdRevenue = sum(rows.filter((record) => isOnOrBeforeDateKey(record, goalDate)), (record) => record.total);
      const monthlyGoal = goal?.revenueGoal || 0;
      const mtdGoal = monthlyGoal ? monthlyGoal / workdaysInMonth * workdaysElapsed : 0;
      return {
        label,
        value,
        reservations: rows.length,
        monthlyGoal,
        monthlyGoalPct: pct(value, monthlyGoal),
        projectionPct: pct(mtdRevenue, mtdGoal)
      };
    })
    .sort((a, b) => OFFICIAL_SALES_CHANNELS.indexOf(a.label) - OFFICIAL_SALES_CHANNELS.indexOf(b.label));
  const selectedChannelMetrics = selectedDirectChannel
    ? channels.find((channel) => comparableKey(channel.label) === comparableKey(selectedDirectChannel))
    : null;
  const siteChannelMetrics = channels.find((channel) => comparableKey(channel.label) === comparableKey("SITE"));
  const managerMonthlyGoal = selectedChannel
    ? selectedChannelMetrics?.monthlyGoal || 0
    : (teamSummarySeller?.monthlyGoal || 0) + (siteChannelMetrics?.monthlyGoal || 0);

  const hotelLabels = new Set([
    ...filteredRecords.map((record) => record.hotel).filter(Boolean),
    ...goals.filter((goal) => ytdMonths.includes(goal.month) && goal.hotel).map((goal) => goal.hotel)
  ]);

  // Hotel performance combines team and imported Site sales. Team summaries and
  // seller rankings continue to use summaryRecords, which excludes Site sales.
  const recordsByHotel = groupBy(filteredRecords, (record) => record.hotel);
  const hotels = [...hotelLabels]
    .map((label) => {
      const rows = recordsByHotel.get(label) || [];
      const goal = isYearToDate
        ? ytdDirectHotelGoal(goals, label, ytdMonths)
        : directHotelGoal(goals, label, month);
      const otherChannelsGoal = isYearToDate
        ? ytdGoal(goals, (item) => (
          comparableKey(item.hotel) === comparableKey(label)
          && comparableKey(item.type) === comparableKey(HOTEL_OTHER_CHANNELS_GOAL_TYPE)
        ), ytdMonths)
        : typedDimensionGoal(goals, "hotel", label, month, HOTEL_OTHER_CHANNELS_GOAL_TYPE);
      const totalGoal = isYearToDate
        ? ytdGoal(goals, (item) => (
          comparableKey(item.hotel) === comparableKey(label)
          && comparableKey(item.type) === comparableKey(HOTEL_TOTAL_GOAL_TYPE)
        ), ytdMonths)
        : typedDimensionGoal(goals, "hotel", label, month, HOTEL_TOTAL_GOAL_TYPE);
      const value = sum(rows, (record) => record.total);
      const mtdRevenue = sum(rows.filter((record) => isOnOrBeforeDateKey(record, goalDate)), (record) => record.total);
      const siteRows = rows.filter((record) => comparableKey(channelLabelForRecord(record)) === comparableKey("SITE"));
      const siteMtdRevenue = sum(siteRows.filter((record) => isOnOrBeforeDateKey(record, goalDate)), (record) => record.total);
      const monthlyGoal = goal?.revenueGoal || 0;
      const mtdGoal = monthlyGoal ? monthlyGoal / workdaysInMonth * workdaysElapsed : 0;
      return {
        label,
        value,
        reservations: rows.length,
        monthlyGoal,
        monthlyGoalPct: pct(value, monthlyGoal),
        projectionPct: pct(mtdRevenue, mtdGoal),
        mtdValue: mtdRevenue,
        siteValue: sum(siteRows, (record) => record.total),
        siteReservations: siteRows.length,
        siteMtdValue: siteMtdRevenue,
        otherChannelsMonthlyGoal: otherChannelsGoal?.revenueGoal || 0,
        combinedMonthlyGoal: totalGoal?.revenueGoal || 0
      };
    })
    .sort((a, b) => b.value - a.value);

  const dailySales = [...groupBy(summaryRecords, (record) => record.dateKey).entries()]
    .map(([date, rows]) => ({
      date,
      sales: sum(rows, (record) => record.total),
      received: sum(rows, (record) => record.received),
      remaining: sum(rows, (record) => record.remaining),
      reservations: rows.length,
      paymentMethods: uniqueSummary(rows, (record) => record.paymentMethod),
      installments: uniqueSummary(rows, (record) => record.installments),
      statuses: uniqueSummary(rows, (record) => record.status),
      notes: uniqueSummary(rows, (record) => record.notes)
    }))
    .sort((a, b) => a.date.localeCompare(b.date));

  const detailedSales = filteredRecords
    .slice()
    .sort((a, b) => a.dateKey.localeCompare(b.dateKey) || a.reservationCode.localeCompare(b.reservationCode))
    .map((record) => salesDetailRow(record, channelLabelForRecord));
  const advancePurchaseWithoutGroups = filteredRecords.filter((record) => (
    comparableKey(channelLabelForRecord(record)) !== comparableKey("GRUPOS")
  ));

  return {
    generatedAt: new Date().toISOString(),
    period: {
      today,
      month,
      ticketScope: period.ticketScope === "all" ? "all" : "month",
      day: selectedDay,
      hotel: selectedHotel,
      channel: selectedChannel,
      goalProgressPct: workdaysInMonth ? workdaysElapsed / workdaysInMonth * 100 : null
    },
    filters: {
      selectedDay,
      selectedHotel,
      selectedChannel,
      days: sortLabels(new Set(monthRecords.map((record) => record.dateKey))),
      hotels: sortLabels(new Set(monthRecords.map((record) => record.hotel))),
      channels: [...OFFICIAL_SALES_CHANNELS, ...ADDITIONAL_SALES_CHANNEL_FILTERS, "Robo", "AFILIADO"]
    },
    summary: {
      salesToday: sum(selectedSummaryDayRecords, (record) => record.total),
      salesMtd: sum(monthToDateRecords, (record) => record.total),
      salesMonth: sum(summaryRecords, (record) => record.total),
      receivedMonth: sum(summaryRecords, (record) => record.received),
      remainingMonth: sum(summaryRecords, (record) => record.remaining),
      reservationsToday: selectedSummaryDayRecords.length,
      reservationsMonth: summaryRecords.length,
      dailyGoal: teamSummarySeller?.dailyGoal || 0,
      monthlyGoal: teamSummarySeller?.monthlyGoal || 0,
      ticketAverageMonth: summaryRecords.length ? sum(summaryRecords, (record) => record.total) / summaryRecords.length : 0
    },
    managerSummary: {
      salesToday: sum(selectedManagerDayRecords, (record) => record.total),
      salesMtd: sum(managerMonthToDateRecords, (record) => record.total),
      salesMonth: sum(filteredRecords, (record) => record.total),
      receivedMonth: sum(filteredRecords, (record) => record.received),
      remainingMonth: sum(filteredRecords, (record) => record.remaining),
      reservationsToday: selectedManagerDayRecords.length,
      reservationsMonth: filteredRecords.length,
      dailyGoal: teamSummarySeller?.dailyGoal || 0,
      monthlyGoal: managerMonthlyGoal,
      ticketAverageMonth: filteredRecords.length ? sum(filteredRecords, (record) => record.total) / filteredRecords.length : 0
    },
    sellers,
    channels,
    hotels,
    advancePurchase: {
      withGroups: buildAdvancePurchase(filteredRecords),
      withoutGroups: buildAdvancePurchase(advancePurchaseWithoutGroups)
    },
    dailySales,
    detailedTickets: ticketRecords.map((record) => ({
      ...salesDetailRow(record, channelLabelForRecord),
      canal: require("./lib/sales-routing").isAffiliate(record.rawChannel || record.channel) ? "AFILIADO" : channelLabelForRecord(record),
      afiliado: record.affiliate || (require("./lib/sales-routing").isAffiliate(record.rawChannel || record.channel) ? "Não informado" : ""),
      hotel: eventTicketProduct(record),
      adultos: parseNumber(record.adults),
      criancas: parseNumber(record.children),
      quantidade: ticketQuantity(record)
    })),
    detailedSales
  };
}

function buildOtherChannelsMetrics(records, period = {}, juniperRows = [], cvcRows = []) {
  const today = period.date || todayKey();
  const requestedMonth = period.month || today.slice(0, 7);
  const isYearToDate = requestedMonth === "ytd";
  const ytdStart = `${today.slice(0, 4)}-01-01`;
  const selectedDay = period.day || "";
  const selectedHotel = period.hotel || "";
  const selectedChannel = period.channel || "";

  const channelLabel = (record) => {
    const label = record.rawChannel || record.channel || "Não informado";
    const key = comparableKey(label);
    if (comparableKey(record.source) === "juniper" && key === comparableKey("Azul Viagens")) {
      return "Azul Viagens (Via Juniper)";
    }
    return key.includes("booking engine") || key.includes("be mobile")
      ? "SITE SUEDS"
      : label;
  };

  const filteredRecords = records.filter((record) => {
    if (!isCountedSaleStatus(record)) return false;
    const matchesPeriod = isYearToDate
      ? record.dateKey >= ytdStart && record.dateKey <= today
      : record.monthKey === requestedMonth;
    const matchesDay = !selectedDay || record.dateKey === selectedDay;
    const matchesHotel = !selectedHotel || comparableKey(record.hotel) === comparableKey(selectedHotel);
    const matchesChannel = !selectedChannel || comparableKey(channelLabel(record)) === comparableKey(selectedChannel);
    return matchesPeriod && matchesDay && matchesHotel && matchesChannel;
  });
  const isExcludedFromDisplayedTotal = (label) => {
    const key = comparableKey(label);
    return key === comparableKey("SITE SUEDS") || key === comparableKey("CENTRAL DE RESERVAS");
  };
  const hasDetailedJuniper = filteredRecords.some((record) => (
    comparableKey(channelLabel(record)) === comparableKey("Azul Viagens (Via Juniper)")
  ));
  // August remains on the historical manual totals. Once detailed Juniper
  // rows exist in the sales sheet, they replace the manual fallback so the
  // same source is never counted twice.
  const juniperByHotel = requestedMonth === "2026-08" && !hasDetailedJuniper
    ? juniperRows
      .map((row) => ({
        hotel: normalizeHotelName(row?.[0] || ""),
        value: parseNumber(row?.[1])
      }))
      .filter((row) => row.hotel && row.value)
    : [];
  const juniperTotalSales = sum(juniperByHotel, (row) => row.value);
  const cvcByHotel = requestedMonth === "2026-08"
    ? cvcRows
      .map((row) => ({ hotel: normalizeHotelName(row?.[0] || ""), value: parseNumber(row?.[1]) }))
      .filter((row) => row.hotel && row.value)
    : [];
  const cvcTotalSales = sum(cvcByHotel, (row) => row.value);
  const grossTotalSales = sum(filteredRecords, (record) => record.total) + juniperTotalSales + cvcTotalSales;
  const excludedTotalSales = sum(
    filteredRecords.filter((record) => isExcludedFromDisplayedTotal(channelLabel(record))),
    (record) => record.total
  );
  const totalSales = grossTotalSales - excludedTotalSales;
  const hotelLabels = [
    ...OPERATIONAL_HOTEL_ORDER,
    ...filteredRecords
      .map((record) => record.hotel)
      .filter((hotel) => hotel && !OPERATIONAL_HOTEL_ORDER.some((label) => comparableKey(label) === comparableKey(hotel)))
  ];
  const uniqueHotelLabels = [...new Map(hotelLabels.map((label) => [comparableKey(label), label])).values()];
  const recordsByChannel = groupBy(filteredRecords, channelLabel);
  let channels = [...recordsByChannel.entries()]
    .map(([label, rows]) => {
      const value = sum(rows, (record) => record.total);
      return {
        label,
        excludedFromTotal: isExcludedFromDisplayedTotal(label),
        reservations: rows.length,
        value,
        sharePct: grossTotalSales ? (value / grossTotalSales) * 100 : 0,
        hotels: uniqueHotelLabels.map((hotel) => {
          const hotelRows = rows.filter((record) => comparableKey(record.hotel) === comparableKey(hotel));
          return {
            label: hotel,
            reservations: hotelRows.length,
            value: sum(hotelRows, (record) => record.total)
          };
        })
      };
    })
      .sort((a, b) => b.value - a.value || a.label.localeCompare(b.label, "pt-BR"));

  if (cvcByHotel.length) {
    const cvc = channels.find((channel) => comparableKey(channel.label).includes("cvc"));
    const cvcChannel = cvc || {
      label: "CVC Viagens",
      excludedFromTotal: false,
      reservations: null,
      value: 0,
      sharePct: 0,
      hotels: uniqueHotelLabels.map((hotel) => ({ label: hotel, reservations: null, value: 0 }))
    };
    cvcChannel.hotels = uniqueHotelLabels.map((hotel) => ({
      label: hotel,
      reservations: null,
      value: (cvc?.hotels?.find((item) => comparableKey(item.label) === comparableKey(hotel))?.value || 0)
        + cvcByHotel.filter((row) => comparableKey(row.hotel) === comparableKey(hotel)).reduce((total, row) => total + row.value, 0)
    }));
    cvcChannel.value = sum(cvcChannel.hotels, (hotel) => hotel.value);
    cvcChannel.reservations = null;
    cvcChannel.sharePct = grossTotalSales ? (cvcChannel.value / grossTotalSales) * 100 : 0;
    if (!cvc) channels.push(cvcChannel);
  }

  channels.sort((a, b) => b.value - a.value || a.label.localeCompare(b.label, "pt-BR"));

  const detailedJuniper = channels.find((channel) => (
    comparableKey(channel.label) === comparableKey("Azul Viagens (Via Juniper)")
  ));
  if (detailedJuniper || juniperByHotel.length) {
    const azul = channels.find((channel) => comparableKey(channel.label) === comparableKey("Azul Viagens"));
    const azulHotels = azul?.hotels || uniqueHotelLabels.map((hotel) => ({ label: hotel, reservations: 0, value: 0 }));
    const juniperChannel = detailedJuniper || {
      label: "Azul Viagens (Via Juniper)",
      excludedFromTotal: false,
      reservations: null,
      value: juniperTotalSales,
      sharePct: 0,
      hotels: uniqueHotelLabels.map((hotel) => ({
        label: hotel,
        reservations: null,
        value: juniperByHotel
          .filter((row) => comparableKey(row.hotel) === comparableKey(hotel))
          .reduce((total, row) => total + row.value, 0)
      }))
    };
    if (detailedJuniper) channels.splice(channels.indexOf(detailedJuniper), 1);
    const azulTotal = {
      label: "Azul Viagens Total",
      excludedFromTotal: true,
      summaryOnly: true,
      reservations: null,
      value: (azul?.value || 0) + juniperChannel.value,
      sharePct: 0,
      hotels: uniqueHotelLabels.map((hotel) => ({
        label: hotel,
        reservations: null,
        value: (azulHotels.find((item) => comparableKey(item.label) === comparableKey(hotel))?.value || 0)
          + juniperChannel.hotels.find((item) => comparableKey(item.label) === comparableKey(hotel)).value
      }))
    };
    const combinedAzulShare = grossTotalSales ? (azulTotal.value / grossTotalSales) * 100 : 0;
    // Show the combined participation only once, on the total row, as a
    // visually merged cell for the three Azul rows.
    if (azul) azul.sharePct = null;
    juniperChannel.sharePct = null;
    azulTotal.sharePct = combinedAzulShare;
    // Rank the grouped Azul rows by their combined sales, not only Omnibees.
    // The summary remains display-only and never contributes to totals.
    if (azul) channels.splice(channels.indexOf(azul), 1);
    const groupIndex = channels.findIndex((channel) =>
      channel.value < azulTotal.value || (channel.value === azulTotal.value
        && channel.label.localeCompare("Azul Viagens", "pt-BR") > 0));
    channels.splice(groupIndex < 0 ? channels.length : groupIndex, 0,
      ...(azul ? [azul] : []), juniperChannel, azulTotal);
  }

  return {
    totalSales,
    reservations: filteredRecords.length,
    ticketAverage: filteredRecords.length ? grossTotalSales / filteredRecords.length : 0,
    channelCount: channels.length,
    days: sortLabels(new Set(filteredRecords.map((record) => record.dateKey).filter(Boolean))),
    hotels: uniqueHotelLabels,
    channels
  };
}

function buildManagerPayload(metrics) {
  const teamSeller = (metrics.sellers || []).find((seller) => isTeamCardName(seller.name));
  const managerSummary = metrics.managerSummary || metrics.summary;
  const filters = {
    ...metrics.filters,
    days: sortLabels(new Set([
      ...(metrics.filters?.days || []),
      ...(metrics.otherChannels?.days || [])
    ]))
  };
  return {
    audience: "gestores",
    generatedAt: metrics.generatedAt,
    period: metrics.period,
    summary: {
      ...managerSummary,
      salesToday: teamSeller?.salesToday ?? metrics.summary.salesToday,
      reservationsToday: teamSeller?.reservationsToday ?? metrics.summary.reservationsToday
    },
    filters,
    sellers: metrics.sellers,
    strategicChannels: metrics.sellers.filter((seller) => (
      STRATEGIC_CHANNEL_SELLERS.includes(seller.name) &&
      comparableKey(seller.name) !== comparableKey("Robo")
    )),
    channels: metrics.channels,
    hotels: metrics.hotels,
    advancePurchase: metrics.advancePurchase,
    dailySales: metrics.dailySales,
    detailedSales: metrics.detailedSales,
    otherChannels: metrics.otherChannels,
    analytics: metrics.analytics || null
  };
}

function biReportsAccess(req, url, environment = "bi_relatorios") {
  if (req.portalProfile?.roles?.includes("admin_geral") || req.portalProfile?.environments?.includes(environment)) return true;
  return !GESTORES_ACCESS_TOKEN || hasManagerAccess(req, url);
}

function isKpiSiteOrigin(value) {
  const key = comparableKey(value);
  return isBookingEngineChannel(value) || /^site(?:$|[\s_-])/.test(key);
}

function normalizeKpiChannel(value) {
  const raw = String(value || "").trim();
  const key = comparableKey(raw);
  if (isKpiSiteOrigin(raw)) return "Reserva Direta";
  const mappings = [
    [/^central de (?:vendas|reservas)$/, "Reserva Direta"],
    [/^cr solucoes$/, "Reserva Direta"],
    [/^grupos reservas?$/, "Reserva Direta"],
    [/^walk[ -]?in$/, "Reserva Direta"],
    [/azul viagens/, "Azul Viagens"],
    [/^cvc\b/, "CVC"],
    [/^orinter\b/, "Orinter Tour e Travel"],
    [/^decolar/, "Decolar"],
    [/^cativa turismo/, "Cativa Operadora"],
    [/^frt operadora/, "FRT Operadora de Turismo"],
    [/^incomum turismo/, "Incomum Viagens"],
    [/^trend viagens/, "Trend Dynamics"],
    [/^airbnb/, "Airbnb"]
  ];
  return mappings.find(([pattern]) => pattern.test(key))?.[1] || raw || "Não informado";
}

function kpiDateKey(value) {
  if (!value) return "";
  if (typeof value === "number") {
    const parsed = new Date(Date.UTC(1899, 11, 30 + value));
    return Number.isNaN(parsed.getTime()) ? "" : parsed.toISOString().slice(0, 10);
  }
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? "" : dateKey(value);
  const text = String(value).trim();
  const iso = text.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const br = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (br) return `${br[3]}-${br[2].padStart(2, "0")}-${br[1].padStart(2, "0")}`;
  const parsed = parseDate(value);
  return parsed ? dateKey(parsed) : "";
}

function kpiDateWithDelta(value, deltaYears) {
  const sourceKey = kpiDateKey(value);
  if (!sourceKey) return { date: null, key: "", display: "" };
  const shiftedKey = shiftDateYear(sourceKey, deltaYears);
  const [year, month, day] = shiftedKey.split("-");
  return {
    date: new Date(`${shiftedKey}T12:00:00-03:00`),
    key: shiftedKey,
    display: `${day}/${month}/${year}`
  };
}

function kpiDateWithReference(value, deltaYears, reference) {
  const text = String(value || "").trim();
  const withoutYear = text.match(/^(\d{1,2})\/(\d{1,2})$/);
  if (!withoutYear || !reference?.key) return kpiDateWithDelta(value, deltaYears);

  let year = Number(reference.key.slice(0, 4));
  const month = withoutYear[2].padStart(2, "0");
  const day = withoutYear[1].padStart(2, "0");
  let inferredKey = `${year}-${month}-${day}`;
  const referenceMonth = Number(reference.key.slice(5, 7));
  const inferredMonth = Number(month);
  if (inferredMonth < referenceMonth) {
    year += 1;
    inferredKey = `${year}-${month}-${day}`;
  }
  return {
    date: new Date(`${inferredKey}T12:00:00-03:00`),
    key: inferredKey,
    display: `${day}/${month}/${year}`
  };
}

function kpiObjectsFromColumnRanges(columnRanges = []) {
  const [identityRows = [], stayRows = [], roomRows = [], saleDateRows = [], totalRows = [], currentRows = []] = columnRanges;
  const rowCount = Math.max(identityRows.length, stayRows.length, roomRows.length, saleDateRows.length, totalRows.length);
  const objects = [];

  for (let index = 1; index < rowCount; index += 1) {
    const identity = identityRows[index] || [];
    const stay = stayRows[index] || [];
    const room = roomRows[index] || [];
    const saleDate = saleDateRows[index] || [];
    const total = totalRows[index] || [];
    const item = {
      Hotel: identity[0] ?? "",
      Origem: identity[2] ?? "",
      Reserva: identity[3] ?? "",
      IN: stay[0] ?? "",
      OUT: stay[1] ?? "",
      "Diária": stay[2] ?? "",
      Apto: room[0] ?? "",
      Localizador: room[1] ?? "",
      Status: room[2] ?? "",
      RN: room[3] ?? "",
      "D.Res": saleDate[0] ?? "",
      Total: total[0] ?? "",
      "KPI Atual v1": currentRows[0]?.[0] === "KPI Atual v1" ? currentRows[index]?.[0] ?? "" : undefined
    };
    if (Object.values(item).some((value) => value !== "" && value !== null && value !== undefined)) objects.push(item);
  }

  return objects;
}

function kpiCurrentObjects(objects = []) {
  const resolved = objects.flatMap((item) => {
    const control = item["KPI Atual v1"];
    if (control === undefined || control === "PRESERVADO") return [item];
    if (control === "HISTORICO" || control === "") return [];
    let current;
    try { current = JSON.parse(control); } catch { throw new Error("Controle atual KPI inválido; relatório bloqueado."); }
    if (!current || current.Hotel !== item.Hotel || String(current.Reserva) !== String(item.Reserva)
      || !Number.isFinite(current["D.Res"])) {
      throw new Error("Controle atual KPI não corresponde à linha histórica.");
    }
    return [{ ...item, ...current, ["KPI Atual v1"]: undefined, __kpiCurrent: true }];
  });
  // Apto 0 is an unassigned room, not an additional room. Captures can leave
  // both its old control and the assigned room active. Resolve before status
  // filtering so an old Confirmada cannot revive an assigned Cancelada.
  const segmentKey = (item) => JSON.stringify([
    comparableKey(item.Hotel), comparableKey(item["Empresa KPI"]), String(item.Reserva),
    item.IN, item.OUT, item["D.Res"], parseNumber(item["Diária"]),
    parseNumber(item.RN), parseNumber(item.Total)
  ]);
  const assigned = new Set(resolved.filter((item) => item.__kpiCurrent
    && String(item.Apto ?? "").trim() && String(item.Apto).trim() !== "0").map(segmentKey));
  return resolved.filter((item) => !item.__kpiCurrent
    || (String(item.Apto ?? "").trim() && String(item.Apto).trim() !== "0")
    || !assigned.has(segmentKey(item)));
}

function kpiLatestSaleDate(objects = []) {
  objects = kpiCurrentObjects(objects);
  // The KPI base has no capture-through watermark. Its latest sale date is a
  // conservative coverage proxy and may lag a capture that had zero new sales.
  return objects.reduce((latest, item) => {
    const saleDate = kpiDateKey(item["D.Res"]);
    return saleDate > latest ? saleDate : latest;
  }, "");
}

function kpiUniqueStayRows(rows = []) {
  const seen = new Set();
  return rows.filter((row) => {
    // An apartment transfer may repeat the same stay in the KPI base. Keep
    // distinct room-night segments, but never multiply an identical segment.
    const key = [row.checkin.key, row.checkout.key, row.roomNights, row.dailyRate, row.current ? row.apartment : ""].join("|");
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function kpiReservationNights(rows = []) {
  return kpiUniqueStayRows(rows).reduce((total, row) => total + row.roomNights, 0);
}

function kpiReservationRevenue(rows = []) {
  // KPI Full's Venda dashboard adds displayed Diária × RN per stay segment.
  // The reservation's raw Total may include credits unrelated to the stay.
  const cents = kpiUniqueStayRows(rows).reduce((total, row) => (
    total + Math.round(row.dailyRate * row.roomNights * 100)
  ), 0);
  return cents / 100;
}

const KPI_COUNTED_STATUSES = new Set([
  "check out", "early check out", "confirmada", "alterada", "bloqueio",
  "manutencao", "no hotel", "transferencia - out"
]);

function kpiSourceYearDelta(objects = [], targetYear) {
  const yearCounts = new Map();
  objects.forEach((item) => {
    const saleDateKey = kpiDateKey(item["D.Res"]);
    if (!saleDateKey) return;
    const year = Number(saleDateKey.slice(0, 4));
    yearCounts.set(year, (yearCounts.get(year) || 0) + 1);
  });
  const sourceYear = [...yearCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || targetYear;
  return Number(targetYear) - sourceYear;
}

function normalizeKpiMaintenanceObjects(objects = [], targetYear) {
  objects = kpiCurrentObjects(objects);
  const deltaYears = kpiSourceYearDelta(objects, targetYear);
  return objects.filter((item) => comparableKey(item.Origem) === "governanca"
    && KPI_COUNTED_STATUSES.has(comparableKey(item.Status))).map((item) => {
    const sale = kpiDateWithDelta(item["D.Res"], deltaYears);
    const checkin = kpiDateWithReference(item.IN, deltaYears, sale);
    const checkout = kpiDateWithReference(item.OUT, deltaYears, checkin);
    return {
      hotel: normalizeHotelName(item.Hotel),
      apartment: String(item.Apto || "").trim(),
      checkin: checkin.key,
      checkout: checkout.key
    };
  }).filter((item) => item.hotel && item.apartment && item.apartment !== "0"
    && item.checkin && item.checkout && item.checkout > item.checkin);
}

function normalizeKpiReportObjects(objects = [], targetYear, options = {}) {
  objects = kpiCurrentObjects(objects);
  const deltaYears = options.preserveDates ? 0 : kpiSourceYearDelta(objects, targetYear);
  const groups = new Map();

  objects.forEach((item) => {
    if (comparableKey(item.Origem) === "governanca") return;
    const hotel = normalizeHotelName(item.Hotel);
    const reservationCode = String(item.Reserva || item.Localizador || "").trim();
    if (!hotel || !reservationCode) return;
    const company = String(item["Empresa KPI"] || "").trim();
    const key = `${comparableKey(hotel)}|${comparableKey(company)}|${comparableKey(reservationCode)}`;
    const sale = kpiDateWithDelta(item["D.Res"], deltaYears);
    const checkin = kpiDateWithReference(item.IN, deltaYears, sale);
    const checkout = kpiDateWithReference(item.OUT, deltaYears, checkin);
    const row = {
      hotel,
      company,
      reservationCode,
      sale,
      checkin,
      checkout,
      channel: normalizeKpiChannel(item.Origem),
      siteSale: isKpiSiteOrigin(item.Origem),
      directOrigin: comparableKey(item.Origem) === "reserva direta",
      deskhotelCode: /^CR\d+$/i.test(String(item.Localizador || "").trim()) ? String(item.Localizador).trim() : "",
      status: String(item.Status || "").trim(),
      apartment: String(item.Apto || "").trim(),
      current: item.__kpiCurrent === true,
      roomNights: Math.max(0, parseNumber(item.RN)),
      dailyRate: Math.max(0, parseNumber(item["Diária"])),
      total: parseNumber(item.Total)
    };
    const group = groups.get(key) || [];
    group.push(row);
    groups.set(key, group);
  });

  return [...groups.values()].map((group) => {
    const representative = group.find((row) => row.sale.key) || group[0];
    const sellable = group.filter((row) => KPI_COUNTED_STATUSES.has(comparableKey(row.status)));
    const validRows = sellable.length ? sellable : group;
    const saleDates = validRows.map((row) => row.sale).filter((value) => value.key).sort((a, b) => a.key.localeCompare(b.key));
    const checkins = validRows.map((row) => row.checkin).filter((value) => value.key).sort((a, b) => a.key.localeCompare(b.key));
    const checkouts = validRows.map((row) => row.checkout).filter((value) => value.key).sort((a, b) => b.key.localeCompare(a.key));
    const sale = saleDates[0] || representative.sale;
    const checkin = checkins[0] || representative.checkin;
    const checkout = checkouts[0] || representative.checkout;
    const roomNights = kpiReservationNights(validRows);
    return {
      date: sale.date,
      dateKey: sale.key,
      monthKey: sale.key.slice(0, 7),
      reservationCode: representative.reservationCode,
      hotel: representative.hotel,
      ...(representative.company ? { kpiCompany: representative.company } : {}),
      channel: representative.channel,
      rawChannel: representative.channel,
      kpiSiteSale: representative.siteSale,
      kpiDirectOrigin: representative.directOrigin,
      deskhotelCode: representative.deskhotelCode,
      seller: "",
      checkin: checkin.display,
      checkout: checkout.display,
      days: String(roomNights || ""),
      uh: "1",
      status: sellable.length ? "Confirmada" : representative.status,
      reservationCount: 1,
      total: kpiReservationRevenue(validRows),
      source: "KPI FULL"
    };
  }).filter((record) => (record.dateKey || options.includeUndatedSales)
    && (options.includeZeroValueStays || record.total > 0 || Number(record.days) > 0));
}

function normalizeKpiReportRows(rows = [], targetYear) {
  return normalizeKpiReportObjects(rowsToObjectsAny(rows), targetYear);
}

function biReportsChannelLabel(record = {}) {
  const raw = String(record.rawChannel || record.channel || "").trim();
  const channelKey = comparableKey(raw);
  if (channelKey === "robo" || comparableKey(record.seller) === comparableKey("Robo")) return "Robo";
  if (channelKey === "site" || comparableKey(record.seller) === comparableKey("Site") || isBookingEngineChannel(raw)) return "SITE SUEDS";
  if (channelKey.includes("central de reservas") || channelKey === "whatsapp") return "CENTRAL DE RESERVAS";
  return raw || String(record.source || "Não informado").trim() || "Não informado";
}

function biReportsDefaultKpiPeriod(now = new Date()) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit"
  }).formatToParts(now).map(({ type, value }) => [type, value]));
  const today = `${parts.year}-${parts.month}-${parts.day}`;
  const previousDay = new Date(`${today}T12:00:00Z`);
  previousDay.setUTCDate(previousDay.getUTCDate() - 1);
  const end = previousDay.toISOString().slice(0, 10);
  const month = end < `${today.slice(0, 7)}-01` ? end.slice(0, 7) : today.slice(0, 7);
  return { start: `${month}-01`, end };
}

function biReportsDateRange(query = {}, defaultPeriod = null) {
  const fallback = defaultPeriod || { start: "2026-09-01", end: "2026-09-18" };
  const start = /^202[567]-\d{2}-\d{2}$/.test(query.start || "") ? query.start : fallback.start;
  const end = /^202[567]-\d{2}-\d{2}$/.test(query.end || "") ? query.end : fallback.end;
  return start <= end ? { start, end } : fallback;
}

function biReportsDateKeys(start, end, maxDays = 731) {
  const keys = [];
  const current = new Date(`${start}T12:00:00Z`);
  const finish = new Date(`${end}T12:00:00Z`);
  while (current <= finish && keys.length < maxDays) {
    keys.push(current.toISOString().slice(0, 10));
    current.setUTCDate(current.getUTCDate() + 1);
  }
  return keys;
}

const BI_REPORTS_VILA_ROMANA = { label: "CASAS SUEDS ARRAIAL", apartments: 6 };
const BI_REPORTS_HOTEL_INVENTORY = new Map([
  [comparableKey("SUEDS PLAZA"), { label: "SUEDS PLAZA", apartments: 116 }],
  [comparableKey("SUEDS CABRALIA"), { label: "SUEDS CABRALIA", apartments: 29 }],
  [comparableKey("SUEDS SEGUNDO SOL"), { label: "SUEDS SEGUNDO SOL", apartments: 100 }],
  [comparableKey("SUEDS PREMIUM"), { label: "SUEDS PREMIUM", apartments: 50 }],
  [comparableKey("SUEDS TRANCOSO"), { label: "SUEDS TRANCOSO", apartments: 9 }],
  [comparableKey("SUEDS VILA ROMANA"), BI_REPORTS_VILA_ROMANA],
  [comparableKey("SUEDS VILLA ROMANA"), BI_REPORTS_VILA_ROMANA],
  [comparableKey("CASAS SUEDS ARRAIAL"), BI_REPORTS_VILA_ROMANA]
]);

function biReportsInventory(hotel) {
  return BI_REPORTS_HOTEL_INVENTORY.get(comparableKey(hotel)) || null;
}

function biReportsHotelLabel(hotel) {
  return biReportsInventory(hotel)?.label || String(hotel || "").trim();
}

function biReportsDaysInMonth(value) {
  if (!/^\d{4}-\d{2}$/.test(value || "")) return 0;
  const [year, month] = value.split("-").map(Number);
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function biReportsRevparMetrics(sourceRows = [], monthKeys = [], hotels = [], checkinMonthForRecord = null) {
  const hotelKeys = new Set(hotels.map((hotel) => comparableKey(hotel.label || hotel)));
  const allowedMonths = new Set(monthKeys);
  const qualifiedRows = sourceRows.filter((record) => {
    const inventory = biReportsInventory(record.hotel);
    if (!inventory || (hotelKeys.size && !hotelKeys.has(comparableKey(inventory.label)))) return false;
    if (checkinMonthForRecord) return allowedMonths.has(checkinMonthForRecord(record));
    const checkin = parseDate(record.checkin);
    return checkin && allowedMonths.has(monthKey(checkin));
  });
  const rateMetrics = biReportsRateMetrics(qualifiedRows);
  const roomRevenue = rateMetrics.qualifiedSales;
  const availableRoomNights = hotels.reduce((total, hotel) => {
    const inventory = typeof hotel === "object" ? hotel : biReportsInventory(hotel);
    if (!inventory) return total;
    return total + monthKeys.reduce((days, key) => days + biReportsDaysInMonth(key), 0) * inventory.apartments;
  }, 0);
  const occupancyRate = availableRoomNights ? rateMetrics.roomNights / availableRoomNights : 0;
  return {
    roomRevenue,
    occupiedRoomNights: rateMetrics.roomNights,
    availableRoomNights,
    averageDailyRate: rateMetrics.averageDailyRate,
    occupancyRate: occupancyRate * 100,
    revpar: rateMetrics.averageDailyRate * occupancyRate
  };
}

function biReportsStayNights(record = {}) {
  const stated = parseNumber(record.days);
  if (stated > 0 && stated <= 365) return stated;
  const checkin = parseDate(record.checkin);
  const checkout = parseDate(record.checkout);
  if (!checkin || !checkout) return 0;
  const nights = Math.round((checkout.getTime() - checkin.getTime()) / 86400000);
  return nights > 0 && nights <= 365 ? nights : 0;
}

function biReportsRoomCount(record = {}) {
  const raw = String(record.uh || "").trim();
  if (!raw) return 1;
  const numeric = parseNumber(raw);
  if (numeric > 0 && numeric <= 50) return numeric;
  const listed = raw.split(/[,;/|]+/).map((value) => value.trim()).filter(Boolean);
  return listed.length > 1 ? listed.length : 1;
}

function biReportsRateMetrics(sourceRows = []) {
  let qualifiedSales = 0;
  let roomNights = 0;
  sourceRows.forEach((record) => {
    const nights = biReportsStayNights(record) * biReportsRoomCount(record);
    if (!(nights > 0)) return;
    roomNights += nights;
    qualifiedSales += Number(record.total || 0);
  });
  return {
    qualifiedSales,
    roomNights,
    averageDailyRate: roomNights ? qualifiedSales / roomNights : 0
  };
}

function biReportsReservationCount(sourceRows = []) {
  return sourceRows.reduce((total, record) => total + Math.max(1, parseNumber(record.reservationCount)), 0);
}

function buildBiReportsPayload(dataset = {}, query = {}) {
  const period = biReportsDateRange(query, dataset.audience === "bi-relatorios-kpi" ? biReportsDefaultKpiPeriod() : null);
  const isKpi = dataset.audience === "bi-relatorios-kpi";
  const reportYear = Number(period.start.slice(0, 4));
  if (isKpi && period.start < "2026-01-01") dataset = { ...dataset,
    records: [...(dataset.records || []), ...(dataset.historicalRecords || [])],
    maintenanceBlocks: [...(dataset.maintenanceBlocks || []), ...(dataset.historicalMaintenanceBlocks || [])]
  };
  const identity = (record, index, origin) => record.reservationCode
    ? `${isKpi ? record.dateKey?.slice(0, 4) : ""}|${comparableKey(record.reservationCode)}|${comparableKey(record.hotel)}`
    : `${origin}|${index}`;
  const combined = [];
  const seen = new Set();
  [
    [dataset.records || [], "vendas"],
    [dataset.audience === "bi-relatorios-kpi" ? [] : dataset.otherChannelRecords || [], "canais"]
  ].forEach(([rows, origin]) => rows.forEach((record, index) => {
    const key = identity(record, index, origin);
    if (seen.has(key)) return;
    seen.add(key);
    combined.push(record);
  }));

  const countedSales = combined.filter((record) => (
    (isKpi || record.dateKey?.startsWith("2026-")) && isCountedSaleStatus(record)
  ));
  const cancelledSales = combined.filter((record) => (
    (isKpi || record.dateKey?.startsWith("2026-")) && comparableKey(record.status) === "cancelada"
  ));
  const periodRows = countedSales.filter((record) => record.dateKey >= period.start && record.dateKey <= period.end);
  const periodCancelledRows = cancelledSales.filter((record) => record.dateKey >= period.start && record.dateKey <= period.end);
  const previousPeriod = {
    start: shiftDateYear(period.start, -1),
    end: shiftDateYear(period.end, -1)
  };
  const historicalRecords = [];
  const historicalSeen = new Set();
  (dataset.historicalRecords || []).forEach((record, index) => {
    const key = identity(record, index, "historico-2025");
    if (historicalSeen.has(key)) return;
    historicalSeen.add(key);
    historicalRecords.push(record);
  });
  const historicalPeriodRows = historicalRecords.filter((record) => (
    record.dateKey >= previousPeriod.start
    && record.dateKey <= previousPeriod.end
    && isCountedSaleStatus(record)
  ));
  const historicalPeriodCancelledRows = historicalRecords.filter((record) => (
    record.dateKey >= previousPeriod.start
    && record.dateKey <= previousPeriod.end
    && comparableKey(record.status) === "cancelada"
  ));
  const hotel = String(query.hotel || "").trim();
  const channels = [...new Set((Array.isArray(query.channels) ? query.channels : Array.isArray(query.channel) ? query.channel : [query.channel])
    .map((value) => String(value || "").trim()).filter(Boolean))];
  const channelKeys = new Set(channels.map(comparableKey));
  const checkinMonth = /^20\d{2}-\d{2}$/.test(query.checkinMonth || "") ? query.checkinMonth : "";
  const previousCheckinMonth = checkinMonth
    ? `${Number(checkinMonth.slice(0, 4)) - 1}${checkinMonth.slice(4)}`
    : "";
  const checkinMonthCache = new WeakMap();
  const recordCheckinMonth = (record) => {
    if (checkinMonthCache.has(record)) return checkinMonthCache.get(record);
    const parsed = parseDate(record.checkin);
    const value = parsed ? monthKey(parsed) : "";
    checkinMonthCache.set(record, value);
    return value;
  };
  const filterRows = (sourceRows, selectedCheckinMonth) => sourceRows.filter((record) => {
    return (!hotel || comparableKey(biReportsHotelLabel(record.hotel)) === comparableKey(biReportsHotelLabel(hotel)))
      && (!channelKeys.size || channelKeys.has(comparableKey(biReportsChannelLabel(record))))
      && (!selectedCheckinMonth || recordCheckinMonth(record) === selectedCheckinMonth);
  });
  const rows = filterRows(periodRows, checkinMonth);
  const historicalRows = filterRows(historicalPeriodRows, previousCheckinMonth);
  const cancelledRows = filterRows(periodCancelledRows, checkinMonth);
  const historicalCancelledRows = filterRows(historicalPeriodCancelledRows, previousCheckinMonth);

  const summarize = (sourceRows, keyGetter) => [...groupBy(sourceRows, keyGetter).entries()]
    .map(([label, groupedRows]) => ({
      label,
      reservations: biReportsReservationCount(groupedRows),
      value: sum(groupedRows, (record) => record.total),
      ...biReportsRateMetrics(groupedRows)
    }))
    .sort((a, b) => b.value - a.value || a.label.localeCompare(b.label, "pt-BR"));
  const cancellationByChannel = (sales, cancellations) => {
    const sold = new Map(summarize(sales, biReportsChannelLabel).map((item) => [item.label, item]));
    const cancelled = new Map(summarize(cancellations, biReportsChannelLabel).map((item) => [item.label, item]));
    return [...new Set([...sold.keys(), ...cancelled.keys()])].map((label) => {
      const salesValue = sold.get(label)?.value || 0;
      const value = cancelled.get(label)?.value || 0;
      return { label, value, sales: salesValue, reservations: cancelled.get(label)?.reservations || 0,
        rate: salesValue > 0 ? value / salesValue * 100 : null };
    }).sort((a, b) => b.value - a.value || a.label.localeCompare(b.label, "pt-BR"));
  };
  const shareChannelGroup = (record) => {
    const key = comparableKey(biReportsChannelLabel(record));
    if (key.includes("reserva direta") || key.includes("central de reservas") || key.includes("site")) return "SUEDS";
    if (key.includes("azul")) return "AZUL";
    if (key.includes("cvc")) return "CVC";
    if (key.includes("decolar")) return "DECOLAR";
    if (key.includes("booking")) return "BOOKING";
    if (key.includes("orinter")) return "ORINTER";
    return "OUTROS";
  };
  const otherSharePartners = new Map();
  rows.forEach((record) => {
    if (shareChannelGroup(record) !== "OUTROS") return;
    const label = biReportsChannelLabel(record);
    const key = comparableKey(label);
    const partner = otherSharePartners.get(key) || { label, total: 0 };
    partner.total += Number(record.total || 0);
    otherSharePartners.set(key, partner);
  });
  const partnerLabels = new Map([...otherSharePartners].map(([key, partner]) => [key, partner.label]));
  const shareGroup = (record) => {
    const group = shareChannelGroup(record);
    return group === "OUTROS" ? partnerLabels.get(comparableKey(biReportsChannelLabel(record))) : group;
  };
  const shareGroups = ["SUEDS", "AZUL", "CVC", "DECOLAR", "BOOKING", "ORINTER", ...[...otherSharePartners.values()]
    .sort((a, b) => b.total - a.total || a.label.localeCompare(b.label, "pt-BR"))
    .map((partner) => partner.label)];
  const channelShareByHotel = [...groupBy(rows, (record) => biReportsHotelLabel(record.hotel) || "Não informado").entries()]
    .map(([label, hotelRows]) => {
      const total = sum(hotelRows, (record) => Number(record.total || 0));
      const values = Object.fromEntries(shareGroups.map((group) => [group, sum(hotelRows.filter((record) => shareGroup(record) === group), (record) => Number(record.total || 0))]));
      return { label, total, values };
    })
    .sort((a, b) => a.label.localeCompare(b.label, "pt-BR"));
  const channelShareTotals = {
    total: sum(rows, (record) => Number(record.total || 0)),
    values: Object.fromEntries(shareGroups.map((group) => [group, sum(rows.filter((record) => shareGroup(record) === group), (record) => Number(record.total || 0))]))
  };
  const channelHotelComparison = Object.fromEntries(["AZUL", "CVC"].map((group) => {
    const hotelValues = (sourceRows) => Object.fromEntries([...groupBy(sourceRows.filter((record) => shareChannelGroup(record) === group), (record) => biReportsHotelLabel(record.hotel) || "Não informado").entries()]
      .map(([label, groupedRows]) => [label, sum(groupedRows, (record) => Number(record.total || 0))]));
    return [group, { current: hotelValues(rows), previous: hotelValues(historicalRows) }];
  }));
  const shiftMonthKey = (value, years) => {
    if (!/^\d{4}-\d{2}$/.test(value)) return "";
    return `${Number(value.slice(0, 4)) + years}${value.slice(4)}`;
  };
  const filteredMonthKeys = [];
  const monthCursor = new Date(`${period.start.slice(0, 7)}-01T12:00:00Z`);
  const lastFilteredMonth = period.end.slice(0, 7);
  while (monthCursor.toISOString().slice(0, 7) <= lastFilteredMonth && filteredMonthKeys.length < 12) {
    filteredMonthKeys.push(monthCursor.toISOString().slice(0, 7));
    monthCursor.setUTCMonth(monthCursor.getUTCMonth() + 1);
  }
  const monthlySeries = (sourceRows, hasSource = true, keyGetter = (record) => record.dateKey?.slice(0, 7)) => filteredMonthKeys.map((key) => {
    if (!hasSource) return { key, actual: null, target: null };
    const monthRows = sourceRows.filter((record) => keyGetter(record) === key);
    return { key, actual: monthRows.length ? sum(monthRows, (record) => Number(record.total || 0)) : null, target: null };
  });
  const siteRows = rows.filter((record) => dataset.audience === "bi-relatorios-kpi"
    ? (record.kpiSiteSale === true || (record.kpiSiteSale === undefined && isKpiSiteOrigin(record.rawChannel || record.channel)))
    : comparableKey(biReportsChannelLabel(record)).includes("site"));
  const directRows = rows.filter((record) => shareChannelGroup(record) === "SUEDS");
  const rdsRows = filterRows(combined.filter((record) => {
    if (!isCountedSaleStatus(record)) return false;
    const checkout = parseDate(record.checkout);
    const checkoutKey = checkout ? dateKey(checkout) : "";
    return checkoutKey >= period.start && checkoutKey <= period.end;
  }), checkinMonth);
  const historicalSiteRows = historicalRows.filter((record) => dataset.audience === "bi-relatorios-kpi"
    ? (record.kpiSiteSale === true || (record.kpiSiteSale === undefined && isKpiSiteOrigin(record.rawChannel || record.channel)))
    : comparableKey(biReportsChannelLabel(record)).includes("site"));
  const historicalDirectRows = historicalRows.filter((record) => shareChannelGroup(record) === "SUEDS");
  const historicalRdsRows = filterRows(historicalRecords.filter((record) => {
    if (!isCountedSaleStatus(record)) return false;
    const checkout = parseDate(record.checkout);
    const checkoutKey = checkout ? dateKey(checkout) : "";
    return checkoutKey >= previousPeriod.start && checkoutKey <= previousPeriod.end;
  }), previousCheckinMonth);
  const goals = dataset.goals || [];
  const goalValue = (month, tableKey) => {
    const matches = goals.filter((goal) => {
      if (goal.month !== month) return false;
      const type = comparableKey(goal.type);
      const channel = comparableKey(goal.channel);
      if (tableKey === "sales") return type === comparableKey(HOTEL_TOTAL_GOAL_TYPE);
      if (tableKey === "direct") return type === comparableKey(HOTEL_DIRECT_GOAL_TYPE);
      if (tableKey === "site") return type.includes("site") || channel.includes("site");
      if (tableKey === "rds") return type === comparableKey("RDS - Hospedagem")
        && (!hotel || comparableKey(biReportsHotelLabel(goal.hotel)) === comparableKey(biReportsHotelLabel(hotel)));
      return false;
    });
    const value = sum(matches, (goal) => Number(goal.revenueGoal || 0));
    return value > 0 ? value : null;
  };
  const withGoalsAndPrevious = (tableKey, series, previousRows, keyGetter = (record) => record.dateKey?.slice(0, 7)) => series.map((row) => {
    const previousKey = shiftMonthKey(row.key, -1);
    const monthRows = previousRows.filter((record) => keyGetter(record) === previousKey);
    return {
      ...row,
      previous: monthRows.length ? sum(monthRows, (record) => Number(record.total || 0)) : null,
      target: goalValue(row.key, tableKey)
    };
  });
  const monthlyGoalTables = [
    { key: "sales", title: "Meta de Vendas", actualLabel: `Venda ${reportYear}`, previousLabel: `Venda ${reportYear - 1}`, rows: withGoalsAndPrevious("sales", monthlySeries(rows), historicalRows) },
    { key: "rds", title: "META RDS Hospedagem", actualLabel: `RDS ${reportYear}`, previousLabel: `RDS ${reportYear - 1}`, rows: withGoalsAndPrevious("rds", monthlySeries(rdsRows, true, (record) => dateKey(parseDate(record.checkout)).slice(0, 7)), historicalRdsRows, (record) => dateKey(parseDate(record.checkout)).slice(0, 7)) },
    { key: "direct", title: "Meta Venda Direta", actualLabel: `Venda ${reportYear}`, previousLabel: `Venda ${reportYear - 1}`, rows: withGoalsAndPrevious("direct", monthlySeries(directRows), historicalDirectRows) },
    { key: "site", title: "Meta do Site", actualLabel: `Venda ${reportYear}`, previousLabel: `Venda ${reportYear - 1}`, rows: withGoalsAndPrevious("site", monthlySeries(siteRows), historicalSiteRows) }
  ];
  const checkinLabel = (value) => {
    if (!/^\d{4}-\d{2}$/.test(value)) return "Não informado";
    const [year, month] = value.split("-").map(Number);
    const label = new Intl.DateTimeFormat("pt-BR", { month: "short", year: "numeric", timeZone: TIME_ZONE })
      .format(new Date(Date.UTC(year, month - 1, 2)))
      .replace(" de ", "/");
    return label.charAt(0).toUpperCase() + label.slice(1).replace(".", "");
  };
  const dateKeys = biReportsDateKeys(period.start, period.end);
  const previousDateKeys = biReportsDateKeys(previousPeriod.start, previousPeriod.end);
  const aggregateDaily = (sourceRows) => {
    const byDate = new Map();
    const revenueByDateAndCheckin = new Map();
    const revparRevenueByDateAndCheckin = new Map();
    sourceRows.forEach((record) => {
      const nights = biReportsStayNights(record) * biReportsRoomCount(record);
      const day = byDate.get(record.dateKey) || { sales: 0, reservations: 0, qualifiedSales: 0, roomNights: 0 };
      day.sales += Number(record.total || 0);
      day.reservations += Math.max(1, parseNumber(record.reservationCount));
      if (nights > 0) {
        day.qualifiedSales += Number(record.total || 0);
        day.roomNights += nights;
      }
      byDate.set(record.dateKey, day);
      const stayMonth = recordCheckinMonth(record);
      if (!stayMonth) return;
      const byMonth = revenueByDateAndCheckin.get(record.dateKey) || new Map();
      byMonth.set(stayMonth, (byMonth.get(stayMonth) || 0) + Number(record.total || 0));
      revenueByDateAndCheckin.set(record.dateKey, byMonth);
      if (nights > 0 && biReportsInventory(record.hotel)) {
        const revparByMonth = revparRevenueByDateAndCheckin.get(record.dateKey) || new Map();
        revparByMonth.set(stayMonth, (revparByMonth.get(stayMonth) || 0) + Number(record.total || 0));
        revparRevenueByDateAndCheckin.set(record.dateKey, revparByMonth);
      }
    });
    return { byDate, revenueByDateAndCheckin, revparRevenueByDateAndCheckin };
  };
  const currentAggregates = aggregateDaily(rows);
  const previousAggregates = aggregateDaily(historicalRows);
  let cumulative = 0;
  let cumulativeQualifiedSales = 0;
  let cumulativeRoomNights = 0;
  const daily = dateKeys.map((date) => {
    const day = currentAggregates.byDate.get(date) || { sales: 0, reservations: 0, qualifiedSales: 0, roomNights: 0 };
    const sales = day.sales;
    cumulative += sales;
    cumulativeQualifiedSales += day.qualifiedSales;
    cumulativeRoomNights += day.roomNights;
    return {
      date,
      sales,
      cumulative,
      reservations: day.reservations,
      roomNights: day.roomNights,
      averageDailyRate: cumulativeRoomNights ? cumulativeQualifiedSales / cumulativeRoomNights : 0
    };
  });
  let previousCumulative = 0;
  let previousCumulativeQualifiedSales = 0;
  let previousCumulativeRoomNights = 0;
  const previousDaily = previousDateKeys.map((sourceDate, index) => {
    const day = previousAggregates.byDate.get(sourceDate) || { sales: 0, reservations: 0, qualifiedSales: 0, roomNights: 0 };
    const sales = day.sales;
    previousCumulative += sales;
    previousCumulativeQualifiedSales += day.qualifiedSales;
    previousCumulativeRoomNights += day.roomNights;
    return {
      date: dateKeys[index] || shiftDateYear(sourceDate, 1),
      sourceDate,
      sales,
      cumulative: previousCumulative,
      reservations: day.reservations,
      roomNights: day.roomNights,
      averageDailyRate: previousCumulativeRoomNights ? previousCumulativeQualifiedSales / previousCumulativeRoomNights : 0
    };
  });
  const checkinMonths = summarize(rows, recordCheckinMonth)
    .filter((item) => item.label)
    .sort((a, b) => a.label.localeCompare(b.label))
    .map((item) => ({ ...item, key: item.label, label: checkinLabel(item.label) }));
  const firstFilteredMonth = period.start.slice(0, 7);
  const futureCheckinMonths = [
    ...checkinMonths
    .filter((item) => item.key >= firstFilteredMonth)
    .map((item) => ({
      key: item.key,
      label: item.label,
      roomNights: item.roomNights,
      value: item.value
    })),
    ...(() => {
      const missingRows = rows.filter((record) => !recordCheckinMonth(record));
      if (!missingRows.length) return [];
      const metrics = biReportsRateMetrics(missingRows);
      return [{ key: "not-informed", label: "Check-in não informado", roomNights: metrics.roomNights, value: sum(missingRows, (record) => Number(record.total || 0)) }];
    })()
  ];
  const historicalCheckinMonths = summarize(historicalRows, recordCheckinMonth)
    .filter((item) => item.label)
    .map((item) => ({ ...item, key: shiftMonthKey(item.label, 1) }))
    .filter((item) => item.key)
    .sort((a, b) => a.key.localeCompare(b.key))
    .map((item) => ({ ...item, label: checkinLabel(item.key) }));
  const alignedRevparMonthKeys = [...new Set([
    ...rows.map(recordCheckinMonth).filter(Boolean),
    ...historicalRows.map(recordCheckinMonth).filter(Boolean).map((key) => shiftMonthKey(key, 1))
  ])].sort().slice(0, 12);
  const previousRevparMonthKeys = alignedRevparMonthKeys.map((key) => shiftMonthKey(key, -1));
  const selectedInventory = hotel
    ? [biReportsInventory(hotel)].filter(Boolean)
    : [...new Set(BI_REPORTS_HOTEL_INVENTORY.values())];
  const maintenanceCounts = (keys, inventories, blocks) => {
    const inventoryByKey = new Map(inventories.map((item) => [comparableKey(item.label), item]));
    const apartmentsByDate = new Map();
    (blocks || []).forEach((block) => {
      const inventory = biReportsInventory(block.hotel);
      const hotelKey = comparableKey(inventory?.label);
      if (!inventoryByKey.has(hotelKey)) return;
      keys.forEach((date) => {
        if (date < block.checkin || date >= block.checkout) return;
        const key = `${hotelKey}|${date}`;
        if (!apartmentsByDate.has(key)) apartmentsByDate.set(key, new Set());
        apartmentsByDate.get(key).add(comparableKey(block.apartment));
      });
    });
    return new Map([...apartmentsByDate].map(([key, apartments]) => [
      key, Math.min(apartments.size, inventoryByKey.get(key.split("|")[0]).apartments)
    ]));
  };
  const currentMaintenance = maintenanceCounts(dateKeys, selectedInventory, dataset.maintenanceBlocks);
  const currentRevparSummary = biReportsRevparMetrics(rows, alignedRevparMonthKeys, selectedInventory, recordCheckinMonth);
  const previousRevparSummary = biReportsRevparMetrics(historicalRows, previousRevparMonthKeys, selectedInventory, recordCheckinMonth);
  const buildRevparDaily = (aggregates, saleDates, stayMonthKeys, availability, mapDate) => {
    const allowedStayMonths = new Set(stayMonthKeys);
    let cumulativeRevenue = 0;
    return saleDates.map((sourceDate, index) => {
      const monthRevenue = aggregates.revparRevenueByDateAndCheckin.get(sourceDate);
      const dayRevenue = monthRevenue
        ? [...monthRevenue.entries()].reduce((total, [stayMonth, revenue]) => total + (allowedStayMonths.has(stayMonth) ? revenue : 0), 0)
        : 0;
      cumulativeRevenue += dayRevenue;
      return {
        date: mapDate(sourceDate, index),
        sourceDate,
        roomRevenue: cumulativeRevenue,
        value: availability ? cumulativeRevenue / availability : 0
      };
    });
  };
  const currentRevparByHotel = selectedInventory.map((inventory) => ({
    label: inventory.label,
    apartments: inventory.apartments,
    ...biReportsRevparMetrics(rows, alignedRevparMonthKeys, [inventory], recordCheckinMonth)
  }));
  const previousRevparByHotel = selectedInventory.map((inventory) => ({
    label: inventory.label,
    apartments: inventory.apartments,
    ...biReportsRevparMetrics(historicalRows, previousRevparMonthKeys, [inventory], recordCheckinMonth)
  }));
  const currentRevparByCheckinMonth = alignedRevparMonthKeys.map((key) => ({
    key,
    label: checkinLabel(key),
    ...biReportsRevparMetrics(rows, [key], selectedInventory, recordCheckinMonth)
  }));
  const previousRevparByCheckinMonth = alignedRevparMonthKeys.map((key) => ({
    key,
    label: checkinLabel(key),
    sourceKey: shiftMonthKey(key, -1),
    ...biReportsRevparMetrics(historicalRows, [shiftMonthKey(key, -1)], selectedInventory, recordCheckinMonth)
  }));
  const occupancyRows = combined.filter((record) => {
    return biReportsInventory(record.hotel)
      && isCountedSaleStatus(record)
      && (!hotel || comparableKey(biReportsHotelLabel(record.hotel)) === comparableKey(biReportsHotelLabel(hotel)))
      && (!channelKeys.size || channelKeys.has(comparableKey(biReportsChannelLabel(record))))
      && (!checkinMonth || recordCheckinMonth(record) === checkinMonth);
  });
  const occupancy = dataset.audience === "bi-relatorios-kpi" ? selectedInventory.map((inventory) => {
    const occupiedByDate = new Map(dateKeys.map((date) => [date, 0]));
    occupancyRows.filter((record) => comparableKey(biReportsInventory(record.hotel)?.label) === comparableKey(inventory.label)).forEach((record) => {
      const checkinDate = parseDate(record.checkin);
      const checkoutDate = parseDate(record.checkout);
      if (!checkinDate || !checkoutDate || checkoutDate <= checkinDate) return;
      const startKey = dateKey(checkinDate);
      const endKey = dateKey(checkoutDate);
      const rooms = Math.max(biReportsRoomCount(record), parseNumber(record.reservationCount), 1);
      dateKeys.forEach((date) => {
        if (date >= startKey && date < endKey) occupiedByDate.set(date, occupiedByDate.get(date) + rooms);
      });
    });
    return {
      hotel: inventory.label,
      apartments: inventory.apartments,
      days: dateKeys.map((date) => {
        const occupied = occupiedByDate.get(date) || 0;
        const maintenance = currentMaintenance.get(`${comparableKey(inventory.label)}|${date}`) || 0;
        const commercializable = inventory.apartments - maintenance;
        return { date, maintenance, occupied, available: commercializable - occupied, rate: commercializable ? occupied / commercializable * 100 : 0 };
      })
    };
  }) : [];
  const occupancyTotals = (sourceRows, keys, inventories, maintenanceBlocks) => {
    const occupiedByDate = new Map(keys.map((date) => [date, 0]));
    const inventoryKeys = new Set(inventories.map((item) => comparableKey(item.label)));
    sourceRows.forEach((record) => {
      const inventory = biReportsInventory(record.hotel);
      if (!inventory || !inventoryKeys.has(comparableKey(inventory.label))) return;
      const checkinDate = parseDate(record.checkin);
      const checkoutDate = parseDate(record.checkout);
      if (!checkinDate || !checkoutDate || checkoutDate <= checkinDate) return;
      const startKey = dateKey(checkinDate);
      const endKey = dateKey(checkoutDate);
      const rooms = Math.max(biReportsRoomCount(record), parseNumber(record.reservationCount), 1);
      keys.forEach((date) => {
        if (date >= startKey && date < endKey) occupiedByDate.set(date, occupiedByDate.get(date) + rooms);
      });
    });
    const occupiedRoomNights = sum([...occupiedByDate.values()], (value) => value);
    const maintenance = maintenanceCounts(keys, inventories, maintenanceBlocks);
    const availableRoomNights = keys.length * sum(inventories, (item) => item.apartments)
      - sum([...maintenance.values()], (value) => value);
    return { occupiedRoomNights, availableRoomNights, occupancyRate: availableRoomNights ? occupiedRoomNights / availableRoomNights * 100 : 0 };
  };
  const currentOccupancyMetrics = occupancyTotals(occupancyRows, dateKeys, selectedInventory, dataset.maintenanceBlocks);
  const historicalStayRows = filterRows(historicalRecords.filter(isCountedSaleStatus), previousCheckinMonth);
  const previousOccupancyMetrics = occupancyTotals(historicalStayRows, previousDateKeys, selectedInventory, dataset.historicalMaintenanceBlocks);
  const alignRevparWithOccupancy = (target, rateRows, occupancyMetrics) => {
    const averageDailyRate = biReportsRateMetrics(rateRows).averageDailyRate;
    Object.assign(target, occupancyMetrics, {
      averageDailyRate,
      revpar: averageDailyRate * occupancyMetrics.occupancyRate / 100
    });
  };
  alignRevparWithOccupancy(currentRevparSummary, rows, currentOccupancyMetrics);
  alignRevparWithOccupancy(previousRevparSummary, historicalRows, previousOccupancyMetrics);
  currentRevparByHotel.forEach((target) => {
    const inventory = biReportsInventory(target.label);
    const rateRows = rows.filter((record) => comparableKey(biReportsHotelLabel(record.hotel)) === comparableKey(target.label));
    alignRevparWithOccupancy(target, rateRows, occupancyTotals(occupancyRows, dateKeys, [inventory], dataset.maintenanceBlocks));
  });
  previousRevparByHotel.forEach((target) => {
    const inventory = biReportsInventory(target.label);
    const rateRows = historicalRows.filter((record) => comparableKey(biReportsHotelLabel(record.hotel)) === comparableKey(target.label));
    alignRevparWithOccupancy(target, rateRows, occupancyTotals(historicalStayRows, previousDateKeys, [inventory], dataset.historicalMaintenanceBlocks));
  });
  const monthDateKeys = (key) => biReportsDateKeys(`${key}-01`, `${key}-${String(biReportsDaysInMonth(key)).padStart(2, "0")}`);
  currentRevparByCheckinMonth.forEach((target) => {
    const rateRows = rows.filter((record) => recordCheckinMonth(record) === target.key);
    alignRevparWithOccupancy(target, rateRows, occupancyTotals(rateRows, monthDateKeys(target.key), selectedInventory, dataset.maintenanceBlocks));
  });
  previousRevparByCheckinMonth.forEach((target) => {
    const rateRows = historicalRows.filter((record) => recordCheckinMonth(record) === target.sourceKey);
    alignRevparWithOccupancy(target, rateRows, occupancyTotals(rateRows, monthDateKeys(target.sourceKey), selectedInventory, dataset.historicalMaintenanceBlocks));
  });
  const currentRevparDaily = buildRevparDaily(currentAggregates, dateKeys, alignedRevparMonthKeys, currentRevparSummary.availableRoomNights, (date) => date);
  const previousRevparDaily = buildRevparDaily(previousAggregates, previousDateKeys, previousRevparMonthKeys, previousRevparSummary.availableRoomNights, (date, index) => dateKeys[index] || shiftDateYear(date, 1));
  const currentCheckinByKey = new Map(checkinMonths.map((item) => [item.key, item]));
  const historicalCheckinByKey = new Map(historicalCheckinMonths.map((item) => [item.key, item]));
  const pickupKeys = [...new Set([...currentCheckinByKey.keys(), ...historicalCheckinByKey.keys()])].sort().slice(0, 8);
  const pickup = pickupKeys.map((key) => {
    const item = currentCheckinByKey.get(key) || { key, label: checkinLabel(key), value: 0, reservations: 0 };
    const comparisonItem = historicalCheckinByKey.get(key) || { value: 0, reservations: 0 };
    const historicalKey = shiftMonthKey(key, -1);
    let monthCumulative = 0;
    let historicalMonthCumulative = 0;
    return {
      key,
      label: item.label,
      value: item.value,
      comparisonValue: comparisonItem.value,
      comparisonReservations: comparisonItem.reservations,
      daily: dateKeys.map((date) => {
        monthCumulative += currentAggregates.revenueByDateAndCheckin.get(date)?.get(key) || 0;
        return { date, cumulative: monthCumulative };
      }),
      comparisonDaily: previousDateKeys.map((sourceDate, index) => {
        historicalMonthCumulative += previousAggregates.revenueByDateAndCheckin.get(sourceDate)?.get(historicalKey) || 0;
        return { date: dateKeys[index] || shiftDateYear(sourceDate, 1), sourceDate, cumulative: historicalMonthCumulative };
      })
    };
  });
  const allCheckinOptions = [...new Set([...periodRows, ...periodCancelledRows].map(recordCheckinMonth).filter(Boolean))].sort();
  const historicalSourceLabels = {
    CVC: "CVC",
    JUNIPER: "Juniper",
    OMNIBEES: "Omnibees",
    DESKHOTEL: "DeskHotel"
  };
  const historicalSources = [...new Set(historicalRecords.map((record) => String(record.source || "").trim().toUpperCase()).filter(Boolean))]
    .sort((a, b) => (historicalSourceLabels[a] || a).localeCompare(historicalSourceLabels[b] || b, "pt-BR"))
    .map((source) => historicalSourceLabels[source] || source);
  const formattedHistoricalSources = historicalSources.length > 1
    ? `${historicalSources.slice(0, -1).join(", ")} e ${historicalSources.at(-1)}`
    : historicalSources[0] || "fontes disponíveis";
  const hasHistoricalDirectSales = historicalRecords.some((record) => (
    comparableKey(record.source) === comparableKey("DESKHOTEL") || String(record.seller || "").trim()
  ));
  const historicalCoverage = isKpi && reportYear === 2025
    ? "Vendas de 2025 disponíveis na base KPI. A base de 2024 não está disponível para comparação anual."
    : dataset.comparisonCoverage || `Base histórica de 2025 atualizada: ${formattedHistoricalSources}.${hasHistoricalDirectSales
    ? " As vendas diretas presentes na planilha também estão incluídas."
    : " Vendas diretas da equipe e do DeskHotel ainda não constam nesta base."}`;

  return {
    audience: dataset.audience || "bi-relatorios",
    generatedAt: new Date().toISOString(),
    dataCoverage: dataset.audience === "bi-relatorios-kpi" ? {
      baseUpdatedAt: dataset.kpiCapturedAt || dataset.loadedAt || "",
      latestSaleDate: dataset.kpiLatestSaleDate || "",
      queryEndBeyondAvailable: Boolean(dataset.kpiLatestSaleDate && period.end > dataset.kpiLatestSaleDate)
    } : null,
    comparison: {
      available: historicalPeriodRows.length > 0,
      year: reportYear - 1,
      period: previousPeriod,
      coverage: historicalCoverage,
      sources: historicalSources,
      summary: {
        sales: sum(historicalRows, (record) => record.total),
        reservations: biReportsReservationCount(historicalRows),
        ticketAverage: biReportsReservationCount(historicalRows) ? sum(historicalRows, (record) => record.total) / biReportsReservationCount(historicalRows) : 0,
        ...biReportsRateMetrics(historicalRows)
      },
      daily: previousDaily,
      byChannel: summarize(historicalRows, biReportsChannelLabel),
      cancellations: { byChannel: cancellationByChannel(historicalRows, historicalCancelledRows) },
      byHotel: summarize(historicalRows, (record) => biReportsHotelLabel(record.hotel) || "Não informado"),
      byCheckinMonth: historicalCheckinMonths,
      revpar: {
        summary: previousRevparSummary,
        daily: previousRevparDaily,
        byHotel: previousRevparByHotel,
        byCheckinMonth: previousRevparByCheckinMonth
      }
    },
    period,
    selected: { hotel, channel: channels.length === 1 ? channels[0] : "", channels, checkinMonth },
    filters: {
      hotels: sortLabels(new Set([...periodRows, ...periodCancelledRows].map((record) => biReportsHotelLabel(record.hotel)).filter(Boolean))),
      channels: sortLabels(new Set([...periodRows, ...periodCancelledRows].map(biReportsChannelLabel).filter(Boolean))),
      checkinMonths: allCheckinOptions.map((key) => ({ key, label: checkinLabel(key) }))
    },
    summary: {
      sales: sum(rows, (record) => record.total),
      reservations: biReportsReservationCount(rows),
      ticketAverage: biReportsReservationCount(rows) ? sum(rows, (record) => record.total) / biReportsReservationCount(rows) : 0,
      hotels: new Set(rows.map((record) => comparableKey(record.hotel)).filter(Boolean)).size,
      ...biReportsRateMetrics(rows)
    },
    byChannel: summarize(rows, biReportsChannelLabel),
    cancellations: { byChannel: cancellationByChannel(rows, cancelledRows) },
    byHotel: summarize(rows, (record) => biReportsHotelLabel(record.hotel) || "Não informado"),
    channelShare: { groups: shareGroups, byHotel: channelShareByHotel, totals: channelShareTotals },
    channelHotelComparison,
    monthlyGoalTables,
    advancePurchase: buildAdvancePurchase(rows),
    byCheckinMonth: checkinMonths,
    futureCheckinMonths,
    daily,
    pickup,
    occupancy,
    revpar: {
      summary: currentRevparSummary,
      daily: currentRevparDaily,
      byHotel: currentRevparByHotel,
      byCheckinMonth: currentRevparByCheckinMonth
    }
  };
}

function buildCachedBiKpiReportsPayload(dataset = {}, query = {}) {
  const key = JSON.stringify([
    biReportsDefaultKpiPeriod().end,
    dataset.loadedAt || "",
    query.start || "",
    query.end || "",
    query.hotel || "",
    query.channels || query.channel || "",
    query.checkinMonth || ""
  ]);
  const cached = biKpiReportsPayloadCache.get(key);
  if (cached && Date.now() < cached.expiresAt) return cached.payload;

  const payload = buildBiReportsPayload(dataset, query);
  biKpiReportsPayloadCache.set(key, { payload, expiresAt: Date.now() + BI_KPI_CACHE_TTL_MS });
  while (biKpiReportsPayloadCache.size > 24) {
    biKpiReportsPayloadCache.delete(biKpiReportsPayloadCache.keys().next().value);
  }
  return payload;
}

// Optional column G stores the categories from the same hotel/day capture.
function parseOccupancyRoomTypes(value) {
  if (!value) return [];
  try {
    const roomTypes = JSON.parse(value);
    if (!Array.isArray(roomTypes)) return [];
    return roomTypes.filter((type) => type && typeof type.code === "string" && type.code.trim()
      && Number.isInteger(type.apartments) && type.apartments >= 0
      && (type.occupied === null || (Number.isInteger(type.occupied) && type.occupied >= 0))
      && (type.available === null || Number.isInteger(type.available)))
      .map(({ code, apartments, occupied, available }) => ({
        code: code.trim().toUpperCase(), apartments, occupied, available
      }));
  } catch {
    return [];
  }
}

function buildKpiOccupancyMap(sourceRows = [], query = {}) {
  const today = todayKey();
  const defaultEnd = new Date(`${today}T12:00:00Z`);
  defaultEnd.setUTCDate(defaultEnd.getUTCDate() + 60);
  const fallback = { start: today, end: defaultEnd.toISOString().slice(0, 10) };
  const validDate = value => /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value))
    && new Date(value).toISOString().slice(0, 10) === value;
  const start = validDate(query.start) ? query.start : fallback.start;
  const end = validDate(query.end) ? query.end : fallback.end;
  const period = start <= end ? { start, end } : fallback;
  const requestedHotel = comparableKey(biReportsHotelLabel(query.hotel || ""));
  const hotels = [...new Map([...BI_REPORTS_HOTEL_INVENTORY.values()].map((item) => [item.label, item])).values()];
  const readings = new Map();
  for (const row of sourceRows.slice(1)) {
    const inventory = biReportsInventory(row[0]);
    const date = String(row[1] || "").trim();
    const apartments = Number(row[2]), occupied = Number(row[3]), available = Number(row[4]);
    const capturedAt = String(row[5] || "").trim();
    if (!inventory || !/^\d{4}-\d{2}-\d{2}$/.test(date) || date < "2026-01-01" || date < period.start || date > period.end) continue;
    if (![apartments, occupied, available].every(Number.isInteger)
      || apartments <= 0 || occupied < 0 || occupied + available > apartments || !/^\d{4}-\d{2}-\d{2}T/.test(capturedAt)) continue;
    const key = `${inventory.label}|${date}`;
    if (!readings.has(key) || capturedAt > readings.get(key).capturedAt) {
      readings.set(key, { apartments, occupied, available, maintenance: apartments - occupied - available,
        capturedAt, roomTypes: parseOccupancyRoomTypes(row[6]) });
    }
  }
  const selected = hotels.filter((item) => !requestedHotel || comparableKey(item.label) === requestedHotel);
  const occupancy = selected.map((item) => ({
    hotel: item.label,
    apartments: item.apartments,
    days: biReportsDateKeys(period.start, period.end, 1096).map((date) => {
      const reading = readings.get(`${item.label}|${date}`);
      return reading ? { date, capturedAt: reading.capturedAt, apartments: reading.apartments, occupied: reading.occupied,
        available: reading.available, maintenance: reading.maintenance,
        ...(reading.roomTypes.length ? { roomTypes: reading.roomTypes } : {}),
        rate: reading.apartments ? reading.occupied / reading.apartments * 100 : 0 }
        : { date, apartments: null, occupied: null, available: null, maintenance: null, rate: null };
    })
  }));
  return {
    updatedAt: [...readings.values()].map((item) => item.capturedAt).sort().at(-1) || "",
    period,
    selected: { hotel: selected.length === 1 && requestedHotel ? selected[0].label : "" },
    filters: { hotels: hotels.map((item) => item.label) },
    occupancy
  };
}

function availabilityAlertsPayload(sourceRows = []) {
  const start = todayKey();
  const end = sourceRows.slice(1).map((row) => String(row[1] || ""))
    .filter((date) => /^\d{4}-\d{2}-\d{2}$/.test(date) && date >= start)
    .sort()
    .at(-1) || start;
  const payload = buildKpiOccupancyMap(sourceRows, { start, end });
  return {
    updatedAt: payload.updatedAt,
    period: { start, end },
    alerts: (payload.occupancy || []).map((hotel) => ({
      hotel: hotel.hotel,
      days: (hotel.days || []).filter((day) => day.available != null && day.available <= 3).map((day) => ({ date: day.date, available: day.available }))
    })).filter((hotel) => hotel.days.length)
  };
}

function biKpiStayPeriod(query = {}) {
  const validDate = (value) => /^20\d{2}-\d{2}-\d{2}$/.test(value || "")
    && !Number.isNaN(Date.parse(`${value}T12:00:00Z`))
    && new Date(`${value}T12:00:00Z`).toISOString().slice(0, 10) === value;
  if (!validDate(query.stayStart) || !validDate(query.stayEnd) || query.stayStart > query.stayEnd) {
    throw new Error("Informe um período de hospedagem válido, com início até o fim.");
  }
  return { start: query.stayStart, end: query.stayEnd };
}

function filterBiKpiSourceRows(sourceRows = [], query = {}, sourceYear = Number(biReportsDateRange(query, biReportsDefaultKpiPeriod()).start.slice(0, 4))) {
  const byStay = query.dateBasis === "stay";
  const stayPeriod = byStay ? biKpiStayPeriod(query) : null;
  if (sourceRows[0]?.[24] === "KPI Atual v1") {
    const headers = sourceRows[0];
    const objects = kpiCurrentObjects(sourceRows.slice(1).map((row) => (
      Object.fromEntries(headers.map((header, index) => [header, row[index] ?? ""]))
    )));
    const columns = [...headers.slice(0, 24), "Empresa KPI", "__kpiCurrent"];
    // O XLS usa a mesma versão atual que os indicadores do BI.
    sourceRows = [columns, ...objects.map((item) => columns.map((header) => item[header] ?? ""))];
  }
  if (byStay) {
    const activeStatuses = new Set(["confirmada", "alterada", "no hotel", "pendente", "bloqueada", "bloqueado"]);
    sourceRows = [sourceRows[0], ...sourceRows.slice(1).filter((row) => activeStatuses.has(comparableKey(row[12])))];
  }
  const period = biReportsDateRange(query, biReportsDefaultKpiPeriod());
  const hotel = String(query.hotel || "").trim();
  const channels = Array.isArray(query.channels) ? query.channels : [];
  const channelKeys = new Set(channels.map((value) => comparableKey(value)).filter(Boolean));
  const checkinMonth = /^20\d{2}-\d{2}$/.test(query.checkinMonth || "") ? query.checkinMonth : "";
  const sourceByReservation = new Map();
  sourceRows.slice(1).forEach((row) => {
    const reservationCode = String(row[3] || row[11] || "").trim();
    if (!reservationCode) return;
    const company = sourceRows[0]?.[24] === "Empresa KPI" ? row[24] : "";
    const key = `${comparableKey(normalizeHotelName(row[0]))}|${comparableKey(company)}|${comparableKey(reservationCode)}`;
    if (!sourceByReservation.has(key)) sourceByReservation.set(key, []);
    sourceByReservation.get(key).push(row);
  });
  return normalizeKpiReportObjects(rowsToObjectsAny(sourceRows), sourceYear,
    byStay ? { preserveDates: true, includeUndatedSales: true, includeZeroValueStays: true } : {}).filter((record) => (
    (byStay
      ? kpiDateKey(record.checkin) && kpiDateKey(record.checkout)
        && kpiDateKey(record.checkout) > kpiDateKey(record.checkin)
        && kpiDateKey(record.checkin) <= stayPeriod.end && kpiDateKey(record.checkout) > stayPeriod.start
      : record.dateKey >= period.start && record.dateKey <= period.end && isCountedSaleStatus(record))
    && (!hotel || comparableKey(biReportsHotelLabel(record.hotel)) === comparableKey(biReportsHotelLabel(hotel)))
    && (!channelKeys.size || channelKeys.has(comparableKey(biReportsChannelLabel(record))))
    && (byStay || !checkinMonth || kpiDateKey(record.checkin).slice(0, 7) === checkinMonth)
  )).map((record) => {
    const key = `${comparableKey(record.hotel)}|${comparableKey(record.kpiCompany || "")}|${comparableKey(record.reservationCode)}`;
    const candidates = sourceByReservation.get(key) || [];
    const preferred = candidates.reduce((best, row) => {
      if (!best) return row;
      const score = (value) => (KPI_COUNTED_STATUSES.has(comparableKey(value[12])) ? 10000 : 0)
        + (String(value[10] || "").trim() && String(value[10]) !== "0" ? 1000 : 0)
        + Math.min(365, Math.max(0, parseNumber(value[13])));
      return score(row) > score(best) ? row : best;
    }, null);
    const result = (preferred || []).slice();
    result[3] = record.reservationCode;
    result[5] = record.checkin;
    result[6] = record.checkout;
    result[13] = Number(record.days) || 0;
    result[15] = record.dateKey;
    result[24] = result[23] ?? "";
    result[23] = record.total;
    return result;
  });
}

async function buildBiKpiSourceWorkbook(sourceRows = [], query = {}, sourceGroups = null) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "SUEDS Hotels";
  const sheet = workbook.addWorksheet(query.dateBasis === "stay" ? "Reservas por hospedagem" : `Base KPI ${biReportsDateRange(query, biReportsDefaultKpiPeriod()).start.slice(0, 4)}`, { views: [{ state: "frozen", ySplit: 1 }] });
  const headers = Array.from({ length: 24 }, (_, index) => String(sourceRows[0]?.[index] || `Coluna ${index + 1}`));
  headers[23] = "Venda (KPI)";
  headers.push("Total bruto (planilha)");
  const monetaryColumns = new Set(headers.map((header, index) =>
    /^(deposito|diaria|total|valor|valor total|tarifa|preco|receita)$/.test(comparableKey(header)) || index >= 23 ? index : -1
  ).filter((index) => index >= 0));
  sheet.addRow(headers);
  styleExcelHeader(sheet.getRow(1));
  const rows = sourceGroups
    ? sourceGroups.flatMap(({ rows, year }) => filterBiKpiSourceRows(rows, query, year))
    : filterBiKpiSourceRows(sourceRows, query);
  rows.forEach((source) => {
    const values = headers.map((_, index) => {
      const value = source[index] ?? "";
      if (monetaryColumns.has(index) && typeof value === "string" && /^(?:R\$\s*)?-?\d[\d.,]*$/.test(value.trim())) {
        return parseNumber(value);
      }
      if (![5, 6, 15].includes(index) || value === "") return value;
      const sale = kpiDateWithDelta(source[15], 0);
      const checkin = kpiDateWithReference(source[5], 0, sale);
      const key = index === 15 ? sale.key : index === 5 ? checkin.key : kpiDateWithReference(value, 0, checkin).key;
      return key ? new Date(`${key}T12:00:00Z`) : value;
    });
    sheet.addRow(values);
  });
  sheet.columns.forEach((column, index) => {
    column.width = Math.min(34, Math.max(14, headers[index].length + 3));
  });
  [6, 7, 16].forEach((index) => { sheet.getColumn(index).numFmt = "dd/mm/yyyy"; });
  monetaryColumns.forEach((index) => { sheet.getColumn(index + 1).numFmt = "#,##0.00"; });
  sheet.autoFilter = `A1:Y${Math.max(1, rows.length + 1)}`;
  return Buffer.from(await workbook.xlsx.writeBuffer());
}

function buildSellersPayload(metrics, access = {}) {
  const teamSeller = (metrics.sellers || []).find((seller) => seller.name === TEAM_CARD_DISPLAY_NAME);
  const teamGoalMet = Number(teamSeller?.monthlyGoalPct) >= 100;
  const canViewLeadershipData = isSalesLeadershipAccess(access);
  return {
    audience: "vendedores",
    canExport: canViewLeadershipData,
    rankingClosure: metrics.rankingClosure,
    canFreeze: isSalesLeadershipAccess(access) && Boolean(metrics.rankingClosure?.eligible),
    generatedAt: metrics.generatedAt,
    period: metrics.period,
    summary: {
      salesToday: metrics.summary.salesToday,
      salesMonth: metrics.summary.salesMonth,
      receivedMonth: metrics.summary.receivedMonth,
      remainingMonth: metrics.summary.remainingMonth,
      reservationsToday: metrics.summary.reservationsToday,
      reservationsMonth: metrics.summary.reservationsMonth,
      dailyGoal: teamSeller?.dailyGoal || 0,
      monthlyGoal: teamSeller?.monthlyGoal || 0
    },
    sellers: (metrics.sellers || [])
      .filter((seller) => !STRATEGIC_CHANNEL_SELLERS.includes(seller.name))
      .map((seller) => {
        const isTeamSeller = isTeamCardName(seller.name);
        const isAuthenticatedSeller = access.role === "seller"
          && comparableKey(seller.name) === comparableKey(access.displayName);
        const includeCommission = canViewLeadershipData || (!isTeamSeller && isAuthenticatedSeller);
        const payload = {
          name: seller.name,
          ticketQuantity: seller.ticketQuantity || 0,
          ticketSales: seller.ticketSales || 0,
          reservationsMonth: seller.reservationsMonth,
          salesMonth: seller.salesMonth,
          dailyGoal: seller.dailyGoal,
          monthlyGoal: seller.monthlyGoal,
          projectionPct: seller.mtdGoalPct,
          monthlyGoalPct: seller.monthlyGoalPct
        };
        if (includeCommission) {
          payload.commission = metrics.frozenCommissions?.[seller.name] || (isTeamSeller
            ? teamManagerCommission(seller, metrics.period)
            : sellerCommission(seller, teamGoalMet));
        }
        return payload;
      })
  };
}

function isSalesLeadershipAccess(access = {}) {
  return access.role === "manager" || access.role === "leader";
}

function salesReportFileName(period = {}) {
  const month = /^\d{4}-\d{2}$/.test(period.month || "") ? period.month : todayKey().slice(0, 7);
  const [year, monthNumber] = month.split("-");
  return `relatorio-vendas-comissoes-${year}-${monthNumber}.xlsx`;
}

function excelDateFromKey(value) {
  const date = parseDate(value);
  if (!date || Number.isNaN(date.getTime())) return null;
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), 12));
}

function styleExcelHeader(row, fill = "2C3E50") {
  row.height = 30;
  row.eachCell((cell) => {
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: fill } };
    cell.font = { name: "Arial", size: 10, bold: true, color: { argb: "FFFFFF" } };
    cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
    cell.border = { bottom: { style: "medium", color: { argb: "27E0C4" } } };
  });
}

function addSalesReportTitle(sheet, title, subtitle, lastColumn) {
  sheet.mergeCells(`A1:${lastColumn}1`);
  sheet.getCell("A1").value = title;
  sheet.getCell("A1").fill = { type: "pattern", pattern: "solid", fgColor: { argb: "2C3E50" } };
  sheet.getCell("A1").font = { name: "Arial", size: 20, bold: true, color: { argb: "FFFFFF" } };
  sheet.getCell("A1").alignment = { vertical: "middle", horizontal: "left" };
  sheet.getRow(1).height = 34;
  sheet.mergeCells(`A2:${lastColumn}2`);
  sheet.getCell("A2").value = subtitle;
  sheet.getCell("A2").font = { name: "Arial", size: 10, italic: true, color: { argb: "5B6A78" } };
  sheet.getCell("A2").alignment = { vertical: "middle", horizontal: "left" };
  sheet.getRow(2).height = 22;
}

async function buildTicketWorkbook(metrics) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "SUEDS Hotels";
  const allSales = metrics.detailedTickets || [];
  const reports = metrics.period.ticketScope === "all"
    ? [
      { name: "Ingressos mês", summaryName: "Afiliados mês", label: metrics.period.month, sales: allSales.filter((sale) => sale.dataVenda?.slice(0, 7) === metrics.period.month) },
      { name: "Ingressos acumulado", summaryName: "Resumo por afiliado", label: `Acumulado até ${metrics.period.today.split("-").reverse().join("/")}`, sales: allSales }
    ]
    : [{ name: "Ingressos", summaryName: "Resumo por afiliado", label: metrics.period.month, sales: allSales }];
  for (const report of reports) {
    const sheet = workbook.addWorksheet(report.name, { views: [{ state: "frozen", ySplit: 4 }] });
    sheet.columns = [
      { key: "dataVenda", width: 14 }, { key: "codigoReserva", width: 28 },
      { key: "hotel", width: 30 }, { key: "vendedor", width: 24 }, { key: "cliente", width: 32 },
      { key: "quantidade", width: 14 }, { key: "valorTotal", width: 18 }, { key: "recebido", width: 18 },
      { key: "aReceber", width: 18 }, { key: "canal", width: 24 }, { key: "formaPagamento", width: 24 },
      { key: "parcelas", width: 12 }, { key: "status", width: 16 }, { key: "observacoes", width: 45 },
      { key: "telefone", width: 20 }, { key: "email", width: 32 }, { key: "mesa", width: 14 },
      { key: "dificuldadeMobilidade", width: 28 }, { key: "afiliado", width: 26 },
      { key: "adultos", width: 12 }, { key: "criancas", width: 12 }
    ];
    const periodLabel = report.label;
    addSalesReportTitle(sheet, "Ingressos vendidos", `Período: ${periodLabel} • Vendas confirmadas • Valores separados da hospedagem`, "U");
    sheet.getRow(4).values = ["Data Venda", "Código Reserva", "Ingresso / evento", "Vendedor", "Cliente", "Quantidade", "Valor Total", "Recebido", "A Receber", "Canal", "Forma Pagto", "Parcelas", "Status", "Observações", "Telefone", "Email", "MESA", "DIFICULDADE MOBILIDADE?", "Afiliado", "Adultos", "Crianças"];
    styleExcelHeader(sheet.getRow(4));
    const sales = report.sales;
    sales.forEach((sale) => {
      const row = sheet.addRow({ ...sale, dataVenda: excelDateFromKey(sale.dataVenda) });
      row.height = 24;
    });
    sheet.autoFilter = `A4:U${Math.max(4, 4 + sales.length)}`;
    sheet.getColumn(1).numFmt = "dd/mm/yyyy";
    sheet.getColumn(6).numFmt = "#,##0";
    [7, 8, 9].forEach((column) => { sheet.getColumn(column).numFmt = '"R$" #,##0.00'; });
    sheet.addRow({ hotel: "TOTAL", adultos: sum(sales, sale => sale.adultos), criancas: sum(sales, sale => sale.criancas), quantidade: sum(sales, (sale) => sale.quantidade), valorTotal: sum(sales, (sale) => sale.valorTotal), recebido: sum(sales, (sale) => sale.recebido), aReceber: sum(sales, (sale) => sale.aReceber) }).font = { bold: true };
    const affiliateSales = sales.filter((sale) => require("./lib/sales-routing").isAffiliate(sale.canal));
    const affiliates = new Map();
    affiliateSales.forEach((sale) => {
      const name = String(sale.afiliado || "").trim() || "Não informado";
      const key = comparableKey(name);
      if (!affiliates.has(key)) affiliates.set(key, { afiliado: name, quantidade: 0, valorTotal: 0, adultos: 0, criancas: 0 });
      const affiliate = affiliates.get(key);
      affiliate.adultos += sale.adultos;
      affiliate.criancas += sale.criancas;
      affiliate.quantidade += sale.quantidade;
      affiliate.valorTotal += sale.valorTotal;
    });
    const summary = workbook.addWorksheet(report.summaryName, { views: [{ state: "frozen", ySplit: 4 }] });
    summary.columns = [{ key: "afiliado", width: 32 }, { key: "quantidade", width: 24 }, { key: "valorTotal", width: 24 }, { key: "adultos", width: 12 }, { key: "criancas", width: 12 }];
    addSalesReportTitle(summary, "Resumo por afiliado", `Período: ${periodLabel} • Ingressos confirmados do canal AFILIADO`, "E");
    summary.getRow(4).values = ["Afiliado", "Quantidade de ingressos", "Valor total vendido", "Adultos", "Crianças"];
    styleExcelHeader(summary.getRow(4));
    [...affiliates.values()]
      .sort((a, b) => b.valorTotal - a.valorTotal || a.afiliado.localeCompare(b.afiliado, "pt-BR"))
      .forEach((affiliate) => { summary.addRow(affiliate).height = 24; });
    summary.autoFilter = `A4:E${Math.max(4, 4 + affiliates.size)}`;
    summary.getColumn(2).numFmt = "#,##0";
    summary.getColumn(3).numFmt = '"R$" #,##0.00';
    summary.addRow({ afiliado: "TOTAL", adultos: sum(affiliateSales, sale => sale.adultos), criancas: sum(affiliateSales, sale => sale.criancas), quantidade: sum(affiliateSales, (sale) => sale.quantidade), valorTotal: sum(affiliateSales, (sale) => sale.valorTotal) }).font = { bold: true };
  }
  return Buffer.from(await workbook.xlsx.writeBuffer());
}

function includeSellerExcelSale(sale) {
  const { isRobot, isSite } = require("./lib/sales-routing");
  return !isRobot(sale.canal, sale.vendedor) && !isSite(sale.canal) && !isSite(sale.vendedor);
}

async function buildSalesCommissionWorkbook(metrics) {
  const workbook = new ExcelJS.Workbook();
  if (metrics.frozenWorkbook) {
    await workbook.xlsx.load(Buffer.from(metrics.frozenWorkbook, "base64"));
    const detail = workbook.getWorksheet("Vendas completas");
    for (let row = detail.rowCount; row >= 5; row--) {
      const sale = { canal: detail.getCell(`D${row}`).text, vendedor: detail.getCell(`E${row}`).text };
      if (!includeSellerExcelSale(sale)) detail.spliceRows(row, 1);
    }
    let count = 0;
    let lastDataRow = 4;
    detail.eachRow((row, index) => {
      if (index >= 5 && row.getCell(2).text) {
        count++;
        lastDataRow = index;
      }
    });
    detail.getCell("A2").value = detail.getCell("A2").text.replace(/\d+ vendas listadas/, `${count} vendas listadas`);
    detail.autoFilter = { from: "A4", to: `T${lastDataRow}` };
    const summary = workbook.getWorksheet("Resumo");
    const team = (metrics.sellers || []).find((seller) => isTeamCardName(seller.name));
    summary.eachRow((row) => {
      if (row.getCell(1).text === "Totais do período") {
        row.getCell(2).value = team?.reservationsMonth || 0;
        row.getCell(3).value = team?.salesMonth || 0;
      }
    });
    return Buffer.from(await workbook.xlsx.writeBuffer());
  }
  workbook.creator = "SUEDS Hotels";
  workbook.company = "SUEDS Hotels";
  workbook.created = new Date();
  workbook.modified = new Date();

  const requestedMonth = metrics.period?.month || "";
  const month = /^\d{4}-\d{2}$/.test(requestedMonth) ? requestedMonth : todayKey().slice(0, 7);
  const monthLabel = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric", timeZone: TIME_ZONE })
    .format(new Date(`${month}-01T12:00:00Z`));
  const generatedLabel = new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: TIME_ZONE
  }).format(new Date(metrics.generatedAt || Date.now()));

  const summarySheet = workbook.addWorksheet("Resumo", {
    views: [{ state: "frozen", ySplit: 4, showGridLines: false }],
    pageSetup: { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0 }
  });
  summarySheet.columns = [
    { key: "name", width: 25 },
    { key: "reservations", width: 12 },
    { key: "sales", width: 16 },
    { key: "goal", width: 16 },
    { key: "projection", width: 12 },
    { key: "icm", width: 11 },
    { key: "below", width: 18 },
    { key: "belowRate", width: 13 },
    { key: "goalCommission", width: 18 },
    { key: "goalRate", width: 13 },
    { key: "super", width: 18 },
    { key: "superRate", width: 13 },
    { key: "commission", width: 18 },
    { key: "note", width: 36 }
  ];
  addSalesReportTitle(
    summarySheet,
    "Resumo de vendas e comissões",
    `Período: ${monthLabel} • Gerado em ${generatedLabel}`,
    "N"
  );
  const summaryHeaders = [
    "Responsável", "Reservas", "Venda", "Meta do mês", "Projeção %", "ICM %",
    "Meta não batida\n<100%", "% aplicada", "Meta batida\n100%–119,99%", "% aplicada",
    "Super meta batida\n≥120%", "% aplicada", "Comissão calculada", "Observação"
  ];
  summarySheet.getRow(4).values = summaryHeaders;
  styleExcelHeader(summarySheet.getRow(4));

  const teamSeller = (metrics.sellers || []).find((seller) => isTeamCardName(seller.name));
  const teamGoalMet = Number(teamSeller?.monthlyGoalPct) >= 100;
  const reportSellers = (metrics.sellers || [])
    .filter((seller) => !STRATEGIC_CHANNEL_SELLERS.includes(seller.name))
    .map((seller) => {
      const commission = metrics.frozenCommissions?.[seller.name] || (isTeamCardName(seller.name)
        ? teamManagerCommission(seller, metrics.period)
        : sellerCommission(seller, teamGoalMet));
      const activeAmount = Number(commission?.amount || 0);
      const appliedRate = Number(commission?.ratePct || 0) / 100;
      return {
        name: seller.name,
        reservations: Number(seller.reservationsMonth || 0),
        sales: Number(seller.salesMonth || 0),
        goal: Number(seller.monthlyGoal || 0),
        projection: Number(seller.mtdGoalPct || 0) / 100,
        icm: Number(seller.monthlyGoalPct || 0) / 100,
        below: commission?.tier === "below" ? activeAmount : null,
        belowRate: commission?.tier === "below" ? appliedRate : null,
        goalCommission: commission?.tier === "goal" ? activeAmount : null,
        goalRate: commission?.tier === "goal" ? appliedRate : null,
        super: commission?.tier === "super" ? activeAmount : null,
        superRate: commission?.tier === "super" ? appliedRate : null,
        commission: commission ? activeAmount : null,
        note: commission?.note || null
      };
    });

  reportSellers.forEach((item, index) => {
    const row = summarySheet.addRow(item);
    row.height = 24;
    row.font = { name: "Arial", size: 10, bold: isTeamCardName(item.name) };
    row.alignment = { vertical: "middle" };
    if (index % 2 === 1) {
      row.eachCell((cell) => {
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "F3F7FA" } };
      });
    }
    [7, 8].forEach((column) => {
      if (row.getCell(column).value !== null) row.getCell(column).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FDE7E7" } };
    });
    [9, 10].forEach((column) => {
      if (row.getCell(column).value !== null) row.getCell(column).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF4CC" } };
    });
    [11, 12].forEach((column) => {
      if (row.getCell(column).value !== null) row.getCell(column).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "DDF6EA" } };
    });
  });

  const summaryEndRow = 4 + reportSellers.length;
  summarySheet.autoFilter = { from: "A4", to: `N${summaryEndRow}` };
  summarySheet.getColumn(2).numFmt = "#,##0";
  [3, 4, 7, 9, 11, 13].forEach((column) => { summarySheet.getColumn(column).numFmt = '"R$" #,##0.00'; });
  [5, 6, 8, 10, 12].forEach((column) => { summarySheet.getColumn(column).numFmt = "0.00%"; });
  summarySheet.getColumn(14).alignment = { vertical: "middle", horizontal: "left", wrapText: true };
  summarySheet.getRow(summaryEndRow + 2).values = [
    "Totais do período", teamSeller?.reservationsMonth || 0, teamSeller?.salesMonth || 0,
    metrics.summary?.monthlyGoal || 0, null, null, null, null, null, null, null, null,
    reportSellers.reduce((total, item) => total + item.commission, 0), null
  ];
  const totalRow = summarySheet.getRow(summaryEndRow + 2);
  totalRow.font = { name: "Arial", size: 10, bold: true, color: { argb: "FFFFFF" } };
  totalRow.eachCell((cell) => { cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "2C3E50" } }; });
  totalRow.getCell(2).numFmt = "#,##0";
  [3, 4, 13].forEach((column) => { totalRow.getCell(column).numFmt = '"R$" #,##0.00'; });

  const detailSheet = workbook.addWorksheet("Vendas completas", {
    views: [{ state: "frozen", ySplit: 4, xSplit: 2, showGridLines: false }],
    pageSetup: { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0 }
  });
  detailSheet.columns = [
    { key: "dataVenda", width: 13 }, { key: "codigoReserva", width: 28 }, { key: "hotel", width: 24 },
    { key: "canal", width: 23 }, { key: "vendedor", width: 21 }, { key: "cliente", width: 34 },
    { key: "checkin", width: 13 }, { key: "checkout", width: 13 }, { key: "diarias", width: 10 },
    { key: "uh", width: 8 }, { key: "adultos", width: 10 }, { key: "criancas", width: 10 },
    { key: "valorTotal", width: 16 }, { key: "recebido", width: 16 }, { key: "aReceber", width: 16 },
    { key: "formaPagamento", width: 23 }, { key: "parcelas", width: 10 }, { key: "status", width: 15 },
    { key: "fonte", width: 20 }, { key: "observacoes", width: 48 }
  ];
  const detailedSales = (metrics.detailedSales || []).filter(includeSellerExcelSale);
  addSalesReportTitle(
    detailSheet,
    "Vendas completas",
    `Período: ${monthLabel} • ${detailedSales.length} vendas listadas`,
    "T"
  );
  detailSheet.getRow(4).values = [
    "Data Venda", "Código Reserva", "Hotel", "Canal", "Vendedor", "Cliente", "Check-in", "Check-out",
    "Diárias", "UHs", "Adultos", "Crianças", "Valor Total", "Recebido", "A Receber", "Forma Pagto",
    "Parcelas", "Status", "Fonte", "Observações"
  ];
  styleExcelHeader(detailSheet.getRow(4), "5A7D21");

  detailedSales.forEach((sale, index) => {
    const normalizedSale = Object.fromEntries(
      Object.entries(sale).map(([key, value]) => [key, value === "" ? null : value])
    );
    const row = detailSheet.addRow({
      ...normalizedSale,
      dataVenda: excelDateFromKey(sale.dataVenda),
      checkin: excelDateFromKey(sale.checkin),
      checkout: excelDateFromKey(sale.checkout)
    });
    row.height = 22;
    row.font = { name: "Arial", size: 9 };
    row.alignment = { vertical: "middle" };
    if (index % 2 === 1) {
      row.eachCell((cell) => {
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "F1F6E7" } };
      });
    }
  });
  const detailEndRow = 4 + detailedSales.length;
  detailSheet.autoFilter = { from: "A4", to: `T${Math.max(detailEndRow, 4)}` };
  [1, 7, 8].forEach((column) => { detailSheet.getColumn(column).numFmt = "dd/mm/yyyy"; });
  [9, 10, 11, 12, 17].forEach((column) => { detailSheet.getColumn(column).numFmt = "#,##0"; });
  [13, 14, 15].forEach((column) => { detailSheet.getColumn(column).numFmt = '"R$" #,##0.00'; });
  detailSheet.getColumn(20).alignment = { vertical: "middle", horizontal: "left", wrapText: true };

  return Buffer.from(await workbook.xlsx.writeBuffer());
}

function teamManagerCommission(seller, period = {}) {
  if (period.month >= "2026-10") return null;

  const icm = Number(seller?.monthlyGoalPct);
  const sales = Number(seller?.salesMonth);
  if (!Number.isFinite(icm) || !Number.isFinite(sales)) return null;

  const tier = icm < 100 ? "below" : icm < 120 ? "goal" : "super";
  const baseRatePct = tier === "below" ? 0.3 : tier === "goal" ? 0.6 : 0.8;
  const teamBonusPct = icm >= 100 ? 0.1 : 0;
  const ratePct = baseRatePct + teamBonusPct;

  const isJuly2026Prorated = period.month === "2026-07";

  return {
    tier,
    baseRatePct,
    teamBonusPct,
    ratePct,
    amount: isJuly2026Prorated ? 3064.27 : sales * ratePct / 100,
    note: isJuly2026Prorated ? "proporcional 16 dias de trabalho" : ""
  };
}

function sellerCommission(seller, teamGoalMet = false) {
  if (isTeamCardName(seller?.name)) return null;
  const icm = Number(seller?.monthlyGoalPct);
  const sales = Number(seller?.salesMonth);
  if (!Number.isFinite(icm) || !Number.isFinite(sales)) return null;

  const tier = icm < 100 ? "below" : icm < 120 ? "goal" : "super";
  const baseRatePct = tier === "below" ? 0.8 : tier === "goal" ? 1.2 : 1.4;
  const teamBonusPct = teamGoalMet && icm >= 100 ? 0.1 : 0;
  const ratePct = baseRatePct + teamBonusPct;

  return {
    tier,
    baseRatePct,
    teamBonusPct,
    ratePct,
    amount: sales * ratePct / 100
  };
}

function statusFromPct(value) {
  if (value === null) return "sem_meta";
  if (value >= 100) return "meta_batida";
  if (value >= 80) return "em_ritmo";
  return "abaixo";
}

const TV_SELLER_ORDER = [
  TEAM_CARD_NAME,
  "Aline Nunes",
  "Lara Reis",
  "Tatiana Vieira",
  "Emanoel Cesar",
  "Julia Reche",
  "Amanda Melgaco",
  "Site",
  "Operadoras",
  "OTAs",
  "Robo"
];

function tvOrder(name) {
  const index = TV_SELLER_ORDER.findIndex((item) => comparableKey(item) === comparableKey(name));
  return index === -1 ? TV_SELLER_ORDER.length : index;
}

function buildTvPayload(metrics) {
  return {
    audience: "tv-vendas",
    generatedAt: metrics.generatedAt,
    period: metrics.period,
    sellers: [...metrics.sellers]
      .filter((seller) => !STRATEGIC_CHANNEL_SELLERS.includes(seller.name))
      .sort((a, b) => tvOrder(a.name) - tvOrder(b.name))
      .map((seller) => ({
        name: seller.name,
        reservationsToday: seller.reservationsToday,
        reservationsMtd: seller.reservationsMtd,
        reservationsMonth: seller.reservationsMonth,
        dailyGoalPct: seller.dailyGoalPct,
        mtdGoalPct: seller.mtdGoalPct,
        monthlyGoalPct: seller.monthlyGoalPct,
        dailyStatus: statusFromPct(seller.dailyGoalPct),
        mtdStatus: statusFromPct(seller.mtdGoalPct),
        monthlyStatus: statusFromPct(seller.monthlyGoalPct)
      })),
    cartRecovery: metrics.cartRecovery || [],
    asksuite: metrics.asksuite || [],
    analytics: metrics.analytics || null
  };
}

const OPERATIONAL_RATING_FIELDS = [
  { key: "generalImpression", headers: ["Impressao Geral"], block: "Geral", detailedBlock: "Geral" },
  { key: "reservation", headers: ["Reserva"], block: "Geral", detailedBlock: "Reservas" },
  { key: "foodBreakfast", headers: ["Alimentos Cafe da Manha", "Cafe da manha"], block: "Alimentos", detailedBlock: "A&B" },
  { key: "foodAfternoonTea", headers: ["Alimentos Cha da Tarde", "Cha da tarde"], block: "Alimentos", detailedBlock: "A&B" },
  { key: "foodLunch", headers: ["Alimentos Almoco", "Almoco"], block: "Alimentos", detailedBlock: "A&B" },
  { key: "foodDinner", headers: ["Alimentos Jantar", "Jantar"], block: "Alimentos", detailedBlock: "A&B" },
  { key: "teamService", headers: ["Atendimento da equipe"], block: "Atendimento", detailedBlock: "Atendimento Equipe" },
  { key: "recreationTeam", headers: ["Equipe de Recreacao"], block: "Atendimento", detailedBlock: "Equipe de Recreação" },
  { key: "beachClub", headers: ["Atendimento da equipe do Beach Club"], block: "Atendimento", detailedBlock: "Atendimento Beach Club" },
  { key: "roomCleaning", headers: ["Limpeza do quarto"], block: "Apartamento", detailedBlock: "Limpeza do Quarto" },
  { key: "roomComfort", headers: ["Conforto do quarto"], block: "Apartamento", detailedBlock: "Conforto do Quarto" },
  { key: "apartmentComfort", headers: ["Conforto do apartamento"], block: "Apartamento" },
  { key: "apartmentInitialCleaning", headers: ["Limpeza inicial do apartamento"], block: "Apartamento" },
  { key: "apartmentEquipment", headers: ["Equipamentos / utensilios do apartamento"], block: "Apartamento" },
  { key: "apartmentLocation", headers: ["Localizacao do apartamento"], block: "Apartamento" },
  { key: "frontDesk", headers: ["Recepcao / Check-in / Check-out"], block: "Serviços", detailedBlock: "Recepção" },
  { key: "wifi", headers: ["Qualidade do Wi-fi"], block: "Serviços", detailedBlock: "Wi-Fi" },
  { key: "pool", headers: ["Area de lazer / piscina"], block: "Serviços", detailedBlock: "Área de Lazer" }
];

const OPERATIONAL_BLOCKS = ["Geral", "Alimentos", "Atendimento", "Apartamento", "Serviços"];
const DETAILED_OPERATIONAL_BLOCKS = [
  "Geral",
  "Reservas",
  "Recepção",
  "Atendimento Equipe",
  "Conforto do Quarto",
  "Limpeza do Quarto",
  "Wi-Fi",
  "Área de Lazer",
  "Atendimento Beach Club",
  "A&B"
];
const TRANCOSO_OPERATIONAL_BLOCKS = [
  "Geral",
  "Reservas",
  "Recepção",
  "Atendimento Equipe",
  "Conforto do Quarto",
  "Limpeza do Quarto",
  "Wi-Fi",
  "Área de Lazer",
  "A&B"
];
const DETAILED_OPERATIONAL_HOTELS = new Set([
  "sueds plaza",
  "sueds premium",
  "sueds segundo sol",
  "sueds cabralia",
  "sueds trancoso"
]);
const OPERATIONAL_HOTEL_ORDER = [
  "SUEDS CABRALIA",
  "SUEDS SEGUNDO SOL",
  "SUEDS PLAZA",
  "SUEDS PREMIUM",
  "SUEDS TRANCOSO",
  "CASAS SUEDS ARRAIAL"
];
const OPERATIONAL_HOTELS_BY_SLUG = {
  "sueds-cabralia": "SUEDS CABRALIA",
  "sueds-segundo-sol": "SUEDS SEGUNDO SOL",
  "sueds-plaza": "SUEDS PLAZA",
  "sueds-premium": "SUEDS PREMIUM",
  "sueds-trancoso": "SUEDS TRANCOSO",
  "casas-sueds-arraial": "CASAS SUEDS ARRAIAL"
};
const OPERATIONAL_REQUIRED_RATING_KEYS_BY_HOTEL = {
  "sueds cabralia": ["generalImpression", "reservation", "frontDesk", "teamService", "roomComfort", "roomCleaning", "wifi", "pool", "beachClub", "foodBreakfast", "foodDinner"],
  "sueds segundo sol": ["generalImpression", "reservation", "frontDesk", "teamService", "roomComfort", "roomCleaning", "wifi", "pool", "beachClub", "foodBreakfast", "foodLunch", "foodDinner"],
  "sueds plaza": ["generalImpression", "reservation", "frontDesk", "teamService", "roomComfort", "roomCleaning", "wifi", "pool", "beachClub", "foodBreakfast", "foodLunch", "foodDinner"],
  "sueds premium": ["generalImpression", "reservation", "frontDesk", "teamService", "roomComfort", "roomCleaning", "wifi", "pool", "beachClub", "foodBreakfast", "foodLunch", "foodDinner"],
  "sueds trancoso": ["generalImpression", "reservation", "frontDesk", "teamService", "roomComfort", "roomCleaning", "wifi", "pool", "foodBreakfast", "foodAfternoonTea"],
  "casas sueds arraial": ["generalImpression", "reservation", "teamService", "apartmentComfort", "apartmentInitialCleaning", "apartmentEquipment", "wifi", "apartmentLocation"]
};

const PLAZA_RECREATION_HEADER = "Equipe de Recreacao";

const OPINION_SUBMISSION_HEADERS = [
  "ID Arquivo",
  "Data Processamento",
  "Hotel",
  "Nome Arquivo",
  "Link Foto",
  "Origem",
  "Hotel Slug",
  "Form Version",
  "Idioma",
  "Nome Hospede",
  "Apartamento",
  "Data Entrada",
  "Data Saida",
  "Impressao Geral",
  "Reserva",
  "Recepcao / Check-in / Check-out",
  "Atendimento da equipe",
  "Conforto do quarto",
  "Limpeza do quarto",
  "Conforto do apartamento",
  "Limpeza inicial do apartamento",
  "Equipamentos / utensilios do apartamento",
  "Localizacao do apartamento",
  "Qualidade do Wi-fi",
  "Area de lazer / piscina",
  "Atendimento da equipe do Beach Club",
  "Alimentos Cafe da Manha",
  "Alimentos Cha da Tarde",
  "Alimentos Almoco",
  "Alimentos Jantar",
  "Comentarios",
  "Destaques",
  "Problemas Identificados",
  "Nota Calculada %",
  "Confianca %",
  "Status",
  "Responsavel Revisao",
  "Observacao Revisao",
  "Data Revisao",
  "Identificador Dispositivo"
];
const OPINION_INCIDENT_HEADERS = [
  "Status Ocorrencia",
  "Data Status Ocorrencia",
  "Responsavel Status Ocorrencia",
  "Observacao Tratativa Ocorrencia"
];

const OPINION_FORM_HOTELS = {
  "sueds-cabralia": { hotel: "SUEDS CABRALIA" },
  "sueds-segundo-sol": { hotel: "SUEDS SEGUNDO SOL" },
  "sueds-plaza": { hotel: "SUEDS PLAZA" },
  "sueds-premium": { hotel: "SUEDS PREMIUM" },
  "sueds-trancoso": { hotel: "SUEDS TRANCOSO" },
  "casas-sueds-arraial": { hotel: "CASAS SUEDS ARRAIAL" }
};
const OPINION_ACTIVE_FORM_SLUGS = new Set([
  "sueds-cabralia",
  "sueds-segundo-sol",
  "sueds-plaza",
  "sueds-premium",
  "sueds-trancoso",
  "casas-sueds-arraial"
]);
const OPINION_MIN_FORM_VERSION = "20260719";
const OPINION_OPERATIONAL_START_DATE = "2026-07-24";

function ratingScore(value) {
  const key = comparableKey(value);
  if (!key) return null;
  if (key === "excelente" || key === "otimo") return 100;
  if (key === "muito bom") return 75;
  if (key === "bom") return 50;
  if (key === "regular") return 25;
  return null;
}

function operationalStatus(score) {
  if (score === null || score === undefined) return "sem_dados";
  if (score >= 90) return "excelente";
  if (score >= 75) return "bom";
  if (score >= 60) return "atencao";
  return "critico";
}

function average(values) {
  const valid = values.filter((value) => Number.isFinite(value));
  if (!valid.length) return null;
  return Math.round(valid.reduce((sumValue, value) => sumValue + value, 0) / valid.length);
}

function operationalOpinionCapturedAt(item, processedAt) {
  const photoUrl = String(item["Link Foto"] || "").trim();
  const fileName = String(item["Nome Arquivo"] || "").trim();
  if (!photoUrl || !fileName) return processedAt;

  const match = fileName.match(/(?:^|_)(20\d{2})(\d{2})(\d{2})(?=_|\.|$)/);
  if (!match) return processedAt;
  const capturedAt = new Date(`${match[1]}-${match[2]}-${match[3]}T12:00:00-03:00`);
  return Number.isNaN(capturedAt.getTime()) ? processedAt : capturedAt;
}

function operationalWeekdayNumber(dateValue) {
  const parts = String(dateValue || "").split("-").map(Number);
  if (parts.length !== 3 || !parts.every(Number.isFinite)) return null;
  return new Date(Date.UTC(parts[0], parts[1] - 1, parts[2], 12)).getUTCDay();
}

function operationalOpinionMatchesPeriod(opinion, period = {}) {
  const date = period.date || "";
  const month = period.month || (date ? date.slice(0, 7) : "");
  if (date) return opinion.dateKey === date;

  const weekdayNumber = { tuesday: 2, friday: 5 }[period.weekday] ?? null;
  const opinionWeekday = operationalWeekdayNumber(opinion.dateKey);
  return (!opinion.monthKey || opinion.monthKey === month)
    && (weekdayNumber === null || opinionWeekday === weekdayNumber);
}

function normalizeOperationalApartment(hotel, value) {
  const apartment = String(value || "").trim();
  if (comparableKey(hotel) !== "sueds trancoso") return apartment;
  const digits = apartment.replace(/\D/g, "");
  if (/^10[1-9]$/.test(digits)) return `0${digits.slice(-1)}`;
  if (/^[1-9]$/.test(digits)) return `0${digits}`;
  return apartment;
}

function isPlazaRecreationForm(hotel, version) {
  return comparableKey(hotel) === "sueds plaza" && version === OPINION_FORM_20261111.version;
}

function newOpinionRatingKeys(hotel, formVersion) {
  if (formVersion !== OPINION_FORM_20261111.version) return null;
  const hotelSlug = normalizeOpinionHotelSlug(hotel);
  if (!OPINION_FORM_20261111.hotels[hotelSlug]) return null;
  return new Set(opinionOmrProfile({ hotelSlug, formVersion }).fields.map(([key]) => key));
}

function normalizeOperationalOpinion(item) {
  const processedAt = parseDate(item["Data Processamento"]);
  const capturedAt = operationalOpinionCapturedAt(item, processedAt);
  const incidentStatusAt = parseDate(item["Data Status Ocorrencia"]);
  const incidentStatusValue = String(item["Status Ocorrencia"] || "").trim();
  const formVersion = String(item["Form Version"] || "").trim();
  const newRatingKeys = newOpinionRatingKeys(item.Hotel, formVersion);
  const fieldScores = {};
  OPERATIONAL_RATING_FIELDS.forEach((field) => {
    if (newRatingKeys ? !newRatingKeys.has(field.key) : field.key === "recreationTeam") return;
    fieldScores[field.key] = ratingScore(firstFilledValue(item, field.headers));
  });

  return {
    fileId: String(item["ID Arquivo"] || "").trim(),
    processedAt,
    capturedAt,
    dateKey: capturedAt ? dateKey(capturedAt) : "",
    monthKey: capturedAt ? monthKey(capturedAt) : "",
    hotel: String(item.Hotel || "Nao identificado").trim() || "Nao identificado",
    photoUrl: String(item["Link Foto"] || "").trim(),
    guestName: String(item["Nome Hospede"] || "").trim(),
    apartment: normalizeOperationalApartment(item.Hotel, item.Apartamento),
    checkIn: String(item["Data Entrada"] || "").trim(),
    checkOut: String(item["Data Saida"] || "").trim(),
    language: String(item.Idioma || "").trim(),
    comments: String(item.Comentarios || "").trim(),
    highlights: String(item.Destaques || "").trim(),
    issues: String(item["Problemas Identificados"] || "").trim(),
    incidentStatus: normalizeOperationalIncidentStatus(incidentStatusValue),
    hasIncidentStatus: Boolean(incidentStatusValue),
    incidentStatusAt,
    incidentStatusActor: String(item["Responsavel Status Ocorrencia"] || "").trim(),
    incidentTreatmentNotes: String(item["Observacao Tratativa Ocorrencia"] || "").trim(),
    status: String(item.Status || "").trim(),
    reviewReason: String(item["Observacao Revisao"] || "").trim(),
    confidence: parseDecimalNumber(item["Confianca %"]),
    origin: String(item.Origem || "").trim(),
    formVersion,
    deviceId: String(item["Identificador Dispositivo"] || "").trim(),
    fieldScores
  };
}

function hasCurrentOperationalFormVersion(opinion) {
  const version = String(opinion.formVersion || "").replace(/\D/g, "");
  return Boolean(version) && version >= OPINION_MIN_FORM_VERSION;
}

function isOperationalTestOpinion(opinion) {
  const guest = comparableKey(opinion.guestName);
  const comments = comparableKey(opinion.comments);
  return guest.includes("fake")
    || comments === "teste"
    || comments.startsWith("teste ")
    || comments === "testando"
    || comments === "testyando"
    || comments.startsWith("testing ");
}

function isCurrentOperationalOpinion(opinion) {
  if (!hasCurrentOperationalFormVersion(opinion) || isOperationalTestOpinion(opinion)) return false;
  const status = normalizeTextKey(opinion.status);
  return status === "aprovado"
    || status === "digital"
    || (status === "revisao" && hasAllRecognizedOperationalRatings(opinion));
}

function hasAllRecognizedOperationalRatings(opinion) {
  const newRatingKeys = newOpinionRatingKeys(opinion.hotel, opinion.formVersion);
  const requiredKeys = newRatingKeys
    ? [...newRatingKeys]
    : OPERATIONAL_REQUIRED_RATING_KEYS_BY_HOTEL[comparableKey(opinion.hotel)] || [];
  return requiredKeys.length > 0
    && requiredKeys.every((key) => Number.isFinite(opinion.fieldScores?.[key]));
}

function isOperationalOpinionPendingReview(opinion) {
  return normalizeTextKey(opinion.status) === "revisao" && !isCurrentOperationalOpinion(opinion);
}

function operationalOpinionReviewFields(opinion) {
  const fields = opinionOmrProfile({ hotel: opinion.hotel, formVersion: opinion.formVersion }).fields;
  const ratingKeys = newOpinionRatingKeys(opinion.hotel, opinion.formVersion)
    || new Set(OPERATIONAL_REQUIRED_RATING_KEYS_BY_HOTEL[comparableKey(opinion.hotel)] || []);
  return fields.filter(([key]) => ratingKeys.has(key)).map(([key, label]) => ({
    key,
    label,
    score: opinion.fieldScores[key]
  }));
}

function isCurrentOperationalRecord(opinion) {
  if (!hasCurrentOperationalFormVersion(opinion) || isOperationalTestOpinion(opinion)) return false;
  const status = normalizeTextKey(opinion.status);
  if (status === "aprovado" || status === "digital") return true;
  return status === "revisao" && opinion.dateKey >= OPINION_OPERATIONAL_START_DATE;
}

function operationalOpinionPhotoSignature(opinion) {
  const apartment = comparableKey(opinion.apartment);
  const guest = comparableKey(opinion.guestName);
  if (!opinion.photoUrl || (!apartment && !guest)) return "";
  return JSON.stringify({
    hotel: comparableKey(opinion.hotel),
    date: opinion.dateKey,
    apartment,
    guest,
    checkIn: comparableKey(opinion.checkIn),
    checkOut: comparableKey(opinion.checkOut),
    language: comparableKey(opinion.language),
    scores: OPERATIONAL_RATING_FIELDS.map((field) => (
      Number.isFinite(opinion.fieldScores?.[field.key]) ? opinion.fieldScores[field.key] : null
    )),
    text: comparableKey(opinion.comments || opinion.issues || opinion.highlights)
  });
}

function dedupeOperationalOpinions(opinions = []) {
  const unique = [];
  const photoSignatures = new Map();
  opinions.forEach((opinion) => {
    const signature = operationalOpinionPhotoSignature(opinion);
    if (!signature) {
      unique.push(opinion);
      return;
    }
    const existingIndex = photoSignatures.get(signature);
    if (existingIndex === undefined) {
      photoSignatures.set(signature, unique.length);
      unique.push(opinion);
      return;
    }
    if (opinion.hasIncidentStatus && !unique[existingIndex].hasIncidentStatus) {
      unique[existingIndex] = opinion;
    }
  });
  return unique;
}

function summarizeOperationalHotel(hotel, opinions) {
  const hotelKey = comparableKey(hotel);
  const usesDetailedBlocks = DETAILED_OPERATIONAL_HOTELS.has(hotelKey);
  const isTrancoso = hotelKey === "sueds trancoso";
  const blocks = isTrancoso
    ? TRANCOSO_OPERATIONAL_BLOCKS
    : usesDetailedBlocks
      ? DETAILED_OPERATIONAL_BLOCKS
      : OPERATIONAL_BLOCKS;
  const displayedBlocks = hotelKey === "sueds plaza"
    && opinions.some((opinion) => isPlazaRecreationForm(hotel, opinion.formVersion))
    ? [...blocks.slice(0, -1), "Equipe de Recreação", blocks.at(-1)]
    : blocks;
  const blockScores = displayedBlocks.map((block) => {
    const scores = [];
    opinions.forEach((opinion) => {
      OPERATIONAL_RATING_FIELDS
        .filter((field) => {
          const fieldBlock = isTrancoso
            ? field.trancosoBlock || field.detailedBlock
            : usesDetailedBlocks
              ? field.detailedBlock
              : field.block;
          return fieldBlock === block;
        })
        .forEach((field) => {
          const score = opinion.fieldScores[field.key];
          if (Number.isFinite(score)) scores.push(score);
        });
    });
    const score = average(scores);
    return {
      label: block,
      score,
      answered: scores.length,
      status: operationalStatus(score)
    };
  });

  const allScores = [];
  opinions.forEach((opinion) => {
    Object.values(opinion.fieldScores).forEach((score) => {
      if (Number.isFinite(score)) allScores.push(score);
    });
  });

  const finalScore = average(allScores);
  const recentHighlights = opinions
    .map((opinion) => opinion.highlights)
    .filter(Boolean)
    .slice(-2);
  const recentIssues = opinions
    .map((opinion) => opinion.issues)
    .filter(Boolean)
    .slice(-2);

  return {
    hotel,
    opinions: opinions.length,
    respondingRooms: new Set(
      opinions.map((opinion) => comparableKey(opinion.apartment)).filter(Boolean)
    ).size,
    respondingRoomDays: new Set(
      opinions
        .map((opinion) => {
          const apartment = comparableKey(opinion.apartment);
          return opinion.dateKey && apartment ? `${opinion.dateKey}|${apartment}` : "";
        })
        .filter(Boolean)
    ).size,
    answeredItems: allScores.length,
    finalScore,
    status: operationalStatus(finalScore),
    blocks: blockScores,
    highlights: recentHighlights,
    issues: recentIssues
  };
}

function emptyOperationalHotel(hotel) {
  return {
    hotel,
    opinions: 0,
    respondingRooms: 0,
    respondingRoomDays: 0,
    answeredItems: 0,
    finalScore: null,
    status: "sem_dados",
    blocks: OPERATIONAL_BLOCKS.map((block) => ({
      label: block,
      score: null,
      answered: 0,
      status: "sem_dados"
    })),
    highlights: [],
    issues: []
  };
}

function operationalPeriodDateKeys({ date = "", month = "", weekday = "" } = {}) {
  if (date) return [date];
  if (!/^\d{4}-\d{2}$/.test(month)) return [];
  const today = todayKey();
  const lastDay = month === today.slice(0, 7)
    ? Number(today.slice(8, 10))
    : month < today.slice(0, 7) ? daysInMonth(month) : 0;
  const weekdayNumber = { tuesday: 2, friday: 5 }[weekday] ?? null;
  return Array.from({ length: lastDay }, (_, index) => `${month}-${String(index + 1).padStart(2, "0")}`)
    .filter((key) => weekdayNumber === null || operationalWeekdayNumber(key) === weekdayNumber);
}

function operationalRespondingRoomsByDate(opinions = []) {
  const roomsByDate = new Map();
  opinions.forEach((opinion) => {
    const apartment = comparableKey(opinion.apartment);
    if (!opinion.dateKey || !apartment) return;
    if (!roomsByDate.has(opinion.dateKey)) roomsByDate.set(opinion.dateKey, new Set());
    roomsByDate.get(opinion.dateKey).add(apartment);
  });
  return new Map([...roomsByDate].map(([date, rooms]) => [date, rooms.size]));
}

function operationalOccupancyByHotel(records = [], dates = []) {
  if (!dates.length) return new Map();
  const totals = new Map();
  records.forEach((record) => {
    const inventory = biReportsInventory(record.hotel);
    const checkin = kpiDateKey(record.checkin);
    const checkout = kpiDateKey(record.checkout);
    if (!inventory || !isCountedSaleStatus(record) || !checkin || !checkout) return;
    const key = comparableKey(inventory.label);
    const total = totals.get(key) || { occupiedRoomNights: 0, occupiedRoomNightsByDate: new Map(), days: dates.length };
    const rooms = Math.max(biReportsRoomCount(record), parseNumber(record.reservationCount), 1);
    dates.forEach((date) => {
      if (date >= checkin && date < checkout) {
        total.occupiedRoomNights += rooms;
        total.occupiedRoomNightsByDate.set(
          date,
          (total.occupiedRoomNightsByDate.get(date) || 0) + rooms
        );
      }
    });
    totals.set(key, total);
  });
  return totals;
}

function operationalResponseMetric(occupancy, respondingRoomDays, isAverage = false, respondingRoomsByDate = new Map()) {
  if (!occupancy) return null;
  const days = occupancy.days || 0;
  const occupied = days ? occupancy.occupiedRoomNights / days : 0;
  const respondingRooms = isAverage && days ? respondingRoomDays / days : respondingRoomDays;
  const dailyResponseRates = isAverage
    ? [...respondingRoomsByDate.entries()]
      .map(([date, respondingRooms]) => {
        const occupiedRooms = occupancy.occupiedRoomNightsByDate?.get(date) || 0;
        return occupiedRooms ? Math.floor(respondingRooms / occupiedRooms * 100) : null;
      })
      .filter(Number.isFinite)
    : [];
  return {
    occupied,
    respondingRooms,
    occupiedRoomDays: occupancy.occupiedRoomNights,
    respondingRoomDays,
    responseRate: isAverage
      ? (dailyResponseRates.length ? Math.floor(average(dailyResponseRates)) : null)
      : occupancy.occupiedRoomNights
        ? Math.floor(respondingRoomDays / occupancy.occupiedRoomNights * 100)
      : null,
    isAverage
  };
}

const PLAZA_OMR_RATING_OPTIONS = ["Excelente", "Muito bom", "Bom", "Regular"];
const PLAZA_OMR_FIELDS = [
  ["generalImpression", "Impressao Geral"],
  ["reservation", "Reserva"],
  ["frontDesk", "Recepcao / Check-in / Check-out"],
  ["teamService", "Atendimento da equipe"],
  ["roomComfort", "Conforto do quarto"],
  ["roomCleaning", "Limpeza do quarto"],
  ["wifi", "Qualidade do Wi-fi"],
  ["pool", "Area de lazer / piscina"],
  ["beachClub", "Atendimento da equipe do Beach Club"],
  ["foodBreakfast", "Alimentos Cafe da Manha"],
  ["foodLunch", "Alimentos Almoco"],
  ["foodDinner", "Alimentos Jantar"]
];

const PLAZA_RECREATION_OMR_FIELDS = [
  ...PLAZA_OMR_FIELDS.slice(0, 9),
  ["recreationTeam", PLAZA_RECREATION_HEADER],
  PLAZA_OMR_FIELDS[9],
  PLAZA_OMR_FIELDS[11]
];

const PLAZA_OMR_TEMPLATES = {
  "20260719": {
    form: "sueds-plaza-20260719",
    fallback: {
      columns: [0.607, 0.724, 0.836, 0.933],
      rows: [0.168, 0.229, 0.296, 0.339, 0.381, 0.424, 0.466, 0.509, 0.552, 0.636, 0.680, 0.721]
    },
    guides: {
      columns: [0.584, 0.711, 0.838, 0.965],
      rows: [0.149, 0.214, 0.283, 0.328, 0.373, 0.418, 0.463, 0.507, 0.552, 0.614, 0.659, 0.700]
    }
  },
  "20260729": {
    form: "sueds-plaza-20260729",
    fallback: {
      columns: [0.585, 0.710, 0.835, 0.963],
      rows: [0.205, 0.270, 0.339, 0.384, 0.429, 0.473, 0.517, 0.561, 0.605, 0.668, 0.712, 0.752]
    },
    guides: {
      columns: [0.584, 0.711, 0.838, 0.965],
      rows: [0.1852, 0.2501, 0.3191, 0.3641, 0.4093, 0.4531, 0.4972, 0.5411, 0.5850, 0.6478, 0.6920, 0.7324]
    }
  }
};

const PLAZA_RECREATION_OMR_TEMPLATE = {
  form: "sueds-plaza-20261111",
  guides: {
    columns: [0.584, 0.710, 0.835, 0.961],
    rows: [0.177, 0.239, 0.306, 0.352, 0.398, 0.442, 0.486, 0.531, 0.575, 0.619, 0.691, 0.734]
  },
  fallback: {
    columns: [0.584, 0.710, 0.835, 0.961],
    rows: [0.197, 0.259, 0.326, 0.372, 0.418, 0.462, 0.506, 0.551, 0.595, 0.639, 0.711, 0.754]
  }
};

const CURRENT_OMR_TEMPLATE = {
  fallback: {
    columns: [0.585, 0.710, 0.835, 0.963],
    rows: [0.205, 0.270, 0.339, 0.384, 0.429, 0.473, 0.517, 0.561, 0.605, 0.668, 0.712, 0.752]
  },
  guides: {
    columns: [0.584, 0.711, 0.838, 0.965],
    rows: [0.1852, 0.2501, 0.3191, 0.3641, 0.4093, 0.4531, 0.4972, 0.5411, 0.5850, 0.6478, 0.6920, 0.7324]
  }
};
const OPINION_OMR_PROFILES = {
  "sueds-plaza": {
    fields: PLAZA_OMR_FIELDS,
    templates: PLAZA_OMR_TEMPLATES
  },
  "sueds-segundo-sol": {
    fields: PLAZA_OMR_FIELDS,
    templates: {
      "20260729": { form: "sueds-segundo-sol-20260729", ...CURRENT_OMR_TEMPLATE }
    }
  },
  "sueds-premium": {
    fields: PLAZA_OMR_FIELDS,
    templates: {
      "20260729": { form: "sueds-premium-20260729", ...CURRENT_OMR_TEMPLATE }
    }
  },
  "sueds-cabralia": {
    fields: [
      ["generalImpression", "Impressao Geral"],
      ["reservation", "Reserva"],
      ["frontDesk", "Recepcao / Check-in / Check-out"],
      ["teamService", "Atendimento da equipe"],
      ["roomComfort", "Conforto do quarto"],
      ["roomCleaning", "Limpeza do quarto"],
      ["wifi", "Qualidade do Wi-fi"],
      ["pool", "Area de lazer / piscina"],
      ["beachClub", "Atendimento da equipe do Beach Club"],
      ["foodBreakfast", "Alimentos Cafe da Manha"],
      ["foodDinner", "Alimentos Jantar"]
    ],
    templates: {
      "20260729": {
        form: "sueds-cabralia-20260729",
        fallback: {
          columns: [0.585, 0.710, 0.835, 0.963],
          rows: [0.199, 0.263, 0.330, 0.376, 0.420, 0.464, 0.510, 0.554, 0.600, 0.663, 0.708]
        },
        guides: {
          columns: [0.584, 0.711, 0.838, 0.965],
          rows: [0.179, 0.243, 0.310, 0.356, 0.400, 0.444, 0.490, 0.534, 0.580, 0.643, 0.688]
        }
      }
    }
  },
  "sueds-trancoso": {
    fields: [
      ["generalImpression", "Impressao Geral"],
      ["reservation", "Reserva"],
      ["frontDesk", "Recepcao / Check-in / Check-out"],
      ["teamService", "Atendimento da equipe"],
      ["roomComfort", "Conforto do quarto"],
      ["roomCleaning", "Limpeza do quarto"],
      ["wifi", "Qualidade do Wi-fi"],
      ["pool", "Area de lazer / piscina"],
      ["foodBreakfast", "Alimentos Cafe da Manha"],
      ["foodAfternoonTea", "Alimentos Cha da Tarde"]
    ],
    templates: {
      "20260729": {
        form: "sueds-trancoso-20260729",
        fallback: {
          columns: [0.585, 0.710, 0.835, 0.963],
          rows: [0.199, 0.263, 0.331, 0.376, 0.421, 0.466, 0.511, 0.556, 0.629, 0.673]
        },
        guides: {
          columns: [0.584, 0.711, 0.838, 0.965],
          rows: [0.179, 0.243, 0.311, 0.356, 0.401, 0.446, 0.491, 0.536, 0.609, 0.653]
        }
      }
    }
  },
  "casas-sueds-arraial": {
    fields: [
      ["generalImpression", "Impressao Geral"],
      ["reservation", "Reserva"],
      ["teamService", "Atendimento da equipe"],
      ["apartmentComfort", "Conforto do apartamento"],
      ["apartmentInitialCleaning", "Limpeza inicial do apartamento"],
      ["apartmentEquipment", "Equipamentos / utensilios do apartamento"],
      ["wifi", "Qualidade do Wi-fi"],
      ["apartmentLocation", "Localizacao do apartamento"]
    ],
    templates: {
      "20260729": {
        form: "casas-sueds-arraial-20260729",
        fallback: {
          columns: [0.585, 0.710, 0.835, 0.963],
          rows: [0.199, 0.263, 0.330, 0.374, 0.420, 0.465, 0.510, 0.554]
        },
        guides: {
          columns: [0.584, 0.711, 0.838, 0.965],
          rows: [0.179, 0.243, 0.310, 0.354, 0.400, 0.445, 0.490, 0.534]
        }
      }
    }
  }
};

const OPINION_20261111_GRIDS = {
  "sueds-segundo-sol": {
    columns: [0.578, 0.708, 0.836, 0.963],
    rows: [0.177, 0.240, 0.309, 0.355, 0.401, 0.444, 0.489, 0.535, 0.580, 0.643, 0.689]
  },
  "sueds-premium": {
    columns: [0.578, 0.707, 0.836, 0.964],
    rows: [0.175, 0.239, 0.306, 0.351, 0.398, 0.444, 0.487, 0.534, 0.577, 0.641]
  },
  "sueds-cabralia": {
    columns: [0.580, 0.709, 0.838, 0.966],
    rows: [0.176, 0.240, 0.309, 0.354, 0.399, 0.444, 0.489, 0.534, 0.578, 0.643, 0.688]
  },
  "sueds-trancoso": {
    columns: [0.576, 0.704, 0.833, 0.963],
    rows: [0.180, 0.243, 0.311, 0.356, 0.403, 0.447, 0.492, 0.536, 0.607, 0.651]
  },
  "casas-sueds-arraial": {
    columns: [0.576, 0.707, 0.836, 0.963],
    rows: [0.180, 0.243, 0.310, 0.356, 0.402, 0.447, 0.490, 0.536]
  }
};

function opinionOmrProfile(body = {}) {
  const requestedSlug = normalizeOpinionHotelSlug(body.hotelSlug || body.hotel || "sueds-plaza");
  const slug = OPINION_OMR_PROFILES[requestedSlug] ? requestedSlug : "sueds-plaza";
  const profile = OPINION_OMR_PROFILES[slug];
  const version = OPINION_FORM_20261111.version;
  if (String(body.formVersion || "").trim() !== version) return { slug, ...profile };
  const guides = OPINION_20261111_GRIDS[slug];
  const { removedFields } = OPINION_FORM_20261111.hotels[slug];
  return {
    slug,
    fields: guides ? profile.fields.filter(([key]) => !removedFields.includes(key)) : PLAZA_RECREATION_OMR_FIELDS,
    templates: {
      [version]: guides
        ? { form: `${slug}-${version}`, guides, fallback: { ...guides, rows: guides.rows.map((row) => row + 0.020) } }
        : PLAZA_RECREATION_OMR_TEMPLATE
    }
  };
}

function opinionOmrTemplate(profile, formVersion) {
  const version = String(formVersion || "").replace(/\D/g, "");
  const entries = Object.entries(profile.templates);
  return profile.templates[version] || entries[entries.length - 1][1];
}

function selectOpinionOmrGuideGrid(markers, bubbleCandidates, profile, formVersion) {
  const requestedVersion = String(formVersion || "").replace(/\D/g, "");
  return Object.entries(profile.templates)
    .map(([templateVersion, template]) => ({
      ...buildOmrGuideGrid(markers, bubbleCandidates, template.guides),
      template,
      templateVersion
    }))
    .sort((left, right) => (
      right.refinedRows - left.refinedRows ||
      Number(right.templateVersion === requestedVersion) - Number(left.templateVersion === requestedVersion)
    ))[0];
}

function hasOmrAccess(req, url) {
  if (!OPINION_OMR_TOKEN) return true;
  const provided = getHeader(req, "x-omr-token") || getHeader(req, "authorization").replace(/^Bearer\s+/i, "") || url.searchParams.get("token") || "";
  if (!provided) return false;
  const expectedBuffer = Buffer.from(OPINION_OMR_TOKEN);
  const providedBuffer = Buffer.from(provided);
  return expectedBuffer.length === providedBuffer.length && crypto.timingSafeEqual(expectedBuffer, providedBuffer);
}

function hasOpinionUploadAccess(req, url) {
  if (!OPINION_UPLOAD_TOKEN) return false;
  const provided = getHeader(req, "x-upload-token") || getHeader(req, "authorization").replace(/^Bearer\s+/i, "") || url.searchParams.get("token") || "";
  if (provided && safeEqualText(OPINION_UPLOAD_TOKEN, provided)) return true;
  return isValidOpinionUploadSession(readCookie(req, "sueds_opinion_upload"));
}

function safeEqualText(expected, provided) {
  const expectedBuffer = Buffer.from(String(expected || ""));
  const providedBuffer = Buffer.from(String(provided || ""));
  return expectedBuffer.length === providedBuffer.length && crypto.timingSafeEqual(expectedBuffer, providedBuffer);
}

function readCookie(req, name) {
  const cookieHeader = getHeader(req, "cookie");
  if (!cookieHeader) return "";
  for (const part of cookieHeader.split(";")) {
    const separator = part.indexOf("=");
    if (separator < 0 || part.slice(0, separator).trim() !== name) continue;
    return part.slice(separator + 1).trim();
  }
  return "";
}

function anonymousOpinionDeviceId(req, res) {
  let token = readCookie(req, OPINION_DEVICE_COOKIE);
  if (!/^[a-f0-9]{64}$/.test(token)) {
    token = crypto.randomBytes(32).toString("hex");
    const secure = getHeader(req, "x-forwarded-proto").toLowerCase() === "https" ? "; Secure" : "";
    res.setHeader(
      "set-cookie",
      `${OPINION_DEVICE_COOKIE}=${token}; Max-Age=${OPINION_DEVICE_COOKIE_TTL_SECONDS}; Path=/; HttpOnly; SameSite=Lax${secure}`
    );
  }
  return crypto
    .createHmac("sha256", OPERATIONAL_ACCESS_SECRET)
    .update(token)
    .digest("hex")
    .slice(0, 32);
}

function createOpinionUploadSession() {
  const expiresAt = Math.floor(Date.now() / 1000) + OPINION_UPLOAD_SESSION_TTL_SECONDS;
  const payload = `v1.${expiresAt}.${crypto.randomBytes(12).toString("hex")}`;
  const signature = crypto.createHmac("sha256", OPINION_UPLOAD_TOKEN).update(payload).digest("base64url");
  return `${payload}.${signature}`;
}

function isValidOpinionUploadSession(session) {
  const parts = String(session || "").split(".");
  if (parts.length !== 4 || parts[0] !== "v1" || !/^\d+$/.test(parts[1]) || !/^[a-f0-9]{24}$/.test(parts[2])) return false;
  const expiresAt = Number(parts[1]);
  const now = Math.floor(Date.now() / 1000);
  if (expiresAt <= now || expiresAt > now + OPINION_UPLOAD_SESSION_TTL_SECONDS + 60) return false;
  const payload = parts.slice(0, 3).join(".");
  const expected = crypto.createHmac("sha256", OPINION_UPLOAD_TOKEN).update(payload).digest("base64url");
  return safeEqualText(expected, parts[3]);
}

function setOpinionUploadSessionCookie(req, res) {
  const secure = getHeader(req, "x-forwarded-proto").toLowerCase() === "https" ? "; Secure" : "";
  res.setHeader(
    "set-cookie",
    `sueds_opinion_upload=${createOpinionUploadSession()}; Max-Age=${OPINION_UPLOAD_SESSION_TTL_SECONDS}; Path=/api/operacional/opinarios-upload; HttpOnly; SameSite=Strict${secure}`
  );
}

function safeDecodedHeader(req, name, maxLength = 120) {
  const raw = String(getHeader(req, name) || "").slice(0, maxLength * 3);
  try {
    return decodeURIComponent(raw).replace(/[\r\n\0]/g, " ").trim().slice(0, maxLength);
  } catch (error) {
    return raw.replace(/[\r\n\0]/g, " ").trim().slice(0, maxLength);
  }
}

function safeOpinionUploadId(value) {
  const id = String(value || "").trim();
  return /^[A-Za-z0-9_-]{8,80}$/.test(id) ? id : crypto.randomBytes(12).toString("hex");
}

function opinionUploadTimestamp() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23"
  }).formatToParts(new Date());
  const value = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${value.year}${value.month}${value.day}_${value.hour}${value.minute}${value.second}`;
}

function driveQueryValue(value) {
  return String(value || "").replace(/\\/g, "\\\\").replace(/'/g, "\\'");
}

async function findUploadedOpinionPhotoByProperty(folderId, property, value, token) {
  const query = `'${driveQueryValue(folderId)}' in parents and trashed = false and appProperties has { key='${driveQueryValue(property)}' and value='${driveQueryValue(value)}' }`;
  const url = new URL("https://www.googleapis.com/drive/v3/files");
  url.searchParams.set("q", query);
  url.searchParams.set("fields", "files(id,name,webViewLink,size,createdTime)");
  url.searchParams.set("pageSize", "1");
  const response = await fetch(url, { headers: { authorization: `Bearer ${token}` } });
  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Falha ao verificar o envio no Google Drive: ${response.status} ${text}`);
  }
  const payload = await response.json();
  return payload.files?.[0] || null;
}

async function uploadOpinionPhotoViaAppsScript(details, buffer) {
  const response = await fetch(OPINION_APPS_SCRIPT_UPLOAD_URL, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      token: OPINION_UPLOAD_TOKEN,
      ...details,
      imageBase64: buffer.toString("base64")
    })
  });
  const responseText = await response.text();
  let payload;
  try {
    payload = JSON.parse(responseText);
  } catch (error) {
    throw new Error(`Apps Script retornou uma resposta invalida: HTTP ${response.status}.`);
  }
  if (!response.ok || !payload.ok || !payload.photo) {
    throw new Error(payload.message || `Falha no Apps Script: HTTP ${response.status}.`);
  }
  return payload.photo;
}

async function uploadOpinionPhoto(req, buffer) {
  if (!buffer.length) throw new Error("A foto recebida esta vazia.");
  const hotelSlug = String(getHeader(req, "x-hotel-slug") || "sueds-plaza").trim().toLowerCase();
  const folderId = OPINION_UPLOAD_FOLDERS[hotelSlug];
  if (!folderId) throw new Error("Hotel ainda nao configurado para envio de opinarios.");

  const mimeType = String(getHeader(req, "content-type") || "").split(";")[0].trim().toLowerCase();
  const allowedTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
  if (!allowedTypes.has(mimeType)) throw new Error("Formato de foto nao aceito. Use JPG, PNG ou WEBP.");

  const uploadId = safeOpinionUploadId(getHeader(req, "x-upload-id"));
  const contentHash = crypto.createHash("sha256").update(buffer).digest("hex");
  const uploadAttempt = Math.max(1, Math.min(10, Number(getHeader(req, "x-upload-attempt")) || 1));
  const originalName = safeDecodedHeader(req, "x-file-name", 160) || "foto-opinario";
  const uploader = safeDecodedHeader(req, "x-uploader", 80);
  const periodFrom = safeDecodedHeader(req, "x-period-from", 10);
  const periodTo = safeDecodedHeader(req, "x-period-to", 10);
  if (OPINION_APPS_SCRIPT_UPLOAD_URL) {
    return uploadOpinionPhotoViaAppsScript({
      hotelSlug,
      folderId,
      mimeType,
      uploadId,
      contentHash,
      uploadAttempt,
      originalName,
      uploader,
      periodFrom,
      periodTo
    }, buffer);
  }

  const accessToken = await getAccessToken("https://www.googleapis.com/auth/drive");
  const sameContent = await findUploadedOpinionPhotoByProperty(folderId, "contentHash", contentHash, accessToken);
  if (sameContent) return { ...sameContent, duplicate: true, uploadId, contentHash };
  if (uploadAttempt > 1) {
    const existing = await findUploadedOpinionPhotoByProperty(folderId, "uploadId", uploadId, accessToken);
    if (existing) return { ...existing, duplicate: true, uploadId };
  }

  const extension = mimeType === "image/png" ? "png" : mimeType === "image/webp" ? "webp" : "jpg";
  const hotelPrefix = hotelSlug.replace(/[^a-z0-9]+/g, "_").toUpperCase();
  const fileName = `${hotelPrefix}_${opinionUploadTimestamp()}_${uploadId.slice(-8)}.${extension}`;
  const metadata = {
    name: fileName,
    parents: [folderId],
    description: [
      `Opinario impresso enviado pela recepcao do ${hotelSlug}.`,
      uploader ? `Responsavel: ${uploader}.` : "",
      periodFrom ? `Periodo informado: ${periodFrom}${periodTo && periodTo !== periodFrom ? ` a ${periodTo}` : ""}.` : "",
      `Arquivo original: ${originalName}.`
    ].filter(Boolean).join(" "),
    appProperties: {
      uploadId,
      contentHash,
      hotelSlug,
      source: "reception-upload",
      ...(periodFrom ? { periodFrom } : {}),
      ...(periodTo ? { periodTo } : {})
    }
  };

  const boundary = `sueds_${crypto.randomBytes(16).toString("hex")}`;
  const prefix = Buffer.from(
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\nContent-Type: ${mimeType}\r\n\r\n`
  );
  const suffix = Buffer.from(`\r\n--${boundary}--`);
  const response = await fetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink,size,createdTime", {
    method: "POST",
    headers: {
      authorization: `Bearer ${accessToken}`,
      "content-type": `multipart/related; boundary=${boundary}`
    },
    body: Buffer.concat([prefix, buffer, suffix])
  });
  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Falha ao gravar a foto no Google Drive: ${response.status} ${text}`);
  }
  return { ...(await response.json()), duplicate: false, uploadId };
}

function imageBufferFromOmrBody(body) {
  const raw = String(body.imageBase64 || body.image || "").trim();
  if (!raw) throw new Error("imageBase64 ausente");
  return Buffer.from(raw.replace(/^data:[^;]+;base64,/, ""), "base64");
}

function detectOmrFormBoxByDarkBounds(gray, width, height) {
  const threshold = 95;
  let minX = width;
  let minY = height;
  let maxX = 0;
  let maxY = 0;
  let dark = 0;

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const value = gray[y * width + x];
      if (value < threshold) {
        dark += 1;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (!dark || minX >= maxX || minY >= maxY) {
    throw new Error("Nao foi possivel localizar a ficha na foto.");
  }

  const padX = Math.round((maxX - minX) * 0.006);
  const padY = Math.round((maxY - minY) * 0.006);
  minX = Math.max(0, minX - padX);
  minY = Math.max(0, minY - padY);
  maxX = Math.min(width - 1, maxX + padX);
  maxY = Math.min(height - 1, maxY + padY);

  return {
    x: minX,
    y: minY,
    width: maxX - minX + 1,
    height: maxY - minY + 1,
    darkPixelRatio: dark / (width * height),
    method: "dark-bounds"
  };
}

function findLongOmrLineBands(gray, width, height, axis) {
  const threshold = 110;
  const minRun = Math.round((axis === "horizontal" ? width : height) * 0.48);
  const maxGap = Math.max(6, Math.round((axis === "horizontal" ? width : height) * 0.006));
  const limit = axis === "horizontal" ? height : width;
  const span = axis === "horizontal" ? width : height;
  const bands = [];
  let current = null;

  for (let fixed = 0; fixed < limit; fixed += 1) {
    let bestRun = 0;
    let bestStart = 0;
    let bestEnd = 0;
    let runStart = 0;
    let runLength = 0;
    let gap = 0;

    for (let moving = 0; moving < span; moving += 1) {
      const x = axis === "horizontal" ? moving : fixed;
      const y = axis === "horizontal" ? fixed : moving;
      const dark = gray[y * width + x] < threshold;

      if (dark) {
        if (!runLength) runStart = moving;
        runLength += 1 + gap;
        gap = 0;
      } else if (runLength && gap < maxGap) {
        gap += 1;
      } else {
        if (runLength > bestRun) {
          bestRun = runLength;
          bestStart = runStart;
          bestEnd = moving - gap - 1;
        }
        runLength = 0;
        gap = 0;
      }
    }

    if (runLength > bestRun) {
      bestRun = runLength;
      bestStart = runStart;
      bestEnd = span - gap - 1;
    }

    if (bestRun < minRun) {
      current = null;
      continue;
    }

    const candidate = {
      at: fixed,
      start: Math.max(0, bestStart),
      end: Math.min(span - 1, bestEnd),
      run: bestRun
    };

    if (current && fixed <= current.endAt + 2) {
      current.endAt = fixed;
      if (candidate.run > current.best.run) current.best = candidate;
    } else {
      current = { startAt: fixed, endAt: fixed, best: candidate };
      bands.push(current);
    }
  }

  return bands.map((band) => band.best);
}

function median(values) {
  const sorted = values
    .map(Number)
    .filter((value) => Number.isFinite(value))
    .sort((a, b) => a - b);
  if (!sorted.length) return 0;
  return sorted[Math.floor(sorted.length / 2)];
}

function detectOmrFormBoxByLines(gray, width, height) {
  const horizontal = findLongOmrLineBands(gray, width, height, "horizontal");
  if (horizontal.length < 2) return null;

  const topCandidates = horizontal.filter((line) => line.at > height * 0.01 && line.at < height * 0.35);
  const bottomCandidates = horizontal.filter((line) => line.at > height * 0.45 && line.at < height * 0.98);
  const top = (topCandidates[0] || horizontal[0]);
  const bottom = (bottomCandidates[bottomCandidates.length - 1] || horizontal[horizontal.length - 1]);
  if (!top || !bottom || bottom.at - top.at < height * 0.35) return null;

  const candidateLines = horizontal.filter((line) => line.at >= top.at && line.at <= bottom.at);
  let left = Math.max(0, Math.round(median(candidateLines.map((line) => line.start))));
  let right = Math.min(width - 1, Math.round(median(candidateLines.map((line) => line.end))));

  const vertical = findLongOmrLineBands(gray, width, height, "vertical")
    .filter((line) => line.start <= top.at + 10 && line.end >= bottom.at - 10);
  if (vertical.length >= 2) {
    left = vertical[0].at;
    right = vertical[vertical.length - 1].at;
  }

  const boxWidth = right - left + 1;
  const boxHeight = bottom.at - top.at + 1;
  if (boxWidth < width * 0.40 || boxHeight < height * 0.35) return null;

  const padX = Math.round(boxWidth * 0.003);
  const padY = Math.round(boxHeight * 0.003);
  return {
    x: Math.max(0, left - padX),
    y: Math.max(0, top.at - padY),
    width: Math.min(width - 1, right + padX) - Math.max(0, left - padX) + 1,
    height: Math.min(height - 1, bottom.at + padY) - Math.max(0, top.at - padY) + 1,
    darkPixelRatio: null,
    method: "line-bands",
    lineCount: {
      horizontal: horizontal.length,
      vertical: vertical.length
    }
  };
}

function detectOmrFormBox(gray, width, height) {
  return detectOmrFormBoxByLines(gray, width, height) || detectOmrFormBoxByDarkBounds(gray, width, height);
}

function clusterValues(items, valueGetter, tolerance) {
  const sorted = [...items].sort((a, b) => valueGetter(a) - valueGetter(b));
  const clusters = [];

  sorted.forEach((item) => {
    const value = valueGetter(item);
    const current = clusters[clusters.length - 1];
    if (current && Math.abs(value - current.center) <= tolerance) {
      current.items.push(item);
      current.center = current.items.reduce((sum, entry) => sum + valueGetter(entry), 0) / current.items.length;
    } else {
      clusters.push({ center: value, items: [item] });
    }
  });

  return clusters;
}

function buildOmrDarkIntegral(gray, width, height, threshold = 110) {
  const stride = width + 1;
  const integral = new Uint32Array(stride * (height + 1));
  for (let y = 1; y <= height; y += 1) {
    let rowTotal = 0;
    for (let x = 1; x <= width; x += 1) {
      if (gray[(y - 1) * width + x - 1] < threshold) rowTotal += 1;
      integral[y * stride + x] = integral[(y - 1) * stride + x] + rowTotal;
    }
  }
  return { data: integral, stride };
}

function omrIntegralSum(integral, minX, minY, maxX, maxY) {
  const { data, stride } = integral;
  return data[maxY * stride + maxX]
    - data[minY * stride + maxX]
    - data[maxY * stride + minX]
    + data[minY * stride + minX];
}

function detectOmrDenseBottomPair(gray, width, height, expectedSize, integral, leftAnchorX, rightAnchorX) {
  if (!expectedSize) return null;
  const windowSize = Math.max(12, Math.round(expectedSize * 0.72));
  const half = Math.floor(windowSize / 2);
  const step = Math.max(2, Math.round(expectedSize * 0.08));

  const bestAtRow = (cy, targetX) => {
    const minCenterX = Math.max(half, targetX - expectedSize * 1.8);
    const maxCenterX = Math.min(width - half, targetX + expectedSize * 1.8);
    const outerHalf = Math.max(half + 2, Math.round(expectedSize * 0.82));
    let best = null;
    for (let cx = Math.round(minCenterX); cx <= Math.round(maxCenterX); cx += step) {
      const minX = Math.max(0, cx - half);
      const maxX = Math.min(width, cx + half + 1);
      const minY = Math.max(0, cy - half);
      const maxY = Math.min(height, cy + half + 1);
      const area = Math.max(1, (maxX - minX) * (maxY - minY));
      const darkPixels = omrIntegralSum(integral, minX, minY, maxX, maxY);
      const density = darkPixels / area;
      const outerMinX = Math.max(0, cx - outerHalf);
      const outerMaxX = Math.min(width, cx + outerHalf + 1);
      const outerMinY = Math.max(0, cy - outerHalf);
      const outerMaxY = Math.min(height, cy + outerHalf + 1);
      const outerArea = Math.max(1, (outerMaxX - outerMinX) * (outerMaxY - outerMinY));
      const ringArea = Math.max(1, outerArea - area);
      const ringDarkPixels = Math.max(
        0,
        omrIntegralSum(integral, outerMinX, outerMinY, outerMaxX, outerMaxY) - darkPixels
      );
      const ringDensity = ringDarkPixels / ringArea;
      const contrast = density - ringDensity;
      const rank = density * 0.65 + contrast * 0.35 - Math.abs(cx - targetX) / width * 0.12;
      if (!best || rank > best.rank) best = { x: cx, y: cy, density, contrast, rank };
    }
    return best;
  };

  let bestPair = null;
  for (let cy = Math.round(height * 0.67); cy <= Math.round(height * 0.955); cy += step) {
    const left = bestAtRow(cy, leftAnchorX);
    const right = bestAtRow(cy, rightAnchorX);
    if (!left || !right) continue;
    const averageRank = (left.rank + right.rank) / 2;
    const rank = Math.min(left.rank, right.rank) * 0.75
      + averageRank * 0.25
      - Math.abs(cy / height - 0.925) * 0.4
      - (Math.abs(left.x - leftAnchorX) + Math.abs(right.x - rightAnchorX)) / width * 0.06;
    if (!bestPair || rank > bestPair.rank) bestPair = { left, right, rank };
  }

  if (
    !bestPair ||
    Math.min(bestPair.left.density, bestPair.right.density) < 0.48 ||
    Math.min(bestPair.left.contrast, bestPair.right.contrast) < 0.12
  ) return null;
  const toMarker = (item, targetX) => ({
    x: item.x,
    y: item.y,
    width: expectedSize,
    height: expectedSize,
    area: Math.round(expectedSize * expectedSize * item.density),
    solidity: item.density,
    score: item.rank,
    cornerDistance: Math.hypot((item.x - targetX) / width, (item.y - height * 0.925) / height),
    method: "dense-corner-pair"
  });
  return {
    left: toMarker(bestPair.left, leftAnchorX),
    right: toMarker(bestPair.right, rightAnchorX),
    rank: bestPair.rank
  };
}

function detectOmrGuideMarkers(gray, width, height) {
  const threshold = 100;
  const visited = new Uint8Array(width * height);
  const stack = new Int32Array(width * height);
  const candidates = [];
  const minSize = Math.max(18, Math.round(Math.min(width, height) * 0.012));
  const maxSize = Math.round(Math.min(width, height) * 0.11);

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const start = y * width + x;
      if (visited[start] || gray[start] >= threshold) continue;

      let stackLength = 0;
      let area = 0;
      let minX = x;
      let maxX = x;
      let minY = y;
      let maxY = y;
      stack[stackLength++] = start;
      visited[start] = 1;

      while (stackLength) {
        const index = stack[--stackLength];
        const px = index % width;
        const py = Math.floor(index / width);
        area += 1;
        if (px < minX) minX = px;
        if (px > maxX) maxX = px;
        if (py < minY) minY = py;
        if (py > maxY) maxY = py;

        const neighbors = [index - 1, index + 1, index - width, index + width];
        for (const next of neighbors) {
          if (next < 0 || next >= visited.length || visited[next]) continue;
          const nx = next % width;
          if ((next === index - 1 && nx > px) || (next === index + 1 && nx < px)) continue;
          if (gray[next] >= threshold) continue;
          visited[next] = 1;
          stack[stackLength++] = next;
        }
      }

      const markerWidth = maxX - minX + 1;
      const markerHeight = maxY - minY + 1;
      const aspect = markerWidth / markerHeight;
      const solidity = area / (markerWidth * markerHeight);
      if (
        markerWidth >= minSize &&
        markerWidth <= maxSize &&
        markerHeight >= minSize &&
        markerHeight <= maxSize &&
        aspect >= 0.62 &&
        aspect <= 1.62 &&
        solidity >= 0.42
      ) {
        candidates.push({
          x: (minX + maxX) / 2,
          y: (minY + maxY) / 2,
          width: markerWidth,
          height: markerHeight,
          area,
          solidity,
          score: area * solidity
        });
      }
    }
  }

  const cornerOptions = (predicate, cornerX, cornerY, expectedSize = null) => candidates
    .filter(predicate)
    .filter((item) => {
      if (!expectedSize) return true;
      const size = Math.sqrt(item.width * item.height);
      return size >= expectedSize * 0.42 && size <= expectedSize * 1.6;
    })
    .map((item) => ({
      ...item,
      cornerDistance: Math.hypot((item.x - cornerX) / width, (item.y - cornerY) / height)
    }))
    .sort((a, b) => a.cornerDistance - b.cornerDistance || b.score - a.score);
  const pickCorner = (...args) => cornerOptions(...args)[0] || null;
  let topLeft = pickCorner((item) => item.x < width * 0.32 && item.y < height * 0.42, 0, 0);
  let topRight = pickCorner((item) => item.x > width * 0.68 && item.y < height * 0.42, width, 0);
  if (!topLeft && !topRight) return null;
  const topMarkers = [topLeft, topRight].filter(Boolean);
  const expectedSize = topMarkers.length
    ? median(topMarkers.map((marker) => Math.sqrt(marker.width * marker.height)))
    : null;
  const bottomLeftOptions = cornerOptions(
    (item) => item.x < width * 0.32 && item.y > height * 0.58,
    0,
    height,
    expectedSize
  );
  const bottomRightOptions = cornerOptions(
    (item) => item.x > width * 0.68 && item.y > height * 0.58,
    width,
    height,
    expectedSize
  );
  let topSpan = topLeft && topRight
    ? Math.hypot(topRight.x - topLeft.x, topRight.y - topLeft.y)
    : 0;
  let bottomPair = bottomLeftOptions
    .flatMap((left) => bottomRightOptions.map((right) => {
      const leftSize = Math.sqrt(left.width * left.height);
      const rightSize = Math.sqrt(right.width * right.height);
      const sizeRatio = Math.max(leftSize, rightSize) / Math.max(1, Math.min(leftSize, rightSize));
      const verticalDifference = Math.abs(left.y - right.y);
      const span = Math.hypot(right.x - left.x, right.y - left.y);
      const leftSpan = topLeft ? Math.hypot(left.x - topLeft.x, left.y - topLeft.y) : null;
      const rightSpan = topRight ? Math.hypot(right.x - topRight.x, right.y - topRight.y) : null;
      const sideRatio = leftSpan && rightSpan
        ? Math.max(leftSpan, rightSpan) / Math.max(1, Math.min(leftSpan, rightSpan))
        : 1;
      const horizontalRatio = topSpan
        ? Math.max(topSpan, span) / Math.max(1, Math.min(topSpan, span))
        : 1;
      if (
        verticalDifference > height * 0.04 ||
        span < width * 0.55 ||
        (leftSpan !== null && leftSpan < height * 0.55) ||
        (rightSpan !== null && rightSpan < height * 0.55) ||
        sizeRatio > 1.8 ||
        sideRatio > 1.35 ||
        horizontalRatio > 1.35
      ) return null;
      return {
        left,
        right,
        rank: left.cornerDistance
          + right.cornerDistance
          + verticalDifference / height
          + (sizeRatio - 1) * 0.08
          + (sideRatio - 1) * 0.1
          + (horizontalRatio - 1) * 0.1
      };
    }))
    .filter(Boolean)
    .sort((a, b) => a.rank - b.rank)[0] || null;
  if (expectedSize) {
    const integral = buildOmrDarkIntegral(gray, width, height);
    const densePair = detectOmrDenseBottomPair(
      gray,
      width,
      height,
      expectedSize,
      integral,
      topLeft?.x || width * 0.06,
      topRight?.x || width * 0.94
    );
    if (densePair && Math.hypot(
      densePair.right.x - densePair.left.x,
      densePair.right.y - densePair.left.y
    ) >= width * 0.55) {
      bottomPair = densePair;
    }
  }
  if (bottomPair && !topLeft && topRight) {
    topLeft = {
      ...topRight,
      x: topRight.x + bottomPair.left.x - bottomPair.right.x,
      y: topRight.y + bottomPair.left.y - bottomPair.right.y,
      method: "inferred-from-three-markers"
    };
  }
  if (bottomPair && topLeft && !topRight) {
    topRight = {
      ...topLeft,
      x: topLeft.x + bottomPair.right.x - bottomPair.left.x,
      y: topLeft.y + bottomPair.right.y - bottomPair.left.y,
      method: "inferred-from-three-markers"
    };
  }
  topSpan = topLeft && topRight
    ? Math.hypot(topRight.x - topLeft.x, topRight.y - topLeft.y)
    : 0;
  const markers = {
    topLeft,
    topRight,
    bottomLeft: bottomPair?.left || null,
    bottomRight: bottomPair?.right || null
  };

  if (Object.values(markers).some((marker) => !marker)) return null;
  const bottomSpan = Math.hypot(markers.bottomRight.x - markers.bottomLeft.x, markers.bottomRight.y - markers.bottomLeft.y);
  const leftSpan = Math.hypot(markers.bottomLeft.x - markers.topLeft.x, markers.bottomLeft.y - markers.topLeft.y);
  const rightSpan = Math.hypot(markers.bottomRight.x - markers.topRight.x, markers.bottomRight.y - markers.topRight.y);
  if (
    Math.min(topSpan, bottomSpan) < width * 0.55 ||
    Math.min(leftSpan, rightSpan) < height * 0.55 ||
    Math.max(topSpan, bottomSpan) / Math.min(topSpan, bottomSpan) > 1.35 ||
    Math.max(leftSpan, rightSpan) / Math.min(leftSpan, rightSpan) > 1.35 ||
    Math.abs(markers.topLeft.y - markers.topRight.y) > height * 0.04 ||
    Math.abs(markers.bottomLeft.y - markers.bottomRight.y) > height * 0.04
  ) {
    return null;
  }

  return {
    ...markers,
    candidates: candidates.length,
    method: "guide-markers"
  };
}

function interpolateOmrGuidePoint(markers, columnRatio, rowRatio) {
  const topX = markers.topLeft.x + (markers.topRight.x - markers.topLeft.x) * columnRatio;
  const topY = markers.topLeft.y + (markers.topRight.y - markers.topLeft.y) * columnRatio;
  const bottomX = markers.bottomLeft.x + (markers.bottomRight.x - markers.bottomLeft.x) * columnRatio;
  const bottomY = markers.bottomLeft.y + (markers.bottomRight.y - markers.bottomLeft.y) * columnRatio;
  return {
    x: topX + (bottomX - topX) * rowRatio,
    y: topY + (bottomY - topY) * rowRatio
  };
}

function buildOmrGuideGrid(markers, bubbleCandidates = [], guideTemplate = PLAZA_OMR_TEMPLATES["20260719"].guides) {
  const rawPoints = guideTemplate.rows.map((rowRatio) => (
    guideTemplate.columns.map((columnRatio) => (
      interpolateOmrGuidePoint(markers, columnRatio, rowRatio)
    ))
  ));
  const markerPoints = [markers.topLeft, markers.topRight, markers.bottomLeft, markers.bottomRight];
  const minX = Math.min(...markerPoints.map((point) => point.x));
  const maxX = Math.max(...markerPoints.map((point) => point.x));
  const minY = Math.min(...markerPoints.map((point) => point.y));
  const maxY = Math.max(...markerPoints.map((point) => point.y));
  const topSpan = Math.hypot(markers.topRight.x - markers.topLeft.x, markers.topRight.y - markers.topLeft.y);
  const bottomSpan = Math.hypot(markers.bottomRight.x - markers.bottomLeft.x, markers.bottomRight.y - markers.bottomLeft.y);
  const horizontalSpan = (topSpan + bottomSpan) / 2;
  const minBubbleSize = horizontalSpan * 0.022;
  const maxBubbleSize = horizontalSpan * 0.052;
  const matchDistance = horizontalSpan * 0.023;
  const usableCandidates = bubbleCandidates.filter((candidate) => (
    candidate.width >= minBubbleSize &&
    candidate.width <= maxBubbleSize &&
    candidate.height >= minBubbleSize &&
    candidate.height <= maxBubbleSize &&
    candidate.width / candidate.height >= 0.68 &&
    candidate.width / candidate.height <= 1.48
  ));
  const projectedColumns = rawPoints[0] || [];
  const columnMatchDistance = horizontalSpan * 0.045;
  const rowMergeDistance = horizontalSpan * 0.018;
  const rowRangePadding = horizontalSpan * 0.10;
  const rawRowCenters = rawPoints.map((row) => median(row.map((point) => point.y)));
  const rowCandidates = usableCandidates
    .filter((candidate) => (
      projectedColumns.some((point) => Math.abs(candidate.x - point.x) <= columnMatchDistance) &&
      candidate.y >= rawRowCenters[0] - rowRangePadding &&
      candidate.y <= rawRowCenters[rawRowCenters.length - 1] + rowRangePadding
    ))
    .sort((a, b) => a.y - b.y);
  const candidateRows = [];
  rowCandidates.forEach((candidate) => {
    const currentRow = candidateRows[candidateRows.length - 1];
    const currentCenter = currentRow ? median(currentRow.map((item) => item.y)) : null;
    if (!currentRow || Math.abs(candidate.y - currentCenter) > rowMergeDistance) {
      candidateRows.push([candidate]);
      return;
    }
    currentRow.push(candidate);
  });
  const completeCandidateRows = candidateRows.filter((row) => row.length >= 2);
  let refinedRows = 0;
  let calibrationMethod = "nearest-bubble";
  let points;

  // When every printed question row is visible, use the circles themselves as
  // the vertical reference. This prevents a projected row from snapping to the
  // following question when the photographed form has small perspective or
  // print-layout differences from the proportional template.
  if (completeCandidateRows.length === rawPoints.length) {
    calibrationMethod = "bubble-row-sequence";
    refinedRows = rawPoints.length;
    points = rawPoints.map((row, rowIndex) => {
      const expectedY = median(row.map((point) => point.y));
      const detectedY = median(completeCandidateRows[rowIndex].map((candidate) => candidate.y));
      const dy = detectedY - expectedY;
      return row.map((point) => ({ x: point.x, y: point.y + dy }));
    });
  } else {
    points = rawPoints.map((row) => {
      const offsets = row.map((point) => {
        const candidate = usableCandidates
          .map((item) => ({ item, distance: Math.hypot(item.x - point.x, item.y - point.y) }))
          .filter((entry) => entry.distance <= matchDistance)
          .sort((a, b) => a.distance - b.distance)[0];
        return candidate
          ? { dx: candidate.item.x - point.x, dy: candidate.item.y - point.y }
          : null;
      }).filter(Boolean);
      if (offsets.length < 2) return row;
      refinedRows += 1;
      const dx = median(offsets.map((offset) => offset.dx));
      const dy = median(offsets.map((offset) => offset.dy));
      return row.map((point) => ({ x: point.x + dx, y: point.y + dy }));
    });
  }

  return {
    method: "guide-markers",
    calibrationMethod,
    markers,
    points,
    horizontalSpan,
    refinedRows,
    box: {
      x: Math.round(minX),
      y: Math.round(minY),
      width: Math.round(maxX - minX + 1),
      height: Math.round(maxY - minY + 1),
      method: "guide-markers",
      markerCandidates: markers.candidates
    }
  };
}

function detectOmrBubbleCandidates(gray, width, height) {
  const threshold = 125;
  const visited = new Uint8Array(width * height);
  const stack = new Int32Array(width * height);
  const candidates = [];
  const minY = Math.round(height * 0.04);
  const maxY = Math.round(height * 0.86);
  const minX = Math.round(width * 0.34);

  for (let y = minY; y < maxY; y += 1) {
    for (let x = minX; x < width; x += 1) {
      const start = y * width + x;
      if (visited[start] || gray[start] >= threshold) continue;

      let size = 0;
      let stackLength = 0;
      let area = 0;
      let darkSum = 0;
      let componentMinX = x;
      let componentMaxX = x;
      let componentMinY = y;
      let componentMaxY = y;
      stack[stackLength++] = start;
      visited[start] = 1;

      while (stackLength) {
        const index = stack[--stackLength];
        const px = index % width;
        const py = Math.floor(index / width);
        area += 1;
        darkSum += 255 - gray[index];
        if (px < componentMinX) componentMinX = px;
        if (px > componentMaxX) componentMaxX = px;
        if (py < componentMinY) componentMinY = py;
        if (py > componentMaxY) componentMaxY = py;

        const neighbors = [index - 1, index + 1, index - width, index + width];
        for (const next of neighbors) {
          if (next < 0 || next >= visited.length || visited[next]) continue;
          const nx = next % width;
          if ((next === index - 1 && nx > px) || (next === index + 1 && nx < px)) continue;
          if (gray[next] >= threshold) continue;
          visited[next] = 1;
          stack[stackLength++] = next;
        }

        size += 1;
      }

      const componentWidth = componentMaxX - componentMinX + 1;
      const componentHeight = componentMaxY - componentMinY + 1;
      const aspect = componentWidth / componentHeight;
      if (
        componentWidth >= 7 &&
        componentWidth <= Math.max(48, width * 0.045) &&
        componentHeight >= 7 &&
        componentHeight <= Math.max(48, width * 0.045) &&
        area >= 16 &&
        area <= Math.max(850, width * width * 0.0018) &&
        aspect >= 0.55 &&
        aspect <= 1.75
      ) {
        candidates.push({
          x: (componentMinX + componentMaxX) / 2,
          y: (componentMinY + componentMaxY) / 2,
          width: componentWidth,
          height: componentHeight,
          area,
          weight: Math.max(area, darkSum / 255)
        });
      }
    }
  }

  return candidates;
}

function chooseOmrColumnCenters(candidates, width) {
  const minColumnGap = Math.max(70, Math.round(width * 0.06));
  const maxColumnGap = Math.round(width * 0.22);
  const xClusters = clusterValues(candidates, (item) => item.x, 20)
    .map((cluster) => ({
      center: cluster.center,
      count: cluster.items.length,
      items: cluster.items
    }))
    .filter((cluster) => cluster.center > width * 0.42 && cluster.count >= 5)
    .sort((a, b) => b.count - a.count);

  const usable = xClusters.slice(0, 10).sort((a, b) => a.center - b.center);
  let best = null;
  for (let start = 0; start <= usable.length - 4; start += 1) {
    const group = usable.slice(start, start + 4);
    const gaps = [group[1].center - group[0].center, group[2].center - group[1].center, group[3].center - group[2].center];
    const gapMedian = median(gaps);
    if (gapMedian < minColumnGap || gapMedian > maxColumnGap) continue;
    const gapSpread = Math.max(...gaps) - Math.min(...gaps);
    const score = group.reduce((sum, cluster) => sum + cluster.count, 0) - gapSpread * 0.08;
    if (!best || score > best.score) best = { score, group };
  }

  return best ? best.group.map((cluster) => cluster.center).sort((a, b) => a - b) : [];
}

function chooseOmrRowCenters(candidates, columnCenters, width, expectedRowCount = 12) {
  if (columnCenters.length !== 4) return [];
  const columnTolerance = Math.max(18, Math.round(width * 0.018));
  const nearGrid = candidates
    .map((candidate) => {
      const columnIndex = columnCenters.findIndex((center) => Math.abs(candidate.x - center) <= columnTolerance);
      return columnIndex === -1 ? null : { ...candidate, columnIndex };
    })
    .filter(Boolean);

  const yClusters = clusterValues(nearGrid, (item) => item.y, 18)
    .map((cluster) => ({
      center: cluster.center,
      count: cluster.items.length,
      columns: new Set(cluster.items.map((item) => item.columnIndex)).size,
      items: cluster.items
    }))
    .filter((cluster) => cluster.columns >= 2)
    .sort((a, b) => a.center - b.center);

  if (yClusters.length < expectedRowCount) return [];

  let best = null;
  for (let start = 0; start <= yClusters.length - expectedRowCount; start += 1) {
    const group = yClusters.slice(start, start + expectedRowCount);
    const gaps = [];
    for (let index = 1; index < group.length; index += 1) {
      gaps.push(group[index].center - group[index - 1].center);
    }
    const gapMedian = median(gaps);
    if (gapMedian < 22 || gapMedian > 95) continue;
    const spacingPenalty = gaps.reduce((sum, gap) => sum + Math.abs(gap - gapMedian), 0);
    const markStrength = group.reduce((sum, cluster) => {
      const rowScores = columnCenters.map((center) => {
        const item = cluster.items.find((candidate) => Math.abs(candidate.x - center) <= columnTolerance);
        return item ? item.weight : 0;
      });
      return sum + Math.max(...rowScores);
    }, 0);
    const structureScore = group.reduce((sum, cluster) => sum + cluster.columns * 20 + cluster.count, 0);
    const score = markStrength + structureScore - spacingPenalty * 4;
    if (!best || score > best.score) best = { score, group };
  }

  return best ? best.group.map((cluster) => cluster.center) : [];
}

function detectOmrBubbleGrid(gray, width, height, expectedRowCount = 12) {
  const candidates = detectOmrBubbleCandidates(gray, width, height);
  const columns = chooseOmrColumnCenters(candidates, width);
  const rows = chooseOmrRowCenters(candidates, columns, width, expectedRowCount);
  if (columns.length !== 4 || rows.length !== expectedRowCount) return null;

  const minX = Math.min(...columns);
  const maxX = Math.max(...columns);
  const minY = Math.min(...rows);
  const maxY = Math.max(...rows);
  const gridWidth = maxX - minX;
  const gridHeight = maxY - minY;
  if (gridWidth < width * 0.18 || gridHeight < height * 0.18) return null;

  return {
    columns,
    rows,
    method: "bubble-grid",
    candidateCount: candidates.length,
    box: {
      x: Math.max(0, Math.round(minX - gridWidth * 0.42)),
      y: Math.max(0, Math.round(minY - gridHeight * 0.22)),
      width: Math.round(gridWidth * 1.52),
      height: Math.round(gridHeight * 1.18),
      method: "bubble-grid",
      candidateCount: candidates.length
    }
  };
}

function omrDarkRatio(gray, width, height, cx, cy, radius, threshold = 145) {
  const minX = Math.max(0, Math.floor(cx - radius));
  const maxX = Math.min(width - 1, Math.ceil(cx + radius));
  const minY = Math.max(0, Math.floor(cy - radius));
  const maxY = Math.min(height - 1, Math.ceil(cy + radius));
  let total = 0;
  let dark = 0;
  const radiusSq = radius * radius;

  for (let y = minY; y <= maxY; y += 1) {
    for (let x = minX; x <= maxX; x += 1) {
      const dx = x - cx;
      const dy = y - cy;
      if (dx * dx + dy * dy > radiusSq) continue;
      total += 1;
      if (gray[y * width + x] < threshold) dark += 1;
    }
  }

  return total ? dark / total : 0;
}

function omrColorInkRatio(rgb, width, height, channels, cx, cy, radius, includeRim = false) {
  if (!rgb || channels < 3) return 0;
  // Compare ink with this circle's paper, not with absolute RGB saturation.
  // Warm lighting/yellow paper must not become a red-pen mark.
  const paperSamples = [[], [], []];
  for (let angle = 0; angle < 32; angle += 1) {
    const theta = angle * Math.PI / 16;
    const x = Math.max(0, Math.min(width - 1, Math.round(cx + Math.cos(theta) * radius * 1.4)));
    const y = Math.max(0, Math.min(height - 1, Math.round(cy + Math.sin(theta) * radius * 1.4)));
    const index = (y * width + x) * channels;
    for (let channel = 0; channel < 3; channel += 1) paperSamples[channel].push(rgb[index + channel]);
  }
  const paper = paperSamples.map(samples => Math.max(30, median(samples)));
  // Learn the local printed-ink color as well as the paper color. The RGB
  // segment between these two represents a blank (possibly warm-lit) outline.
  // Pen color must deviate from that segment, not merely look saturated.
  let printedInk = null;
  if (includeRim) {
    const samples = [[], [], []];
    for (let angle = 0; angle < 32; angle += 1) {
      const theta = angle * Math.PI / 16;
      let darkestSample = null;
      for (const fraction of [0.82, 0.9, 0.98, 1.06]) {
        const x = Math.max(0, Math.min(width - 1, Math.round(cx + Math.cos(theta) * radius * fraction)));
        const y = Math.max(0, Math.min(height - 1, Math.round(cy + Math.sin(theta) * radius * fraction)));
        const index = (y * width + x) * channels;
        const sample = [rgb[index], rgb[index + 1], rgb[index + 2]];
        if (!darkestSample || sample.reduce((a,b)=>a+b,0) < darkestSample.reduce((a,b)=>a+b,0)) darkestSample = sample;
      }
      darkestSample.forEach((value, channel) => samples[channel].push(value));
    }
    printedInk = samples.map(median);
  }
  const inkRadius = radius * (includeRim ? 0.82 : 0.65);
  const minX = Math.max(0, Math.floor(cx - inkRadius));
  const maxX = Math.min(width - 1, Math.ceil(cx + inkRadius));
  const minY = Math.max(0, Math.floor(cy - inkRadius));
  const maxY = Math.min(height - 1, Math.ceil(cy + inkRadius));
  const radiusSq = inkRadius * inkRadius;
  let total = 0;
  let colorInk = 0;

  for (let y = minY; y <= maxY; y += 1) {
    for (let x = minX; x <= maxX; x += 1) {
      const dx = x - cx;
      const dy = y - cy;
      if (dx * dx + dy * dy > radiusSq) continue;
      total += 1;
      const index = (y * width + x) * channels;
      const red = rgb[index];
      const green = rgb[index + 1];
      const blue = rgb[index + 2];
      const balanced = [red / paper[0], green / paper[1], blue / paper[2]];
      const darkest = Math.min(...balanced);
      const lightest = Math.max(...balanced);
      const brightness = (balanced[0] + balanced[1] + balanced[2]) / 3;
      if (includeRim) {
        const paperBrightness = paper.reduce((a,b)=>a+b,0), inkBrightness = printedInk.reduce((a,b)=>a+b,0);
        const alpha = Math.max(0, Math.min(1, (red+green+blue-inkBrightness)/Math.max(1,paperBrightness-inkBrightness)));
        const residual = [red,green,blue].map((value,channel)=>value-(printedInk[channel]+alpha*(paper[channel]-printedInk[channel])));
        // Recover faint RED edge strokes only. Scanner blue/cyan fringes and
        // tiny blue print artifacts are not reliably separable from weak blue
        // pen strokes; blue/black ink keeps the established central detector.
        const redPen = residual[0]-residual[1]>=12 && residual[0]-residual[2]>=12;
        if (redPen && Math.max(...residual)-Math.min(...residual)>=14 && alpha<=0.94)colorInk+=1;
      } else if (lightest - darkest >= 0.18 && darkest <= 0.80 && brightness <= 0.94) colorInk += 1;
    }
  }

  return total ? colorInk / total : 0;
}

function omrAdaptiveInkRatios(gray, width, height, cx, cy, innerRadius, coreRadius, bubbleRadius) {
  const reference = [];
  const minReferenceRadius = bubbleRadius * 1.22;
  const maxReferenceRadius = bubbleRadius * 1.62;
  const maxRadius = Math.ceil(maxReferenceRadius);
  const minX = Math.max(0, Math.floor(cx - maxRadius));
  const maxX = Math.min(width - 1, Math.ceil(cx + maxRadius));
  const minY = Math.max(0, Math.floor(cy - maxRadius));
  const maxY = Math.min(height - 1, Math.ceil(cy + maxRadius));

  for (let y = minY; y <= maxY; y += 1) {
    for (let x = minX; x <= maxX; x += 1) {
      const distance = Math.hypot(x - cx, y - cy);
      if (distance >= minReferenceRadius && distance <= maxReferenceRadius) {
        reference.push(gray[y * width + x]);
      }
    }
  }

  reference.sort((a, b) => a - b);
  const background = reference.length
    ? reference[Math.min(reference.length - 1, Math.floor(reference.length * 0.72))]
    : 210;
  const threshold = Math.max(28, background - 48);
  return {
    inner: omrDarkRatio(gray, width, height, cx, cy, innerRadius, threshold),
    core: omrDarkRatio(gray, width, height, cx, cy, coreRadius, threshold),
    background,
    threshold
  };
}

function analyzeOmrGuideRow(gray, width, height, grid, rowIndex, colorImage = null) {
  const bubbleRadius = grid.bubbleRadius || Math.max(11, grid.horizontalSpan * 0.0185);
  const innerRadius = Math.max(5, Math.round(bubbleRadius * 0.60));
  const coreRadius = Math.max(3, Math.round(bubbleRadius * 0.35));
  const measurements = grid.points[rowIndex].map((point) => ({
    cx: Math.round(point.x),
    cy: Math.round(point.y),
    colorInk: colorImage
      ? omrColorInkRatio(colorImage.data, width, height, colorImage.channels, point.x, point.y, bubbleRadius)
      : 0,
    rimInk: colorImage
      ? omrColorInkRatio(colorImage.data, width, height, colorImage.channels, point.x, point.y, bubbleRadius, true)
      : 0,
    ...omrAdaptiveInkRatios(gray, width, height, point.x, point.y, innerRadius, coreRadius, bubbleRadius)
  }));
  const innerBaseline = median(measurements.map((item) => item.inner).sort((a, b) => a - b).slice(0, 2));
  const coreBaseline = median(measurements.map((item) => item.core).sort((a, b) => a - b).slice(0, 2));
  const rimBaseline = median(measurements.map((item) => item.rimInk).sort((a, b) => a - b).slice(0, 2));
  const hasCentralSelection = measurements.some(item => {
    const excess = Math.max(0, item.inner - innerBaseline), coreExcess = Math.max(0, item.core - coreBaseline);
    return Math.max(excess * 0.72 + coreExcess * 0.28, Math.min(1,item.colorInk * 3.5)) >= 0.052 &&
      (excess >= 0.03 || coreExcess >= 0.055 || item.colorInk >= 0.012);
  });
  const allAlternativesMarked = measurements.every(item => item.inner >= 0.055 || item.core >= 0.08);
  const scores = measurements.map((item) => {
    const innerExcess = Math.max(0, item.inner - innerBaseline);
    const coreExcess = Math.max(0, item.core - coreBaseline);
    const grayscaleScore = innerExcess * 0.72 + coreExcess * 0.28;
    // A colored cast on the printed outlines affects the blank alternatives
    // too. In that situation use only the established central-ink evidence.
    // Rim evidence may recover a missed mark, but must never resolve an
    // existing multi-mark ambiguity or override a recognized central mark.
    const rimExcess = !hasCentralSelection && !allAlternativesMarked && rimBaseline <= 0.015
      ? Math.max(0, item.rimInk - rimBaseline) : 0;
    return {
      ...item,
      outer: item.inner,
      excess: innerExcess,
      rimExcess,
      score: Math.max(grayscaleScore, Math.min(1, item.colorInk * 3.5), rimExcess >= 0.018 ? Math.min(1, rimExcess * 3.5) : 0)
    };
  });
  if (allAlternativesMarked) return { value: "", selectedIndexes: [0, 1, 2, 3], uncertain: true, scores };
  const selected = scores
    .map((item, index) => ({ ...item, index }))
    .filter((item) => item.score >= 0.052 && (
      item.excess >= 0.03 || item.core - coreBaseline >= 0.055 || item.colorInk >= 0.012 || item.rimExcess >= 0.018
    ))
    .sort((a, b) => b.score - a.score);

  if (!selected.length) return { value: "", selectedIndexes: [], scores };
  const best = selected[0];
  const competitors = selected.filter((item) => (
    item.index !== best.index && item.score >= Math.max(0.052, best.score * 0.55)
  ));
  if (competitors.length) {
    return {
      value: "",
      selectedIndexes: [best, ...competitors].map((item) => item.index),
      uncertain: true,
      scores
    };
  }

  return {
    value: PLAZA_OMR_RATING_OPTIONS[best.index],
    selectedIndexes: [best.index],
    scores
  };
}

function analyzeOmrRow(gray, width, height, box, rowRatio, columnRatios = PLAZA_OMR_TEMPLATES["20260719"].fallback.columns) {
  const outerRadius = Math.max(7, Math.round(box.width * 0.024));
  const innerRadius = Math.max(5, Math.round(box.width * 0.013));
  const cy = box.y + box.height * rowRatio;
  const measurements = columnRatios.map((columnRatio) => {
    const cx = box.x + box.width * columnRatio;
    const inner = omrDarkRatio(gray, width, height, cx, cy, innerRadius);
    const outer = omrDarkRatio(gray, width, height, cx, cy, outerRadius);
    return { cx: Math.round(cx), cy: Math.round(cy), inner, outer };
  });

  const minOuter = Math.min(...measurements.map((item) => item.outer));
  const scores = measurements.map((item) => {
    const excess = Math.max(0, item.outer - minOuter);
    return {
      ...item,
      excess,
      score: item.inner * 0.72 + excess * 0.28
    };
  });

  const selected = scores
    .map((item, index) => ({ ...item, index }))
    .filter((item) => item.inner >= 0.035 || item.excess >= 0.055 || item.score >= 0.045)
    .sort((a, b) => b.score - a.score);

  if (!selected.length) {
    return { value: "", selectedIndexes: [], scores };
  }

  const best = selected[0];
  const competitors = selected.filter((item) => item.index !== best.index && item.score >= Math.max(0.045, best.score * 0.65));
  if (competitors.length) {
    return {
      value: "",
      selectedIndexes: selected.map((item) => item.index),
      uncertain: true,
      scores
    };
  }

  return {
    value: PLAZA_OMR_RATING_OPTIONS[best.index],
    selectedIndexes: [best.index],
    scores
  };
}

function analyzeOmrGridRow(gray, width, height, grid, rowIndex) {
  const gaps = [];
  for (let index = 1; index < grid.columns.length; index += 1) {
    gaps.push(grid.columns[index] - grid.columns[index - 1]);
  }
  const outerRadius = Math.max(7, Math.round(median(gaps) * 0.18));
  const innerRadius = Math.max(5, Math.round(median(gaps) * 0.095));
  const cy = grid.rows[rowIndex];
  const measurements = grid.columns.map((cx) => {
    const inner = omrDarkRatio(gray, width, height, cx, cy, innerRadius);
    const outer = omrDarkRatio(gray, width, height, cx, cy, outerRadius);
    return { cx: Math.round(cx), cy: Math.round(cy), inner, outer };
  });

  const minInner = Math.min(...measurements.map((item) => item.inner));
  const scores = measurements.map((item) => ({
    ...item,
    excess: Math.max(0, item.inner - minInner),
    score: item.inner
  }));

  const selected = scores
    .map((item, index) => ({ ...item, index }))
    .filter((item) => item.inner >= 0.028 && item.excess >= 0.014)
    .sort((a, b) => b.score - a.score);

  if (!selected.length) {
    return { value: "", selectedIndexes: [], scores };
  }

  const best = selected[0];
  const competitors = selected.filter((item) => item.index !== best.index && item.score >= Math.max(0.035, best.score * 0.72));
  if (competitors.length) {
    return {
      value: "",
      selectedIndexes: selected.map((item) => item.index),
      uncertain: true,
      scores
    };
  }

  return {
    value: PLAZA_OMR_RATING_OPTIONS[best.index],
    selectedIndexes: [best.index],
    scores
  };
}

async function readOpinionOmr(body, orientationAttempt = 0) {
  const sharp = require("sharp");
  const profile = opinionOmrProfile(body);
  const imageBuffer = imageBufferFromOmrBody(body);
  if (imageBuffer.length > 14 * 1024 * 1024) {
    throw new Error("Imagem acima do limite OMR.");
  }

  const preparedImage = sharp(imageBuffer, { limitInputPixels: 60000000 })
    .rotate()
    .resize({ width: 1600, height: 2200, fit: "inside", withoutEnlargement: true });
  const [image, colorImage] = await Promise.all([
    preparedImage.clone().grayscale().normalise().raw().toBuffer({ resolveWithObject: true }),
    preparedImage.clone().removeAlpha().raw().toBuffer({ resolveWithObject: true })
  ]);

  const { data, info } = image;
  const width = info.width;
  const height = info.height;
  let template = opinionOmrTemplate(profile, body.formVersion);
  const guideMarkers = detectOmrGuideMarkers(data, width, height);
  // A fixed threshold merges circles with grey table bands and shadows.
  // Detect outlines against their local paper background instead.
  const background = await sharp(data, { raw: { width, height, channels: 1 } })
    .blur(15).grayscale().raw().toBuffer();
  const outlineMask = Buffer.alloc(data.length);
  for (let index = 0; index < data.length; index += 1) {
    outlineMask[index] = data[index] < background[index] - 25 ? 0 : 255;
  }
  const guideBubbleCandidates = detectOmrBubbleCandidates(outlineMask, width, height);
  let guideGrid = guideMarkers
    ? selectOpinionOmrGuideGrid(guideMarkers, guideBubbleCandidates, profile, body.formVersion)
    : null;
  if (guideGrid?.template) template = guideGrid.template;
  const { calibrateCircleGrid, calibrateUnanchoredGrid, calibrateRecoveredGrid } = require('./lib/opinion-omr-calibration');
  const anchoredGrid = guideMarkers
    ? calibrateCircleGrid(data, width, height, guideMarkers, guideBubbleCandidates, template.guides)
    : null;
  const verifiedGrid = anchoredGrid || calibrateUnanchoredGrid(data, width, height, guideBubbleCandidates, template.guides)
    || calibrateRecoveredGrid(data, width, height, guideBubbleCandidates, template.guides);
  if (verifiedGrid) guideGrid = { ...guideGrid, ...verifiedGrid };
  const bubbleGrid = guideGrid ? null : detectOmrBubbleGrid(data, width, height, profile.fields.length);
  const box = guideGrid ? guideGrid.box : (bubbleGrid ? bubbleGrid.box : detectOmrFormBox(data, width, height));
  const aspect = box.height / box.width;
  const boxLooksValid = guideGrid || bubbleGrid
    ? true
    : aspect > 1.15 && aspect < 1.8 && box.width > width * 0.45 && box.height > height * 0.45;

  const ratings = {};
  const uncertain = [];
  const debugRows = [];

  profile.fields.forEach(([field, label], index) => {
    const row = guideGrid
      ? analyzeOmrGuideRow(data, width, height, guideGrid, index, {
          data: colorImage.data,
          channels: colorImage.info.channels
        })
      : (bubbleGrid
          ? analyzeOmrGridRow(data, width, height, bubbleGrid, index)
          : analyzeOmrRow(data, width, height, box, template.fallback.rows[index], template.fallback.columns));
    ratings[field] = row.value;
    if (row.uncertain) uncertain.push(label);
    debugRows.push({
      field,
      label,
      value: row.value,
      selectedIndexes: row.selectedIndexes,
      scores: row.scores.map((score) => ({
        cx: score.cx,
        cy: score.cy,
        inner: Number(score.inner.toFixed(4)),
        outer: Number(score.outer.toFixed(4)),
        excess: Number(score.excess.toFixed(4)),
        colorInk: Number((score.colorInk || 0).toFixed(4)),
        rimInk: Number((score.rimInk || 0).toFixed(4)),
        rimExcess: Number((score.rimExcess || 0).toFixed(4)),
        score: Number(score.score.toFixed(4))
      }))
    });
  });

  const colorMarkedRows = debugRows.filter((row) => (
    Math.max(...row.scores.map((score) => score.colorInk || 0)) >= 0.025
  )).length;
  if (!verifiedGrid && colorMarkedRows >= 3) {
    debugRows.forEach((row) => {
      if (!ratings[row.field] || row.selectedIndexes.length !== 1) return;
      const selectedScore = row.scores[row.selectedIndexes[0]];
      if (
        (selectedScore?.colorInk || 0) >= 0.018 ||
        (selectedScore?.inner || 0) >= 0.28
      ) return;
      ratings[row.field] = "";
      row.value = "";
      row.selectedIndexes = [];
    });
  }

  const alignmentVerified = Boolean(verifiedGrid);
  // EXIF is not always present: some uploads contain a sideways/upside-down
  // page. Try quarter turns on an in-memory copy; never overwrite the source.
  if (!alignmentVerified && orientationAttempt < 3) {
    const oriented = await sharp(imageBuffer).rotate().png().toBuffer();
    const rotated = await sharp(oriented).rotate(90).png().toBuffer();
    return readOpinionOmr({ ...body, imageBase64: rotated.toString('base64') }, orientationAttempt + 1);
  }
  if (!alignmentVerified) Object.keys(ratings).forEach(field => { ratings[field] = ""; });
  const answered = Object.values(ratings).filter(Boolean).length;
  const confidence = alignmentVerified ? 98 : 0;
  const reviewReason = alignmentVerified ? "" : "OMR nao confirmou o alinhamento de todas as alternativas impressas. Conferir a foto antes de aprovar; nenhuma nota foi presumida.";
  const formVersion = String(body.formVersion || "").replace(/\D/g, "") || template.form.split("-").pop();

  return {
    ok: alignmentVerified,
    engine: "pixel-omr-v5-three-circle-verified",
    form: `${profile.slug}-${formVersion}`,
    formActive: formVersion !== OPINION_FORM_20261111.version || OPINION_FORM_20261111.isActive(profile.slug),
    confidence,
    ratings,
    answered,
    uncertainFields: uncertain.join(", "),
    reviewReason,
    layout: {
      imageWidth: width,
      imageHeight: height,
      box,
      method: guideGrid ? guideGrid.method : (bubbleGrid ? bubbleGrid.method : (box.method || "")),
      templateVersion: guideGrid?.templateVersion || template.form.split("-").pop(),
      refinedRows: guideGrid?.refinedRows,
      calibrationMethod: guideGrid?.calibrationMethod,
      guideMarkers: guideGrid?.markers
        ? Object.fromEntries(Object.entries(guideGrid.markers)
            .filter(([, value]) => value && typeof value === "object" && Number.isFinite(value.x))
            .map(([key, value]) => [key, { x: Math.round(value.x), y: Math.round(value.y) }]))
        : undefined,
      bubbleGrid: bubbleGrid
        ? {
            candidateCount: bubbleGrid.candidateCount,
            columns: bubbleGrid.columns.map((value) => Math.round(value)),
            rows: bubbleGrid.rows.map((value) => Math.round(value))
          }
        : undefined,
      boxLooksValid,
      alignmentVerified,
      rotationDegrees: orientationAttempt * 90,
      minRingCoverage: verifiedGrid?.minRingCoverage
      ,minVerifiedCirclesPerRow: verifiedGrid?.minVerifiedCirclesPerRow
    },
    debugRows: body.debug ? debugRows : undefined
  };
}

function opinionSheetId() {
  return OPERATIONAL_SHEET_ID;
}

function normalizeOpinionHotelSlug(value) {
  const text = comparableKey(value)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  if (OPINION_FORM_HOTELS[text]) return text;
  const hotel = normalizeHotelName(value);
  const match = Object.entries(OPINION_FORM_HOTELS)
    .find(([, config]) => comparableKey(config.hotel) === comparableKey(hotel));
  return match ? match[0] : text;
}

function cleanOpinionRating(value) {
  const score = ratingScore(value);
  if (score === 100 && comparableKey(value).includes("muito")) return "Muito bom";
  if (score === 100) return "Excelente";
  if (score === 75) return "Muito bom";
  if (score === 50) return "Bom";
  if (score === 25) return "Regular";
  return "";
}

function opinionScoreFromRatings(ratings = {}) {
  const scores = Object.values(ratings)
    .map(ratingScore)
    .filter((score) => Number.isFinite(score));
  return average(scores) || "";
}

function opinionCommentBuckets(ratings = {}, comments = "") {
  const text = String(comments || "").trim();
  if (!text) return { highlights: "", issues: "" };
  const hasLowRating = Object.values(ratings).some((rating) => {
    const score = ratingScore(rating);
    return Number.isFinite(score) && score <= 40;
  });
  return hasLowRating
    ? { highlights: "", issues: text }
    : { highlights: text, issues: "" };
}

async function ensureOperationalOpinionHeaders(sheetId, extraHeaders = []) {
  let rows = [];
  try {
    rows = await getSheetValues("Opinarios!A1:AZ1", sheetId);
  } catch (error) {
    if (!isMissingSheetError(error)) throw error;
  }

  const current = rows[0] || [];
  const headers = current.length ? current.map((header) => String(header || "").trim()) : [];
  [...OPINION_SUBMISSION_HEADERS, ...extraHeaders].forEach((header) => {
    if (!headers.includes(header)) headers.push(header);
  });

  if (!current.length || headers.length !== current.length) {
    await sheetsRequestForSpreadsheet(sheetId, `/values/${sheetRange("Opinarios!A1:AZ1")}?valueInputOption=RAW`, {
      method: "PUT",
      body: JSON.stringify({ values: [headers] })
    });
  }

  return headers;
}

async function appendDigitalOpinion(body = {}, context = {}) {
  const guestName = String(body.guestName || "").trim().slice(0, 120);
  const submittedApartment = String(body.apartment || "").trim().slice(0, 30);
  if (!guestName || !submittedApartment) {
    throw new Error("Nome do hospede e numero do apartamento sao obrigatorios.");
  }
  const sheetId = opinionSheetId();
  if (!sheetId || !getServiceAccount()) {
    throw new Error("Planilha operacional ou credenciais Google nao configuradas.");
  }

  const hotelSlug = normalizeOpinionHotelSlug(body.hotel || body.hotelSlug);
  if (!OPINION_ACTIVE_FORM_SLUGS.has(hotelSlug)) {
    throw new Error("Formulario deste hotel ainda nao configurado.");
  }
  const hotel = OPINION_FORM_HOTELS[hotelSlug]?.hotel || normalizeHotelName(body.hotel) || "Nao identificado";
  const apartment = normalizeOperationalApartment(hotel, submittedApartment);
  const formVersion = String(body.formVersion || "").trim().slice(0, 20);
  const usesRecreationForm = isPlazaRecreationForm(hotel, formVersion);
  const newRatingKeys = newOpinionRatingKeys(hotelSlug, formVersion);
  if (newRatingKeys && !OPINION_FORM_20261111.isActive(hotelSlug)) {
    throw new Error("Formulario invalido para a unidade antes da data de ativacao. Reabra o opinario.");
  }
  const ratings = body.ratings && typeof body.ratings === "object" ? body.ratings : {};
  const normalizedRatings = Object.fromEntries(
    Object.entries(ratings)
      .filter(([key]) => newRatingKeys ? newRatingKeys.has(key) : key !== "recreationTeam")
      .map(([key, value]) => [key, cleanOpinionRating(value)])
  );
  const score = opinionScoreFromRatings(normalizedRatings);
  if (!score) throw new Error("Selecione pelo menos uma avaliacao antes de enviar.");

  const headers = await ensureOperationalOpinionHeaders(sheetId, usesRecreationForm ? [PLAZA_RECREATION_HEADER] : []);
  const comments = String(body.comments || "").trim().slice(0, 1200);
  const buckets = opinionCommentBuckets(normalizedRatings, comments);
  const now = new Date();
  const generatedId = `digital-${Date.now()}-${crypto.randomBytes(4).toString("hex")}`;
  const lang = String(body.lang || "pt-BR").trim().slice(0, 12);

  const values = {
    "ID Arquivo": generatedId,
    "Data Processamento": todayIsoSaoPaulo(),
    "Hotel": hotel,
    "Nome Arquivo": `Opinario digital ${formVersion || todayIsoSaoPaulo()}`,
    "Link Foto": "",
    "Origem": "QR Code",
    "Hotel Slug": hotelSlug,
    "Form Version": formVersion,
    "Idioma": lang,
    "Nome Hospede": guestName,
    "Apartamento": apartment,
    "Data Entrada": "",
    "Data Saida": "",
    "Impressao Geral": normalizedRatings.generalImpression || "",
    "Reserva": normalizedRatings.reservation || "",
    "Recepcao / Check-in / Check-out": normalizedRatings.frontDesk || "",
    "Atendimento da equipe": normalizedRatings.teamService || "",
    "Conforto do quarto": normalizedRatings.roomComfort || "",
    "Limpeza do quarto": normalizedRatings.roomCleaning || "",
    "Conforto do apartamento": normalizedRatings.apartmentComfort || "",
    "Limpeza inicial do apartamento": normalizedRatings.apartmentInitialCleaning || "",
    "Equipamentos / utensilios do apartamento": normalizedRatings.apartmentEquipment || "",
    "Localizacao do apartamento": normalizedRatings.apartmentLocation || "",
    "Qualidade do Wi-fi": normalizedRatings.wifi || "",
    "Area de lazer / piscina": normalizedRatings.pool || "",
    "Atendimento da equipe do Beach Club": normalizedRatings.beachClub || "",
    "Alimentos Cafe da Manha": normalizedRatings.foodBreakfast || "",
    "Alimentos Cha da Tarde": normalizedRatings.foodAfternoonTea || "",
    "Alimentos Almoco": normalizedRatings.foodLunch || "",
    [PLAZA_RECREATION_HEADER]: normalizedRatings.recreationTeam || "",
    "Alimentos Jantar": normalizedRatings.foodDinner || "",
    "Comentarios": comments,
    "Destaques": buckets.highlights,
    "Problemas Identificados": buckets.issues,
    "Nota Calculada %": score,
    "Confianca %": 100,
    "Status": "Digital",
    "Responsavel Revisao": "",
    "Observacao Revisao": "",
    "Data Revisao": "",
    "Identificador Dispositivo": String(context.deviceId || "").trim()
  };

  await sheetsRequestForSpreadsheet(sheetId, `/values/${sheetRange("Opinarios!A:AZ")}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`, {
    method: "POST",
    body: JSON.stringify({ values: [headers.map((header) => values[header] ?? "")] })
  });

  operationalCache = { expiresAt: 0, payload: null };
  return { id: generatedId, hotel, score, submittedAt: now.toISOString() };
}

function demoOperationalOpinions() {
  const today = new Date();
  const demo = [
    { hotel: "SUEDS CABRALIA", geral: 70, alimentos: 70, atendimento: 100, apartamento: 40, servicos: 70, highlights: "Ótimo atendimento.", issues: "Limpeza do apartamento precisa atenção." },
    { hotel: "SUEDS CABRALIA", geral: 85, alimentos: 70, atendimento: 85, apartamento: 70, servicos: 70, highlights: "Funcionários atenciosos.", issues: "" },
    { hotel: "SUEDS TRANCOSO", geral: 100, alimentos: 85, atendimento: 100, apartamento: 85, servicos: 100, highlights: "Equipe muito elogiada.", issues: "" },
    { hotel: "SUEDS TRANCOSO", geral: 70, alimentos: 70, atendimento: 70, apartamento: 70, servicos: 70, highlights: "", issues: "Acompanhar manutenção preventiva." }
  ];

  return demo.map((item, index) => {
    const blockValues = {
      Geral: item.geral,
      Alimentos: item.alimentos,
      Atendimento: item.atendimento,
      Apartamento: item.apartamento,
      Serviços: item.servicos
    };
    const fieldScores = {};
    OPERATIONAL_RATING_FIELDS.forEach((field) => {
      if (field.key !== "recreationTeam") fieldScores[field.key] = blockValues[field.block];
    });
    return {
      fileId: `demo-${index + 1}`,
      processedAt: today,
      dateKey: dateKey(today),
      monthKey: monthKey(today),
      hotel: item.hotel,
      photoUrl: "",
      guestName: "",
      apartment: "",
      highlights: item.highlights,
      issues: item.issues,
      status: "Demo",
      confidence: 80,
      fieldScores
    };
  });
}

async function loadOperationalOpinions(refresh = false) {
  if (!refresh && operationalCache.payload && Date.now() < operationalCache.expiresAt) {
    return operationalCache.payload;
  }

  let opinions;
  if (!OPERATIONAL_SHEET_ID || !getServiceAccount()) {
    opinions = demoOperationalOpinions();
  } else {
    const rows = await getSheetValues(OPINIONS_RANGE, OPERATIONAL_SHEET_ID);
    opinions = dedupeOperationalOpinions(rowsToObjectsAny(rows)
      .map(normalizeOperationalOpinion)
      .filter(isCurrentOperationalRecord));
  }

  operationalCache = { payload: opinions, expiresAt: Date.now() + CACHE_TTL_MS };
  return opinions;
}

function normalizeOperationalIncidentStatus(value) {
  const status = comparableKey(value);
  if (status === "resolved" || status === "resolvido") return "resolved";
  if (status === "registered" || status === "registrado") return "registered";
  return "pending";
}

function operationalIncidentStatusLabel(status) {
  if (status === "resolved") return "Resolvido";
  if (status === "registered") return "Registrado";
  return "Pendente";
}

async function ensureOperationalIncidentHeaders() {
  if (!OPERATIONAL_SHEET_ID || !getServiceAccount()) {
    throw new Error("Planilha operacional ou credenciais Google nao configuradas.");
  }

  const workbook = await sheetsRequestForSpreadsheet(
    OPERATIONAL_SHEET_ID,
    "?fields=sheets.properties(sheetId,title,gridProperties.columnCount)",
    {},
    "https://www.googleapis.com/auth/spreadsheets.readonly"
  );
  const sheet = (workbook.sheets || []).find((item) => item.properties?.title === "Opinarios");
  if (!sheet) throw new Error("Aba Opinarios nao encontrada.");

  const requiredColumns = OPINION_SUBMISSION_HEADERS.length + OPINION_INCIDENT_HEADERS.length;
  const currentColumns = Number(sheet.properties?.gridProperties?.columnCount || 0);
  if (currentColumns < requiredColumns) {
    await sheetsRequestForSpreadsheet(OPERATIONAL_SHEET_ID, ":batchUpdate", {
      method: "POST",
      body: JSON.stringify({
        requests: [{
          appendDimension: {
            sheetId: sheet.properties.sheetId,
            dimension: "COLUMNS",
            length: requiredColumns - currentColumns
          }
        }]
      })
    });
  }

  const firstColumn = "AI";
  const lastColumn = "AL";
  await sheetsRequestForSpreadsheet(
    OPERATIONAL_SHEET_ID,
    `/values/${sheetRange(`Opinarios!${firstColumn}1:${lastColumn}1`)}?valueInputOption=RAW`,
    {
      method: "PUT",
      body: JSON.stringify({ values: [OPINION_INCIDENT_HEADERS] })
    }
  );
}

async function updateOperationalIncidentStatus(body = {}) {
  const incidentId = String(body.incidentId || body.id || "").trim();
  const status = normalizeOperationalIncidentStatus(body.status);
  const actor = String(body.actor || "").replace(/\s+/g, " ").trim().slice(0, 80);
  const treatmentNotes = String(body.treatmentNotes || body.notes || "").trim().slice(0, 1200);
  if (!incidentId || incidentId.length > 200) throw new Error("Ocorrencia invalida.");
  if (!["pending", "resolved", "registered"].includes(String(body.status || "").trim().toLowerCase())) {
    throw new Error("Status invalido.");
  }
  if (!actor) throw new Error("Responsavel obrigatorio.");
  if (status === "resolved" && !treatmentNotes) {
    throw new Error("Observacoes da tratativa obrigatorias para concluir a ocorrencia.");
  }

  await ensureOperationalIncidentHeaders();
  const rows = await getSheetValues("Opinarios!A:AL", OPERATIONAL_SHEET_ID);
  const headers = rows[0] || [];
  const idIndex = headers.indexOf("ID Arquivo");
  const issuesIndex = headers.indexOf("Problemas Identificados");
  const commentsIndex = headers.indexOf("Comentarios");
  const rowOffset = rows.slice(1).findIndex((row) => (
    String(row[idIndex] || "").trim() === incidentId &&
    (
      String(row[issuesIndex] || "").trim() ||
      String(row[commentsIndex] || "").trim()
    )
  ));
  if (rowOffset < 0) throw new Error("Ocorrencia nao encontrada.");

  const updatedAt = new Date().toISOString();
  const rowNumber = rowOffset + 2;
  await sheetsRequestForSpreadsheet(
    OPERATIONAL_SHEET_ID,
    `/values/${sheetRange(`Opinarios!AI${rowNumber}:AL${rowNumber}`)}?valueInputOption=RAW`,
    {
      method: "PUT",
      body: JSON.stringify({
        values: [[operationalIncidentStatusLabel(status), updatedAt, actor, treatmentNotes]]
      })
    }
  );

  operationalCache = { expiresAt: 0, payload: null };
  return {
    id: incidentId,
    status,
    statusAt: updatedAt,
    statusActor: actor,
    treatmentNotes
  };
}

function operationalImageError(message, statusCode = 500) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

const operationalOpinionReviewsInProgress = new Set();

async function completeOperationalOpinionReview(body, hotelSlug, actor) {
  const fileId = String(body?.id || "");
  if (!/^[A-Za-z0-9_-]{10,200}$/.test(fileId)) {
    throw operationalImageError("Opiniário inválido.", 400);
  }
  const action = body.action ?? "approve";
  if (!["approve", "discard"].includes(action)) {
    throw operationalImageError("Ação de revisão inválida.", 400);
  }
  if (operationalOpinionReviewsInProgress.has(fileId)) {
    throw operationalImageError("Já existe uma revisão em andamento para esta ficha.", 409);
  }
  operationalOpinionReviewsInProgress.add(fileId);
  try {
    const [opinions, queue] = await getSheetValueRanges(
      ["Opinarios!A:AZ", "Revisao_Opinarios!A:I"], OPERATIONAL_SHEET_ID
    );
    const [headers = [], ...rows] = opinions;
    const idIndex = headers.indexOf("ID Arquivo");
    const hotelIndex = headers.indexOf("Hotel");
    const hotel = comparableKey(OPERATIONAL_HOTELS_BY_SLUG[hotelSlug]);
    const index = rows.findIndex((row) => row[idIndex] === fileId && comparableKey(row[hotelIndex]) === hotel);
    if (index < 0) throw operationalImageError("Opiniário não encontrado neste hotel.", 404);

    const item = rowsToObjectsAny([headers, rows[index]])[0];
    const opinion = normalizeOperationalOpinion(item);
    if (!isCurrentOperationalRecord(opinion) || !isOperationalOpinionPendingReview(opinion)) {
      throw operationalImageError("A ficha já saiu da fila. Atualize o painel.", 409);
    }

    const now = new Date().toISOString();
    const status = action === "discard" ? "Descartado" : "Aprovado";
    const data = [];
    const addCell = (tab, columns, row, header, value) => {
      let position = columns.indexOf(header) + 1;
      if (!position) throw new Error(`Coluna obrigatória ausente: ${header}`);
      let column = "";
      while (position > 0) {
        position -= 1;
        column = String.fromCharCode(65 + position % 26) + column;
        position = Math.floor(position / 26);
      }
      data.push({ range: `${tab}!${column}${row}`, values: [[value]] });
    };

    const values = {
      Status: status,
      "Responsavel Revisao": actor,
      "Data Revisao": now
    };
    if (action === "approve") {
      const fields = operationalOpinionReviewFields(opinion);
      const ratings = body.ratings;
      if (!fields.length || !ratings || Object.keys(ratings).length !== fields.length ||
        fields.some(({ key }) => ratings[key] !== "" && !PLAZA_OMR_RATING_OPTIONS.includes(ratings[key]))) {
        throw operationalImageError("Confira todas as marcações antes de aprovar.", 400);
      }
      values["Nota Calculada %"] = opinionScoreFromRatings(ratings);
      for (const { key, label } of fields) {
        const field = OPERATIONAL_RATING_FIELDS.find((entry) => entry.key === key);
        const existingHeaders = [...new Set([label, ...field.headers])].filter((header) => headers.includes(header));
        if (!existingHeaders.length) throw new Error(`Coluna de avaliação ausente: ${label}`);
        existingHeaders.forEach((header) => { values[header] = ratings[key]; });
      }
    }
    Object.entries(values).forEach(([header, value]) => addCell("Opinarios", headers, index + 2, header, value));

    const [queueHeaders = [], ...queueRows] = queue;
    const queueIdIndex = queueHeaders.indexOf("ID Arquivo");
    const queueHotelIndex = queueHeaders.indexOf("Hotel");
    queueRows.forEach((row, offset) => {
      if (row[queueIdIndex] !== fileId || comparableKey(row[queueHotelIndex]) !== hotel) return;
      addCell("Revisao_Opinarios", queueHeaders, offset + 2, "Status Revisao", status);
      addCell("Revisao_Opinarios", queueHeaders, offset + 2, "Responsavel", actor);
      addCell("Revisao_Opinarios", queueHeaders, offset + 2, "Data Revisao", now);
    });

    if (process.env.VERCEL_ENV === "preview") return;
    await sheetsRequestForSpreadsheet(OPERATIONAL_SHEET_ID, "/values:batchUpdate", {
      method: "POST",
      body: JSON.stringify({ valueInputOption: "RAW", data })
    });
    operationalCache = { expiresAt: 0, payload: null };
  } finally {
    operationalOpinionReviewsInProgress.delete(fileId);
  }
}

async function sendOperationalOpinionImage(res, fileId, hotelSlug = "", canReview = false) {
  const normalizedFileId = String(fileId || "").trim();
  if (!/^[A-Za-z0-9_-]{10,200}$/.test(normalizedFileId)) {
    throw operationalImageError("Arquivo do opinario invalido.", 400);
  }

  const opinions = await loadOperationalOpinions();
  const expectedHotel = hotelSlug ? operationalHotelFromSlug(hotelSlug).name : "";
  const opinion = opinions.find((item) => (
    item.fileId === normalizedFileId &&
    item.photoUrl &&
    (!expectedHotel || comparableKey(item.hotel) === comparableKey(expectedHotel))
  ));
  if (!opinion) throw operationalImageError("Foto do opinario nao encontrada.", 404);
  if (!canReview && isOperationalOpinionPendingReview(opinion)) {
    throw operationalImageError("A foto exige a permissão de revisão de opiniários.", 403);
  }

  const token = await getAccessToken("https://www.googleapis.com/auth/drive.readonly");
  const response = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(normalizedFileId)}?alt=media&supportsAllDrives=true`,
    { headers: { authorization: `Bearer ${token}` } }
  );
  if (!response.ok) {
    const accessNotGranted = response.status === 403 || response.status === 404;
    throw operationalImageError(
      accessNotGranted
        ? "A conta do dashboard ainda nao tem acesso a pasta de fotos."
        : "Nao foi possivel carregar a foto do opinario.",
      502
    );
  }

  const contentType = String(response.headers.get("content-type") || "application/octet-stream")
    .split(";")[0]
    .trim()
    .toLowerCase();
  if (!contentType.startsWith("image/")) {
    throw operationalImageError("O arquivo do opinario nao e uma imagem compativel.", 415);
  }

  const image = Buffer.from(await response.arrayBuffer());
  if (!image.length) throw operationalImageError("A foto do opinario esta vazia.", 502);
  if (image.length > OPINION_UPLOAD_MAX_BYTES + 200000) {
    throw operationalImageError("A foto excede o limite de visualizacao.", 413);
  }

  res.writeHead(200, {
    "content-type": contentType,
    "content-length": image.length,
    "cache-control": "private, max-age=300",
    "content-disposition": `inline; filename="opinario-${normalizedFileId}.jpg"`,
    "x-content-type-options": "nosniff"
  });
  res.end(image);
}

async function buildOperationalTvPayload(period = {}) {
  const [opinions, kpiDataset] = await Promise.all([
    loadOperationalOpinions(),
    loadBiKpiReportsDataset()
  ]);
  const date = period.date || "";
  const weekday = ["tuesday", "friday"].includes(period.weekday) ? period.weekday : "";
  const month = date ? date.slice(0, 7) : period.month || todayKey().slice(0, 7);
  const monthOpinions = opinions.filter((opinion) => (
    isCurrentOperationalOpinion(opinion)
      && operationalOpinionMatchesPeriod(opinion, { date, month, weekday })
  ));
  const occupancyDates = operationalPeriodDateKeys({ date, month, weekday });
  const occupancyByHotel = operationalOccupancyByHotel(
    kpiDataset.records,
    occupancyDates
  );
  const hotels = [...groupBy(monthOpinions, (opinion) => opinion.hotel).entries()]
    .map(([hotel, rows]) => summarizeOperationalHotel(hotel, rows))
    .sort((a, b) => b.opinions - a.opinions || a.hotel.localeCompare(b.hotel));
  const hotelsByName = new Map(hotels.map((hotel) => [comparableKey(hotel.hotel), hotel]));
  const orderedHotels = OPERATIONAL_HOTEL_ORDER.map((hotel) => hotelsByName.get(comparableKey(hotel)) || emptyOperationalHotel(hotel));
  hotels.forEach((hotel) => {
    if (!OPERATIONAL_HOTEL_ORDER.some((name) => comparableKey(name) === comparableKey(hotel.hotel))) {
      orderedHotels.push(hotel);
    }
  });

  const allScores = [];
  monthOpinions.forEach((opinion) => {
    Object.values(opinion.fieldScores).forEach((score) => {
      if (Number.isFinite(score)) allScores.push(score);
    });
  });

  const hotelsWithOccupancy = orderedHotels.map((hotel) => {
    const occupancy = occupancyByHotel.get(comparableKey(hotel.hotel));
    if (!occupancy) return hotel;
    return {
      ...hotel,
      occupancy: operationalResponseMetric(
        occupancy,
        hotel.respondingRoomDays,
        !date,
        operationalRespondingRoomsByDate(
          monthOpinions.filter((opinion) => comparableKey(opinion.hotel) === comparableKey(hotel.hotel))
        )
      )
    };
  });

  return {
    audience: "tv-operacional",
    generatedAt: new Date().toISOString(),
    period: { month, date: date || null, weekday: weekday || null },
    summary: {
      opinions: monthOpinions.length,
      hotels: hotelsWithOccupancy.length,
      evaluatedHotels: hotels.filter((hotel) => hotel.opinions > 0).length,
      finalScore: average(allScores),
      status: operationalStatus(average(allScores))
    },
    hotels: hotelsWithOccupancy
  };
}

function operationalHotelFromSlug(value) {
  const slug = String(value || "sueds-plaza").trim().toLowerCase();
  return {
    slug: OPERATIONAL_HOTELS_BY_SLUG[slug] ? slug : "sueds-plaza",
    name: OPERATIONAL_HOTELS_BY_SLUG[slug] || OPERATIONAL_HOTELS_BY_SLUG["sueds-plaza"]
  };
}

function operationalOpinionSituation(opinion = {}) {
  return opinion.issues ? "critica" : "elogio";
}

function operationalOpinionDefaultStatus(opinion = {}) {
  if (opinion.hasIncidentStatus) return opinion.incidentStatus;
  return operationalOpinionSituation(opinion) === "elogio" ? "registered" : "pending";
}

function opinionOperationalIncident(opinion, index) {
  const description = opinion.issues || opinion.comments;
  if (!description) return null;
  // A leitura por IA ja separa o texto em destaques e problemas. Como a fila
  // prioriza o problema quando ambos existem, a situacao segue o mesmo texto.
  const situation = operationalOpinionSituation(opinion);
  const requestedAt = opinion.capturedAt || opinion.processedAt || new Date();
  const status = operationalOpinionDefaultStatus(opinion);
  const statusAt = opinion.hasIncidentStatus
    ? opinion.incidentStatusAt
    : (status === "registered" ? requestedAt : null);
  const elapsedUntil = status === "pending" || !statusAt ? new Date() : statusAt;
  const elapsedMinutes = Math.max(0, Math.floor((elapsedUntil.getTime() - requestedAt.getTime()) / 60000));
  return {
    id: opinion.fileId || `opinario-${index + 1}`,
    requestedAt: requestedAt.toISOString(),
    apartment: opinion.apartment,
    checkOut: opinion.checkOut,
    guestName: opinion.guestName,
    description,
    comments: opinion.comments,
    status,
    statusAt: statusAt ? statusAt.toISOString() : null,
    statusActor: opinion.hasIncidentStatus ? opinion.incidentStatusActor : (status === "registered" ? "IA" : ""),
    treatmentNotes: opinion.incidentTreatmentNotes,
    resolvedAt: status === "resolved" && statusAt ? statusAt.toISOString() : null,
    elapsedMinutes,
    overdue: status === "pending" && elapsedMinutes >= 180,
    source: "Opinario",
    situation,
    orderNumber: "",
    photoUrl: opinion.photoUrl
  };
}

function operationalOpinionDeviceKey(opinion = {}) {
  if (normalizeTextKey(opinion.origin) !== "qr code" || !opinion.deviceId || !opinion.dateKey) return "";
  return [comparableKey(opinion.hotel), opinion.dateKey, opinion.deviceId].join("|");
}

function operationalOpinionDeviceApartmentCounts(opinions = []) {
  const apartmentsByDevice = new Map();
  opinions.forEach((opinion) => {
    const key = operationalOpinionDeviceKey(opinion);
    const apartment = comparableKey(opinion.apartment);
    if (!key || !apartment) return;
    if (!apartmentsByDevice.has(key)) apartmentsByDevice.set(key, new Set());
    apartmentsByDevice.get(key).add(apartment);
  });
  return new Map([...apartmentsByDevice].map(([key, apartments]) => [key, apartments.size]));
}

function operationalOpinionResponse(opinion, index, deviceApartmentCounts = new Map()) {
  const submittedAt = opinion.capturedAt || opinion.processedAt;
  const text = opinion.comments || opinion.issues || opinion.highlights || "";
  const hasPhoto = Boolean(opinion.photoUrl);
  const isQrCode = !hasPhoto && normalizeTextKey(opinion.origin) === "qr code";
  const deviceApartmentCount = deviceApartmentCounts.get(operationalOpinionDeviceKey(opinion)) || 0;
  return {
    id: opinion.fileId || `opinario-${index + 1}`,
    submittedAt: submittedAt ? submittedAt.toISOString() : null,
    guestName: opinion.guestName,
    apartment: opinion.apartment,
    checkIn: opinion.checkIn,
    checkOut: opinion.checkOut,
    language: opinion.language,
    status: opinion.status,
    text,
    hasText: Boolean(text),
    hasPhoto,
    isQrCode,
    suspiciousDevice: deviceApartmentCount > 1,
    deviceApartmentCount: deviceApartmentCount > 1 ? deviceApartmentCount : 0,
    deviceCode: isQrCode && opinion.deviceId ? String(opinion.deviceId).slice(0, 8).toUpperCase() : "",
    fieldScores: opinion.fieldScores
  };
}

async function buildOperationalHotelPayload(period = {}, { canReview = false, refreshOpinions = false } = {}) {
  const selectedHotel = operationalHotelFromSlug(period.hotel);
  const [opinions, kpiDataset] = await Promise.all([
    loadOperationalOpinions(refreshOpinions),
    loadBiKpiReportsDataset()
  ]);
  const date = period.date || "";
  const weekday = ["tuesday", "friday"].includes(period.weekday) ? period.weekday : "";
  const month = date ? date.slice(0, 7) : period.month || todayKey().slice(0, 7);
  const hotelOpinions = opinions.filter((opinion) => {
    const samePeriod = operationalOpinionMatchesPeriod(opinion, { date, month, weekday });
    return samePeriod && comparableKey(opinion.hotel) === comparableKey(selectedHotel.name);
  });
  const evaluatedOpinions = hotelOpinions.filter(isCurrentOperationalOpinion);
  const reviewOpinions = hotelOpinions.filter(isOperationalOpinionPendingReview);
  const evaluationBase = evaluatedOpinions.length
    ? summarizeOperationalHotel(selectedHotel.name, evaluatedOpinions)
    : emptyOperationalHotel(selectedHotel.name);
  const evaluation = {
    ...evaluationBase,
    totalOpinions: hotelOpinions.length,
    approvedOpinions: evaluatedOpinions.length,
    reviewOpinions: reviewOpinions.length,
    qrCodeOpinions: hotelOpinions.filter((opinion) => normalizeTextKey(opinion.origin) === "qr code").length
  };
  const occupancyDates = operationalPeriodDateKeys({ date, month, weekday });
  const occupancy = operationalOccupancyByHotel(
    kpiDataset.records,
    occupancyDates
  ).get(comparableKey(selectedHotel.name));
  if (occupancy) {
    evaluation.occupancy = operationalResponseMetric(
      occupancy,
      evaluation.respondingRoomDays,
      !date,
      operationalRespondingRoomsByDate(evaluatedOpinions)
    );
  }
  const opinionIncidents = hotelOpinions
    .map((opinion, index) => opinionOperationalIncident(
      !canReview && isOperationalOpinionPendingReview(opinion) ? { ...opinion, photoUrl: "" } : opinion,
      index
    ))
    .filter(Boolean)
    .sort((a, b) => new Date(a.requestedAt) - new Date(b.requestedAt));
  const deviceApartmentCounts = operationalOpinionDeviceApartmentCounts(hotelOpinions);
  const opinionResponses = hotelOpinions
    .map((opinion, index) => {
      const response = operationalOpinionResponse(opinion, index, deviceApartmentCounts);
      if (!canReview && isOperationalOpinionPendingReview(opinion)) response.hasPhoto = false;
      return response;
    })
    .sort((a, b) => new Date(b.submittedAt || 0) - new Date(a.submittedAt || 0));
  const pendingIncidents = opinionIncidents.filter((incident) => incident.status === "pending");
  const resolvedIncidents = opinionIncidents.filter((incident) => incident.status === "resolved");
  const today = todayKey();

  return {
    audience: "tv-operacional-hotel",
    generatedAt: new Date().toISOString(),
    period: { month, date: date || null, weekday: weekday || null },
    hotel: selectedHotel,
    evaluation,
    opinionResponses,
    opinionReviews: canReview ? reviewOpinions.map((opinion, index) => ({
      ...operationalOpinionResponse(opinion, index),
      reason: opinion.reviewReason,
      fields: operationalOpinionReviewFields(opinion)
    })) : undefined,
    opinionReviewRatings: PLAZA_OMR_RATING_OPTIONS,
    opinionReviewPreview: process.env.VERCEL_ENV === "preview",
    operations: {
      summary: {
        pending: pendingIncidents.length,
        overdue: pendingIncidents.filter((incident) => incident.overdue).length,
        registered: opinionIncidents.filter((incident) => incident.status === "registered").length,
        resolvedToday: resolvedIncidents.filter((incident) => (
          incident.statusAt && dateKey(new Date(incident.statusAt)) === today
        )).length,
        resolvedUnderOneHour: resolvedIncidents.filter((incident) => incident.elapsedMinutes <= 60).length,
        opinionComplaints: opinionIncidents.length
      },
      pms: {
        provider: "KIPFULL",
        connected: false,
        status: "awaiting_configuration"
      },
      incidents: opinionIncidents
    }
  };
}

function marketComparable(value) {
  return String(value || "")
    .trim()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

const MARKET_DDD_CITY = {
  "11": "São Paulo",
  "12": "São José dos Campos",
  "13": "Santos",
  "14": "Bauru",
  "15": "Sorocaba",
  "16": "Ribeirão Preto",
  "17": "São José do Rio Preto",
  "18": "Presidente Prudente",
  "19": "Campinas",
  "21": "Rio de Janeiro",
  "22": "Campos dos Goytacazes",
  "24": "Volta Redonda",
  "27": "Vitória",
  "28": "Cachoeiro de Itapemirim",
  "31": "Belo Horizonte",
  "32": "Juiz de Fora",
  "33": "Governador Valadares",
  "34": "Uberlândia",
  "35": "Poços de Caldas",
  "37": "Divinópolis",
  "38": "Montes Claros",
  "61": "Brasília",
  "62": "Goiânia",
  "63": "Palmas",
  "64": "Rio Verde",
  "71": "Salvador",
  "73": "Porto Seguro",
  "74": "Juazeiro",
  "75": "Feira de Santana",
  "77": "Vitória da Conquista",
  "81": "Recife",
  "82": "Maceió",
  "84": "Natal",
  "85": "Fortaleza",
  "86": "Teresina",
  "87": "Petrolina",
  "88": "Juazeiro do Norte",
  "98": "São Luís",
  "99": "Imperatriz"
};

const MARKET_DDD_STATE = {
  "11": "SP",
  "12": "SP",
  "13": "SP",
  "14": "SP",
  "15": "SP",
  "16": "SP",
  "17": "SP",
  "18": "SP",
  "19": "SP",
  "21": "RJ",
  "22": "RJ",
  "24": "RJ",
  "27": "ES",
  "28": "ES",
  "31": "MG",
  "32": "MG",
  "33": "MG",
  "34": "MG",
  "35": "MG",
  "37": "MG",
  "38": "MG",
  "61": "DF",
  "62": "GO",
  "63": "TO",
  "64": "GO",
  "71": "BA",
  "73": "BA",
  "74": "BA",
  "75": "BA",
  "77": "BA",
  "81": "PE",
  "82": "AL",
  "84": "RN",
  "85": "CE",
  "86": "PI",
  "87": "PE",
  "88": "CE",
  "98": "MA",
  "99": "MA"
};

function marketDddLabel(state, ddd) {
  const safeDdd = String(ddd || "").trim();
  if (!safeDdd || marketComparable(safeDdd) === "ni") {
    return `${state || "Nao informado"} / NI`;
  }

  const city = MARKET_DDD_CITY[safeDdd];
  return city ? `${city} / ${safeDdd}` : `${state || "Nao informado"} / ${safeDdd}`;
}

function marketGroupBy(rows, keyFn) {
  const map = new Map();
  rows.forEach((row) => {
    const key = keyFn(row);
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(row);
  });
  return map;
}

function marketSum(rows, key) {
  return rows.reduce((total, row) => total + Number(row[key] || 0), 0);
}

function marketPct(part, total) {
  return total ? (part / total) * 100 : 0;
}

function marketSafeDiv(part, total) {
  return total ? part / total : 0;
}

function marketRound(value, digits = 1) {
  const factor = 10 ** digits;
  return Math.round(Number(value || 0) * factor) / factor;
}

function marketDateRangeForMonth(month) {
  if (month === "ytd") {
    const today = todayKey();
    const year = today.slice(0, 4);
    return {
      month: "ytd",
      label: `Este ano ${year}`,
      startDate: `${year}-01-01`,
      endDate: today
    };
  }

  if (/^\d{4}$/.test(month || "")) {
    return {
      month,
      label: `Ano ${month}`,
      startDate: `${month}-01-01`,
      endDate: `${month}-12-31`
    };
  }

  const safeMonth = /^\d{4}-\d{2}$/.test(month || "") ? month : todayKey().slice(0, 7);
  return {
    month: safeMonth,
    startDate: `${safeMonth}-01`,
    endDate: `${safeMonth}-${String(daysInMonth(safeMonth)).padStart(2, "0")}`
  };
}

function demoMarketRows(month) {
  const rows = [
    ["BA", "73", "SUEDS Segundo Sol", "Central de Reservas", "Google Search Institucional", "Google Ads", "Pesquisa", "Mobile", 1380, 610, 192, 124, 446320, 18200, 0],
    ["BA", "73", "SUEDS Cabralia", "Site", "Stories Junho Porto Seguro", "Meta Ads", "Social", "Mobile", 980, 410, 132, 87, 241120, 0, 8900],
    ["BA", "71", "SUEDS Plaza", "Central de Reservas", "Google Search Marca", "Google Ads", "Pesquisa", "Desktop", 520, 240, 77, 51, 142800, 7450, 0],
    ["MG", "31", "SUEDS Premium", "Central de Reservas", "Google Search Destinos", "Google Ads", "Pesquisa", "Mobile", 460, 198, 48, 31, 98220, 6900, 0],
    ["SP", "11", "SUEDS Segundo Sol", "Site", "Remarketing Motor", "Meta Ads", "Remarketing", "Mobile", 430, 160, 39, 24, 75600, 0, 5200],
    ["RJ", "21", "SUEDS Cabralia", "Particular (Individual)", "Google Performance Max", "Google Ads", "Performance", "Mobile", 390, 136, 31, 19, 66950, 5850, 0],
    ["ES", "27", "SUEDS Trancoso", "Central de Reservas", "Meta Praia Verão", "Meta Ads", "Social", "Mobile", 270, 92, 20, 11, 41200, 0, 2900],
    ["GO", "62", "SUEDS Plaza", "Recepção", "Google Search Regional", "Google Ads", "Pesquisa", "Mobile", 210, 76, 15, 8, 25800, 2600, 0],
    ["DF", "61", "SUEDS Premium", "Agência (Grupos)", "Campanha Grupos Julho", "Meta Ads", "Social", "Desktop", 185, 82, 12, 7, 39100, 0, 2100],
    ["PE", "81", "SUEDS Trancoso", "Central de Reservas", "Google Search Nordeste", "Google Ads", "Pesquisa", "Mobile", 160, 62, 10, 5, 17900, 1800, 0]
  ];

  return rows.map((row, index) => ({
    id: index + 1,
    month,
    state: row[0],
    ddd: row[1],
    hotel: row[2],
    channel: row[3],
    campaign: row[4],
    source: row[5],
    origin: row[6],
    device: row[7],
    dialogues: row[8],
    quotes: row[9],
    reservations: row[10],
    sales: row[11],
    revenue: row[12],
    googleSpend: row[13],
    metaSpend: row[14]
  }));
}

function marketPeriodLabel(value) {
  if (value === "ytd") return `ESTE ANO ${todayKey().slice(0, 4)}`;
  if (/^\d{4}$/.test(value || "")) return `ANO ${value}`;
  const [year, month] = String(value || todayKey().slice(0, 7)).split("-");
  const monthName = [
    "JANEIRO",
    "FEVEREIRO",
    "MARÇO",
    "ABRIL",
    "MAIO",
    "JUNHO",
    "JULHO",
    "AGOSTO",
    "SETEMBRO",
    "OUTUBRO",
    "NOVEMBRO",
    "DEZEMBRO"
  ][Number(month) - 1] || "";
  return `${monthName} DE ${year}`.trim();
}

function generatedMarketMonths(startMonth = "2025-01") {
  const months = [];
  const current = todayKey().slice(0, 7);
  let [year, month] = startMonth.split("-").map(Number);
  while (`${year}-${String(month).padStart(2, "0")}` <= current) {
    months.push(`${year}-${String(month).padStart(2, "0")}`);
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
  }
  return months;
}

function marketAvailablePeriodsFromRows(rows) {
  const months = [...new Set([
    ...generatedMarketMonths("2025-01"),
    todayKey().slice(0, 7),
    "2026-07",
    ...(rows || []).map((row) => row.month)
  ].filter((month) => /^\d{4}-\d{2}$/.test(month)))]
    .sort((a, b) => b.localeCompare(a));
  const periods = months.map((month) => ({ value: month, label: marketPeriodLabel(month) }));
  const seen = new Set();
  return periods.filter((period) => {
    if (seen.has(period.value)) return false;
    seen.add(period.value);
    return true;
  });
}

function nextCheckinMonthKey() {
  const now = new Date();
  const year = now.getFullYear();
  const monthIndex = now.getMonth() + 1;
  const next = new Date(year, monthIndex, 1);
  return `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, "0")}`;
}

function marketCheckinMonthOptions() {
  const current = todayKey().slice(0, 7);
  const [year, month] = current.split("-").map(Number);
  const months = [];
  for (let offset = -1; offset <= 12; offset += 1) {
    const date = new Date(year, month - 1 + offset, 1);
    const value = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
    months.push({ value, label: marketPeriodLabel(value) });
  }
  return months;
}

function normalizeMarketMonthList(months = []) {
  return [...new Set((months || [])
    .map((month) => String(month || "").trim())
    .filter((month) => /^\d{4}-\d{2}$/.test(month)))]
    .sort((a, b) => b.localeCompare(a));
}

function loadAsksuiteMarketFileRawRows() {
  const filePath = path.join(__dirname, "data", "asksuite-market.json");
  if (!fs.existsSync(filePath)) return [];

  try {
    const payload = JSON.parse(fs.readFileSync(filePath, "utf8"));
    return payload.rows || [];
  } catch (error) {
    return [];
  }
}

function firstFilledValue(item, keys = []) {
  for (const key of keys) {
    const value = item[key];
    if (value !== undefined && value !== null && String(value).trim() !== "") return value;
  }
  return "";
}

function monthFromMarketValue(value) {
  const text = String(value || "").trim();
  const isoMonth = text.match(/^(\d{4})-(\d{2})$/);
  if (isoMonth) return `${isoMonth[1]}-${isoMonth[2]}`;
  const isoDate = text.match(/^(\d{4})-(\d{2})-\d{2}/);
  if (isoDate) return `${isoDate[1]}-${isoDate[2]}`;
  const brDate = text.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (brDate) return `${brDate[3]}-${String(Number(brDate[2])).padStart(2, "0")}`;
  return text;
}

function singleDateFromMarketValue(value) {
  const text = String(value || "").trim();
  const isoDate = text.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoDate) return `${isoDate[1]}-${isoDate[2]}-${isoDate[3]}`;

  const brDates = [...text.matchAll(/(\d{1,2})\/(\d{1,2})\/(\d{4})/g)]
    .map((match) => `${match[3]}-${String(Number(match[2])).padStart(2, "0")}-${String(Number(match[1])).padStart(2, "0")}`);
  if (!brDates.length) return "";
  const uniqueDates = [...new Set(brDates)];
  return uniqueDates.length === 1 ? uniqueDates[0] : "";
}

function dddFromPhone(value) {
  const digits = String(value || "").replace(/\D/g, "");
  if (!digits) return "NI";
  if (digits.startsWith("55") && digits.length >= 4) return digits.slice(2, 4);
  return digits.length >= 2 ? digits.slice(0, 2) : "NI";
}

function normalizeMarketHotelName(value) {
  const text = String(value || "").trim();
  const key = marketComparable(text);
  if (!key) return "Não informado";
  if (key.includes("cabralia")) return "SUEDS Cabralia";
  if (key.includes("segundo sol")) return "SUEDS Segundo Sol";
  if (key.includes("plaza")) return "SUEDS Plaza";
  if (key.includes("premium")) return "SUEDS Premium";
  if (key.includes("trancoso")) return "SUEDS Trancoso";
  if (key.includes("arraial")) return "Casas Sueds Arraial";
  if (key.includes("sueds")) return "SUEDS Hotels";
  return text;
}

function normalizeAsksuiteMarketChannel(value) {
  const text = String(value || "").trim();
  const key = marketComparable(text);
  if (!key) return "Não informado";
  if (key.includes("whatsapp")) return "WhatsApp";
  if (key.includes("chat")) return "Chat web";
  if (key.includes("instagram")) return "Instagram";
  if (key.includes("robo")) return "Robo";
  return text;
}

function isRobotAsksuiteAttendant(value) {
  const key = marketComparable(value);
  return key === "robo";
}

function normalizeAsksuiteMarketSheetRow(item, index = 0) {
  const start = firstFilledValue(item, ["Início do atendimento", "Inicio do atendimento"]);
  const periodValue = firstFilledValue(item, ["Mês", "Mes", "month", "Data", "Período", "Periodo"]) || start;
  const month = monthFromMarketValue(periodValue);
  if (!month) return null;

  const rawDdd = String(firstFilledValue(item, ["DDD", "ddd"]) || "").replace(/\D/g, "");
  const ddd = rawDdd || dddFromPhone(firstFilledValue(item, ["Telefone", "phone"]));
  const state = firstFilledValue(item, ["Estado", "UF", "state"]) || MARKET_DDD_STATE[ddd] || "Não informado";
  const attendant = firstFilledValue(item, ["Atendente", "attendant"]);
  const channel = isRobotAsksuiteAttendant(attendant)
    ? "Robo"
    : normalizeAsksuiteMarketChannel(firstFilledValue(item, ["Canal", "channel"]));
  const hotel = normalizeMarketHotelName(firstFilledValue(item, ["Hotel", "hotel", "Empresa"]));
  const dialoguesValue = firstFilledValue(item, ["Diálogos", "Dialogos", "dialogues", "Atendimentos"]);
  const rawKey = [
    firstFilledValue(item, ["Telefone", "phone"]),
    start,
    attendant,
    firstFilledValue(item, ["Empresa"]),
    firstFilledValue(item, ["Canal", "channel"])
  ].join("|");

  return {
    sheetKey: `sheet-${month}-${rawKey || index + 1}`,
    month,
    dateKey: singleDateFromMarketValue(periodValue || start),
    state,
    ddd,
    hotel,
    channel,
    campaign: firstFilledValue(item, ["Campanha", "campaign"]) || `Asksuite ${channel}`,
    source: firstFilledValue(item, ["Fonte", "Origem Sistema", "source"]) || "Asksuite",
    origin: firstFilledValue(item, ["Origem", "origin"]) || channel,
    device: firstFilledValue(item, ["Dispositivo", "device"]) || "Não informado",
    dialogues: dialoguesValue === "" ? 1 : parseDecimalNumber(dialoguesValue),
    quotes: parseDecimalNumber(firstFilledValue(item, ["Cotações", "Cotacoes", "quotes", "Oportunidades"])),
    reservations: parseDecimalNumber(firstFilledValue(item, ["Reservas", "reservations", "Cotações", "Cotacoes", "Oportunidades"])),
    sales: parseDecimalNumber(firstFilledValue(item, ["Vendas", "sales"])),
    revenue: parseDecimalNumber(firstFilledValue(item, ["Valor vendido corrigido", "Receita", "revenue", "Valor vendido"])),
    googleSpend: parseDecimalNumber(firstFilledValue(item, ["Investimento Google", "Google Ads", "googleSpend"])),
    metaSpend: parseDecimalNumber(firstFilledValue(item, ["Investimento Meta", "Meta Ads", "metaSpend"]))
  };
}

function marketRowKey(row) {
  if (row.sheetKey) return row.sheetKey;
  return [
    row.month,
    row.state,
    row.ddd,
    row.hotel,
    row.channel,
    row.campaign,
    row.source,
    row.origin,
    row.device
  ].map((value) => marketComparable(value)).join("|");
}

function mergeAsksuiteMarketRows(fileRows = [], sheetRows = []) {
  const rowsByKey = new Map();
  [...fileRows, ...sheetRows].forEach((row) => {
    if (!row?.month) return;
    rowsByKey.set(marketRowKey(row), row);
  });
  return [...rowsByKey.values()];
}

async function loadAsksuiteMarketSheetRawRows() {
  if (!SHEET_ID || !getServiceAccount()) return [];
  try {
    const rows = await getSheetValues(ASKSUITE_MARKET_RANGE);
    return rowsToObjectsAny(rows)
      .map((row, index) => normalizeAsksuiteMarketSheetRow(row, index))
      .filter(Boolean);
  } catch (error) {
    return [];
  }
}

async function loadAsksuiteMarketRawRows() {
  const [fileRows, sheetRows] = await Promise.all([
    Promise.resolve(loadAsksuiteMarketFileRawRows()),
    loadAsksuiteMarketSheetRawRows()
  ]);
  return mergeAsksuiteMarketRows(fileRows, sheetRows);
}

function normalizeAsksuiteMarketRow(row, index) {
  return {
    id: `asksuite-${row.month}-${index + 1}`,
    month: row.month,
    dateKey: row.dateKey || "",
    state: row.state || "Não informado",
    ddd: row.ddd || "NI",
    hotel: row.hotel || "Não informado",
    channel: row.channel || "Não informado",
    campaign: row.campaign || `Asksuite ${row.channel || ""}`.trim(),
    source: row.source || "Asksuite",
    origin: row.origin || row.channel || "Não informado",
    device: row.device || "Não informado",
    dialogues: Number(row.dialogues || 0),
    quotes: Number(row.quotes || 0),
    reservations: Number(row.reservations || 0),
    sales: Number(row.sales || 0),
    revenue: Number(row.revenue || 0),
    googleSpend: Number(row.googleSpend || 0),
    metaSpend: Number(row.metaSpend || 0)
  };
}

function loadAsksuiteMarketRowsFromRaw(rawRows, month) {
  try {
    const targetYear = todayKey().slice(0, 4);
    return rawRows
      .filter((row) => {
        const rowMonth = String(row.month || "");
        if (month === "ytd") return rowMonth.startsWith(targetYear);
        if (/^\d{4}$/.test(month || "")) return rowMonth.startsWith(month);
        return rowMonth === month;
      })
      .map(normalizeAsksuiteMarketRow);
  } catch (error) {
    return [];
  }
}

function loadAsksuiteMarketRowsForMonthsFromRaw(rawRows, months = []) {
  try {
    const selected = new Set(normalizeMarketMonthList(months));
    if (!selected.size) return [];
    return rawRows
      .filter((row) => selected.has(String(row.month || "")))
      .map(normalizeAsksuiteMarketRow);
  } catch (error) {
    return [];
  }
}

function loadAsksuiteMarketRowsForDateFromRaw(rawRows, date) {
  try {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date || ""))) return [];
    return rawRows
      .filter((row) => String(row.dateKey || "") === date)
      .map(normalizeAsksuiteMarketRow);
  } catch (error) {
    return [];
  }
}

function buildRobotSellerFromAsksuiteMarketRows(rawRows = [], period = {}) {
  const today = period.date || todayKey();
  const requestedMonth = period.month || today.slice(0, 7);
  const isYearToDate = requestedMonth === "ytd";
  const activeMonth = isYearToDate ? today.slice(0, 7) : requestedMonth;
  const selectedDay = period.day || "";
  const selectedHotel = period.hotel || "";
  const selectedChannel = period.channel || "";
  const goalDate = selectedDay || today;
  const ytdStart = `${today.slice(0, 4)}-01-01`;

  const periodRows = rawRows.filter((row) => {
    const rowMonth = String(row.month || "");
    if (rowMonth >= ROBOT_SALES_CUTOVER_MONTH) return false;
    if (isYearToDate) return rowMonth.startsWith(today.slice(0, 4)) && (!row.dateKey || row.dateKey >= ytdStart);
    return rowMonth === activeMonth;
  });

  const rows = periodRows.filter((row) => {
    if (comparableKey(row.channel) !== comparableKey("Robo")) return false;
    if (selectedDay && row.dateKey !== selectedDay) return false;
    if (selectedHotel && comparableKey(row.hotel) !== comparableKey(selectedHotel)) return false;
    if (selectedChannel && comparableKey(row.channel) !== comparableKey(selectedChannel)) return false;
    return true;
  });

  if (!rows.length) return null;

  const dayRows = selectedDay ? rows : rows.filter((row) => row.dateKey === today);
  const mtdRows = rows.filter((row) => !row.dateKey || isOnOrBeforeDateKey(row, goalDate));
  const salesToday = sum(dayRows, (row) => row.revenue);
  const salesMtd = sum(mtdRows, (row) => row.revenue);
  const salesMonth = sum(rows, (row) => row.revenue);
  const reservationsToday = sum(dayRows, (row) => row.sales);
  const reservationsMtd = sum(mtdRows, (row) => row.sales);
  const reservationsMonth = sum(rows, (row) => row.sales);

  return {
    name: "Robo",
    salesToday,
    salesMtd,
    salesMonth,
    reservationsToday,
    reservationsMtd,
    reservationsMonth,
    dailyGoal: 0,
    mtdGoal: 0,
    monthlyGoal: 0,
    dailyGoalPct: null,
    mtdGoalPct: null,
    monthlyGoalPct: null
  };
}

function mergeRobotSeller(sellers = [], robotSeller, period = {}) {
  if (!robotSeller) return sellers;
  const existingIndex = sellers.findIndex((seller) => comparableKey(seller.name) === comparableKey(robotSeller.name));
  if (existingIndex === -1) return [...sellers, robotSeller].sort(sellerRankingSort);

  const combineHistoricalWithCurrent = period.month === "ytd";
  return sellers.map((seller, index) => {
    if (index !== existingIndex) return seller;
    const salesToday = combineHistoricalWithCurrent ? seller.salesToday + robotSeller.salesToday : robotSeller.salesToday;
    const salesMtd = combineHistoricalWithCurrent ? seller.salesMtd + robotSeller.salesMtd : robotSeller.salesMtd;
    const salesMonth = combineHistoricalWithCurrent ? seller.salesMonth + robotSeller.salesMonth : robotSeller.salesMonth;
    const reservationsToday = combineHistoricalWithCurrent ? seller.reservationsToday + robotSeller.reservationsToday : robotSeller.reservationsToday;
    const reservationsMtd = combineHistoricalWithCurrent ? seller.reservationsMtd + robotSeller.reservationsMtd : robotSeller.reservationsMtd;
    const reservationsMonth = combineHistoricalWithCurrent ? seller.reservationsMonth + robotSeller.reservationsMonth : robotSeller.reservationsMonth;
    return {
      ...seller,
      salesToday,
      salesMtd,
      salesMonth,
      reservationsToday,
      reservationsMtd,
      reservationsMonth,
      dailyGoalPct: pct(salesToday, seller.dailyGoal),
      mtdGoalPct: pct(salesMtd, seller.mtdGoal),
      monthlyGoalPct: pct(salesMonth, seller.monthlyGoal)
    };
  }).sort(sellerRankingSort);
}

function demoCompetitivenessRows(month) {
  const base = marketDateRangeForMonth(month).startDate;
  return [
    { date: base, hotel: "SUEDS Segundo Sol", suedsPrice: 820, competitorAvg: 910, minCompetitor: 790, rank: 2, demand: "Alta", opportunity: "Alta demanda com preço competitivo", suggestion: "Testar aumento de 6% nas datas de fim de semana." },
    { date: base, hotel: "SUEDS Cabralia", suedsPrice: 640, competitorAvg: 615, minCompetitor: 570, rank: 4, demand: "Média", opportunity: "Preço acima da média em janela sensível", suggestion: "Revisar tarifa ou reforçar diferenciais no anúncio." },
    { date: base, hotel: "SUEDS Plaza", suedsPrice: 590, competitorAvg: 650, minCompetitor: 560, rank: 2, demand: "Alta", opportunity: "Boa posição para captar demanda regional", suggestion: "Manter tarifa e impulsionar canais de melhor ROAS." },
    { date: base, hotel: "SUEDS Premium", suedsPrice: 720, competitorAvg: 705, minCompetitor: 650, rank: 3, demand: "Média", opportunity: "Concorrência próxima", suggestion: "Monitorar ocupação antes de elevar preço." },
    { date: base, hotel: "SUEDS Trancoso", suedsPrice: 980, competitorAvg: 1120, minCompetitor: 930, rank: 2, demand: "Alta", opportunity: "Espaço para captura de margem", suggestion: "Subir 8% em datas de alta procura." },
    { date: base, hotel: "Casas Sueds Arraial", suedsPrice: 1250, competitorAvg: 1190, minCompetitor: 1080, rank: 5, demand: "Planejada", opportunity: "Hotel em fase inicial de leitura", suggestion: "Acompanhar primeiras reservas antes de ajuste agressivo." }
  ].map((row) => ({
    ...row,
    diffPct: marketPct(row.suedsPrice - row.competitorAvg, row.competitorAvg)
  }));
}

function filterMarketRows(rows, filters) {
  return rows.filter((row) => {
    return (!filters.date || row.dateKey === filters.date)
      && (!filters.hotel || marketComparable(row.hotel) === marketComparable(filters.hotel))
      && (!filters.state || marketComparable(row.state) === marketComparable(filters.state))
      && (!filters.ddd || marketComparable(row.ddd) === marketComparable(filters.ddd))
      && (!filters.channel || marketComparable(row.channel) === marketComparable(filters.channel))
      && (!filters.campaign || marketComparable(row.campaign) === marketComparable(filters.campaign))
      && (!filters.origin || marketComparable(row.origin) === marketComparable(filters.origin))
      && (!filters.device || marketComparable(row.device) === marketComparable(filters.device));
  });
}

function summarizeMarketGroup(label, rows) {
  const dialogues = marketSum(rows, "dialogues");
  const reservations = marketSum(rows, "reservations");
  const sales = marketSum(rows, "sales");
  const revenue = marketSum(rows, "revenue");
  const spend = marketSum(rows, "googleSpend") + marketSum(rows, "metaSpend");
  return {
    label,
    dialogues,
    quotes: marketSum(rows, "quotes"),
    reservations,
    sales,
    revenue,
    spend,
    conversion: marketRound(marketPct(sales, dialogues)),
    reservationConversion: marketRound(marketPct(reservations, dialogues)),
    ticketAverage: marketRound(marketSafeDiv(revenue, sales), 2),
    costPerDialogue: marketRound(marketSafeDiv(spend, dialogues), 2),
    costPerReservation: marketRound(marketSafeDiv(spend, reservations), 2),
    costPerSale: marketRound(marketSafeDiv(spend, sales), 2),
    roas: marketRound(marketSafeDiv(revenue, spend), 2),
    opportunityIndex: Math.round(dialogues * (1 - marketSafeDiv(sales, dialogues)))
  };
}

function emptyMarketGroup(label) {
  return summarizeMarketGroup(label, []);
}

function ensureMarketGroupRows(rows, labels) {
  const existing = new Set(rows.map((row) => marketComparable(row.label)));
  labels.forEach((label) => {
    if (!existing.has(marketComparable(label))) {
      rows.push(emptyMarketGroup(label));
    }
  });
  return rows;
}

function marketCurrency(value) {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
    maximumFractionDigits: 0
  }).format(Number(value || 0));
}

function rankedMarketGroups(rows, key, limit = 10) {
  return [...marketGroupBy(rows, (row) => row[key] || "Nao informado").entries()]
    .map(([label, groupRows]) => summarizeMarketGroup(label, groupRows))
    .sort((a, b) => b.opportunityIndex - a.opportunityIndex || b.dialogues - a.dialogues)
    .slice(0, limit);
}

function selectValues(rows, key) {
  return [...new Set(rows.map((row) => row[key]).filter(Boolean))].sort((a, b) => String(a).localeCompare(String(b), "pt-BR"));
}

function ensureSelectValues(values, labels) {
  const nextValues = [...values];
  const existing = new Set(nextValues.map((value) => marketComparable(value)));
  labels.forEach((label) => {
    if (!existing.has(marketComparable(label))) {
      nextValues.push(label);
    }
  });
  return nextValues.sort((a, b) => String(a).localeCompare(String(b), "pt-BR"));
}

function applyGoogleAdsMetricsToMarketPayload(payload, googleAds, filters = {}, metaAds = {}) {
  payload.integrations = {
    ...(payload.integrations || {}),
    googleAds: {
      configured: googleAds.configured,
      source: googleAds.source,
      error: googleAds.error || "",
      apiVersion: googleAds.apiVersion || "",
      customerId: googleAds.customerId || "",
      period: googleAds.period || payload.period,
      billing: googleAds.billing || { available: false, value: null, label: "Saldo não disponível", currency: "BRL" }
    },
    metaAds: {
      configured: Boolean(metaAds.configured),
      source: metaAds.source || "empty",
      error: metaAds.error || "",
      apiVersion: metaAds.apiVersion || "",
      accountId: metaAds.accountId || "",
      period: metaAds.period || payload.period,
      billing: metaAds.billing || { available: false, value: null, label: "Saldo não disponível", currency: "BRL" }
    }
  };

  const hasGoogleAds = Boolean(googleAds.configured && googleAds.source === "google_ads_api");
  const hasMetaAds = Boolean(metaAds.configured && metaAds.source === "meta_ads_api");

  if (!hasGoogleAds && !hasMetaAds) {
    return payload;
  }

  const selectedCampaign = filters.campaign || "";
  const campaigns = (googleAds.campaigns || [])
    .filter((campaign) => !selectedCampaign || marketComparable(campaign.label) === marketComparable(selectedCampaign))
    .map((campaign) => ({
      label: campaign.label,
      spend: campaign.spend,
      clicks: campaign.clicks,
      impressions: campaign.impressions,
      conversions: campaign.conversions,
      sales: campaign.conversions,
      revenue: campaign.conversionValue,
      conversionValue: campaign.conversionValue,
      costPerClick: campaign.costPerClick,
      costPerSale: campaign.costPerConversion,
      roas: campaign.roas,
      opportunityIndex: Math.max(0, Math.round(campaign.clicks - campaign.conversions))
    }));
  const keywords = (googleAds.keywords || [])
    .filter((keyword) => !selectedCampaign || marketComparable(keyword.campaign) === marketComparable(selectedCampaign))
    .map((keyword) => ({
      label: keyword.keyword,
      keyword: keyword.keyword,
      campaign: keyword.campaign,
      adGroup: keyword.adGroup,
      spend: keyword.spend,
      clicks: keyword.clicks,
      impressions: keyword.impressions,
      conversions: keyword.conversions,
      sales: keyword.conversions,
      revenue: keyword.conversionValue,
      conversionValue: keyword.conversionValue,
      costPerClick: keyword.costPerClick,
      costPerSale: keyword.costPerConversion,
      roas: keyword.roas
    }));
  const geoCities = (googleAds.geoCities || []).map((city) => ({
    label: city.city,
    city: city.city,
    countryCode: city.countryCode,
    locationType: city.locationType,
    spend: city.spend,
    clicks: city.clicks,
    impressions: city.impressions,
    conversions: city.conversions,
    sales: city.conversions,
    revenue: city.conversionValue,
    conversionValue: city.conversionValue,
    costPerClick: city.costPerClick,
    costPerSale: city.costPerConversion,
    roas: city.roas
  }));
  const metaCampaigns = (metaAds.campaigns || [])
    .filter((campaign) => !selectedCampaign || marketComparable(campaign.label) === marketComparable(selectedCampaign))
    .map((campaign) => ({
      label: campaign.label,
      spend: campaign.spend,
      clicks: campaign.clicks,
      impressions: campaign.impressions,
      conversions: campaign.conversions,
      sales: campaign.conversions,
      revenue: campaign.conversionValue,
      conversionValue: campaign.conversionValue,
      costPerClick: campaign.costPerClick,
      costPerSale: campaign.costPerConversion,
      roas: campaign.roas
    }));
  const metaAdsRows = (metaAds.ads || [])
    .filter((ad) => !selectedCampaign || marketComparable(ad.campaign) === marketComparable(selectedCampaign))
    .map((ad) => ({
      label: ad.label,
      campaign: ad.campaign,
      adSet: ad.adSet,
      spend: ad.spend,
      clicks: ad.clicks,
      impressions: ad.impressions,
      conversions: ad.conversions,
      sales: ad.conversions,
      revenue: ad.conversionValue,
      conversionValue: ad.conversionValue,
      costPerClick: ad.costPerClick,
      costPerSale: ad.costPerConversion,
      roas: ad.roas
    }));
  const metaOriginRows = (metaAds.locations || [])
    .map((row) => ({
      label: row.label || row.region || row.country || "Não informado",
      region: row.region || "",
      country: row.country || "",
      spend: Number(row.spend || 0),
      clicks: Number(row.clicks || 0),
      impressions: Number(row.impressions || 0),
      conversions: Number(row.conversions || 0),
      sales: Number(row.conversions || 0),
      revenue: Number(row.conversionValue || 0),
      conversionValue: Number(row.conversionValue || 0),
      costPerClick: Number(row.costPerClick || 0),
      costPerSale: Number(row.costPerConversion || 0),
      costPerConversion: Number(row.costPerConversion || 0),
      roas: Number(row.roas || 0)
    }));

  const googleSummary = googleAds.summary || {};
  const metaSummary = metaAds.summary || {};
  const campaignSpend = campaigns.reduce((total, row) => total + row.spend, 0);
  const campaignClicks = campaigns.reduce((total, row) => total + row.clicks, 0);
  const campaignConversions = campaigns.reduce((total, row) => total + row.conversions, 0);
  const campaignConversionValue = campaigns.reduce((total, row) => total + row.conversionValue, 0);
  const useCampaignSummary = Boolean(selectedCampaign) || campaignSpend || campaignClicks || campaignConversions || campaignConversionValue;
  const googleSpend = useCampaignSummary
    ? marketRound(campaignSpend, 2)
    : marketRound(googleSummary.spend, 2);
  const googleClicks = useCampaignSummary
    ? campaignClicks
    : Number(googleSummary.clicks || 0);
  const googleConversions = useCampaignSummary
    ? marketRound(campaignConversions, 2)
    : marketRound(googleSummary.conversions, 2);
  const googleConversionValue = useCampaignSummary
    ? marketRound(campaignConversionValue, 2)
    : marketRound(googleSummary.conversionValue, 2);
  const metaCampaignSpend = metaCampaigns.reduce((total, row) => total + row.spend, 0);
  const metaCampaignClicks = metaCampaigns.reduce((total, row) => total + row.clicks, 0);
  const metaCampaignConversions = metaCampaigns.reduce((total, row) => total + row.conversions, 0);
  const metaCampaignConversionValue = metaCampaigns.reduce((total, row) => total + row.conversionValue, 0);
  const useMetaCampaignSummary = Boolean(selectedCampaign) || metaCampaignSpend || metaCampaignClicks || metaCampaignConversions || metaCampaignConversionValue;
  const metaSpend = useMetaCampaignSummary
    ? marketRound(metaCampaignSpend, 2)
    : marketRound(metaSummary.spend, 2);
  const metaClicks = useMetaCampaignSummary
    ? metaCampaignClicks
    : Number(metaSummary.clicks || 0);
  const metaConversions = useMetaCampaignSummary
    ? marketRound(metaCampaignConversions, 2)
    : marketRound(metaSummary.conversions, 2);
  const metaConversionValue = useMetaCampaignSummary
    ? marketRound(metaCampaignConversionValue, 2)
    : marketRound(metaSummary.conversionValue, 2);
  const mediaSpend = googleSpend + metaSpend;

  payload.summary.googleSpend = googleSpend;
  payload.summary.metaSpend = metaSpend;
  payload.summary.mediaSpend = marketRound(mediaSpend, 2);
  payload.summary.costPerSale = marketRound(marketSafeDiv(mediaSpend, payload.summary.sales), 2);
  payload.summary.roas = marketRound(marketSafeDiv(payload.summary.revenue, mediaSpend), 2);

  payload.media.googleSpend = googleSpend;
  payload.media.metaSpend = metaSpend;
  payload.media.period = googleAds.period || metaAds.period || payload.period;
  payload.media.googleBalance = googleAds.billing || { available: false, value: null, label: "Saldo não disponível", currency: "BRL" };
  payload.media.metaBalance = metaAds.billing || { available: false, value: null, label: "Saldo não disponível", currency: "BRL" };
  payload.media.metaConnected = false;
  payload.media.googleClicks = googleClicks;
  payload.media.googleConversions = googleConversions;
  payload.media.googleConversionValue = googleConversionValue;
  payload.media.googleSummarySource = useCampaignSummary ? "campaigns" : "customer";
  payload.media.googleCampaignSpend = marketRound(googleSummary.campaignSpend, 2);
  payload.media.googleAccountSpend = marketRound(googleSummary.accountSpend, 2);
  payload.media.costPerClick = marketRound(marketSafeDiv(googleSpend, googleClicks), 2);
  payload.media.costPerDialogue = marketRound(marketSafeDiv(mediaSpend, payload.summary.dialogues), 2);
  payload.media.costPerReservation = marketRound(marketSafeDiv(mediaSpend, payload.summary.reservations), 2);
  payload.media.costPerSale = marketRound(marketSafeDiv(mediaSpend, payload.summary.sales), 2);
  payload.media.metaConnected = hasMetaAds;
  payload.media.metaSource = metaAds.source || "empty";
  payload.media.metaError = metaAds.error || "";
  payload.media.metaClicks = metaClicks;
  payload.media.metaImpressions = useMetaCampaignSummary
    ? metaCampaigns.reduce((total, row) => total + row.impressions, 0)
    : Number(metaSummary.impressions || 0);
  payload.media.metaConversions = metaConversions;
  payload.media.metaConversionValue = metaConversionValue;
  payload.media.metaCostPerClick = marketRound(marketSafeDiv(metaSpend, metaClicks), 2);
  payload.media.metaCostPerConversion = marketRound(marketSafeDiv(metaSpend, metaConversions), 2);
  payload.media.metaRoas = marketRound(marketSafeDiv(metaConversionValue, metaSpend), 2);
  payload.media.byCampaign = campaigns.sort((a, b) => b.spend - a.spend);
  payload.media.byKeyword = keywords.sort((a, b) => b.spend - a.spend);
  payload.media.byCity = geoCities.sort((a, b) => b.spend - a.spend);
  payload.media.byMetaCampaign = metaCampaigns.sort((a, b) => b.spend - a.spend);
  payload.media.byMetaAd = metaAdsRows.sort((a, b) => b.spend - a.spend);
  payload.media.byMetaOrigin = metaOriginRows.sort((a, b) => b.clicks - a.clicks || b.spend - a.spend);
  payload.filters.campaigns = [...new Set([
    ...(payload.filters.campaigns || []),
    ...(googleAds.campaigns || []).map((campaign) => campaign.label),
    ...(metaAds.campaigns || []).map((campaign) => campaign.label)
  ])]
    .filter(Boolean)
    .sort((a, b) => a.localeCompare(b, "pt-BR"));

  payload.opportunities.byCampaign = campaigns
    .map((campaign) => ({
      ...campaign,
      dialogues: campaign.clicks,
      conversion: marketRound(marketPct(campaign.conversions, campaign.clicks)),
      opportunityIndex: Math.max(0, Math.round(campaign.clicks * (1 - marketSafeDiv(campaign.conversions, campaign.clicks))))
    }))
    .sort((a, b) => b.opportunityIndex - a.opportunityIndex);

  return payload;
}

function marketPlaceFromDddLabel(label) {
  const text = String(label || "").trim();
  const [rawCity = ""] = text.split("/");
  const ddd = text.match(/\/\s*([0-9]{2}|NI)\b/i)?.[1] || "";
  const mappedCity = MARKET_DDD_CITY[ddd] || "";
  return {
    city: mappedCity || rawCity.trim(),
    ddd: ddd.trim()
  };
}

function marketRowMatchesPlace(row, city, ddd = "") {
  const cityKey = marketComparable(city);
  if (!cityKey || cityKey === "nao informado" || cityKey.length < 3) return false;

  const directCity = marketComparable(row.city || row.label || "");
  if (directCity && (directCity === cityKey || directCity.includes(cityKey) || cityKey.includes(directCity))) {
    return true;
  }

  const text = [
    row.label,
    row.keyword,
    row.campaign,
    row.adGroup,
    row.adSet
  ]
    .map((value) => marketComparable(value))
    .filter(Boolean)
    .join(" ");

  return text.includes(cityKey);
}

function marketSumRows(rows, field) {
  return (rows || []).reduce((total, row) => total + Number(row?.[field] || 0), 0);
}

function buildInvestmentSuggestions(payload) {
  const suggestions = [];
  const addSuggestion = (type, title, action, metric, basis, priority = 0) => {
    if (!title || !action || !basis) return;
    suggestions.push({ type, title, action, metric: metric || "", basis, priority });
  };

  const dddRows = payload.conversion?.byStateDdd || [];
  const keywordRows = payload.media?.byKeyword || [];
  const cityRows = payload.media?.byCity || [];
  const metaCampaignRows = payload.media?.byMetaCampaign || [];
  const metaAdRows = payload.media?.byMetaAd || [];

  const integratedPlace = dddRows
    .map((row) => {
      const { city, ddd } = marketPlaceFromDddLabel(row.label);
      const googleCityMatches = cityRows.filter((cityRow) => marketRowMatchesPlace(cityRow, city, ddd));
      const googleKeywordMatches = keywordRows.filter((keywordRow) => marketRowMatchesPlace(keywordRow, city, ddd));
      const metaMatches = [...metaCampaignRows, ...metaAdRows].filter((metaRow) => marketRowMatchesPlace(metaRow, city, ddd));
      const sourceCount = [
        Number(row.dialogues || 0) > 0 || Number(row.sales || 0) > 0,
        marketSumRows(googleCityMatches, "clicks") > 0 || marketSumRows(googleKeywordMatches, "clicks") > 0,
        marketSumRows(metaMatches, "clicks") > 0
      ].filter(Boolean).length;

      return {
        row,
        city,
        ddd,
        sourceCount,
        googleClicks: marketSumRows(googleCityMatches, "clicks"),
        googleConversions: marketSumRows(googleCityMatches, "conversions") + marketSumRows(googleKeywordMatches, "conversions"),
        googleSpend: marketSumRows(googleCityMatches, "spend") + marketSumRows(googleKeywordMatches, "spend"),
        metaClicks: marketSumRows(metaMatches, "clicks"),
        metaConversions: marketSumRows(metaMatches, "conversions"),
        metaSpend: marketSumRows(metaMatches, "spend"),
        score:
          Number(row.sales || 0) * 500 +
          Number(row.revenue || 0) / 100 +
          Number(row.dialogues || 0) * 2 +
          (marketSumRows(googleCityMatches, "conversions") + marketSumRows(googleKeywordMatches, "conversions")) * 250 +
          (marketSumRows(googleCityMatches, "clicks") + marketSumRows(googleKeywordMatches, "clicks")) * 0.6 +
          marketSumRows(metaMatches, "conversions") * 220 +
          marketSumRows(metaMatches, "clicks") * 0.5
      };
    })
    .filter((candidate) => {
      const cityKey = marketComparable(candidate.city);
      return cityKey && cityKey !== "nao informado" && candidate.sourceCount >= 2 && candidate.score > 0;
    })
    .sort((a, b) => b.score - a.score)[0];

  if (integratedPlace) {
    const placeLabel = `${integratedPlace.city}${integratedPlace.ddd ? ` / ${integratedPlace.ddd}` : ""}`;
    const mediaSignals = [
      integratedPlace.googleClicks ? `${integratedPlace.googleClicks} cliques Google` : "",
      integratedPlace.googleConversions ? `${marketRound(integratedPlace.googleConversions, 2).toLocaleString("pt-BR")} vendas Google` : "",
      integratedPlace.metaClicks ? `${integratedPlace.metaClicks} cliques Meta` : "",
      integratedPlace.metaConversions ? `${marketRound(integratedPlace.metaConversions, 2).toLocaleString("pt-BR")} vendas Meta` : ""
    ].filter(Boolean);
    addSuggestion(
      "Foco integrado",
      `Foco total de investimento em ${placeLabel}`,
      "Concentrar testes de verba, criativos e ofertas para essa praça, pois demanda comercial e mídia paga apontam para o mesmo lugar.",
      [
        `${integratedPlace.row.dialogues} diálogos`,
        `${integratedPlace.row.sales} vendas Asksuites`,
        `${marketRound(marketPct(integratedPlace.row.sales, integratedPlace.row.dialogues), 2).toLocaleString("pt-BR")}% conv.`,
        ...mediaSignals
      ].join(" | "),
      "Cruzamento de Asksuites, cidades físicas dos cliques no Google Ads, palavras/campanhas relacionadas e Meta Ads quando houver sinal por praça.",
      120
    );
  }

  const bestDdd = dddRows
    .filter((row) => Number(row.dialogues || 0) >= 20 && Number(row.sales || 0) > 0)
    .sort((a, b) => b.revenue - a.revenue || b.sales - a.sales || b.dialogues - a.dialogues)[0];
  if (bestDdd) {
    addSuggestion(
      "Origem da demanda",
      `Reforçar mídia para ${bestDdd.label}`,
      "Priorizar campanhas e criativos segmentados para essa praça, pois ela combina demanda e venda real.",
      `${bestDdd.dialogues} diálogos | ${bestDdd.sales} vendas | ${marketRound(bestDdd.conversion, 2).toLocaleString("pt-BR")}% conv.`,
      "Asksuites: cidade/DDD com maior combinação de diálogos, vendas e receita.",
      90
    );
  }

  const bestChannel = (payload.conversion?.byChannel || [])
    .filter((row) => Number(row.dialogues || 0) >= 20)
    .sort((a, b) => b.sales - a.sales || b.revenue - a.revenue || b.dialogues - a.dialogues)[0];
  if (bestChannel) {
    addSuggestion(
      "Canal",
      `Proteger verba e atenção para ${bestChannel.label}`,
      "Manter presença forte nesse canal e usar a taxa de conversão como referência para comparar novos investimentos.",
      `${bestChannel.dialogues} diálogos | ${bestChannel.sales} vendas | ${marketRound(marketPct(bestChannel.sales, bestChannel.dialogues), 2).toLocaleString("pt-BR")}% conv. | ${marketCurrency(bestChannel.revenue)}`,
      "Asksuites: canal com maior volume comercial no período filtrado.",
      80
    );
  }

  const lowConversionHighDemand = dddRows
    .filter((row) => Number(row.dialogues || 0) >= 50 && Number(row.conversion || 0) < 2)
    .sort((a, b) => b.dialogues - a.dialogues)[0];
  if (lowConversionHighDemand) {
    addSuggestion(
      "Recuperação",
      `Criar remarketing para ${lowConversionHighDemand.label}`,
      "Há procura, mas pouca venda. Testar criativos de urgência, prova social e oferta de retomada para esses contatos.",
      `${lowConversionHighDemand.dialogues} diálogos | ${marketRound(lowConversionHighDemand.conversion, 2).toLocaleString("pt-BR")}% conv.`,
      "Asksuites: praça com alto volume de diálogos e baixa conversão.",
      70
    );
  }

  const bestKeyword = keywordRows
    .filter((row) => Number(row.clicks || 0) >= 10 && Number(row.conversions || 0) > 0)
    .sort((a, b) => {
      const convA = marketSafeDiv(a.conversions, a.clicks);
      const convB = marketSafeDiv(b.conversions, b.clicks);
      return convB - convA || b.conversions - a.conversions || b.roas - a.roas;
    })[0];
  if (bestKeyword) {
    addSuggestion(
      "Google Ads",
      `Aumentar teste em "${bestKeyword.keyword || bestKeyword.label}"`,
      "Essa palavra-chave converte melhor que a média do card. Avaliar aumento controlado de orçamento e variações de anúncio.",
      `${bestKeyword.clicks} cliques | ${bestKeyword.conversions} vendas | ${marketRound(marketPct(bestKeyword.conversions, bestKeyword.clicks), 2).toLocaleString("pt-BR")}% conv.`,
      "Google Ads: palavra-chave com cliques e vendas no período selecionado.",
      85
    );
  }

  const bestCity = cityRows
    .filter((row) => Number(row.clicks || 0) >= 10 && Number(row.conversions || 0) > 0)
    .sort((a, b) => b.conversions - a.conversions || b.roas - a.roas || b.clicks - a.clicks)[0];
  if (bestCity) {
    addSuggestion(
      "Localização",
      `Revisar verba por cidade: ${bestCity.city || bestCity.label}`,
      "Usar essa cidade como referência de segmentação geográfica e comparar com as praças de maior diálogo no Asksuites.",
      `${bestCity.clicks} cliques | ${bestCity.conversions} vendas | ${marketRound(marketPct(bestCity.conversions, bestCity.clicks), 2).toLocaleString("pt-BR")}% conv. | ${marketCurrency(bestCity.spend)} investidos`,
      "Google Ads: cidade física de usuários que clicaram nos links patrocinados.",
      82
    );
  }

  const bestMetaAd = metaAdRows
    .filter((row) => Number(row.clicks || 0) >= 10 && Number(row.conversions || 0) > 0)
    .sort((a, b) => b.roas - a.roas || b.conversions - a.conversions || b.clicks - a.clicks)[0];
  if (bestMetaAd) {
    addSuggestion(
      "Meta Ads",
      `Escalar criativo "${bestMetaAd.label}"`,
      "Replicar linguagem, público ou oferta deste anúncio em novos testes, mantendo controle de custo por venda.",
      `${bestMetaAd.clicks} cliques | ${bestMetaAd.conversions} vendas | ${marketRound(marketPct(bestMetaAd.conversions, bestMetaAd.clicks), 2).toLocaleString("pt-BR")}% conv. | ${Number(bestMetaAd.roas || 0).toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}x ROAS`,
      "Meta Ads: anúncio com conversões no período selecionado.",
      78
    );
  }

  const bestHotel = (payload.conversion?.byHotel || [])
    .filter((row) => !["sueds hotels", "sued's hotels"].includes(marketComparable(row.label)))
    .filter((row) => Number(row.dialogues || 0) >= 20)
    .sort((a, b) => b.opportunityIndex - a.opportunityIndex || b.dialogues - a.dialogues)[0];
  if (bestHotel) {
    addSuggestion(
      "Hotel",
      `Acompanhar oportunidade em ${bestHotel.label}`,
      "Cruzar demanda deste hotel com tarifa e disponibilidade antes de ampliar verba. Se houver inventário, criar campanha específica.",
      `${bestHotel.dialogues} diálogos | ${bestHotel.sales} vendas | ${marketRound(marketPct(bestHotel.sales, bestHotel.dialogues), 2).toLocaleString("pt-BR")}% conv. | índice ${bestHotel.opportunityIndex}`,
      "Asksuites: hotel com maior volume de oportunidade ainda não convertido.",
      65
    );
  }

  const conversionHighlights = [
    ...dddRows
      .filter((row) => Number(row.dialogues || 0) >= 20 && Number(row.sales || 0) > 0)
      .map((row) => ({
        source: "DDD",
        label: row.label,
        base: Number(row.dialogues || 0),
        result: Number(row.sales || 0),
        rate: marketPct(row.sales, row.dialogues)
      })),
    ...(payload.conversion?.byChannel || [])
      .filter((row) => Number(row.dialogues || 0) >= 20 && Number(row.sales || 0) > 0)
      .map((row) => ({
        source: "Canal",
        label: row.label,
        base: Number(row.dialogues || 0),
        result: Number(row.sales || 0),
        rate: marketPct(row.sales, row.dialogues)
      })),
    ...(payload.conversion?.byHotel || [])
      .filter((row) => Number(row.dialogues || 0) >= 20 && Number(row.sales || 0) > 0)
      .map((row) => ({
        source: "Hotel",
        label: row.label,
        base: Number(row.dialogues || 0),
        result: Number(row.sales || 0),
        rate: marketPct(row.sales, row.dialogues)
      })),
    ...keywordRows
      .filter((row) => Number(row.clicks || 0) >= 10 && Number(row.conversions || 0) > 0)
      .map((row) => ({
        source: "Google",
        label: row.keyword || row.label,
        base: Number(row.clicks || 0),
        result: Number(row.conversions || 0),
        rate: marketPct(row.conversions, row.clicks)
      })),
    ...cityRows
      .filter((row) => Number(row.clicks || 0) >= 10 && Number(row.conversions || 0) > 0)
      .map((row) => ({
        source: "Cidade Google",
        label: row.city || row.label,
        base: Number(row.clicks || 0),
        result: Number(row.conversions || 0),
        rate: marketPct(row.conversions, row.clicks)
      })),
    ...metaAdRows
      .filter((row) => Number(row.clicks || 0) >= 10 && Number(row.conversions || 0) > 0)
      .map((row) => ({
        source: "Meta",
        label: row.label,
        base: Number(row.clicks || 0),
        result: Number(row.conversions || 0),
        rate: marketPct(row.conversions, row.clicks)
      }))
  ]
    .filter((row) => Number.isFinite(row.rate) && row.rate > 0)
    .sort((a, b) => b.rate - a.rate || b.result - a.result || b.base - a.base)
    .slice(0, 5);

  if (conversionHighlights.length) {
    addSuggestion(
      "Destaques de conversão",
      "5 maiores taxas de conversão",
      "Usar estes recortes como referência para novos testes de verba, criativos e segmentação, sempre validando volume antes de escalar.",
      conversionHighlights
        .map((row, index) => `${index + 1}. ${row.source}: ${row.label} (${marketRound(row.rate, 2).toLocaleString("pt-BR")}% | ${row.result}/${row.base})`)
        .join(" | "),
      "Ranking calculado com recortes que tiveram volume mínimo e pelo menos uma venda/conversão no período filtrado.",
      77
    );
  }

  return suggestions
    .sort((a, b) => b.priority - a.priority)
    .slice(0, 7);
}

function demandLabelFromDialogues(dialogues = 0) {
  const value = Number(dialogues) || 0;
  if (value >= 100) return "Alta";
  if (value >= 30) return "Média";
  if (value > 0) return "Baixa";
  return "";
}

function enrichVetorRowsWithDemand(rows = [], byHotel = []) {
  const demandByHotel = new Map((byHotel || []).map((row) => [marketComparable(row.label), row]));
  return (rows || []).map((row) => {
    const demandRow = demandByHotel.get(marketComparable(row.hotel));
    const demand = row.demand || demandLabelFromDialogues(demandRow?.dialogues || 0);
    return {
      ...row,
      demand,
      demandDialogues: demandRow?.dialogues || 0,
      demandSales: demandRow?.sales || 0
    };
  });
}

async function loadVetorTradeCompetitiveness({ checkinMonth, hotel } = {}, byHotel = []) {
  const month = /^\d{4}-\d{2}$/.test(String(checkinMonth || "")) ? checkinMonth : nextCheckinMonthKey();
  if (!VETOR_TRADE_API_URL) {
    return {
      source: "not_configured",
      checkinMonth: month,
      rows: [],
      alerts: [],
      message: "Configure VETOR_TRADE_API_URL para consumir o resumo calculado no Vetor Trade."
    };
  }

  try {
    const params = new URLSearchParams({ checkin_month: month });
    if (hotel) params.set("hotel", hotel);
    const response = await fetch(`${VETOR_TRADE_API_URL}/api/competitividade-sueds?${params.toString()}`, {
      headers: VETOR_TRADE_SHARED_TOKEN ? { "x-vetor-token": VETOR_TRADE_SHARED_TOKEN } : {}
    });
    if (!response.ok) throw new Error(`Vetor Trade retornou HTTP ${response.status}`);
    const payload = await response.json();
    const rows = enrichVetorRowsWithDemand(payload.rows || [], byHotel);
    return {
      source: payload.source || "vetor_trade",
      checkinMonth: payload.checkinMonth || month,
      rows,
      alerts: (payload.alerts || []).length
        ? payload.alerts
        : rows
          .filter((row) => row.demand === "Alta" || Math.abs(Number(row.diffPct) || 0) >= 8)
          .map((row) => ({
            hotel: row.hotel,
            message: row.opportunity,
            suggestion: row.suggestion,
            competitors: row.competitors || []
          })),
      message: payload.message || ""
    };
  } catch (error) {
    return {
      source: "error",
      checkinMonth: month,
      rows: [],
      alerts: [],
      message: `Falha ao consultar Vetor Trade: ${error.message}`
    };
  }
}

async function buildMarketIntelligencePayload(filters = {}) {
  const selectedDate = /^\d{4}-\d{2}-\d{2}$/.test(String(filters.date || "")) ? filters.date : "";
  const requestedMonth = filters.month && (filters.month === "ytd" || /^\d{4}$/.test(filters.month) || /^\d{4}-\d{2}$/.test(filters.month))
    ? filters.month
    : "";
  const { month } = requestedMonth ? marketDateRangeForMonth(requestedMonth) : { month: "" };
  const allMarketRows = await loadAsksuiteMarketRawRows();
  const selectedMonths = normalizeMarketMonthList(filters.months || []);
  const activeMonths = selectedDate ? [selectedDate.slice(0, 7)] : (selectedMonths.length ? selectedMonths : normalizeMarketMonthList([month]));
  const asksuiteMarketRows = selectedDate
    ? loadAsksuiteMarketRowsForDateFromRaw(allMarketRows, selectedDate)
    : (activeMonths.length > 1
      ? loadAsksuiteMarketRowsForMonthsFromRaw(allMarketRows, activeMonths)
      : (activeMonths.length ? loadAsksuiteMarketRowsFromRaw(allMarketRows, activeMonths[0]) : []));
  const sourceRows = asksuiteMarketRows;
  const marketSource = asksuiteMarketRows.length ? "asksuite_report" : "empty";
  const rows = filterMarketRows(sourceRows, filters);
  const summary = summarizeMarketGroup("Total", rows);
  const googleSpend = marketSum(rows, "googleSpend");
  const metaSpend = marketSum(rows, "metaSpend");
  const googleRows = rows.filter((row) => marketComparable(row.source) === "google ads");
  const demoGoogleClicks = marketSum(googleRows, "dialogues");
  const demoGoogleConversions = marketSum(googleRows, "sales");
  const demoGoogleConversionValue = marketSum(googleRows, "revenue");
  const byState = rankedMarketGroups(rows, "state", 27);
  const byDdd = rankedMarketGroups(rows, "ddd", 30);
  const byHotel = rankedMarketGroups(rows, "hotel", 12);
  const byChannel = ensureMarketGroupRows(rankedMarketGroups(rows, "channel", 12), ["Robo"]);
  const byCampaign = rankedMarketGroups(rows, "campaign", 12);
  const byOrigin = rankedMarketGroups(rows, "origin", 12);
  const byStateDdd = [...marketGroupBy(rows, (row) => marketDddLabel(row.state, row.ddd)).entries()]
    .map(([label, groupRows]) => summarizeMarketGroup(label, groupRows))
    .sort((a, b) => b.dialogues - a.dialogues);
  const checkinMonth = /^\d{4}-\d{2}$/.test(String(filters.checkinMonth || ""))
    ? filters.checkinMonth
    : nextCheckinMonthKey();
  const competitiveness = await loadVetorTradeCompetitiveness({ checkinMonth, hotel: filters.hotel }, byHotel);

  const payload = {
    audience: "gestores-inteligencia-mercado",
    generatedAt: new Date().toISOString(),
    period: { month: activeMonths[0] || month, months: activeMonths, date: selectedDate },
    integrations: {
      asksuite: {
        configured: Boolean(asksuiteMarketRows.length),
        source: marketSource,
        rows: asksuiteMarketRows.length,
        note: asksuiteMarketRows.length
          ? "Diálogos vêm dos atendimentos; cotações e reservas usam a coluna Oportunidades; vendas e receita usam Vendas e Valor vendido."
          : "Sem relatório Asksuite carregado para este período."
      },
      vetorTrade: {
        configured: Boolean(VETOR_TRADE_API_URL),
        source: competitiveness.source,
        checkinMonth: competitiveness.checkinMonth,
        message: competitiveness.message || ""
      }
    },
    filters: {
      selected: { ...filters, date: selectedDate, months: activeMonths, checkinMonth: competitiveness.checkinMonth },
      periods: marketAvailablePeriodsFromRows(allMarketRows),
      checkinMonths: marketCheckinMonthOptions(),
      hotels: selectValues(sourceRows, "hotel"),
      states: selectValues(sourceRows, "state"),
      ddds: selectValues(sourceRows, "ddd"),
      channels: ensureSelectValues(selectValues(sourceRows, "channel"), ["Robo"]),
      campaigns: selectValues(sourceRows, "campaign"),
      origins: selectValues(sourceRows, "origin"),
      devices: selectValues(sourceRows, "device")
    },
    summary: {
      dialogues: summary.dialogues,
      reservations: summary.reservations,
      sales: summary.sales,
      revenue: summary.revenue,
      dialogueToSaleConversion: summary.conversion,
      mediaSpend: googleSpend + metaSpend,
      googleSpend,
      metaSpend,
      costPerDialogue: summary.costPerDialogue,
      costPerReservation: summary.costPerReservation,
      costPerSale: summary.costPerSale,
      roas: summary.roas
    },
    demand: {
      byState,
      byDdd,
      stateTable: byState.map((row) => ({
        state: row.label,
        dialogues: row.dialogues,
        reservations: row.reservations,
        sales: row.sales,
        revenue: row.revenue,
        conversion: row.conversion,
        ticketAverage: row.ticketAverage
      }))
    },
    conversion: {
      funnel: [
        { label: "Diálogos", value: summary.dialogues },
        { label: "Cotações", value: summary.quotes },
        { label: "Reservas", value: summary.reservations },
        { label: "Vendas", value: summary.sales }
      ],
      byHotel,
      byChannel,
      byStateDdd
    },
    media: {
      googleSpend,
      metaSpend,
      metaConnected: false,
      googleClicks: demoGoogleClicks,
      googleConversions: demoGoogleConversions,
      googleConversionValue: demoGoogleConversionValue,
      costPerClick: marketRound(marketSafeDiv(googleSpend, demoGoogleClicks), 2),
      costPerDialogue: summary.costPerDialogue,
      costPerReservation: summary.costPerReservation,
      costPerSale: summary.costPerSale,
      byCampaign,
      byKeyword: [],
      byState: byState.map((row) => ({
        state: row.label,
        spend: row.spend,
        revenue: row.revenue,
        roas: row.roas
      }))
    },
    competitiveness: {
      checkinMonth: competitiveness.checkinMonth,
      rows: competitiveness.rows,
      alerts: competitiveness.alerts,
      message: competitiveness.message || ""
    },
    opportunities: {
      formula: "Oportunidade = Diálogos × (1 - Conversão de venda)",
      byState,
      byDdd,
      byChannel,
      byHotel,
      byCampaign,
      byOrigin
    }
  };
  const emptyAdsPayload = {
    configured: false,
    source: "empty",
    campaigns: [],
    ads: [],
    keywords: [],
    geoCities: [],
    summary: { spend: 0, clicks: 0, impressions: 0, conversions: 0, conversionValue: 0 }
  };
  const selectedDateAdsPeriod = selectedDate
    ? { month: selectedDate.slice(0, 7), startDate: selectedDate, endDate: selectedDate }
    : null;
  const [googleAds, metaAds] = await Promise.all([
    selectedDateAdsPeriod
      ? loadGoogleAdsMetrics(selectedDateAdsPeriod)
      : activeMonths.length > 1
      ? loadGoogleAdsMetricsForMonths(activeMonths)
      : (activeMonths.length ? loadGoogleAdsMetrics({ month: activeMonths[0] }) : emptyAdsPayload),
    selectedDateAdsPeriod
      ? loadMetaAdsMetrics(selectedDateAdsPeriod)
      : activeMonths.length > 1
      ? loadMetaAdsMetricsForMonths(activeMonths)
      : (activeMonths.length ? loadMetaAdsMetrics({ month: activeMonths[0] }) : emptyAdsPayload)
  ]);
  const enrichedPayload = applyGoogleAdsMetricsToMarketPayload(payload, googleAds, filters, metaAds);
  enrichedPayload.opportunities = {
    ...(enrichedPayload.opportunities || {}),
    suggestions: buildInvestmentSuggestions(enrichedPayload)
  };
  return enrichedPayload;
}

function marketFiltersFromUrl(url) {
  const period = url.searchParams.get("month") || "";
  const months = normalizeMarketMonthList((url.searchParams.get("months") || "").split(","));
  const date = url.searchParams.get("date") || "";
  return {
    month: period === "ytd" || /^\d{4}$/.test(period) || /^\d{4}-\d{2}$/.test(period) ? period : undefined,
    months,
    date: /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : "",
    hotel: url.searchParams.get("hotel") || "",
    state: url.searchParams.get("state") || "",
    ddd: url.searchParams.get("ddd") || "",
    channel: url.searchParams.get("channel") || "",
    campaign: url.searchParams.get("campaign") || "",
    origin: url.searchParams.get("origin") || "",
    device: url.searchParams.get("device") || "",
    checkinMonth: /^\d{4}-\d{2}$/.test(url.searchParams.get("checkinMonth") || "")
      ? url.searchParams.get("checkinMonth")
      : ""
  };
}

function demoDataset() {
  const today = todayKey();
  const month = today.slice(0, 7);
  const sellers = ["Aline Nunes", "Amanda Melgaco", "Julia Reche", "Emanoel Cesar", "Site"];
  const records = sellers.flatMap((seller, index) => [
    {
      dateKey: today,
      monthKey: month,
      seller,
      hotel: "SUEDS PLAZA",
      channel: index === 4 ? "Booking Engine" : "Central de Reservas",
      status: "Confirmada",
      total: [7800, 9400, 6100, 3300, 5100][index],
      received: [7800, 9400, 6100, 3300, 5100][index],
      remaining: 0
    },
    {
      dateKey: `${month}-01`,
      monthKey: month,
      seller,
      hotel: "SUEDS SEGUNDO SOL",
      channel: index === 4 ? "Booking Engine" : "WhatsApp",
      status: "Confirmada",
      total: [42000, 51000, 31000, 18000, 26000][index],
      received: [42000, 51000, 31000, 18000, 26000][index],
      remaining: 0
    }
  ]);

  const goals = sellers.map((seller, index) => ({
    month,
    date: "",
    seller,
    revenueGoal: [150000, 150000, 120000, 90000, 100000][index]
  }));

  const carts = sellers.slice(0, 4).flatMap((seller, index) => [
    {
      monthKey: month,
      responsible: seller,
      status: index % 2 === 0 ? "Recuperado, comprou" : "Não recuperado",
      lossReason: index % 2 === 0 ? "" : "Desistiu de viajar",
      contacted: true
    }
  ]);

  const asksuite = sellers.slice(0, 4).map((seller, index) => ({
    dateKey: today,
    monthKey: month,
    seller,
    attendances: [249, 210, 269, 249][index],
    opportunities: [130, 90, 131, 133][index],
    sales: [15, 3, 1, 1][index],
    revenue: [59085.03, 9310.61, 4010.22, 260][index]
  }));

  return { records, goals, carts, asksuite };
}

async function loadDataset() {
  if (dataCache.payload && Date.now() < dataCache.expiresAt) {
    return dataCache.payload;
  }

  let records;
  let goals;
  let carts;
  let asksuite;
  let deskhotelAttendants;
  let otherChannelRecords;
  let juniperRows;
  let cvcRows;
  let historicalRecords;

  if (!SHEET_ID || !getServiceAccount()) {
    const demo = demoDataset();
    records = demo.records;
    goals = demo.goals;
    carts = demo.carts;
    asksuite = demo.asksuite || [];
    deskhotelAttendants = [];
    otherChannelRecords = [];
    juniperRows = [];
    cvcRows = [];
    historicalRecords = [];
  } else {
    const [baseRows, goalRows, cartRows, asksuiteRows, deskhotelRows, otherChannelRows, loadedJuniperRows, loadedCvcRows, historicalRows] = await Promise.all([
      getFirstAvailableSheetValues([SALES_RANGE, BASE_RANGE]),
      getSheetValues(METAS_RANGE),
      getSheetValues(CARTS_RANGE),
      getSheetValues(ASKSUITE_RANGE),
      getSheetValues(DESKHOTEL_ATTENDANTS_RANGE).catch((error) => {
        if (isMissingSheetError(error)) return [];
        throw error;
      }),
      getSheetValues(OTHER_CHANNELS_RANGE).catch((error) => {
        if (isMissingSheetError(error)) return [];
        throw error;
      }),
      getSheetValues(JUNIPER_RANGE).catch((error) => {
        if (isMissingSheetError(error)) return [];
        throw error;
      }),
      getSheetValues(CVC_RANGE).catch((error) => {
        if (isMissingSheetError(error)) return [];
        throw error;
      }),
      getSheetValues(HISTORICAL_CHANNELS_RANGE).catch((error) => {
        if (isMissingSheetError(error)) return [];
        throw error;
      })
    ]);
    records = rowsToObjects(baseRows).map(normalizeRecord);
    goals = rowsToObjects(goalRows, { keepAnyValue: true }).map(normalizeGoal);
    carts = rowsToObjects(cartRows, { keepAnyValue: true }).map(normalizeCartRecord);
    asksuite = dedupeAsksuiteRecords(rowsToObjects(asksuiteRows, { keepAnyValue: true }).map(normalizeAsksuiteRecord));
    deskhotelAttendants = rowsToObjects(deskhotelRows, { keepAnyValue: true })
      .map(normalizeDeskhotelAttendantRecord)
      .filter(Boolean);
    otherChannelRecords = rowsToObjects(otherChannelRows).map(normalizeRecord);
    juniperRows = loadedJuniperRows;
    cvcRows = loadedCvcRows;
    historicalRecords = rowsToObjects(historicalRows).map(normalizeRecord);
  }

  const routed = require("./lib/sales-routing").dashboardSources(records, otherChannelRecords);
  const payload = { ...routed, goals, carts, asksuite, deskhotelAttendants, juniperRows, cvcRows, historicalRecords, loadedAt: new Date().toISOString() };
  dataCache = { payload, expiresAt: Date.now() + CACHE_TTL_MS };
  return payload;
}

async function loadBiReportsDataset() {
  if (biReportsDataCache.payload && Date.now() < biReportsDataCache.expiresAt) {
    return biReportsDataCache.payload;
  }

  if (!SHEET_ID || !getServiceAccount()) {
    const demo = demoDataset();
    const payload = { records: demo.records, otherChannelRecords: [], historicalRecords: [] };
    biReportsDataCache = { payload, expiresAt: Date.now() + CACHE_TTL_MS };
    return payload;
  }

  // The BI only needs sales fields through column S. Loading the unrelated
  // goals, carts and Asksuite tabs made annual requests exceed the function's
  // memory limit. Parse the two smaller current tabs first, then release their
  // raw rows before reading the larger historical tab.
  let [salesRows, channelRows] = await Promise.all([
    getFirstAvailableSheetValues([BI_SALES_RANGE, BASE_RANGE]),
    getSheetValues(BI_OTHER_CHANNELS_RANGE).catch((error) => {
      if (isMissingSheetError(error)) return [];
      throw error;
    })
  ]);
  const sellerRecords = rowsToObjects(salesRows).map(normalizeRecord);
  const channelRecords = rowsToObjects(channelRows).map(normalizeRecord);
  salesRows = null;
  channelRows = null;
  const routed = require("./lib/sales-routing").dashboardSources(sellerRecords, channelRecords);

  const [historicalRows, goalRows] = await Promise.all([
    getSheetValues(BI_HISTORICAL_CHANNELS_RANGE).catch((error) => {
      if (isMissingSheetError(error)) return [];
      throw error;
    }),
    getSheetValues(METAS_RANGE).catch((error) => {
      if (isMissingSheetError(error)) return [];
      throw error;
    })
  ]);
  const historicalRecords = rowsToObjects(historicalRows).map(normalizeRecord);
  const goals = rowsToObjects(goalRows, { keepAnyValue: true }).map(normalizeGoal);
  const payload = { ...routed, historicalRecords, goals };
  biReportsDataCache = { payload, expiresAt: Date.now() + CACHE_TTL_MS };
  return payload;
}

async function loadDeskhotelSiteRecords(operationalDataset) {
  let dataset = operationalDataset ? await operationalDataset : null;
  if (!dataset && dataCache.payload && Date.now() < dataCache.expiresAt) dataset = dataCache.payload;
  if (!dataset) {
    const [sellerRows, channelRows] = await Promise.all([
      getFirstAvailableSheetValues([BI_SALES_RANGE, BASE_RANGE]),
      getSheetValues(BI_OTHER_CHANNELS_RANGE).catch((error) => {
        if (isMissingSheetError(error)) return [];
        throw error;
      })
    ]);
    dataset = require("./lib/sales-routing").dashboardSources(
      rowsToObjects(sellerRows).map(normalizeRecord), rowsToObjects(channelRows).map(normalizeRecord)
    );
  }
  const historicalChannels = (dataset.otherChannelRecords || []).filter(r => r.monthKey < require("./lib/sales-routing").CUTOVER);
  return [...(dataset.records || []), ...historicalChannels].filter((record) => !isEventTicket(record));
}

async function loadBiKpiReportsDataset(operationalDataset) {
  if (biKpiReportsDataCache.payload && Date.now() < biKpiReportsDataCache.expiresAt) {
    return biKpiReportsDataCache.payload;
  }

  if (biKpiReportsLoadingPromise) return biKpiReportsLoadingPromise;

  biKpiReportsLoadingPromise = (async () => {
    if (!SHEET_ID || !getServiceAccount()) {
      const payload = {
        records: [],
        maintenanceBlocks: [],
        otherChannelRecords: [],
        historicalRecords: [],
        historicalMaintenanceBlocks: [],
        goals: [],
        loadedAt: new Date().toISOString(),
        audience: "bi-relatorios-kpi",
        comparisonCoverage: "Comparativo baseado exclusivamente nas abas base kpi 2025 e base kpi 2026 do KPI Full. Venda calculada por Diária × RN."
      };
      biKpiReportsDataCache = { payload, expiresAt: Date.now() + BI_KPI_CACHE_TTL_MS };
      return payload;
    }

    // Only the KPI fields used by the reports are fetched as compact groups
    // in one request instead of downloading both complete 24-column tabs.
    const compactColumns = ["A:D", "F:H", "K:N", "P:P", "X:X"];
    const sheetPrefix = (range) => {
      const separator = String(range).lastIndexOf("!");
      return separator >= 0 ? String(range).slice(0, separator) : String(range);
    };
    const currentSheet = sheetPrefix(BI_KPI_2026_RANGE);
    const historicalSheet = sheetPrefix(BI_KPI_2025_RANGE);
    const [values, goalRows, capturedAt, deskhotelRecords] = await Promise.all([
      getSheetValueRanges([
        ...compactColumns.map((columns) => `${currentSheet}!${columns}`),
        `${currentSheet}!Y:Y`,
        ...compactColumns.map((columns) => `${historicalSheet}!${columns}`)
      ]),
      getSheetValues(METAS_RANGE).catch((error) => {
        if (isMissingSheetError(error)) return [];
        throw error;
      }),
      loadKpiCapturedAt().catch((error) => {
        console.error("[bi-kpi-captured-at]", error.message || error);
        return "";
      }),
      loadDeskhotelSiteRecords(operationalDataset)
    ]);
    const currentKpiObjects = kpiObjectsFromColumnRanges(values.slice(0, compactColumns.length + 1));
    const historicalKpiObjects = kpiObjectsFromColumnRanges(values.slice(compactColumns.length + 1));
    const kpiRecords = normalizeKpiReportObjects(currentKpiObjects, 2026);
    const historicalRecords = normalizeKpiReportObjects(historicalKpiObjects, 2025);
    const payload = {
      records: require("./lib/sales-routing").mergeDeskhotelSiteSales(kpiRecords, deskhotelRecords),
      maintenanceBlocks: normalizeKpiMaintenanceObjects(currentKpiObjects, 2026),
      kpiLatestSaleDate: kpiLatestSaleDate(currentKpiObjects),
      otherChannelRecords: [],
      historicalRecords: require("./lib/sales-routing").mergeDeskhotelSiteSales(historicalRecords, deskhotelRecords.filter(r => r.monthKey.startsWith("2025-"))),
      historicalMaintenanceBlocks: normalizeKpiMaintenanceObjects(historicalKpiObjects, 2025),
      goals: rowsToObjects(goalRows, { keepAnyValue: true }).map(normalizeGoal),
      kpiCapturedAt: capturedAt,
      loadedAt: new Date().toISOString(),
      audience: "bi-relatorios-kpi",
      comparisonCoverage: "Base KPI Full 2025 e 2026, com vendas SITE do DeskHotel desde setembro de 2026. Reservas presentes nas duas fontes são contadas uma vez, com o valor do KPI Full."
    };
    biKpiReportsDataCache = { payload, expiresAt: Date.now() + BI_KPI_CACHE_TTL_MS };
    return payload;
  })();

  try {
    return await biKpiReportsLoadingPromise;
  } finally {
    biKpiReportsLoadingPromise = null;
  }
}

async function loadTicketMetrics(period) {
  if (!SHEET_ID || !getServiceAccount()) {
    return buildMetrics(demoDataset().records, [], period);
  }
  // DeskHotel stores the event product in U, including affiliate sales.
  // Read only the two sales tabs, with the same contact fields as the export.
  const ticketRange = (range) => `${range.split("!")[0]}!A:Y`;
  const [sellerRows, channelRows] = await Promise.all([
    getFirstAvailableSheetValues([ticketRange(SALES_RANGE), ticketRange(BASE_RANGE)]),
    getSheetValues(ticketRange(OTHER_CHANNELS_RANGE)).catch((error) => {
      if (isMissingSheetError(error)) return [];
      throw error;
    })
  ]);
  const { records } = require("./lib/sales-routing").dashboardSources(
    rowsToObjects(sellerRows).map(normalizeRecord),
    rowsToObjects(channelRows).map(normalizeRecord)
  );
  return buildMetrics(records, [], period);
}

async function loadMetrics(period) {
  const operationalDataset = loadDataset();
  const [dataset, analytics, asksuiteMarketRows, kpiDataset] = await Promise.all([
    operationalDataset,
    loadAnalyticsMetrics(period),
    loadAsksuiteMarketRawRows(),
    loadBiKpiReportsDataset(operationalDataset)
  ]);
  const metrics = buildMetrics(dataset.records, dataset.goals, period);
  const today = period.date || todayKey();
  const requestedMonth = period.month || today.slice(0, 7);
  const isYearToDate = requestedMonth === "ytd";
  const month = isYearToDate ? today.slice(0, 7) : requestedMonth;
  const ytdStart = `${today.slice(0, 4)}-01-01`;
  const selectedDay = period.day || "";
  const selectedHotel = period.hotel || "";
  const selectedChannel = comparableKey(period.channel);
  const siteChannelSelected = !selectedChannel
    || selectedChannel === comparableKey("SITE")
    || selectedChannel === comparableKey("SITE SUEDS");
  const kpiSiteRows = (kpiDataset.records || []).filter((record) => (
    siteChannelSelected && record.kpiSiteSale === true
    && isCountedSaleStatus(record)
    && (isYearToDate
      ? record.dateKey >= ytdStart && record.dateKey <= today
      : record.monthKey === month)
    && (!selectedDay || record.dateKey === selectedDay)
    && (!selectedHotel || comparableKey(record.hotel) === comparableKey(normalizeHotelName(selectedHotel)))
  ));
  const siteValue = siteChannelSelected
    ? sum(kpiSiteRows, (record) => record.total)
    : 0;
  const siteMtdRevenue = siteChannelSelected
    ? sum(kpiSiteRows.filter((record) => record.dateKey <= (selectedDay || today)), (record) => record.total)
    : 0;
  const directSiteMetrics = metrics.channels.find((channel) => (
    comparableKey(channel.label) === comparableKey("SITE")
  )) || { value: 0, reservations: 0 };
  const kpiSiteByHotel = groupBy(kpiSiteRows, (record) => normalizeHotelName(record.hotel));
  metrics.channels = metrics.channels.map((channel) => (
    comparableKey(channel.label) === comparableKey("SITE")
      ? {
        ...channel,
        value: siteValue,
        reservations: siteChannelSelected ? kpiSiteRows.length : 0,
        monthlyGoalPct: pct(siteValue, channel.monthlyGoal),
        projectionPct: pct(
          siteMtdRevenue,
          Number(channel.monthlyGoal || 0) * Number(metrics.period?.goalProgressPct || 0) / 100
        )
      }
      : channel
  ));
  // The hotel table keeps Team and Robo rows from the operational dataset,
  // while its Site share uses the same consolidated KPI Full source as the
  // top direct-sales card and the SITE channel row.
  metrics.hotels = (metrics.hotels || []).map((hotel) => {
    const siteRows = kpiSiteByHotel.get(normalizeHotelName(hotel.label)) || [];
    const kpiSiteValue = siteChannelSelected ? sum(siteRows, (record) => record.total) : 0;
    const kpiSiteMtdValue = siteChannelSelected
      ? sum(siteRows.filter((record) => record.dateKey <= (selectedDay || today)), (record) => record.total)
      : 0;
    const value = Number(hotel.value || 0) - Number(hotel.siteValue || 0) + kpiSiteValue;
    const reservations = Math.max(0, Number(hotel.reservations || 0) - Number(hotel.siteReservations || 0) + (siteChannelSelected ? siteRows.length : 0));
    const mtdValue = Number(hotel.mtdValue || 0) - Number(hotel.siteMtdValue || 0) + kpiSiteMtdValue;
    const monthlyGoal = Number(hotel.monthlyGoal || 0);
    return {
      ...hotel,
      value,
      reservations,
      mtdValue,
      monthlyGoalPct: pct(value, monthlyGoal),
      projectionPct: pct(mtdValue, monthlyGoal * Number(metrics.period?.goalProgressPct || 0) / 100)
    };
  });
  // Keep the manager total aligned with the Site card: operational Site rows
  // are replaced by the consolidated KPI Full Site revenue for the same scope.
  // Team and Robo sales continue to come from their operational sources.
  if (metrics.managerSummary) {
    const reservationsMonth = Math.max(0,
      Number(metrics.managerSummary.reservationsMonth || 0) - Number(directSiteMetrics.reservations || 0) + kpiSiteRows.length
    );
    const salesMonth = Number(metrics.managerSummary.salesMonth || 0) - Number(directSiteMetrics.value || 0) + siteValue;
    metrics.managerSummary = {
      ...metrics.managerSummary,
      salesMonth,
      reservationsMonth,
      ticketAverageMonth: reservationsMonth ? salesMonth / reservationsMonth : 0
    };
  }
  const siteSellerIndex = metrics.sellers.findIndex((seller) => comparableKey(seller.name) === comparableKey("Site"));
  const existingSiteSeller = siteSellerIndex >= 0 ? metrics.sellers[siteSellerIndex] : null;
  const siteMonthlyGoal = Number(existingSiteSeller?.monthlyGoal || metrics.channels.find((channel) => (
    comparableKey(channel.label) === comparableKey("SITE")
  ))?.monthlyGoal || 0);
  if (existingSiteSeller || siteValue || siteMonthlyGoal) {
    const goalDate = selectedDay || today;
    const workdaysInMonth = isYearToDate ? businessDaysElapsed(month, goalDate) : businessDaysInMonth(month);
    const workdaysElapsed = isYearToDate ? workdaysInMonth : businessDaysElapsed(month, goalDate);
    const siteSalesToday = sum(kpiSiteRows.filter((record) => record.dateKey === (selectedDay || today)), (record) => record.total);
    const siteReservationsToday = kpiSiteRows.filter((record) => record.dateKey === (selectedDay || today)).length;
    const salesBeforeGoalDate = sum(kpiSiteRows.filter((record) => record.dateKey && record.dateKey < goalDate), (record) => record.total);
    const baseDailyGoal = siteMonthlyGoal ? siteMonthlyGoal / workdaysInMonth : 0;
    const mtdGoal = baseDailyGoal * workdaysElapsed;
    const siteSeller = {
      ...(existingSiteSeller || {}),
      name: "Site",
      salesToday: siteSalesToday,
      salesMtd: siteMtdRevenue,
      salesMonth: siteValue,
      reservationsToday: siteReservationsToday,
      reservationsMtd: kpiSiteRows.filter((record) => record.dateKey <= goalDate).length,
      reservationsMonth: kpiSiteRows.length,
      ticketQuantity: 0,
      ticketSales: 0,
      dailyGoal: isYearToDate ? baseDailyGoal : Math.max(0, siteMonthlyGoal - salesBeforeGoalDate) / businessDaysRemaining(month, goalDate),
      mtdGoal,
      monthlyGoal: siteMonthlyGoal,
      dailyGoalPct: pct(siteSalesToday, isYearToDate ? baseDailyGoal : Math.max(0, siteMonthlyGoal - salesBeforeGoalDate) / businessDaysRemaining(month, goalDate)),
      mtdGoalPct: pct(siteMtdRevenue, mtdGoal),
      monthlyGoalPct: pct(siteValue, siteMonthlyGoal)
    };
    if (siteSellerIndex >= 0) metrics.sellers[siteSellerIndex] = siteSeller;
    else metrics.sellers.push(siteSeller);
  }
  metrics.advancePurchase = buildAdvancePurchaseByChannel(
    dataset.records || [],
    dataset.otherChannelRecords || [],
    period
  );
  const kpiChannelRecords = (kpiDataset.records || []).map((record) => ({
    ...record,
    rawChannel: record.kpiSiteSale === true
      ? "SITE SUEDS"
      : comparableKey(record.channel) === comparableKey("Reserva Direta")
        ? "CENTRAL DE RESERVAS"
        : record.channel
  }));
  metrics.otherChannels = buildOtherChannelsMetrics(kpiChannelRecords, period);
  metrics.sellers = mergeRobotSeller(metrics.sellers, buildRobotSellerFromAsksuiteMarketRows(asksuiteMarketRows, period), period);
  metrics.cartRecovery = buildCartRecoveryMetrics(dataset.carts || [], period);
  const selectedMonth = period.month || (period.date || todayKey()).slice(0, 7);
  metrics.asksuite = selectedMonth >= ROBOT_SALES_CUTOVER_MONTH
    ? buildDeskhotelAttendantMetrics(dataset.deskhotelAttendants || [], period)
    : buildAsksuiteMetrics(dataset.asksuite || [], period);
  metrics.analytics = analytics;
  return metrics;
}

const rankingClosure = require("./lib/seller-ranking-closure.cjs");
async function loadRankingMetrics(period) {
  if (rankingClosure.eligible(period, todayKey().slice(0, 7))) period = rankingClosure.canonicalPeriod(period);
  const eligible = rankingClosure.eligible(period, todayKey().slice(0, 7));
  if (eligible && !SUPABASE_SERVICE_ROLE_KEY) throw new Error("O armazenamento dos rankings não está configurado. Configure a credencial do servidor antes de consultar ou congelar meses encerrados.");
  if (eligible) {
    const closed = await rankingClosure.read(supabaseSnapshotRequest, period.month);
    if (closed) return { ...closed.metrics, frozenWorkbook: closed.workbook, rankingClosure: { frozen: true, closedAt: closed.closedAt, closedBy: closed.closedBy } };
  }
  const metrics = await loadMetrics(period);
  metrics.rankingClosure = { frozen: false, eligible, digest: eligible ? rankingClosure.digest(metrics) : null };
  return metrics;
}

function periodFromUrl(url) {
  const date = url.searchParams.get("date") || "";
  const month = url.searchParams.get("month") || "";
  const weekday = url.searchParams.get("weekday") || "";
  const hotel = url.searchParams.get("hotel") || "";
  const channel = url.searchParams.get("channel") || "";
  const day = url.searchParams.get("day") || "";
  return {
    date: /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : undefined,
    month: month === "ytd" || /^\d{4}-\d{2}$/.test(month) ? month : undefined,
    weekday: ["tuesday", "friday"].includes(weekday) ? weekday : "",
    day: /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : "",
    hotel,
    channel
  };
}

function serveStatic(req, res) {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const aliases = {
    "/operacional-plaza.js": "/public/operacional-plaza.js",
    "/operacional-plaza.css": "/public/operacional-plaza.css",
    "/comunicados": "/comunicados.html",
    "/comunicados/admin": "/comunicados-admin.html",
    "/mesas-vip-reveillon": "/mesas-vip-reveillon.html",
    "/Treinamentos": "/treinamentos.html",
    "/treinamentos": "/treinamentos.html",
    "/Treinamentos/KPIFull": "/treinamentos-kpifull.html",
    "/treinamentos/kpifull": "/treinamentos-kpifull.html",
    "/Treinamentos/Admin": "/treinamentos-admin.html",
    "/treinamentos/admin": "/treinamentos-admin.html"
  };
  const isHotelDashboard = url.pathname === "/dashboard-operacional-plaza.html" ||
    /^\/operacional\/(plaza|cabralia|segundo-sol|premium|trancoso|casas-arraial)$/.test(url.pathname);
  const requested = isHotelDashboard
    ? "/public/dashboard-operacional-plaza.html"
    : aliases[url.pathname] || (url.pathname === "/" ? "/dashboard-tv.html" : url.pathname);
  const safePath = path.normalize(requested).replace(/^(\.\.[/\\])+/, "");
  const relativePath = safePath.replace(/^[/\\]+/, "");
  const candidates = [
    path.join(__dirname, relativePath),
    path.join(__dirname, "public", relativePath)
  ];

  function readCandidate(index = 0) {
    const filePath = candidates[index];
    if (!filePath || !filePath.startsWith(__dirname)) return notFound(res);

    fs.readFile(filePath, (error, content) => {
      if (error) return readCandidate(index + 1);
      const ext = path.extname(filePath);
      res.writeHead(200, { "content-type": MIME_TYPES[ext] || "application/octet-stream" });
      res.end(content);
    });
  }

  readCandidate();
}

async function handleRequest(req, res) {
  if (new URL(req.url, "http://localhost").pathname === "/api/portal/observatorio") return require("./api/portal/observatorio")(req, res);
  const url = new URL(req.url, `http://${req.headers.host}`);

  try {
    if (url.pathname === "/api/health") {
      return json(res, 200, {
        ok: true,
        googleConfigured: Boolean(SHEET_ID && getServiceAccount()),
        analyticsConfigured: Boolean((GA4_SITE_PROPERTY_ID || GA4_OMNIBEES_PROPERTY_ID) && getServiceAccount()),
        analyticsSiteConfigured: Boolean(GA4_SITE_PROPERTY_ID && getServiceAccount()),
        analyticsOmnibeesConfigured: Boolean(GA4_OMNIBEES_PROPERTY_ID && getServiceAccount()),
        googleAdsConfigured: googleAdsConfigured(),
        metaAdsConfigured: metaAdsConfigured(),
        metaInstagramConfigured: metaInstagramConfigured(),
        operationalConfigured: Boolean((OPERATIONAL_SHEET_ID || SHEET_ID) && getServiceAccount()),
        supabaseConfigured: Boolean(SUPABASE_URL && SUPABASE_SERVICE_ROLE_KEY),
        gestoresProtected: Boolean(GESTORES_ACCESS_TOKEN),
        cacheTtlSeconds: CACHE_TTL_MS / 1000
      });
    }

    if (url.pathname === "/api/debug/metas") {
      const remote = req.socket.remoteAddress || "";
      if (!remote.includes("127.0.0.1") && !remote.includes("::1")) return notFound(res);
      const rows = await getSheetValues(METAS_RANGE);
      return json(res, 200, { range: METAS_RANGE, rowCount: rows.length, rows: rows.slice(0, 20) });
    }

    if (url.pathname === "/api/portal/overdue-payments") {
      const profile = req.portalProfile;
      if (!profile?.roles?.includes("vendedor")) return forbidden(res);
      const seller = portalSellerAccessProfile(profile);
      if (!SELLER_ACCESS_USERS[seller.username]) return forbidden(res);
      const { overduePaymentsForSeller } = require("./lib/seller-overdue-payments");
      const dataset = await loadDataset();
      const payments = overduePaymentsForSeller(dataset.records, seller.displayName, todayKey());
      return json(res, 200, { ok: true, count: payments.length, payments });
    }

    if (url.pathname === "/api/debug/range") {
      const remote = req.socket.remoteAddress || "";
      if (!remote.includes("127.0.0.1") && !remote.includes("::1")) return notFound(res);
      const range = url.searchParams.get("range");
      if (!range) return json(res, 400, { error: "missing_range" });
      const rows = await getSheetValues(range);
      return json(res, 200, { range, rowCount: rows.length, rows });
    }

    if (url.pathname === "/api/tv-messages") {
      if (req.method === "GET") {
        const includeExpired = url.searchParams.get("includeExpired") === "1" && hasManagerAccess(req, url);
        return json(res, 200, { ok: true, messages: await readTvMessages(includeExpired) });
      }

      if (req.method === "POST") {
        if (!hasManagerAccess(req, url)) return forbidden(res);
        try {
          const body = await readJsonBody(req);
          return json(res, 200, { ok: true, messages: await appendTvMessage(body.message, body.expiresAt) });
        } catch (error) {
          return json(res, 500, { ok: false, error: "tv_message_failed", message: tvMessageErrorMessage(error) });
        }
      }

      return json(res, 405, { ok: false, error: "method_not_allowed" });
    }

    if (url.pathname === "/api/dashboard/gestores") {
      if (!hasManagerAccess(req, url)) return forbidden(res);
      if (url.searchParams.get("authOnly") === "1") return json(res, 200, { ok: true });
      if (["tickets-summary", "export-tickets"].includes(url.searchParams.get("action"))) {
        if (req.method !== "GET") return json(res, 405, { ok: false, error: "method_not_allowed" });
        const date = todayKey();
        const tickets = await loadTicketMetrics({ date, month: date.slice(0, 7), ticketScope: "all" });
        if (url.searchParams.get("action") === "tickets-summary") {
          return json(res, 200, require("./lib/ticket-sales-summary.cjs").buildTicketSalesSummary(tickets));
        }
        const workbook = await buildTicketWorkbook(tickets);
        res.writeHead(200, {
          "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "content-disposition": `attachment; filename="relatorio-ingressos-acumulado-ate-${date}.xlsx"`,
          "cache-control": "no-store"
        });
        return res.end(workbook);
      }
      const metrics = await loadMetrics(periodFromUrl(url));
      return json(res, 200, buildManagerPayload(metrics));
    }

    if (url.pathname === "/api/dashboard/bi-relatorios") {
      if (!biReportsAccess(req, url)) return forbidden(res);
      if (req.method !== "GET") return json(res, 405, { ok: false, error: "method_not_allowed" });
      const dataset = await loadBiReportsDataset();
      return json(res, 200, buildBiReportsPayload(dataset, {
        start: url.searchParams.get("start") || "",
        end: url.searchParams.get("end") || "",
        hotel: url.searchParams.get("hotel") || "",
        channels: url.searchParams.getAll("channel"),
        checkinMonth: url.searchParams.get("checkinMonth") || ""
      }));
    }

    if (url.pathname === "/api/portal/integration-status-upload") return require("./api/portal/integration-status-upload")(req, res);
    if (url.pathname === "/api/portal/integration-status") return require("./api/portal/integration-status")(req, res);

    if (url.pathname === "/api/dashboard/bi-relatorios-kpi") {
      if (!biReportsAccess(req, url, "bi_relatorios_kpi")) return forbidden(res);
      if (req.method !== "GET") return json(res, 405, { ok: false, error: "method_not_allowed" });
      const query = {
        start: url.searchParams.get("start") || "",
        end: url.searchParams.get("end") || "",
        hotel: url.searchParams.get("hotel") || "",
        channels: url.searchParams.getAll("channel"),
        checkinMonth: url.searchParams.get("checkinMonth") || ""
      };
      query.dateBasis = url.searchParams.get("dateBasis") || "sale";
      if (!["sale", "stay"].includes(query.dateBasis)) return json(res, 400, { error: "Tipo de extração inválido." });
      if (query.dateBasis === "stay") {
        query.stayStart = url.searchParams.get("stayStart") || "";
        query.stayEnd = url.searchParams.get("stayEnd") || "";
        try { biKpiStayPeriod(query); } catch (error) { return json(res, 400, { error: error.message }); }
        if (url.searchParams.get("format") !== "xlsx") return json(res, 400, { error: "A extração por hospedagem está disponível em Excel." });
      }
      if (url.searchParams.get("format") === "xlsx") {
        const period = query.dateBasis === "stay" ? biKpiStayPeriod(query) : biReportsDateRange(query, biReportsDefaultKpiPeriod());
        const ranges = [];
        if (query.dateBasis !== "stay" && period.start < "2026-01-01") ranges.push({ range: BI_KPI_2025_RANGE, year: 2025 });
        if (query.dateBasis === "stay" || period.end >= "2026-01-01") ranges.push({ range: BI_KPI_2026_RANGE.replace(/:X(\d*)$/i, ":Y$1"), year: 2026 });
        const sources = await Promise.all(ranges.map(async ({ range, year }) => ({ year, rows: await getSheetValues(range) })));
        const workbook = await buildBiKpiSourceWorkbook(sources[0]?.rows || [], query, sources);
        res.writeHead(200, {
          "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "content-disposition": `attachment; filename="${query.dateBasis === "stay" ? "reservas-hospedagem" : "base-kpi"}-${period.start}-a-${period.end}.xlsx"`,
          "cache-control": "no-store"
        });
        return res.end(workbook);
      }
      if (["pdf", "pptx"].includes(url.searchParams.get("format"))) {
        const { closedMonthPeriod, buildExecutivePdf, buildExecutivePptx } = require("./lib/bi-kpi-executive.cjs");
        let period;
        try { period = closedMonthPeriod(url.searchParams.get("month")); }
        catch (error) { return json(res, 400, { error: error.message }); }
        const dataset = await loadBiKpiReportsDataset();
        const payload = buildCachedBiKpiReportsPayload(dataset, { ...period, hotel: query.hotel, channels: [], checkinMonth: "" });
        const format = url.searchParams.get("format");
        const file = await (format === "pptx" ? buildExecutivePptx(payload) : buildExecutivePdf(payload));
        res.writeHead(200, {
          "content-type": format === "pptx" ? "application/vnd.openxmlformats-officedocument.presentationml.presentation" : "application/pdf",
          "content-disposition": `attachment; filename="executivo-kpi-${period.start.slice(0, 7)}.${format}"`,
          "cache-control": "no-store"
        });
        return res.end(file);
      }
      const dataset = await loadBiKpiReportsDataset();
      return json(res, 200, buildCachedBiKpiReportsPayload(dataset, query));
    }

    if (url.pathname === "/api/dashboard/mapa-ocupacao") {
      if (!biReportsAccess(req, url, "mapa_ocupacao")) return forbidden(res);
      if (req.method !== "GET") return json(res, 405, { ok: false, error: "method_not_allowed" });
      const query = {
        start: url.searchParams.get("start") || "",
        end: url.searchParams.get("end") || "",
        hotel: url.searchParams.get("hotel") || ""
      };
      const rows = await getSheetValues(KPI_OCCUPANCY_RANGE).catch((error) => {
        if (isMissingSheetError(error)) return [];
        throw error;
      });
      return json(res, 200, await require('./lib/channel-availability').withChannels(buildKpiOccupancyMap(rows, query)));
    }

    if (url.pathname === "/api/portal/availability-alerts") {
      if (!biReportsAccess(req, url, "alertas_disponibilidade")) return forbidden(res);
      if (req.method !== "GET") return json(res, 405, { ok: false, error: "method_not_allowed" });
      const rows = await getSheetValues(KPI_OCCUPANCY_RANGE).catch((error) => {
        if (isMissingSheetError(error)) return [];
        throw error;
      });
      const today = todayKey();
      if (!buildKpiOccupancyMap(rows, { start: today, end: today }).occupancy.every((hotel) => hotel.days[0]?.available != null)) {
        return json(res, 503, { message: "Ocupação diária do KPI ainda não capturada para todos os hotéis." });
      }
      return json(res, 200, availabilityAlertsPayload(rows));
    }

    if (url.pathname === "/api/dashboard/vendedores") {
      if (req.method === "POST" && url.searchParams.get("action") === "login") {
        const body = await readJsonBody(req);
        const profile = authenticateSellerUser(body.username, body.password);
        if (!profile) return forbidden(res);
        return json(res, 200, {
          ok: true,
          token: signSellerSession(profile, body.remember === true),
          profile
        });
      }
      if (req.method === "POST" && url.searchParams.get("action") === "manager-login") {
        const body = await readJsonBody(req);
        if (!GESTORES_ACCESS_TOKEN || !safeEqualText(body.password, GESTORES_ACCESS_TOKEN)) {
          return forbidden(res);
        }
        const profile = { role: "manager", username: "gestor", displayName: "Gestor" };
        return json(res, 200, {
          ok: true,
          token: signSellerSession(profile, body.remember === true),
          profile
        });
      }

      const access = sellerAccessProfile(req, url);
      if (!access) return forbidden(res);
      if (url.searchParams.get("authOnly") === "1") {
        return json(res, 200, { ok: true, profile: access });
      }
      if (url.searchParams.get("action") === "freeze") {
        if (!isSalesLeadershipAccess(access)) return forbidden(res);
        if (req.method !== "POST") return json(res, 405, { error: "method_not_allowed" });
        const period = rankingClosure.canonicalPeriod(periodFromUrl(url));
        if (!rankingClosure.eligible(period, todayKey().slice(0, 7))) return json(res, 400, { message: "Selecione um mês encerrado, sem filtros." });
        const existing = await rankingClosure.read(supabaseSnapshotRequest, period.month);
        if (existing) return json(res, 409, { message: "Este ranking já está congelado." });
        const body = await readJsonBody(req);
        // Re-read the sales source rather than approving a cached preview.
        dataCache.expiresAt = 0;
        const metrics = await loadMetrics(period);
        metrics.frozenCommissions = Object.fromEntries(buildSellersPayload(metrics, { role: "manager" }).sellers.map(seller => [seller.name, seller.commission]));
        try {
          const closed = await rankingClosure.save(supabaseSnapshotRequest, metrics, access.displayName || "Gestor", body.digest, await buildSalesCommissionWorkbook(metrics));
          return json(res, 200, { ok: true, closedAt: closed.closedAt });
        } catch (error) { return json(res, 409, { message: error.message }); }
      }
      if (req.method !== "GET") return json(res, 405, { ok: false, error: "method_not_allowed" });
      if (["export", "export-tickets"].includes(url.searchParams.get("action"))) {
        const ticketsOnly = url.searchParams.get("action") === "export-tickets";
        if (!isSalesLeadershipAccess(access) && !(ticketsOnly && access.role === "vip_export")) return forbidden(res);
        const period = periodFromUrl(url);
        let metrics;
        if (ticketsOnly) {
          metrics = await loadTicketMetrics({
            ...period,
            ticketScope: url.searchParams.get("ticketScope") === "all" ? "all" : "month"
          });
        } else {
          metrics = await loadRankingMetrics(period);
        }
        const workbook = await (ticketsOnly ? buildTicketWorkbook(metrics) : buildSalesCommissionWorkbook(metrics));
        res.writeHead(200, {
          "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "content-disposition": `attachment; filename="${ticketsOnly ? `relatorio-ingressos-${metrics.period.ticketScope === "all" ? `acumulado-ate-${metrics.period.today}` : metrics.period.month}.xlsx` : salesReportFileName(metrics.period)}"`,
          "cache-control": "no-store"
        });
        return res.end(workbook);
      }
      const metrics = await loadRankingMetrics(periodFromUrl(url));
      return json(res, 200, buildSellersPayload(metrics, access));
    }

    if (url.pathname === "/api/dashboard/tv") {
      const metrics = await loadMetrics(periodFromUrl(url));
      return json(res, 200, buildTvPayload(metrics));
    }

    if (url.pathname === "/api/operacional/tv") {
      if (req.method === "POST" && url.searchParams.get("action") === "login") {
        const body = await readJsonBody(req);
        const profile = authenticateOperationalUser(body.username, body.password);
        if (!profile) return forbidden(res);
        return json(res, 200, {
          ok: true,
          token: signOperationalSession(profile),
          profile
        });
      }

      const reviewUpdate = req.method === "PATCH" && url.searchParams.get("view") === "opinion-review";
      const reviewer = operationalAccessProfile(req, url, true);
      const access = reviewer || (!reviewUpdate && operationalAccessProfile(req, url));
      if (!access) return forbidden(res);
      if (url.searchParams.get("authOnly") === "1") {
        return json(res, 200, { ok: true, profile: access });
      }

      const restrictedToHotel = access.role === "plaza" || access.role === "leader";
      const allowedHotels = access.hotels || [access.hotel].filter(Boolean);
      const portalProfile = req.portalProfile;
      const canReview = portalProfile?.canReviewOpinions === true && (
        access.role === "leader" || portalProfile.roles?.includes("admin_geral") ||
        portalProfile.environments?.includes("opinarios_rede")
      );
      if (req.method === "GET" && url.searchParams.get("view") === "opinion-image") {
        const requestedHotel = url.searchParams.get("hotel");
        if (requestedHotel && (!Object.hasOwn(OPERATIONAL_HOTELS_BY_SLUG, requestedHotel) ||
          (restrictedToHotel && !allowedHotels.includes(requestedHotel)))) return forbidden(res);
        try {
          return await sendOperationalOpinionImage(
            res,
            url.searchParams.get("id"),
            requestedHotel || (restrictedToHotel ? access.hotel : ""),
            canReview
          );
        } catch (error) {
          return json(res, Number(error.statusCode || 500), {
            ok: false,
            error: "operational_opinion_image_failed",
            message: error.message
          });
        }
      }
      if (reviewUpdate) {
        if (!canReview) {
          return json(res, 403, { ok: false, message: "Seu acesso não inclui a revisão de opiniários." });
        }
        const hotel = url.searchParams.get("hotel");
        if (!hotel || !Object.hasOwn(OPERATIONAL_HOTELS_BY_SLUG, hotel) ||
          (restrictedToHotel && !allowedHotels.includes(hotel))) return forbidden(res);
        try {
          const actor = String(access.displayName || access.username).trim();
          await completeOperationalOpinionReview(await readJsonBody(req), hotel, actor);
          return json(res, 200, { ok: true, simulated: process.env.VERCEL_ENV === "preview" });
        } catch (error) {
          return json(res, Number(error.statusCode || 500), {
            ok: false,
            message: error.statusCode ? error.message : "Não foi possível salvar a revisão."
          });
        }
      }
      if (req.method === "PATCH") {
        try {
          const body = await readJsonBody(req);
          if (restrictedToHotel && !allowedHotels.includes(normalizeAccessUsername(body.hotel))) {
            return forbidden(res);
          }
          body.actor = String(access.displayName || access.username || body.actor || "").trim();
          return json(res, 200, {
            ok: true,
            incident: await updateOperationalIncidentStatus(body)
          });
        } catch (error) {
          const status = /invalida|invalido|nao encontrada|obrigatorio/i.test(error.message) ? 400 : 500;
          return json(res, status, {
            ok: false,
            error: "operational_incident_update_failed",
            message: error.message
          });
        }
      }
      if (req.method !== "GET") return json(res, 405, { ok: false, error: "method_not_allowed" });
      if (url.searchParams.get("view") === "hotel") {
        if (restrictedToHotel && !allowedHotels.includes(normalizeAccessUsername(url.searchParams.get("hotel")))) {
          return forbidden(res);
        }
        return json(res, 200, await buildOperationalHotelPayload(periodFromUrl(url), {
          canReview,
          refreshOpinions: canReview && url.searchParams.get("refresh") === "1"
        }));
      }
      if (restrictedToHotel) return forbidden(res);
      return json(res, 200, await buildOperationalTvPayload(periodFromUrl(url)));
    }

    if (url.pathname === "/api/operacional/opinarios") {
      if (req.method !== "POST") return json(res, 405, { ok: false, error: "method_not_allowed" });
      try {
        const body = await readJsonBody(req);
        const deviceId = anonymousOpinionDeviceId(req, res);
        return json(res, 200, { ok: true, opinion: await appendDigitalOpinion(body, { deviceId }) });
      } catch (error) {
        const status = /obrigatorio|obrigatorios|invalido|invalida/i.test(error.message) ? 400 : 500;
        return json(res, status, {
          ok: false,
          error: "operational_opinion_submission_failed",
          message: error.message
        });
      }
    }

    if (url.pathname === "/api/operacional/opinarios-omr") {
      if (req.method !== "POST") return json(res, 405, { ok: false, error: "method_not_allowed" });
      if (!hasOmrAccess(req, url)) return forbidden(res);
      const body = await readJsonBody(req, 18000000);
      return json(res, 200, await readOpinionOmr(body));
    }

    if (url.pathname === "/api/operacional/opinarios-upload") {
      if (!OPINION_UPLOAD_TOKEN) {
        return json(res, 503, { ok: false, error: "upload_not_configured", message: "Envio ainda nao configurado no Vercel." });
      }
      if (req.method === "GET") {
        const requestedHotelSlug = String(url.searchParams.get("hotel") || "sueds-plaza").trim().toLowerCase();
        const hotelSlug = OPINION_UPLOAD_FOLDERS[requestedHotelSlug] ? requestedHotelSlug : "sueds-plaza";
        setOpinionUploadSessionCookie(req, res);
        return json(res, 200, {
          ok: true,
          hotel: OPERATIONAL_HOTELS_BY_SLUG[hotelSlug],
          hotelSlug,
          maxBytes: OPINION_UPLOAD_MAX_BYTES
        });
      }
      if (req.method !== "POST") return json(res, 405, { ok: false, error: "method_not_allowed" });
      if (!hasOpinionUploadAccess(req, url)) return forbidden(res);
      try {
        const photo = await uploadOpinionPhoto(req, await readBinaryBody(req));
        return json(res, 200, { ok: true, photo });
      } catch (error) {
        const status = /limite|grande/i.test(error.message) ? 413 : /formato|vazia|hotel/i.test(error.message) ? 400 : 500;
        return json(res, status, { ok: false, error: "opinion_upload_failed", message: error.message });
      }
    }

    if (url.pathname === "/api/inteligencia/mercado") {
      if (!hasManagerAccess(req, url)) return forbidden(res);
      return json(res, 200, await buildMarketIntelligencePayload(marketFiltersFromUrl(url)));
    }

    if (url.pathname === "/api/redes-sociais") {
      if (!hasManagerAccess(req, url)) return forbidden(res);
      if (req.method !== "GET") return json(res, 405, { ok: false, error: "method_not_allowed" });
      return json(res, 200, await buildMetaInstagramPayload(url.searchParams.get("days") || 30));
    }

    if (url.pathname === "/api/redes-sociais/comments") {
      if (!hasManagerAccess(req, url)) return forbidden(res);
      if (req.method !== "GET") return json(res, 405, { ok: false, error: "method_not_allowed" });
      try {
        const comments = await loadMetaInstagramComments(url.searchParams.get("mediaId"));
        return json(res, 200, { ok: true, comments });
      } catch (error) {
        const denied = Number(error.statusCode) === 400 && /permiss|unsupported|get object|does not exist/i.test(error.message);
        return json(res, denied ? 403 : Number(error.statusCode || 500), {
          ok: false,
          error: denied ? "comments_unavailable" : "comments_failed",
          message: denied
            ? "Os comentarios desta publicacao nao estao disponiveis para a conexao atual."
            : error.message
        });
      }
    }

    if (url.pathname === "/api/cron/social-snapshot") {
      if (!CRON_SECRET) return json(res, 503, { ok: false, error: "cron_not_configured" });
      if (!hasCronAccess(req)) return forbidden(res);
      if (req.method !== "GET" && req.method !== "POST") return json(res, 405, { ok: false, error: "method_not_allowed" });
      const snapshot = await saveMetaInstagramDailySnapshot();
      return json(res, 200, {
        ok: true,
        operation: snapshot.operation,
        periodDate: snapshot.periodDate,
        capturedAt: snapshot.capturedAt,
        accounts: snapshot.accounts.length
      });
    }

    return serveStatic(req, res);
  } catch (error) {
    return json(res, 500, {
      error: "internal_error",
      message: error.message
    });
  }
}

const server = http.createServer(handleRequest);

if (require.main === module) {
  server.listen(PORT, () => {
    console.log(`SUEDS dashboard server running on http://localhost:${PORT}`);
  });
}

let occupancyTimeCache;
async function completeOccupancyTime() {
  const month = new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' }).slice(0, 7);
  if (occupancyTimeCache?.month === month && Date.now() < occupancyTimeCache.until) return occupancyTimeCache.value;
  const start = month + '-01', end = (Number(month.slice(0, 4)) + 1) + '-12-31';
  const value = getSheetValues(KPI_OCCUPANCY_RANGE.replace(/:G$/i, ':F')).then(rows => {
    const map = buildKpiOccupancyMap(rows, { start, end });
    // Every hotel and day must have been refreshed before a pending sales run can be cleared.
    let oldest = Infinity;
    for (const hotel of map.occupancy) {
      for (const day of hotel.days) {
        const captured = Date.parse(day.capturedAt);
        if (!Number.isFinite(captured)) return null;
        oldest = Math.min(oldest, captured);
      }
    }
    return Number.isFinite(oldest) ? new Date(oldest).toISOString() : null;
  });
  occupancyTimeCache = { month, until: Date.now() + 60000, value };
  return value;
}

module.exports = {
  completeOccupancyTime,
  async inventoryOccupancy(start, end, hotel) {
    const rows = await getSheetValues(KPI_OCCUPANCY_RANGE);
    return buildKpiOccupancyMap(rows, { start, end, hotel });
  },
  async plazaRmsOccupancy(start) {
    const rows = await getSheetValues(KPI_OCCUPANCY_RANGE);
    const map = buildKpiOccupancyMap(rows, { hotel: "SUEDS PLAZA", start, end: "2027-12-31" });
    return map.occupancy[0]?.days || [];
  },
  handleRequest,
  __test: {
    normalizeOperationalOpinion,
    normalizeRecord,
    normalizeSellerName,
    normalizeDeskhotelAttendantRecord,
    buildDeskhotelAttendantMetrics,
    operationalOpinionResponse,
    operationalOpinionDeviceApartmentCounts,
    operationalResponseMetric,
    normalizeOperationalApartment,
    opinionOmrProfile,
    detectOmrGuideMarkers,
    detectOmrBubbleCandidates,
    detectOmrBubbleGrid,
    operationalOpinionCapturedAt,
    operationalOpinionDefaultStatus,
    operationalOpinionSituation,
    operationalWeekdayNumber,
    operationalOpinionMatchesPeriod,
    hasAllRecognizedOperationalRatings,
    isCurrentOperationalOpinion,
    dedupeOperationalOpinions,
    summarizeOperationalHotel,
    buildMetrics,
    buildRobotSellerFromAsksuiteMarketRows,
    mergeRobotSeller,
    buildOtherChannelsMetrics,
    buildAdvancePurchaseByChannel,
    buildSellersPayload,
    buildManagerPayload,
    buildBiReportsPayload,
    biReportsDefaultKpiPeriod,
    buildCachedBiKpiReportsPayload,
    buildKpiOccupancyMap,
    availabilityAlertsPayload,
    kpiCapturedAt,
    kpiObjectsFromColumnRanges,
    kpiLatestSaleDate,
    normalizeKpiReportObjects,
    normalizeKpiMaintenanceObjects,
    normalizeKpiReportRows,
    filterBiKpiSourceRows,
    biKpiStayPeriod,
    buildBiKpiSourceWorkbook,
    buildSalesCommissionWorkbook,
    buildTicketWorkbook,
    excelDateFromKey,
    isEventTicket,
    isSalesLeadershipAccess,
    portalSellerAccessProfile,
    sellerAccessProfile,
    sellerCommission,
    teamManagerCommission,
    readPlazaOpinionOmr: readOpinionOmr,
    readOpinionOmr
  }
};
