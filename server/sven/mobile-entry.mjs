export default function mobileEntry(req,res) {
  const url=new URL(req.url,'https://fellestall.no')
  res.writeHead(307,{Location:'/mobil/'+url.search,'Cache-Control':'private, no-store',Vary:'User-Agent, Sec-CH-UA-Mobile'})
  res.end()
}
