import { quotaConfig } from './quota-config.mjs'

// A proposal until Simen confirms the capacity and top-up terms. Payment stays
// closed independently. No environment configuration is implied by this file.
export const launchOffering = {
  version:'sven-launch-2026-12-02',approval:null,currency:'NOK',
  free:{monthlyNano:1_000_000_000,models:['claude-sonnet-5-5'],period:'oslo-calendar-month'},
  paid:{priceExVat:314,monthlyNano:8_000_000_000,models:['claude-sonnet-5-5','claude-opus-5-5'],period:'subscription',rollover:false},
  topup:{priceExVat:49,amountNano:1_000_000_000,expires:false,retainedOnDowngrade:true},
}

export function publicOffering(offer=launchOffering) {
  return {version:offer.version,confirmed:Boolean(offer.approval),currency:offer.currency,
    free:{models:[...offer.free.models],period:offer.free.period},
    paid:{priceExVat:offer.paid.priceExVat,capacityMultiple:offer.paid.monthlyNano/offer.free.monthlyNano,models:[...offer.paid.models],rollover:offer.paid.rollover},
    topup:{priceExVat:offer.topup.priceExVat,capacityMultiple:offer.topup.amountNano/offer.free.monthlyNano,expires:offer.topup.expires,retainedOnDowngrade:offer.topup.retainedOnDowngrade}}
}

export function offeringQuotas({globalMonthlyNano,offer=launchOffering,allowDraft=false}={}) {
  if(!offer.approval&&!allowDraft)throw Error('Kapasitets- og påfyllsvilkårene må bekreftes før aktivering.')
  const value={version:1,globalMonthlyNano,plans:{
    free:{monthlyNano:offer.free.monthlyNano,models:[...offer.free.models]},
    paid:{monthlyNano:offer.paid.monthlyNano,models:[...offer.paid.models]},
  }}
  // Require an explicit operating budget; never invent a production cost cap.
  quotaConfig({FELLESTALL_SVEN_QUOTAS:value})
  return value
}
