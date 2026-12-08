const OPINION_FORM_20261111 = {
  version: "20261111",
  hotels: {
    "sueds-plaza": { startDate: "2026-12-04", removedFields: ["foodLunch"] },
    "sueds-segundo-sol": { startDate: "2026-12-04", removedFields: ["foodLunch"] },
    "sueds-premium": { startDate: "2026-12-08", removedFields: ["foodLunch", "foodDinner"] },
    "sueds-cabralia": { startDate: "2026-12-04", removedFields: [] },
    "sueds-trancoso": { startDate: "2026-12-04", removedFields: [] },
    "casas-sueds-arraial": { startDate: "2026-12-04", startTime: "00:01", removedFields: [] }
  },
  isActive(hotelSlug, now = new Date()) {
    const { startDate, startTime } = this.hotels[hotelSlug] || {};
    if (!startDate) return false;
    const timeZone = "America/Sao_Paulo";
    const localDate = new Intl.DateTimeFormat("fr-CA", { timeZone }).format(now);
    if (localDate !== startDate || !startTime) return localDate >= startDate;

    const localTime = new Intl.DateTimeFormat("en-GB", {
      timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23"
    }).format(now);
    return localTime >= startTime;
  }
};

if (typeof module !== "undefined") module.exports = OPINION_FORM_20261111;
