const { handleRequest } = require("../server");
const login = require("./auth/login");
const logout = require("./auth/logout");
const session = require("./auth/session");
const password = require("./auth/password");
const firstAccess = require("./auth/first-access");
const recover = require("./auth/recover");
const sitePreview = require("./auth/site-preview");
const users = require("./portal/users");
const dreFolhaImport = require("./dre-folha-import");
const dre = require("./dre");
const announcements = require("./portal/announcements");
const reveillonVipTables = require("./portal/reveillon-vip-tables");
const { getPortalProfile, hasEnvironment, withPortalEnvironment, withPortalRoles } = require("../lib/portal-auth");
const knowledge = require("./knowledge");
const cronSalesEditorSync = require("./cron-sales-editor-sync");

const adminUsersHandler = withPortalRoles(users, ["admin_geral"]);
const dreFolhaImportHandler = withPortalRoles(dreFolhaImport, ["admin_geral"]);
const dreHandler = withPortalEnvironment(dre, "dre_sueds_hotels");
const announcementsHandler = withPortalEnvironment(announcements, "comunicados");
const reveillonVipTablesHandler = withPortalEnvironment(reveillonVipTables, "mesas_vip_reveillon");
const gestoresHandler = withPortalEnvironment(handleRequest, "painel_gestores");
const marketingHandler = withPortalEnvironment(handleRequest, "marketing_competitividade");
const biReportsHandler = withPortalEnvironment(handleRequest, "bi_relatorios");
const biKpiReportsHandler = withPortalEnvironment(handleRequest, "bi_relatorios_kpi");
const occupancyMapHandler = withPortalEnvironment(handleRequest, "mapa_ocupacao");
const availabilityAlertsHandler = withPortalEnvironment(handleRequest, "alertas_disponibilidade");
const socialHandler = withPortalEnvironment(handleRequest, "redes_sociais");
const tvMessagesHandler = withPortalEnvironment(handleRequest, "mensagens_tv");

module.exports = async function api(req, res) {
  const url = new URL(req.url, `https://${req.headers.host || "portal.suedshotels.com.br"}`);
  const pathname = url.pathname;
  if (pathname === "/api/integracoes/rms-mapa") return require("../lib/rms-publicacao").trigger(req,res);
  if (pathname === "/api/portal/observatorio") return require("./portal/observatorio")(req, res);
  if (pathname === "/api/cron/rms-plaza-simulacao") return cronSalesEditorSync(req,res,require("../lib/rms-historico-plaza").record);
  if (pathname === "/api/cron/sales-editor-sync") return cronSalesEditorSync(req, res);
  if (pathname === "/api/auth/login") return login(req, res);
  if (pathname === "/api/auth/logout") return logout(req, res);
  if (pathname === "/api/auth/session") return session(req, res);
  if (pathname === "/api/auth/password") return password(req, res);
  if (pathname === "/api/auth/first-access") return firstAccess(req, res);
  if (pathname === "/api/auth/recover") return recover(req, res);
  if (pathname === "/api/auth/site-preview") return sitePreview(req, res);
  if (pathname === "/api/portal/inventario-pontual") return withPortalEnvironment(require("./portal/inventario-pontual"), "inventario")(req,res);
  if (pathname === "/api/portal/inventario-codex/recibo") return require("./portal/inventario-pontual").validarRecibo(req,res);
  if (pathname === "/api/portal/captures") return require("./portal/captures")(req, res);
  if (pathname === "/api/portal/deskhotel-access") return require("./portal/deskhotel-access")(req, res);
  if (pathname === "/api/portal/omnibees-import") return require("./portal/omnibees-import")(req, res);
  if (pathname === "/api/portal/omnibees-inventory-import") return require("./portal/omnibees-inventory-import")(req, res);
  if (pathname === "/api/portal/integration-status-upload") return require("./portal/integration-status-upload")(req, res);
  if (pathname === "/api/portal/integration-status") return require("./portal/integration-status")(req, res);
  if (pathname === "/api/portal/users") return adminUsersHandler(req, res);
  if (pathname === "/api/dre/folha-import") return dreFolhaImportHandler(req, res);
  if (pathname === "/api/portal/rms") return require("./portal/rms")(req, res);
  if (pathname === "/api/dre") return dreHandler(req, res);
  if (pathname === "/api/portal/announcements") return announcementsHandler(req, res);
  if (pathname === "/api/portal/overdue-payments") {
    if (req.method !== "GET") { res.statusCode = 405; return res.end(); }
    const profile = await getPortalProfile(req, res);
    if (profile?.roles?.includes("vendedor")) req.portalProfile = profile;
    return handleRequest(req, res);
  }
  if (pathname === "/api/portal/mesas-vip-reveillon") return reveillonVipTablesHandler(req, res);
  if (pathname === "/api/knowledge") return knowledge(req, res);
  if (pathname === "/api/dashboard/vendedores" && ["GET", "POST"].includes(req.method)) {
    const profile = await getPortalProfile(req, res);
    const canExportVipTickets = url.searchParams.get("action") === "export-tickets" && hasEnvironment(profile, "mesas_vip_reveillon");
    if (hasEnvironment(profile, "ranking_vendedores") || canExportVipTickets) req.portalProfile = profile;
    return handleRequest(req, res);
  }
  if (pathname === "/api/operacional/tv" && ["GET", "PATCH"].includes(req.method)) {
    const profile = await getPortalProfile(req, res);
    if (hasEnvironment(profile, "opinarios_hotel") || hasEnvironment(profile, "opinarios_rede")) req.portalProfile = profile;
    return handleRequest(req, res);
  }
  if (pathname === "/api/dashboard/gestores") return gestoresHandler(req, res);
  if (pathname === "/api/dashboard/bi-relatorios") return biReportsHandler(req, res);
  if (pathname === "/api/dashboard/bi-relatorios-kpi") return biKpiReportsHandler(req, res);
  if (pathname === "/api/dashboard/mapa-ocupacao") return occupancyMapHandler(req, res);
  if (pathname === "/api/portal/availability-alerts") return availabilityAlertsHandler(req, res);
  if (pathname === "/api/inteligencia/mercado") return marketingHandler(req, res);
  if (pathname === "/api/redes-sociais" || pathname.startsWith("/api/redes-sociais/")) return socialHandler(req, res);
  if (pathname === "/api/tv-messages") return tvMessagesHandler(req, res);
  return handleRequest(req, res);
};
