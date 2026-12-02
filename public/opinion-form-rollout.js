const OPINION_FORM_20261111 = {
  version: "20261111",
  hotels: {
    "sueds-plaza": { startDate: "2026-12-04", removedFields: ["foodLunch"] },
    "sueds-segundo-sol": { startDate: null, removedFields: ["foodLunch"] },
    "sueds-premium": { startDate: null, removedFields: ["foodLunch", "foodDinner"] },
    "sueds-cabralia": { startDate: null, removedFields: [] },
    "sueds-trancoso": { startDate: null, removedFields: [] },
    "casas-sueds-arraial": { startDate: null, removedFields: [] }
  },
  isActive(hotelSlug, now = new Date()) {
    const startDate = this.hotels[hotelSlug]?.startDate;
    if (!startDate) return false;
    const localDate = new Intl.DateTimeFormat("fr-CA", { timeZone: "America/Sao_Paulo" }).format(now);
    return localDate >= startDate;
  }
};

if (typeof module !== "undefined") module.exports = OPINION_FORM_20261111;
