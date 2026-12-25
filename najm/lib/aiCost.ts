// Assumptions behind the admin AI cost estimate (see the pricing notes in lib/models.ts):
// a model's star price is about its AI Gateway cost for a typical build x 4,250, so one USD of
// real AI cost is about 4,250 stars. Light actions use the same scale. 1 USD is taken as 52 EGP.
// These are estimates for the admin margin view only; nothing is charged from them.
export const STARS_PER_USD = 4250;
export const EGP_PER_USD = 52;
