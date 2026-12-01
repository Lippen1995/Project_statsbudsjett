import { cp, copyFile, mkdir, realpath, writeFile } from 'node:fs/promises'
import { resolve, sep, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'
import { nodeFileTrace } from '@vercel/nft'
import { svenQueueTopic, svenQueueRegion } from '../../server/sven/deployment.mjs'

const root=resolve(fileURLToPath(new URL('../..',import.meta.url)))
export const svenFunctions=[
  {name:'customer-sven',entry:'server/sven/vercel.mjs',region:'fra1'},
  {name:'customer-sven-worker',entry:'server/sven/worker.mjs',region:svenQueueRegion,worker:true},
  {name:'mobile-entry',entry:'server/sven/mobile-entry.mjs',region:'fra1',redirect:true},
  {name:'customer-sven-operations',entry:'server/sven/operations-handler.mjs',region:'fra1'},
]
export async function packageSven(output) {
  const report=[]
  for(const fn of svenFunctions) {
    const entry=resolve(root,fn.entry),directory=resolve(output,'functions',fn.name+'.func')
    await mkdir(directory,{recursive:true})
    await build({entryPoints:[entry],outfile:resolve(directory,'index.mjs'),bundle:true,packages:'external',platform:'node',target:'node24',format:'esm',minify:true})
    const traced=await nodeFileTrace([entry],{base:root,processCwd:root})
    const dependencies=[...traced.fileList].filter(file=>file.startsWith('node_modules/')).sort()
    for(const file of dependencies) {
      const source=await realpath(resolve(root,file))
      if(!source.startsWith(root+sep))throw Error('En runtimeavhengighet ligger utenfor prosjektet.')
      const destination=resolve(directory,file)
      await mkdir(dirname(destination),{recursive:true})
      await copyFile(source,destination)
    }
    if(!fn.redirect) {
      await copyFile(resolve(root,'server/customer/customer-schema.sql'),resolve(directory,'customer-schema.sql'))
      await cp(resolve(root,'server/sven/assets'),resolve(directory,'assets'),{recursive:true})
    }
    const config={runtime:'nodejs24.x',handler:'index.mjs',launcherType:'Nodejs',shouldAddHelpers:false,
      regions:[fn.region],maxDuration:fn.redirect?5:300,
      ...(fn.worker?{experimentalTriggers:[{type:'queue/v2beta',topic:svenQueueTopic,retryAfterSeconds:60}]}:{})}
    await writeFile(resolve(directory,'.vc-config.json'),JSON.stringify(config,null,2)+'\n')
    report.push({name:fn.name,entry:fn.entry,dependencies:dependencies.length,region:fn.region,
      traceWarnings:[...traced.warnings].map(error=>error.message.replaceAll(root,'<repo>')).sort()})
  }
  return report
}
