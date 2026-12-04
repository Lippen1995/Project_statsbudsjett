import { quotaConfig } from './quota-config.mjs'
import { customerError } from './resources.mjs'

// Confirmed by Simen on 2 December. Payment stays closed independently;
// this definition does not activate purchases or environment configuration.
export const launchOffering = {
  version:'sven-launch-2026-12-02',approval:{by:'Simen',date:'2026-12-02'},currency:'NOK',
  free:{monthlyNano:1_000_000_000,models:['claude-sonnet-5-5'],period:'oslo-calendar-month'},
  paid:{priceExVat:314,monthlyNano:8_000_000_000,models:['claude-sonnet-5-5','claude-opus-5-5'],period:'subscription',rollover:false},
  topup:{priceExVat:49,amountNano:1_000_000_000,minQuantity:1,maxQuantity:100,expires:false,retainedOnDowngrade:true},
}

export function publicOffering(offer=launchOffering) {
  return {version:offer.version,confirmed:Boolean(offer.approval),currency:offer.currency,
    free:{models:[...offer.free.models],period:offer.free.period},
    paid:{priceExVat:offer.paid.priceExVat,capacityMultiple:offer.paid.monthlyNano/offer.free.monthlyNano,models:[...offer.paid.models],rollover:offer.paid.rollover},
    topup:{priceExVat:offer.topup.priceExVat,capacityMultiple:offer.topup.amountNano/offer.free.monthlyNano,
      minQuantity:offer.topup.minQuantity,maxQuantity:offer.topup.maxQuantity,expires:offer.topup.expires,retainedOnDowngrade:offer.topup.retainedOnDowngrade}}
}

// A server-side quote only. A verified payment must precede any credit grant.
// Do not accept a browser-supplied price, amount, or capacity as authoritative.
export function topupQuote(quantity,{offer=launchOffering}={}) {
  if(!offer.approval)throw customerError('Påfyllsvilkårene er ikke bekreftet ennå.',503)
  if(!Number.isSafeInteger(quantity)||quantity<offer.topup.minQuantity||quantity>offer.topup.maxQuantity) {
    throw customerError(`Velg et helt antall mellom ${offer.topup.minQuantity} og ${offer.topup.maxQuantity} rammer.`)
  }
  const unitPriceExVatOre=Math.round(offer.topup.priceExVat*100),totalExVatOre=unitPriceExVatOre*quantity,amountNano=offer.topup.amountNano*quantity
  if(!Number.isSafeInteger(unitPriceExVatOre)||unitPriceExVatOre<=0||Math.abs(unitPriceExVatOre/100-offer.topup.priceExVat)>1e-7||
    !Number.isSafeInteger(totalExVatOre)||!Number.isSafeInteger(amountNano)||amountNano<=0)throw Error('Ugyldig pris- eller kapasitetsoppsett.')
  return {offerVersion:offer.version,currency:offer.currency,quantity,unitPriceExVatOre,totalExVatOre,amountNano,expiresAt:null}
}

export function offeringQuotas({globalMonthlyNano,adminUnlimited=false,offer=launchOffering,allowDraft=false}={}) {
  if(!offer.approval&&!allowDraft)throw Error('Kapasitets- og påfyllsvilkårene må bekreftes før aktivering.')
  const value={version:1,globalMonthlyNano,adminUnlimited,plans:{
    free:{monthlyNano:offer.free.monthlyNano,models:[...offer.free.models]},
    paid:{monthlyNano:offer.paid.monthlyNano,models:[...offer.paid.models]},
  }}
  // Require an explicit limit or null; never invent a production cost cap.
  quotaConfig({FELLESTALL_SVEN_QUOTAS:value})
  return value
}
