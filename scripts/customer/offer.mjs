import { launchOffering,publicOffering,offeringQuotas } from '../../server/customer/offering.mjs'

const [command,...args]=process.argv.slice(2)
if(command==='show')console.log(JSON.stringify({proposal:!launchOffering.approval,offer:launchOffering,public:publicOffering()},null,2))
else if(command==='quota') {
  const index=args.indexOf('--global-usd'),raw=index>=0?args[index+1]:null,noLimit=args.includes('--no-global-limit')
  if(noLimit&&index>=0||!noLimit&&!raw||args.some((arg,i)=>!['--draft','--admin-unlimited','--no-global-limit'].includes(arg)&&!(index>=0&&(i===index||i===index+1))))throw Error('Bruk quota --global-usd <beløp> eller quota --no-global-limit, eventuelt --admin-unlimited [--draft].')
  const amount=noLimit?null:Number(raw)*1e9
  console.log(JSON.stringify(offeringQuotas({globalMonthlyNano:amount,adminUnlimited:args.includes('--admin-unlimited'),allowDraft:args.includes('--draft')}),null,2))
}else throw Error('Bruk show eller quota --global-usd <beløp> / --no-global-limit [--admin-unlimited]. Dette verktøyet endrer ingen miljøvariabler.')
