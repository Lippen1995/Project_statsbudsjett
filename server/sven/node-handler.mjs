// Used by the prebuilt Node functions as well as the package HTTP checks.
// No dependency on Vercel injecting body parsers or response helpers.
export function svenNodeHandler(handle,{maxBytes=3_100_000}={}) {
  return async(req,res)=>{
    res.setHeader('Cache-Control','no-store')
    res.setHeader('X-Content-Type-Options','nosniff')
    res.status=code=>{res.statusCode=code;return res}
    res.json=body=>{res.setHeader('Content-Type','application/json;charset=utf-8');res.end(JSON.stringify(body))}
    try {
      if(!['GET','POST'].includes(req.method))return res.status(405).json({error:'Metoden støttes ikke.'})
      if(req.method==='POST') {
        let size=0;const chunks=[]
        for await(const chunk of req) {
          size+=chunk.length
          if(size>maxBytes)return res.status(413).json({error:'Innsendingen er for stor.'})
          chunks.push(chunk)
        }
        try{req.body=JSON.parse(Buffer.concat(chunks).toString('utf8'))}
        catch{return res.status(400).json({error:'Ugyldig JSON.'})}
        if(!req.body||typeof req.body!=='object'||Array.isArray(req.body))return res.status(400).json({error:'Ugyldig JSON.'})
      }
      return await handle(req,res)
    } catch {
      if(!res.headersSent)return res.status(503).json({error:'Sven er midlertidig utilgjengelig.'})
      res.end()
    }
  }
}
