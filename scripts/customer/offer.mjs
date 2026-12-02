import { launchOffering,publicOffering,offeringQuotas } from '../../server/customer/offering.mjs'

const [command,...args]=process.argv.slice(2)
if(command==='show')console.log(JSON.stringify({proposal:!launchOffering.approval,offer:launchOffering,public:publicOffering()},null,2))
else if(command==='quota') {
  const index=args.indexOf('--global-usd'),raw=index>=0?args[index+1]:null
  if(!raw||args.some((arg,i)=>i!==index&&i!==index+1&&arg!=='--draft'))throw Error('Bruk quota --global-usd <bekreftet appgrense> [--draft].')
  const amount=Number(raw)*1e9
  console.log(JSON.stringify(offeringQuotas({globalMonthlyNano:amount,allowDraft:args.includes('--draft')}),null,2))
}else throw Error('Bruk show eller quota --global-usd <beløp> [--draft]. Dette verktøyet endrer ingen miljøvariabler.')
